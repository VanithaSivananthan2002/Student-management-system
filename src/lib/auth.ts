import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import dns from "dns/promises";
import { connectDB } from "@/lib/mongodb";
import { AuditLogModel } from "@/models/AuditLog";
import { UserRole } from "@/types";

export const AUTH_COOKIE_NAME = "facetrack_session";

export interface AuthSessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
}

const BLOCKED_FAKE_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "fake.com",
  "invalid.com",
  "localhost",
  "mailinator.com",
  "tempmail.com",
  "10minutemail.com",
  "guerrillamail.com",
  "yopmail.com",
  "trashmail.com",
]);

function getJwtSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "facetrack-fallback-dev-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export async function validateRealEmailAddress(
  rawEmail: string
): Promise<{ valid: boolean; reason?: string }> {
  const email = rawEmail.trim().toLowerCase();
  const emailRegex = /^[a-z0-9._%+-]+@([a-z0-9-]+\.)+[a-z]{2,}$/i;

  if (!emailRegex.test(email)) {
    return {
      valid: false,
      reason: "Please enter a valid email address (e.g. name@gmail.com).",
    };
  }

  const domain = email.split("@")[1] ?? "";
  if (BLOCKED_FAKE_DOMAINS.has(domain)) {
    return {
      valid: false,
      reason:
        "Please use a real personal or institutional email address (placeholder/disposable domains are not allowed).",
    };
  }

  // Verify the email domain actually exists and can receive mail (MX or A record)
  try {
    const mxRecords = await dns.resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) {
      return {
        valid: false,
        reason: `Email domain "${domain}" cannot receive mail. Please use a real email address.`,
      };
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOTFOUND" || code === "ENODATA") {
      return {
        valid: false,
        reason: `Email domain "${domain}" does not exist. Please enter a real email address.`,
      };
    }
    // If local DNS resolver is offline/unreachable, fall back to strict format + blocked-list check
  }

  return { valid: true };
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  reason?: string;
} {
  if (password.length < 8) {
    return {
      valid: false,
      reason: "Password must be at least 8 characters long.",
    };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      reason: "Password must contain both letters and numbers.",
    };
  }
  return { valid: true };
}

export async function signSessionToken(user: AuthSessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<AuthSessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    if (!payload.sub || !payload.email || !payload.role) return null;
    return {
      id: String(payload.sub),
      name: String(payload.name ?? "Staff"),
      email: String(payload.email),
      role: payload.role === "Admin" ? "Admin" : "Staff",
      title: String(payload.title ?? "Institute Staff"),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<AuthSessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function recordAuditLog(params: {
  action: string;
  targetType: string;
  targetId?: string;
  user: AuthSessionUser;
  details: string;
}): Promise<void> {
  try {
    await connectDB();
    await AuditLogModel.create({
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? "",
      performedBy: params.user.name,
      role: params.user.role,
      details: params.details,
    });
  } catch {
    // Non-blocking audit logging
  }
}
