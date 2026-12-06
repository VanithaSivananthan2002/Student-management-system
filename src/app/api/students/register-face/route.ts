import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { StudentModel } from "@/models/Student";
import { getSessionUser, recordAuditLog } from "@/lib/auth";
import { formatAiConnectionError, getAiServiceConfig } from "@/lib/ai-service";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const body = await req.json();
    const studentDbId = String(body.id ?? "");
    const action = body.action === "delete" ? "delete" : "enroll";

    const student = await StudentModel.findById(studentDbId).select(
      "+faceEmbedding +faceEmbeddings"
    );
    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    if (action === "delete") {
      student.faceEmbedding = [];
      student.faceEmbeddings = [];
      student.embeddingModel = "";
      student.faceEnrolledAt = undefined;
      student.faceRegistered = false;
      student.faceConsent = false;
      student.faceSamplesCount = 0;
      student.facePreviewUrl = undefined;
      await student.save();

      await recordAuditLog({
        action: "DELETE_FACE_DATA",
        targetType: "Student",
        targetId: studentDbId,
        user,
        details: `Revoked consent and erased face biometric data for ${student.fullName} (${student.studentId})`,
      });

      return NextResponse.json({
        ok: true,
        message: "Biometric consent revoked and face data erased.",
      });
    }

    const previewUrl =
      typeof body.previewUrl === "string" ? body.previewUrl : undefined;
    const images: string[] = Array.isArray(body.images)
      ? body.images.filter((x: unknown) => typeof x === "string" && x.length > 0)
      : previewUrl
      ? [previewUrl]
      : [];

    if (images.length === 0) {
      return NextResponse.json(
        { error: "At least one clear face image is required for enrollment." },
        { status: 400 }
      );
    }

    const cfg = getAiServiceConfig();
    if (cfg.misconfiguredInProd || !cfg.baseUrl) {
      return NextResponse.json(
        { error: formatAiConnectionError(null, cfg) },
        { status: 503 }
      );
    }

    let aiRes: Response;
    try {
      aiRes = await fetch(`${cfg.baseUrl}/extract-embedding`, {
        method: "POST",
        headers: cfg.headers,
        body: JSON.stringify({ images }),
        cache: "no-store",
        signal: AbortSignal.timeout(25000),
      });
    } catch (err) {
      return NextResponse.json(
        { error: formatAiConnectionError(err, cfg) },
        { status: 503 }
      );
    }

    const aiJson = await aiRes.json();
    if (
      !aiRes.ok ||
      aiJson.status === "no_face" ||
      !Array.isArray(aiJson.embedding) ||
      aiJson.embedding.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            aiJson.message ||
            aiJson.detail ||
            "No clear single face detected in the provided photo(s).",
        },
        { status: 400 }
      );
    }

    student.faceEmbedding = aiJson.embedding;
    student.faceEmbeddings = Array.isArray(aiJson.embeddings)
      ? aiJson.embeddings
      : [aiJson.embedding];
    student.embeddingModel = String(
      aiJson.embeddingModel || "arcface-w600k-mbf-512"
    );
    student.faceEnrolledAt = new Date();
    student.faceConsent = true;
    student.faceRegistered = true;
    student.faceSamplesCount =
      Number(aiJson.validSamples) || student.faceEmbeddings.length;
    if (previewUrl) {
      student.facePreviewUrl = previewUrl;
    } else if (images[0]) {
      student.facePreviewUrl = images[0];
    }

    await student.save();

    await recordAuditLog({
      action: "ENROLL_FACE_DATA",
      targetType: "Student",
      targetId: studentDbId,
      user,
      details: `Enrolled ${student.faceSamplesCount} ArcFace 512-D pose embedding(s) for ${student.fullName}`,
    });

    return NextResponse.json({
      ok: true,
      embeddingSaved: true,
      validSamples: student.faceSamplesCount,
      duplicatesSkipped: aiJson.duplicatesSkipped ?? 0,
      student: {
        id: String(student._id),
        faceRegistered: student.faceRegistered,
        faceConsent: student.faceConsent,
        faceSamplesCount: student.faceSamplesCount,
        facePreviewUrl: student.facePreviewUrl,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update face registration",
      },
      { status: 500 }
    );
  }
}
