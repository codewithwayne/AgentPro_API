import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const SYSTEM_SETTINGS_KEY = 'global';

@Schema({ timestamps: true })
export class SystemSettings extends Document {
  @Prop({ required: true, unique: true, default: SYSTEM_SETTINGS_KEY })
  key: string;

  // ---- Lifecycle (company status transitions) ----
  @Prop({ default: 0 })
  pastDueAfterDays: number;

  @Prop({ default: 7 })
  suspendAfterDays: number;

  @Prop({ default: 30 })
  archiveAfterDays: number;

  @Prop({ default: 90 })
  hardDeleteEligibleAfterDays: number;

  // ---- Auth / invites ----
  @Prop({ default: 72 })
  inviteExpiryHours: number;

  // ---- Billing ----
  @Prop({ default: 7 })
  invoiceDueDays: number;

  @Prop({ default: 3 })
  autoInvoiceDaysBefore: number;

  @Prop({ default: true })
  autoInvoiceEnabled: boolean;

  @Prop({ default: 'KES' })
  defaultCurrency: string;

  @Prop({ default: 'INV' })
  invoicePrefix: string;

  // ---- Frontend base URL used in emails (invite / password reset links) ----
  @Prop({ default: 'http://localhost:3002' })
  appUrl: string;
}

export const SystemSettingsSchema = SchemaFactory.createForClass(SystemSettings);