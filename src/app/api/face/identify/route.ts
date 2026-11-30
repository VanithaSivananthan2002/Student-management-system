import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { StudentModel } from "@/models/Student";
import { BatchModel } from "@/models/Batch";
import { PaymentModel } from "@/models/Payment";
import { IdentificationLogModel } from "@/models/IdentificationLog";
import { getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { calculatePaymentSummary } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const limit = checkRateLimit(`identify:${user.id}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Rate limit reached. Please wait ${limit.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    await connectDB();
    const body = await req.json();
    const image = String(body.image ?? "");
    const threshold = Math.min(99, Math.max(50, Number(body.threshold) || 80));

    if (!image) {
      return NextResponse.json(
        { error: "Captured face image is required." },
        { status: 400 }
      );
    }

    const faceServiceUrl =
      process.env.FACE_SERVICE_URL || "http://localhost:8000";

    // Gather registered student embeddings securely (server-side only; never sent to client!)
    const enrolledStudents = await StudentModel.find({
      faceRegistered: true,
      faceConsent: true,
    })
      .select("studentId faceEmbedding")
      .lean();

    const candidates = enrolledStudents
      .filter(
        (s) => Array.isArray(s.faceEmbedding) && s.faceEmbedding.length > 0
      )
      .map((s) => ({
        studentId: s.studentId,
        embedding: s.faceEmbedding,
      }));

    const nowLabel = new Date().toLocaleString("en-GB", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    let aiResponse: Response;
    try {
      aiResponse = await fetch(`${faceServiceUrl}/identify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image,
          threshold: threshold / 100,
          candidates,
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // FastAPI service is not running yet — return honest status without guessing a random student
      return NextResponse.json({
        status: "service_offline",
        message:
          "No matching student found. Please try again or search manually. (Python FastAPI AI service at " +
          faceServiceUrl +
          " is not running yet.)",
      });
    }

    const aiData = await aiResponse.json();

    if (aiData.status === "multiple_faces") {
      const log = await IdentificationLogModel.create({
        studentId: null,
        studentName: "Multiple Faces Frame",
        batchName: "—",
        identifiedAt: nowLabel,
        confidenceScore: null,
        result: "Multiple Faces",
        attendanceStatus: "N/A",
        performedBy: user.name,
        isDemo: false,
      });

      return NextResponse.json({
        status: "multiple_faces",
        message:
          "Multiple faces detected. Please ask other students to step back and capture only one student's face.",
        log: {
          id: String(log._id),
          studentId: null,
          studentName: log.studentName,
          batchName: log.batchName,
          identifiedAt: log.identifiedAt,
          confidenceScore: null,
          result: log.result,
          attendanceStatus: log.attendanceStatus,
          performedBy: log.performedBy,
        },
      });
    }

    const confidencePct =
      typeof aiData.confidence === "number"
        ? aiData.confidence <= 1
          ? aiData.confidence * 100
          : aiData.confidence
        : 0;

    if (
      aiData.status !== "matched" ||
      !aiData.studentId ||
      confidencePct < threshold
    ) {
      const log = await IdentificationLogModel.create({
        studentId: null,
        studentName: "Unrecognized Individual",
        batchName: "—",
        identifiedAt: nowLabel,
        confidenceScore: confidencePct > 0 ? Number(confidencePct.toFixed(1)) : null,
        result: "No Match",
        attendanceStatus: "N/A",
        performedBy: user.name,
        isDemo: false,
      });

      return NextResponse.json({
        status: "no_match",
        confidence: confidencePct > 0 ? Number(confidencePct.toFixed(1)) : undefined,
        message:
          "No matching student found. Please try again or search manually.",
        log: {
          id: String(log._id),
          studentId: null,
          studentName: log.studentName,
          batchName: log.batchName,
          identifiedAt: log.identifiedAt,
          confidenceScore: log.confidenceScore,
          result: log.result,
          attendanceStatus: log.attendanceStatus,
          performedBy: log.performedBy,
        },
      });
    }

    const matchedStu = await StudentModel.findOne({
      studentId: aiData.studentId,
    }).lean();

    if (!matchedStu) {
      return NextResponse.json({
        status: "no_match",
        message:
          "No matching student found. Please try again or search manually.",
      });
    }

    const [batch, paymentDocs] = await Promise.all([
      BatchModel.findById(matchedStu.batchId).lean(),
      PaymentModel.find({ studentId: matchedStu.studentId }).lean(),
    ]);

    const summary = calculatePaymentSummary(
      matchedStu.totalCourseFee,
      paymentDocs.map((p) => ({
        id: String(p._id),
        studentId: p.studentId,
        amount: p.amount,
        paymentDate: p.paymentDate,
        paymentMethod: p.paymentMethod,
        receiptNumber: p.receiptNumber,
        description: p.description,
        createdBy: p.createdBy,
        auditHistory: p.auditHistory ?? [],
      }))
    );

    const log = await IdentificationLogModel.create({
      studentId: matchedStu.studentId,
      studentName: matchedStu.fullName,
      batchName: batch?.batchName ?? "Unassigned Batch",
      identifiedAt: nowLabel,
      confidenceScore: Number(confidencePct.toFixed(1)),
      result: "Matched",
      attendanceStatus: "Pending",
      performedBy: user.name,
      isDemo: false,
    });

    return NextResponse.json({
      status: "matched",
      confidence: Number(confidencePct.toFixed(1)),
      student: {
        id: String(matchedStu._id),
        studentId: matchedStu.studentId,
        fullName: matchedStu.fullName,
        nic: matchedStu.nic,
        phone: matchedStu.phone,
        address: matchedStu.address,
        course: matchedStu.course,
        batchId: String(matchedStu.batchId),
        batchName: batch?.batchName ?? "Unassigned Batch",
        registrationDate: matchedStu.registrationDate,
        totalCourseFee: matchedStu.totalCourseFee,
        studentStatus: matchedStu.studentStatus,
        faceRegistered: matchedStu.faceRegistered,
        faceConsent: matchedStu.faceConsent,
        faceSamplesCount: matchedStu.faceSamplesCount,
        facePreviewUrl: matchedStu.facePreviewUrl,
        avatarColor: matchedStu.avatarColor,
        totalPaid: summary.totalPaid,
        remainingBalance: summary.remainingBalance,
        paymentStatus: summary.paymentStatus,
        isDemo: !!matchedStu.isDemo,
        createdAt: matchedStu.createdAt.toISOString(),
        updatedAt: matchedStu.updatedAt.toISOString(),
      },
      log: {
        id: String(log._id),
        studentId: log.studentId,
        studentName: log.studentName,
        batchName: log.batchName,
        identifiedAt: log.identifiedAt,
        confidenceScore: log.confidenceScore,
        result: log.result,
        attendanceStatus: log.attendanceStatus,
        performedBy: log.performedBy,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Identification failed" },
      { status: 500 }
    );
  }
}
