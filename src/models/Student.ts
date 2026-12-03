import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IStudent extends Document {
  studentId: string;
  fullName: string;
  nic: string;
  phone: string;
  address: string;
  course: string;
  batchId: Types.ObjectId;
  registrationDate: string;
  totalCourseFee: number;
  faceEmbedding: number[];
  faceEmbeddings: number[][];
  embeddingModel?: string;
  faceEnrolledAt?: Date;
  faceRegistered: boolean;
  faceConsent: boolean;
  faceSamplesCount: number;
  facePreviewUrl?: string;
  avatarColor: string;
  studentStatus: "Active" | "Inactive";
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StudentSchema = new Schema<IStudent>(
  {
    studentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    fullName: { type: String, required: true, trim: true, index: true },
    nic: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    phone: { type: String, required: true, trim: true },
    address: { type: String, default: "" },
    course: { type: String, required: true, trim: true },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    registrationDate: { type: String, required: true },
    totalCourseFee: { type: Number, required: true, min: 0 },
    // Security rule: never expose raw biometric face embeddings to the frontend
    faceEmbedding: { type: [Number], default: [], select: false },
    faceEmbeddings: { type: [[Number]], default: [], select: false },
    embeddingModel: { type: String, default: "" },
    faceEnrolledAt: { type: Date },
    faceRegistered: { type: Boolean, default: false },
    faceConsent: { type: Boolean, default: false },
    faceSamplesCount: { type: Number, default: 0 },
    facePreviewUrl: { type: String },
    avatarColor: { type: String, default: "from-indigo-600 to-blue-500" },
    studentStatus: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

// Ensure hot-reloaded Next.js dev server picks up new schema fields cleanly
if (mongoose.models.Student && !mongoose.models.Student.schema.path("faceEmbeddings")) {
  delete mongoose.models.Student;
}

export const StudentModel: Model<IStudent> =
  mongoose.models.Student || mongoose.model<IStudent>("Student", StudentSchema);
