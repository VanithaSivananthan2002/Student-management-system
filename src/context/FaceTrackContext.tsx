"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AttendanceRecord,
  AttendanceStatus,
  Batch,
  IdentificationLog,
  Payment,
  PaymentMethod,
  StaffUser,
  Student,
  StudentWithFinancials,
} from "@/types";
import { calculatePaymentSummary } from "@/lib/utils";

interface NewStudentInput {
  fullName: string;
  nic: string;
  phone: string;
  address: string;
  course: string;
  batchId: string;
  registrationDate: string;
  totalCourseFee: number;
  initialPayment: number;
  initialPaymentMethod: PaymentMethod;
  studentStatus: "Active" | "Inactive";
  faceRegistered: boolean;
  faceConsent: boolean;
  faceSamplesCount: number;
  facePreviewUrl?: string;
  faceImages?: string[];
}

interface UpdateStudentInput {
  fullName: string;
  nic: string;
  phone: string;
  address: string;
  course: string;
  batchId: string;
  totalCourseFee: number;
  studentStatus: "Active" | "Inactive";
}

interface NewBatchInput {
  batchCode: string;
  batchName: string;
  courseName: string;
  courseFee: number;
  startDate: string;
  schedule: string;
  instructor: string;
  room: string;
  status: "Active" | "Upcoming" | "Completed";
}

interface NewPaymentInput {
  studentId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  description: string;
}

interface EditPaymentInput {
  id: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  description: string;
  auditNote: string;
}

