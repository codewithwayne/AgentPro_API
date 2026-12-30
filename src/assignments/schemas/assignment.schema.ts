import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid'] as const;

@Schema({ timestamps: true })
export class Assignment extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true }) companyId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Job', required: true }) jobId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Candidate', required: true }) candidateId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'LocalPartner', default: null }) partnerId?: Types.ObjectId | null;
  @Prop({ required: true }) currentStage: string;
  @Prop({ type: Date, default: Date.now }) assignedAt: Date;
  @Prop({ type: Date, default: null }) deployedAt?: Date | null;

  @Prop({
    type: [{ stage: { type: String, required: true }, changedAt: { type: Date, required: true }, note: { type: String } }],
    default: [],
  })
  stageHistory: Array<{ stage: string; changedAt: Date; note?: string }>;

  @Prop({ type: Number, default: 0 }) feeCharged: number; // cache of all charges

  @Prop({
    type: {
      serviceCharge: { type: Number, default: 0 },
      passThroughTotal: { type: Number, default: 0 },
      markup: { type: Number, default: 0 },
      agencyRevenueTotal: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    _id: false,
    default: null,
  })
  feeBreakdown?: {
    serviceCharge: number; passThroughTotal: number; markup: number; agencyRevenueTotal: number; total: number;
  } | null;

  @Prop({ type: String, enum: PAYMENT_STATUSES, default: 'unpaid' })
  paymentStatus: 'unpaid' | 'partial' | 'paid';

  @Prop({ type: Number, default: 0 }) amountPaid: number; // cache, net of refunds
  @Prop({ type: Number, default: 1 }) pricingVersion: number;
  @Prop({ type: Date, default: null }) billedAt?: Date | null;
  @Prop({ type: Date, default: null }) withdrawnAt?: Date | null;
  @Prop({ type: String, default: null }) withdrawalReason?: string | null;
  @Prop() notes?: string;
}

export const AssignmentSchema = SchemaFactory.createForClass(Assignment);

AssignmentSchema.index({ companyId: 1, candidateId: 1, jobId: 1 }, { unique: true });
AssignmentSchema.index({ companyId: 1, candidateId: 1 });
AssignmentSchema.index({ companyId: 1, currentStage: 1 });