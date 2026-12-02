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

    const previewUrl =
      typeof body.previewUrl === "string" ? body.previewUrl : undefined;
    const images: string[] = Array.isArray(body.images) ? body.images : [];
    const faceServiceUrl =
      process.env.FACE_SERVICE_URL || "http://127.0.0.1:8000";

    let embeddingSaved = false;
    let validSamples = Math.max(1, Number(body.samplesCount) || images.length || 1);
    let aiWarning: string | undefined;

    if (images.length > 0) {
      try {
        const aiRes = await fetch(`${faceServiceUrl}/extract-embedding`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ images }),
          signal: AbortSignal.timeout(15000),
        });

        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          if (aiJson.status === "no_face") {
            return NextResponse.json(
              {
                error:
                  aiJson.message ||
                  "No clear face detected in the captured image(s).",
              },
              { status: 400 }
            );
          }
          if (Array.isArray(aiJson.embedding) && aiJson.embedding.length > 0) {
            student.faceEmbedding = aiJson.embedding;
            validSamples = Number(aiJson.validSamples) || validSamples;
            embeddingSaved = true;
          }
        }
      } catch {
        aiWarning =
          "Python AI service is currently offline (run `npm run ai`). Student profile saved, but face embeddings need the AI service running.";
      }
    }

    student.faceConsent = true;
    student.faceRegistered = embeddingSaved || images.length > 0;
    student.faceSamplesCount = validSamples;
    if (previewUrl) {
      student.facePreviewUrl = previewUrl;
    }
    await student.save();

    await recordAuditLog({
      action: "ENROLL_FACE_DATA",
      targetType: "Student",
      targetId: studentDbId,
      user,
      details: `Enrolled biometric face embedding (${validSamples} samples, embeddingSaved=${embeddingSaved}) for ${student.fullName}`,
    });

    return NextResponse.json({
      ok: true,
      embeddingSaved,
      warning: aiWarning,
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
