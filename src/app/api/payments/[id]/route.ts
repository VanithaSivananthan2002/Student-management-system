import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { PaymentModel } from "@/models/Payment";
import { getSessionUser, recordAuditLog } from "@/lib/auth";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    await connectDB();
    const body = await req.json();

    const payment = await PaymentModel.findById(id);
    if (!payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    const newAmount = Number(body.amount) || 0;
    if (newAmount <= 0) {
      return NextResponse.json(
        { error: "Payment amount must be greater than zero." },
        { status: 400 }
      );
    }

    const newMethod =
      body.paymentMethod === "Bank Transfer" ||
      body.paymentMethod === "Online Payment" ||
      body.paymentMethod === "Other"
        ? body.paymentMethod
        : "Cash";
    const auditNote = String(body.auditNote || "Updated payment record").trim();

    const auditEntry = {
      id: `aud-${Date.now()}`,
      editedAt: new Date().toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      editedBy: user.name,
      previousAmount: payment.amount,
      newAmount,
      previousMethod: payment.paymentMethod,
      newMethod,
      note: auditNote,
    };

    payment.amount = newAmount;
    if (body.paymentDate) payment.paymentDate = String(body.paymentDate);
    payment.paymentMethod = newMethod;
    if (body.description !== undefined) {
      payment.description = String(body.description).trim();
    }
    payment.auditHistory.unshift(auditEntry);

    await payment.save();

    await recordAuditLog({
      action: "EDIT_PAYMENT",
      targetType: "Payment",
      targetId: id,
      user,
      details: `Edited ${payment.receiptNumber}: Rs. ${auditEntry.previousAmount} -> Rs. ${newAmount} (${auditNote})`,
    });

    return NextResponse.json({
      payment: {
        id: String(payment._id),
        studentId: payment.studentId,
        amount: payment.amount,
        paymentDate: payment.paymentDate,
        paymentMethod: payment.paymentMethod,
        receiptNumber: payment.receiptNumber,
        description: payment.description,
        createdBy: payment.createdBy,
        auditHistory: payment.auditHistory,
        isDemo: !!payment.isDemo,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to edit payment" },
      { status: 500 }
    );
  }
}
