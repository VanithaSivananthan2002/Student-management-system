import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models/User";
import {
  recordAuditLog,
  validatePasswordStrength,
  validateRealEmailAddress,
} from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const limit = checkRateLimit(`register:${ip}`, 8, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many registration attempts. Please wait ${limit.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(body.password ?? "");
    const role = body.role === "Admin" ? "Admin" : "Staff";
    const title = String(
      body.title ||
        (role === "Admin"
          ? "Institute Administrator"
          : "Teacher / Staff Coordinator")
    ).trim();

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name (at least 2 characters)." },
        { status: 400 }
      );
    }

    const emailCheck = await validateRealEmailAddress(email);
    if (!emailCheck.valid) {
      return NextResponse.json(
        { error: emailCheck.reason || "Please enter a valid real email." },
        { status: 400 }
      );
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      return NextResponse.json(
        { error: pwCheck.reason || "Password is too weak." },
        { status: 400 }
      );
    }

    await connectDB();

    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return NextResponse.json(
        {
          error:
            "An account with this email address already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const created = await UserModel.create({
      name,
      email,
      passwordHash,
      role,
      title,
    });

    const newUser = {
      id: String(created._id),
      name: created.name,
      email: created.email,
      role: created.role,
      title: created.title,
    };

    await recordAuditLog({
      action: "REGISTER_USER",
      targetType: "User",
      targetId: newUser.id,
      user: newUser,
      details: `Registered new ${newUser.role} account (${newUser.email})`,
    });

    return NextResponse.json(
      {
        ok: true,
        user: newUser,
        message: "Account created successfully. You can now sign in.",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to register account.",
      },
      { status: 500 }
    );
  }
}
