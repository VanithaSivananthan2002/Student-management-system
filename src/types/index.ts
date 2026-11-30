export type UserRole = "Admin" | "Staff";

export type BatchStatus = "Active" | "Upcoming" | "Completed";

export type StudentStatus = "Active" | "Inactive";

export type PaymentStatus = "Paid" | "Partially Paid" | "Unpaid" | "Overpaid";

export type PaymentMethod = "Cash" | "Bank Transfer" | "Online Payment" | "Other";

export type AttendanceStatus = "Present" | "Late" | "Excused";

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
}

export interface Batch {
  id: string;
  batchCode: string;
  batchName: string;
  courseName: string;
  courseFee: number;
  startDate: string;
  schedule: string;
  instructor: string;
  room: string;
  status: BatchStatus;
  isDemo?: boolean;
}

export interface FaceCaptureSample {
  id: string;
  angleLabel: string;
  dataUrl: string;
  capturedAt: string;
}

export interface Student {
  id: string;
  studentId: string; // e.g. FT-2026-001
  fullName: string;
  nic: string;
  phone: string;
  address: string;
  course: string;
  batchId: string;
  registrationDate: string;
  totalCourseFee: number;
  studentStatus: StudentStatus;
  faceRegistered: boolean;
  faceConsent: boolean;
  faceSamplesCount: number;
  facePreviewUrl?: string;
  avatarColor: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAuditEntry {
  id: string;
  editedAt: string;
  editedBy: string;
  previousAmount: number;
  newAmount: number;
  previousMethod: PaymentMethod;
  newMethod: PaymentMethod;
  note: string;
}

export interface Payment {
  id: string;
  studentId: string; // references Student.studentId
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  receiptNumber: string;
  description: string;
  createdBy: string;
  auditHistory: PaymentAuditEntry[];
  isDemo?: boolean;
}

export interface AttendanceRecord {
  id: string;
  studentId: string; // references Student.studentId
  batchId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm AM/PM
  status: AttendanceStatus;
  recordedBy: string;
  verificationMethod: "Face Recognition" | "Manual Lookup";
  isDemo?: boolean;
}

export interface IdentificationLog {
  id: string;
  studentId: string | null;
  studentName: string;
  batchName: string;
  identifiedAt: string;
  confidenceScore: number | null;
  result: "Matched" | "No Match" | "Multiple Faces";
  attendanceStatus: "Marked Present" | "Already Marked" | "Pending" | "N/A";
  performedBy: string;
  isDemo?: boolean;
}

export interface StudentWithFinancials extends Student {
  batchName: string;
  totalPaid: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
}
