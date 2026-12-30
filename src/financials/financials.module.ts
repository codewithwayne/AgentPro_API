import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FinancialsController } from './financials.controller';
import { FinancialsService } from './financials.service';
import { FinancialTransaction, FinancialTransactionSchema } from './schemas/financial-transaction.schema';
import { ChargeSchema, CounterSchema, PayableSchema } from './schemas/finance.schema';
import { Assignment, AssignmentSchema } from '../assignments/schemas/assignment.schema';
import { Candidate, CandidateSchema } from '../candidates/schemas/candidate.schema';
import { Job, JobSchema } from '../jobs/schemas/job.schema';
import { LocalPartner, LocalPartnerSchema } from '../partners/schemas/local-partner.schema';
import { OverseasPartner, OverseasPartnerSchema } from '../partners/schemas/overseas-partner.schema';
// adjust this path if your company schema lives elsewhere
import { Company, CompanySchema } from '../companies/company.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FinancialTransaction.name, schema: FinancialTransactionSchema },
      { name: 'Charge', schema: ChargeSchema },
      { name: 'Payable', schema: PayableSchema },
      { name: 'FinancialCounter', schema: CounterSchema },
      { name: Assignment.name, schema: AssignmentSchema },
      { name: Candidate.name, schema: CandidateSchema },
      { name: Job.name, schema: JobSchema },
      { name: LocalPartner.name, schema: LocalPartnerSchema },
      { name: OverseasPartner.name, schema: OverseasPartnerSchema },
      { name: Company.name, schema: CompanySchema },
    ]),
  ],
  controllers: [FinancialsController],
  providers: [FinancialsService],
  exports: [FinancialsService],
})
export class FinancialsModule {}