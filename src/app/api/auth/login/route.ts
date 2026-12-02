import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models/User";
import {
  AUTH_COOKIE_NAME,
  recordAuditLog,
  signSessionToken,
  validateRealEmailAddress,
} from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const limit = checkRateLimit(`login:${ip}`, 12, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many login attempts. Please wait ${limit.retryAfterSeconds}s and try again.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Please enter both your email address and password." },
        { status: 400 }
      );
    }

    const emailCheck = await validateRealEmailAddress(email);
    if (!emailCheck.valid) {
      return NextResponse.json(
        { error: emailCheck.reason || "Invalid email address." },
        { status: 400 }
      );
    }

    await connectDB();

    const userDoc = await UserModel.findOne({ email }).select("+passwordHash");
    if (!userDoc) {
      return NextResponse.json(
        {
          error:
            "No registered account found with this email, or the password is incorrect.",
        },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, userDoc.passwordHash);
    if (!valid) {
      return NextResponse.json(
        {
          error:
            "No registered account found with this email, or the password is incorrect.",
        },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: String(userDoc._id),
      name: userDoc.name,
      email: userDoc.email,
      role: userDoc.role,
      title: userDoc.title || "Institute Staff",
    };

    const token = await signSessionToken(sessionUser);

    await recordAuditLog({
      action: "LOGIN",
      targetType: "User",
      targetId: sessionUser.id,
      user: sessionUser,
      details: `Authenticated login from ${ip}`,
    });

    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return res;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process login.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
