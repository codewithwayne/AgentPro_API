import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { JobsService } from './jobs.service';
import { CreateJobDto } from './dto/create-job.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('jobs')
@UseGuards(JwtAuthGuard, RolesGuard)
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  private getCompanyId(req: any): Types.ObjectId {
    const user = req.user;
    if (!user || !user.companyId) {
      throw new BadRequestException('Company ID not found in token');
    }
    return new Types.ObjectId(user.companyId);
  }

  @Get('countries')
  @Roles('admin', 'director', 'agent')
  getCountries() {
    return { countries: this.jobsService.getCountries() };
  }

  @Post()
  @Roles('admin', 'director')
  create(@Req() req: any, @Body() dto: CreateJobDto) {
    return this.jobsService.create(this.getCompanyId(req), dto);
  }

  @Get()
  @Roles('admin', 'director', 'agent')
  findAll(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('location') location?: string,
    @Query('partnerId') partnerId?: string,
    @Query('linkedPartnerId') linkedPartnerId?: string,
  ) {
    const filters: any = {};
    if (status) filters.status = status;
    if (location) filters.location = location;
    if (partnerId) filters.partnerId = partnerId;
    if (linkedPartnerId) filters.linkedPartnerId = linkedPartnerId;
    return this.jobsService.findAll(this.getCompanyId(req), filters);
  }

  @Get(':id')
  @Roles('admin', 'director', 'agent')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.jobsService.findOne(id, this.getCompanyId(req));
  }

  @Patch(':id/costs')
  @Roles('admin', 'director')
  updateCosts(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    dto: {
      serviceCharge?: number;
      markupType?: 'fixed' | 'percentage';
      markupValue?: number;
      costComponents?: any[];
    },
  ) {
    // Only cost fields may pass. Without this, any job field (even companyId) could be changed.
    const { serviceCharge, markupType, markupValue, costComponents } = dto;
    const costs = Object.fromEntries(
      Object.entries({ serviceCharge, markupType, markupValue, costComponents }).filter(
        ([, value]) => value !== undefined,
      ),
    );
    return this.jobsService.updateCosts(id, this.getCompanyId(req), costs);
  }

  @Patch(':id')
  @Roles('admin', 'director')
  update(@Req() req: any, @Param('id') id: string, @Body() updates: UpdateJobDto) {
    return this.jobsService.update(id, this.getCompanyId(req), updates);
  }

  @Delete(':id')
  @Roles('admin', 'director')
  delete(@Req() req: any, @Param('id') id: string) {
    return this.jobsService.delete(id, this.getCompanyId(req));
  }

  @Post('preview-costs')
  @Roles('admin', 'director')
  previewCosts(
    @Body()
    body: {
      costComponents?: any[];
      serviceCharge?: number;
      markupType?: 'fixed' | 'percentage';
      markupValue?: number;
    },
  ) {
    return this.jobsService.previewCosts(
      body.costComponents || [],
      body.serviceCharge || 0,
      body.markupType || 'fixed',
      body.markupValue || 0,
    );
  }
}