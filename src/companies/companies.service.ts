import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Company, DEFAULT_COMPANY_SETTINGS } from './company.schema';
import { User } from '../users/schema/user.schema';
import { Candidate } from '../candidates/schemas/candidate.schema';
import { Job } from '../jobs/schemas/job.schema';
import { LocalPartner } from '../partners/schemas/local-partner.schema';
import { Assignment } from '../assignments/schemas/assignment.schema';
import { StageTemplate } from '../stage-templates/schemas/stage-template.schema';
import { Invoice } from '../billing/schemas/invoice.schema';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { UpdateCompanyPlanDto } from './dto/update-company-plan.dto';
import { UpdateCompanyStatusDto } from './dto/update-company-status.dto';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto';
import { ListCompaniesQueryDto } from './dto/list-companies-query.dto';
import { PlansService } from '../plans/plans.service';
import { UsersService } from '../users/users.service';
import { InviteUserDto } from '../users/dto/invite-user.dto';
import { AuthTokensService } from '../auth-tokens/auth-tokens.service';
import { BillingService } from '../billing/billing.service';
import { StorageService } from '../storage/storage.service';

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

@Injectable()
export class CompaniesService {
  constructor(
    @InjectModel(Company.name) private companyModel: Model<Company>,
    @InjectModel(User.name) private userModel: Model<User>,
    @InjectModel(Candidate.name) private candidateModel: Model<Candidate>,
    @InjectModel(Job.name) private jobModel: Model<Job>,
    @InjectModel(LocalPartner.name) private partnerModel: Model<LocalPartner>,
    @InjectModel(Assignment.name) private assignmentModel: Model<Assignment>,
    @InjectModel(StageTemplate.name) private stageTemplateModel: Model<StageTemplate>,
    @InjectModel(Invoice.name) private invoiceModel: Model<Invoice>,
    private plansService: PlansService,
    private usersService: UsersService,
    private authTokensService: AuthTokensService,
    private billingService: BillingService,
    private storageService: StorageService,
  ) {}

