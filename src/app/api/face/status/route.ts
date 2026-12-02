import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const faceServiceUrl =
    process.env.FACE_SERVICE_URL || "http://127.0.0.1:8000";

  try {
    const res = await fetch(`${faceServiceUrl}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return NextResponse.json({ online: false, serviceUrl: faceServiceUrl });
    }
    const info = await res.json();
    return NextResponse.json({
      online: true,
      serviceUrl: faceServiceUrl,
      ...info,
    });
  } catch {
    return NextResponse.json({ online: false, serviceUrl: faceServiceUrl });
  }
}
