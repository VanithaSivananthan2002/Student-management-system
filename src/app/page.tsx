"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  Lock,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { FaceTrackLogo } from "@/components/ui/FaceTrackLogo";
import { useFaceTrack } from "@/context/FaceTrackContext";

const FEATURES = [
  {
    icon: ScanFace,
    title: "Instant Facial Identification",
    description:
      "Identify students at the classroom door using any laptop webcam or mobile camera—no physical ID cards, QR codes, or barcodes needed.",
  },
  {
    icon: CreditCard,
    title: "Live LKR Fee & Balance Ledger",
    description:
      "Immediately view total course fees, installments paid, remaining balance in Sri Lankan Rupees (Rs.), and generate printable receipts.",
  },
  {
    icon: BookOpen,
    title: "Batch & Course Management",
    description:
      "Organize theory, revision, and practical batches with custom schedules, fee structures, and instant student roster assignments.",
  },
  {
    icon: ClipboardCheck,
    title: "Verified Class Attendance",
    description:
      "Confirm student attendance upon identification with built-in duplicate session protection and searchable identification logs.",
  },
  {
    icon: ShieldCheck,
    title: "NIC Masking & Biometric Privacy",
    description:
      "Protect sensitive student records with masked NIC numbers, role-based access control, consent tracking, and encrypted storage.",
  },
  {
    icon: Users,
    title: "Manual Fallback Lookup",
    description:
      "Support students who opt out of biometrics with fast manual search by name, Student ID, phone number, or NIC.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Enroll Student & Multi-Angle Face",
    description:
      "Register student details, assign their batch, record initial payment, and capture 3–4 facial angles with informed consent.",
  },
  {
    step: "02",
    title: "Scan Face When Entering Class",
    description:
      "Open the Identify Student camera on desktop or mobile to match the student against enrolled biometric profiles.",
  },
  {
    step: "03",
    title: "Verify Fees & Mark Attendance",
    description:
      "Instantly check batch enrollment and outstanding LKR fee balance, then confirm attendance with one click.",
  },
];

export default function HomePage() {
  const { currentUser } = useFaceTrack();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Sticky Public Navigation Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <FaceTrackLogo size="md" />
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                FaceTrack
              </span>
              <p className="text-[11px] font-medium text-slate-500 leading-none">
                Smart Student Finder
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a
              href="#features"
              className="hover:text-indigo-600 transition-colors"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hover:text-indigo-600 transition-colors"
            >
              How It Works
            </a>
            <a
              href="#security"
              className="hover:text-indigo-600 transition-colors"
            >
              Security &amp; Privacy
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {currentUser ? (
              <>
                <Link
                  href="/identify"
                  className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Camera className="h-4 w-4 text-indigo-600" />
                  Face Scanner
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/25 hover:bg-indigo-700 transition-colors"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/60 via-white to-white pt-12 pb-20 lg:pt-20 lg:pb-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Powered Student Identification &amp; Tuition Management
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:leading-[1.12]">
                Identify Students Instantly.{" "}
                <span className="bg-gradient-to-r from-indigo-600 to-blue-600 bg-clip-text text-transparent">
                  Manage Classes Effortlessly.
                </span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
                Built for teachers, lecturers, and tuition institute
                administrators. Capture a student&apos;s face on arrival to
                instantly retrieve their name, batch, course, and real-time LKR
                payment status—without relying on ID cards.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                {currentUser ? (
                  <>
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-all"
                    >
                      Open Executive Dashboard
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/identify"
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-all"
                    >
                      <ScanFace className="h-4 w-4 text-indigo-600" />
                      Launch Camera Scanner
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/register"
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-all"
                    >
                      Create Institute Account
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-all"
                    >
                      Staff &amp; Admin Sign In
                    </Link>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  No ID or QR Cards Required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Desktop &amp; Mobile Camera Ready
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  LKR Fee &amp; Receipt System
                </span>
              </div>
            </div>

            {/* Right Visual Showcase Container */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto max-w-lg lg:max-w-none">
                <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-3 shadow-2xl shadow-indigo-950/10">
                  <div className="relative aspect-[16/11] w-full overflow-hidden rounded-2xl bg-slate-900">
                    <img
                      src="/images/auth-classroom.jpg"
                      alt="FaceTrack Smart Classroom Showcase"
                      className="h-full w-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/25" />

                    {/* Live Identification Overlay Card */}
                    <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/20 bg-white/95 p-4 shadow-xl backdrop-blur-md">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <FaceTrackLogo size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-bold text-slate-900">
                                Student Profile Matched
                              </p>
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                96.8% Match
                              </span>
                            </div>
                            <p className="truncate text-xs text-slate-500">
                              2026 A/L Physics – Batch A · Fee Status: Settled
                            </p>
                          </div>
                        </div>
                        <span className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features Section */}
      <section id="features" className="border-t border-slate-100 bg-slate-50/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Complete Institute Platform
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Everything Needed to Run Modern Tuition Classes
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600">
              From facial recognition check-ins to audited payment ledgers and
              batch scheduling.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-20 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              3-Step Classroom Workflow
            </span>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Fast, Reliable &amp; Teacher-Friendly
            </h2>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-3">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl border border-slate-200/80 bg-slate-50/60 p-7"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 font-mono text-sm font-bold text-white shadow-sm">
                  {item.step}
                </span>
                <h3 className="mt-5 text-lg font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security & Privacy Assurance Section */}
      <section id="security" className="border-t border-slate-100 bg-slate-950 py-20 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-300 ring-1 ring-inset ring-indigo-400/30">
                <Lock className="h-3.5 w-3.5" />
                Privacy-First Educational Architecture
              </div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Built with Biometric Consent &amp; Data Protection
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-slate-300 max-w-2xl">
                Student NIC numbers are masked by default, facial embeddings are
                never exposed in public API responses, every sensitive action is
                recorded in an audit trail, and students can opt for manual
                lookup or revoke biometric consent at any time.
              </p>
            </div>
            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:justify-end gap-3">
              <Link
                href={currentUser ? "/dashboard" : "/register"}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg hover:bg-indigo-500 transition-colors"
              >
                {currentUser ? "Go to Dashboard" : "Get Started Now"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!currentUser && (
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <FaceTrackLogo size="sm" />
            <div>
              <span className="text-sm font-bold text-slate-900">
                FaceTrack – Smart Student Finder
              </span>
              <p className="text-xs text-slate-500">
                AI-Based Student Identification &amp; Management System
              </p>
            </div>
          </div>
          <div className="flex items-center gap-6 text-xs font-semibold text-slate-600">
            <Link href="/login" className="hover:text-indigo-600">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-indigo-600">
              Register
            </Link>
            <Link href="/dashboard" className="hover:text-indigo-600">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
