import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export const CANDIDATE_STATUSES = [
  'active',
  'placed',
  'inactive',
  'withdrawn',
  'archived',
  'rejected',
] as const;

export const DOCUMENT_STATUSES = [
  'pending',
  'verified',
  'rejected',
  'on_hold',
] as const;

@Schema({ timestamps: true })
export class Candidate extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ required: true })
  firstName: string;

  @Prop({ required: true })
  lastName: string;

  @Prop({ required: false })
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

  @Prop({ default: 'active', enum: CANDIDATE_STATUSES })
  status: string;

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

  @Prop()
  source?: string;

  @Prop()
  notes?: string;

  @Prop({ type: String, default: null })
  photoUrl?: string | null;

  @Prop({ default: null })
  resumePath?: string;

  @Prop({ default: null })
  passportCopyPath?: string;

  @Prop({ type: [String], default: [] })
  otherDocuments: string[];

  @Prop({
    type: [
      {
        _id: { type: Types.ObjectId, default: () => new Types.ObjectId() },
        name: { type: String, required: true },
        fileName: { type: String, required: true },
        url: { type: String, required: true },
        fileUrl: { type: String, required: true },
        type: { type: String, default: 'other' },
        stage: { type: String, default: null },
        mimeType: { type: String, default: null },
        size: { type: Number, default: 0 },
        status: { type: String, enum: DOCUMENT_STATUSES, default: 'pending' },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    default: [],
  })
  documents: Array<{
    _id?: Types.ObjectId;
    name: string;
    fileName: string;
    url: string;
    fileUrl: string;
    type: string;
    stage?: string | null;
    mimeType?: string | null;
    size?: number;
    status: 'pending' | 'verified' | 'rejected' | 'on_hold';
    uploadedAt: Date;
  }>;

  @Prop({ type: Types.ObjectId, ref: 'LocalPartner', default: null })
  referredByPartnerId?: Types.ObjectId;

  @Prop({ default: null })
  referredByPartnerName?: string;
}

export const CandidateSchema = SchemaFactory.createForClass(Candidate);

CandidateSchema.index({ companyId: 1, phone: 1 }, { unique: true });
CandidateSchema.index({ companyId: 1, status: 1 });
CandidateSchema.index({ referredByPartnerId: 1 });
CandidateSchema.index({ referredByPartnerName: 1 });