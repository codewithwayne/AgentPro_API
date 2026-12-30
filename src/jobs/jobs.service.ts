import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Job } from './schemas/job.schema';
import { LocalPartner } from '../partners/schemas/local-partner.schema';
import { OverseasPartner } from '../partners/schemas/overseas-partner.schema';
import { Assignment } from '../assignments/schemas/assignment.schema';
import { CreateJobDto } from './dto/create-job.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { StageTemplatesService } from '../stage-templates/stage-templates.service';

export const COMMON_COUNTRIES = [
  { name: 'Kenya', code: 'KE', currency: 'KES', rateToKes: 1 },
  { name: 'United Arab Emirates', code: 'AE', currency: 'AED', rateToKes: 35 },
  { name: 'Saudi Arabia', code: 'SA', currency: 'SAR', rateToKes: 34 },
  { name: 'Qatar', code: 'QA', currency: 'QAR', rateToKes: 35 },
  { name: 'Kuwait', code: 'KW', currency: 'KWD', rateToKes: 420 },
  { name: 'Bahrain', code: 'BH', currency: 'BHD', rateToKes: 340 },
  { name: 'Oman', code: 'OM', currency: 'OMR', rateToKes: 335 },
  { name: 'United Kingdom', code: 'GB', currency: 'GBP', rateToKes: 165 },
  { name: 'United States', code: 'US', currency: 'USD', rateToKes: 129 },
  { name: 'Canada', code: 'CA', currency: 'CAD', rateToKes: 94 },
  { name: 'Australia', code: 'AU', currency: 'AUD', rateToKes: 84 },
  { name: 'Germany', code: 'DE', currency: 'EUR', rateToKes: 140 },
  { name: 'Poland', code: 'PL', currency: 'PLN', rateToKes: 32 },
  { name: 'Romania', code: 'RO', currency: 'RON', rateToKes: 28 },
  { name: 'Turkey', code: 'TR', currency: 'TRY', rateToKes: 4 },
  { name: 'South Africa', code: 'ZA', currency: 'ZAR', rateToKes: 7 },
  { name: 'Tanzania', code: 'TZ', currency: 'TZS', rateToKes: 0.05 },
  { name: 'Uganda', code: 'UG', currency: 'UGX', rateToKes: 0.035 },
];

@Injectable()
export class JobsService {
  constructor(
    @InjectModel(Job.name) private jobModel: Model<Job>,
    @InjectModel(LocalPartner.name) private localPartnerModel: Model<LocalPartner>,
    @InjectModel(OverseasPartner.name) private overseasPartnerModel: Model<OverseasPartner>,
    @InjectModel(Assignment.name) private assignmentModel: Model<Assignment>,
    private readonly stageTemplatesService: StageTemplatesService,
  ) {}

  getCountries() {
    return COMMON_COUNTRIES;
  }

  private computeFinancials(input: {
    serviceCharge?: number;
    markupType?: 'fixed' | 'percentage';
    markupValue?: number;
    costComponents?: any[];
  }) {
    const serviceCharge = Number(input.serviceCharge || 0);
    const markupType = input.markupType || 'fixed';
    const markupValue = Number(input.markupValue || 0);
    const components = (input.costComponents || []).map((c) => ({
      ...c,
      isMandatory: c.isMandatory ?? true,
      category: c.category || (c.direction === 'direct' ? 'agency_revenue' : 'pass_through'),
      direction: c.direction || (c.category === 'agency_revenue' ? 'direct' : 'indirect'),
      applicableTo: c.applicableTo || 'both',
      amount: Number(c.amount || 0),
    }));

    const computeForTarget = (target: 'direct' | 'partner') => {
      const applicablePassThrough = components.filter(
        (c) =>
          c.category === 'pass_through' &&
          (c.applicableTo === 'both' || c.applicableTo === target),
      );
      let passThrough = serviceCharge;
      for (const c of applicablePassThrough) {
        if (c.isPercentage) passThrough += ((c.amount || 0) / 100) * serviceCharge;
        else passThrough += c.amount || 0;
      }
      const topMarkup =
        markupType === 'percentage' ? (markupValue / 100) * passThrough : markupValue;
      const agencyComponents = components
        .filter(
          (c) =>
            c.category === 'agency_revenue' &&
            (c.applicableTo === 'both' || c.applicableTo === target),
        )
        .reduce((sum, c) => {
          if (c.isPercentage) return sum + ((c.amount || 0) / 100) * passThrough;
          return sum + (c.amount || 0);
        }, 0);
      const agencyRevenue = topMarkup + agencyComponents;
      return { passThrough, agencyRevenue, total: passThrough + agencyRevenue };
    };

    const direct = computeForTarget('direct');
    const partner = computeForTarget('partner');
    const passThroughTotal =
      serviceCharge +
      components
        .filter((c) => c.category === 'pass_through')
        .reduce((s, c) => s + (c.amount || 0), 0);
    const agencyRevenueTotal =
      (markupType === 'percentage' ? (markupValue / 100) * passThroughTotal : markupValue) +
      components
        .filter((c) => c.category === 'agency_revenue')
        .reduce((s, c) => s + (c.amount || 0), 0);

    return {
      components,
      totalDirectCost: direct.total,
      totalPartnerCost: partner.total,
      passThroughTotal,
      agencyRevenueTotal,
      directBreakdown: direct,
      partnerBreakdown: partner,
    };
  }

