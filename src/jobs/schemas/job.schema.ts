import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Job extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  // Link to the partner who provided this job (local or overseas)
  @Prop({ type: Types.ObjectId, ref: 'LocalPartner' }) // could also be OverseasPartner - we'll use a generic "partner" concept later
  linkedPartnerId?: Types.ObjectId;

  // Basic info
  @Prop({ required: true })
  title: string;

  @Prop()
  description: string;

  @Prop({ required: true })
  location: string; // where the job is located

  @Prop({ required: true, type: Number })
  fixedSalary: number; // in local currency (e.g., KES or AED)

  @Prop()
  currency: string; // e.g., "KES", "AED", "USD" - default to KES

  // Job requirements
  @Prop({ enum: ['male', 'female', 'any'] })
  gender?: string;

  @Prop({ type: Number })
  minAge?: number;

  @Prop({ type: Number })
  maxAge?: number;

  @Prop({ type: [String] })
  requiredCertificates?: string[]; // e.g., ["First Aid", "Lifeguard Certificate"]

  @Prop({ type: [String] })
  requiredLanguages?: string[];

  @Prop({ type: Number })
  experienceYearsRequired?: number;

  @Prop({ type: [String] })
  otherRequirements?: string[];

  // Cost structure – dynamic components
  @Prop({
    type: [{
      name: { type: String, required: true },   // e.g., "Medical Fee", "Visa Fee", "Markup"
      amount: { type: Number, required: true }, // in the job's currency
      applicableTo: { 
        type: String, 
        enum: ['partner', 'direct', 'both'],
        required: true 
      },
      isMandatory: { type: Boolean, default: true },
      description: { type: String },
    }],
    default: [],
  })
  costComponents: Array<{
    name: string;
    amount: number;
    applicableTo: 'partner' | 'direct' | 'both';
    isMandatory: boolean;
    description?: string;
  }>;

  // Computed totals (optional, but useful for quick display)
  @Prop({ type: Number, default: 0 })
  totalPartnerCost: number; // sum of components applicable to partner

  @Prop({ type: Number, default: 0 })
  totalDirectCost: number; // sum of components applicable to direct candidate

  @Prop({ default: 'open', enum: ['open', 'filled', 'on hold', 'closed'] })
  status: string;

  // Service charge from partner (base cost before other expenses)
  @Prop({ type: Number, default: 0 })
  serviceCharge: number;

  @Prop()
  filledDate?: Date;

  @Prop()
  applicationDeadline?: Date;

  // Additional fields for local jobs (optional)
  @Prop()
  department?: string;

  @Prop()
  employmentType?: string; // full-time, part-time, contract

  // Dynamic stages for this job's assignment workflow
  @Prop({
    type: [String],
    default: ['screening', 'interview', 'offer', 'placed'],
  })
  stages: string[];
}

export const JobSchema = SchemaFactory.createForClass(Job);

// Indexes
JobSchema.index({ companyId: 1, linkedPartnerId: 1 });
JobSchema.index({ companyId: 1, status: 1 });