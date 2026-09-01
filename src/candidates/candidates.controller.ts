import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards, Req, Query, BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { CandidatesService } from './candidates.service';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { UpdateCandidateDto } from './dto/update-candidate.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('candidates')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CandidatesController {
  constructor(private readonly candidatesService: CandidatesService) {}

  private getCompanyId(req: any): Types.ObjectId {
    const user = req.user;
    if (!user || !user.companyId) {
      throw new BadRequestException('Company ID not found in token');
    }
    return new Types.ObjectId(user.companyId);
  }

  @Post()
  @Roles('admin', 'director','agent')
  create(@Req() req: any, @Body() dto: CreateCandidateDto) {
    const companyId = this.getCompanyId(req);
    return this.candidatesService.create(companyId, dto);
  }

  @Get()
  @Roles('admin', 'director', 'agent')
  findAll(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('skills') skills?: string,
    @Query('partnerId') partnerId?: string,
  ) {
    const companyId = this.getCompanyId(req);
    const filters: any = {};
    if (status) filters.status = status;
    if (skills) filters.skills = skills.split(',');
    if (partnerId) filters.partnerId = partnerId;
    return this.candidatesService.findAll(companyId, filters);
  }

  @Get(':id')
  @Roles('admin', 'director', 'agent')
  findOne(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.candidatesService.findOne(id, companyId);
  }

  @Patch(':id')
  @Roles('admin', 'director', 'agent')
  update(@Req() req: any, @Param('id') id: string, @Body() updates: UpdateCandidateDto) {
    const companyId = this.getCompanyId(req);
    return this.candidatesService.update(id, companyId, updates);
  }

  @Delete(':id')
  @Roles('admin', 'director', 'agent')
  delete(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.candidatesService.delete(id, companyId);
  }
}