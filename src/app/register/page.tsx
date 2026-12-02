"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { AuthSplitLayout } from "@/components/layout/AuthSplitLayout";
import { UserRole } from "@/types";
import { cn } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("Admin");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasMinLength = password.length >= 8;
  const hasLettersAndNumbers =
    /[A-Za-z]/.test(password) && /[0-9]/.test(password);
  const hasUpperOrSymbol =
    /[A-Z]/.test(password) || /[^A-Za-z0-9]/.test(password);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  const strengthScore = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (hasMinLength) score += 1;
    if (hasLettersAndNumbers) score += 1;
    if (hasUpperOrSymbol) score += 1;
    if (password.length >= 12) score += 1;
    return Math.max(1, score);
  }, [password, hasMinLength, hasLettersAndNumbers, hasUpperOrSymbol]);

  const strengthMeta = [
    { label: "", color: "bg-slate-200" },
    { label: "Weak", color: "bg-rose-500" },
    { label: "Fair", color: "bg-amber-500" },
    { label: "Good", color: "bg-blue-500" },
    { label: "Strong", color: "bg-emerald-500" },
  ][strengthScore];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match. Please confirm your password.");
      return;
    }

    if (!hasMinLength || !hasLettersAndNumbers) {
      setError(
        "Password must be at least 8 characters and include both letters and numbers."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
          password,
        }),
      });
      const data = await res.json();
      setSubmitting(false);

      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }

      router.push(
        `/login?registered=1&email=${encodeURIComponent(
          email.trim().toLowerCase()
        )}`
      );
    } catch (err) {
      setSubmitting(false);
      setError(
        err instanceof Error ? err.message : "Network error during registration."
      );
    }
  };

  return (
    <AuthSplitLayout
      title="Create Account"
      subtitle="Set up your institute profile with a verified email."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-indigo-600 hover:text-indigo-700 underline-offset-4 hover:underline"
          >
            Sign in instead
          </Link>
        </>
      }
    >
      {error && (
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs font-medium text-rose-800 shadow-sm">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Interactive Role Selection Cards */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Select Account Role
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setRole("Admin")}
              className={cn(
                "relative flex flex-col items-start rounded-2xl border p-3 text-left transition-all",
                role === "Admin"
                  ? "border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/15"
                  : "border-slate-200 bg-slate-50/40 hover:border-slate-300 hover:bg-white"
              )}
            >
              <div className="flex w-full items-center justify-between">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-xl",
                    role === "Admin"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-200/70 text-slate-600"
                  )}
                >
                  <ShieldCheck className="h-4 w-4" />
                </div>
                {role === "Admin" && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs font-bold text-slate-900">
                Administrator
              </p>
              <p className="text-[11px] text-slate-500">
                Full institute control
              </p>
            </button>

            <button
              type="button"
              onClick={() => setRole("Staff")}
              className={cn(
                "relative flex flex-col items-start rounded-2xl border p-3 text-left transition-all",
                role === "Staff"
                  ? "border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/15"
                  : "border-slate-200 bg-slate-50/40 hover:border-slate-300 hover:bg-white"
              )}
            >
              <div className="flex w-full items-center justify-between">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-xl",
                    role === "Staff"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-200/70 text-slate-600"
                  )}
                >
                  <GraduationCap className="h-4 w-4" />
                </div>
                {role === "Staff" && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs font-bold text-slate-900">
                Teacher / Staff
              </p>
              <p className="text-[11px] text-slate-500">
                Check-in &amp; payments
              </p>
            </button>
          </div>
        </div>

        {/* Full Name */}
        <div className="group">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Full Name
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
            <input
              type="text"
              name="name"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kasun Perera"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>
        </div>

        {/* Real Email */}
        <div className="group">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Real Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="yourname@gmail.com"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>
        </div>

        {/* Password + Strength Meter */}
        <div className="group">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Password
            </label>
            {password.length > 0 && (
              <span className="text-[11px] font-semibold text-slate-600">
                Strength: {strengthMeta.label}
              </span>
            )}
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
            <input
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 8 chars with letters & numbers"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              aria-label="Toggle password visibility"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* 4-Segment Strength Bar */}
          {password.length > 0 && (
            <div className="mt-2 space-y-1.5">
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((bar) => (
                  <div
                    key={bar}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300",
                      strengthScore >= bar ? strengthMeta.color : "bg-slate-200"
                    )}
                  />
                ))}
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span
                  className={cn(
                    "inline-flex items-center gap-1",
                    hasMinLength
                      ? "text-emerald-600 font-medium"
                      : "text-slate-400"
                  )}
                >
                  <Check className="h-3 w-3" /> 8+ chars
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1",
                    hasLettersAndNumbers
                      ? "text-emerald-600 font-medium"
                      : "text-slate-400"
                  )}
                >
                  <Check className="h-3 w-3" /> Letters &amp; numbers
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Confirm Password */}
        <div className="group">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Confirm Password
            </label>
            {passwordsMatch && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                <Check className="h-3 w-3" /> Matched
              </span>
            )}
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
            <input
              type={showPassword ? "text" : "password"}
              name="confirmPassword"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>
        </div>

        {/* Primary Gradient Submit Button */}
        <button
          type="submit"
          disabled={submitting}
          className="group mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all hover:from-indigo-700 hover:to-blue-700 hover:shadow-indigo-600/35 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating Your Account...
            </>
          ) : (
            <>
              <span>Create FaceTrack Account</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>
    </AuthSplitLayout>
  );
}
