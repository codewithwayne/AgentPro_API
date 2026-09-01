import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CompaniesModule } from './companies/companies.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { PartnersModule } from './partners/partners.module';
import { CandidatesModule } from './candidates/candidates.module';
import { JobsModule } from './jobs/jobs.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { MailModule } from './mail/mail.module';
import { StageTemplatesModule } from './stage-templates/stage-templates.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => {
        const uri = config.get<string>('MONGODB_URI');
        // Log the URI without the password
        const maskedUri = uri?.replace(/:([^@]+)@/, ':****@');
        console.log(`🔄 Attempting MongoDB connection with URI: ${maskedUri}`);

        return {
          uri,
          serverSelectionTimeoutMS: 30000,    // Wait 30s for server selection
          connectTimeoutMS: 30000,            // 30s to establish initial connection
          socketTimeoutMS: 45000,             // 45s for operations
          // Optional: force IPv4 if IPv6 issues (common on some networks)
          family: 4,
        };
      },
      inject: [ConfigService],
    }),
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