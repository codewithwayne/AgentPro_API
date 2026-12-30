import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CompaniesService } from './companies.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtUser } from '../common/decorators/current-user.decorator';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { UpdateCompanyPlanDto } from './dto/update-company-plan.dto';
import { UpdateCompanyStatusDto } from './dto/update-company-status.dto';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto';
import { UpdateCompanyOwnSettingsDto } from './dto/update-company-own-settings.dto';
import { ListCompaniesQueryDto } from './dto/list-companies-query.dto';
import { DeleteCompanyDto } from './dto/delete-company.dto';
import { InviteUserDto } from '../users/dto/invite-user.dto';

@Controller('companies')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Post()
  @Roles('superadmin')
  create(@Body() dto: CreateCompanyDto, @CurrentUser('userId') userId: string) {
    return this.companiesService.create(dto, userId);
  }

  @Get()
  @Roles('superadmin')
  findAll(@Query() query: ListCompaniesQueryDto) {
    return this.companiesService.findAll(query);
  }

  // --- /me endpoints MUST come before /:id ---
  @Get('me')
  @Roles('admin', 'director')
  getMe(@CurrentUser() user: JwtUser) {
    return this.companiesService.getMe(user.companyId!);
  }

  @Patch('me/settings')
  @Roles('admin', 'director')
  updateMySettings(
    @CurrentUser() user: JwtUser,
    @Body() dto: UpdateCompanyOwnSettingsDto,
  ) {
    return this.companiesService.updateSettings(user.companyId!, dto as any);
  }

  @Post('me/logo')
  @Roles('admin', 'director')
  @UseInterceptors(FileInterceptor('file'))
  uploadMyLogo(
    @CurrentUser() user: JwtUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.companiesService.uploadCompanyLogo(user.companyId!, file);
  }
  // ------------------------------------------

  @Get(':id')
  @Roles('superadmin')
  findOne(@Param('id') id: string) {
    return this.companiesService.findByIdWithDetail(id);
  }

  @Patch(':id')
  @Roles('superadmin')
  update(@Param('id') id: string, @Body() dto: UpdateCompanyDto) {
    return this.companiesService.update(id, dto);
  }

  @Patch(':id/plan')
  @Roles('superadmin')
  updatePlan(@Param('id') id: string, @Body() dto: UpdateCompanyPlanDto) {
    return this.companiesService.updatePlan(id, dto);
  }

  @Patch(':id/status')
  @Roles('superadmin')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateCompanyStatusDto) {
    return this.companiesService.updateStatus(id, dto);
  }

  @Patch(':id/settings')
  @Roles('superadmin')
  updateSettings(@Param('id') id: string, @Body() dto: UpdateCompanySettingsDto) {
    return this.companiesService.updateSettings(id, dto);
  }

  @Post(':id/logo')
  @Roles('superadmin')
  @UseInterceptors(FileInterceptor('file'))
  uploadLogo(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.companiesService.uploadCompanyLogo(id, file);
  }

  @Post(':id/users')
  @Roles('superadmin')
  inviteUser(@Param('id') id: string, @Body() dto: InviteUserDto) {
    return this.companiesService.inviteUserToCompany(id, dto);
  }

  @Delete(':id')
  @Roles('superadmin')
  remove(@Param('id') id: string, @Body() dto: DeleteCompanyDto) {
    return this.companiesService.remove(id, dto.confirmName);
  }
}