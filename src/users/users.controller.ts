// src/users/users.controller.ts
import { Controller, Post, Body, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Types } from 'mongoose';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles('admin', 'superadmin')
  async createUser(@Req() req: any, @Body() dto: CreateUserDto) {
    const user = req.user; // from JWT: { userId, companyId, role }
    const creatorRole = user.role;
    const creatorCompanyId = user.companyId;

    // Role-based restrictions
    if (creatorRole === 'admin') {
      // Admin can only create users for their own company
      if (dto.companyCode || (dto.companyId && dto.companyId !== creatorCompanyId.toString())) {
        throw new BadRequestException('Admin can only create users within their own company');
      }
      // Set the companyId from the admin's token
      dto.companyId = creatorCompanyId;
      dto.companyCode = undefined; // remove if any
      // Admin cannot create superadmin users
      if (dto.role === 'superadmin') {
        throw new BadRequestException('Admin cannot create superadmin users');
      }
    } else if (creatorRole === 'superadmin') {
      // Superadmin must provide either companyCode or companyId
      if (!dto.companyCode && !dto.companyId) {
        throw new BadRequestException('Superadmin must specify companyCode or companyId');
      }
      // Optionally restrict creating other superadmins? Up to business rules.
    }

    return this.usersService.create(dto);
  }
}