"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  Database,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import { useFaceTrack } from "@/context/FaceTrackContext";
import { FaceTrackLogo } from "@/components/ui/FaceTrackLogo";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  {
    label: "Identify Student",
    href: "/identify",
    icon: ScanFace,
    badge: "AI Camera",
  },
  { label: "Student Management", href: "/students", icon: Users },
  { label: "Register Student", href: "/students/register", icon: UserPlus },
  { label: "Batch Management", href: "/batches", icon: BookOpen },
  { label: "Payment Management", href: "/payments", icon: CreditCard },
  { label: "Attendance & Logs", href: "/attendance", icon: ClipboardCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [seedBusy, setSeedBusy] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const {
    currentUser,
    isLoading,
    dbError,
    students,
    logout,
    seedDemoData,
    clearDemoData,
  } = useFaceTrack();

  // Render public Home (/), Login (/login), and Register (/register) without dashboard sidebar
  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/register"
  ) {
    return <>{children}</>;
  }

  const realCount = students.filter((s) => !s.isDemo).length;
  const demoCount = students.filter((s) => s.isDemo).length;

  const isRouteActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    if (href === "/students") {
      return (
        pathname === "/students" ||
        (pathname.startsWith("/students/") && pathname !== "/students/register")
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSeedAction = async (action: "seed" | "clear") => {
    setSeedBusy(true);
    setSeedMessage(null);
    const res =
      action === "seed" ? await seedDemoData() : await clearDemoData();
    setSeedBusy(false);
    setSeedMessage(res.ok ? res.message ?? "Done!" : res.error ?? "Error");
    setTimeout(() => setSeedMessage(null), 3500);
  };

  const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header with Cropped FaceTrack Icon */}
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-3"
        >
          <FaceTrackLogo size="md" />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-slate-900">
                FaceTrack
              </span>
              <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                Live DB
              </span>
            </div>
            <p className="text-xs text-slate-500">Smart Student Finder</p>
          </div>
        </Link>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Core Modules
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/25"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    "h-4 w-4 transition-colors",
                    active
                      ? "text-white"
                      : "text-slate-400 group-hover:text-indigo-600"
                  )}
                />
                {item.label}
              </span>
              {item.badge && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-indigo-50 text-indigo-700"
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}

        <div className="pt-3 mt-3 border-t border-slate-100">
          <Link
            href="/"
            onClick={onNavigate}
            className="group flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100/80 hover:text-slate-900 transition-colors"
          >
            <Home className="h-4 w-4 text-slate-400 group-hover:text-indigo-600" />
            Public Home Page
          </Link>
        </div>
      </nav>

      {/* MongoDB Atlas Status & Demo Separation Controls */}
      <div className="border-t border-slate-100 p-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Database className="h-3.5 w-3.5 text-emerald-600" />
              MongoDB Atlas
            </span>
            <span
              className="h-2 w-2 rounded-full bg-emerald-500"
              title="Connected to facetrack database"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span>
              Real Students: <strong>{realCount}</strong>
            </span>
            <span>
              Demo Records: <strong>{demoCount}</strong>
            </span>
          </div>

          {seedMessage && (
            <p className="rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-800">
              {seedMessage}
            </p>
          )}

          {currentUser?.role === "Admin" && (
            <div className="flex gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={seedBusy}
                onClick={() => handleSeedAction("seed")}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                title="Load sample demo records (tagged isDemo: true)"
              >
                <Sparkles className="h-3 w-3 text-indigo-600" />
                Seed Demo
              </button>
              {demoCount > 0 && (
                <button
                  type="button"
                  disabled={seedBusy}
                  onClick={() => handleSeedAction("clear")}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  title="Remove only demo records while keeping real students"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear Demo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50/80">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200/80 no-print">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 flex w-72 flex-col bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="lg:pl-64 flex min-h-screen flex-col">
        {/* Top Sticky Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                MongoDB Atlas Connected
              </span>
              <span className="hidden md:inline text-slate-400">·</span>
              <span className="hidden md:inline text-slate-500">
                Currency: Sri Lankan Rupee (LKR / Rs.)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/identify"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 transition-colors"
            >
              <ScanFace className="h-4 w-4" />
              <span>Identify Student</span>
            </Link>

            {currentUser && (
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-xs font-bold text-indigo-700">
                  {getInitials(currentUser.name)}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-semibold text-slate-800">
                    {currentUser.name}
                  </p>
                  <p className="flex items-center gap-1 text-[10px] text-slate-500">
                    <ShieldCheck className="h-3 w-3 text-indigo-600" />
                    {currentUser.role}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {dbError && (
            <div className="mb-5 flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>Database Error: {dbError}</span>
            </div>
          )}
          {isLoading ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
              <span className="text-xs font-medium">
                Loading live data from MongoDB Atlas...
              </span>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
