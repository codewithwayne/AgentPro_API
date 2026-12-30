import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Company, CompanySchema } from '../companies/company.schema';
import { Invoice, InvoiceSchema } from '../billing/schemas/invoice.schema';
import { User, UserSchema } from '../users/schema/user.schema';
import { SystemSettingsModule } from '../system-settings/system-settings.module';
import { BillingModule } from '../billing/billing.module';
import { LifecycleService } from './lifecycle.service';
import { LifecycleController } from './lifecycle.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Company.name, schema: CompanySchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: User.name, schema: UserSchema },
    ]),
    SystemSettingsModule,
    BillingModule,
  ],
  controllers: [LifecycleController],
  providers: [LifecycleService],
  exports: [LifecycleService],
})
export class LifecycleModule {}