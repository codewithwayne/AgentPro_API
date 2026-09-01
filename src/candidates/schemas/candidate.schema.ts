import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Candidate extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  // Personal Information
  @Prop({ required: true })
  firstName: string;

  @Prop({ required: true })
  lastName: string;

  @Prop({ required: true })
  email: string;

  @Prop({ required: true })
  phone: string;

  @Prop()
  alternativePhone?: string;

  @Prop()
  passportNumber?: string;

  @Prop()
  dateOfBirth?: Date;

  @Prop({ enum: ['male', 'female', 'other'] })
  gender?: string;

  @Prop()
  nationality?: string;

  @Prop()
  currentLocation?: string;

  @Prop()
  address?: string;

  // Professional Details
  @Prop({ min: 0, max: 50 })
  experienceYears?: number;

  @Prop({ type: [String], default: [] })
  skills: string[];

  @Prop()
  currentEmployer?: string;

  @Prop()
  currentSalary?: number;

  @Prop()
  expectedSalary?: number;

  @Prop({ default: 'active', enum: ['active', 'placed', 'archived', 'rejected'] })
  status: string;

  // Next of Kin
  @Prop({
    type: {
      name: { type: String, required: true },
      relationship: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, required: false },
    },
  })
  nextOfKin?: {
    name: string;
    relationship: string;
    phone: string;
    email?: string;
  };

  // Emergency Contact
  @Prop({
    type: {
      name: { type: String },
      phone: { type: String },
      relationship: { type: String },
    },
  })
  emergencyContact?: {
    name: string;
    phone: string;
    relationship: string;
  };

  // Source / Notes
  @Prop()
  source?: string;

  @Prop()
  notes?: string;

  // Document paths
  @Prop({ default: null })
  resumePath?: string;

  @Prop({ default: null })
  passportCopyPath?: string;

  @Prop({ type: [String], default: [] })
  otherDocuments: string[];

  // ========== PARTNER REFERRAL ==========
  @Prop({ type: Types.ObjectId, ref: 'LocalPartner', default: null })
  referredByPartnerId?: Types.ObjectId;

  @Prop({ default: null })
  referredByPartnerName?: string;   // temporary name if partner not yet in system
}

export const CandidateSchema = SchemaFactory.createForClass(Candidate);

// Indexes
CandidateSchema.index({ companyId: 1, phone: 1 }, { unique: true });
CandidateSchema.index({ companyId: 1, status: 1 });
CandidateSchema.index({ referredByPartnerId: 1 });
CandidateSchema.index({ referredByPartnerName: 1 });