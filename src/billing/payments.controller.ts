import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { BillingService } from './billing.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly billingService: BillingService) {}

  // Public M-Pesa callback (stub). Daraja posts here; no auth by design.
  @Post('mpesa/callback')
  mpesaCallback(@Body() payload: any) {
    return this.billingService.handleMpesaCallback(payload);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('superadmin', 'admin', 'director')
  list(@Req() req: any, @Query('invoiceId') invoiceId?: string) {
    return this.billingService.listPayments(req.user, invoiceId);
  }
}