  private async resolvePartner(
    partnerId: string,
    companyId: Types.ObjectId,
  ): Promise<{ id: Types.ObjectId; type: 'local' | 'overseas' }> {
    if (!isValidObjectId(partnerId)) throw new BadRequestException('Invalid partnerId');
    const pid = new Types.ObjectId(partnerId);
    const local = await this.localPartnerModel.findOne({ _id: pid, companyId }).lean().exec();
    if (local) return { id: pid, type: 'local' };
    const overseas = await this.overseasPartnerModel.findOne({ _id: pid, companyId }).lean().exec();
    if (overseas) return { id: pid, type: 'overseas' };
    throw new BadRequestException('Invalid partnerId or partner does not belong to your company');
  }

  async create(companyId: Types.ObjectId, dto: CreateJobDto): Promise<any> {
    const partnerIdInput = (dto as any).partnerId || dto.linkedPartnerId;
    let partner: { id: Types.ObjectId; type: 'local' | 'overseas' } | null = null;
    if (partnerIdInput) partner = await this.resolvePartner(partnerIdInput, companyId);

    const financials = this.computeFinancials({
      serviceCharge: dto.serviceCharge,
      markupType: dto.markupType,
      markupValue: dto.markupValue,
      costComponents: dto.costComponents,
    });

    const stages = await this.resolveStages(dto.stageChoice, dto.stages, {
      requireCustomStages: true,
    });

    let templateDocReqs: any[] = [];
    if (!dto.stageChoice || dto.stageChoice === 'default') {
      const tpl = await this.stageTemplatesService.getDefault();
      templateDocReqs = tpl.documentRequirements || [];
    } else if (dto.stageChoice !== 'custom') {
      const tpl = await this.stageTemplatesService.findByKey(dto.stageChoice);
      templateDocReqs = tpl.documentRequirements || [];
    }

    let stageTemplateKey: string | null = dto.stageChoice || null;
    let customTemplateName: string | null = dto.customTemplateName || null;
    const requiredDocsInput = dto.requiredDocuments as any;
    if (
      dto.stageChoice === 'custom' &&
      dto.saveAsTemplate &&
      dto.customTemplateName &&
      dto.stages?.length
    ) {
      const tpl = await this.stageTemplatesService.ensureCustomTemplate(
        dto.customTemplateName,
        dto.stages,
        requiredDocsInput,
      );
      stageTemplateKey = tpl.key;
      customTemplateName = tpl.name;
    }

    const requiredDocuments =
      requiredDocsInput !== undefined ? requiredDocsInput : templateDocReqs;

    const job = new this.jobModel({
      ...dto,
      companyId,
      linkedPartnerId: partner?.id || null,
      partnerType: partner?.type || null,
      stages,
      stageTemplateKey,
      customTemplateName,
      requiredDocuments,
      costComponents: financials.components,
      totalPartnerCost: financials.totalPartnerCost,
      totalDirectCost: financials.totalDirectCost,
      passThroughTotal: financials.passThroughTotal,
      agencyRevenueTotal: financials.agencyRevenueTotal,
      requiredNumber: dto.requiredNumber && dto.requiredNumber > 0 ? dto.requiredNumber : 1,
    });
    return job.save();
  }

  async findAll(companyId: Types.ObjectId, filters?: any): Promise<any[]> {
    const query: any = { companyId };
    if (filters?.status) query.status = filters.status;
    if (filters?.location) query.location = filters.location;
    if (filters?.partnerId && isValidObjectId(filters.partnerId)) {
      query.linkedPartnerId = new Types.ObjectId(filters.partnerId);
    } else if (filters?.linkedPartnerId && isValidObjectId(filters.linkedPartnerId)) {
      query.linkedPartnerId = new Types.ObjectId(filters.linkedPartnerId);
    }
    const jobs = await this.jobModel.find(query).sort({ createdAt: -1 }).lean().exec();
    return this.attachJobMeta(companyId, jobs as any[]);
  }

