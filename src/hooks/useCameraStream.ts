"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraFacing = "user" | "environment";

export interface VideoDeviceOption {
  deviceId: string;
  label: string;
}

function isRearLabel(label: string): boolean {
  return /back|rear|environment|world|2,\s*facing\s*back|external|usb/i.test(
    label
  );
}

function isFrontLabel(label: string): boolean {
  return /front|user|facetime|integrated|0,\s*facing\s*front/i.test(label);
}

export function useCameraStream(defaultFacing: CameraFacing = "user") {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacing>(defaultFacing);
  const [devices, setDevices] = useState<VideoDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [cameraError, setCameraError] = useState<string | null>(null);

  const refreshDevices = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return [];
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all
        .filter((d) => d.kind === "videoinput")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setDevices(videoInputs);
      return videoInputs;
    } catch {
      return [];
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const attachStream = useCallback(
    async (mediaStream: MediaStream, fallbackMode: CameraFacing) => {
      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play().catch(() => {});
      }

      const videoTrack = mediaStream.getVideoTracks()[0];
      const settings = videoTrack?.getSettings?.() ?? {};
      const activeId = settings.deviceId || "";
      if (activeId) {
        setSelectedDeviceId(activeId);
      }

      const detectedFacing = settings.facingMode;
      const trackLabel = videoTrack?.label || "";
      if (detectedFacing === "environment" || isRearLabel(trackLabel)) {
        setFacingMode("environment");
      } else if (detectedFacing === "user" || isFrontLabel(trackLabel)) {
        setFacingMode("user");
      } else {
        setFacingMode(fallbackMode);
      }

      setCameraActive(true);
      await refreshDevices();
    },
    [refreshDevices]
  );

  const startCamera = useCallback(
    async (opts?: { mode?: CameraFacing; deviceId?: string }) => {
      const targetMode = opts?.mode ?? facingMode;
      const targetDeviceId = opts?.deviceId;

      setCameraError(null);
      setCameraStarting(true);
      stopCamera();

      // Allow mobile camera hardware lock to release cleanly before opening another lens
      await new Promise((r) => setTimeout(r, 100));

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          "Camera API is blocked in this browser context (note: mobile browsers require HTTPS or localhost). You can also upload a photo directly."
        );
        setCameraStarting(false);
        return;
      }

      const candidateConstraints: MediaStreamConstraints[] = [];

      if (targetDeviceId) {
        candidateConstraints.push({
          video: {
            deviceId: { exact: targetDeviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } else {
        // 1. Try exact facingMode first so mobile browsers actually switch to the Rear lens!
        candidateConstraints.push({
          video: {
            facingMode: { exact: targetMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        // 2. If we already enumerated devices, look for a matching rear/front camera deviceId
        const knownDevices = devices.length > 0 ? devices : await refreshDevices();
        if (targetMode === "environment") {
          const rearMatch =
            knownDevices.find((d) => isRearLabel(d.label)) ||
            (knownDevices.length > 1
              ? knownDevices[knownDevices.length - 1]
              : undefined);
          if (rearMatch?.deviceId) {
            candidateConstraints.push({
              video: {
                deviceId: { exact: rearMatch.deviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });
          }
        } else {
          const frontMatch =
            knownDevices.find((d) => isFrontLabel(d.label)) || knownDevices[0];
          if (frontMatch?.deviceId) {
            candidateConstraints.push({
              video: {
                deviceId: { exact: frontMatch.deviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });
          }
        }

        // 3. Soft facingMode fallback (works on single-webcam laptops)
        candidateConstraints.push({
          video: {
            facingMode: targetMode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        // 4. Generic video fallback
        candidateConstraints.push({ video: true, audio: false });
      }

      let lastErr: unknown = null;
      for (const constraint of candidateConstraints) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(constraint);
          await attachStream(stream, targetMode);
          setCameraStarting(false);
          return;
        } catch (err) {
          lastErr = err;
          const errName = err instanceof Error ? err.name : "";
          // Stop immediately if user explicitly denied camera permission
          if (
            errName === "NotAllowedError" ||
            errName === "PermissionDeniedError"
          ) {
            break;
          }
        }
      }

      const errName = lastErr instanceof Error ? lastErr.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setCameraError(
          "Camera permission was denied. Please allow camera access in your browser settings or upload a photo."
        );
      } else if (errName === "NotFoundError") {
        setCameraError(
          "No camera hardware detected on this device. Connect a camera or upload a photo."
        );
      } else {
        setCameraError(
          "Unable to open selected camera. Close any other app using the camera or try switching camera."
        );
      }
      setCameraStarting(false);
    },
    [facingMode, devices, stopCamera, refreshDevices, attachStream]
  );

  const switchFacingMode = useCallback(
    async (explicitMode?: CameraFacing) => {
      const nextMode: CameraFacing =
        explicitMode ?? (facingMode === "user" ? "environment" : "user");
      setFacingMode(nextMode);

      if (cameraActive) {
        // If there are multiple cameras and exact facingMode isn't supported (e.g. desktop + USB cam), cycle deviceId
        if (!explicitMode && devices.length > 1) {
          const currentIdx = devices.findIndex(
            (d) => d.deviceId === selectedDeviceId
          );
          const matchingByLabel = devices.find((d) =>
            nextMode === "environment"
              ? isRearLabel(d.label)
              : isFrontLabel(d.label)
          );
          if (
            matchingByLabel &&
            matchingByLabel.deviceId !== selectedDeviceId
          ) {
            await startCamera({
              mode: nextMode,
              deviceId: matchingByLabel.deviceId,
            });
            return;
          }
          if (currentIdx !== -1) {
            const nextDevice = devices[(currentIdx + 1) % devices.length];
            await startCamera({
              mode: nextMode,
              deviceId: nextDevice.deviceId,
            });
            return;
          }
        }
        await startCamera({ mode: nextMode });
      }
    },
    [facingMode, cameraActive, devices, selectedDeviceId, startCamera]
  );

  const selectCameraDevice = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      const chosen = devices.find((d) => d.deviceId === deviceId);
      const inferredMode: CameraFacing =
        chosen && isRearLabel(chosen.label) ? "environment" : "user";
      setFacingMode(inferredMode);
      await startCamera({ mode: inferredMode, deviceId });
    },
    [devices, startCamera]
  );

  const captureFrame = useCallback((quality = 0.92): string | null => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  }, []);

  useEffect(() => {
    refreshDevices();
    return () => {
      stopCamera();
    };
  }, [refreshDevices, stopCamera]);

  return {
    videoRef,
    cameraActive,
    cameraStarting,
    cameraError,
    facingMode,
    isMirrored: facingMode === "user",
    devices,
    selectedDeviceId,
    startCamera,
    stopCamera,
    switchFacingMode,
    selectCameraDevice,
    captureFrame,
  };
}
