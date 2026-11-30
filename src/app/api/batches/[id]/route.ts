import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { BatchModel } from "@/models/Batch";
import { StudentModel } from "@/models/Student";
import { getSessionUser, recordAuditLog } from "@/lib/auth";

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

    const updated = await BatchModel.findByIdAndUpdate(
      id,
      {
        batchCode: String(body.batchCode ?? "").trim(),
        batchName: String(body.batchName ?? "").trim(),
        courseName: String(body.courseName ?? "").trim(),
        courseFee: Math.max(0, Number(body.courseFee) || 0),
        startDate: String(body.startDate ?? ""),
        schedule: String(body.schedule ?? ""),
        instructor: String(body.instructor ?? "").trim(),
        room: String(body.room ?? "").trim(),
        status: body.status,
      },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({ error: "Batch not found." }, { status: 404 });
    }

    return NextResponse.json({
      batch: {
        id: String(updated._id),
        batchCode: updated.batchCode,
        batchName: updated.batchName,
        courseName: updated.courseName,
        courseFee: updated.courseFee,
        startDate: updated.startDate,
        schedule: updated.schedule,
        instructor: updated.instructor,
        room: updated.room,
        status: updated.status,
        isDemo: !!updated.isDemo,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update batch" },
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
        { error: "Only Admin users can delete batches." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    await connectDB();

    const enrolledCount = await StudentModel.countDocuments({ batchId: id });
    if (enrolledCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete batch while ${enrolledCount} student(s) are assigned to it. Please reassign them first.`,
        },
        { status: 400 }
      );
    }

    const deleted = await BatchModel.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Batch not found." }, { status: 404 });
    }

    await recordAuditLog({
      action: "DELETE_BATCH",
      targetType: "Batch",
      targetId: id,
      user,
      details: `Deleted batch ${deleted.batchName} (${deleted.batchCode})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete batch" },
      { status: 500 }
    );
  }
}
