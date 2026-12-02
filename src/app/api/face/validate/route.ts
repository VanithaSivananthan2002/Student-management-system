import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const image = String(body.image ?? "");
    const autoAlign = Boolean(body.autoAlign);

    if (!image) {
      return NextResponse.json(
        { error: "Image payload is required." },
        { status: 400 }
      );
    }

    const faceServiceUrl =
      process.env.FACE_SERVICE_URL || "http://127.0.0.1:8000";

    try {
      const res = await fetch(`${faceServiceUrl}/validate-face`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, autoAlign }),
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        return NextResponse.json(
          { error: errData.detail || "Face validation request failed." },
          { status: res.status }
        );
      }

      const data = await res.json();
      return NextResponse.json(data);
    } catch {
      return NextResponse.json({
        status: "service_offline",
        aligned: true,
        message:
          "AI service is offline — manual alignment will be applied without landmark check.",
      });
    }
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to validate face.",
      },
      { status: 500 }
    );
  }
}
