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
    return this.assignmentsService.create(this.getCompanyId(req), dto);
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
    const filters: any = {};
    if (candidateId) filters.candidateId = candidateId;
    if (jobId) filters.jobId = jobId;
    if (currentStage) filters.currentStage = currentStage;
    if (partnerId) filters.partnerId = partnerId;
    return this.assignmentsService.findAll(this.getCompanyId(req), filters);
  }

  @Get(':id')
  @Roles('admin', 'director', 'agent')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.assignmentsService.findOne(id, this.getCompanyId(req));
  }

  @Patch(':id/stage')
  @Roles('admin', 'director', 'agent')
  updateStage(@Req() req: any, @Param('id') id: string, @Body() stageDto: UpdateStageDto) {
    return this.assignmentsService.updateStage(id, this.getCompanyId(req), stageDto);
  }

  @Patch(':id')
  @Roles('admin', 'director')
  updateAssignment(
    @Req() req: any,
    @Param('id') id: string,
    @Body() updates: UpdateAssignmentDto,
  ) {
    return this.assignmentsService.updateAssignment(id, this.getCompanyId(req), updates);
  }

  @Delete(':id')
  @Roles('admin', 'director')
  delete(@Req() req: any, @Param('id') id: string) {
    return this.assignmentsService.delete(id, this.getCompanyId(req));
  }
}