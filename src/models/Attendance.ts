import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IAttendance extends Document {
  studentId: string;
  studentRef?: Types.ObjectId;
  batchId: Types.ObjectId;
  date: string; // YYYY-MM-DD
  time: string;
  status: "Present" | "Late" | "Excused";
  verificationMethod: "Face Recognition" | "Manual Lookup";
  recordedBy: string;
  isDemo: boolean;
  createdAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    studentId: { type: String, required: true, index: true },
    studentRef: { type: Schema.Types.ObjectId, ref: "Student" },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    date: { type: String, required: true, index: true },
    time: { type: String, required: true },
    status: {
      type: String,
      enum: ["Present", "Late", "Excused"],
      default: "Present",
    },
    verificationMethod: {
      type: String,
      enum: ["Face Recognition", "Manual Lookup"],
      default: "Face Recognition",
    },
    recordedBy: { type: String, required: true },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

// Prevent duplicate attendance for the same student and batch session on the same date
AttendanceSchema.index({ studentId: 1, batchId: 1, date: 1 }, { unique: true });

export const AttendanceModel: Model<IAttendance> =
  mongoose.models.Attendance ||
  mongoose.model<IAttendance>("Attendance", AttendanceSchema);
