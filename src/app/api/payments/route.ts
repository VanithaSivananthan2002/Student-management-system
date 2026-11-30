import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { PaymentModel } from "@/models/Payment";
import { StudentModel } from "@/models/Student";
import { getSessionUser, recordAuditLog } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const docs = await PaymentModel.find()
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();

    const payments = docs.map((p) => ({
      id: String(p._id),
      studentId: p.studentId,
      amount: p.amount,
      paymentDate: p.paymentDate,
      paymentMethod: p.paymentMethod,
      receiptNumber: p.receiptNumber,
      description: p.description,
      createdBy: p.createdBy,
      auditHistory: p.auditHistory ?? [],
      isDemo: !!p.isDemo,
    }));

    return NextResponse.json({ payments });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load payments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const body = await req.json();

    const studentId = String(body.studentId ?? "").trim();
    const amount = Number(body.amount) || 0;
    const paymentDate = String(
      body.paymentDate || new Date().toISOString().slice(0, 10)
    );
    const paymentMethod =
      body.paymentMethod === "Bank Transfer" ||
      body.paymentMethod === "Online Payment" ||
      body.paymentMethod === "Other"
        ? body.paymentMethod
        : "Cash";
    const description = String(
      body.description || "Tuition fee installment"
    ).trim();

    if (!studentId || amount <= 0) {
      return NextResponse.json(
        { error: "Valid student ID and positive amount are required." },
        { status: 400 }
      );
    }

    const stu = await StudentModel.findOne({ studentId }).lean();
    if (!stu) {
      return NextResponse.json(
        { error: `Student ${studentId} does not exist.` },
        { status: 404 }
      );
    }

    const year = new Date().getFullYear();
    const count = await PaymentModel.countDocuments();
    let receiptNumber = `RCP-${year}-${1001 + count}`;
    while (await PaymentModel.exists({ receiptNumber })) {
      receiptNumber = `RCP-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    const created = await PaymentModel.create({
      studentId,
      studentRef: stu._id,
      amount,
      paymentDate,
      paymentMethod,
      receiptNumber,
      description,
      createdBy: user.name,
      auditHistory: [],
      isDemo: false,
    });

    await recordAuditLog({
      action: "CREATE_PAYMENT",
      targetType: "Payment",
      targetId: String(created._id),
      user,
      details: `Recorded payment ${receiptNumber} (Rs. ${amount}) for ${studentId}`,
    });

    return NextResponse.json(
      {
        payment: {
          id: String(created._id),
          studentId: created.studentId,
          amount: created.amount,
          paymentDate: created.paymentDate,
          paymentMethod: created.paymentMethod,
          receiptNumber: created.receiptNumber,
          description: created.description,
          createdBy: created.createdBy,
          auditHistory: [],
          isDemo: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to record payment",
      },
      { status: 500 }
    );
  }
}
