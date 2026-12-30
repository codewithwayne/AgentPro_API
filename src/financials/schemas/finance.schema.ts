import { Schema, Types } from 'mongoose';

const ref = (name: string) => ({ type: Types.ObjectId, ref: name, required: true });

/** Money a candidate owes. */
export const ChargeSchema = new Schema(
  {
    companyId: ref('Company'),
    assignmentId: ref('Assignment'),
    candidateId: ref('Candidate'),
    jobId: ref('Job'),
    invoiceNumber: { type: String, required: true },
    kind: { type: String, enum: ['commission', 'item', 'custom'], required: true },
    label: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0 },
    refundedAmount: { type: Number, default: 0 },
    dueStage: { type: String, default: null }, // null = due now
    refundPolicy: {
      type: String,
      enum: ['refundable', 'non_refundable', 'until_stage'],
      default: 'non_refundable',
    },
    refundUntilStage: { type: String, default: null },
  },
  { timestamps: true },
);
ChargeSchema.index({ companyId: 1, assignmentId: 1 });
ChargeSchema.index({ companyId: 1, invoiceNumber: 1 });

/** Money the agency owes (overseas agent, hospital, airline...). */
export const PayableSchema = new Schema(
  {
    companyId: ref('Company'),
    assignmentId: ref('Assignment'),
    candidateId: ref('Candidate'),
    payee: { type: String, required: true },
    label: { type: String, required: true },
    currency: { type: String, default: 'KES' },
    amount: { type: Number, required: true, min: 0 }, // in `currency`
    estimatedRate: { type: Number, default: 1 }, // KES per 1 unit
    paidAmount: { type: Number, default: 0 }, // in `currency`
    paidKes: { type: Number, default: 0 }, // what actually left the agency
  },
  { timestamps: true },
);
PayableSchema.index({ companyId: 1, assignmentId: 1 });

export const CounterSchema = new Schema({
  _id: { type: String },
  seq: { type: Number, default: 0 },
});