interface FaceTrackContextValue {
  currentUser: StaffUser | null;
  isLoading: boolean;
  dbError: string | null;
  batches: Batch[];
  students: Student[];
  studentsWithFinancials: StudentWithFinancials[];
  payments: Payment[];
  attendance: AttendanceRecord[];
  identificationLogs: IdentificationLog[];
  matchThreshold: number;
  setMatchThreshold: (val: number) => void;
  login: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshAll: () => Promise<void>;
  seedDemoData: () => Promise<{ ok: boolean; message?: string; error?: string }>;
  clearDemoData: () => Promise<{ ok: boolean; message?: string; error?: string }>;
  addStudent: (
    input: NewStudentInput
  ) => Promise<{ ok: boolean; error?: string; student?: Student }>;
  updateStudent: (
    id: string,
    input: UpdateStudentInput
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleStudentStatus: (id: string) => Promise<void>;
  deleteStudent: (id: string) => Promise<{ ok: boolean; error?: string }>;
  deleteStudentFaceData: (id: string) => Promise<void>;
  updateStudentFaceData: (
    id: string,
    samplesCount: number,
    previewUrl?: string,
    images?: string[]
  ) => Promise<void>;
  addBatch: (
    input: NewBatchInput
  ) => Promise<{ ok: boolean; error?: string; batch?: Batch }>;
  updateBatch: (
    id: string,
    input: NewBatchInput
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteBatch: (id: string) => Promise<{ ok: boolean; error?: string }>;
  assignStudentToBatch: (
    studentId: string,
    batchId: string,
    syncFee?: boolean
  ) => Promise<void>;
  addPayment: (
    input: NewPaymentInput
  ) => Promise<{ ok: boolean; error?: string; payment?: Payment }>;
  editPayment: (
    input: EditPaymentInput
  ) => Promise<{ ok: boolean; error?: string }>;
  markAttendance: (params: {
    studentId: string;
    batchId: string;
    status?: AttendanceStatus;
    verificationMethod: "Face Recognition" | "Manual Lookup";
  }) => Promise<{ ok: boolean; error?: string; record?: AttendanceRecord }>;
  identifyFaceViaApi: (
    image: string,
    threshold: number
  ) => Promise<{
    status:
      | "matched"
      | "no_match"
      | "no_face"
      | "multiple_faces"
      | "service_offline";
    student?: StudentWithFinancials;
    confidence?: number;
    lfwPrediction?: { className: string; probability: number } | null;
    message?: string;
  }>;
  logIdentificationAttempt: (
    entry: Omit<IdentificationLog, "id" | "performedBy">
  ) => Promise<IdentificationLog | null>;
}

const FaceTrackContext = createContext<FaceTrackContextValue | undefined>(
  undefined
);

export function FaceTrackProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [identificationLogs, setIdentificationLogs] = useState<
    IdentificationLog[]
  >([]);
  const [matchThreshold, setMatchThreshold] = useState<number>(75);

  const refreshAll = useCallback(async () => {
    setDbError(null);
    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (!meRes.ok) {
        setCurrentUser(null);
        setIsLoading(false);
        return;
      }
      const meData = await meRes.json();
      setCurrentUser(meData.user);

      const dashRes = await fetch("/api/dashboard/statistics", {
        cache: "no-store",
      });
      if (!dashRes.ok) {
        const errBody = await dashRes.json().catch(() => ({}));
        setDbError(errBody.error || "Unable to load MongoDB records.");
        setIsLoading(false);
        return;
      }
      const data = await dashRes.json();
      setBatches(data.batches ?? []);
      setStudents(data.students ?? []);
      setPayments(data.payments ?? []);
      setAttendance(data.attendance ?? []);
      setIdentificationLogs(data.identificationLogs ?? []);
    } catch (err) {
      setDbError(
        err instanceof Error ? err.message : "Network error connecting to API."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pathname === "/login" || pathname === "/register") {
      setIsLoading(false);
      return;
    }
    if (pathname === "/") {
      // Lightweight session check for the public Home page header without blocking render
      setIsLoading(false);
      fetch("/api/auth/me", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.user) setCurrentUser(d.user);
        })
        .catch(() => {});
      return;
    }
    refreshAll();
  }, [pathname, refreshAll]);

  const studentsWithFinancials: StudentWithFinancials[] = useMemo(() => {
    return students.map((student) => {
      const batch = batches.find((b) => b.id === student.batchId);
      const stuPayments = payments.filter(
        (p) => p.studentId === student.studentId
      );
      const summary = calculatePaymentSummary(
        student.totalCourseFee,
        stuPayments
      );
      return {
        ...student,
        batchName: batch ? batch.batchName : "Unassigned Batch",
        totalPaid: summary.totalPaid,
        remainingBalance: summary.remainingBalance,
        paymentStatus: summary.paymentStatus,
      };
    });
  }, [students, batches, payments]);

  const login = async (email: string, password: string) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || "Login failed." };
      }
      setCurrentUser(data.user);
      await refreshAll();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Login request failed.",
      };
    }
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setCurrentUser(null);
    router.push("/login");
  };

  const seedDemoData = async () => {
    const res = await fetch("/api/seed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "seed" }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await refreshAll();
    return { ok: true, message: data.message };
  };

  const clearDemoData = async () => {
    const res = await fetch("/api/seed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear" }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await refreshAll();
    return { ok: true, message: data.message };
  };

  const addStudent = async (input: NewStudentInput) => {
    const res = await fetch("/api/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to register student." };
    }

    if (
      input.faceConsent &&
      input.faceImages &&
      input.faceImages.length > 0 &&
      data.student?.id
    ) {
      await fetch("/api/students/register-face", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: data.student.id,
          action: "enroll",
          samplesCount: input.faceImages.length,
          previewUrl: input.facePreviewUrl,
          images: input.faceImages,
        }),
      }).catch(() => {});
    }

    await refreshAll();
    return { ok: true, student: data.student };
  };

  const updateStudent = async (id: string, input: UpdateStudentInput) => {
    const res = await fetch(`/api/students/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to update student." };
    }
    await refreshAll();
    return { ok: true };
  };

  const toggleStudentStatus = async (id: string) => {
    const target = students.find((s) => s.id === id);
    if (!target) return;
    await fetch(`/api/students/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentStatus: target.studentStatus === "Active" ? "Inactive" : "Active",
      }),
    });
    await refreshAll();
  };

  const deleteStudent = async (id: string) => {
    const res = await fetch(`/api/students/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to delete student." };
    }
    await refreshAll();
    return { ok: true };
  };

  const deleteStudentFaceData = async (id: string) => {
    await fetch("/api/students/register-face", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "delete" }),
    });
    await refreshAll();
  };

  const updateStudentFaceData = async (
    id: string,
    samplesCount: number,
    previewUrl?: string,
    images?: string[]
  ) => {
    await fetch("/api/students/register-face", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        action: "enroll",
        samplesCount,
        previewUrl,
        images: images ?? (previewUrl ? [previewUrl] : []),
      }),
    });
    await refreshAll();
  };

  const addBatch = async (input: NewBatchInput) => {
    const res = await fetch("/api/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to create batch." };
    }
    await refreshAll();
    return { ok: true, batch: data.batch };
  };

  const updateBatch = async (id: string, input: NewBatchInput) => {
    const res = await fetch(`/api/batches/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to update batch." };
    }
    await refreshAll();
    return { ok: true };
  };

  const deleteBatch = async (id: string) => {
    const res = await fetch(`/api/batches/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to delete batch." };
    }
    await refreshAll();
    return { ok: true };
  };

  const assignStudentToBatch = async (
    studentId: string,
    batchId: string,
    syncFee = false
  ) => {
    const targetStu = students.find((s) => s.studentId === studentId);
    const targetBatch = batches.find((b) => b.id === batchId);
    if (!targetStu || !targetBatch) return;

    await fetch(`/api/students/${targetStu.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        batchId: targetBatch.id,
        course: targetBatch.courseName,
        totalCourseFee: syncFee
          ? targetBatch.courseFee
          : targetStu.totalCourseFee,
      }),
    });
    await refreshAll();
  };

  const addPayment = async (input: NewPaymentInput) => {
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to record payment." };
    }
    await refreshAll();
    return { ok: true, payment: data.payment };
  };

  const editPayment = async (input: EditPaymentInput) => {
    const res = await fetch(`/api/payments/${input.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error || "Failed to edit payment." };
    }
    await refreshAll();
    return { ok: true };
  };

  const markAttendance = async ({
    studentId,
    batchId,
    status = "Present",
    verificationMethod,
  }: {
    studentId: string;
    batchId: string;
    status?: AttendanceStatus;
    verificationMethod: "Face Recognition" | "Manual Lookup";
  }) => {
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId,
        batchId,
        status,
        verificationMethod,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || "Could not record attendance.",
      };
    }
    await refreshAll();
    return { ok: true, record: data.record };
  };

  const identifyFaceViaApi = async (image: string, threshold: number) => {
    const res = await fetch("/api/face/identify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image, threshold }),
    });
    const data = await res.json();
    if (data.log) {
      setIdentificationLogs((prev) => [data.log, ...prev]);
    }
    return data;
  };

  const logIdentificationAttempt = async (
    entry: Omit<IdentificationLog, "id" | "performedBy">
  ): Promise<IdentificationLog | null> => {
    const res = await fetch("/api/identifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.log) {
      setIdentificationLogs((prev) => [data.log, ...prev]);
    }
    return data.log ?? null;
  };

  return (
    <FaceTrackContext.Provider
      value={{
        currentUser,
        isLoading,
        dbError,
        batches,
        students,
        studentsWithFinancials,
        payments,
        attendance,
        identificationLogs,
        matchThreshold,
        setMatchThreshold,
        login,
        logout,
        refreshAll,
        seedDemoData,
        clearDemoData,
        addStudent,
        updateStudent,
        toggleStudentStatus,
        deleteStudent,
        deleteStudentFaceData,
        updateStudentFaceData,
        addBatch,
        updateBatch,
        deleteBatch,
        assignStudentToBatch,
        addPayment,
        editPayment,
        markAttendance,
        identifyFaceViaApi,
        logIdentificationAttempt,
      }}
    >
      {children}
    </FaceTrackContext.Provider>
  );
}

export function useFaceTrack() {
  const ctx = useContext(FaceTrackContext);
  if (!ctx) {
    throw new Error("useFaceTrack must be used within a FaceTrackProvider");
  }
  return ctx;
}
