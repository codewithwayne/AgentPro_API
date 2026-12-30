import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { PlansService } from './plans.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { ListPlansQueryDto } from './dto/list-plans-query.dto';

@Controller('plans')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Post()
  @Roles('superadmin')
  create(@Body() dto: CreatePlanDto) {
    return this.plansService.create(dto);
  }

  // Active plans for any authenticated user (dropdowns, upgrade view)
  @Get()
  @Roles('superadmin', 'admin', 'director', 'agent')
  findAllActive() {
    return this.plansService.findAllActive();
  }

  // Full list (incl. inactive) for superadmin management
  @Get('all')
  @Roles('superadmin')
  findAll(@Query() query: ListPlansQueryDto) {
    return this.plansService.findAll(query);
  }

  @Get(':id')
  @Roles('superadmin')
  findOne(@Param('id') id: string) {
    return this.plansService.findByIdOrThrow(id);
  }

  @Patch(':id')
  @Roles('superadmin')
  update(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.plansService.update(id, dto);
  }

  @Delete(':id')
  @Roles('superadmin')
  remove(@Param('id') id: string) {
    return this.plansService.remove(id);
  }
}