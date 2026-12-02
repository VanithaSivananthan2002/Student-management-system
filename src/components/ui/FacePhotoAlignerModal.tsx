"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Move,
  RotateCcw,
  RotateCw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";

interface FacePhotoAlignerModalProps {
  open: boolean;
  rawImage: string | null;
  onClose: () => void;
  onConfirmAligned: (alignedDataUrl: string) => void;
  title?: string;
}

const VIEWPORT_SIZE = 320;
const EXPORT_SIZE = 640;

export function FacePhotoAlignerModal({
  open,
  rawImage,
  onClose,
  onConfirmAligned,
  title = "Align & Verify Face Photo",
}: FacePhotoAlignerModalProps) {
  const imgElementRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [imgLoaded, setImgLoaded] = useState(false);
  const [workingSrc, setWorkingSrc] = useState<string | null>(null);

  // Transform controls
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0); // degrees
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [baseScale, setBaseScale] = useState<number>(1);

  // Dragging state
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    panX: number;
    panY: number;
  }>({ pointerX: 0, pointerY: 0, panX: 0, panY: 0 });

  // AI validation state
  const [checking, setChecking] = useState(false);
  const [autoAligning, setAutoAligning] = useState(false);
  const [validationStatus, setValidationStatus] = useState<{
    ok: boolean;
    message: string;
    tiltAngle?: number;
  } | null>(null);

  // Reset when a new image opens
  useEffect(() => {
    if (!open || !rawImage) {
      setWorkingSrc(null);
      setImgLoaded(false);
      setValidationStatus(null);
      return;
    }
    setWorkingSrc(rawImage);
    setValidationStatus(null);
  }, [open, rawImage]);

  // Load image into offscreen HTMLImageElement and compute smart initial portrait framing
  useEffect(() => {
    if (!workingSrc) return;
    setImgLoaded(false);
    const img = new window.Image();
    img.onload = () => {
      imgElementRef.current = img;
      // Cover the square viewport cleanly, and bias upward on tall portrait photos so head/eyes are centered (not neck/chest!)
      const coverScale = Math.max(
        VIEWPORT_SIZE / img.naturalWidth,
        VIEWPORT_SIZE / img.naturalHeight
      );
      setBaseScale(coverScale);
      setZoom(1);
      setRotation(0);

      const scaledHeight = img.naturalHeight * coverScale;
      const portraitHeadBiasY =
        img.naturalHeight > img.naturalWidth * 1.12
          ? (scaledHeight - VIEWPORT_SIZE) * 0.36
          : 0;

      setPan({ x: 0, y: portraitHeadBiasY });
      setImgLoaded(true);
    };
    img.src = workingSrc;
  }, [workingSrc]);

  // Draw live transformed preview onto previewCanvasRef
  const drawToCanvas = useCallback(
    (canvas: HTMLCanvasElement, size: number) => {
      const ctx = canvas.getContext("2d");
      const img = imgElementRef.current;
      if (!ctx || !img) return;

      canvas.width = size;
      canvas.height = size;

      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, size, size);

      const ratio = size / VIEWPORT_SIZE;
      const totalScale = baseScale * zoom * ratio;

      ctx.save();
      ctx.translate(size / 2 + pan.x * ratio, size / 2 + pan.y * ratio);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(totalScale, totalScale);
      ctx.drawImage(
        img,
        -img.naturalWidth / 2,
        -img.naturalHeight / 2,
        img.naturalWidth,
        img.naturalHeight
      );
      ctx.restore();
    },
    [baseScale, zoom, rotation, pan]
  );

  useEffect(() => {
    if (!imgLoaded || !previewCanvasRef.current) return;
    drawToCanvas(previewCanvasRef.current, VIEWPORT_SIZE);
  }, [imgLoaded, drawToCanvas]);

  const exportAlignedDataUrl = (): string | null => {
    if (!imgLoaded) return null;
    const offscreen = document.createElement("canvas");
    drawToCanvas(offscreen, EXPORT_SIZE);
    return offscreen.toDataURL("image/jpeg", 0.92);
  };

  // Pointer drag handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
    if (validationStatus) setValidationStatus(null);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((z) => Math.min(3.5, Math.max(0.45, Number((z + delta).toFixed(2)))));
    if (validationStatus) setValidationStatus(null);
  };

  const handleResetView = () => {
    const img = imgElementRef.current;
    if (!img) return;
    const scaledHeight = img.naturalHeight * baseScale;
    const portraitHeadBiasY =
      img.naturalHeight > img.naturalWidth * 1.12
        ? (scaledHeight - VIEWPORT_SIZE) * 0.36
        : 0;
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: portraitHeadBiasY });
    setValidationStatus(null);
  };

  // One-click AI Auto-Align using YuNet eye landmarks on original raw image
  const handleAiAutoAlign = async () => {
    if (!rawImage) return;
    setAutoAligning(true);
    setValidationStatus(null);
    try {
      const res = await fetch("/api/face/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: rawImage, autoAlign: true }),
      });
      const data = await res.json();
      if (data.aligned && data.alignedImage) {
        setWorkingSrc(data.alignedImage);
        setValidationStatus({
          ok: true,
          message:
            data.message || "Face automatically straightened and centered!",
          tiltAngle: data.tiltAngle,
        });
      } else {
        setValidationStatus({
          ok: false,
          message:
            data.message ||
            "Could not auto-detect a single clear face. Adjust manually using drag & zoom.",
        });
      }
    } catch {
      setValidationStatus({
        ok: false,
        message: "AI service could not be reached for auto-alignment.",
      });
    } finally {
      setAutoAligning(false);
    }
  };

  // Verify current framed canvas alignment & confirm
  const handleVerifyAndApply = async (applyAfterCheck: boolean) => {
    const exported = exportAlignedDataUrl();
    if (!exported) return;

    setChecking(true);
    try {
      const res = await fetch("/api/face/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: exported, autoAlign: false }),
      });
      const data = await res.json();
      setChecking(false);

      if (data.aligned) {
        setValidationStatus({
          ok: true,
          message: data.message || "Face alignment verified!",
          tiltAngle: data.tiltAngle,
        });
        if (applyAfterCheck) {
          onConfirmAligned(exported);
        }
      } else {
        setValidationStatus({
          ok: false,
          message:
            data.message ||
            "Face is not properly aligned inside the guide. Drag or zoom to center the face.",
          tiltAngle: data.tiltAngle,
        });
      }
    } catch {
      setChecking(false);
      // Fallback if network glitch
      if (applyAfterCheck) {
        onConfirmAligned(exported);
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description="Drag to center the student's face inside the oval guide, or click AI Auto-Align."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Top Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleAiAutoAlign}
            disabled={autoAligning || checking || !imgLoaded}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {autoAligning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            AI Auto-Align Face
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setRotation((r) => r - 90);
                setValidationStatus(null);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="Rotate 90° left"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              90°
            </button>
            <button
              type="button"
              onClick={() => {
                setRotation((r) => r + 90);
                setValidationStatus(null);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="Rotate 90° right"
            >
              <RotateCw className="h-3.5 w-3.5" />
              90°
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Interactive Drag & Zoom Square Viewport */}
        <div className="flex flex-col items-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
            className="relative overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-900 shadow-inner touch-none cursor-grab active:cursor-grabbing select-none"
          >
            <canvas
              ref={previewCanvasRef}
              width={VIEWPORT_SIZE}
              height={VIEWPORT_SIZE}
              className="h-full w-full block"
            />

            {/* Face Oval + Eye-Level Alignment Crosshair Overlay */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-56 w-44 rounded-[999px] border-2 border-dashed border-indigo-400/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]">
                {/* Horizontal Eye-Level Guide Line */}
                <div className="absolute top-[38%] left-3 right-3 border-t border-indigo-300/65" />
                <span className="absolute top-[31%] left-1/2 -translate-x-1/2 rounded bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-indigo-200">
                  Eye Line
                </span>
              </div>
            </div>

            <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] font-medium text-slate-200 backdrop-blur-sm">
              <Move className="h-3 w-3 text-indigo-400" />
              Drag photo to align face
            </div>
          </div>
        </div>

        {/* Zoom & Fine Tilt Sliders */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <ZoomIn className="h-3.5 w-3.5 text-indigo-600" />
                Zoom
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {Math.round(zoom * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))));
                  setValidationStatus(null);
                }}
                className="rounded p-0.5 text-slate-500 hover:bg-slate-200"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={0.45}
                max={3.5}
                step={0.03}
                value={zoom}
                onChange={(e) => {
                  setZoom(Number(e.target.value));
                  setValidationStatus(null);
                }}
                className="h-1.5 flex-1 cursor-pointer accent-indigo-600"
              />
              <button
                type="button"
                onClick={() => {
                  setZoom((z) => Math.min(3.5, Number((z + 0.1).toFixed(2))));
                  setValidationStatus(null);
                }}
                className="rounded p-0.5 text-slate-500 hover:bg-slate-200"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <RotateCw className="h-3.5 w-3.5 text-indigo-600" />
                Straighten Tilt
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {rotation}°
              </span>
            </div>
            <input
              type="range"
              min={-45}
              max={45}
              step={1}
              value={((rotation + 180) % 360) - 180}
              onChange={(e) => {
                setRotation(Number(e.target.value));
                setValidationStatus(null);
              }}
              className="mt-1 h-1.5 w-full cursor-pointer accent-indigo-600"
            />
          </div>
        </div>

        {/* Live Validation Banner */}
        {validationStatus && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              validationStatus.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            {validationStatus.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <span>{validationStatus.message}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => handleVerifyAndApply(false)}
            disabled={checking || autoAligning || !imgLoaded}
            className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            {checking ? "Checking..." : "Check Alignment"}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleVerifyAndApply(true)}
              disabled={checking || autoAligning || !imgLoaded}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              {checking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Verify &amp; Use Aligned Photo
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
