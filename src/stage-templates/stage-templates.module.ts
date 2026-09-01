import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { StageTemplate, StageTemplateSchema } from './schemas/stage-template.schema';
import { StageTemplatesService } from './stage-templates.service';
import { StageTemplatesController } from './stage-templates.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StageTemplate.name, schema: StageTemplateSchema },
    ]),
  ],
  controllers: [StageTemplatesController],
  providers: [StageTemplatesService],
  exports: [StageTemplatesService],
})
export class StageTemplatesModule {}
