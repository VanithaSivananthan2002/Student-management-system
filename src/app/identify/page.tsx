"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Cpu,
  Crop,
  Eye,
  EyeOff,
  FlipHorizontal,
  Loader2,
  RefreshCw,
  ScanFace,
  Search,
  SlidersHorizontal,
  Smartphone,
  Upload,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { useCameraStream } from "@/hooks/useCameraStream";
import { useAiServiceStatus } from "@/hooks/useAiServiceStatus";
import { AiServiceBadge } from "@/components/ui/AiServiceBadge";
import { formatLKR, getInitials, maskNIC } from "@/lib/utils";
import { PaymentStatusBadge } from "@/components/ui/Badge";
import { FacePhotoAlignerModal } from "@/components/ui/FacePhotoAlignerModal";
import { StudentWithFinancials } from "@/types";

type RecognitionOutcome =
  | { state: "idle" }
  | { state: "processing" }
  | {
      state: "matched";
      student: StudentWithFinancials;
      confidence: number;
      cosineSimilarity?: number;
      uncertain?: boolean;
      source: "camera" | "manual";
    }
  | {
      state: "no_match";
      reason: string;
      confidence?: number;
      cosineSimilarity?: number;
    }
  | { state: "no_face"; reason: string }
  | { state: "multiple_faces" }
  | { state: "service_offline"; reason: string };

