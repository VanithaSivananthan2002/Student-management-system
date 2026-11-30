"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardCheck,
  ScanFace,
  Search,
  XCircle,
} from "lucide-react";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { formatDateDisplay } from "@/lib/utils";

export default function AttendanceAndLogsPage() {
  const {
    attendance,
    identificationLogs,
    studentsWithFinancials,
    batches,
  } = useFaceTrack();

  const [tab, setTab] = useState<"identifications" | "attendance">(
    "identifications"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState("ALL");

  const enrichedAttendance = useMemo(() => {
    return attendance.map((att) => {
      const stu = studentsWithFinancials.find(
        (s) => s.studentId === att.studentId
      );
      const batch = batches.find((b) => b.id === att.batchId);
      return {
        ...att,
        studentName: stu?.fullName ?? att.studentId,
        studentDbId: stu?.id,
        batchName: batch?.batchName ?? att.batchId,
      };
    });
  }, [attendance, studentsWithFinancials, batches]);

  const filteredIdentifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return identificationLogs.filter((log) => {
      const matchesSearch =
        !q ||
        log.studentName.toLowerCase().includes(q) ||
        (log.studentId ?? "").toLowerCase().includes(q) ||
        log.batchName.toLowerCase().includes(q);
      return matchesSearch;
    });
  }, [identificationLogs, searchQuery]);

  const filteredAttendance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedAttendance.filter((att) => {
      const matchesSearch =
        !q ||
        att.studentName.toLowerCase().includes(q) ||
        att.studentId.toLowerCase().includes(q);
      const matchesBatch =
        batchFilter === "ALL" || att.batchId === batchFilter;
      return matchesSearch && matchesBatch;
    });
  }, [enrichedAttendance, searchQuery, batchFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Attendance &amp; Identification History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Audit trail of facial recognition checkpoints and confirmed batch
            attendance sessions.
          </p>
        </div>
        <Link
          href="/identify"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
        >
          <ScanFace className="h-4 w-4" />
          Identify &amp; Mark Attendance
        </Link>
      </div>

      {/* Tabs + Search Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("identifications")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === "identifications"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <ScanFace className="h-3.5 w-3.5" />
            Identification History ({identificationLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("attendance")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              tab === "attendance"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Confirmed Attendance ({attendance.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === "attendance" && (
            <select
              aria-label="Filter attendance by batch"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchName}
                </option>
              ))}
            </select>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student or batch..."
              className="rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {tab === "identifications" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Student Name</th>
                  <th className="px-4 py-3.5">Batch</th>
                  <th className="px-4 py-3.5">Date &amp; Time</th>
                  <th className="px-4 py-3.5">Identification Result</th>
                  <th className="px-4 py-3.5">Attendance Status</th>
                  <th className="px-6 py-3.5 text-right">Performed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIdentifications.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">
                        {log.studentName}
                      </div>
                      {log.studentId && (
                        <div className="font-mono text-xs text-slate-500">
                          {log.studentId}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {log.batchName}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {log.identifiedAt}
                    </td>
                    <td className="px-4 py-4">
                      {log.result === "Matched" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Matched (
                          {log.confidenceScore !== null
                            ? `${log.confidenceScore.toFixed(1)}%`
                            : "100%"}
                          )
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                          <XCircle className="h-3.5 w-3.5" />
                          {log.result}
                          {log.confidenceScore !== null
                            ? ` (${log.confidenceScore.toFixed(1)}%)`
                            : ""}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs font-medium text-slate-700">
                      {log.attendanceStatus}
                    </td>
                    <td className="px-6 py-4 text-right text-xs text-slate-500">
                      {log.performedBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Student</th>
                  <th className="px-4 py-3.5">Batch</th>
                  <th className="px-4 py-3.5">Date &amp; Time</th>
                  <th className="px-4 py-3.5">Verification Method</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAttendance.map((att) => (
                  <tr key={att.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      {att.studentDbId ? (
                        <Link
                          href={`/students/${att.studentDbId}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {att.studentName}
                        </Link>
                      ) : (
                        <span className="font-semibold text-slate-900">
                          {att.studentName}
                        </span>
                      )}
                      <div className="font-mono text-xs text-slate-500">
                        {att.studentId}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-700">
                      {att.batchName}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {formatDateDisplay(att.date)} · {att.time}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {att.verificationMethod}
                    </td>
                    <td className="px-4 py-4">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        {att.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right text-xs text-slate-500">
                      {att.recordedBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
