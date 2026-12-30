import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { Job, JobSchema } from './schemas/job.schema';
import { LocalPartner, LocalPartnerSchema } from '../partners/schemas/local-partner.schema';
import { OverseasPartner, OverseasPartnerSchema } from '../partners/schemas/overseas-partner.schema';
import { Assignment, AssignmentSchema } from '../assignments/schemas/assignment.schema';
import { StageTemplatesModule } from '../stage-templates/stage-templates.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Job.name, schema: JobSchema },
      { name: LocalPartner.name, schema: LocalPartnerSchema },
      { name: OverseasPartner.name, schema: OverseasPartnerSchema },
      { name: Assignment.name, schema: AssignmentSchema },
    ]),
    StageTemplatesModule,
  ],
  controllers: [JobsController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}