"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AiHealthState = "checking" | "online" | "offline";

export interface AiServiceHealthInfo {
  state: AiHealthState;
  online: boolean;
  modelLoaded: boolean;
  modelFile?: string;
  architecture?: string;
  embeddingDim?: number;
  faceDetector?: string;
  reason?: string;
  checkedAt?: string;
}

export function useAiServiceStatus(
  pollIntervalMs: number = 30_000,
  enabled: boolean = true
) {
  const [health, setHealth] = useState<AiServiceHealthInfo>({
    state: "checking",
    online: false,
    modelLoaded: false,
  });

  const inFlightRef = useRef(false);

  const checkStatus = useCallback(
    async (showCheckingState: boolean = false) => {
      if (!enabled || inFlightRef.current) return;
      inFlightRef.current = true;

      if (showCheckingState) {
        setHealth((prev) => ({ ...prev, state: "checking" }));
      }

      try {
        const res = await fetch("/api/face/status", {
          method: "GET",
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });

        if (res.status === 401) {
          inFlightRef.current = false;
          return;
        }

        const data = await res.json().catch(() => ({}));
        const isOnlineAndModelReady =
          res.ok && Boolean(data.online) && Boolean(data.modelLoaded);

        if (isOnlineAndModelReady) {
          setHealth({
            state: "online",
            online: true,
            modelLoaded: true,
            modelFile: data.modelFile,
            architecture: data.architecture,
            embeddingDim: data.embeddingDim,
            faceDetector: data.faceDetector,
            checkedAt: data.checkedAt,
            reason: undefined,
          });
        } else {
          setHealth({
            state: "offline",
            online: false,
            modelLoaded: Boolean(data.modelLoaded),
            reason:
              data.reason ||
              data.error ||
              "AI face recognition service is currently unavailable.",
            checkedAt: data.checkedAt,
          });
        }
      } catch {
        setHealth({
          state: "offline",
          online: false,
          modelLoaded: false,
          reason: "Network error while checking AI service health.",
        });
      } finally {
        inFlightRef.current = false;
      }
    },
    [enabled]
  );

  useEffect(() => {
    if (!enabled) return;

    void checkStatus(true);

    const timer = window.setInterval(() => {
      void checkStatus(false);
    }, pollIntervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkStatus(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [checkStatus, enabled, pollIntervalMs]);

  return {
    health,
    refreshStatus: () => checkStatus(true),
  };
}
