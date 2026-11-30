import React from "react";
import { cn } from "@/lib/utils";
import { BatchStatus, PaymentStatus, StudentStatus } from "@/types";

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const styles: Record<PaymentStatus, string> = {
    Paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    "Partially Paid": "bg-amber-50 text-amber-700 ring-amber-600/20",
    Unpaid: "bg-rose-50 text-rose-700 ring-rose-600/20",
    Overpaid: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  };

  const dots: Record<PaymentStatus, string> = {
    Paid: "bg-emerald-500",
    "Partially Paid": "bg-amber-500",
    Unpaid: "bg-rose-500",
    Overpaid: "bg-indigo-500",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        styles[status]
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dots[status])} />
      {status}
    </span>
  );
}

export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        status === "Active"
          ? "bg-blue-50 text-blue-700 ring-blue-600/20"
          : "bg-slate-100 text-slate-600 ring-slate-500/20"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "Active" ? "bg-blue-600" : "bg-slate-400"
        )}
      />
      {status}
    </span>
  );
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const styles: Record<BatchStatus, string> = {
    Active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    Upcoming: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
    Completed: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        styles[status]
      )}
    >
      {status}
    </span>
  );
}
