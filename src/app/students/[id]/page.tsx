"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CreditCard,
  Crop,
  Edit3,
  Eye,
  EyeOff,
  MapPin,
  Phone,
  Plus,
  ScanFace,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import {
  formatDateDisplay,
  formatLKR,
  getInitials,
  maskNIC,
  validateSriLankanNIC,
} from "@/lib/utils";
import { PaymentStatusBadge, StudentStatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { FacePhotoAlignerModal } from "@/components/ui/FacePhotoAlignerModal";
import { PaymentMethod } from "@/types";

export default function StudentProfilePage() {
  const params = useParams<{ id: string }>();
  const {
    studentsWithFinancials,
    batches,
    payments,
    attendance,
    updateStudent,
    addPayment,
    deleteStudentFaceData,
    updateStudentFaceData,
  } = useFaceTrack();

  const student = useMemo(
    () => studentsWithFinancials.find((s) => s.id === params.id),
    [studentsWithFinancials, params.id]
  );

  const [revealNic, setRevealNic] = useState(false);
  const [activeTab, setActiveTab] = useState<"payments" | "attendance">(
    "payments"
  );

  // Edit Profile Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: "",
    nic: "",
    phone: "",
    address: "",
    course: "",
    batchId: "",
    totalCourseFee: 0,
    studentStatus: "Active" as "Active" | "Inactive",
  });

  // Quick Add Payment Modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState<number>(5000);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("Cash");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payDesc, setPayDesc] = useState("Course fee installment");

  // Face Data Modal
  const [faceModalOpen, setFaceModalOpen] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<string | undefined>(
    undefined
  );
  const [rawProfileFace, setRawProfileFace] = useState<string | null>(null);
  const [profileAlignOpen, setProfileAlignOpen] = useState(false);

  if (!student) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900">Student Not Found</h2>
        <p className="mt-1 text-sm text-slate-500">
          The requested student record does not exist or was deleted.
        </p>
        <Link
          href="/students"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to Student Management
        </Link>
      </div>
    );
  }

  const batch = batches.find((b) => b.id === student.batchId);
  const studentPayments = payments.filter(
    (p) => p.studentId === student.studentId
  );
  const studentAttendance = attendance.filter(
    (a) => a.studentId === student.studentId
  );

  const openEdit = () => {
    setEditError(null);
    setEditForm({
      fullName: student.fullName,
      nic: student.nic,
      phone: student.phone,
      address: student.address,
      course: student.course,
      batchId: student.batchId,
      totalCourseFee: student.totalCourseFee,
      studentStatus: student.studentStatus,
    });
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateSriLankanNIC(editForm.nic)) {
      setEditError("Please enter a valid Sri Lankan NIC.");
      return;
    }
    const res = await updateStudent(student.id, editForm);
    if (!res.ok) {
      setEditError(res.error ?? "Failed to update profile.");
      return;
    }
    setEditOpen(false);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payAmount <= 0) return;
    await addPayment({
      studentId: student.studentId,
      amount: payAmount,
      paymentDate: payDate,
      paymentMethod: payMethod,
      description: payDesc,
    });
    setPayModalOpen(false);
  };

  const handleFaceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawProfileFace(reader.result);
        setProfileAlignOpen(true);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/students"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Student Management
          </Link>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Student Profile
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setPayAmount(
                student.remainingBalance > 0 ? student.remainingBalance : 5000
              );
              setPayModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </button>
          <button
            type="button"
            onClick={openEdit}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Edit3 className="h-4 w-4 text-indigo-600" />
            Edit Profile
          </button>
        </div>
      </div>

      {/* Main Profile Overview Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Profile Identity & Biometrics Card */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-4">
              {student.facePreviewUrl ? (
                <img
                  src={student.facePreviewUrl}
                  alt={student.fullName}
                  className="h-16 w-16 rounded-2xl object-cover ring-2 ring-indigo-100"
                />
              ) : (
                <div
                  className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${student.avatarColor} text-xl font-bold text-white shadow-sm`}
                >
                  {getInitials(student.fullName)}
                </div>
              )}
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {student.fullName}
                </h2>
                <p className="font-mono text-xs text-slate-500">
                  {student.studentId}
                </p>
                <div className="mt-1.5">
                  <StudentStatusBadge status={student.studentStatus} />
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3 border-t border-slate-100 pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">NIC Number</span>
                <div className="flex items-center gap-1.5 font-mono font-semibold text-slate-800">
                  <span>
                    {revealNic ? student.nic : maskNIC(student.nic)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRevealNic((v) => !v)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title={revealNic ? "Mask NIC" : "Reveal NIC"}
                  >
                    {revealNic ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Phone className="h-3.5 w-3.5" /> Phone
                </span>
                <span className="font-medium text-slate-800">
                  {student.phone}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <span className="flex items-center gap-1.5 text-slate-500 shrink-0">
                  <MapPin className="h-3.5 w-3.5" /> Address
                </span>
                <span className="text-right font-medium text-slate-800">
                  {student.address || "—"}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Calendar className="h-3.5 w-3.5" /> Registered
                </span>
                <span className="font-medium text-slate-800">
                  {formatDateDisplay(student.registrationDate)}
                </span>
              </div>
            </div>
          </div>

          {/* Registered Face & Biometric Privacy Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Biometric Face Registration
              </h3>
              <ScanFace className="h-4 w-4 text-indigo-600" />
            </div>

            {student.faceRegistered ? (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 text-xs">
                <p className="font-semibold text-indigo-950">
                  Active Face Profile ({student.faceSamplesCount} angle samples)
                </p>
                <p className="mt-1 text-slate-600">
                  Biometric consent granted. Raw embeddings are restricted from
                  standard API responses.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                No facial biometric data stored for this student. Identification
                uses manual search only.
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setFaceModalOpen(true)}
                className="w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
              >
                {student.faceRegistered
                  ? "Update Face Registration"
                  : "Enroll Face Samples"}
              </button>

              {student.faceRegistered && (
                <button
                  type="button"
                  onClick={() => deleteStudentFaceData(student.id)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Revoke Consent &amp; Delete Face Data
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Batch Details, Financial Summary & History Tabs */}
        <div className="space-y-6 lg:col-span-8">
          {/* Batch & Course Card */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <BookOpen className="h-4 w-4 text-indigo-600" />
              Enrolled Batch &amp; Course Details
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-slate-500">Batch Name</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {student.batchName}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-slate-500">Course</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {student.course}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-slate-500">Class Schedule</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {batch?.schedule ?? "Standard Schedule"}
                </p>
              </div>
            </div>
          </div>

          {/* Payment Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Total Course Fee</p>
              <p className="mt-1.5 text-lg font-bold text-slate-900">
                {formatLKR(student.totalCourseFee)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Total Paid</p>
              <p className="mt-1.5 text-lg font-bold text-emerald-700">
                {formatLKR(student.totalPaid)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Remaining Balance</p>
              <p
                className={`mt-1.5 text-lg font-bold ${
                  student.remainingBalance > 0
                    ? "text-rose-600"
                    : "text-slate-900"
                }`}
              >
                {formatLKR(Math.max(0, student.remainingBalance))}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">Payment Status</p>
              <div className="mt-2">
                <PaymentStatusBadge status={student.paymentStatus} />
              </div>
            </div>
          </div>

          {/* Payment History & Attendance History Tabs */}
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <div className="flex border-b border-slate-100 px-6 pt-3 gap-6">
              <button
                type="button"
                onClick={() => setActiveTab("payments")}
                className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === "payments"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Payment History ({studentPayments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("attendance")}
                className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === "attendance"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Attendance History ({studentAttendance.length})
              </button>
            </div>

            {activeTab === "payments" ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Receipt #</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-6 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentPayments.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-6 py-8 text-center text-xs text-slate-500"
                        >
                          No payment records found for this student.
                        </td>
                      </tr>
                    ) : (
                      studentPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/60">
                          <td className="px-6 py-3.5 font-mono text-xs font-medium text-indigo-700">
                            {p.receiptNumber}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            {formatDateDisplay(p.paymentDate)}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-700">
                            {p.paymentMethod}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            {p.description}
                          </td>
                          <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                            {formatLKR(p.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Verification</th>
                      <th className="px-4 py-3">Recorded By</th>
                      <th className="px-6 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentAttendance.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-6 py-8 text-center text-xs text-slate-500"
                        >
                          No attendance sessions logged yet.
                        </td>
                      </tr>
                    ) : (
                      studentAttendance.map((att) => (
                        <tr key={att.id} className="hover:bg-slate-50/60">
                          <td className="px-6 py-3.5 text-xs font-medium text-slate-800">
                            {formatDateDisplay(att.date)} · {att.time}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            {att.verificationMethod}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            {att.recordedBy}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                              {att.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Profile Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Student Profile"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          {editError && (
            <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
              {editError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={editForm.fullName}
                onChange={(e) =>
                  setEditForm({ ...editForm, fullName: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NIC
              </label>
              <input
                type="text"
                required
                value={editForm.nic}
                onChange={(e) =>
                  setEditForm({ ...editForm, nic: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone
              </label>
              <input
                type="text"
                required
                value={editForm.phone}
                onChange={(e) =>
                  setEditForm({ ...editForm, phone: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Address
              </label>
              <input
                type="text"
                value={editForm.address}
                onChange={(e) =>
                  setEditForm({ ...editForm, address: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Course Fee (Rs.)
              </label>
              <input
                type="number"
                min={0}
                value={editForm.totalCourseFee}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    totalCourseFee: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status
              </label>
              <select
                value={editForm.studentStatus}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    studentStatus: e.target.value as "Active" | "Inactive",
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
            >
              Save Profile
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Record Payment Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Record Student Payment"
        description={`Adding payment for ${student.fullName} (${student.studentId})`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Payment Amount (LKR / Rs.)
            </label>
            <input
              type="number"
              min={100}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Online Payment">Online Payment</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <input
              type="text"
              value={payDesc}
              onChange={(e) => setPayDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Save Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Face Registration Modal */}
      <Modal
        open={faceModalOpen}
        onClose={() => setFaceModalOpen(false)}
        title="Update Biometric Face Registration"
        description="Upload or refresh reference face image for embedding generation."
      >
        <div className="space-y-4">
          {uploadedPreview && (
            <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
              <img
                src={uploadedPreview}
                alt="Aligned face sample"
                className="mx-auto h-56 w-56 object-contain"
              />
              <button
                type="button"
                onClick={() => {
                  setRawProfileFace(uploadedPreview);
                  setProfileAlignOpen(true);
                }}
                className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-600"
              >
                <Crop className="h-3.5 w-3.5" />
                Re-Align
              </button>
            </div>
          )}
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-6 text-center hover:bg-indigo-50">
            <Upload className="h-6 w-6 text-indigo-600" />
            <span className="mt-2 text-xs font-semibold text-indigo-900">
              Select Clear Front-Facing Student Photo
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFaceUpload}
              className="hidden"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFaceModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!uploadedPreview}
              onClick={async () => {
                await updateStudentFaceData(student.id, 1, uploadedPreview, [
                  uploadedPreview!,
                ]);
                setFaceModalOpen(false);
              }}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Save Aligned Face Enrollment
            </button>
          </div>
        </div>
      </Modal>

      <FacePhotoAlignerModal
        open={profileAlignOpen}
        rawImage={rawProfileFace}
        onClose={() => setProfileAlignOpen(false)}
        onConfirmAligned={(alignedUrl) => {
          setUploadedPreview(alignedUrl);
          setProfileAlignOpen(false);
        }}
        title="Align Student Profile Face Photo"
      />
    </div>
  );
}
