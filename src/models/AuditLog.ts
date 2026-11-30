import mongoose, { Document, Model, Schema } from "mongoose";

export interface IAuditLog extends Document {
  action: string;
  targetType: string;
  targetId: string;
  performedBy: string;
  role: string;
  details: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    action: { type: String, required: true, index: true },
    targetType: { type: String, required: true },
    targetId: { type: String, default: "" },
    performedBy: { type: String, required: true },
    role: { type: String, required: true },
    details: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AuditLogModel: Model<IAuditLog> =
  mongoose.models.AuditLog ||
  mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);
