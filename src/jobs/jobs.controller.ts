import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards, Req, Query, BadRequestException } from '@nestjs/common';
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

  @Post()
  @Roles('admin', 'director')
  create(@Req() req: any, @Body() dto: CreateJobDto) {
    const companyId = this.getCompanyId(req);
    return this.jobsService.create(companyId, dto);
  }

  @Get()
  @Roles('admin', 'director', 'agent')
  findAll(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('location') location?: string,
    @Query('linkedPartnerId') linkedPartnerId?: string,
  ) {
    const companyId = this.getCompanyId(req);
    const filters: any = {};
    if (status) filters.status = status;
    if (location) filters.location = location;
    if (linkedPartnerId) filters.linkedPartnerId = linkedPartnerId;
    return this.jobsService.findAll(companyId, filters);
  }

  @Get(':id')
  @Roles('admin', 'director', 'agent')
  findOne(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.jobsService.findOne(id, companyId);
  }

  @Patch(':id')
  @Roles('admin', 'director')
  update(@Req() req: any, @Param('id') id: string, @Body() updates: UpdateJobDto) {
    const companyId = this.getCompanyId(req);
    return this.jobsService.update(id, companyId, updates);
  }

  @Delete(':id')
  @Roles('admin', 'director')
  delete(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.jobsService.delete(id, companyId);
  }

  // Optional: endpoint to preview cost calculation without saving
  @Post('preview-costs')
  @Roles('admin', 'director')
  previewCosts(@Body() body: { costComponents: any[] }) {
    return this.jobsService.previewCosts(body.costComponents);
  }
}