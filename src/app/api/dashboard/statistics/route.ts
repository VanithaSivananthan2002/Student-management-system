import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { BatchModel } from "@/models/Batch";
import { StudentModel } from "@/models/Student";
import { PaymentModel } from "@/models/Payment";
import { AttendanceModel } from "@/models/Attendance";
import { IdentificationLogModel } from "@/models/IdentificationLog";
import { getSessionUser } from "@/lib/auth";
import { calculatePaymentSummary } from "@/lib/utils";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();

    const [batchDocs, studentDocs, paymentDocs, attendanceDocs, logDocs] =
      await Promise.all([
        BatchModel.find().sort({ createdAt: -1 }).lean(),
        StudentModel.find().sort({ createdAt: -1 }).lean(),
        PaymentModel.find().sort({ paymentDate: -1, createdAt: -1 }).lean(),
        AttendanceModel.find().sort({ date: -1, createdAt: -1 }).lean(),
        IdentificationLogModel.find().sort({ createdAt: -1 }).limit(100).lean(),
      ]);

    const batches = batchDocs.map((b) => ({
      id: String(b._id),
      batchCode: b.batchCode,
      batchName: b.batchName,
      courseName: b.courseName,
      courseFee: b.courseFee,
      startDate: b.startDate,
      schedule: b.schedule,
      instructor: b.instructor ?? "",
      room: b.room ?? "",
      status: b.status,
      isDemo: !!b.isDemo,
    }));

    const batchMap = new Map(batches.map((b) => [b.id, b.batchName]));

    const payments = paymentDocs.map((p) => ({
      id: String(p._id),
      studentId: p.studentId,
      amount: p.amount,
      paymentDate: p.paymentDate,
      paymentMethod: p.paymentMethod,
      receiptNumber: p.receiptNumber,
      description: p.description,
      createdBy: p.createdBy,
      auditHistory: p.auditHistory ?? [],
      isDemo: !!p.isDemo,
    }));

    const students = studentDocs.map((s) => {
      const stuPayments = payments.filter((p) => p.studentId === s.studentId);
      const summary = calculatePaymentSummary(s.totalCourseFee, stuPayments);
      return {
        id: String(s._id),
        studentId: s.studentId,
        fullName: s.fullName,
        nic: s.nic,
        phone: s.phone,
        address: s.address,
        course: s.course,
        batchId: String(s.batchId),
        batchName: batchMap.get(String(s.batchId)) ?? "Unassigned Batch",
        registrationDate: s.registrationDate,
        totalCourseFee: s.totalCourseFee,
        studentStatus: s.studentStatus,
        faceRegistered: s.faceRegistered,
        faceConsent: s.faceConsent,
        faceSamplesCount: s.faceSamplesCount,
        facePreviewUrl: s.facePreviewUrl,
        avatarColor: s.avatarColor,
        totalPaid: summary.totalPaid,
        remainingBalance: summary.remainingBalance,
        paymentStatus: summary.paymentStatus,
        isDemo: !!s.isDemo,
        createdAt: s.createdAt?.toISOString?.() ?? new Date().toISOString(),
        updatedAt: s.updatedAt?.toISOString?.() ?? new Date().toISOString(),
      };
    });

    const attendance = attendanceDocs.map((a) => ({
      id: String(a._id),
      studentId: a.studentId,
      batchId: String(a.batchId),
      date: a.date,
      time: a.time,
      status: a.status,
      recordedBy: a.recordedBy,
      verificationMethod: a.verificationMethod,
      isDemo: !!a.isDemo,
    }));

    const identificationLogs = logDocs.map((l) => ({
      id: String(l._id),
      studentId: l.studentId,
      studentName: l.studentName,
      batchName: l.batchName,
      identifiedAt: l.identifiedAt,
      confidenceScore: l.confidenceScore,
      result: l.result,
      attendanceStatus: l.attendanceStatus,
      performedBy: l.performedBy,
      isDemo: !!l.isDemo,
    }));

    const statistics = {
      totalStudents: students.length,
      realStudents: students.filter((s) => !s.isDemo).length,
      demoStudents: students.filter((s) => s.isDemo).length,
      activeStudents: students.filter((s) => s.studentStatus === "Active")
        .length,
      totalBatches: batches.length,
      totalCourseFees: students.reduce((sum, s) => sum + s.totalCourseFee, 0),
      totalCollected: payments.reduce((sum, p) => sum + p.amount, 0),
      outstandingPayments: students.reduce(
        (sum, s) => sum + Math.max(0, s.remainingBalance),
        0
      ),
    };

    return NextResponse.json({
      statistics,
      batches,
      students,
      payments,
      attendance,
      identificationLogs,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to compute dashboard statistics",
      },
      { status: 500 }
    );
  }
}
