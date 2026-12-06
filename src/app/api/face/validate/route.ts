import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { formatAiConnectionError, getAiServiceConfig } from "@/lib/ai-service";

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

    const cfg = getAiServiceConfig();
    if (cfg.misconfiguredInProd || !cfg.baseUrl) {
      return NextResponse.json({
        status: "service_offline",
        aligned: true,
        message: formatAiConnectionError(null, cfg),
      });
    }

    try {
      const res = await fetch(`${cfg.baseUrl}/validate-face`, {
        method: "POST",
        headers: cfg.headers,
        body: JSON.stringify({ image, autoAlign }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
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
    } catch (err) {
      return NextResponse.json({
        status: "service_offline",
        aligned: true,
        message: `${formatAiConnectionError(err, cfg)} Manual crop alignment will be applied.`,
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
