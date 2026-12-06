import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { StudentModel } from "@/models/Student";
import { PaymentModel } from "@/models/Payment";
import { BatchModel } from "@/models/Batch";
import { getSessionUser, recordAuditLog } from "@/lib/auth";
import { calculatePaymentSummary, validateSriLankanNIC } from "@/lib/utils";
import { formatAiConnectionError, getAiServiceConfig } from "@/lib/ai-service";

const AVATAR_GRADIENTS = [
  "from-indigo-600 to-blue-500",
  "from-blue-600 to-cyan-500",
  "from-violet-600 to-indigo-500",
  "from-emerald-600 to-teal-500",
  "from-sky-600 to-blue-600",
  "from-rose-500 to-pink-600",
];

async function generateNextStudentId(): Promise<string> {
  const year = new Date().getFullYear();
  const latest = await StudentModel.findOne({
    studentId: { $regex: `^FT-${year}-` },
  })
    .sort({ studentId: -1 })
    .lean();

  if (!latest) {
    return `FT-${year}-001`;
  }
  const parts = latest.studentId.split("-");
  const num = parseInt(parts[2] ?? "0", 10) || 0;
  return `FT-${year}-${String(num + 1).padStart(3, "0")}`;
}

async function generateNextReceiptNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await PaymentModel.countDocuments();
  let candidate = `RCP-${year}-${1001 + count}`;
  while (await PaymentModel.exists({ receiptNumber: candidate })) {
    candidate = `RCP-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return candidate;
}

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();

    // Never select faceEmbedding in normal responses
    const [studentDocs, batchDocs, paymentDocs] = await Promise.all([
      StudentModel.find().sort({ createdAt: -1 }).lean(),
      BatchModel.find().lean(),
      PaymentModel.find().lean(),
    ]);

    const batchMap = new Map(
      batchDocs.map((b) => [String(b._id), b.batchName])
    );

    const students = studentDocs.map((s) => {
      const stuPayments = paymentDocs
        .filter((p) => p.studentId === s.studentId)
        .map((p) => ({
          id: String(p._id),
          studentId: p.studentId,
          amount: p.amount,
          paymentDate: p.paymentDate,
          paymentMethod: p.paymentMethod,
          receiptNumber: p.receiptNumber,
          description: p.description,
          createdBy: p.createdBy,
          auditHistory: p.auditHistory ?? [],
        }));

      const summary = calculatePaymentSummary(s.totalCourseFee, stuPayments);

      return {
        id: String(s._id),
        studentId: s.studentId,
        fullName: s.fullName,
        nic: s.nic,
        phone: s.phone,
        address: s.address,
        course: s.course,
        batchId: String(s.batchId),
        batchName: batchMap.get(String(s.batchId)) ?? "Unassigned Batch",
        registrationDate: s.registrationDate,
        totalCourseFee: s.totalCourseFee,
        studentStatus: s.studentStatus,
        faceRegistered: s.faceRegistered,
        faceConsent: s.faceConsent,
        faceSamplesCount: s.faceSamplesCount,
        facePreviewUrl: s.facePreviewUrl,
        avatarColor: s.avatarColor,
        totalPaid: summary.totalPaid,
        remainingBalance: summary.remainingBalance,
        paymentStatus: summary.paymentStatus,
        isDemo: !!s.isDemo,
        createdAt: s.createdAt?.toISOString?.() ?? new Date().toISOString(),
        updatedAt: s.updatedAt?.toISOString?.() ?? new Date().toISOString(),
      };
    });

    return NextResponse.json({ students });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch students" },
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

    const fullName = String(body.fullName ?? "").trim();
    const nic = String(body.nic ?? "")
      .trim()
      .toUpperCase();
    const phone = String(body.phone ?? "").trim();
    const address = String(body.address ?? "").trim();
    const batchId = String(body.batchId ?? "").trim();
    const course = String(body.course ?? "").trim();
    const registrationDate = String(
      body.registrationDate || new Date().toISOString().slice(0, 10)
    );
    const totalCourseFee = Math.max(0, Number(body.totalCourseFee) || 0);
    const initialPayment = Math.max(0, Number(body.initialPayment) || 0);
    const initialPaymentMethod =
      body.initialPaymentMethod === "Bank Transfer" ||
      body.initialPaymentMethod === "Online Payment" ||
      body.initialPaymentMethod === "Other"
        ? body.initialPaymentMethod
        : "Cash";

    if (!fullName || !nic || !phone || !batchId || !course) {
      return NextResponse.json(
        { error: "Full name, NIC, phone, batch, and course are required." },
        { status: 400 }
      );
    }

    if (!validateSriLankanNIC(nic)) {
      return NextResponse.json(
        {
          error:
            "Invalid Sri Lankan NIC format. Use 12 digits (e.g. 200714502891) or 9 digits + V/X.",
        },
        { status: 400 }
      );
    }

    const existingNic = await StudentModel.findOne({ nic }).lean();
    if (existingNic) {
      return NextResponse.json(
        {
          error: `Duplicate NIC detected: ${nic} is already registered under ${existingNic.fullName} (${existingNic.studentId}).`,
        },
        { status: 409 }
      );
    }

    const batchExists = await BatchModel.findById(batchId).lean();
    if (!batchExists) {
      return NextResponse.json(
        { error: "Selected batch does not exist." },
        { status: 400 }
      );
    }

    const faceConsent = Boolean(body.faceConsent);
    const faceImages: string[] = Array.isArray(body.faceImages)
      ? body.faceImages.filter((x: unknown) => typeof x === "string" && x.length > 0)
      : [];

    let extractedCentroid: number[] = [];
    let extractedPoseEmbeddings: number[][] = [];
    let extractedModelId = "";
    let validFaceSamplesCount = 0;

    // Atomically extract & verify 512-D ArcFace embeddings BEFORE creating the student record
    if (faceConsent && faceImages.length > 0) {
      const cfg = getAiServiceConfig();
      if (cfg.misconfiguredInProd || !cfg.baseUrl) {
        return NextResponse.json(
          {
            error: `${formatAiConnectionError(null, cfg)} (Or uncheck Biometric Consent for manual-only registration.)`,
          },
          { status: 503 }
        );
      }

      let aiRes: Response;
      try {
        aiRes = await fetch(`${cfg.baseUrl}/extract-embedding`, {
          method: "POST",
          headers: cfg.headers,
          body: JSON.stringify({ images: faceImages }),
          cache: "no-store",
          signal: AbortSignal.timeout(25000),
        });
      } catch (err) {
        return NextResponse.json(
          {
            error: `${formatAiConnectionError(err, cfg)} (Or uncheck Biometric Consent for manual-only registration.)`,
          },
          { status: 503 }
        );
      }

      const aiJson = await aiRes.json();
      if (!aiRes.ok || aiJson.status === "no_face" || !Array.isArray(aiJson.embedding) || aiJson.embedding.length === 0) {
        return NextResponse.json(
          {
            error:
              aiJson.message ||
              aiJson.detail ||
              "Could not detect a clear single face in the captured samples. Please recapture in good lighting.",
          },
          { status: 400 }
        );
      }

      extractedCentroid = aiJson.embedding;
      extractedPoseEmbeddings = Array.isArray(aiJson.embeddings)
        ? aiJson.embeddings
        : [aiJson.embedding];
      extractedModelId = String(aiJson.embeddingModel || "arcface-w600k-mbf-512");
      validFaceSamplesCount = Number(aiJson.validSamples) || extractedPoseEmbeddings.length;
    }

    const studentId = await generateNextStudentId();
    const count = await StudentModel.countDocuments();
    const isBiometricEnrolled = faceConsent && extractedCentroid.length > 0;

    // Store only one single compact preview thumbnail (never duplicate raw image arrays)
    const previewThumbnail =
      isBiometricEnrolled && typeof body.facePreviewUrl === "string"
        ? body.facePreviewUrl
        : isBiometricEnrolled && faceImages[0]
        ? faceImages[0]
        : undefined;

    const createdStudent = await StudentModel.create({
      studentId,
      fullName,
      nic,
      phone,
      address,
      course,
      batchId,
      registrationDate,
      totalCourseFee,
      studentStatus: body.studentStatus === "Inactive" ? "Inactive" : "Active",
      faceConsent: isBiometricEnrolled,
      faceRegistered: isBiometricEnrolled,
      faceEmbedding: extractedCentroid,
      faceEmbeddings: extractedPoseEmbeddings,
      embeddingModel: extractedModelId,
      faceEnrolledAt: isBiometricEnrolled ? new Date() : undefined,
      faceSamplesCount: validFaceSamplesCount,
      facePreviewUrl: previewThumbnail,
      avatarColor: AVATAR_GRADIENTS[count % AVATAR_GRADIENTS.length],
      isDemo: false,
    });

    let createdPayment = null;
    if (initialPayment > 0) {
      const receiptNumber = await generateNextReceiptNumber();
      const payDoc = await PaymentModel.create({
        studentId,
        studentRef: createdStudent._id,
        amount: initialPayment,
        paymentDate: registrationDate,
        paymentMethod: initialPaymentMethod,
        receiptNumber,
        description: "Initial registration payment",
        createdBy: user.name,
        auditHistory: [],
        isDemo: false,
      });

      createdPayment = {
        id: String(payDoc._id),
        studentId: payDoc.studentId,
        amount: payDoc.amount,
        paymentDate: payDoc.paymentDate,
        paymentMethod: payDoc.paymentMethod,
        receiptNumber: payDoc.receiptNumber,
        description: payDoc.description,
        createdBy: payDoc.createdBy,
        auditHistory: [],
        isDemo: false,
      };
    }

    await recordAuditLog({
      action: "REGISTER_STUDENT",
      targetType: "Student",
      targetId: String(createdStudent._id),
      user,
      details: `Registered student ${fullName} (${studentId})`,
    });

    return NextResponse.json(
      {
        student: {
          id: String(createdStudent._id),
          studentId: createdStudent.studentId,
          fullName: createdStudent.fullName,
          nic: createdStudent.nic,
          phone: createdStudent.phone,
          address: createdStudent.address,
          course: createdStudent.course,
          batchId: String(createdStudent.batchId),
          registrationDate: createdStudent.registrationDate,
          totalCourseFee: createdStudent.totalCourseFee,
          studentStatus: createdStudent.studentStatus,
          faceRegistered: createdStudent.faceRegistered,
          faceConsent: createdStudent.faceConsent,
          faceSamplesCount: createdStudent.faceSamplesCount,
          facePreviewUrl: createdStudent.facePreviewUrl,
          avatarColor: createdStudent.avatarColor,
          isDemo: false,
          createdAt: createdStudent.createdAt.toISOString(),
          updatedAt: createdStudent.updatedAt.toISOString(),
        },
        initialPaymentRecord: createdPayment,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to register student",
      },
      { status: 500 }
    );
  }
}
