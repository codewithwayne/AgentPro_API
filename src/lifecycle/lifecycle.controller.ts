import { Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { LifecycleService } from './lifecycle.service';

@Controller('lifecycle')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('superadmin')
export class LifecycleController {
  constructor(private readonly lifecycleService: LifecycleService) {}

  @Post('run')
  run() {
    return this.lifecycleService.runLifecycle();
  }
}