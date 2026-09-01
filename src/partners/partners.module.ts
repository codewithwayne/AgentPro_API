import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PartnersController } from './partners.controller';
import { PartnersService } from './partners.service';
import { LocalPartner, LocalPartnerSchema } from './schemas/local-partner.schema';
import { OverseasPartner, OverseasPartnerSchema } from './schemas/overseas-partner.schema';
import { CandidatesModule } from '../candidates/candidates.module'; // <-- import

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LocalPartner.name, schema: LocalPartnerSchema },
      { name: OverseasPartner.name, schema: OverseasPartnerSchema },
    ]),
    CandidatesModule,
  ],
  controllers: [PartnersController],
  providers: [PartnersService],
})
export class PartnersModule {}