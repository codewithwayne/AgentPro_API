import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { StageTemplate, StageDocumentRequirement } from './schemas/stage-template.schema';
import { CreateStageTemplateDto } from './dto/create-stage-template.dto';

export const DEFAULT_TEMPLATE_KEY = 'domestic';

const SEED_TEMPLATES: Array<
  Partial<StageTemplate> & { key: string; documentRequirements: StageDocumentRequirement[] }
> = [
  {
    key: 'overseas',
    name: 'Overseas Deployment',
    description:
      'Full overseas pipeline: screening, documentation, medical, interview, offer, visa, air ticket, deployment.',
    stages: [
      'screening',
      'documentation',
      'medical',
      'interview',
      'offer',
      'visa_processing',
      'air_ticket',
      'deployment',
      'placed',
    ],
    documentRequirements: [
      { type: 'passport', label: 'Passport copy', stage: 'screening', required: true },
      { type: 'cv', label: 'CV / Resume', stage: 'screening', required: true },
      { type: 'certificate', label: 'Academic / training certificates', stage: 'documentation', required: true },
      { type: 'medical_report', label: 'Medical report (GAMCA / approved clinic)', stage: 'medical', required: true },
      { type: 'police_clearance', label: 'Police clearance certificate', stage: 'documentation', required: false },
      { type: 'offer_letter', label: 'Offer / contract letter', stage: 'offer', required: true },
      { type: 'visa', label: 'Visa', stage: 'visa_processing', required: true },
      { type: 'air_ticket', label: 'Air ticket', stage: 'air_ticket', required: true },
      { type: 'deployment_letter', label: 'Deployment / joining letter', stage: 'deployment', required: false },
    ],
    isDefault: false,
    isCustom: false,
    sortOrder: 10,
  },
  {
    key: 'domestic',
    name: 'Local / Domestic Recruitment',
    description:
      'Standard local hiring pipeline: screening, interview, offer, placed.',
    stages: ['screening', 'interview', 'offer', 'placed'],
    documentRequirements: [
      { type: 'passport', label: 'National ID / Passport copy', stage: 'screening', required: true },
      { type: 'cv', label: 'CV / Resume', stage: 'screening', required: true },
      { type: 'certificate', label: 'Certificates', stage: 'screening', required: false },
      { type: 'offer_letter', label: 'Offer letter', stage: 'offer', required: true },
    ],
    isDefault: true,
    isCustom: false,
    sortOrder: 20,
  },
  {
    key: 'office',
    name: 'Office Role',
    description: 'Office pipeline with a skills test before the interview.',
    stages: ['screening', 'skills_test', 'interview', 'offer', 'placed'],
    documentRequirements: [
      { type: 'passport', label: 'ID copy', stage: 'screening', required: true },
      { type: 'cv', label: 'CV / Resume', stage: 'screening', required: true },
      { type: 'certificate', label: 'Certificates', stage: 'screening', required: true },
      { type: 'offer_letter', label: 'Offer letter', stage: 'offer', required: true },
    ],
    isDefault: false,
    isCustom: false,
    sortOrder: 30,
  },
  {
    key: 'custom',
    name: 'Custom Pipeline',
    description:
      'Define your own stages for this job. Use this when none of the defaults fit.',
    stages: [],
    documentRequirements: [],
    isDefault: false,
    isCustom: true,
    sortOrder: 40,
  },
];

function normalizeStages(stages: string[]): string[] {
  return Array.from(
    new Set(
      (stages || [])
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean),
    ),
  );
}

function normalizeDocumentRequirements(
  docs?: Array<{ type: string; label: string; stage?: string | null; required?: boolean }>,
): StageDocumentRequirement[] {
  if (!Array.isArray(docs)) return [];
  return docs
    .filter((d) => d && d.type && d.label)
    .map((d) => ({
      type: String(d.type).trim(),
      label: String(d.label).trim(),
      stage: d.stage ? String(d.stage).trim() : null,
      required: d.required !== false,
    }));
}

@Injectable()
export class StageTemplatesService implements OnModuleInit {
  private readonly logger = new Logger(StageTemplatesService.name);

