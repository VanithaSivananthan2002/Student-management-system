import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { BatchModel } from "@/models/Batch";
import { getSessionUser, recordAuditLog } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const docs = await BatchModel.find().sort({ createdAt: -1 }).lean();

    const batches = docs.map((b) => ({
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

    return NextResponse.json({ batches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load batches" },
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

    const batchName = String(body.batchName ?? "").trim();
    const courseName = String(body.courseName ?? "").trim();
    const batchCode = String(
      body.batchCode ?? `BAT-${Date.now().toString().slice(-4)}`
    ).trim();

    if (!batchName || !courseName) {
      return NextResponse.json(
        { error: "Batch name and course name are required." },
        { status: 400 }
      );
    }

    const duplicateCode = await BatchModel.findOne({ batchCode });
    if (duplicateCode) {
      return NextResponse.json(
        { error: `Batch code "${batchCode}" already exists.` },
        { status: 409 }
      );
    }

    const created = await BatchModel.create({
      batchCode,
      batchName,
      courseName,
      courseFee: Math.max(0, Number(body.courseFee) || 0),
      startDate: String(body.startDate || new Date().toISOString().slice(0, 10)),
      schedule: String(body.schedule || "TBD"),
      instructor: String(body.instructor ?? "").trim(),
      room: String(body.room ?? "").trim(),
      status:
        body.status === "Upcoming" || body.status === "Completed"
          ? body.status
          : "Active",
      isDemo: false,
    });

    await recordAuditLog({
      action: "CREATE_BATCH",
      targetType: "Batch",
      targetId: String(created._id),
      user,
      details: `Created batch ${created.batchName} (${created.batchCode})`,
    });

    return NextResponse.json(
      {
        batch: {
          id: String(created._id),
          batchCode: created.batchCode,
          batchName: created.batchName,
          courseName: created.courseName,
          courseFee: created.courseFee,
          startDate: created.startDate,
          schedule: created.schedule,
          instructor: created.instructor,
          room: created.room,
          status: created.status,
          isDemo: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create batch" },
      { status: 500 }
    );
  }
}
