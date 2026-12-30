import {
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
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CompanyStatusGuard } from '../common/guards/company-status.guard';
import { InviteUserDto } from './dto/invite-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { BadRequestException } from '@nestjs/common';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard, CompanyStatusGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // --- /me routes MUST be before /:id ---
  @Get('me')
  @Roles('superadmin', 'admin', 'director', 'agent')
  getMe(@Req() req: any) {
    return this.usersService.getMe(req.user.userId);
  }

  @Patch('me/password')
  @Roles('superadmin', 'admin', 'director', 'agent')
  changePassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    return this.usersService.changePassword(req.user.userId, dto);
  }
  // ----------------------------------------

  @Get()
  @Roles('admin', 'superadmin', 'director')
  listUsers(@Req() req: any, @Query() query: ListUsersQueryDto) {
    return this.usersService.listUsers(req.user, query);
  }

  @Post()
  @Roles('admin', 'director', 'superadmin')
  inviteUser(@Req() req: any, @Body() dto: InviteUserDto) {
    const creator = req.user;
    let targetCompanyId: string;

    if (creator.role === 'superadmin') {
      if (!dto.companyId) {
        throw new BadRequestException(
          'Superadmin must provide companyId (or use POST /companies/:id/users)',
        );
      }
      targetCompanyId = dto.companyId;
    } else {
      if (dto.companyId && dto.companyId !== creator.companyId) {
        throw new BadRequestException(
          'You can only invite users to your own company',
        );
      }
      targetCompanyId = creator.companyId;
    }

    return this.usersService.inviteToCompany(targetCompanyId, dto);
  }

  @Get('me/permissions')
  @Roles('superadmin', 'admin', 'director', 'agent')
  getPermissions(@Req() req: any) {
    const role = req.user.role;
    const isAdmin = role === 'admin' || role === 'director' || role === 'superadmin';
    return {
      role,
      pages: {
        dashboard: true,
        candidates: true,
        jobs: true,
        assignments: true,
        partners: true,
        stageTemplates: true,
        financials: isAdmin,
        users: isAdmin,
        billing: isAdmin,
        settings: isAdmin,
        reports: isAdmin,
      },
    };
  }

  @Get(':id')
  @Roles('admin', 'superadmin', 'director')
  getUser(@Req() req: any, @Param('id') id: string) {
    return this.usersService.getUser(req.user, id);
  }

  @Patch(':id')
  @Roles('admin', 'director', 'superadmin')
  updateUser(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.updateUser(req.user, id, dto);
  }

  @Patch(':id/status')
  @Roles('admin', 'superadmin')
  updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateStatus(req.user, id, dto.status);
  }

  @Post(':id/resend-invite')
  @Roles('admin', 'superadmin')
  resendInvite(@Req() req: any, @Param('id') id: string) {
    return this.usersService.resendInvite(req.user, id);
  }

  @Delete(':id')
  @Roles('admin', 'superadmin')
  removeUser(@Req() req: any, @Param('id') id: string) {
    return this.usersService.removeUser(req.user, id);
  }
}