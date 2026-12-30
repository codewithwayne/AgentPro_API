import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Plan, DEFAULT_PLAN_LIMITS, PlanLimits } from './plan.schema';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { ListPlansQueryDto } from './dto/list-plans-query.dto';
import { Company } from '../companies/company.schema';

@Injectable()
export class PlansService {
  constructor(
    @InjectModel(Plan.name) private readonly planModel: Model<Plan>,
    @InjectModel(Company.name) private readonly companyModel: Model<Company>,
  ) {}

  async create(dto: CreatePlanDto): Promise<Plan> {
    const code = dto.code ?? this.slugify(dto.name);
    if (!code) {
      throw new ConflictException(
        'Could not derive a plan code from the name. Please provide a "code" explicitly.',
      );
    }

    const existing = await this.planModel.findOne({ code }).exec();
    if (existing) {
      throw new ConflictException(
        dto.code
          ? `Plan with code "${code}" already exists.`
          : `Auto-generated code "${code}" (from name) already exists. Provide a different name or a custom "code".`,
      );
    }

    // Only one default at a time
    if (dto.isDefault === true) {
      await this.planModel
        .updateMany({ isDefault: true }, { isDefault: false })
        .exec();
    }

    const plan = new this.planModel({
      ...dto,
      code,
      limits: this.mergeLimits(DEFAULT_PLAN_LIMITS, dto.limits),
      features: this.normalizeFeatures(dto.features),
    });

    try {
      return await plan.save();
    } catch (err: any) {
      if (err?.code === 11000 && err?.keyPattern?.code) {
        throw new ConflictException(`Plan with code "${code}" already exists.`);
      }
      throw err;
    }
  }

  /** Active plans only — for create-company dropdown + admin upgrade views */
  async findAllActive(): Promise<Plan[]> {
    return this.planModel.find({ isActive: true }).sort({ name: 1 }).exec();
  }

  /** Superadmin list, includes inactive, supports ?isActive & ?search */
  async findAll(query: ListPlansQueryDto): Promise<Plan[]> {
    const filter: Record<string, any> = {};
    if (query.isActive !== undefined) {
      filter.isActive = query.isActive;
    }
    if (query.search) {
      const rx = new RegExp(this.escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { code: rx }];
    }
    return this.planModel.find(filter).sort({ name: 1 }).exec();
  }

  async findById(id: string): Promise<Plan | null> {
    if (!isValidObjectId(id)) return null;
    return this.planModel.findById(id).exec();
  }

  async findByIdOrThrow(id: string): Promise<Plan> {
    const plan = await this.findById(id);
    if (!plan) throw new NotFoundException('Plan not found');
    return plan;
  }

  async update(id: string, dto: UpdatePlanDto): Promise<Plan> {
    const current = await this.findByIdOrThrow(id);

    if (dto.code && dto.code !== current.code) {
      const conflict = await this.planModel
        .findOne({ code: dto.code, _id: { $ne: current._id } })
        .exec();
      if (conflict) {
        throw new ConflictException(`Plan with code "${dto.code}" already exists.`);
      }
    }

    if (dto.isDefault === true) {
      await this.planModel
        .updateMany(
          { isDefault: true, _id: { $ne: current._id } },
          { isDefault: false },
        )
        .exec();
    }

    const update: Record<string, any> = {};
    const { limits, features, ...rest } = dto;
    Object.assign(update, rest);

    if (limits) {
      update.limits = this.mergeLimits(current.limits, limits);
    }
    if (features !== undefined) {
      update.features = this.normalizeFeatures(features);
    }

    const updated = await this.planModel
      .findByIdAndUpdate(id, update, { new: true })
      .exec();
    return updated!;
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const plan = await this.findByIdOrThrow(id);

    const companyCount = await this.companyModel
      .countDocuments({ planId: plan._id } as any)
      .exec();

    if (companyCount > 0) {
      throw new ConflictException(
        `Cannot delete plan: ${companyCount} company(ies) are currently using it. ` +
          `Deactivate it instead: PATCH /plans/${id} { "isActive": false }.`,
      );
    }

    await this.planModel.findByIdAndDelete(id).exec();
    return { deleted: true };
  }

  // -------- helpers --------

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30);
  }

  private mergeLimits(
    base: PlanLimits | undefined,
    incoming?: Partial<PlanLimits>,
  ): PlanLimits {
    const b = base ?? DEFAULT_PLAN_LIMITS;
    return {
      maxUsers: incoming?.maxUsers ?? b.maxUsers,
      maxCandidates: incoming?.maxCandidates ?? b.maxCandidates,
      maxJobs: incoming?.maxJobs ?? b.maxJobs,
      maxPartners: incoming?.maxPartners ?? b.maxPartners,
      maxAssignments: incoming?.maxAssignments ?? b.maxAssignments,
    };
  }

  private normalizeFeatures(
    features?: Record<string, any>,
  ): Record<string, boolean> {
    if (!features) return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(features)) {
      out[k] = Boolean(v);
    }
    return out;
  }

  private escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}