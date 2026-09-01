import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { StageTemplate } from './schemas/stage-template.schema';

export const DEFAULT_TEMPLATE_KEY = 'domestic';

const SEED_TEMPLATES: Array<Partial<StageTemplate> & { key: string }> = [
  {
    key: 'overseas',
    name: 'Overseas Deployment',
    description:
      'Full overseas pipeline including medical checks and visa processing.',
    stages: ['screening', 'medical', 'interview', 'visa', 'offer', 'placed'],
    isDefault: false,
    isCustom: false,
    sortOrder: 10,
  },
  {
    key: 'domestic',
    name: 'Domestic Hiring',
    description:
      'Standard local pipeline covering screening, interview, offer and placement.',
    stages: ['screening', 'interview', 'offer', 'placed'],
    isDefault: true,
    isCustom: false,
    sortOrder: 20,
  },
  {
    key: 'office',
    name: 'Office Role',
    description:
      'Office pipeline with an additional skills test before the interview.',
    stages: ['screening', 'test', 'interview', 'offer', 'placed'],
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
    isDefault: false,
    isCustom: true,
    sortOrder: 40,
  },
];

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

  /**
   * Idempotent: inserts any missing built-in templates, leaves existing
   * ones untouched so manual edits are preserved.
   */
  async seedDefaults(): Promise<void> {
    try {
      for (const tpl of SEED_TEMPLATES) {
        const { key, ...rest } = tpl;
        await this.stageTemplateModel.updateOne(
          { key },
          { $setOnInsert: { key, ...rest } },
          { upsert: true },
        );
      }
      this.logger.log(`Seeded ${SEED_TEMPLATES.length} default stage templates`);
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
    if (!tpl) {
      throw new NotFoundException(`Stage template '${key}' not found`);
    }
    return tpl;
  }

  async getDefault(): Promise<StageTemplate> {
    const tpl = await this.stageTemplateModel.findOne({ isDefault: true }).exec();
    if (!tpl) {
      // Fall back to a known-good template if the default flag was ever
      // cleared by a manual edit — keeps the system deterministic.
      const fallback = await this.stageTemplateModel
        .findOne({ key: DEFAULT_TEMPLATE_KEY })
        .exec();
      if (!fallback) {
        throw new InternalServerErrorException(
          'No default stage template is configured',
        );
      }
      return fallback;
    }
    return tpl;
  }
}