  async findOne(id: string, companyId: Types.ObjectId): Promise<any> {
    if (!isValidObjectId(id)) throw new NotFoundException('Job not found');
    const job = await this.jobModel.findOne({ _id: id, companyId }).lean().exec();
    if (!job) throw new NotFoundException('Job not found');
    const [enriched] = await this.attachJobMeta(companyId, [job as any]);
    return enriched;
  }

  private async attachJobMeta(companyId: Types.ObjectId, jobs: any[]): Promise<any[]> {
    if (!jobs.length) return [];
    const jobIds = jobs.map((j) => j._id);
    const assignments = await this.assignmentModel
      .find({ companyId, jobId: { $in: jobIds } })
      .populate(
        'candidateId',
        'firstName lastName email phone photoUrl status referredByPartnerId referredByPartnerName',
      )
      .lean()
      .exec();

    const assignmentsByJob = new Map<string, any[]>();
    for (const a of assignments as any[]) {
      const jid = String(a.jobId);
      if (!assignmentsByJob.has(jid)) assignmentsByJob.set(jid, []);
      assignmentsByJob.get(jid)!.push({
        _id: a._id,
        candidateId: a.candidateId?._id || a.candidateId,
        firstName: a.candidateId?.firstName,
        lastName: a.candidateId?.lastName,
        email: a.candidateId?.email,
        phone: a.candidateId?.phone,
        photoUrl: a.candidateId?.photoUrl || null,
        status: a.candidateId?.status,
        currentStage: a.currentStage,
        assignedAt: a.assignedAt || a.createdAt,
        deployedAt: a.deployedAt || null,
        stageHistory: a.stageHistory || [],
        feeCharged: a.feeCharged ?? null,
        paymentStatus: a.paymentStatus || 'unpaid',
        amountPaid: a.amountPaid || 0,
      });
    }

    const partnerIds = Array.from(
      new Set(jobs.map((j) => j.linkedPartnerId).filter(Boolean).map(String)),
    ).map((id) => new Types.ObjectId(id));

    const locals = partnerIds.length
      ? await this.localPartnerModel.find({ _id: { $in: partnerIds } }).lean().exec()
      : [];
    const overseas = partnerIds.length
      ? await this.overseasPartnerModel.find({ _id: { $in: partnerIds } }).lean().exec()
      : [];
    const localMap = new Map(locals.map((p: any) => [String(p._id), { ...p, type: 'local' }]));
    const overseasMap = new Map(overseas.map((p: any) => [String(p._id), { ...p, type: 'overseas' }]));

    return jobs.map((job) => {
      const assigned = assignmentsByJob.get(String(job._id)) || [];
      const partnerObj = job.linkedPartnerId
        ? localMap.get(String(job.linkedPartnerId)) ||
          overseasMap.get(String(job.linkedPartnerId)) ||
          null
        : null;
      const requiredNumber = job.requiredNumber || 1;
      const assignedCount = assigned.length;
      const slotsRemaining = Math.max(0, requiredNumber - assignedCount);
      return {
        ...job,
        partner: partnerObj
          ? {
              _id: partnerObj._id,
              agencyName: partnerObj.agencyName,
              type: partnerObj.type,
              country: partnerObj.country,
            }
          : null,
        linkedPartnerId: partnerObj || job.linkedPartnerId,
        assignedCandidates: assigned,
        assignedCount,
        slotsRemaining,
        isFilled: assignedCount >= requiredNumber,
      };
    });
  }

