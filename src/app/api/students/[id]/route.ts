import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { StudentModel } from "@/models/Student";
import { PaymentModel } from "@/models/Payment";
import { AttendanceModel } from "@/models/Attendance";
import { BatchModel } from "@/models/Batch";
import { getSessionUser, recordAuditLog } from "@/lib/auth";
import { calculatePaymentSummary, validateSriLankanNIC } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    await connectDB();

    const s = await StudentModel.findById(id).lean();
    if (!s) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    const [batch, paymentDocs] = await Promise.all([
      BatchModel.findById(s.batchId).lean(),
      PaymentModel.find({ studentId: s.studentId }).lean(),
    ]);

    const formattedPayments = paymentDocs.map((p) => ({
      id: String(p._id),
      studentId: p.studentId,
      amount: p.amount,
      paymentDate: p.paymentDate,
      paymentMethod: p.paymentMethod,
      receiptNumber: p.receiptNumber,
      description: p.description,
      createdBy: p.createdBy,
      auditHistory: p.auditHistory ?? [],
    }));

    const summary = calculatePaymentSummary(s.totalCourseFee, formattedPayments);

    return NextResponse.json({
      student: {
        id: String(s._id),
        studentId: s.studentId,
        fullName: s.fullName,
        nic: s.nic,
        phone: s.phone,
        address: s.address,
        course: s.course,
        batchId: String(s.batchId),
        batchName: batch?.batchName ?? "Unassigned Batch",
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
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load student" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    await connectDB();
    const body = await req.json();

    const existing = await StudentModel.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    if (body.nic !== undefined) {
      const normalizedNic = String(body.nic).trim().toUpperCase();
      if (!validateSriLankanNIC(normalizedNic)) {
        return NextResponse.json(
          { error: "Invalid Sri Lankan NIC format." },
          { status: 400 }
        );
      }
      const duplicate = await StudentModel.findOne({
        _id: { $ne: id },
        nic: normalizedNic,
      }).lean();
      if (duplicate) {
        return NextResponse.json(
          {
            error: `NIC ${normalizedNic} already belongs to ${duplicate.fullName} (${duplicate.studentId}).`,
          },
          { status: 409 }
        );
      }
      existing.nic = normalizedNic;
    }

    if (body.fullName !== undefined)
      existing.fullName = String(body.fullName).trim();
    if (body.phone !== undefined) existing.phone = String(body.phone).trim();
    if (body.address !== undefined)
      existing.address = String(body.address).trim();
    if (body.course !== undefined) existing.course = String(body.course).trim();
    if (body.batchId !== undefined) existing.batchId = body.batchId;
    if (body.totalCourseFee !== undefined) {
      existing.totalCourseFee = Math.max(0, Number(body.totalCourseFee) || 0);
    }
    if (
      body.studentStatus === "Active" ||
      body.studentStatus === "Inactive"
    ) {
      existing.studentStatus = body.studentStatus;
    }

    await existing.save();

    await recordAuditLog({
      action: "UPDATE_STUDENT",
      targetType: "Student",
      targetId: id,
      user,
      details: `Updated student ${existing.fullName} (${existing.studentId})`,
    });

    return NextResponse.json({
      student: {
        id: String(existing._id),
        studentId: existing.studentId,
        fullName: existing.fullName,
        nic: existing.nic,
        phone: existing.phone,
        address: existing.address,
        course: existing.course,
        batchId: String(existing.batchId),
        registrationDate: existing.registrationDate,
        totalCourseFee: existing.totalCourseFee,
        studentStatus: existing.studentStatus,
        faceRegistered: existing.faceRegistered,
        faceConsent: existing.faceConsent,
        faceSamplesCount: existing.faceSamplesCount,
        facePreviewUrl: existing.facePreviewUrl,
        avatarColor: existing.avatarColor,
        isDemo: !!existing.isDemo,
        createdAt: existing.createdAt.toISOString(),
        updatedAt: existing.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to update student",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "Admin") {
      return NextResponse.json(
        { error: "Only Admin users can delete student records." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    await connectDB();

    const target = await StudentModel.findByIdAndDelete(id);
    if (!target) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    await Promise.all([
      PaymentModel.deleteMany({ studentId: target.studentId }),
      AttendanceModel.deleteMany({ studentId: target.studentId }),
    ]);

    await recordAuditLog({
      action: "DELETE_STUDENT",
      targetType: "Student",
      targetId: id,
      user,
      details: `Deleted student ${target.fullName} (${target.studentId}) and associated records`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to delete student",
      },
      { status: 500 }
    );
  }
}
