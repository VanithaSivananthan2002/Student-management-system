/**
 * Centralized configuration & connectivity helper for the Python FastAPI ML Service.
 * Prevents localhost fallbacks on deployed Vercel environments and provides
 * accurate, environment-aware error diagnostics.
 */

export interface AiServiceConfig {
  baseUrl: string;
  isConfigured: boolean;
  isProduction: boolean;
  isLocalhostUrl: boolean;
  misconfiguredInProd: boolean;
  headers: Record<string, string>;
}

function normalizeServiceUrl(raw: string): string {
  let trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (!/^https?:\/\//i.test(trimmed)) {
    const isLocal =
      trimmed.startsWith("localhost") || trimmed.startsWith("127.0.0.1");
    trimmed = `${isLocal ? "http" : "https"}://${trimmed}`;
  }
  return trimmed;
}

export function getAiServiceConfig(): AiServiceConfig {
  const rawEnv =
    process.env.FACE_SERVICE_URL ||
    process.env.AI_SERVICE_URL ||
    process.env.NEXT_PUBLIC_FACE_SERVICE_URL ||
    process.env.NEXT_PUBLIC_AI_SERVICE_URL ||
    "";

  const isVercelOrProd =
    Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production";

  const normalized = normalizeServiceUrl(rawEnv);
  const effectiveUrl =
    normalized || (isVercelOrProd ? "" : "http://127.0.0.1:8000");

  const isLocalhostUrl =
    !effectiveUrl ||
    /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(
      effectiveUrl
    );

  // On Vercel, localhost will never reach an external FastAPI server.
  const isVercel = Boolean(process.env.VERCEL);
  const misconfiguredInProd = isVercel && (!normalized || isLocalhostUrl);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (process.env.AI_SERVICE_API_KEY) {
    headers["Authorization"] = `Bearer ${process.env.AI_SERVICE_API_KEY}`;
  }

  return {
    baseUrl: effectiveUrl,
    isConfigured: Boolean(normalized) && !misconfiguredInProd,
    isProduction: isVercelOrProd,
    isLocalhostUrl,
    misconfiguredInProd,
    headers,
  };
}

export function formatAiConnectionError(
  err: unknown,
  cfg: AiServiceConfig
): string {
  if (cfg.misconfiguredInProd || !cfg.baseUrl) {
    return "FACE_SERVICE_URL is not configured in Vercel Environment Variables (or points to localhost). Set FACE_SERVICE_URL to your deployed Render/Railway FastAPI URL and redeploy.";
  }

  const msg = err instanceof Error ? err.message : String(err ?? "");
  const isTimeout =
    msg.includes("TimeoutError") ||
    msg.includes("aborted") ||
    msg.toLowerCase().includes("timeout");

  if (isTimeout) {
    return cfg.isProduction
      ? "The deployed FastAPI AI service timed out (it may be waking up from a cold start on Render/Railway). Please wait 15–30 seconds and click Recheck."
      : `AI service at ${cfg.baseUrl} timed out while responding.`;
  }

  if (cfg.isProduction && !cfg.isLocalhostUrl) {
    return `Cannot reach deployed FastAPI AI service at ${cfg.baseUrl}. Verify that your Render/Railway service is running and FACE_SERVICE_URL is correct.`;
  }

  return `Cannot reach local FastAPI AI service at ${cfg.baseUrl}. Start it with "npm run ai" (uvicorn on port 8000).`;
}
