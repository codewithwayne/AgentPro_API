import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Job } from './schemas/job.schema';
import { LocalPartner } from '../partners/schemas/local-partner.schema';
import { OverseasPartner } from '../partners/schemas/overseas-partner.schema';
import { CreateJobDto } from './dto/create-job.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { StageTemplatesService } from '../stage-templates/stage-templates.service';

@Injectable()
export class JobsService {
  constructor(
    @InjectModel(Job.name) private jobModel: Model<Job>,
    @InjectModel(LocalPartner.name) private localPartnerModel: Model<LocalPartner>,
    @InjectModel(OverseasPartner.name) private overseasPartnerModel: Model<OverseasPartner>,
    private readonly stageTemplatesService: StageTemplatesService,
  ) {}

  private computeTotals(costComponents: Job['costComponents']): { partnerTotal: number; directTotal: number } {
    let partnerTotal = 0;
    let directTotal = 0;
    for (const comp of costComponents) {
      if (comp.applicableTo === 'partner') partnerTotal += comp.amount;
      else if (comp.applicableTo === 'direct') directTotal += comp.amount;
      else if (comp.applicableTo === 'both') {
        partnerTotal += comp.amount;
        directTotal += comp.amount;
      }
    }
    return { partnerTotal, directTotal };
  }

  private async validatePartner(partnerId: string, companyId: Types.ObjectId): Promise<boolean> {
    const localPartner = await this.localPartnerModel.findOne({ _id: partnerId, companyId });
    if (localPartner) return true;
    const overseasPartner = await this.overseasPartnerModel.findOne({ _id: partnerId, companyId });
    return !!overseasPartner;
  }

  async create(companyId: Types.ObjectId, dto: CreateJobDto): Promise<Job> {
    if (dto.linkedPartnerId) {
      const isValid = await this.validatePartner(dto.linkedPartnerId, companyId);
      if (!isValid) {
        throw new BadRequestException('Invalid linkedPartnerId or partner does not belong to your company');
      }
    }

    const costComponents = (dto.costComponents || []).map(comp => ({
      ...comp,
      isMandatory: comp.isMandatory ?? true, // default to true if not provided
    }));
    const totals = this.computeTotals(costComponents);

    const stages = await this.resolveStages(dto.stageChoice, dto.stages, { requireCustomStages: true });

    const jobData = {
      ...dto,
      companyId,
      linkedPartnerId: dto.linkedPartnerId ? new Types.ObjectId(dto.linkedPartnerId) : null,
      stages,
      costComponents,
      totalPartnerCost: totals.partnerTotal,
      totalDirectCost: totals.directTotal,
    };

    const job = new this.jobModel(jobData);
    return job.save();
  }

  async findAll(companyId: Types.ObjectId, filters?: any): Promise<Job[]> {
    const query: any = { companyId };
    if (filters?.status) query.status = filters.status;
    if (filters?.location) query.location = filters.location;
    if (filters?.linkedPartnerId) query.linkedPartnerId = new Types.ObjectId(filters.linkedPartnerId);
    return this.jobModel.find(query).sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string, companyId: Types.ObjectId): Promise<Job> {
    const job = await this.jobModel.findOne({ _id: id, companyId }).exec();
    if (!job) {
      throw new NotFoundException('Job not found');
    }
    return job;
  }

  async update(id: string, companyId: Types.ObjectId, updates: UpdateJobDto): Promise<Job> {
    if (updates.linkedPartnerId) {
      const isValid = await this.validatePartner(updates.linkedPartnerId, companyId);
      if (!isValid) {
        throw new BadRequestException('Invalid linkedPartnerId or partner does not belong to your company');
      }
    }

    // If cost components are updated, recompute totals
    let totals: { partnerTotal: number; directTotal: number } | null = null;
    if (updates.costComponents) {
      const updatedComponents = updates.costComponents.map(comp => ({
        ...comp,
        isMandatory: comp.isMandatory ?? true,
      }));
      totals = this.computeTotals(updatedComponents);
    }

    const updateData: any = { ...updates };

    // Resolve stages only if the caller asked to change them. Leaving both
    // stageChoice and stages untouched preserves whatever the job already has.
    if (updates.stageChoice !== undefined || updates.stages !== undefined) {
      updateData.stages = await this.resolveStages(
        updates.stageChoice,
        updates.stages,
        { requireCustomStages: true },
      );
    }

    if (updates.costComponents) {
      updateData.costComponents = updates.costComponents.map(comp => ({
        ...comp,
        isMandatory: comp.isMandatory ?? true,
      }));
    }
    if (totals) {
      updateData.totalPartnerCost = totals.partnerTotal;
      updateData.totalDirectCost = totals.directTotal;
    }
    if (updates.linkedPartnerId) {
      updateData.linkedPartnerId = new Types.ObjectId(updates.linkedPartnerId);
    }

    const job = await this.jobModel
      .findOneAndUpdate({ _id: id, companyId }, updateData, { new: true, runValidators: true })
      .exec();
    if (!job) {
      throw new NotFoundException('Job not found');
    }
    return job;
  }

  /**
   * Resolves the stages array to persist on a job based on the caller's
   * `stageChoice` and optional `stages` override.
   *
   * Behavior matrix:
   * - stageChoice === 'custom'  → use the supplied `stages` (required, must be non-empty after normalization)
   * - stageChoice === 'default' or omitted → use the system default template; any supplied `stages` is ignored
   * - stageChoice === 'overseas' | 'domestic' | 'office' → use that template; supplied `stages` is used as an override
   */
  private async resolveStages(
    stageChoice: CreateJobDto['stageChoice'],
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
      // For named templates, the caller may refine the stages inline.
      if (Array.isArray(suppliedStages) && suppliedStages.length > 0) {
        baseStages = suppliedStages;
      }
    }

    const normalized = Array.from(
      new Set(
        baseStages
          .map((s) => (typeof s === 'string' ? s.trim() : ''))
          .filter((s) => s.length > 0),
      ),
    );

    if (normalized.length === 0) {
      if (opts.requireCustomStages && stageChoice === 'custom') {
        throw new BadRequestException(
          "When stageChoice is 'custom', at least one non-empty stage must be supplied in 'stages'",
        );
      }
      // For non-custom paths, fall back to the system default if normalization emptied things out.
      const tpl = await this.stageTemplatesService.getDefault();
      return [...tpl.stages];
    }

    return normalized;
  }

  async delete(id: string, companyId: Types.ObjectId): Promise<void> {
    const result = await this.jobModel.deleteOne({ _id: id, companyId }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException('Job not found');
    }
  }

  async previewCosts(costComponents: any[]): Promise<{ partnerTotal: number; directTotal: number }> {
    const componentsWithDefaults = costComponents.map(comp => ({
      ...comp,
      isMandatory: comp.isMandatory ?? true,
    }));
    return this.computeTotals(componentsWithDefaults);
  }
}