  async create(dto: CreateCompanyDto, issuedBy?: string) {
    const plan = await this.plansService.findByIdOrThrow(dto.planId);
    if (!plan.isActive) {
      throw new BadRequestException('Cannot create company on an inactive plan');
    }
    if (plan.limits.maxUsers < 1) {
      throw new BadRequestException('Plan must allow at least 1 user');
    }

    const companyCode = await this.generateUniqueCompanyCode();
    const now = new Date();
    const useTrial = dto.startWithTrial !== false && plan.trialDays > 0;
    const cycleDays = plan.billingCycle === 'yearly' ? 365 : 30;
    const trialEndsAt = useTrial ? addDays(now, plan.trialDays) : null;
    const endDate = useTrial ? trialEndsAt! : addDays(now, cycleDays);

    let company: Company;
    try {
      company = await this.companyModel.create({
        name: dto.name,
        companyCode,
        contactPerson: dto.contactPerson,
        phone: dto.phone,
        email: dto.email.toLowerCase(),
        address: dto.address,
        planId: plan._id,
        status: useTrial ? 'trial' : 'active',
        startDate: now,
        endDate,
        trialEndsAt,
        settings: DEFAULT_COMPANY_SETTINGS,
      });
    } catch (err: any) {
      if (err?.code === 11000) {
        throw new ConflictException('Company code collision, please retry.');
      }
      throw err;
    }

    let createdUserId: Types.ObjectId | null = null;
    try {
      const { user, inviteLink, emailSent } = await this.usersService.createInvited({
        companyId: company._id as Types.ObjectId,
        name: dto.adminName,
        email: dto.adminEmail,
        phone: dto.adminPhone,
        role: 'admin',
      });
      createdUserId = user._id as Types.ObjectId;

      let initialInvoice: Invoice | null = null;
      if (dto.issueInitialInvoice) {
        if (!issuedBy) {
          throw new BadRequestException(
            'issueInitialInvoice requires an authenticated superadmin',
          );
        }
        initialInvoice = await this.billingService.createInvoice(
          {
            companyId: company._id.toString(),
            notes: 'Initial subscription invoice',
          },
          issuedBy,
        );
      }

      return {
        company,
        plan,
        firstAdmin: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          status: user.status,
        },
        inviteLink,
        emailSent,
        ...(initialInvoice ? { initialInvoice } : {}),
      };
    } catch (err) {
      if (createdUserId) {
        await this.authTokensService.deleteForUsers([createdUserId]);
        await this.userModel.deleteOne({ _id: createdUserId }).exec();
      }
      await this.companyModel.deleteOne({ _id: company._id }).exec();
      throw err;
    }
  }

  async findAll(query: ListCompaniesQueryDto) {
    const filter: Record<string, any> = {};
    if (query.status) filter.status = query.status;
    if (query.planId && isValidObjectId(query.planId)) {
      filter.planId = new Types.ObjectId(query.planId);
    }
    if (query.search) {
      const rx = new RegExp(this.escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { companyCode: rx }, { email: rx }];
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const sortOrder = query.order === 'asc' ? 1 : -1;
    const sortField = query.sort ?? 'createdAt';

    const [items, total] = await Promise.all([
      this.companyModel
        .find(filter)
        .populate('planId', 'name code price currency billingCycle trialDays limits isActive')
        .sort({ [sortField]: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.companyModel.countDocuments(filter).exec(),
    ]);

    const ids = items.map((c) => c._id as Types.ObjectId);
    const userCounts = await this.userModel
      .aggregate([
        { $match: { companyId: { $in: ids } } },
        { $group: { _id: '$companyId', count: { $sum: 1 } } },
      ])
      .exec();
    const userCountMap = new Map<string, number>(
      userCounts.map((u: any) => [String(u._id), u.count]),
    );

    const shaped = items.map((c: any) => {
      const obj = c.toObject();
      obj.plan = obj.planId;
      delete obj.planId;
      obj.userCount = userCountMap.get(String(c._id)) ?? 0;
      return obj;
    });

    return {
      items: shaped,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<Company | null> {
    if (!isValidObjectId(id)) return null;
    return this.companyModel.findById(id).exec();
  }

  async findByIdOrThrow(id: string): Promise<Company> {
    const c = await this.findOne(id);
    if (!c) throw new NotFoundException('Company not found');
    return c;
  }

  async findByCode(companyCode: string): Promise<Company | null> {
    return this.companyModel.findOne({ companyCode }).exec();
  }

  async findByIdWithDetail(id: string) {
    const company = await this.findByIdOrThrow(id);
    const plan = await this.plansService.findById(company.planId.toString());
    const usage = await this.getUsageCounts(company._id as Types.ObjectId);
    return { ...company.toObject(), plan, usage };
  }

  async getMe(companyId: string) {
    return this.findByIdWithDetail(companyId);
  }

  async update(id: string, dto: UpdateCompanyDto) {
    await this.findByIdOrThrow(id);
    const update: Record<string, any> = { ...dto };
    if (update.email) update.email = update.email.toLowerCase();
    return this.companyModel.findByIdAndUpdate(id, update, { new: true }).exec();
  }

  async updatePlan(id: string, dto: UpdateCompanyPlanDto) {
    const company = await this.findByIdOrThrow(id);
    const plan = await this.plansService.findByIdOrThrow(dto.planId);
    if (!plan.isActive) {
      throw new BadRequestException('Cannot switch to an inactive plan');
    }
    const now = new Date();
    const cycleDays = plan.billingCycle === 'yearly' ? 365 : 30;
    const endDate =
      company.endDate && company.endDate > now ? company.endDate : addDays(now, cycleDays);
    const newStatus = ['trial', 'past_due', 'active'].includes(company.status)
      ? 'active'
      : company.status;
    return this.companyModel
      .findByIdAndUpdate(id, { planId: plan._id, endDate, status: newStatus }, { new: true })
      .exec();
  }

  async updateStatus(id: string, dto: UpdateCompanyStatusDto) {
    const company = await this.findByIdOrThrow(id);
    const now = new Date();
    const update: Record<string, any> = { status: dto.status };
    if (dto.status === 'suspended') {
      update.suspendedAt = now;
      update.suspendedReason = dto.reason ?? null;
    } else if (dto.status === 'archived') {
      update.archivedAt = now;
      update.archiveReason = dto.reason ?? null;
    } else if (dto.status === 'active') {
      update.suspendedAt = null;
      update.suspendedReason = null;
      update.archivedAt = null;
      update.archiveReason = null;
      if (company.endDate <= now) {
        const plan = await this.plansService.findById(company.planId.toString());
        const cycleDays = plan?.billingCycle === 'yearly' ? 365 : 30;
        update.endDate = addDays(now, cycleDays);
        update.status = 'active';
      }
    }
    return this.companyModel.findByIdAndUpdate(id, update, { new: true }).exec();
  }

  async updateSettings(id: string, dto: UpdateCompanySettingsDto) {
    await this.findByIdOrThrow(id);
    const update: Record<string, any> = {};
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined) update[`settings.${k}`] = v;
    }
    if (!Object.keys(update).length) return this.findByIdOrThrow(id);
    return this.companyModel.findByIdAndUpdate(id, { $set: update }, { new: true }).exec();
  }

  async uploadCompanyLogo(companyId: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file provided');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/gif'];
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException('Logo must be an image (JPEG, PNG, WEBP, SVG, GIF)');
    }
    if (file.size > 2 * 1024 * 1024) {
      throw new BadRequestException('Logo must be 2MB or smaller');
    }
    const company = await this.findByIdOrThrow(companyId);
    const oldLogo = (company as any).settings?.logoUrl;
    const saved = await this.storageService.saveFile(file, 'companies/logos');
    const dominant = await this.storageService.extractDominantColor(file.buffer);
    const update: Record<string, any> = { 'settings.logoUrl': saved.url };
    if (dominant) update['settings.primaryColor'] = dominant;
    const updated = await this.companyModel
      .findByIdAndUpdate(company._id, { $set: update }, { new: true })
      .exec();
    if (oldLogo && oldLogo !== saved.url) {
      await this.storageService.deleteByUrl(oldLogo);
    }
    return {
      logoUrl: saved.url,
      primaryColor: dominant || (company as any).settings?.primaryColor || null,
      company: updated,
    };
  }

  async inviteUserToCompany(companyId: string, dto: InviteUserDto) {
    const company = await this.findByIdOrThrow(companyId);
    const plan = await this.plansService.findByIdOrThrow(company.planId.toString());
    const activeAndInvited = await this.userModel
      .countDocuments({ companyId: company._id, status: { $in: ['active', 'invited'] } })
      .exec();
    if (activeAndInvited >= plan.limits.maxUsers) {
      throw new ConflictException(
        `Plan limit reached (${activeAndInvited}/${plan.limits.maxUsers} users). Upgrade the plan to add more.`,
      );
    }
    const { user, inviteLink, emailSent } = await this.usersService.createInvited({
      companyId: company._id as Types.ObjectId,
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      role: dto.role,
    });
    return {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
      },
      inviteLink,
      emailSent,
    };
  }

  async remove(id: string, confirmName: string) {
    const company = await this.findByIdOrThrow(id);
    if (company.name !== confirmName) {
      throw new BadRequestException('Company name does not match confirmation');
    }
    const userIds = await this.userModel.distinct('_id', { companyId: company._id }).exec();
    await Promise.all([
      this.authTokensService.deleteForUsers(userIds as any[]),
      this.userModel.deleteMany({ companyId: company._id }).exec(),
      this.candidateModel.deleteMany({ companyId: company._id }).exec(),
      this.jobModel.deleteMany({ companyId: company._id }).exec(),
      this.partnerModel.deleteMany({ companyId: company._id }).exec(),
      this.assignmentModel.deleteMany({ companyId: company._id }).exec(),
      this.stageTemplateModel.deleteMany({ companyId: company._id }).exec(),
    ]);
    await this.companyModel.deleteOne({ _id: company._id }).exec();
    return { deleted: true };
  }

  async getUsageCounts(companyId: Types.ObjectId) {
    const [users, candidates, jobs, partners, assignments, stageTemplates, openInvoices] =
      await Promise.all([
        this.userModel.countDocuments({ companyId }).exec(),
        this.candidateModel.countDocuments({ companyId }).exec(),
        this.jobModel.countDocuments({ companyId }).exec(),
        this.partnerModel.countDocuments({ companyId }).exec(),
        this.assignmentModel.countDocuments({ companyId }).exec(),
        this.stageTemplateModel.countDocuments({ companyId }).exec(),
        this.invoiceModel
          .countDocuments({ companyId, status: { $in: ['open', 'overdue'] } })
          .exec(),
      ]);
    return { users, candidates, jobs, partners, assignments, stageTemplates, openInvoices };
  }

  private async generateUniqueCompanyCode(): Promise<string> {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let attempt = 0; attempt < 20; attempt++) {
      const l1 = letters[Math.floor(Math.random() * 26)];
      const l2 = letters[Math.floor(Math.random() * 26)];
      const numbers = Math.floor(100 + Math.random() * 900);
      const code = `${l1}${l2}-${numbers}`;
      const exists = await this.companyModel.exists({ companyCode: code });
      if (!exists) return code;
    }
    throw new InternalServerErrorException('Could not generate a unique company code');
  }

  private escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}