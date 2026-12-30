import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export const PAYMENT_METHODS = [
  'mpesa',
  'bank_transfer',
  'cash',
  'manual',
] as const;

export const PAYMENT_STATUSES = [
  'pending',
  'success',
  'failed',
  'cancelled',
] as const;

@Schema({ timestamps: true })
export class Payment extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Invoice', required: true, index: true })
  invoiceId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true, index: true })
  companyId: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, default: 'KES' })
  currency: string;

  @Prop({ required: true, enum: PAYMENT_METHODS })
  method: string;

  @Prop({ required: true, enum: PAYMENT_STATUSES, default: 'pending', index: true })
  status: string;

  // For M-Pesa: CheckoutRequestID
  @Prop({ type: String, default: null })
  providerRef: string | null;

  // For M-Pesa: MpesaReceiptNumber; for bank: transaction reference
  @Prop({ type: String, default: null })
  providerReceipt: string | null;

  @Prop({ type: String, default: null })
  phone: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  initiatedBy: Types.ObjectId;

  @Prop({ type: Date, default: null })
  paidAt: Date | null;

  @Prop({ type: String, default: null })
  failureReason: string | null;

  @Prop({ type: String, default: null })
  notes: string | null;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);

PaymentSchema.index({ providerRef: 1 });
PaymentSchema.index({ invoiceId: 1, status: 1 });