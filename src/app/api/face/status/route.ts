import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { formatAiConnectionError, getAiServiceConfig } from "@/lib/ai-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cfg = getAiServiceConfig();
  const checkedAt = new Date().toISOString();

  if (cfg.misconfiguredInProd || !cfg.baseUrl) {
    return NextResponse.json(
      {
        online: false,
        modelLoaded: false,
        detectorLoaded: false,
        reason: formatAiConnectionError(null, cfg),
        checkedAt,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  try {
    const res = await fetch(`${cfg.baseUrl}/health`, {
      method: "GET",
      headers: cfg.headers,
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });

    const info = await res.json().catch(() => ({}));

    const modelLoaded = Boolean(info.modelLoaded);
    const detectorLoaded = info.detectorLoaded !== false;
    const isHealthy =
      res.ok &&
      modelLoaded &&
      detectorLoaded &&
      (info.status === "ok" || info.status === "online");

    if (!isHealthy) {
      return NextResponse.json(
        {
          online: false,
          modelLoaded,
          detectorLoaded,
          reason:
            info.error ||
            info.detail ||
            (!res.ok
              ? `AI service returned HTTP ${res.status}.`
              : "AI service responded, but the required ArcFace model is not loaded."),
          checkedAt,
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    return NextResponse.json(
      {
        online: true,
        modelLoaded: true,
        detectorLoaded: true,
        modelFile: info.modelFile,
        embeddingModel: info.embeddingModel,
        architecture: info.architecture,
        embeddingDim: info.embeddingDim,
        faceDetector: info.faceDetector,
        checkedAt,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        online: false,
        modelLoaded: false,
        detectorLoaded: false,
        reason: formatAiConnectionError(err, cfg),
        checkedAt,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