  constructor(
    @InjectModel(StageTemplate.name)
    private readonly stageTemplateModel: Model<StageTemplate>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedDefaults();
  }

  async seedDefaults(): Promise<void> {
    try {
      for (const tpl of SEED_TEMPLATES) {
        const { key, ...rest } = tpl;
        await this.stageTemplateModel.updateOne(
          { key },
          { $setOnInsert: { key, ...rest } },
          { upsert: true },
        );
        if (!tpl.isCustom) {
          await this.stageTemplateModel.updateOne(
            { key },
            {
              $set: {
                stages: tpl.stages,
                documentRequirements: tpl.documentRequirements,
              },
            },
          );
        }
      }
      this.logger.log(`Seeded/updated ${SEED_TEMPLATES.length} default stage templates`);
    } catch (err) {
      this.logger.error('Failed to seed default stage templates', err as Error);
      throw new InternalServerErrorException('Failed to seed default stage templates');
    }
  }

  async findAll(): Promise<StageTemplate[]> {
    return this.stageTemplateModel.find().sort({ sortOrder: 1 }).exec();
  }

  async findByKey(key: string): Promise<StageTemplate> {
    const tpl = await this.stageTemplateModel.findOne({ key }).exec();
    if (!tpl) throw new NotFoundException(`Stage template '${key}' not found`);
    return tpl;
  }

  async getDefault(): Promise<StageTemplate> {
    const tpl = await this.stageTemplateModel.findOne({ isDefault: true }).exec();
    if (!tpl) {
      const fallback = await this.stageTemplateModel
        .findOne({ key: DEFAULT_TEMPLATE_KEY })
        .exec();
      if (!fallback) {
        throw new InternalServerErrorException('No default stage template is configured');
      }
      return fallback;
    }
    return tpl;
  }

  async create(dto: CreateStageTemplateDto): Promise<StageTemplate> {
    const stages = normalizeStages(dto.stages);
    if (!stages.length) {
      throw new BadRequestException('At least one non-empty stage is required');
    }
    const key = dto.key || this.slugify(dto.name);
    const existing = await this.stageTemplateModel.findOne({ key }).exec();
    if (existing) {
      throw new ConflictException(`Stage template with key "${key}" already exists`);
    }
    const maxSort = await this.stageTemplateModel
      .findOne()
      .sort({ sortOrder: -1 })
      .select('sortOrder')
      .lean()
      .exec();

    return this.stageTemplateModel.create({
      key,
      name: dto.name,
      description: dto.description || `Custom template: ${dto.name}`,
      stages,
      documentRequirements: normalizeDocumentRequirements(dto.documentRequirements),
      isDefault: false,
      isCustom: true,
      sortOrder: ((maxSort as any)?.sortOrder ?? 40) + 10,
    });
  }

  async ensureCustomTemplate(
    name: string,
    stages: string[],
    documentRequirements?: StageDocumentRequirement[],
  ): Promise<StageTemplate> {
    const normalized = normalizeStages(stages);
    if (!normalized.length) {
      throw new BadRequestException('Custom stage template must have at least one stage');
    }
    const trimmedName = name.trim();
    const docs = normalizeDocumentRequirements(documentRequirements);

    const existing = await this.stageTemplateModel
      .findOne({
        isCustom: true,
        name: { $regex: new RegExp(`^${this.escapeRegex(trimmedName)}$`, 'i') },
      })
      .exec();
    if (existing) {
      existing.stages = normalized;
      if (docs.length) existing.documentRequirements = docs;
      return existing.save();
    }

    const key = this.slugify(trimmedName);
    const keyExists = await this.stageTemplateModel.findOne({ key }).exec();
    const finalKey = keyExists ? `${key}-${Date.now().toString().slice(-4)}` : key;

    return this.stageTemplateModel.create({
      key: finalKey,
      name: trimmedName,
      description: `Custom template: ${trimmedName}`,
      stages: normalized,
      documentRequirements: docs,
      isDefault: false,
      isCustom: true,
      sortOrder: 100,
    });
  }

  private slugify(text: string): string {
    return (
      text
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'custom-template'
    );
  }

  private escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}