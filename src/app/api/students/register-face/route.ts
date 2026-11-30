import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { StudentModel } from "@/models/Student";
import { getSessionUser, recordAuditLog } from "@/lib/auth";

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
      "+faceEmbedding"
    );
    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    if (action === "delete") {
      student.faceEmbedding = [];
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

    // Enroll / update face samples; attempt FastAPI embedding extraction if service is running
    const samplesCount = Math.max(1, Number(body.samplesCount) || 1);
    const previewUrl =
      typeof body.previewUrl === "string" ? body.previewUrl : undefined;
    const images: string[] = Array.isArray(body.images) ? body.images : [];

    let embeddingSaved = false;
    const faceServiceUrl = process.env.FACE_SERVICE_URL;
    if (faceServiceUrl && images.length > 0) {
      try {
        const aiRes = await fetch(`${faceServiceUrl}/extract-embedding`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ images }),
          signal: AbortSignal.timeout(5000),
        });
        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          if (Array.isArray(aiJson.embedding) && aiJson.embedding.length > 0) {
            student.faceEmbedding = aiJson.embedding;
            embeddingSaved = true;
          }
        }
      } catch {
        // FastAPI AI service is not started yet; metadata saved cleanly for next phase
      }
    }

    student.faceConsent = true;
    student.faceRegistered = true;
    student.faceSamplesCount = samplesCount;
    if (previewUrl) {
      student.facePreviewUrl = previewUrl;
    }
    await student.save();

    await recordAuditLog({
      action: "ENROLL_FACE_DATA",
      targetType: "Student",
      targetId: studentDbId,
      user,
      details: `Updated biometric face enrollment (${samplesCount} samples) for ${student.fullName}`,
    });

    return NextResponse.json({
      ok: true,
      embeddingSaved,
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
