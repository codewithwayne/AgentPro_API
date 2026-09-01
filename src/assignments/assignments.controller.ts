import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards, Req, Query, BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { AssignmentsService } from './assignments.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateStageDto } from './dto/update-stage.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('assignments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  private getCompanyId(req: any): Types.ObjectId {
    const user = req.user;
    if (!user || !user.companyId) {
      throw new BadRequestException('Company ID not found in token');
    }
    return new Types.ObjectId(user.companyId);
  }

  @Post()
  @Roles('admin', 'director', 'agent')
  create(@Req() req: any, @Body() dto: CreateAssignmentDto) {
    const companyId = this.getCompanyId(req);
    return this.assignmentsService.create(companyId, dto);
  }

  @Get()
  @Roles('admin', 'director', 'agent')
  findAll(
    @Req() req: any,
    @Query('candidateId') candidateId?: string,
    @Query('jobId') jobId?: string,
    @Query('currentStage') currentStage?: string,
    @Query('partnerId') partnerId?: string,
  ) {
    const companyId = this.getCompanyId(req);
    const filters: any = {};
    if (candidateId) filters.candidateId = candidateId;
    if (jobId) filters.jobId = jobId;
    if (currentStage) filters.currentStage = currentStage;
    if (partnerId) filters.partnerId = partnerId;
    return this.assignmentsService.findAll(companyId, filters);
  }

  @Get(':id')
  @Roles('admin', 'director', 'agent')
  findOne(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.assignmentsService.findOne(id, companyId);
  }

  @Patch(':id/stage')
  @Roles('admin', 'director', 'agent')
  updateStage(@Req() req: any, @Param('id') id: string, @Body() stageDto: UpdateStageDto) {
    const companyId = this.getCompanyId(req);
    return this.assignmentsService.updateStage(id, companyId, stageDto);
  }

  @Patch(':id')
  @Roles('admin', 'director')
  updateAssignment(@Req() req: any, @Param('id') id: string, @Body() updates: UpdateAssignmentDto) {
    const companyId = this.getCompanyId(req);
    return this.assignmentsService.updateAssignment(id, companyId, updates);
  }

  @Delete(':id')
  @Roles('admin', 'director')
  delete(@Req() req: any, @Param('id') id: string) {
    const companyId = this.getCompanyId(req);
    return this.assignmentsService.delete(id, companyId);
  }
}
