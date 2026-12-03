import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { AttendanceModel } from "@/models/Attendance";
import { StudentModel } from "@/models/Student";
import { IdentificationLogModel } from "@/models/IdentificationLog";
import { getSessionUser, recordAuditLog } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const docs = await AttendanceModel.find()
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const attendance = docs.map((a) => ({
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

    return NextResponse.json({ attendance });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load attendance",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const body = await req.json();

    const studentId = String(body.studentId ?? "").trim();
    const batchId = String(body.batchId ?? "").trim();
    const status =
      body.status === "Late" || body.status === "Excused"
        ? body.status
        : "Present";
    const verificationMethod =
      body.verificationMethod === "Manual Lookup"
        ? "Manual Lookup"
        : "Face Recognition";

    if (!studentId || !batchId) {
      return NextResponse.json(
        { error: "Student ID and Batch ID are required." },
        { status: 400 }
      );
    }

    const today = String(body.date || new Date().toISOString().slice(0, 10));

    const duplicate = await AttendanceModel.findOne({
      studentId,
      date: today,
    }).lean();

    if (duplicate) {
      return NextResponse.json(
        {
          error: `Attendance already recorded today (${today} at ${duplicate.time}) for student ${studentId}. Duplicate same-day attendance is blocked.`,
        },
        { status: 409 }
      );
    }

    const stu = await StudentModel.findOne({ studentId }).lean();
    if (!stu) {
      return NextResponse.json(
        { error: "Student record not found." },
        { status: 404 }
      );
    }

    const timeStr = new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const created = await AttendanceModel.create({
      studentId,
      studentRef: stu._id,
      batchId,
      date: today,
      time: timeStr,
      status,
      verificationMethod,
      recordedBy: user.name,
      isDemo: false,
    });

    // Update most recent pending IdentificationLog for this student if present
    await IdentificationLogModel.findOneAndUpdate(
      { studentId, attendanceStatus: "Pending" },
      { attendanceStatus: "Marked Present" },
      { sort: { createdAt: -1 } }
    );

    await recordAuditLog({
      action: "MARK_ATTENDANCE",
      targetType: "Attendance",
      targetId: String(created._id),
      user,
      details: `Marked ${status} for ${stu.fullName} (${studentId}) via ${verificationMethod}`,
    });

    return NextResponse.json(
      {
        record: {
          id: String(created._id),
          studentId: created.studentId,
          batchId: String(created.batchId),
          date: created.date,
          time: created.time,
          status: created.status,
          recordedBy: created.recordedBy,
          verificationMethod: created.verificationMethod,
          isDemo: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to mark attendance",
      },
      { status: 500 }
    );
  }
}
