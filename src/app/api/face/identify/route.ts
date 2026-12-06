import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { StudentModel } from "@/models/Student";
import { BatchModel } from "@/models/Batch";
import { PaymentModel } from "@/models/Payment";
import { IdentificationLogModel } from "@/models/IdentificationLog";
import { getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { calculatePaymentSummary } from "@/lib/utils";
import { formatAiConnectionError, getAiServiceConfig } from "@/lib/ai-service";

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
    const threshold = Math.min(99, Math.max(50, Number(body.threshold) || 75));

    if (!image) {
      return NextResponse.json(
        { error: "Captured face image is required." },
        { status: 400 }
      );
    }

    const cfg = getAiServiceConfig();
    if (cfg.misconfiguredInProd || !cfg.baseUrl) {
      return NextResponse.json({
        status: "service_offline",
        message: formatAiConnectionError(null, cfg),
      });
    }

    // Gather registered student 512-D ArcFace embeddings server-side only (never exposed to client!)
    const enrolledStudents = await StudentModel.find({
      faceRegistered: true,
      faceConsent: true,
    })
      .select("studentId +faceEmbedding +faceEmbeddings")
      .lean();

    const candidates = enrolledStudents
      .map((s) => {
        const poseEmbeddings = Array.isArray(s.faceEmbeddings)
          ? s.faceEmbeddings.filter(
              (vec) => Array.isArray(vec) && vec.length === 512
            )
          : [];
        const centroid =
          Array.isArray(s.faceEmbedding) && s.faceEmbedding.length === 512
            ? s.faceEmbedding
            : poseEmbeddings[0] ?? [];
        return {
          studentId: s.studentId,
          embedding: centroid,
          embeddings: poseEmbeddings,
        };
      })
      .filter(
        (c) => c.embedding.length === 512 || c.embeddings.length > 0
      );

    const nowLabel = new Date().toLocaleString("en-GB", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    let aiResponse: Response;
    try {
      aiResponse = await fetch(`${cfg.baseUrl}/identify`, {
        method: "POST",
        headers: cfg.headers,
        body: JSON.stringify({
          image,
          threshold: threshold / 100,
          candidates,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(25000),
      });
    } catch (err) {
      return NextResponse.json({
        status: "service_offline",
        message: formatAiConnectionError(err, cfg),
      });
    }

    if (!aiResponse.ok) {
      const errBody = await aiResponse.json().catch(() => ({}));
      return NextResponse.json({
        status: "service_offline",
        message:
          errBody.detail ||
          errBody.error ||
          `AI service returned HTTP ${aiResponse.status}.`,
      });
    }

    const aiData = await aiResponse.json();

    if (aiData.status === "no_face") {
      return NextResponse.json({
        status: "no_face",
        message:
          aiData.message ||
          "No clear face detected in the captured image. Please center the student's face in good lighting.",
      });
    }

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
        ? aiData.confidence <= 1 && aiData.confidence > 0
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
        confidenceScore:
          confidencePct > 0 ? Number(confidencePct.toFixed(1)) : null,
        result: "No Match",
        attendanceStatus: "N/A",
        performedBy: user.name,
        isDemo: false,
      });

      return NextResponse.json({
        status: "no_match",
        confidence:
          confidencePct > 0 ? Number(confidencePct.toFixed(1)) : undefined,
        cosineSimilarity:
          typeof aiData.cosineSimilarity === "number"
            ? aiData.cosineSimilarity
            : undefined,
        enrolledEmbeddingsCount: candidates.length,
        message:
          candidates.length === 0
            ? "Student Not Found — no enrolled 512-D ArcFace student embeddings found in MongoDB."
            : "Student Not Found",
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
        message: "Student Not Found",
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
      cosineSimilarity:
        typeof aiData.cosineSimilarity === "number"
          ? aiData.cosineSimilarity
          : undefined,
      uncertain: Boolean(aiData.uncertain),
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
