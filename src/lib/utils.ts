import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Payment, PaymentStatus } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatLKR(amount: number): string {
  const isNegative = amount < 0;
  const absVal = Math.abs(amount);
  const formatted = new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(absVal);
  return `${isNegative ? "- " : ""}Rs. ${formatted}`;
}

export function maskNIC(nic: string): string {
  const clean = nic.trim();
  if (clean.length <= 5) return "•••••";
  if (clean.length === 10) {
    // e.g. 992451234V -> 99••••234V
    return `${clean.slice(0, 2)}••••${clean.slice(6)}`;
  }
  // e.g. 200419203845 -> 2004•••••845
  return `${clean.slice(0, 4)}•••••${clean.slice(-3)}`;
}

export function validateSriLankanNIC(nic: string): boolean {
  const clean = nic.trim().toUpperCase();
  const oldNicRegex = /^[0-9]{9}[VX]$/;
  const newNicRegex = /^[0-9]{12}$/;
  return oldNicRegex.test(clean) || newNicRegex.test(clean);
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function calculatePaymentSummary(
  totalCourseFee: number,
  studentPayments: Payment[]
): {
  totalPaid: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
} {
  const totalPaid = studentPayments.reduce((sum, p) => sum + p.amount, 0);
  const remainingBalance = totalCourseFee - totalPaid;

  let paymentStatus: PaymentStatus = "Unpaid";
  if (totalPaid <= 0) {
    paymentStatus = totalCourseFee === 0 ? "Paid" : "Unpaid";
  } else if (totalPaid > totalCourseFee) {
    paymentStatus = "Overpaid";
  } else if (totalPaid === totalCourseFee) {
    paymentStatus = "Paid";
  } else {
    paymentStatus = "Partially Paid";
  }

  return {
    totalPaid,
    remainingBalance,
    paymentStatus,
  };
}

export function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