export default function IdentifyStudentPage() {
  const {
    studentsWithFinancials,
    matchThreshold,
    setMatchThreshold,
    markAttendance,
    identifyFaceViaApi,
    currentUser,
  } = useFaceTrack();

  const {
    videoRef,
    cameraActive,
    cameraStarting,
    cameraError,
    facingMode,
    isMirrored,
    devices,
    selectedDeviceId,
    startCamera,
    stopCamera,
    switchFacingMode,
    selectCameraDevice,
    captureFrame,
  } = useCameraStream("environment");

  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [rawImageToAlign, setRawImageToAlign] = useState<string | null>(null);
  const [alignModalOpen, setAlignModalOpen] = useState(false);

  const { health: aiHealth, refreshStatus: refreshAiStatus } =
    useAiServiceStatus(30_000);
  const [outcome, setOutcome] = useState<RecognitionOutcome>({ state: "idle" });
  const [revealNic, setRevealNic] = useState(false);
  const [attendanceFeedback, setAttendanceFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [manualQuery, setManualQuery] = useState("");

  const handleCaptureFace = async () => {
    const dataUrl = captureFrame(0.92);
    if (!dataUrl) return;
    stopCamera();
    setOutcome({ state: "idle" });
    setAttendanceFeedback(null);

    try {
      const res = await fetch("/api/face/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl, autoAlign: true }),
      });
      const vData = await res.json();
      if (vData.aligned && vData.alignedImage) {
        setCapturedImage(vData.alignedImage);
        return;
      }
      if (!vData.aligned) {
        setRawImageToAlign(dataUrl);
        setAlignModalOpen(true);
        return;
      }
    } catch {
      // Fallback to raw frame if offline
    }
    setCapturedImage(dataUrl);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        stopCamera();
        setOutcome({ state: "idle" });
        setAttendanceFeedback(null);
        setRawImageToAlign(reader.result);
        setAlignModalOpen(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setOutcome({ state: "idle" });
    setAttendanceFeedback(null);
    startCamera({ mode: facingMode });
  };

  const handleIdentifyStudent = async () => {
    if (!capturedImage) return;
    setOutcome({ state: "processing" });
    setAttendanceFeedback(null);
    setRevealNic(false);

    const apiRes = await identifyFaceViaApi(capturedImage, matchThreshold);
    void refreshAiStatus();

    if (apiRes.status === "matched" && apiRes.student) {
      setOutcome({
        state: "matched",
        student: apiRes.student,
        confidence: apiRes.confidence ?? matchThreshold,
        cosineSimilarity: apiRes.cosineSimilarity,
        uncertain: apiRes.uncertain,
        source: "camera",
      });
    } else if (apiRes.status === "service_offline") {
      setOutcome({
        state: "service_offline",
        reason:
          apiRes.message ||
          "AI face recognition service is offline. Please verify the service is running or use Manual Student Lookup below.",
      });
    } else if (apiRes.status === "multiple_faces") {
      setOutcome({ state: "multiple_faces" });
    } else if (apiRes.status === "no_face") {
      setOutcome({
        state: "no_face",
        reason:
          apiRes.message ||
          "No clear face detected in frame. Please position a single face inside the guide.",
      });
    } else {
      setOutcome({
        state: "no_match",
        reason: apiRes.message || "Student Not Found",
        confidence: apiRes.confidence,
        cosineSimilarity: apiRes.cosineSimilarity,
      });
    }
  };

  const handleSelectManualStudent = (stu: StudentWithFinancials) => {
    setRevealNic(false);
    setAttendanceFeedback(null);
    setOutcome({
      state: "matched",
      student: stu,
      confidence: 100,
      source: "manual",
    });
  };

  const handleConfirmAttendance = async (
    stu: StudentWithFinancials,
    source: "camera" | "manual"
  ) => {
    const res = await markAttendance({
      studentId: stu.studentId,
      batchId: stu.batchId,
      status: "Present",
      verificationMethod:
        source === "camera" ? "Face Recognition" : "Manual Lookup",
    });

    if (res.ok) {
      setAttendanceFeedback({
        type: "success",
        message: `Attendance recorded for ${stu.fullName} (${stu.batchName}) at ${res.record?.time}.`,
      });
    } else {
      setAttendanceFeedback({
        type: "error",
        message: res.error ?? "Could not record attendance.",
      });
    }
  };

  const manualResults = useMemo(() => {
    const q = manualQuery.trim().toLowerCase();
    if (!q) return [];
    return studentsWithFinancials
      .filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          s.nic.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [manualQuery, studentsWithFinancials]);

  const activeMatchedStudent = useMemo(() => {
    if (outcome.state !== "matched") return null;
    return (
      studentsWithFinancials.find((s) => s.id === outcome.student.id) ??
      outcome.student
    );
  }, [outcome, studentsWithFinancials]);

  return (
    <div className="space-y-6">
      {/* Page Title & Threshold Config */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <ScanFace className="h-3.5 w-3.5" />
              Biometric Classroom Checkpoint
            </span>
            <AiServiceBadge
              health={aiHealth}
              onRefresh={refreshAiStatus}
              showModelDetails
            />
          </div>
          {aiHealth.state === "offline" && aiHealth.reason && (
            <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2 text-xs text-rose-800 max-w-2xl">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                <strong>AI Service Offline:</strong> {aiHealth.reason}
              </span>
            </div>
          )}
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Identify Student
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Capture a student&apos;s face via webcam or mobile camera to match
            against enrolled 512-D ArcFace biometric profiles.
          </p>
        </div>

        {/* Recognition Confidence Threshold Control */}
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <SlidersHorizontal className="h-4 w-4 text-indigo-600 shrink-0" />
          <div className="min-w-[185px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">
                Match Threshold
              </span>
              <span className="font-bold text-indigo-700">
                {matchThreshold}%
              </span>
            </div>
            <input
              type="range"
              min={55}
              max={95}
              value={matchThreshold}
              onChange={(e) => setMatchThreshold(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer accent-indigo-600"
              aria-label="Recognition match confidence threshold"
            />
          </div>
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Camera Viewport & Model Info */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    cameraActive
                      ? "bg-emerald-500 animate-pulse"
                      : capturedImage
                      ? "bg-indigo-600"
                      : "bg-slate-300"
                  }`}
                />
                <span className="text-sm font-semibold text-slate-800">
                  {cameraActive
                    ? `Live ${facingMode === "environment" ? "Back" : "Front"} Camera`
                    : capturedImage
                    ? "Aligned Face Frame Ready"
                    : "Camera Standby"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Explicit Front | Back Camera Segmented Toggle */}
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => switchFacingMode("user")}
                    className={`rounded-lg px-2.5 py-1 transition-all ${
                      facingMode === "user"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Front Cam
                  </button>
                  <button
                    type="button"
                    onClick={() => switchFacingMode("environment")}
                    className={`rounded-lg px-2.5 py-1 transition-all ${
                      facingMode === "environment"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Back Cam
                  </button>
                </div>

                {/* Camera Device Selector when multiple cameras exist */}
                {devices.length > 1 && (
                  <select
                    aria-label="Select camera device"
                    value={selectedDeviceId}
                    onChange={(e) => selectCameraDevice(e.target.value)}
                    className="max-w-[160px] truncate rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    {devices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                )}

                <label
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors sm:hidden"
                  title="Capture directly from mobile rear camera"
                >
                  <Smartphone className="h-3.5 w-3.5 text-indigo-600" />
                  Rear Snap
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Viewport Container */}
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-900">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  cameraActive && !capturedImage ? "block" : "hidden"
                } ${isMirrored ? "scale-x-[-1]" : ""}`}
              />

              {capturedImage && (
                <div className="relative flex h-full w-full items-center justify-center bg-slate-950">
                  {/* Soft blurred backdrop so portrait/square aligned photos never leave harsh empty bars or get cropped */}
                  <img
                    src={capturedImage}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl"
                  />
                  <img
                    src={capturedImage}
                    alt="Aligned student face"
                    className="relative z-10 h-full w-full object-contain"
                  />
                  <span className="absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Face Aligned &amp; Ready
                  </span>
                </div>
              )}

              {cameraActive && !capturedImage && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-52 w-40 sm:h-60 sm:w-48 rounded-[999px] border-2 border-dashed border-indigo-400/85 shadow-[0_0_0_9999px_rgba(15,23,42,0.32)]">
                    <div className="absolute top-[38%] left-3 right-3 border-t border-indigo-300/60" />
                  </div>
                </div>
              )}

              {outcome.state === "processing" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/75 backdrop-blur-sm text-white">
                  <Loader2 className="h-10 w-10 animate-spin text-indigo-400" />
                  <p className="mt-3 text-sm font-semibold">
                    Running YuNet 5-Point Alignment &amp; 512-D ArcFace...
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    Comparing multi-pose face embeddings (Threshold:{" "}
                    {matchThreshold}%)
                  </p>
                </div>
              )}

              {!cameraActive && !capturedImage && (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center text-white">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-indigo-300">
                    {cameraError ? (
                      <CameraOff className="h-7 w-7 text-rose-400" />
                    ) : (
                      <Camera className="h-7 w-7" />
                    )}
                  </div>
                  <h3 className="mt-4 text-base font-semibold">
                    {cameraError
                      ? "Camera Access Needed"
                      : "Start Camera to Identify Student"}
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs text-slate-300 leading-relaxed">
                    {cameraError ??
                      "Position a single student clearly inside the frame under balanced classroom lighting."}
                  </p>
                </div>
              )}
            </div>

            {/* Action Buttons Row */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {!capturedImage ? (
                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                  {!cameraActive ? (
                    <>
                      <button
                        type="button"
                        onClick={() => startCamera({ mode: "environment" })}
                        disabled={cameraStarting}
                        className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 disabled:opacity-60 transition-colors"
                      >
                        {cameraStarting && facingMode === "environment" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Camera className="h-4 w-4" />
                        )}
                        Start Back Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => startCamera({ mode: "user" })}
                        disabled={cameraStarting}
                        className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                      >
                        {cameraStarting && facingMode === "user" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Camera className="h-4 w-4 text-indigo-600" />
                        )}
                        Start Front Camera
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleCaptureFace}
                        className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
                      >
                        <ScanFace className="h-4 w-4" />
                        Capture Face
                      </button>
                      <button
                        type="button"
                        onClick={() => switchFacingMode()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                        title="Flip between Front and Back camera"
                      >
                        <FlipHorizontal className="h-4 w-4 text-indigo-600" />
                        Flip
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <CameraOff className="h-4 w-4 text-slate-500" />
                        Stop
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3 w-full">
                  <button
                    type="button"
                    onClick={handleIdentifyStudent}
                    disabled={outcome.state === "processing"}
                    className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 disabled:opacity-60 transition-colors"
                  >
                    {outcome.state === "processing" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ScanFace className="h-4 w-4" />
                    )}
                    Identify Student
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRawImageToAlign(capturedImage);
                      setAlignModalOpen(true);
                    }}
                    disabled={outcome.state === "processing"}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
                  >
                    <Crop className="h-4 w-4" />
                    Adjust / Align
                  </button>
                  <button
                    type="button"
                    onClick={handleRetake}
                    disabled={outcome.state === "processing"}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <RefreshCw className="h-4 w-4 text-slate-500" />
                    Retake Image
                  </button>
                </div>
              )}

              <span className="text-xs text-slate-400">
                OpenCV YuNet single-face enforcement
              </span>
            </div>
          </div>

          {/* Trained Model & Biometric Pipeline Info Card */}
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/45 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Cpu className="h-4 w-4" />
              </div>
              <div className="flex-1 text-xs">
                <h3 className="font-bold text-slate-900">
                  Biometric Pipeline: YuNet 5-Point Alignment +{" "}
                  <code>arcface_w600k_mbf.onnx</code>
                </h3>
                <p className="mt-1 text-slate-600 leading-relaxed">
                  OpenCV YuNet aligns eyes, nose, and mouth corners to a
                  canonical <code>112×112</code> frame and extracts a{" "}
                  <strong>512-D L2-normalized ArcFace embedding</strong>{" "}
                  engineered for cross-day lighting, angle, and camera
                  invariance.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Recognition Result Card + Manual Student Search */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Identification Result
            </h2>

            {outcome.state === "idle" && (
              <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-10 text-center">
                <ScanFace className="h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Awaiting Face Capture or Manual Lookup
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-xs">
                  Capture or upload a student&apos;s face and click{" "}
                  <strong>Identify Student</strong>, or search manually below.
                </p>
              </div>
            )}

            {outcome.state === "processing" && (
              <div className="mt-6 flex flex-col items-center justify-center rounded-xl bg-indigo-50/50 px-5 py-10 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                <p className="mt-3 text-sm font-semibold text-indigo-950">
                  Matching Student Face Embedding...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Verifying similarity score against {matchThreshold}% threshold
                </p>
              </div>
            )}

            {outcome.state === "service_offline" && (
              <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50/80 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-rose-900">
                      AI Service Offline
                    </h3>
                    <p className="text-xs leading-relaxed text-rose-800">
                      {outcome.reason}
                    </p>
                    <button
                      type="button"
                      onClick={() => void refreshAiStatus()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Recheck AI Service
                    </button>
                  </div>
                </div>
              </div>
            )}

            {outcome.state === "no_face" && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/80 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold text-amber-900">
                      No Clear Face Detected
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-amber-800">
                      {outcome.reason}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {outcome.state === "no_match" && (
              <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50/70 p-5">
                <div className="flex items-start gap-3">
                  <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-rose-900">
                      Student Not Found
                    </h3>
                    <p className="text-xs leading-relaxed text-rose-800">
                      {outcome.reason === "Student Not Found"
                        ? "No enrolled student met the biometric similarity threshold. Please retake in clear lighting or use Manual Student Lookup below."
                        : outcome.reason}
                    </p>
                    {outcome.confidence !== undefined &&
                      outcome.confidence > 0 && (
                        <p className="text-[11px] font-medium text-rose-700">
                          Closest match score ({outcome.confidence}%) was below
                          required threshold ({matchThreshold}%).
                        </p>
                      )}
                  </div>
                </div>
              </div>
            )}

            {outcome.state === "multiple_faces" && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/80 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold text-amber-900">
                      Multiple Faces Detected
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-amber-800">
                      More than one face was detected in the frame. Please ask
                      other students to step back and capture only{" "}
                      <strong>one student&apos;s face</strong>.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {outcome.state === "matched" && activeMatchedStudent && (
              <div className="mt-4 space-y-4">
                <div className="flex items-center justify-between rounded-xl bg-emerald-50/90 px-3.5 py-2.5 ring-1 ring-inset ring-emerald-600/20">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    {outcome.source === "camera"
                      ? "AI Biometric Match Verified"
                      : "Selected via Manual Lookup"}
                  </span>
                  {outcome.source === "camera" && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-emerald-700 shadow-sm">
                      {outcome.confidence.toFixed(1)}% Similarity
                    </span>
                  )}
                </div>

                {outcome.source === "camera" && outcome.uncertain && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Borderline Match Confidence:</strong> Please
                      visually verify the student&apos;s identity below before
                      clicking <strong>Confirm &amp; Mark Attendance</strong>.
                    </span>
                  </div>
                )}

                {/* Student Identity Summary */}
                <div className="flex items-center gap-3.5">
                  {activeMatchedStudent.facePreviewUrl ? (
                    <img
                      src={activeMatchedStudent.facePreviewUrl}
                      alt={activeMatchedStudent.fullName}
                      className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-2 ring-emerald-200"
                    />
                  ) : (
                    <div
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${activeMatchedStudent.avatarColor} text-lg font-bold text-white shadow-sm`}
                    >
                      {getInitials(activeMatchedStudent.fullName)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-lg font-bold text-slate-900">
                        {activeMatchedStudent.fullName}
                      </h3>
                      <PaymentStatusBadge
                        status={activeMatchedStudent.paymentStatus}
                      />
                    </div>
                    <p className="text-xs font-mono text-slate-500">
                      ID: {activeMatchedStudent.studentId}
                    </p>
                  </div>
                </div>

                {/* All Required Student Fields */}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-xs">
                  <div className="col-span-2">
                    <dt className="text-slate-500">Batch</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {activeMatchedStudent.batchName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Course</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {activeMatchedStudent.course}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Phone Number</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {activeMatchedStudent.phone}
                    </dd>
                  </div>
                  <div className="col-span-2 flex items-center justify-between border-t border-slate-200/70 pt-2.5">
                    <div>
                      <dt className="text-slate-500">NIC Number</dt>
                      <dd className="mt-0.5 font-mono font-medium text-slate-800">
                        {revealNic
                          ? activeMatchedStudent.nic
                          : maskNIC(activeMatchedStudent.nic)}
                      </dd>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRevealNic((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      title={
                        currentUser?.role === "Admin"
                          ? "Reveal or mask NIC"
                          : "Authorized staff reveal"
                      }
                    >
                      {revealNic ? (
                        <>
                          <EyeOff className="h-3 w-3" /> Hide
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" /> Reveal
                        </>
                      )}
                    </button>
                  </div>
                </dl>

                {/* Financial Summary Box */}
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200/80 bg-white p-3 text-center">
                  <div>
                    <p className="text-[11px] text-slate-500">Course Fee</p>
                    <p className="mt-0.5 text-xs font-bold text-slate-900">
                      {formatLKR(activeMatchedStudent.totalCourseFee)}
                    </p>
                  </div>
                  <div className="border-x border-slate-100">
                    <p className="text-[11px] text-slate-500">Amount Paid</p>
                    <p className="mt-0.5 text-xs font-bold text-emerald-700">
                      {formatLKR(activeMatchedStudent.totalPaid)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Balance Due</p>
                    <p
                      className={`mt-0.5 text-xs font-bold ${
                        activeMatchedStudent.remainingBalance > 0
                          ? "text-rose-600"
                          : "text-slate-800"
                      }`}
                    >
                      {formatLKR(
                        Math.max(0, activeMatchedStudent.remainingBalance)
                      )}
                    </p>
                  </div>
                </div>

                {attendanceFeedback && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                      attendanceFeedback.type === "success"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {attendanceFeedback.message}
                  </div>
                )}

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() =>
                      handleConfirmAttendance(
                        activeMatchedStudent,
                        outcome.source
                      )
                    }
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                  >
                    <UserCheck className="h-4 w-4" />
                    Confirm &amp; Mark Attendance
                  </button>
                  <Link
                    href={`/students/${activeMatchedStudent.id}`}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Full Profile
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Manual Student Search Fallback */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Manual Student Lookup (Fallback / Opt-Out)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              For students without biometric consent or manual search by ID/NIC.
            </p>

            <div className="relative mt-3.5">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Search by name, Student ID (FT-2026-...), or NIC..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            {manualQuery.trim() !== "" && (
              <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100">
                {manualResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-500">
                    No student records match &ldquo;{manualQuery}&rdquo;.
                  </p>
                ) : (
                  manualResults.map((stu) => (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => handleSelectManualStudent(stu)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left hover:bg-indigo-50/50 transition-colors"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {stu.fullName}{" "}
                          <span className="font-mono font-normal text-slate-500">
                            ({stu.studentId})
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {stu.batchName}
                        </p>
                      </div>
                      <PaymentStatusBadge status={stu.paymentStatus} />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Photo Alignment & Verification Modal */}
      <FacePhotoAlignerModal
        open={alignModalOpen}
        rawImage={rawImageToAlign}
        onClose={() => setAlignModalOpen(false)}
        onConfirmAligned={(alignedUrl) => {
          setCapturedImage(alignedUrl);
          setRawImageToAlign(alignedUrl);
          setAlignModalOpen(false);
          setOutcome({ state: "idle" });
          setAttendanceFeedback(null);
        }}
        title="Align Student Photo for Identification"
      />
    </div>
  );
}
