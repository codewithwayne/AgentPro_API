import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export const COMPANY_STATUSES = [
  'trial',
  'active',
  'past_due',
  'suspended',
  'archived',
] as const;

export const DEFAULT_COMPANY_SETTINGS = {
  timezone: 'Africa/Nairobi',
  locale: 'en',
  currency: 'KES',
  logoUrl: null as string | null,
  primaryColor: null as string | null,
  features: {} as Record<string, boolean>,
};

@Schema({ timestamps: true, minimize: false })
export class Company extends Document {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true })
  companyCode: string;

  @Prop({ required: true })
  contactPerson: string;

  @Prop({ required: true })
  phone: string;

  @Prop({ required: true, lowercase: true })
  email: string;

  @Prop({ required: true })
  address: string;

  // Plan
  @Prop({ type: Types.ObjectId, ref: 'Plan', required: true })
  planId: Types.ObjectId;

  // Lifecycle
  @Prop({ required: true, enum: COMPANY_STATUSES, default: 'trial' })
  status: string;

  @Prop({ type: Date, required: true })
  startDate: Date;

  @Prop({ type: Date, required: true })
  endDate: Date;

  @Prop({ type: Date, default: null })
  trialEndsAt: Date | null;

  @Prop({ type: Date, default: null })
  suspendedAt: Date | null;

  @Prop({ type: String, default: null })
  suspendedReason: string | null;

  @Prop({ type: Date, default: null })
  archivedAt: Date | null;

  @Prop({ type: String, default: null })
  archiveReason: string | null;

  // Per-tenant settings
  @Prop({ type: Object, default: DEFAULT_COMPANY_SETTINGS })
  settings: Record<string, any>;

  @Prop({ type: String, default: null })
  internalNotes: string | null;
}

export const CompanySchema = SchemaFactory.createForClass(Company);

CompanySchema.index({ status: 1 });
CompanySchema.index({ planId: 1 });
CompanySchema.index({ endDate: 1 });