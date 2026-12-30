import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { priceJob } from '../../financials/pricing';

export const JOB_STATUSES = ['open', 'filled', 'on hold', 'closed'] as const;
export const COST_CATEGORIES = ['pass_through', 'agency_revenue'] as const;
export const COST_APPLICABLE = ['partner', 'direct', 'both'] as const;
export const REFUND_POLICIES = ['refundable', 'non_refundable', 'until_stage'] as const;

@Schema({ timestamps: true })
export class Job extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true }) companyId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'LocalPartner', default: null }) linkedPartnerId?: Types.ObjectId | null;
  @Prop({ type: String, enum: ['local', 'overseas', null], default: null }) partnerType?: 'local' | 'overseas' | null;
  @Prop({ required: true }) title: string;
  @Prop() description: string;
  @Prop({ type: String, default: null, trim: true }) clientCompanyName?: string | null;
  @Prop({ required: true }) location: string;
  @Prop({ type: String, default: null }) country?: string | null;
  @Prop({ type: String, default: null }) countryCode?: string | null;
  @Prop({ required: true, type: Number }) fixedSalary: number;
  @Prop({ default: 'KES' }) currency: string;
  @Prop({ type: Number, default: null }) salaryKes?: number | null;
  @Prop({ type: Number, default: null }) exchangeRate?: number | null;
  @Prop({ enum: ['male', 'female', 'any'] }) gender?: string;
  @Prop({ type: Number }) minAge?: number;
  @Prop({ type: Number }) maxAge?: number;
  @Prop({ type: [String] }) requiredCertificates?: string[];
  @Prop({ type: [String] }) requiredLanguages?: string[];
  @Prop({ type: Number }) experienceYearsRequired?: number;
  @Prop({ type: [String] }) otherRequirements?: string[];
  @Prop({ type: Number, default: 1, min: 1 }) requiredNumber: number;

  // serviceCharge is always the KES estimate; the fields below keep the agent's own currency
  @Prop({ type: Number, default: 0 }) serviceCharge: number;
  @Prop({ type: String, default: 'KES' }) serviceChargeCurrency: string;
  @Prop({ type: Number, default: 0 }) serviceChargeAmount: number;
  @Prop({ type: Number, default: 1 }) serviceChargeRate: number;

  @Prop({ type: String, enum: ['fixed', 'percentage'], default: 'fixed' }) markupType: 'fixed' | 'percentage';
  @Prop({ type: Number, default: 0 }) markupValue: number;
  @Prop({ type: Number, default: 0 }) partnerDiscount: number;
  @Prop({ type: [String], default: [] }) discountPartnerIds: string[];
  @Prop({ type: String, enum: REFUND_POLICIES, default: 'refundable' }) commissionRefundPolicy: string;
  @Prop({ type: String, default: null }) commissionRefundUntilStage?: string | null;

  @Prop({
    type: [
      {
        name: { type: String, required: true },
        amount: { type: Number, required: true, default: 0 }, // candidate pays
        actualCost: { type: Number, default: null }, // agency pays
        billing: { type: String, enum: ['included', 'separate', 'direct', null], default: null },
        payeeName: { type: String, default: null },
        refundPolicy: { type: String, enum: REFUND_POLICIES, default: 'non_refundable' },
        refundUntilStage: { type: String, default: null },
        category: { type: String, enum: COST_CATEGORIES, default: 'pass_through' },
        direction: { type: String, enum: ['direct', 'indirect'], default: 'indirect' },
        applicableTo: { type: String, enum: COST_APPLICABLE, default: 'both' },
        isMandatory: { type: Boolean, default: true },
        isPercentage: { type: Boolean, default: false },
        percentageBase: {
          type: String,
          enum: ['service_charge', 'pass_through_subtotal', 'total'],
          default: 'pass_through_subtotal',
        },
        description: { type: String, default: null },
      },
    ],
    default: [],
  })
  costComponents: Array<any>;

  @Prop({
    type: [
      {
        type: { type: String, required: true },
        label: { type: String, required: true },
        stage: { type: String, default: null },
        required: { type: Boolean, default: true },
      },
    ],
    default: [],
  })
  requiredDocuments: Array<{ type: string; label: string; stage?: string | null; required: boolean }>;

  @Prop({ type: Number, default: 0 }) totalPartnerCost: number;
  @Prop({ type: Number, default: 0 }) totalDirectCost: number;
  @Prop({ type: Number, default: 0 }) passThroughTotal: number;
  @Prop({ type: Number, default: 0 }) agencyRevenueTotal: number;
  @Prop({ default: 'open', enum: JOB_STATUSES }) status: string;
  @Prop() filledDate?: Date;
  @Prop() applicationDeadline?: Date;
  @Prop() department?: string;
  @Prop() employmentType?: string;
  @Prop({ type: [String], default: ['screening', 'interview', 'offer', 'placed'] }) stages: string[];
  @Prop({ type: String, default: null }) stageTemplateKey?: string | null;
  @Prop({ type: String, default: null }) customTemplateName?: string | null;
}

export const JobSchema = SchemaFactory.createForClass(Job);
JobSchema.index({ companyId: 1, linkedPartnerId: 1 });
JobSchema.index({ companyId: 1, status: 1 });

// One formula for job totals, whatever the jobs service set beforehand
JobSchema.pre('save', function () {
  const job: any = this;
  const direct = priceJob(job, 'direct');
  job.totalDirectCost = direct.total;
  job.totalPartnerCost = priceJob(job, 'partner').total;
  job.passThroughTotal = direct.cost;
  job.agencyRevenueTotal = direct.profit;
});
