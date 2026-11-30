import mongoose, { Document, Model, Schema } from "mongoose";

export interface IIdentificationLog extends Document {
  studentId: string | null;
  studentName: string;
  batchName: string;
  identifiedAt: string;
  confidenceScore: number | null;
  result: "Matched" | "No Match" | "Multiple Faces";
  attendanceStatus: "Marked Present" | "Already Marked" | "Pending" | "N/A";
  performedBy: string;
  isDemo: boolean;
  createdAt: Date;
}

const IdentificationLogSchema = new Schema<IIdentificationLog>(
  {
    studentId: { type: String, default: null, index: true },
    studentName: { type: String, required: true },
    batchName: { type: String, default: "—" },
    identifiedAt: { type: String, required: true },
    confidenceScore: { type: Number, default: null },
    result: {
      type: String,
      enum: ["Matched", "No Match", "Multiple Faces"],
      required: true,
    },
    attendanceStatus: {
      type: String,
      enum: ["Marked Present", "Already Marked", "Pending", "N/A"],
      default: "N/A",
    },
    performedBy: { type: String, required: true },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const IdentificationLogModel: Model<IIdentificationLog> =
  mongoose.models.IdentificationLog ||
  mongoose.model<IIdentificationLog>(
    "IdentificationLog",
    IdentificationLogSchema
  );
