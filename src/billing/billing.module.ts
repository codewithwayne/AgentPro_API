import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Invoice, InvoiceSchema } from './schemas/invoice.schema';
import { Payment, PaymentSchema } from './schemas/payment.schema';
import { Counter, CounterSchema } from './schemas/counter.schema';
import { Company, CompanySchema } from '../companies/company.schema';
import { Plan, PlanSchema } from '../plans/plan.schema';
import { User, UserSchema } from '../users/schema/user.schema';
import { BillingService } from './billing.service';
import { InvoicePdfService } from './invoice-pdf.service';
import { InvoicesController } from './invoices.controller';
import { PaymentsController } from './payments.controller';
import { MpesaProvider } from './providers/mpesa.provider';
import { SystemSettingsModule } from '../system-settings/system-settings.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Invoice.name, schema: InvoiceSchema },
      { name: Payment.name, schema: PaymentSchema },
      { name: Counter.name, schema: CounterSchema },
      { name: Company.name, schema: CompanySchema },
      { name: Plan.name, schema: PlanSchema },
      { name: User.name, schema: UserSchema },
    ]),
    SystemSettingsModule,
  ],
  controllers: [InvoicesController, PaymentsController],
  providers: [BillingService, InvoicePdfService, MpesaProvider],
  exports: [BillingService],
})
export class BillingModule {}