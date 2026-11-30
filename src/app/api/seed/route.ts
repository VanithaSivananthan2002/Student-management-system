import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, recordAuditLog } from "@/lib/auth";
import { clearDemoDataset, seedDemoDataset } from "@/lib/seed";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "Admin") {
      return NextResponse.json(
        { error: "Only Admin users can seed or clear demo records." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action === "clear" ? "clear" : "seed";

    if (action === "clear") {
      await clearDemoDataset();
      await recordAuditLog({
        action: "CLEAR_DEMO_DATA",
        targetType: "System",
        user,
        details: "Cleared demo records while keeping real student records",
      });
      return NextResponse.json({
        ok: true,
        message: "Demo records cleared. Real student records were preserved.",
      });
    }

    const summary = await seedDemoDataset();
    await recordAuditLog({
      action: "SEED_DEMO_DATA",
      targetType: "System",
      user,
      details: `Seeded ${summary.studentsInserted} demo students and ${summary.batchesInserted} demo batches`,
    });

    return NextResponse.json({
      ok: true,
      message: "Demo records loaded into MongoDB (tagged with isDemo: true).",
      summary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Seed operation failed" },
      { status: 500 }
    );
  }
}
