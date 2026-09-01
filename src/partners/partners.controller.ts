import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { PartnersService } from './partners.service';
import { CreateLocalPartnerDto } from './dto/create-local-partner.dto';
import { CreateOverseasPartnerDto } from './dto/create-overseas-partner.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CandidatesService } from '../candidates/candidates.service';

@Controller('partners')
@UseGuards(JwtAuthGuard, RolesGuard)  // Add RolesGuard here
export class PartnersController {
  constructor(private readonly partnersService: PartnersService,
  private readonly candidatesService: CandidatesService,
  ) {}

  private getCompanyId(req: any): Types.ObjectId {
    const user = req.user;
    if (!user || !user.companyId) {
      throw new BadRequestException('Company ID not found in token');
    }
    return new Types.ObjectId(user.companyId);
  }

  // ========== LOCAL PARTNERS ==========
  @Post('local')
  @Roles('admin', 'director')
  createLocal(@Req() req: any, @Body() dto: CreateLocalPartnerDto) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.createLocal(companyId, dto);
  }

  @Get('local')
  @Roles('admin', 'director', 'agent')
  findAllLocal(@Req() req: any) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.findAllLocal(companyId);
  }

  @Get('local/:id')
  @Roles('admin', 'director', 'agent')
  findOneLocal(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.findOneLocal(id, companyId);
  }

  @Patch('local/:id')
  @Roles('admin', 'director')
  updateLocal(@Req() req: any, @Param('id') id: string, @Body() updates: Partial<CreateLocalPartnerDto>) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.updateLocal(id, companyId, updates);
  }

  @Delete('local/:id')
  @Roles('admin', 'director')
  deleteLocal(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.deleteLocal(id, companyId);
  }

  // ========== OVERSEAS PARTNERS ==========
  @Post('overseas')
  @Roles('admin', 'director')
  createOverseas(@Req() req: any, @Body() dto: CreateOverseasPartnerDto) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.createOverseas(companyId, dto);
  }

  @Get('overseas')
  @Roles('admin', 'director', 'agent')
  findAllOverseas(@Req() req: any) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.findAllOverseas(companyId);
  }

  @Get('overseas/:id')
  @Roles('admin', 'director', 'agent')
  findOneOverseas(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.findOneOverseas(id, companyId);
  }

  @Patch('overseas/:id')
  @Roles('admin', 'director')
  updateOverseas(@Req() req: any, @Param('id') id: string, @Body() updates: Partial<CreateOverseasPartnerDto>) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.updateOverseas(id, companyId, updates);
  }

  @Delete('overseas/:id')
  @Roles('admin', 'director')
  deleteOverseas(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.partnersService.deleteOverseas(id, companyId);
  }

  // Inside PartnersController class

@Post('convert-from-candidate')
@Roles('admin', 'director', 'agent')
async convertTemporaryPartner(
  @Req() req: any,
  @Body() body: { candidateId: string; partnerData: CreateLocalPartnerDto },
) {
  const companyId = this.getCompanyId(req);
  const { candidateId, partnerData } = body;

  // Fetch candidate
  const candidate = await this.candidatesService.findOne(candidateId, companyId);
  if (!candidate.referredByPartnerName) {
    throw new BadRequestException('Candidate does not have a temporary partner name');
  }

  // Create the new partner
  const newPartner = await this.createLocal(companyId, partnerData);

  // Update candidate: link to new partner, clear temporary name
  await this.candidatesService.updateReferralLink(candidateId, companyId, newPartner._id);

  return {
    message: 'Partner created and candidate linked successfully',
    partner: newPartner,
    candidate: await this.candidatesService.findOne(candidateId, companyId),
  };
}
}