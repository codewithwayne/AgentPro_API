import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { MailService } from './mail.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { TestMailDto } from './dto/test-mail.dto';

@Controller('mail')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('superadmin')
export class MailController {
  constructor(private readonly mailService: MailService) {}

  @Post('test')
  sendTest(@Body() dto: TestMailDto) {
    return this.mailService.sendTest(dto.to);
  }
}