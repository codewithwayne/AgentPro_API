import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { StageTemplatesService } from './stage-templates.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CreateStageTemplateDto } from './dto/create-stage-template.dto';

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
        _id: (t as any)._id,
        key: t.key,
        name: t.name,
        description: t.description,
        stages: t.stages,
        documentRequirements: t.documentRequirements || [],
        isDefault: t.isDefault,
        isCustom: t.isCustom,
        sortOrder: t.sortOrder,
      })),
    };
  }

  @Post()
  @Roles('admin', 'director')
  create(@Body() dto: CreateStageTemplateDto) {
    return this.stageTemplatesService.create(dto);
  }
}