import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { BillingService } from './billing.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { ListInvoicesQueryDto } from './dto/list-invoices-query.dto';
import { RecordManualPaymentDto } from './dto/record-manual-payment.dto';
import { InitiateMpesaPaymentDto } from './dto/initiate-mpesa-payment.dto';
import { SendInvoiceEmailDto } from './dto/send-invoice-email.dto';

@Controller('invoices')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InvoicesController {
  constructor(private readonly billingService: BillingService) {}

  @Post()
  @Roles('superadmin')
  create(@Req() req: any, @Body() dto: CreateInvoiceDto) {
    return this.billingService.createInvoice(dto, req.user.userId);
  }

  @Get()
  @Roles('superadmin', 'admin', 'director')
  list(@Req() req: any, @Query() query: ListInvoicesQueryDto) {
    return this.billingService.listInvoices(req.user, query);
  }

  @Get(':id')
  @Roles('superadmin', 'admin', 'director')
  getOne(@Req() req: any, @Param('id') id: string) {
    return this.billingService.getInvoice(req.user, id);
  }

  @Get(':id/pdf')
  @Roles('superadmin', 'admin', 'director')
  async getPdf(@Req() req: any, @Param('id') id: string) {
    const { buffer, filename } = await this.billingService.getInvoicePdf(
      id,
      req.user,
    );
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
      length: buffer.length,
    });
  }

  @Post(':id/send-email')
  @Roles('superadmin', 'admin', 'director')
  sendEmail(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: SendInvoiceEmailDto,
  ) {
    return this.billingService.sendInvoiceEmail(id, dto, req.user);
  }

  @Patch(':id')
  @Roles('superadmin')
  update(@Param('id') id: string, @Body() dto: UpdateInvoiceDto) {
    return this.billingService.updateInvoice(id, dto);
  }

  @Post(':id/payments/manual')
  @Roles('superadmin')
  recordManualPayment(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: RecordManualPaymentDto,
  ) {
    return this.billingService.recordManualPayment(id, dto, req.user.userId);
  }

  @Post(':id/payments/mpesa')
  @Roles('superadmin', 'admin')
  initiateMpesa(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: InitiateMpesaPaymentDto,
  ) {
    return this.billingService.initiateMpesaPayment(id, dto, req.user);
  }
}