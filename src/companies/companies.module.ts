import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { Company, CompanySchema } from './company.schema';
import { User, UserSchema } from '../users/schema/user.schema';
import { Candidate, CandidateSchema } from '../candidates/schemas/candidate.schema';
import { Job, JobSchema } from '../jobs/schemas/job.schema';
import { LocalPartner, LocalPartnerSchema } from '../partners/schemas/local-partner.schema';
import { Assignment, AssignmentSchema } from '../assignments/schemas/assignment.schema';
import { StageTemplate, StageTemplateSchema } from '../stage-templates/schemas/stage-template.schema';
import { Invoice, InvoiceSchema } from '../billing/schemas/invoice.schema';
import { PlansModule } from '../plans/plans.module';
import { UsersModule } from '../users/users.module';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Company.name, schema: CompanySchema },
      { name: User.name, schema: UserSchema },
      { name: Candidate.name, schema: CandidateSchema },
      { name: Job.name, schema: JobSchema },
      { name: LocalPartner.name, schema: LocalPartnerSchema },
      { name: Assignment.name, schema: AssignmentSchema },
      { name: StageTemplate.name, schema: StageTemplateSchema },
      { name: Invoice.name, schema: InvoiceSchema },
    ]),
    PlansModule,
    UsersModule,
    BillingModule,
  ],
  controllers: [CompaniesController],
  providers: [CompaniesService],
  exports: [CompaniesService],
})
export class CompaniesModule {}