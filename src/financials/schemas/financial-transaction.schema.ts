import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class FinancialTransaction extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true, index: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Assignment', default: null })
  assignmentId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Candidate', default: null })
  candidateId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'LocalPartner', default: null })
  partnerId?: Types.ObjectId | null;

  @Prop({ required: true, enum: ['candidate_payment', 'refund', 'partner_payout', 'vendor_payment', 'other'] })
  type: string;

  @Prop({ required: true, enum: ['in', 'out'] })
  direction: 'in' | 'out';

  @Prop({ required: true, type: Number, min: 0 })
  amount: number; // always KES

  @Prop({ default: 'KES' })
  currency: string;

  @Prop({ type: String, default: null }) method?: string | null;
  @Prop({ type: String, default: null }) reference?: string | null;
  @Prop({ type: String, default: null }) notes?: string | null;

  @Prop({ type: String, default: null })
  receiptNumber?: string | null;

  @Prop({ type: [{ chargeId: Types.ObjectId, label: String, invoiceNumber: String, amount: Number }], default: [] })
  allocations: Array<{ chargeId: Types.ObjectId; label: string; invoiceNumber: string; amount: number }>;

  @Prop({ type: Number, default: null })
  balanceAfter?: number | null;

  @Prop({ type: Types.ObjectId, ref: 'Payable', default: null }) payableId?: Types.ObjectId | null;
  @Prop({ type: String, default: null }) payee?: string | null;
  @Prop({ type: Number, default: null }) foreignAmount?: number | null;
  @Prop({ type: String, default: null }) foreignCurrency?: string | null;
  @Prop({ type: Number, default: null }) exchangeRate?: number | null;

  @Prop({ type: Date, default: null }) voidedAt?: Date | null;
  @Prop({ type: String, default: null }) voidReason?: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  recordedBy: Types.ObjectId;
}

export const FinancialTransactionSchema = SchemaFactory.createForClass(FinancialTransaction);
