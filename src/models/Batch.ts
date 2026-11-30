import mongoose, { Document, Model, Schema } from "mongoose";

export interface IBatch extends Document {
  batchCode: string;
  batchName: string;
  courseName: string;
  courseFee: number;
  startDate: string;
  schedule: string;
  instructor: string;
  room: string;
  status: "Active" | "Upcoming" | "Completed";
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BatchSchema = new Schema<IBatch>(
  {
    batchCode: { type: String, required: true, unique: true, trim: true },
    batchName: { type: String, required: true, trim: true },
    courseName: { type: String, required: true, trim: true },
    courseFee: { type: Number, required: true, min: 0 },
    startDate: { type: String, required: true },
    schedule: { type: String, required: true },
    instructor: { type: String, default: "" },
    room: { type: String, default: "" },
    status: {
      type: String,
      enum: ["Active", "Upcoming", "Completed"],
      default: "Active",
    },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const BatchModel: Model<IBatch> =
  mongoose.models.Batch || mongoose.model<IBatch>("Batch", BatchSchema);
