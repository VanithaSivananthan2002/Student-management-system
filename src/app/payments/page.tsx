"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CreditCard,
  Download,
  Edit3,
  History,
  Plus,
  Printer,
  Receipt,
  Search,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { formatDateDisplay, formatLKR } from "@/lib/utils";
import { PaymentStatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Payment, PaymentMethod } from "@/types";

export default function PaymentManagementPage() {
  const {
    payments,
    studentsWithFinancials,
    batches,
    addPayment,
    editPayment,
  } = useFaceTrack();

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("ALL");
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");
  const [dateFilter, setDateFilter] = useState("");

  // Add Payment Modal
  const [addOpen, setAddOpen] = useState(false);
  const [newPayForm, setNewPayForm] = useState({
    studentId: studentsWithFinancials[0]?.studentId ?? "",
    amount: 10000,
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "Cash" as PaymentMethod,
    description: "Monthly / Course fee installment",
  });

  React.useEffect(() => {
    if (!newPayForm.studentId && studentsWithFinancials.length > 0) {
      setNewPayForm((prev) => ({
        ...prev,
        studentId: studentsWithFinancials[0].studentId,
      }));
    }
  }, [studentsWithFinancials, newPayForm.studentId]);

  // Edit Payment with Audit History Modal
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [editPayForm, setEditPayForm] = useState({
    amount: 0,
    paymentDate: "",
    paymentMethod: "Cash" as PaymentMethod,
    description: "",
    auditNote: "",
  });

  // Audit Log Viewer Modal
  const [auditViewerPayment, setAuditViewerPayment] = useState<Payment | null>(
    null
  );

  // Printable Receipt Modal
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);

  // Enrich payments with student & batch info
  const enrichedPayments = useMemo(() => {
    return payments.map((p) => {
      const stu = studentsWithFinancials.find(
        (s) => s.studentId === p.studentId
      );
      return {
        ...p,
        student: stu,
        studentName: stu?.fullName ?? p.studentId,
        batchId: stu?.batchId ?? "",
        batchName: stu?.batchName ?? "—",
      };
    });
  }, [payments, studentsWithFinancials]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedPayments.filter((item) => {
      const matchesQuery =
        !q ||
        item.studentName.toLowerCase().includes(q) ||
        item.studentId.toLowerCase().includes(q) ||
        item.receiptNumber.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      const matchesBatch =
        batchFilter === "ALL" || item.batchId === batchFilter;
      const matchesMethod =
        methodFilter === "ALL" || item.paymentMethod === methodFilter;
      const matchesDate = !dateFilter || item.paymentDate === dateFilter;

      return matchesQuery && matchesBatch && matchesMethod && matchesDate;
    });
  }, [enrichedPayments, searchQuery, batchFilter, methodFilter, dateFilter]);

  // Summary Financials
  const summary = useMemo(() => {
    const totalCollected = payments.reduce((acc, p) => acc + p.amount, 0);
    const totalOutstanding = studentsWithFinancials.reduce(
      (acc, s) => acc + Math.max(0, s.remainingBalance),
      0
    );
    const overpaidCount = studentsWithFinancials.filter(
      (s) => s.paymentStatus === "Overpaid"
    ).length;
    return {
      totalCollected,
      totalOutstanding,
      filteredSum: filteredPayments.reduce((acc, p) => acc + p.amount, 0),
      overpaidCount,
    };
  }, [payments, studentsWithFinancials, filteredPayments]);

  const selectedAddStudent = useMemo(
    () =>
      studentsWithFinancials.find(
        (s) => s.studentId === newPayForm.studentId
      ) ?? null,
    [studentsWithFinancials, newPayForm.studentId]
  );

  const handleAddPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPayForm.studentId || newPayForm.amount <= 0) return;
    const res = await addPayment(newPayForm);
    setAddOpen(false);
    if (res.ok && res.payment) {
      setReceiptPayment(res.payment);
    }
  };

  const openEditPayment = (pay: Payment) => {
    setEditingPayment(pay);
    setEditPayForm({
      amount: pay.amount,
      paymentDate: pay.paymentDate,
      paymentMethod: pay.paymentMethod,
      description: pay.description,
      auditNote: "",
    });
  };

  const handleEditPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment || editPayForm.amount <= 0) return;
    await editPayment({
      id: editingPayment.id,
      ...editPayForm,
    });
    setEditingPayment(null);
  };

  const handleDownloadCSVReport = () => {
    const headers = [
      "Receipt Number",
      "Payment Date",
      "Student ID",
      "Student Name",
      "Batch",
      "Method",
      "Amount (LKR)",
      "Description",
      "Recorded By",
    ];
    const rows = filteredPayments.map((p) => [
      p.receiptNumber,
      p.paymentDate,
      p.studentId,
      `"${p.studentName.replace(/"/g, '""')}"`,
      `"${p.batchName.replace(/"/g, '""')}"`,
      p.paymentMethod,
      String(p.amount),
      `"${p.description.replace(/"/g, '""')}"`,
      `"${p.createdBy.replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join(
      "\n"
    );
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `FaceTrack_Payment_Report_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const receiptStudent = useMemo(() => {
    if (!receiptPayment) return null;
    return (
      studentsWithFinancials.find(
        (s) => s.studentId === receiptPayment.studentId
      ) ?? null
    );
  }, [receiptPayment, studentsWithFinancials]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Payment Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record LKR tuition payments, track remaining balances, inspect edit
            audit trails, and generate printable receipts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadCSVReport}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
          >
            <Download className="h-4 w-4 text-indigo-600" />
            Download Report (CSV)
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add Payment
          </button>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Total Collected (All Time)
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {formatLKR(summary.totalCollected)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {payments.length} total receipts issued
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Total Outstanding Balance
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-700">
            {formatLKR(summary.totalOutstanding)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Calculated live from student ledgers
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Filtered View Total
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatLKR(summary.filteredSum)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {filteredPayments.length} matching records
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Overpaid / Credit Accounts
          </p>
          <p className="mt-2 text-2xl font-bold text-indigo-700">
            {summary.overpaidCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Students with credit above course fee
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search receipt #, student name, or ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter payments by batch"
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

          <div className="md:col-span-3">
            <select
              aria-label="Filter by payment method"
              value={methodFilter}
              onChange={(e) =>
                setMethodFilter(e.target.value as "ALL" | PaymentMethod)
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Payment Methods</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Online Payment">Online Payment</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Filter by payment date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Payments Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Receipt #</th>
                <th className="px-4 py-3.5">Student &amp; Batch</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5">Method</th>
                <th className="px-4 py-3.5">Amount (LKR)</th>
                <th className="px-4 py-3.5">Ledger Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    No payment transactions match your filters.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((pay) => (
                  <tr
                    key={pay.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="font-mono text-xs font-semibold text-indigo-700">
                        {pay.receiptNumber}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        By {pay.createdBy}
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      {pay.student ? (
                        <Link
                          href={`/students/${pay.student.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {pay.studentName}
                        </Link>
                      ) : (
                        <span className="font-semibold text-slate-900">
                          {pay.studentName}
                        </span>
                      )}
                      <div className="text-xs text-slate-500 truncate max-w-[220px]">
                        {pay.studentId} · {pay.batchName}
                      </div>
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-600">
                      {formatDateDisplay(pay.paymentDate)}
                    </td>

                    <td className="px-4 py-4">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {pay.paymentMethod}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <div className="font-bold text-slate-900">
                        {formatLKR(pay.amount)}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-[180px]">
                        {pay.description}
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      {pay.student ? (
                        <div>
                          <PaymentStatusBadge
                            status={pay.student.paymentStatus}
                          />
                          <div className="mt-1 text-[11px] text-slate-500">
                            Bal:{" "}
                            {formatLKR(
                              Math.max(0, pay.student.remainingBalance)
                            )}
                          </div>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(pay)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          title="Generate printable receipt"
                        >
                          <Receipt className="h-3.5 w-3.5 text-indigo-600" />
                          Receipt
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPayment(pay)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          title="Edit payment (logged in audit history)"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        {pay.auditHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setAuditViewerPayment(pay)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                            title="View payment edit audit history"
                          >
                            <History className="h-3.5 w-3.5" />
                            {pay.auditHistory.length}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Payment Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Record Student Payment"
        description="Payments automatically recalculate total paid and remaining course balance."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddPaymentSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select Student
            </label>
            <select
              value={newPayForm.studentId}
              onChange={(e) =>
                setNewPayForm({ ...newPayForm, studentId: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {studentsWithFinancials.map((s) => (
                <option key={s.id} value={s.studentId}>
                  {s.fullName} ({s.studentId}) — Due:{" "}
                  {formatLKR(Math.max(0, s.remainingBalance))}
                </option>
              ))}
            </select>
          </div>

          {selectedAddStudent && (
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
              <div>
                <span className="text-slate-500">Course Fee</span>
                <p className="font-bold text-slate-900">
                  {formatLKR(selectedAddStudent.totalCourseFee)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Already Paid</span>
                <p className="font-bold text-emerald-700">
                  {formatLKR(selectedAddStudent.totalPaid)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Current Balance</span>
                <p className="font-bold text-rose-600">
                  {formatLKR(Math.max(0, selectedAddStudent.remainingBalance))}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Amount (Rs.)
              </label>
              <input
                type="number"
                min={100}
                step={100}
                required
                value={newPayForm.amount}
                onChange={(e) =>
                  setNewPayForm({
                    ...newPayForm,
                    amount: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                required
                value={newPayForm.paymentDate}
                onChange={(e) =>
                  setNewPayForm({ ...newPayForm, paymentDate: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Payment Method
            </label>
            <select
              value={newPayForm.paymentMethod}
              onChange={(e) =>
                setNewPayForm({
                  ...newPayForm,
                  paymentMethod: e.target.value as PaymentMethod,
                })
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Online Payment">Online Payment</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Payment Description
            </label>
            <input
              type="text"
              required
              value={newPayForm.description}
              onChange={(e) =>
                setNewPayForm({ ...newPayForm, description: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Record &amp; Generate Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Payment Modal with Mandatory Audit Note */}
      <Modal
        open={!!editingPayment}
        onClose={() => setEditingPayment(null)}
        title="Edit Payment Record (Audited)"
        description={`Editing receipt ${editingPayment?.receiptNumber ?? ""}. Changes are recorded in the immutable audit trail.`}
      >
        <form onSubmit={handleEditPaymentSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Updated Amount (Rs.)
              </label>
              <input
                type="number"
                min={100}
                required
                value={editPayForm.amount}
                onChange={(e) =>
                  setEditPayForm({
                    ...editPayForm,
                    amount: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={editPayForm.paymentMethod}
                onChange={(e) =>
                  setEditPayForm({
                    ...editPayForm,
                    paymentMethod: e.target.value as PaymentMethod,
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Online Payment">Online Payment</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <input
              type="text"
              required
              value={editPayForm.description}
              onChange={(e) =>
                setEditPayForm({ ...editPayForm, description: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Audit Reason for Adjustment <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Corrected bank slip amount after verification"
              value={editPayForm.auditNote}
              onChange={(e) =>
                setEditPayForm({ ...editPayForm, auditNote: e.target.value })
              }
              className="w-full rounded-xl border border-amber-300 bg-amber-50/30 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingPayment(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Save Audited Edit
            </button>
          </div>
        </form>
      </Modal>

      {/* Audit History Viewer Modal */}
      <Modal
        open={!!auditViewerPayment}
        onClose={() => setAuditViewerPayment(null)}
        title="Payment Edit Audit Log"
        description={`Receipt ${auditViewerPayment?.receiptNumber ?? ""}`}
      >
        <div className="space-y-3">
          {auditViewerPayment?.auditHistory.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1"
            >
              <div className="flex items-center justify-between font-semibold text-slate-900">
                <span>Edited by {entry.editedBy}</span>
                <span className="text-slate-500 font-normal">
                  {entry.editedAt}
                </span>
              </div>
              <p className="text-slate-700">
                Amount: <strong>{formatLKR(entry.previousAmount)}</strong> →{" "}
                <strong className="text-indigo-700">
                  {formatLKR(entry.newAmount)}
                </strong>{" "}
                ({entry.previousMethod} → {entry.newMethod})
              </p>
              <p className="text-slate-600 italic">&ldquo;{entry.note}&rdquo;</p>
            </div>
          ))}
        </div>
      </Modal>

      {/* Printable Payment Receipt Modal */}
      <Modal
        open={!!receiptPayment}
        onClose={() => setReceiptPayment(null)}
        title="Official Tuition Fee Receipt"
        description="Ready for A5 / thermal / PDF printing"
        maxWidthClass="max-w-lg"
      >
        {receiptPayment && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 p-6 space-y-4 bg-white">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/images/facetrack-logo.png"
                    alt="FaceTrack Logo"
                    className="h-10 w-10 object-contain"
                  />
                  <div>
                    <h4 className="text-base font-bold text-slate-900">
                      FaceTrack Academy Institute
                    </h4>
                    <p className="text-xs text-slate-500">
                      Official Student Payment Receipt · Sri Lanka
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-xs font-bold text-indigo-700">
                    {receiptPayment.receiptNumber}
                  </span>
                  <p className="mt-1 text-xs text-slate-500">
                    Date: {formatDateDisplay(receiptPayment.paymentDate)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Student Name</p>
                  <p className="font-semibold text-slate-900">
                    {receiptStudent?.fullName ?? receiptPayment.studentId}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Student ID</p>
                  <p className="font-mono font-semibold text-slate-900">
                    {receiptPayment.studentId}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-slate-500">Batch &amp; Course</p>
                  <p className="font-medium text-slate-800">
                    {receiptStudent?.batchName ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Payment Method</p>
                  <p className="font-medium text-slate-800">
                    {receiptPayment.paymentMethod}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Received By</p>
                  <p className="font-medium text-slate-800">
                    {receiptPayment.createdBy}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {receiptPayment.description}
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {formatLKR(receiptPayment.amount)}
                  </span>
                </div>
                {receiptStudent && (
                  <div className="border-t border-slate-200 pt-2 flex justify-between text-[11px] text-slate-500">
                    <span>
                      Total Paid to Date:{" "}
                      {formatLKR(receiptStudent.totalPaid)}
                    </span>
                    <span>
                      Balance Due:{" "}
                      <strong className="text-slate-800">
                        {formatLKR(Math.max(0, receiptStudent.remainingBalance))}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 no-print">
              <button
                type="button"
                onClick={() => setReceiptPayment(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
