import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IPaymentAudit {
  id: string;
  editedAt: string;
  editedBy: string;
  previousAmount: number;
  newAmount: number;
  previousMethod: "Cash" | "Bank Transfer" | "Online Payment" | "Other";
  newMethod: "Cash" | "Bank Transfer" | "Online Payment" | "Other";
  note: string;
}

export interface IPayment extends Document {
  studentId: string;
  studentRef?: Types.ObjectId;
  amount: number;
  paymentDate: string;
  paymentMethod: "Cash" | "Bank Transfer" | "Online Payment" | "Other";
  receiptNumber: string;
  description: string;
  createdBy: string;
  auditHistory: IPaymentAudit[];
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentAuditSchema = new Schema<IPaymentAudit>(
  {
    id: { type: String, required: true },
    editedAt: { type: String, required: true },
    editedBy: { type: String, required: true },
    previousAmount: { type: Number, required: true },
    newAmount: { type: Number, required: true },
    previousMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "Online Payment", "Other"],
      required: true,
    },
    newMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "Online Payment", "Other"],
      required: true,
    },
    note: { type: String, required: true },
  },
  { _id: false }
);

const PaymentSchema = new Schema<IPayment>(
  {
    studentId: { type: String, required: true, index: true },
    studentRef: { type: Schema.Types.ObjectId, ref: "Student", index: true },
    amount: { type: Number, required: true, min: 1 },
    paymentDate: { type: String, required: true, index: true },
    paymentMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "Online Payment", "Other"],
      required: true,
    },
    receiptNumber: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: "Tuition fee payment" },
    createdBy: { type: String, required: true },
    auditHistory: { type: [PaymentAuditSchema], default: [] },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const PaymentModel: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>("Payment", PaymentSchema);
