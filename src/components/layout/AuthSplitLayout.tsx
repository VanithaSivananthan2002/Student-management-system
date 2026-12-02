"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { FaceTrackLogo } from "@/components/ui/FaceTrackLogo";
import { cn } from "@/lib/utils";

interface AuthSplitLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}

export function AuthSplitLayout({
  title,
  subtitle,
  children,
  footer,
}: AuthSplitLayoutProps) {
  const pathname = usePathname();
  const isLogin = pathname === "/login";

  return (
    <div className="relative min-h-screen bg-slate-50 lg:grid lg:grid-cols-12 overflow-hidden">
      {/* Ambient Decorative Background Glows on Form Side */}
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-indigo-200/45 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 bottom-0 h-80 w-80 rounded-full bg-blue-200/35 blur-3xl" />

      {/* Left Framed Visual Showcase (Desktop) */}
      <div className="hidden lg:col-span-7 lg:flex lg:p-4 xl:p-5">
        <div className="relative flex w-full flex-col justify-between overflow-hidden rounded-[28px] bg-slate-950 shadow-2xl ring-1 ring-slate-900/10">
          {/* Uploaded Classroom Photo */}
          <img
            src="/images/auth-classroom.jpg"
            alt="Modern classroom with teacher and engaged students"
            className="absolute inset-0 h-full w-full object-cover object-center scale-[1.01] transition-transform duration-700"
          />

          {/* Layered Cinematic Gradient Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/30 to-slate-950/55" />
          <div className="absolute inset-0 bg-gradient-to-r from-indigo-950/35 via-transparent to-transparent" />

          {/* Top Bar inside Showcase */}
          <div className="relative z-10 flex items-center justify-between p-7 xl:p-9">
            <Link
              href="/"
              className="group inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-slate-950/50 px-4 py-2.5 text-white backdrop-blur-md shadow-lg transition-all hover:border-white/35 hover:bg-slate-950/70"
            >
              <FaceTrackLogo size="sm" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tracking-tight">
                    FaceTrack
                  </span>
                  <span className="rounded-full bg-indigo-500/30 px-2 py-0.5 text-[10px] font-semibold text-indigo-200 ring-1 ring-inset ring-indigo-400/30">
                    AI Edu
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Smart Student Finder
                </p>
              </div>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition-all hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
          </div>

          {/* Bottom Showcase Content + Live Feature Pills */}
          <div className="relative z-10 space-y-5 p-7 xl:p-9">
            {/* Floating Live Capability Badge */}
            <div className="inline-flex items-center gap-2.5 rounded-2xl border border-emerald-400/30 bg-slate-950/65 px-4 py-2 text-xs font-medium text-emerald-200 backdrop-blur-md shadow-lg">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              Cardless Facial Check-In · Live LKR Fee Ledger · Batch Analytics
            </div>

            {/* Main Glassmorphic Editorial Card */}
            <div className="rounded-3xl border border-white/15 bg-slate-950/60 p-7 text-white backdrop-blur-xl shadow-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                Next-Generation Tuition Management
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight xl:text-3xl leading-snug">
                Learn Today, Lead Tomorrow — With Effortless Classroom Clarity.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Recognize every student on arrival, verify course fee balances
                in Sri Lankan Rupees, and confirm batch attendance in one
                seamless workflow.
              </p>

              {/* 3 Highlight Stat Pills */}
              <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/15 pt-5">
                <div className="rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-inset ring-white/10">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Zap className="h-3.5 w-3.5 text-amber-400" />
                    Instant ID
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    Zero QR or ID cards
                  </p>
                </div>
                <div className="rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-inset ring-white/10">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    Real Email
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    MX domain verified
                  </p>
                </div>
                <div className="rounded-2xl bg-white/5 px-3.5 py-2.5 ring-1 ring-inset ring-white/10">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" />
                    NIC Masked
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    Role-based privacy
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Form Column */}
      <div className="relative z-10 flex min-h-screen flex-col justify-center px-4 py-8 sm:px-8 lg:col-span-5 lg:px-8 xl:px-12">
        <div className="mx-auto w-full max-w-[440px] space-y-5">
          {/* Mobile Top Header & Hero Classroom Banner */}
          <div className="space-y-3 lg:hidden">
            <div className="flex items-center justify-between">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <FaceTrackLogo size="sm" />
                <span className="text-base font-bold text-slate-900">
                  FaceTrack
                </span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
            </div>

            <div className="relative h-40 w-full overflow-hidden rounded-2xl shadow-md ring-1 ring-slate-900/10">
              <img
                src="/images/auth-classroom.jpg"
                alt="Modern classroom"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 text-white">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Smart Student Finder
                </p>
                <p className="text-sm font-bold leading-snug">
                  AI Classroom Check-In &amp; Fee Management
                </p>
              </div>
            </div>
          </div>

          {/* Elevated Auth Card */}
          <div className="rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-xl shadow-slate-900/[0.06] backdrop-blur-sm sm:p-8">
            {/* Segmented Mode Switcher (Sign In vs Create Account) */}
            <div className="grid grid-cols-2 rounded-2xl bg-slate-100/90 p-1 text-xs font-semibold">
              <Link
                href="/login"
                className={cn(
                  "flex items-center justify-center rounded-xl py-2.5 transition-all",
                  isLogin
                    ? "bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/70"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className={cn(
                  "flex items-center justify-center rounded-xl py-2.5 transition-all",
                  !isLogin
                    ? "bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200/70"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                Create Account
              </Link>
            </div>

            {/* Logo + Heading */}
            <div className="mt-6 flex items-center gap-3.5">
              <div className="rounded-2xl bg-indigo-50/80 p-1.5 ring-1 ring-indigo-100">
                <FaceTrackLogo size="md" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  {title}
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
                  {subtitle}
                </p>
              </div>
            </div>

            {/* Form Body */}
            <div className="mt-6">{children}</div>

            {/* Card Footer */}
            <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs sm:text-sm text-slate-600">
              {footer}
            </div>
          </div>

          {/* Security Trust Badge */}
          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-slate-400">
            <Lock className="h-3 w-3 text-slate-400" />
            Secured with bcrypt hashing, HTTP-only JWT &amp; MongoDB Atlas TLS
          </p>
        </div>
      </div>
    </div>
  );
}
