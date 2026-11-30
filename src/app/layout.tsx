import type { Metadata } from "next";
import "./globals.css";
import { FaceTrackProvider } from "@/context/FaceTrackContext";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "FaceTrack – Smart Student Finder & Management System",
  description:
    "AI-based student identification, batch scheduling, attendance, and fee management platform for tuition institutes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <FaceTrackProvider>
          <AppShell>{children}</AppShell>
        </FaceTrackProvider>
      </body>
    </html>
  );
}
