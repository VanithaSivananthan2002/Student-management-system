import React from "react";
import { cn } from "@/lib/utils";

interface FaceTrackLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<FaceTrackLogoProps["size"]>, string> = {
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-12 w-12",
  xl: "h-16 w-16",
};

export function FaceTrackLogo({
  size = "md",
  className,
}: FaceTrackLogoProps) {
  return (
    <img
      src="/images/facetrack-logo.png"
      alt="FaceTrack Logo"
      className={cn(
        "shrink-0 select-none object-contain drop-shadow-sm",
        SIZE_CLASSES[size],
        className
      )}
    />
  );
}
