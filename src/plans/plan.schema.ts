import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const PLAN_BILLING_CYCLES = ['monthly', 'yearly'] as const;

export interface PlanLimits {
  maxUsers: number;
  maxCandidates: number;
  maxJobs: number;
  maxPartners: number;
  maxAssignments: number;
}

export const DEFAULT_PLAN_LIMITS: PlanLimits = {
  maxUsers: 5,
  maxCandidates: 100,
  maxJobs: 10,
  maxPartners: 10,
  maxAssignments: 20,
};

@Schema({ timestamps: true })
export class Plan extends Document {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  code: string;

  @Prop({ type: String, default: null })
  description: string | null;

  @Prop({ required: true, min: 0, default: 0 })
  price: number;

  @Prop({ required: true, default: 'KES' })
  currency: string;

  @Prop({ required: true, enum: PLAN_BILLING_CYCLES, default: 'monthly' })
  billingCycle: string;

  @Prop({ required: true, min: 0, default: 0 })
  trialDays: number;

  @Prop({
    type: {
      maxUsers: { type: Number, default: DEFAULT_PLAN_LIMITS.maxUsers },
      maxCandidates: { type: Number, default: DEFAULT_PLAN_LIMITS.maxCandidates },
      maxJobs: { type: Number, default: DEFAULT_PLAN_LIMITS.maxJobs },
      maxPartners: { type: Number, default: DEFAULT_PLAN_LIMITS.maxPartners },
      maxAssignments: { type: Number, default: DEFAULT_PLAN_LIMITS.maxAssignments },
    },
    _id: false,
  })
  limits: PlanLimits;

  @Prop({ type: Object, default: {} })
  features: Record<string, boolean>;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDefault: boolean;
}

export const PlanSchema = SchemaFactory.createForClass(Plan);