  async update(id: string, companyId: Types.ObjectId, updates: UpdateJobDto): Promise<any> {
    const existing = await this.jobModel.findOne({ _id: id, companyId }).exec();
    if (!existing) throw new NotFoundException('Job not found');

    const partnerIdInput = (updates as any).partnerId || updates.linkedPartnerId;
    let partner: { id: Types.ObjectId; type: 'local' | 'overseas' } | null = null;
    if (partnerIdInput) partner = await this.resolvePartner(partnerIdInput, companyId);

    const updateData: any = { ...updates };
    if (partner) {
      updateData.linkedPartnerId = partner.id;
      updateData.partnerType = partner.type;
    }
    if ((updates as any).partnerId) delete updateData.partnerId;

    if (updates.stageChoice !== undefined || updates.stages !== undefined) {
      updateData.stages = await this.resolveStages(updates.stageChoice, updates.stages, {
        requireCustomStages: true,
      });
      if (
        updates.stageChoice === 'custom' &&
        (updates as any).saveAsTemplate &&
        (updates as any).customTemplateName &&
        updates.stages?.length
      ) {
        const tpl = await this.stageTemplatesService.ensureCustomTemplate(
          (updates as any).customTemplateName,
          updates.stages,
          updates.requiredDocuments as any,
        );
        updateData.stageTemplateKey = tpl.key;
        updateData.customTemplateName = tpl.name;
      }
    }

    if (updates.requiredDocuments === undefined && updates.stageChoice && updates.stageChoice !== 'custom') {
      if (updates.stageChoice === 'default') {
        const tpl = await this.stageTemplatesService.getDefault();
        updateData.requiredDocuments = tpl.documentRequirements || [];
      } else {
        const tpl = await this.stageTemplatesService.findByKey(updates.stageChoice);
        updateData.requiredDocuments = tpl.documentRequirements || [];
      }
    }

    if (
      updates.costComponents !== undefined ||
      updates.serviceCharge !== undefined ||
      updates.markupType !== undefined ||
      updates.markupValue !== undefined
    ) {
      const fin = this.computeFinancials({
        serviceCharge: updates.serviceCharge ?? existing.serviceCharge,
        markupType: updates.markupType ?? existing.markupType,
        markupValue: updates.markupValue ?? existing.markupValue,
        costComponents: updates.costComponents ?? (existing.costComponents as any),
      });
      updateData.costComponents = fin.components;
      updateData.totalPartnerCost = fin.totalPartnerCost;
      updateData.totalDirectCost = fin.totalDirectCost;
      updateData.passThroughTotal = fin.passThroughTotal;
      updateData.agencyRevenueTotal = fin.agencyRevenueTotal;
    }

    const updated = await this.jobModel
      .findOneAndUpdate({ _id: id, companyId }, updateData, { new: true, runValidators: true })
      .lean()
      .exec();
    const [enriched] = await this.attachJobMeta(companyId, [updated as any]);
    return enriched;
  }

  async updateCosts(
    id: string,
    companyId: Types.ObjectId,
    dto: {
      serviceCharge?: number;
      markupType?: 'fixed' | 'percentage';
      markupValue?: number;
      costComponents?: any[];
    },
  ) {
    return this.update(id, companyId, dto as any);
  }

  private async resolveStages(
    stageChoice: string | undefined,
    suppliedStages: string[] | undefined,
    opts: { requireCustomStages: boolean },
  ): Promise<string[]> {
    let baseStages: string[];
    if (stageChoice === 'custom') {
      baseStages = Array.isArray(suppliedStages) ? suppliedStages : [];
    } else if (!stageChoice || stageChoice === 'default') {
      const tpl = await this.stageTemplatesService.getDefault();
      baseStages = [...tpl.stages];
    } else {
      const tpl = await this.stageTemplatesService.findByKey(stageChoice);
      baseStages = [...tpl.stages];
      if (Array.isArray(suppliedStages) && suppliedStages.length > 0) {
        baseStages = suppliedStages;
      }
    }
    const normalized = Array.from(
      new Set(baseStages.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean)),
    );
    if (!normalized.length) {
      if (opts.requireCustomStages && stageChoice === 'custom') {
        throw new BadRequestException(
          "When stageChoice is 'custom', at least one non-empty stage must be supplied in 'stages'",
        );
      }
      const tpl = await this.stageTemplatesService.getDefault();
      return [...tpl.stages];
    }
    return normalized;
  }

  async delete(id: string, companyId: Types.ObjectId): Promise<void> {
    const result = await this.jobModel.deleteOne({ _id: id, companyId }).exec();
    if (result.deletedCount === 0) throw new NotFoundException('Job not found');
    await this.assignmentModel
      .deleteMany({ companyId, jobId: new Types.ObjectId(id) })
      .exec();
  }

  async previewCosts(
    costComponents: any[],
    serviceCharge = 0,
    markupType: 'fixed' | 'percentage' = 'fixed',
    markupValue = 0,
  ) {
    const fin = this.computeFinancials({ costComponents, serviceCharge, markupType, markupValue });
    return {
      totalPartnerCost: fin.totalPartnerCost,
      totalDirectCost: fin.totalDirectCost,
      passThroughTotal: fin.passThroughTotal,
      agencyRevenueTotal: fin.agencyRevenueTotal,
      directBreakdown: fin.directBreakdown,
      partnerBreakdown: fin.partnerBreakdown,
    };
  }
}