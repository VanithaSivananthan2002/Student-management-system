import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models/User";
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

function getJwtSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "facetrack-fallback-dev-secret-change-in-production";
  return new TextEncoder().encode(secret);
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

export async function ensureDefaultUsersSeeded(): Promise<void> {
  await connectDB();
  const count = await UserModel.countDocuments();
  if (count > 0) return;

  const [adminHash, staffHash] = await Promise.all([
    bcrypt.hash("Admin@123", 10),
    bcrypt.hash("Staff@123", 10),
  ]);

  await UserModel.insertMany([
    {
      name: "Kasun Perera",
      email: "admin@facetrack.lk",
      passwordHash: adminHash,
      role: "Admin",
      title: "Senior Institute Administrator",
    },
    {
      name: "Nimali Jayawardena",
      email: "staff@facetrack.lk",
      passwordHash: staffHash,
      role: "Staff",
      title: "Front Desk Coordinator",
    },
  ]);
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
