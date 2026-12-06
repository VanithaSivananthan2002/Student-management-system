"use client";

import React from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { AiServiceHealthInfo } from "@/hooks/useAiServiceStatus";

interface AiServiceBadgeProps {
  health: AiServiceHealthInfo;
  onRefresh: () => void;
  showModelDetails?: boolean;
}

export function AiServiceBadge({
  health,
  onRefresh,
  showModelDetails = false,
}: AiServiceBadgeProps) {
  if (health.state === "checking") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-300/70"
        title="Verifying FastAPI service and face recognition model..."
      >
        <Loader2 className="h-3 w-3 animate-spin text-indigo-600" />
        Checking...
      </span>
    );
  }

  if (health.state === "online") {
    return (
      <button
        type="button"
        onClick={onRefresh}
        title="Click to re-verify AI service health (auto-refreshes every 30s)"
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 hover:bg-emerald-100/80 transition-colors"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        <span>
          AI Service Online
          {showModelDetails && health.modelFile
            ? ` · ${health.modelFile} (${health.embeddingDim ?? 512}-D)`
            : ""}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onRefresh}
      title={
        health.reason
          ? `${health.reason} (Click to recheck)`
          : "AI Service Offline — click to recheck"
      }
      className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20 hover:bg-rose-100 transition-colors"
    >
      <span className="h-2 w-2 rounded-full bg-rose-500" />
      <span>AI Service Offline</span>
      <RefreshCw className="h-3 w-3 ml-0.5 text-rose-600" />
    </button>
  );
}
