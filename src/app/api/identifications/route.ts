import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { IdentificationLogModel } from "@/models/IdentificationLog";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const docs = await IdentificationLogModel.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const logs = docs.map((l) => ({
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

    return NextResponse.json({ identificationLogs: logs });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load identification logs",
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

    const created = await IdentificationLogModel.create({
      studentId: body.studentId ?? null,
      studentName: String(body.studentName || "Unknown"),
      batchName: String(body.batchName || "—"),
      identifiedAt: String(
        body.identifiedAt ||
          new Date().toLocaleString("en-GB", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })
      ),
      confidenceScore:
        typeof body.confidenceScore === "number" ? body.confidenceScore : null,
      result:
        body.result === "Matched" || body.result === "Multiple Faces"
          ? body.result
          : "No Match",
      attendanceStatus: body.attendanceStatus || "N/A",
      performedBy: user.name,
      isDemo: false,
    });

    return NextResponse.json(
      {
        log: {
          id: String(created._id),
          studentId: created.studentId,
          studentName: created.studentName,
          batchName: created.batchName,
          identifiedAt: created.identifiedAt,
          confidenceScore: created.confidenceScore,
          result: created.result,
          attendanceStatus: created.attendanceStatus,
          performedBy: created.performedBy,
          isDemo: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to log identification",
      },
      { status: 500 }
    );
  }
}
