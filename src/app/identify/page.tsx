"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  EyeOff,
  FlipHorizontal,
  Info,
  Loader2,
  RefreshCw,
  ScanFace,
  Search,
  SlidersHorizontal,
  Upload,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { formatLKR, getInitials, maskNIC } from "@/lib/utils";
import { PaymentStatusBadge } from "@/components/ui/Badge";
import { StudentWithFinancials } from "@/types";

type PreviewSimulationMode =
  | "unconnected"
  | "matched"
  | "no_match"
  | "multiple_faces";

type RecognitionOutcome =
  | { state: "idle" }
  | { state: "processing" }
  | {
      state: "matched";
      student: StudentWithFinancials;
      confidence: number;
      source: "camera" | "manual";
    }
  | { state: "no_match"; reason: string; confidence?: number }
  | { state: "multiple_faces" };

export default function IdentifyStudentPage() {
  const {
    studentsWithFinancials,
    matchThreshold,
    setMatchThreshold,
    markAttendance,
    identifyFaceViaApi,
    logIdentificationAttempt,
    currentUser,
  } = useFaceTrack();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  // UI Preview Simulator state (strictly opt-in; never randomly picks a student!)
  const [simMode, setSimMode] = useState<PreviewSimulationMode>("unconnected");
  const [simStudentId, setSimStudentId] = useState<string>(
    studentsWithFinancials.find((s) => s.faceRegistered)?.studentId ??
      studentsWithFinancials[0]?.studentId ??
      ""
  );
  const [simConfidence, setSimConfidence] = useState<number>(95.4);

  const [outcome, setOutcome] = useState<RecognitionOutcome>({ state: "idle" });
  const [revealNic, setRevealNic] = useState(false);
  const [attendanceFeedback, setAttendanceFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Manual Search Fallback (for students who opt out of biometrics or fallback lookup)
  const [manualQuery, setManualQuery] = useState("");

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

  const startCamera = useCallback(
    async (mode: "user" | "environment" = facingMode) => {
      setCameraError(null);
      setCameraStarting(true);
      stopCamera();

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          "Browser MediaDevices API is unavailable in this browser context. You can upload a snapshot image or use Manual Student Search below."
        );
        setCameraStarting(false);
        return;
      }

      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = mediaStream;
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
      } catch (err) {
        const errName = err instanceof Error ? err.name : "";
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          setCameraError(
            "Camera permission was denied. Please allow camera access in your browser address bar, upload a test photo, or search manually below."
          );
        } else if (errName === "NotFoundError") {
          setCameraError(
            "No camera device detected on this machine. Upload a sample student image or use Manual Student Search."
          );
        } else {
          setCameraError(
            "Unable to start camera stream. Check if another application is using your webcam, or upload a frame to preview the workflow."
          );
        }
      } finally {
        setCameraStarting(false);
      }
    },
    [facingMode, stopCamera]
  );

  useEffect(() => {
    if (!simStudentId && studentsWithFinancials.length > 0) {
      const firstEnrolled =
        studentsWithFinancials.find((s) => s.faceRegistered) ??
        studentsWithFinancials[0];
      if (firstEnrolled) setSimStudentId(firstEnrolled.studentId);
    }
  }, [studentsWithFinancials, simStudentId]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleSwitchCamera = async () => {
    const nextMode = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextMode);
    if (cameraActive) {
      await startCamera(nextMode);
    }
  };

  const handleCaptureFace = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setCapturedImage(dataUrl);
    setOutcome({ state: "idle" });
    setAttendanceFeedback(null);
    stopCamera();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCapturedImage(reader.result);
        setOutcome({ state: "idle" });
        setAttendanceFeedback(null);
        stopCamera();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setOutcome({ state: "idle" });
    setAttendanceFeedback(null);
    startCamera(facingMode);
  };

  const handleIdentifyStudent = async () => {
    if (!capturedImage) return;
    setOutcome({ state: "processing" });
    setAttendanceFeedback(null);
    setRevealNic(false);

    const nowLabel = new Date().toLocaleString("en-GB", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    if (simMode === "unconnected") {
      // Live backend API call (/api/face/identify -> FastAPI AI service + MongoDB)
      const apiRes = await identifyFaceViaApi(capturedImage, matchThreshold);
      if (apiRes.status === "matched" && apiRes.student) {
        setOutcome({
          state: "matched",
          student: apiRes.student,
          confidence: apiRes.confidence ?? matchThreshold,
          source: "camera",
        });
      } else if (apiRes.status === "multiple_faces") {
        setOutcome({ state: "multiple_faces" });
      } else {
        setOutcome({
          state: "no_match",
          reason:
            apiRes.message ||
            "No matching student found. Please try again or search manually.",
          confidence: apiRes.confidence,
        });
      }
      return;
    }

    if (simMode === "multiple_faces") {
      await logIdentificationAttempt({
        studentId: null,
        studentName: "Multiple Faces Frame",
        batchName: "—",
        identifiedAt: nowLabel,
        confidenceScore: null,
        result: "Multiple Faces",
        attendanceStatus: "N/A",
      });
      setOutcome({ state: "multiple_faces" });
      return;
    }

    if (simMode === "no_match") {
      await logIdentificationAttempt({
        studentId: null,
        studentName: "Unrecognized Individual",
        batchName: "—",
        identifiedAt: nowLabel,
        confidenceScore: 48.5,
        result: "No Match",
        attendanceStatus: "N/A",
      });
      setOutcome({
        state: "no_match",
        reason:
          "No matching student found. Please try again or search manually.",
        confidence: 48.5,
      });
      return;
    }

    const targetStudent = studentsWithFinancials.find(
      (s) => s.studentId === simStudentId
    );
    if (!targetStudent || simConfidence < matchThreshold) {
      await logIdentificationAttempt({
        studentId: null,
        studentName: "Below Threshold Frame",
        batchName: "—",
        identifiedAt: nowLabel,
        confidenceScore: simConfidence,
        result: "No Match",
        attendanceStatus: "N/A",
      });
      setOutcome({
        state: "no_match",
        reason:
          "No matching student found. Please try again or search manually.",
        confidence: simConfidence,
      });
      return;
    }

    await logIdentificationAttempt({
      studentId: targetStudent.studentId,
      studentName: targetStudent.fullName,
      batchName: targetStudent.batchName,
      identifiedAt: nowLabel,
      confidenceScore: simConfidence,
      result: "Matched",
      attendanceStatus: "Pending",
    });

    setOutcome({
      state: "matched",
      student: targetStudent,
      confidence: simConfidence,
      source: "camera",
    });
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
        message: `Attendance saved to MongoDB for ${stu.fullName} (${stu.batchName}) at ${res.record?.time}.`,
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

  // Keep matched student financials live if a payment was added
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
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <ScanFace className="h-3.5 w-3.5" />
            Biometric Classroom Checkpoint
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Identify Student
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Capture a student&apos;s face via webcam or mobile camera to retrieve
            batch details, fee balances, and confirm class attendance.
          </p>
        </div>

        {/* Recognition Confidence Threshold Control */}
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <SlidersHorizontal className="h-4 w-4 text-indigo-600 shrink-0" />
          <div className="min-w-[180px]">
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
              min={60}
              max={98}
              value={matchThreshold}
              onChange={(e) => setMatchThreshold(Number(e.target.value))}
              className="mt-1.5 h-1.5 w-full cursor-pointer accent-indigo-600"
              aria-label="Recognition match confidence threshold"
            />
          </div>
        </div>
      </div>

      {/* Main Two-Column Grid: Camera Left, Result & Manual Lookup Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Camera Viewport & Controls */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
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
                    ? `Live Camera (${facingMode === "user" ? "Front" : "Rear"})`
                    : capturedImage
                    ? "Captured Face Frame Ready"
                    : "Camera Standby"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  title="Switch between front and rear camera on mobile"
                >
                  <FlipHorizontal className="h-3.5 w-3.5" />
                  Switch Camera
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Frame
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
              {/* Video Element */}
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  cameraActive && !capturedImage ? "block" : "hidden"
                } ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
              />

              {/* Captured Image Preview */}
              {capturedImage && (
                <img
                  src={capturedImage}
                  alt="Captured student face"
                  className="h-full w-full object-cover"
                />
              )}

              {/* Face Framing Guide Overlay when camera or image is visible */}
              {(cameraActive || capturedImage) && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-52 w-40 sm:h-60 sm:w-48 rounded-3xl border-2 border-dashed border-indigo-400/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.28)]" />
                </div>
              )}

              {/* Processing Scanning Overlay */}
              {outcome.state === "processing" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/75 backdrop-blur-sm text-white">
                  <Loader2 className="h-10 w-10 animate-spin text-indigo-400" />
                  <p className="mt-3 text-sm font-semibold">
                    Analyzing Facial Landmarks &amp; Embeddings...
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    Comparing against registered student embeddings (Threshold:{" "}
                    {matchThreshold}%)
                  </p>
                </div>
              )}

              {/* Idle Placeholder */}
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

            <canvas ref={canvasRef} className="hidden" />

            {/* Action Buttons Row */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {!capturedImage ? (
                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      disabled={cameraStarting}
                      className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 disabled:opacity-60 transition-colors"
                    >
                      {cameraStarting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Camera className="h-4 w-4" />
                      )}
                      Start Camera
                    </button>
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
                Single-face capture enforced
              </span>
            </div>
          </div>

          {/* Frontend UI State Simulator (Clearly separated, opt-in only, never random!) */}
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
            <div className="flex items-start gap-2.5">
              <Info className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
              <div className="flex-1 space-y-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-950">
                    Frontend UI State Preview (FastAPI AI Not Connected Yet)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    FaceTrack never guesses or randomly returns a student. Choose
                    a UI state below if you want to preview how matched profiles,
                    threshold rejections, or multi-face alerts render after
                    clicking <strong>Identify Student</strong>.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Recognition Response State
                    </label>
                    <select
                      value={simMode}
                      onChange={(e) =>
                        setSimMode(e.target.value as PreviewSimulationMode)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="unconnected">
                        Default (AI Service Offline – Safe No Match)
                      </option>
                      <option value="matched">
                        Preview Matched Student Profile
                      </option>
                      <option value="no_match">
                        Preview &ldquo;No Matching Student Found&rdquo;
                      </option>
                      <option value="multiple_faces">
                        Preview &ldquo;Multiple Faces Detected&rdquo; Alert
                      </option>
                    </select>
                  </div>

                  {simMode === "matched" && (
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Select Enrolled Face Profile to Preview
                        </label>
                        <select
                          value={simStudentId}
                          onChange={(e) => setSimStudentId(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                        >
                          {studentsWithFinancials
                            .filter((s) => s.faceRegistered)
                            .map((s) => (
                              <option key={s.id} value={s.studentId}>
                                {s.fullName} ({s.studentId})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>Simulated Score: {simConfidence}%</span>
                        <input
                          type="range"
                          min={50}
                          max={99}
                          step={0.5}
                          value={simConfidence}
                          onChange={(e) =>
                            setSimConfidence(Number(e.target.value))
                          }
                          className="w-28 accent-indigo-600"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Recognition Result Card + Manual Student Search */}
        <div className="space-y-5 lg:col-span-5">
          {/* Recognition Result Display */}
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
                  Capture a student&apos;s face and click{" "}
                  <strong>Identify Student</strong>, or use the manual search box
                  below.
                </p>
              </div>
            )}

            {outcome.state === "processing" && (
              <div className="mt-6 flex flex-col items-center justify-center rounded-xl bg-indigo-50/50 px-5 py-10 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                <p className="mt-3 text-sm font-semibold text-indigo-950">
                  Matching Student Profile...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Verifying confidence score against {matchThreshold}% threshold
                </p>
              </div>
            )}

            {outcome.state === "no_match" && (
              <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50/70 p-5">
                <div className="flex items-start gap-3">
                  <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold text-rose-900">
                      No Matching Student Found
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-rose-800">
                      No matching student found. Please try again or search
                      manually.
                    </p>
                    {outcome.confidence !== undefined && (
                      <p className="mt-2 text-[11px] font-medium text-rose-700">
                        Highest match score ({outcome.confidence.toFixed(1)}%) was
                        below required threshold ({matchThreshold}%).
                      </p>
                    )}
                    {simMode === "unconnected" && (
                      <p className="mt-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-600 border border-rose-100">
                        Tip: Use Manual Search below or switch the UI Preview
                        dropdown on the left to inspect a matched student card.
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
                {/* Matched Header Banner */}
                <div className="flex items-center justify-between rounded-xl bg-emerald-50/90 px-3.5 py-2.5 ring-1 ring-inset ring-emerald-600/20">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    {outcome.source === "camera"
                      ? "Biometric Match Verified"
                      : "Selected via Manual Lookup"}
                  </span>
                  {outcome.source === "camera" && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-emerald-700 shadow-sm">
                      {outcome.confidence.toFixed(1)}% Match
                    </span>
                  )}
                </div>

                {/* Student Identity Summary */}
                <div className="flex items-center gap-3.5">
                  <div
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${activeMatchedStudent.avatarColor} text-lg font-bold text-white shadow-sm`}
                  >
                    {getInitials(activeMatchedStudent.fullName)}
                  </div>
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
                      {formatLKR(Math.max(0, activeMatchedStudent.remainingBalance))}
                    </p>
                  </div>
                </div>

                {/* Attendance Confirmation Feedback */}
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

                {/* Confirm Attendance + View Full Profile Actions */}
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() =>
                      handleConfirmAttendance(activeMatchedStudent, outcome.source)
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
              For students without biometric consent or if classroom lighting
              prevents camera recognition.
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
    </div>
  );
}
