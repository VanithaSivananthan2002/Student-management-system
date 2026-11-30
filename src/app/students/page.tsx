"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Edit3,
  Eye,
  EyeOff,
  Filter,
  Power,
  ScanFace,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import {
  formatLKR,
  getInitials,
  maskNIC,
  validateSriLankanNIC,
} from "@/lib/utils";
import { PaymentStatusBadge, StudentStatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { PaymentStatus, StudentWithFinancials } from "@/types";

export default function StudentManagementPage() {
  const {
    studentsWithFinancials,
    batches,
    updateStudent,
    toggleStudentStatus,
    deleteStudent,
  } = useFaceTrack();

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("ALL");
  const [courseFilter, setCourseFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState<"ALL" | PaymentStatus>(
    "ALL"
  );
  const [revealedNics, setRevealedNics] = useState<Record<string, boolean>>({});

  // Edit Modal states
  const [editingStudent, setEditingStudent] =
    useState<StudentWithFinancials | null>(null);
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
  const [editError, setEditError] = useState<string | null>(null);

  // Delete Confirmation Modal state
  const [deletingStudent, setDeletingStudent] =
    useState<StudentWithFinancials | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const uniqueCourses = useMemo(() => {
    return Array.from(new Set(studentsWithFinancials.map((s) => s.course)));
  }, [studentsWithFinancials]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentsWithFinancials.filter((s) => {
      const matchesSearch =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.nic.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q);
      const matchesBatch = batchFilter === "ALL" || s.batchId === batchFilter;
      const matchesCourse = courseFilter === "ALL" || s.course === courseFilter;
      const matchesPayment =
        paymentFilter === "ALL" || s.paymentStatus === paymentFilter;

      return matchesSearch && matchesBatch && matchesCourse && matchesPayment;
    });
  }, [
    studentsWithFinancials,
    searchQuery,
    batchFilter,
    courseFilter,
    paymentFilter,
  ]);

  const toggleNicReveal = (id: string) => {
    setRevealedNics((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openEditModal = (stu: StudentWithFinancials) => {
    setEditError(null);
    setEditingStudent(stu);
    setEditForm({
      fullName: stu.fullName,
      nic: stu.nic,
      phone: stu.phone,
      address: stu.address,
      course: stu.course,
      batchId: stu.batchId,
      totalCourseFee: stu.totalCourseFee,
      studentStatus: stu.studentStatus,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    if (!validateSriLankanNIC(editForm.nic)) {
      setEditError(
        "Invalid Sri Lankan NIC format (use 12 digits or 9 digits + V/X)."
      );
      return;
    }
    const res = await updateStudent(editingStudent.id, editForm);
    if (!res.ok) {
      setEditError(res.error ?? "Could not update student.");
      return;
    }
    setEditingStudent(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingStudent) return;
    setDeleteError(null);
    const res = await deleteStudent(deletingStudent.id);
    if (!res.ok) {
      setDeleteError(res.error ?? "Failed to delete student.");
      return;
    }
    setDeletingStudent(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Student Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, update enrollments, inspect NIC records securely,
            and manage student profiles.
          </p>
        </div>
        <Link
          href="/students/register"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
        >
          <UserPlus className="h-4 w-4" />
          Register New Student
        </Link>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Name, Student ID, or NIC..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by batch"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchName}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by course"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Courses</option>
              {uniqueCourses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by payment status"
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(e.target.value as "ALL" | PaymentStatus)
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Fee Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Overpaid">Overpaid</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            Showing <strong>{filteredStudents.length}</strong> of{" "}
            {studentsWithFinancials.length} students
          </span>
          {(searchQuery ||
            batchFilter !== "ALL" ||
            courseFilter !== "ALL" ||
            paymentFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setBatchFilter("ALL");
                setCourseFilter("ALL");
                setPaymentFilter("ALL");
              }}
              className="font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Responsive Student Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Student</th>
                <th className="px-4 py-3.5">NIC (Masked)</th>
                <th className="px-4 py-3.5">Batch &amp; Course</th>
                <th className="px-4 py-3.5">Face ID</th>
                <th className="px-4 py-3.5">Fee Summary</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    No students found matching your search and filter criteria.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => {
                  const isRevealed = !!revealedNics[stu.id];
                  return (
                    <tr
                      key={stu.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${stu.avatarColor} text-xs font-bold text-white`}
                          >
                            {getInitials(stu.fullName)}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/students/${stu.id}`}
                                className="font-semibold text-slate-900 hover:text-indigo-600"
                              >
                                {stu.fullName}
                              </Link>
                              {stu.isDemo && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                                  DEMO
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-slate-500">
                              {stu.studentId} · {stu.phone}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700">
                          <span>
                            {isRevealed ? stu.nic : maskNIC(stu.nic)}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleNicReveal(stu.id)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title={isRevealed ? "Mask NIC" : "Reveal NIC"}
                          >
                            {isRevealed ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-4 max-w-[230px]">
                        <p className="truncate font-medium text-slate-800">
                          {stu.batchName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {stu.course}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        {stu.faceRegistered ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">
                            <ScanFace className="h-3.5 w-3.5" />
                            Enrolled ({stu.faceSamplesCount})
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                            Manual Only
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <div className="mb-1">
                          <PaymentStatusBadge status={stu.paymentStatus} />
                        </div>
                        <p className="text-xs text-slate-500">
                          Paid {formatLKR(stu.totalPaid)} /{" "}
                          {formatLKR(stu.totalCourseFee)}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <StudentStatusBadge status={stu.studentStatus} />
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/students/${stu.id}`}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Profile
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditModal(stu)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                            title="Edit student details"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleStudentStatus(stu.id)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600"
                            title={
                              stu.studentStatus === "Active"
                                ? "Deactivate student"
                                : "Activate student"
                            }
                          >
                            <Power className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingStudent(stu)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete student"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Student Modal */}
      <Modal
        open={!!editingStudent}
        onClose={() => setEditingStudent(null)}
        title="Edit Student Information"
        description={`Updating record for ${editingStudent?.studentId ?? ""}`}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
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
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NIC Number
              </label>
              <input
                type="text"
                required
                value={editForm.nic}
                onChange={(e) =>
                  setEditForm({ ...editForm, nic: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                required
                value={editForm.phone}
                onChange={(e) =>
                  setEditForm({ ...editForm, phone: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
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
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Batch
              </label>
              <select
                value={editForm.batchId}
                onChange={(e) => {
                  const b = batches.find((item) => item.id === e.target.value);
                  setEditForm({
                    ...editForm,
                    batchId: e.target.value,
                    course: b ? b.courseName : editForm.course,
                  });
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Course Fee (Rs.)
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
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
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
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setEditingStudent(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Student Confirmation Modal */}
      <Modal
        open={!!deletingStudent}
        onClose={() => {
          setDeletingStudent(null);
          setDeleteError(null);
        }}
        title="Confirm Student Deletion"
        description="This action permanently removes the student profile, payment records, and attendance from MongoDB."
      >
        <div className="space-y-4">
          {deleteError && (
            <div className="rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-800 border border-amber-200">
              {deleteError}
            </div>
          )}
          <div className="rounded-xl bg-rose-50 p-4 text-xs text-rose-800 border border-rose-200">
            Are you sure you want to permanently delete{" "}
            <strong>{deletingStudent?.fullName}</strong> (
            <span className="font-mono">{deletingStudent?.studentId}</span>)?
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeletingStudent(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Delete Student
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
