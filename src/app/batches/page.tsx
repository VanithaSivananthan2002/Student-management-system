"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Clock,
  Edit3,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { formatDateDisplay, formatLKR } from "@/lib/utils";
import { BatchStatusBadge, PaymentStatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Batch, BatchStatus } from "@/types";

export default function BatchManagementPage() {
  const {
    batches,
    studentsWithFinancials,
    addBatch,
    updateBatch,
    deleteBatch,
    assignStudentToBatch,
  } = useFaceTrack();

  const [statusFilter, setStatusFilter] = useState<"ALL" | BatchStatus>("ALL");

  // Create / Edit Batch Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [form, setForm] = useState({
    batchCode: "",
    batchName: "",
    courseName: "",
    courseFee: 30000,
    startDate: new Date().toISOString().slice(0, 10),
    schedule: "Saturdays · 08:30 AM – 11:30 AM",
    instructor: "",
    room: "Main Hall A1",
    status: "Active" as BatchStatus,
  });

  // View & Assign Students Modal
  const [rosterBatch, setRosterBatch] = useState<Batch | null>(null);
  const [selectedStudentToAssign, setSelectedStudentToAssign] = useState("");
  const [syncFeeOnAssign, setSyncFeeOnAssign] = useState(false);

  // Delete Batch Modal
  const [deletingBatch, setDeletingBatch] = useState<Batch | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filteredBatches = useMemo(() => {
    return batches.filter(
      (b) => statusFilter === "ALL" || b.status === statusFilter
    );
  }, [batches, statusFilter]);

  const openCreateModal = () => {
    setEditingBatch(null);
    setForm({
      batchCode: `BAT-2026-${batches.length + 1}`,
      batchName: "",
      courseName: "",
      courseFee: 32000,
      startDate: new Date().toISOString().slice(0, 10),
      schedule: "Saturdays · 08:30 AM – 12:00 PM",
      instructor: "",
      room: "Hall B1",
      status: "Active",
    });
    setModalOpen(true);
  };

  const openEditModal = (batch: Batch) => {
    setEditingBatch(batch);
    setForm({
      batchCode: batch.batchCode,
      batchName: batch.batchName,
      courseName: batch.courseName,
      courseFee: batch.courseFee,
      startDate: batch.startDate,
      schedule: batch.schedule,
      instructor: batch.instructor,
      room: batch.room,
      status: batch.status,
    });
    setModalOpen(true);
  };

  const [batchFormError, setBatchFormError] = useState<string | null>(null);

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchFormError(null);
    if (!form.batchName.trim() || !form.courseName.trim()) return;
    const res = editingBatch
      ? await updateBatch(editingBatch.id, form)
      : await addBatch(form);
    if (!res.ok) {
      setBatchFormError(res.error ?? "Failed to save batch.");
      return;
    }
    setModalOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!deletingBatch) return;
    const res = await deleteBatch(deletingBatch.id);
    if (!res.ok) {
      setDeleteError(res.error ?? "Unable to delete batch.");
      return;
    }
    setDeletingBatch(null);
    setDeleteError(null);
  };

  const rosterStudents = useMemo(() => {
    if (!rosterBatch) return [];
    return studentsWithFinancials.filter((s) => s.batchId === rosterBatch.id);
  }, [rosterBatch, studentsWithFinancials]);

  const assignableStudents = useMemo(() => {
    if (!rosterBatch) return [];
    return studentsWithFinancials.filter((s) => s.batchId !== rosterBatch.id);
  }, [rosterBatch, studentsWithFinancials]);

  const handleAssignStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rosterBatch || !selectedStudentToAssign) return;
    await assignStudentToBatch(
      selectedStudentToAssign,
      rosterBatch.id,
      syncFeeOnAssign
    );
    setSelectedStudentToAssign("");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Batch Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure tuition batches, schedules, LKR course fees, and manage
            enrolled student rosters.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Create New Batch
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(["ALL", "Active", "Upcoming", "Completed"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === st
                ? "bg-indigo-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {st === "ALL" ? `All Batches (${batches.length})` : st}
          </button>
        ))}
      </div>

      {/* Batches Card Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filteredBatches.map((batch) => {
          const enrolledCount = studentsWithFinancials.filter(
            (s) => s.batchId === batch.id
          ).length;

          return (
            <div
              key={batch.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-all hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700">
                    {batch.batchCode}
                  </span>
                  <BatchStatusBadge status={batch.status} />
                </div>

                <h2 className="mt-3 text-lg font-bold text-slate-900">
                  {batch.batchName}
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-indigo-600">
                  <BookOpen className="h-3.5 w-3.5" />
                  {batch.courseName}
                </p>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{batch.schedule}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>Starts {formatDateDisplay(batch.startDate)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>
                      {batch.room || "Main Hall"}
                      {batch.instructor ? ` · ${batch.instructor}` : ""}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500">Course Fee</p>
                    <p className="text-base font-bold text-slate-900">
                      {formatLKR(batch.courseFee)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">
                      Enrolled Students
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-base font-bold text-indigo-700">
                      <Users className="h-4 w-4" />
                      {enrolledCount}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRosterBatch(batch);
                      setSelectedStudentToAssign("");
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors"
                  >
                    <Users className="h-3.5 w-3.5" />
                    View / Assign Students
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(batch)}
                    className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-indigo-600"
                    title="Edit batch"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setDeletingBatch(batch);
                    }}
                    className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete batch"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Batch Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBatch ? "Edit Batch Details" : "Create New Batch"}
        description="Configure batch schedule, course fee in LKR, and intake status."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveBatch} className="space-y-4">
          {batchFormError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {batchFormError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Batch Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.batchName}
                onChange={(e) =>
                  setForm({ ...form, batchName: e.target.value })
                }
                placeholder="e.g. 2027 A/L Combined Maths – Theory Batch B"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Batch Code
              </label>
              <input
                type="text"
                required
                value={form.batchCode}
                onChange={(e) =>
                  setForm({ ...form, batchCode: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Course Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.courseName}
                onChange={(e) =>
                  setForm({ ...form, courseName: e.target.value })
                }
                placeholder="e.g. A/L Combined Mathematics"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Course Fee (Rs.)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                required
                value={form.courseFee}
                onChange={(e) =>
                  setForm({ ...form, courseFee: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) =>
                  setForm({ ...form, startDate: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Class Schedule
              </label>
              <input
                type="text"
                required
                value={form.schedule}
                onChange={(e) => setForm({ ...form, schedule: e.target.value })}
                placeholder="e.g. Sundays · 08:00 AM – 12:00 PM"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lecturer / Instructor
              </label>
              <input
                type="text"
                value={form.instructor}
                onChange={(e) =>
                  setForm({ ...form, instructor: e.target.value })
                }
                placeholder="e.g. Eng. Ruwan Wijesinghe"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Batch Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as BatchStatus })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="Upcoming">Upcoming</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {editingBatch ? "Save Changes" : "Create Batch"}
            </button>
          </div>
        </form>
      </Modal>

      {/* View & Assign Students Roster Modal */}
      <Modal
        open={!!rosterBatch}
        onClose={() => setRosterBatch(null)}
        title={rosterBatch?.batchName ?? "Batch Roster"}
        description={`${rosterStudents.length} student(s) currently enrolled in this batch`}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5">
          {/* Assign Existing Student Form */}
          <form
            onSubmit={handleAssignStudent}
            className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-3"
          >
            <label className="block text-xs font-semibold text-indigo-950">
              Assign / Transfer Student to This Batch
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <select
                value={selectedStudentToAssign}
                onChange={(e) => setSelectedStudentToAssign(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Select a student to assign...</option>
                {assignableStudents.map((stu) => (
                  <option key={stu.id} value={stu.studentId}>
                    {stu.fullName} ({stu.studentId}) — Currently: {stu.batchName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!selectedStudentToAssign}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Assign to Batch
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={syncFeeOnAssign}
                onChange={(e) => setSyncFeeOnAssign(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Update student&apos;s total course fee to match this batch (
              {rosterBatch ? formatLKR(rosterBatch.courseFee) : ""})
            </label>
          </form>

          {/* Enrolled Students List */}
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {rosterStudents.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No students assigned to this batch yet.
              </p>
            ) : (
              rosterStudents.map((stu) => (
                <div
                  key={stu.id}
                  className="flex items-center justify-between px-4 py-3 text-xs"
                >
                  <div>
                    <Link
                      href={`/students/${stu.id}`}
                      className="font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {stu.fullName}
                    </Link>
                    <p className="font-mono text-[11px] text-slate-500">
                      {stu.studentId} · {stu.phone}
                    </p>
                  </div>
                  <PaymentStatusBadge status={stu.paymentStatus} />
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Delete Batch Confirmation Modal */}
      <Modal
        open={!!deletingBatch}
        onClose={() => setDeletingBatch(null)}
        title="Delete Batch"
        description="Confirm permanent removal of this batch configuration."
      >
        <div className="space-y-4">
          {deleteError ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-800">
              {deleteError}
            </div>
          ) : (
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete{" "}
              <strong className="text-slate-900">
                {deletingBatch?.batchName}
              </strong>
              ?
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletingBatch(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            {!deleteError && (
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Confirm Delete
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
