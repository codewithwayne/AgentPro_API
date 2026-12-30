import { BadRequestException, Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Types } from 'mongoose';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { FinancialsService } from './financials.service';
import {
  AddChargeDto, AddPayableDto, PaymentPlanDto, PayoutDto, RecordAssignmentPaymentDto,
  RefundDto, VoidDto, WithdrawDto,
} from './dto/record-payment.dto';

// add 'finance' here if you create that role later
const FINANCE = ['admin', 'director'];

@Controller('financials')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...FINANCE)
export class FinancialsController {
  constructor(private readonly fin: FinancialsService) {}

  private cid(req: any): Types.ObjectId {
    if (!req.user?.companyId) throw new BadRequestException('Company ID not found in token');
    return new Types.ObjectId(req.user.companyId);
  }

  // If your RolesGuard only reads handler metadata, the class @Roles is ignored,
  // so it is repeated on every route.
  @Get('summary') @Roles(...FINANCE)
  summary(@Req() req: any) { return this.fin.getSummary(this.cid(req)); }

  @Get('partners') @Roles(...FINANCE)
  partners(@Req() req: any) { return this.fin.listPartners(this.cid(req)); }

  @Get('jobs/:id/pricing') @Roles(...FINANCE)
  jobPricing(@Req() req: any, @Param('id') id: string) { return this.fin.getJobPricing(this.cid(req), id); }

  @Get('receivables') @Roles(...FINANCE)
  async receivables(@Req() req: any) { return { receivables: (await this.fin.getSummary(this.cid(req))).receivables }; }

  @Get('payables') @Roles(...FINANCE)
  async payables(@Req() req: any) { return { payables: (await this.fin.getSummary(this.cid(req))).payables }; }

  @Get('transactions') @Roles(...FINANCE)
  transactions(@Req() req: any) { return this.fin.listTransactions(this.cid(req)); }

  @Get('invoices') @Roles(...FINANCE)
  invoices(@Req() req: any) { return this.fin.listInvoices(this.cid(req)); }

  @Get('invoices/:number') @Roles(...FINANCE)
  invoice(@Req() req: any, @Param('number') n: string) { return this.fin.getInvoice(this.cid(req), n); }

  @Get('receipts/:id') @Roles(...FINANCE)
  receipt(@Req() req: any, @Param('id') id: string) { return this.fin.getReceipt(this.cid(req), id); }

  @Get('assignments/:id') @Roles(...FINANCE)
  account(@Req() req: any, @Param('id') id: string) { return this.fin.getAccount(this.cid(req), id); }

  @Post('assignments/:id/payments') @Roles(...FINANCE)
  pay(@Req() req: any, @Param('id') id: string, @Body() dto: RecordAssignmentPaymentDto) {
    return this.fin.recordAssignmentPayment(this.cid(req), id, dto, req.user.userId);
  }

  @Post('assignments/:id/refunds') @Roles(...FINANCE)
  refund(@Req() req: any, @Param('id') id: string, @Body() dto: RefundDto) {
    return this.fin.refund(this.cid(req), id, dto, req.user.userId);
  }

  @Post('assignments/:id/charges') @Roles(...FINANCE)
  charge(@Req() req: any, @Param('id') id: string, @Body() dto: AddChargeDto) {
    return this.fin.addCharge(this.cid(req), id, dto);
  }

  @Post('assignments/:id/plan') @Roles(...FINANCE)
  plan(@Req() req: any, @Param('id') id: string, @Body() dto: PaymentPlanDto) {
    return this.fin.setPlan(this.cid(req), id, dto);
  }

  @Post('assignments/:id/payables') @Roles(...FINANCE)
  payable(@Req() req: any, @Param('id') id: string, @Body() dto: AddPayableDto) {
    return this.fin.addPayable(this.cid(req), id, dto);
  }

  @Post('assignments/:id/withdraw') @Roles(...FINANCE)
  withdraw(@Req() req: any, @Param('id') id: string, @Body() dto: WithdrawDto) {
    return this.fin.withdraw(this.cid(req), id, dto);
  }

  @Post('payables/:id/payments') @Roles(...FINANCE)
  payout(@Req() req: any, @Param('id') id: string, @Body() dto: PayoutDto) {
    return this.fin.payout(this.cid(req), id, dto, req.user.userId);
  }

  @Post('transactions/:id/void') @Roles(...FINANCE)
  void(@Req() req: any, @Param('id') id: string, @Body() dto: VoidDto) {
    return this.fin.voidTransaction(this.cid(req), id, dto.reason);
  }
}
