import { Controller, Get, UseGuards } from '@nestjs/common';
import { StageTemplatesService } from './stage-templates.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('stage-templates')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StageTemplatesController {
  constructor(private readonly stageTemplatesService: StageTemplatesService) {}

  @Get()
  @Roles('admin', 'director', 'agent')
  async findAll() {
    const templates = await this.stageTemplatesService.findAll();
    return {
      templates: templates.map((t) => ({
        key: t.key,
        name: t.name,
        description: t.description,
        stages: t.stages,
        isDefault: t.isDefault,
        isCustom: t.isCustom,
        sortOrder: t.sortOrder,
      })),
    };
  }
}
