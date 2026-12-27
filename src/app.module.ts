import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { CompaniesModule } from './companies/companies.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { PartnersModule } from './partners/partners.module';
import { CandidatesModule } from './candidates/candidates.module';
import { JobsModule } from './jobs/jobs.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { MailModule } from './mail/mail.module';
import { StageTemplatesModule } from './stage-templates/stage-templates.module';
import { AuthTokensModule } from './auth-tokens/auth-tokens.module';
import { SystemSettingsModule } from './system-settings/system-settings.module';
import { PlansModule } from './plans/plans.module';
import { BillingModule } from './billing/billing.module';
import { LifecycleModule } from './lifecycle/lifecycle.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    // Global default — only applied where @UseGuards(ThrottlerGuard) is set.
    // AuthController uses it; all other controllers are JWT-protected already.
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000, // ms — 1 minute window (v6 of @nestjs/throttler)
        limit: 20, // 20 requests per window
      },
    ]),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => {
        const uri = config.get<string>('MONGODB_URI');
        const maskedUri = uri?.replace(/:([^@]+)@/, ':****@');
        console.log(`🔄 Attempting MongoDB connection with URI: ${maskedUri}`);

        return {
          uri,
          serverSelectionTimeoutMS: 30000,
          connectTimeoutMS: 30000,
          socketTimeoutMS: 45000,
          family: 4,
        };
      },
      inject: [ConfigService],
    }),
    AuthTokensModule,
    SystemSettingsModule,
    PlansModule,
    BillingModule,
    LifecycleModule,
    CompaniesModule,
    AuthModule,
    UsersModule,
    PartnersModule,
    CandidatesModule,
    JobsModule,
    AssignmentsModule,
    MailModule,
    StageTemplatesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}