"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Crop,
  FlipHorizontal,
  Loader2,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { useCameraStream } from "@/hooks/useCameraStream";
import { formatLKR, validateSriLankanNIC } from "@/lib/utils";
import { FacePhotoAlignerModal } from "@/components/ui/FacePhotoAlignerModal";
import { FaceCaptureSample, PaymentMethod } from "@/types";

const MIN_FACE_SAMPLES = 3;
const MAX_FACE_SAMPLES = 5;

const ANGLE_PRESETS = [
  "Front – Neutral Expression",
  "Slight Left Turn (15°)",
  "Slight Right Turn (15°)",
  "Chin Slightly Elevated",
  "Balanced Classroom Lighting",
];

async function computeGrayscaleSignature(dataUrl: string): Promise<number[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 32;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve([]);
        return;
      }
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);
      const gray: number[] = [];
      for (let i = 0; i < data.length; i += 4) {
        gray.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      }
      resolve(gray);
    };
    img.onerror = () => resolve([]);
    img.src = dataUrl;
  });
}

function meanAbsPixelDiff(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 999;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.abs(a[i] - b[i]);
  }
  return sum / a.length;
}

export default function StudentRegistrationPage() {
  const { batches, students, addStudent } = useFaceTrack();

  const defaultBatch = batches[0];

  const [fullName, setFullName] = useState("");
  const [nic, setNic] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [batchId, setBatchId] = useState(defaultBatch?.id ?? "");
  const [course, setCourse] = useState(defaultBatch?.courseName ?? "");
  const [registrationDate, setRegistrationDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [totalCourseFee, setTotalCourseFee] = useState<number>(
    defaultBatch?.courseFee ?? 30000
  );
  const [initialPayment, setInitialPayment] = useState<number>(0);
  const [initialPaymentMethod, setInitialPaymentMethod] =
    useState<PaymentMethod>("Cash");
  const [studentStatus, setStudentStatus] = useState<"Active" | "Inactive">(
    "Active"
  );

  // Face registration states
  const [faceConsent, setFaceConsent] = useState(true);
  const [captures, setCaptures] = useState<FaceCaptureSample[]>([]);
  const [captureWarning, setCaptureWarning] = useState<string | null>(null);
  const [rawSampleToAlign, setRawSampleToAlign] = useState<string | null>(null);
  const [editingCaptureId, setEditingCaptureId] = useState<string | null>(null);
  const [alignModalOpen, setAlignModalOpen] = useState(false);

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

  // Submission states
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [registeredStudentInfo, setRegisteredStudentInfo] = useState<{
    id: string;
    studentId: string;
    fullName: string;
  } | null>(null);

  useEffect(() => {
    if (!batchId && batches.length > 0) {
      setBatchId(batches[0].id);
      setCourse(batches[0].courseName);
      setTotalCourseFee(batches[0].courseFee);
    }
  }, [batches, batchId]);

  // Live duplicate NIC check
  const duplicateNicStudent = useMemo(() => {
    const normalized = nic.trim().toUpperCase();
    if (!normalized) return null;
    return students.find((s) => s.nic.trim().toUpperCase() === normalized);
  }, [nic, students]);

  const handleBatchChange = (newBatchId: string) => {
    setBatchId(newBatchId);
    const found = batches.find((b) => b.id === newBatchId);
    if (found) {
      setCourse(found.courseName);
      setTotalCourseFee(found.courseFee);
    }
  };

  const addAlignedSample = async (alignedDataUrl: string) => {
    setCaptureWarning(null);
    if (editingCaptureId) {
      setCaptures((prev) =>
        prev.map((c) =>
          c.id === editingCaptureId ? { ...c, dataUrl: alignedDataUrl } : c
        )
      );
      setEditingCaptureId(null);
      return;
    }

    if (captures.length >= MAX_FACE_SAMPLES) {
      setCaptureWarning(
        `Maximum ${MAX_FACE_SAMPLES} face samples reached. Remove a sample if you want to retake an angle.`
      );
      return;
    }

    // Check against near-duplicate identical frames before adding
    const newSig = await computeGrayscaleSignature(alignedDataUrl);
    if (newSig.length > 0 && captures.length > 0) {
      const existingSigs = await Promise.all(
        captures.map((c) => computeGrayscaleSignature(c.dataUrl))
      );
      const isDuplicate = existingSigs.some(
        (sig) => meanAbsPixelDiff(newSig, sig) < 4.2
      );
      if (isDuplicate) {
        setCaptureWarning(
          "Duplicate frame skipped: please turn the student's head slightly (10°–15°) or adjust expression before capturing the next sample."
        );
        return;
      }
    }

    const nextAngle =
      ANGLE_PRESETS[captures.length] ?? `Angle Sample #${captures.length + 1}`;
    setCaptures((prev) => [
      ...prev,
      {
        id: `cap-${Date.now()}`,
        angleLabel: nextAngle,
        dataUrl: alignedDataUrl,
        capturedAt: new Date().toLocaleTimeString(),
      },
    ]);
  };

  const handleCaptureSample = async () => {
    setCaptureWarning(null);
    if (captures.length >= MAX_FACE_SAMPLES) {
      setCaptureWarning(
        `Maximum ${MAX_FACE_SAMPLES} face samples captured. Ready to save registration.`
      );
      return;
    }
    const dataUrl = captureFrame(0.92);
    if (!dataUrl) return;

    // Automatically check face alignment & auto-center webcam capture
    try {
      const res = await fetch("/api/face/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl, autoAlign: true }),
      });
      const vData = await res.json();
      if (vData.aligned && vData.alignedImage) {
        setEditingCaptureId(null);
        await addAlignedSample(vData.alignedImage);
        return;
      }
      setEditingCaptureId(null);
      setRawSampleToAlign(dataUrl);
      setAlignModalOpen(true);
      return;
    } catch {
      await addAlignedSample(dataUrl);
    }
  };

  const handleUploadSample = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setEditingCaptureId(null);
        setRawSampleToAlign(reader.result);
        setAlignModalOpen(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const removeCapture = (id: string) => {
    setCaptures((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim()) {
      setFormError("Please enter the student's full name.");
      return;
    }
    if (!validateSriLankanNIC(nic)) {
      setFormError(
        "Please enter a valid Sri Lankan NIC number (e.g. 200714502891 or 992841293V)."
      );
      return;
    }
    if (duplicateNicStudent) {
      setFormError(
        `Duplicate NIC detected: ${nic.toUpperCase()} is already registered to ${duplicateNicStudent.fullName} (${duplicateNicStudent.studentId}).`
      );
      return;
    }
    if (!phone.trim()) {
      setFormError("Please enter a contact phone number.");
      return;
    }
    if (!batchId) {
      setFormError("Please create and select an active batch first.");
      return;
    }
    if (faceConsent && captures.length < MIN_FACE_SAMPLES) {
      setFormError(
        `Please capture ${MIN_FACE_SAMPLES} to ${MAX_FACE_SAMPLES} clear face samples from slightly different angles (currently ${captures.length}), or uncheck Biometric Consent for manual lookup only.`
      );
      return;
    }

    setSubmitting(true);
    const res = await addStudent({
      fullName,
      nic,
      phone,
      address,
      course,
      batchId,
      registrationDate,
      totalCourseFee: Number(totalCourseFee) || 0,
      initialPayment: Number(initialPayment) || 0,
      initialPaymentMethod,
      studentStatus,
      faceConsent,
      faceRegistered: faceConsent && captures.length > 0,
      faceSamplesCount: faceConsent ? captures.length : 0,
      facePreviewUrl: faceConsent ? captures[0]?.dataUrl : undefined,
      faceImages: faceConsent ? captures.map((c) => c.dataUrl) : [],
    });
    setSubmitting(false);

    if (!res.ok || !res.student) {
      setFormError(res.error ?? "Failed to register student.");
      return;
    }

    stopCamera();
    setRegisteredStudentInfo({
      id: res.student.id,
      studentId: res.student.studentId,
      fullName: res.student.fullName,
    });

    // Reset form for another registration
    setFullName("");
    setNic("");
    setPhone("");
    setAddress("");
    setInitialPayment(0);
    setCaptures([]);
  };

  const nextRecommendedAngle =
    ANGLE_PRESETS[captures.length] ?? "Additional Lighting Variation";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/students"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Student Directory
          </Link>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Student Registration &amp; Face Enrollment
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Enroll a new student, configure course fees in LKR, and capture
            multi-angle facial samples.
          </p>
        </div>
      </div>

      {/* Registration Success Banner */}
      {registeredStudentInfo && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-emerald-950">
                  Student Registered Successfully!
                </h3>
                <p className="mt-0.5 text-xs text-emerald-800">
                  <strong>{registeredStudentInfo.fullName}</strong> has been
                  assigned Student ID{" "}
                  <span className="font-mono font-bold">
                    {registeredStudentInfo.studentId}
                  </span>
                  .
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Link
                href={`/students/${registeredStudentInfo.id}`}
                className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
              >
                View Student Profile
              </Link>
              <button
                type="button"
                onClick={() => setRegisteredStudentInfo(null)}
                className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {formError && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-xs font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Academic, Personal & Financial Form */}
        <div className="space-y-6 lg:col-span-7">
          {/* Personal Information Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              1. Personal &amp; Identity Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Kavindu Rashmika Perera"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  NIC Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nic}
                  onChange={(e) => setNic(e.target.value)}
                  placeholder="e.g. 200714502891 or 992841293V"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono focus:outline-none ${duplicateNicStudent
                    ? "border-rose-400 bg-rose-50/40 text-rose-900"
                    : "border-slate-200 text-slate-900 focus:border-indigo-500"
                    }`}
                />
                {duplicateNicStudent && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">
                    Already registered under {duplicateNicStudent.fullName} (
                    {duplicateNicStudent.studentId})
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 077 412 8930"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Residential Address
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address, town, and district"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Academic & Fee Details Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              2. Batch, Course &amp; Fee Structure (LKR)
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assign Batch <span className="text-rose-500">*</span>
                </label>
                <select
                  value={batchId}
                  onChange={(e) => handleBatchChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchName} ({formatLKR(b.courseFee)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Course Name
                </label>
                <input
                  type="text"
                  required
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Registration Date
                </label>
                <input
                  type="date"
                  required
                  value={registrationDate}
                  onChange={(e) => setRegistrationDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Total Course Fee (Rs.)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={totalCourseFee}
                  onChange={(e) => setTotalCourseFee(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Initial Payment Today (Rs.)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={initialPayment}
                  onChange={(e) => setInitialPayment(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-emerald-700 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Initial Payment Method
                </label>
                <select
                  value={initialPaymentMethod}
                  onChange={(e) =>
                    setInitialPaymentMethod(e.target.value as PaymentMethod)
                  }
                  disabled={initialPayment <= 0}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-400 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Online Payment">Online Payment</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Student Status
                </label>
                <select
                  value={studentStatus}
                  onChange={(e) =>
                    setStudentStatus(e.target.value as "Active" | "Inactive")
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>

            {/* Live Balance Calculation Preview */}
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-xs">
              <span className="text-slate-600">
                Remaining Balance After Registration:
              </span>
              <span className="text-sm font-bold text-slate-900">
                {formatLKR(Math.max(0, totalCourseFee - initialPayment))}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Multi-Angle Face Registration */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  3. Biometric Face Registration
                </h2>
                <p className="text-xs text-slate-500">
                  Capture 3–5 clear poses for cross-day ArcFace identification
                </p>
              </div>
              <ScanFace className="h-5 w-5 text-indigo-600" />
            </div>

            {/* Consent Checkbox */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
              <input
                type="checkbox"
                checked={faceConsent}
                onChange={(e) => {
                  setFaceConsent(e.target.checked);
                  if (!e.target.checked) stopCamera();
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">
                  Biometric Consent Obtained:
                </strong>{" "}
                Student/guardian consents to generating encrypted facial
                embeddings for classroom identification. (Uncheck if opting for
                manual search only.)
              </span>
            </label>

            {faceConsent && (
              <>
                {/* Front | Back Camera Mode & Device Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => switchFacingMode("user")}
                      className={`rounded-lg px-2.5 py-1 transition-all ${facingMode === "user"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                        }`}
                    >
                      Front Cam
                    </button>
                    <button
                      type="button"
                      onClick={() => switchFacingMode("environment")}
                      className={`rounded-lg px-2.5 py-1 transition-all ${facingMode === "environment"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                        }`}
                    >
                      Back Cam
                    </button>
                  </div>

                  {devices.length > 1 && (
                    <select
                      aria-label="Select camera device"
                      value={selectedDeviceId}
                      onChange={(e) => selectCameraDevice(e.target.value)}
                      className="max-w-[165px] truncate rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                      {devices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-900">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${cameraActive ? "block" : "hidden"
                      } ${isMirrored ? "scale-x-[-1]" : ""}`}
                  />
                  {!cameraActive && (
                    <div className="flex h-full flex-col items-center justify-center px-5 text-center text-white">
                      <Camera className="h-8 w-8 text-indigo-300" />
                      <p className="mt-2.5 text-xs font-medium text-slate-200">
                        {cameraError ??
                          "Open Back or Front camera to capture multi-angle face samples"}
                      </p>
                    </div>
                  )}
                  {cameraActive && (
                    <>
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="relative h-48 w-36 rounded-[999px] border-2 border-dashed border-indigo-400/85 shadow-[0_0_0_9999px_rgba(15,23,42,0.32)]">
                          <div className="absolute top-[38%] left-2.5 right-2.5 border-t border-indigo-300/60" />
                        </div>
                      </div>
                      <div className="absolute bottom-3 inset-x-3 rounded-lg bg-slate-900/75 px-3 py-1.5 text-center text-[11px] font-medium text-white backdrop-blur-sm">
                        Align eyes on line · Next:{" "}
                        <strong>{nextRecommendedAngle}</strong>
                      </div>
                    </>
                  )}
                </div>

                {/* Camera Action Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  {!cameraActive ? (
                    <>
                      <button
                        type="button"
                        onClick={() => startCamera({ mode: "environment" })}
                        disabled={cameraStarting}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
                      >
                        {cameraStarting && facingMode === "environment" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                        Back Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => startCamera({ mode: "user" })}
                        disabled={cameraStarting}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                      >
                        {cameraStarting && facingMode === "user" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5 text-indigo-600" />
                        )}
                        Front Camera
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleCaptureSample}
                        disabled={captures.length >= MAX_FACE_SAMPLES}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-55 transition-colors"
                      >
                        <ScanFace className="h-3.5 w-3.5" />
                        Capture ({captures.length}/{MAX_FACE_SAMPLES})
                      </button>
                      <button
                        type="button"
                        onClick={() => switchFacingMode()}
                        className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                        title="Flip Front / Back camera"
                      >
                        <FlipHorizontal className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                        title="Stop camera"
                      >
                        <CameraOff className="h-4 w-4" />
                      </button>
                    </>
                  )}

                  <label
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:hidden"
                    title="Capture directly from mobile rear camera"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-indigo-600" />
                    Rear Snap
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleUploadSample}
                      className="hidden"
                    />
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadSample}
                      className="hidden"
                    />
                  </label>
                </div>

                {captureWarning && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                    <span>{captureWarning}</span>
                  </div>
                )}

                {/* Captured Samples Grid */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Captured Face Samples ({captures.length}/{MAX_FACE_SAMPLES})
                    </span>
                    <span
                      className={
                        captures.length >= MIN_FACE_SAMPLES
                          ? "font-semibold text-emerald-600"
                          : "text-amber-600 font-medium"
                      }
                    >
                      {captures.length >= MIN_FACE_SAMPLES
                        ? "Ready for 512-D enrollment"
                        : `Required: ${MIN_FACE_SAMPLES}–${MAX_FACE_SAMPLES} clear poses`}
                    </span>
                  </div>

                  {captures.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400">
                      No face samples captured yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {captures.map((cap) => (
                        <div
                          key={cap.id}
                          className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
                        >
                          <img
                            src={cap.dataUrl}
                            alt={cap.angleLabel}
                            className="aspect-square w-full object-contain bg-slate-950"
                          />
                          <div className="bg-white p-2 border-t border-slate-100 flex items-center justify-between gap-1">
                            <p className="truncate text-[11px] font-medium text-slate-700">
                              {cap.angleLabel}
                            </p>
                            <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                              Aligned
                            </span>
                          </div>
                          <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCaptureId(cap.id);
                                setRawSampleToAlign(cap.dataUrl);
                                setAlignModalOpen(true);
                              }}
                              className="rounded-lg bg-slate-900/80 p-1 text-white hover:bg-indigo-600 transition-colors"
                              title="Adjust / Re-align photo"
                            >
                              <Crop className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCapture(cap.id)}
                              className="rounded-lg bg-slate-900/80 p-1 text-white hover:bg-rose-600 transition-colors"
                              title="Remove image"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-indigo-50/70 px-3 py-2 text-[11px] text-indigo-900 border border-indigo-100">
                  <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                  <span>
                    512-D L2-normalized ArcFace embeddings (
                    <code>arcface_w600k_mbf.onnx</code>) with 5-point landmark
                    alignment are stored privately with encrypted access.
                  </span>
                </div>
              </>
            )}

            {/* Submit Registration Button */}
            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? "Saving Registration..." : "Save Student Registration"}
            </button>
          </div>
        </div>
      </form>

      {/* Photo Alignment & Landmark Verification Modal */}
      <FacePhotoAlignerModal
        open={alignModalOpen}
        rawImage={rawSampleToAlign}
        onClose={() => {
          setAlignModalOpen(false);
          setEditingCaptureId(null);
        }}
        onConfirmAligned={(alignedUrl) => {
          void addAlignedSample(alignedUrl);
          setAlignModalOpen(false);
        }}
        title="Align Registration Face Sample"
      />
    </div>
  );
}
