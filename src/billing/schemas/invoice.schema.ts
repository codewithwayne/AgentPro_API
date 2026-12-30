import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export const INVOICE_STATUSES = [
  'open',
  'paid',
  'overdue',
  'cancelled',
] as const;

export interface PlanSnapshot {
  name: string;
  code: string;
  price: number;
  currency: string;
  billingCycle: string;
}

@Schema({ timestamps: true })
export class Invoice extends Document {
  @Prop({ required: true, unique: true })
  invoiceNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true, index: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Plan', required: true })
  planId: Types.ObjectId;

  @Prop({
    type: {
      name: String,
      code: String,
      price: Number,
      currency: String,
      billingCycle: String,
    },
    _id: false,
  })
  planSnapshot: PlanSnapshot;

  @Prop({ required: true })
  description: string;

  @Prop({ type: Date, required: true })
  periodStart: Date;

  @Prop({ type: Date, required: true })
  periodEnd: Date;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, default: 'KES' })
  currency: string;

  @Prop({ required: true, enum: INVOICE_STATUSES, default: 'open', index: true })
  status: string;

  @Prop({ type: Date, required: true })
  issueDate: Date;

  @Prop({ type: Date, required: true })
  dueDate: Date;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  issuedBy: Types.ObjectId;

  @Prop({ type: Date, default: null })
  paidAt: Date | null;

  @Prop({ default: false })
  subscriptionApplied: boolean;

  @Prop({ type: String, default: null })
  notes: string | null;

  // --- NEW: email tracking ---
  @Prop({ type: Date, default: null })
  lastEmailedAt: Date | null;

  @Prop({ default: 0 })
  emailSendCount: number;
}

export const InvoiceSchema = SchemaFactory.createForClass(Invoice);

InvoiceSchema.index({ companyId: 1, status: 1 });
InvoiceSchema.index({ status: 1, dueDate: 1 });