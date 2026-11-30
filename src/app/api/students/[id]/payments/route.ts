import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { StudentModel } from "@/models/Student";
import { PaymentModel } from "@/models/Payment";
import { getSessionUser } from "@/lib/auth";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    await connectDB();

    const student =
      (await StudentModel.findOne({ studentId: id }).lean()) ||
      (await StudentModel.findById(id).catch(() => null));

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    const docs = await PaymentModel.find({ studentId: student.studentId })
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
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load student payments",
      },
      { status: 500 }
    );
  }
}
