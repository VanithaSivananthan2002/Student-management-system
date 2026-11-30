import { connectDB } from "@/lib/mongodb";
import { BatchModel } from "@/models/Batch";
import { StudentModel } from "@/models/Student";
import { PaymentModel } from "@/models/Payment";
import { AttendanceModel } from "@/models/Attendance";
import { IdentificationLogModel } from "@/models/IdentificationLog";
import {
  DEMO_ATTENDANCE,
  DEMO_BATCHES,
  DEMO_IDENTIFICATION_LOGS,
  DEMO_PAYMENTS,
  DEMO_STUDENTS,
} from "@/data/demo-data";

export async function seedDemoDataset(): Promise<{
  batchesInserted: number;
  studentsInserted: number;
  paymentsInserted: number;
}> {
  await connectDB();

  // Remove existing demo-flagged records first to prevent duplicates, preserving all real records (isDemo: false)
  await Promise.all([
    BatchModel.deleteMany({ isDemo: true }),
    StudentModel.deleteMany({ isDemo: true }),
    PaymentModel.deleteMany({ isDemo: true }),
    AttendanceModel.deleteMany({ isDemo: true }),
    IdentificationLogModel.deleteMany({ isDemo: true }),
  ]);

  const batchMap = new Map<string, string>();
  let batchesInserted = 0;

  for (const b of DEMO_BATCHES) {
    // Check if batchCode already exists as a real batch
    const existing = await BatchModel.findOne({ batchCode: b.batchCode });
    if (existing) {
      batchMap.set(b.id, String(existing._id));
      continue;
    }
    const created = await BatchModel.create({
      batchCode: b.batchCode,
      batchName: b.batchName,
      courseName: b.courseName,
      courseFee: b.courseFee,
      startDate: b.startDate,
      schedule: b.schedule,
      instructor: b.instructor,
      room: b.room,
      status: b.status,
      isDemo: true,
    });
    batchMap.set(b.id, String(created._id));
    batchesInserted += 1;
  }

  const studentObjectIdMap = new Map<string, string>();
  let studentsInserted = 0;

  for (const s of DEMO_STUDENTS) {
    const existing = await StudentModel.findOne({
      $or: [{ studentId: s.studentId }, { nic: s.nic.toUpperCase() }],
    });
    if (existing) {
      studentObjectIdMap.set(s.studentId, String(existing._id));
      continue;
    }
    const mappedBatchId = batchMap.get(s.batchId);
    if (!mappedBatchId) continue;

    const createdStu = await StudentModel.create({
      studentId: s.studentId,
      fullName: s.fullName,
      nic: s.nic.toUpperCase(),
      phone: s.phone,
      address: s.address,
      course: s.course,
      batchId: mappedBatchId,
      registrationDate: s.registrationDate,
      totalCourseFee: s.totalCourseFee,
      faceRegistered: s.faceRegistered,
      faceConsent: s.faceConsent,
      faceSamplesCount: s.faceSamplesCount,
      avatarColor: s.avatarColor,
      studentStatus: s.studentStatus,
      isDemo: true,
    });
    studentObjectIdMap.set(s.studentId, String(createdStu._id));
    studentsInserted += 1;
  }

  let paymentsInserted = 0;
  for (const p of DEMO_PAYMENTS) {
    const exists = await PaymentModel.findOne({ receiptNumber: p.receiptNumber });
    if (exists) continue;
    await PaymentModel.create({
      studentId: p.studentId,
      studentRef: studentObjectIdMap.get(p.studentId),
      amount: p.amount,
      paymentDate: p.paymentDate,
      paymentMethod: p.paymentMethod,
      receiptNumber: p.receiptNumber,
      description: p.description,
      createdBy: p.createdBy,
      auditHistory: [],
      isDemo: true,
    });
    paymentsInserted += 1;
  }

  for (const att of DEMO_ATTENDANCE) {
    const mappedBatchId = batchMap.get(att.batchId);
    if (!mappedBatchId) continue;
    const exists = await AttendanceModel.findOne({
      studentId: att.studentId,
      batchId: mappedBatchId,
      date: att.date,
    });
    if (exists) continue;
    await AttendanceModel.create({
      studentId: att.studentId,
      studentRef: studentObjectIdMap.get(att.studentId),
      batchId: mappedBatchId,
      date: att.date,
      time: att.time,
      status: att.status,
      verificationMethod: att.verificationMethod,
      recordedBy: att.recordedBy,
      isDemo: true,
    });
  }

  for (const log of DEMO_IDENTIFICATION_LOGS) {
    await IdentificationLogModel.create({
      studentId: log.studentId,
      studentName: log.studentName,
      batchName: log.batchName,
      identifiedAt: log.identifiedAt,
      confidenceScore: log.confidenceScore,
      result: log.result,
      attendanceStatus: log.attendanceStatus,
      performedBy: log.performedBy,
      isDemo: true,
    });
  }

  return { batchesInserted, studentsInserted, paymentsInserted };
}

export async function clearDemoDataset(): Promise<void> {
  await connectDB();
  await Promise.all([
    BatchModel.deleteMany({ isDemo: true }),
    StudentModel.deleteMany({ isDemo: true }),
    PaymentModel.deleteMany({ isDemo: true }),
    AttendanceModel.deleteMany({ isDemo: true }),
    IdentificationLogModel.deleteMany({ isDemo: true }),
  ]);
}
