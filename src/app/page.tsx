"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  ScanFace,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { formatDateDisplay, formatLKR, getInitials } from "@/lib/utils";
import { PaymentStatusBadge } from "@/components/ui/Badge";

const MONTH_LABELS = [
  { key: "2026-06", label: "Jun" },
  { key: "2026-07", label: "Jul" },
  { key: "2026-08", label: "Aug" },
  { key: "2026-09", label: "Sep" },
  { key: "2026-10", label: "Oct" },
  { key: "2026-11", label: "Nov" },
];

export default function DashboardPage() {
  const {
    students,
    studentsWithFinancials,
    batches,
    payments,
    identificationLogs,
    currentUser,
    seedDemoData,
  } = useFaceTrack();
  const [seeding, setSeeding] = React.useState(false);

  // Dynamic Dashboard Statistics
  const stats = useMemo(() => {
    const totalStudents = students.length;
    const activeStudents = students.filter(
      (s) => s.studentStatus === "Active"
    ).length;
    const totalBatches = batches.length;
    const totalCourseFees = students.reduce(
      (sum, s) => sum + s.totalCourseFee,
      0
    );
    const totalCollected = payments.reduce((sum, p) => sum + p.amount, 0);
    const outstandingPayments = studentsWithFinancials.reduce(
      (sum, s) => sum + Math.max(0, s.remainingBalance),
      0
    );

    return {
      totalStudents,
      activeStudents,
      totalBatches,
      totalCourseFees,
      totalCollected,
      outstandingPayments,
    };
  }, [students, studentsWithFinancials, batches, payments]);

  // Monthly Payment Collection Chart Data
  const monthlyCollection = useMemo(() => {
    const counts = MONTH_LABELS.map((m) => {
      const sum = payments
        .filter((p) => p.paymentDate.startsWith(m.key))
        .reduce((acc, p) => acc + p.amount, 0);
      return { ...m, amount: sum };
    });

    // Include any new payments outside Jun-Nov in the latest bucket if needed
    const otherPayments = payments
      .filter((p) => !MONTH_LABELS.some((m) => p.paymentDate.startsWith(m.key)))
      .reduce((acc, p) => acc + p.amount, 0);
    if (otherPayments > 0) {
      counts.push({ key: "other", label: "Current", amount: otherPayments });
    }

    const maxAmount = Math.max(...counts.map((c) => c.amount), 10000);
    return { items: counts, maxAmount };
  }, [payments]);

  // Students Per Batch Chart Data
  const studentsPerBatch = useMemo(() => {
    const list = batches.map((b) => {
      const count = students.filter((s) => s.batchId === b.id).length;
      return {
        id: b.id,
        code: b.batchCode,
        name: b.batchName,
        count,
      };
    });
    const maxCount = Math.max(...list.map((i) => i.count), 1);
    return { list, maxCount };
  }, [batches, students]);

  // Paid vs Partially Paid vs Unpaid Donut Data
  const paymentDistribution = useMemo(() => {
    const total = Math.max(studentsWithFinancials.length, 1);
    const paid = studentsWithFinancials.filter(
      (s) => s.paymentStatus === "Paid" || s.paymentStatus === "Overpaid"
    ).length;
    const partial = studentsWithFinancials.filter(
      (s) => s.paymentStatus === "Partially Paid"
    ).length;
    const unpaid = studentsWithFinancials.filter(
      (s) => s.paymentStatus === "Unpaid"
    ).length;

    return {
      total: studentsWithFinancials.length,
      paid,
      partial,
      unpaid,
      paidPct: Math.round((paid / total) * 100),
      partialPct: Math.round((partial / total) * 100),
      unpaidPct: Math.round((unpaid / total) * 100),
    };
  }, [studentsWithFinancials]);

  const recentPayments = useMemo(() => {
    return [...payments]
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
      .slice(0, 5)
      .map((p) => {
        const stu = studentsWithFinancials.find(
          (s) => s.studentId === p.studentId
        );
        return {
          ...p,
          studentName: stu?.fullName ?? p.studentId,
          studentDbId: stu?.id,
          paymentStatus: stu?.paymentStatus ?? "Paid",
        };
      });
  }, [payments, studentsWithFinancials]);

  // Donut stroke calculations (circumference of r=52 is ~326.7)
  const circumference = 2 * Math.PI * 52;
  const paidArc =
    (paymentDistribution.paid / Math.max(paymentDistribution.total, 1)) *
    circumference;
  const partialArc =
    (paymentDistribution.partial / Math.max(paymentDistribution.total, 1)) *
    circumference;
  const unpaidArc =
    (paymentDistribution.unpaid / Math.max(paymentDistribution.total, 1)) *
    circumference;

  return (
    <div className="space-y-7">
      {/* Hero Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Executive Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time overview of student enrollments, facial identification
            activity, and LKR fee collections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/students/register"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
          >
            <UserPlus className="h-4 w-4 text-indigo-600" />
            Register Student
          </Link>
          <Link
            href="/identify"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
          >
            <ScanFace className="h-4 w-4" />
            Open Face Scanner
          </Link>
        </div>
      </div>

      {/* Empty MongoDB Atlas Onboarding Banner */}
      {students.length === 0 && batches.length === 0 && (
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-blue-50 p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                MongoDB Atlas Connected — Database Ready!
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
                Your <code>facetrack</code> database currently has 0 records.
                Create your first real batch and student, or load sample demo
                records (tagged separately with <code>isDemo: true</code>) to
                explore charts and workflows immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/batches"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Create First Batch
              </Link>
              {currentUser?.role === "Admin" && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={async () => {
                    setSeeding(true);
                    await seedDemoData();
                    setSeeding(false);
                  }}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {seeding ? "Seeding MongoDB..." : "Load Sample Demo Dataset"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6 KPI Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Total Registered Students
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {stats.totalStudents}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {students.filter((s) => s.faceRegistered).length} with biometric face
            profiles enrolled
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Active Students
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <UserCheck className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {stats.activeStudents}
          </p>
          <p className="mt-1 text-xs text-emerald-600 font-medium">
            {stats.totalStudents > 0
              ? Math.round((stats.activeStudents / stats.totalStudents) * 100)
              : 0}
            % active attendance eligibility
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Total Batches
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {stats.totalBatches}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {batches.filter((b) => b.status === "Active").length} active ·{" "}
            {batches.filter((b) => b.status === "Upcoming").length} upcoming
            intake
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Total Course Fees
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {formatLKR(stats.totalCourseFees)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Gross billed tuition across all enrollments
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Total Payments Collected
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CreditCard className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-emerald-700">
            {formatLKR(stats.totalCollected)}
          </p>
          <p className="mt-1 text-xs text-emerald-600 font-medium">
            {payments.length} verified receipt transactions
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Outstanding Payments
            </span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertCircle className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-amber-700">
            {formatLKR(stats.outstandingPayments)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Remaining balance receivable from students
          </p>
        </div>
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Payment Collection Bar Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Monthly Payment Collection
                </h2>
                <p className="text-xs text-slate-500">
                  Fee revenue collected over recent months (LKR)
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <TrendingUp className="h-3.5 w-3.5" />
                Active
              </span>
            </div>

            <div className="mt-8 flex h-52 items-end justify-between gap-3 border-b border-slate-100 pb-3 pt-6">
              {monthlyCollection.items.map((item) => {
                const heightPct = Math.max(
                  Math.round((item.amount / monthlyCollection.maxAmount) * 100),
                  6
                );
                return (
                  <div
                    key={item.key}
                    className="group relative flex h-full flex-1 flex-col items-center justify-end"
                  >
                    {/* Hover Tooltip */}
                    <div className="pointer-events-none absolute -top-8 z-10 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                      {formatLKR(item.amount)}
                    </div>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="w-full max-w-[38px] rounded-t-xl bg-gradient-to-t from-indigo-600 to-blue-500 transition-all duration-300 group-hover:from-indigo-700 group-hover:to-indigo-500 shadow-sm"
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2.5 flex justify-between gap-3 text-center">
              {monthlyCollection.items.map((item) => (
                <div key={item.key} className="flex-1">
                  <span className="text-xs font-medium text-slate-500">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
            <span>Collection Efficiency</span>
            <span className="font-semibold text-slate-900">
              {stats.totalCourseFees > 0
                ? Math.round(
                    (stats.totalCollected / stats.totalCourseFees) * 100
                  )
                : 0}
              % of total billed fees
            </span>
          </div>
        </div>

        {/* Students per Batch Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Students per Batch
                </h2>
                <p className="text-xs text-slate-500">
                  Enrollment distribution by class group
                </p>
              </div>
              <Link
                href="/batches"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Manage
              </Link>
            </div>

            <div className="mt-5 space-y-3.5">
              {studentsPerBatch.list.map((b) => {
                const widthPct = Math.round(
                  (b.count / studentsPerBatch.maxCount) * 100
                );
                return (
                  <div key={b.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 truncate pr-2">
                        {b.name}
                      </span>
                      <span className="shrink-0 font-semibold text-slate-900">
                        {b.count} {b.count === 1 ? "student" : "students"}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${Math.max(widthPct, b.count > 0 ? 10 : 0)}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-blue-500 transition-all duration-300"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-3 text-xs text-slate-500 flex justify-between">
            <span>Total Active Intakes</span>
            <span className="font-semibold text-slate-800">
              {batches.length} Batches
            </span>
          </div>
        </div>

        {/* Paid vs Unpaid Donut Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-3 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Fee Payment Status
            </h2>
            <p className="text-xs text-slate-500">
              Paid vs partially paid vs unpaid
            </p>

            <div className="my-5 flex items-center justify-center">
              <div className="relative h-36 w-36">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 128 128">
                  <circle
                    cx="64"
                    cy="64"
                    r="52"
                    fill="none"
                    stroke="#f1f5f9"
                    strokeWidth="14"
                  />
                  {/* Paid Segment */}
                  <circle
                    cx="64"
                    cy="64"
                    r="52"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="14"
                    strokeDasharray={`${paidArc} ${circumference}`}
                    strokeDashoffset={0}
                  />
                  {/* Partially Paid Segment */}
                  <circle
                    cx="64"
                    cy="64"
                    r="52"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="14"
                    strokeDasharray={`${partialArc} ${circumference}`}
                    strokeDashoffset={-paidArc}
                  />
                  {/* Unpaid Segment */}
                  <circle
                    cx="64"
                    cy="64"
                    r="52"
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="14"
                    strokeDasharray={`${unpaidArc} ${circumference}`}
                    strokeDashoffset={-(paidArc + partialArc)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-bold text-slate-900">
                    {paymentDistribution.total}
                  </span>
                  <span className="text-[11px] text-slate-500">Students</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Settled / Paid
              </span>
              <span className="font-semibold text-slate-900">
                {paymentDistribution.paid} ({paymentDistribution.paidPct}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Partially Paid
              </span>
              <span className="font-semibold text-slate-900">
                {paymentDistribution.partial} ({paymentDistribution.partialPct}
                %)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                Unpaid
              </span>
              <span className="font-semibold text-slate-900">
                {paymentDistribution.unpaid} ({paymentDistribution.unpaidPct}%)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Activity Tables: Recently Identified Students & Recent Payments */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recently Identified Students */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recently Identified Students
              </h2>
              <p className="text-xs text-slate-500">
                Latest camera recognition &amp; attendance checkpoints
              </p>
            </div>
            <Link
              href="/attendance"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View History
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {identificationLogs.slice(0, 5).map((log) => {
              const matchedStu = studentsWithFinancials.find(
                (s) => s.studentId === log.studentId
              );
              return (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white bg-gradient-to-br ${
                        matchedStu?.avatarColor ?? "from-slate-400 to-slate-500"
                      }`}
                    >
                      {log.studentId ? getInitials(log.studentName) : "?"}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {matchedStu ? (
                          <Link
                            href={`/students/${matchedStu.id}`}
                            className="truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {log.studentName}
                          </Link>
                        ) : (
                          <span className="truncate text-sm font-medium text-slate-600">
                            {log.studentName}
                          </span>
                        )}
                        {log.confidenceScore !== null && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              log.result === "Matched"
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {log.confidenceScore.toFixed(1)}%
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {log.batchName} · {log.identifiedAt}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {log.result === "Matched" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {log.attendanceStatus}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                        {log.result}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Payment Transactions */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recent Payment Transactions
              </h2>
              <p className="text-xs text-slate-500">
                Latest tuition fee receipts recorded in LKR
              </p>
            </div>
            <Link
              href="/payments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              All Payments
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Student</th>
                  <th className="px-4 py-3">Receipt</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPayments.map((pay) => (
                  <tr
                    key={pay.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="px-6 py-3.5">
                      {pay.studentDbId ? (
                        <Link
                          href={`/students/${pay.studentDbId}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {pay.studentName}
                        </Link>
                      ) : (
                        <span className="font-semibold text-slate-900">
                          {pay.studentName}
                        </span>
                      )}
                      <div className="text-xs text-slate-500">
                        {formatDateDisplay(pay.paymentDate)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                      {pay.receiptNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                        {pay.paymentMethod}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="font-semibold text-slate-900">
                        {formatLKR(pay.amount)}
                      </div>
                      <div className="mt-0.5">
                        <PaymentStatusBadge status={pay.paymentStatus} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
