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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Types } from 'mongoose';
import { CandidatesService } from './candidates.service';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { UpdateCandidateDto } from './dto/update-candidate.dto';
import { UpdateCandidateStatusDto } from './dto/update-candidate-status.dto';
import { UpdateDocumentStatusDto } from './dto/update-document-status.dto';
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
  @Roles('admin', 'director', 'agent')
  create(@Req() req: any, @Body() dto: CreateCandidateDto) {
    return this.candidatesService.create(this.getCompanyId(req), dto);
  }

  @Get()
  @Roles('admin', 'director', 'agent')
  findAll(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('skills') skills?: string,
    @Query('partnerId') partnerId?: string,
  ) {
    const filters: any = {};
    if (status) filters.status = status;
    if (skills) filters.skills = skills.split(',');
    if (partnerId) filters.partnerId = partnerId;
    return this.candidatesService.findAll(this.getCompanyId(req), filters);
  }

  @Get(':id')
  @Roles('admin', 'director', 'agent')
  findOne(@Req() req: any, @Param('id') id: string) {
    return this.candidatesService.findOne(id, this.getCompanyId(req));
  }

  @Patch(':id')
  @Roles('admin', 'director', 'agent')
  update(@Req() req: any, @Param('id') id: string, @Body() updates: UpdateCandidateDto) {
    return this.candidatesService.update(id, this.getCompanyId(req), updates);
  }

  @Patch(':id/status')
  @Roles('admin', 'director', 'agent')
  updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCandidateStatusDto,
  ) {
    return this.candidatesService.updateStatus(id, this.getCompanyId(req), dto.status);
  }

  @Post(':id/photo')
  @Roles('admin', 'director', 'agent')
  @UseInterceptors(FileInterceptor('file'))
  uploadPhoto(
    @Req() req: any,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.candidatesService.uploadPhoto(id, this.getCompanyId(req), file);
  }

  @Post(':id/documents')
  @Roles('admin', 'director', 'agent')
  @UseInterceptors(FileInterceptor('file'))
  uploadDocument(
    @Req() req: any,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('name') name?: string,
    @Body('type') type?: string,
    @Body('stage') stage?: string,
  ) {
    return this.candidatesService.addDocument(
      id,
      this.getCompanyId(req),
      file,
      name,
      type,
      stage,
    );
  }

  @Patch(':id/documents/:documentId')
  @Roles('admin', 'director', 'agent')
  updateDocumentStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Body() dto: UpdateDocumentStatusDto,
  ) {
    return this.candidatesService.updateDocumentStatus(
      id,
      this.getCompanyId(req),
      documentId,
      dto.status,
    );
  }

  @Delete(':id/documents/:documentId')
  @Roles('admin', 'director', 'agent')
  deleteDocument(
    @Req() req: any,
    @Param('id') id: string,
    @Param('documentId') documentId: string,
  ) {
    return this.candidatesService.deleteDocument(
      id,
      this.getCompanyId(req),
      documentId,
    );
  }

  @Delete(':id')
  @Roles('admin', 'director', 'agent')
  delete(@Req() req: any, @Param('id') id: string) {
    return this.candidatesService.delete(id, this.getCompanyId(req));
  }
}