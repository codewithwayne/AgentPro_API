import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Invoice } from './schemas/invoice.schema';
import { Payment } from './schemas/payment.schema';
import { Counter } from './schemas/counter.schema';
import { Company } from '../companies/company.schema';
import { Plan } from '../plans/plan.schema';
import { User } from '../users/schema/user.schema';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { ListInvoicesQueryDto } from './dto/list-invoices-query.dto';
import { RecordManualPaymentDto } from './dto/record-manual-payment.dto';
import { InitiateMpesaPaymentDto } from './dto/initiate-mpesa-payment.dto';
import { SendInvoiceEmailDto } from './dto/send-invoice-email.dto';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { MpesaProvider } from './providers/mpesa.provider';
import { MailService } from '../mail/mail.service';
import { InvoicePdfService } from './invoice-pdf.service';

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const EMAIL_COOLDOWN_MS = 60 * 1000;
const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function fmtDateShort(d: string | Date): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${String(date.getUTCDate()).padStart(2, '0')} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function fmtMoney(n: number, currency: string): string {
  const num = n.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${currency} ${num}`;
}

type Requester = { userId: string; companyId?: string; role: string };

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectModel(Invoice.name) private invoiceModel: Model<Invoice>,
    @InjectModel(Payment.name) private paymentModel: Model<Payment>,
    @InjectModel(Counter.name) private counterModel: Model<Counter>,
    @InjectModel(Company.name) private companyModel: Model<Company>,
    @InjectModel(Plan.name) private planModel: Model<Plan>,
    @InjectModel(User.name) private userModel: Model<User>,
    private systemSettingsService: SystemSettingsService,
    private mpesaProvider: MpesaProvider,
    private mailService: MailService,
    private invoicePdfService: InvoicePdfService,
  ) {}

  // =================== invoice numbering ===================
  private async nextInvoiceNumber(): Promise<string> {
    const settings = await this.systemSettingsService.get();
    const year = new Date().getFullYear();

    const counter = await this.counterModel
      .findOneAndUpdate(
        { name: `invoice-${year}` },
        { $inc: { seq: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .exec();

    const seq = String(counter?.seq ?? 1).padStart(4, '0');
    return `${settings.invoicePrefix}-${year}-${seq}`;
  }

  // =================== create invoice (superadmin) ===================
  async createInvoice(dto: CreateInvoiceDto, issuedBy: string) {
    if (!isValidObjectId(dto.companyId)) {
      throw new BadRequestException('Invalid companyId');
    }

    const company = await this.companyModel.findById(dto.companyId).exec();
    if (!company) throw new NotFoundException('Company not found');

    const planIdToUse = dto.planId ?? company.planId.toString();
    if (!isValidObjectId(planIdToUse)) {
      throw new BadRequestException('Invalid planId');
    }

    const plan = await this.planModel.findById(planIdToUse).exec();
    if (!plan) throw new NotFoundException('Plan not found');

    if (plan.price <= 0) {
      throw new BadRequestException(
        'This plan has a price of 0; no invoice is needed. Switch the company to a paid plan first.',
      );
    }

    const settings = await this.systemSettingsService.get();
    const now = new Date();
    const cycleDays = plan.billingCycle === 'yearly' ? 365 : 30;

    const existingInvoiceCount = await this.invoiceModel
      .countDocuments({ companyId: company._id })
      .exec();
    const isFirstPaidUpfrontInvoice =
      existingInvoiceCount === 0 &&
      company.status !== 'trial' &&
      !company.trialEndsAt;

    const periodStart = dto.periodStart
      ? new Date(dto.periodStart)
      : isFirstPaidUpfrontInvoice
        ? company.startDate
        : company.endDate && company.endDate > now
          ? company.endDate
          : now;

    const periodEnd = dto.periodEnd
      ? new Date(dto.periodEnd)
      : isFirstPaidUpfrontInvoice && company.endDate > periodStart
        ? company.endDate
        : addDays(periodStart, cycleDays);

    if (periodEnd <= periodStart) {
      throw new BadRequestException('periodEnd must be after periodStart');
    }

    const dueDate = dto.dueDate
      ? new Date(dto.dueDate)
      : addDays(now, settings.invoiceDueDays);

    const duplicate = await this.invoiceModel
      .findOne({
        companyId: company._id,
        status: { $in: ['open', 'overdue', 'paid'] },
        periodStart,
        periodEnd,
      })
      .exec();
    if (duplicate) {
      throw new ConflictException(
        `An invoice for this period already exists (${duplicate.invoiceNumber}, status: ${duplicate.status}). Cancel it first if you need to reissue.`,
      );
    }

    const invoiceNumber = await this.nextInvoiceNumber();
    const description =
      dto.description ??
      `${plan.name} plan (${plan.billingCycle}) — ${periodStart.toISOString().slice(0, 10)} to ${periodEnd.toISOString().slice(0, 10)}`;

    const invoice = await this.invoiceModel.create({
      invoiceNumber,
      companyId: company._id,
      planId: plan._id,
      planSnapshot: {
        name: plan.name,
        code: plan.code,
        price: plan.price,
        currency: plan.currency,
        billingCycle: plan.billingCycle,
      },
      description,
      periodStart,
      periodEnd,
      amount: plan.price,
      currency: plan.currency,
      status: 'open',
      issueDate: now,
      dueDate,
      issuedBy: new Types.ObjectId(issuedBy),
      notes: dto.notes ?? null,
    });

    return invoice;
  }

  // =================== list invoices ===================
  async listInvoices(requester: Requester, query: ListInvoicesQueryDto) {
    const filter: Record<string, any> = {};

    if (requester.role === 'superadmin') {
      if (query.companyId) {
        if (!isValidObjectId(query.companyId)) {
          throw new BadRequestException('Invalid companyId');
        }
        filter.companyId = new Types.ObjectId(query.companyId);
      }
    } else if (requester.role === 'admin' || requester.role === 'director') {
      if (!requester.companyId || !isValidObjectId(requester.companyId)) {
        throw new ForbiddenException('Invalid company scope');
      }
      filter.companyId = new Types.ObjectId(requester.companyId);
    } else {
      throw new ForbiddenException('Insufficient permissions');
    }

    if (query.status) filter.status = query.status;

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [items, total] = await Promise.all([
      this.invoiceModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('companyId', 'name companyCode email')
        .lean()
        .exec(),
      this.invoiceModel.countDocuments(filter).exec(),
    ]);

    const shaped = items.map((inv: any) => {
      if (inv.companyId && typeof inv.companyId === 'object') {
        inv.companyName = inv.companyId.name;
        inv.companyCode = inv.companyId.companyCode;
        inv.companyEmail = inv.companyId.email;
      }
      return inv;
    });

    return {
      items: shaped,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // =================== get one invoice ===================
  async getInvoice(requester: Requester, id: string) {
    if (!isValidObjectId(id)) throw new NotFoundException('Invoice not found');

    const invoice = await this.invoiceModel
      .findById(id)
      .populate('companyId', 'name companyCode email')
      .lean()
      .exec();

    if (!invoice) throw new NotFoundException('Invoice not found');

    if (
      requester.role !== 'superadmin' &&
      requester.companyId &&
      (invoice as any).companyId?._id?.toString() !== requester.companyId
    ) {
      throw new ForbiddenException('You cannot view this invoice');
    }

    const payments = await this.paymentModel
      .find({ invoiceId: invoice._id })
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    if (
      (invoice as any).companyId &&
      typeof (invoice as any).companyId === 'object'
    ) {
      (invoice as any).companyName = (invoice as any).companyId.name;
      (invoice as any).companyCode = (invoice as any).companyId.companyCode;
      (invoice as any).companyEmail = (invoice as any).companyId.email;
    }

    return { ...invoice, payments };
  }

  // =================== update / cancel invoice ===================
  async updateInvoice(id: string, dto: UpdateInvoiceDto) {
    if (!isValidObjectId(id)) throw new NotFoundException('Invoice not found');
    const invoice = await this.invoiceModel.findById(id).exec();
    if (!invoice) throw new NotFoundException('Invoice not found');

    if (invoice.status === 'paid') {
      throw new BadRequestException('Cannot modify a paid invoice');
    }

    const update: Record<string, any> = {};
    if (dto.dueDate) update.dueDate = new Date(dto.dueDate);
    if (dto.notes !== undefined) update.notes = dto.notes;
    if (dto.status === 'cancelled') update.status = 'cancelled';

    if (dto.status === 'cancelled') {
      await this.paymentModel
        .updateMany(
          { invoiceId: invoice._id, status: 'pending' },
          { $set: { status: 'cancelled', failureReason: 'Invoice cancelled' } },
        )
        .exec();
    }

    return this.invoiceModel
      .findByIdAndUpdate(id, update, { new: true })
      .exec();
  }

  // =================== record manual payment ===================
  async recordManualPayment(
    invoiceId: string,
    dto: RecordManualPaymentDto,
    initiatedBy: string,
  ) {
    if (!isValidObjectId(invoiceId)) {
      throw new NotFoundException('Invoice not found');
    }
    const invoice = await this.invoiceModel.findById(invoiceId).exec();
    if (!invoice) throw new NotFoundException('Invoice not found');

    if (invoice.status === 'paid') {
      throw new ConflictException('Invoice is already paid');
    }
    if (invoice.status === 'cancelled') {
      throw new BadRequestException('Cannot pay a cancelled invoice');
    }

    const amount = dto.amount ?? invoice.amount;
    if (amount < invoice.amount) {
      throw new BadRequestException(
        `Amount (${amount}) is less than invoice amount (${invoice.amount}). Partial payments are not supported yet.`,
      );
    }

    const receipt = dto.providerReceipt?.trim();
    if (!receipt) {
      throw new BadRequestException('providerReceipt is required');
    }

    const existingReceipt = await this.paymentModel
      .findOne({ providerReceipt: receipt, status: 'success' })
      .exec();
    if (existingReceipt) {
      throw new ConflictException(
        `Payment receipt "${receipt}" has already been recorded (payment ${existingReceipt._id}).`,
      );
    }

    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();

    const payment = await this.paymentModel.create({
      invoiceId: invoice._id,
      companyId: invoice.companyId,
      amount,
      currency: invoice.currency,
      method: dto.method,
      status: 'success',
      providerReceipt: receipt,
      initiatedBy: new Types.ObjectId(initiatedBy),
      paidAt,
      notes: dto.notes ?? null,
    });

    await this.applyPaymentToInvoice(
      invoice,
      payment._id as Types.ObjectId,
      paidAt,
    );

    // Best-effort receipt email — payment is already recorded; email failure
    // must not roll anything back
    try {
      await this.sendPaymentReceiptEmail(invoice, payment);
    } catch (err) {
      this.logger.error(
        `Failed to send receipt email for ${invoice.invoiceNumber}`,
        err as any,
      );
    }

    return {
      invoice: await this.invoiceModel.findById(invoice._id).exec(),
      payment,
    };
  }

  // =================== mpesa initiate (stub) ===================
  async initiateMpesaPayment(
    invoiceId: string,
    dto: InitiateMpesaPaymentDto,
    requester: Requester,
  ) {
    if (!isValidObjectId(invoiceId)) {
      throw new NotFoundException('Invoice not found');
    }
    const invoice = await this.invoiceModel.findById(invoiceId).exec();
    if (!invoice) throw new NotFoundException('Invoice not found');

    if (
      requester.role !== 'superadmin' &&
      invoice.companyId.toString() !== requester.companyId
    ) {
      throw new ForbiddenException('You cannot pay this invoice');
    }
    if (invoice.status === 'paid') {
      throw new ConflictException('Invoice is already paid');
    }
    if (invoice.status === 'cancelled') {
      throw new BadRequestException('Cannot pay a cancelled invoice');
    }

    const result = await this.mpesaProvider.initiate(
      invoice._id.toString(),
      invoice.amount,
      dto.phone,
      invoice.invoiceNumber,
    );

    const payment = await this.paymentModel.create({
      invoiceId: invoice._id,
      companyId: invoice.companyId,
      amount: invoice.amount,
      currency: invoice.currency,
      method: 'mpesa',
      status: 'pending',
      providerRef: result.providerRef,
      phone: dto.phone,
      initiatedBy: new Types.ObjectId(requester.userId),
    });

    return {
      paymentId: payment._id,
      providerRef: result.providerRef,
      message:
        result.customerMessage ??
        'STK Push sent. Enter your M-Pesa PIN to complete.',
    };
  }

  // =================== mpesa callback (stub) ===================
  async handleMpesaCallback(payload: any) {
    try {
      const result = await this.mpesaProvider.handleCallback(payload);
      if (result.status === 'success' && result.providerRef) {
        const payment = await this.paymentModel
          .findOne({ providerRef: result.providerRef, status: 'pending' })
          .exec();
        if (payment) {
          payment.status = 'success';
          payment.providerReceipt = result.providerReceipt ?? null;
          payment.paidAt = new Date();
          await payment.save();

          const invoice = await this.invoiceModel
            .findById(payment.invoiceId)
            .exec();
          if (invoice && invoice.status !== 'paid') {
            await this.applyPaymentToInvoice(
              invoice,
              payment._id as Types.ObjectId,
              new Date(),
            );

            try {
              await this.sendPaymentReceiptEmail(invoice, payment);
            } catch (err) {
              this.logger.error(
                `Failed to send receipt email for ${invoice.invoiceNumber}`,
                err as any,
              );
            }
          }
        }
      }
      return { ResultCode: 0, ResultDesc: 'Accepted' };
    } catch (err) {
      this.logger.error('M-Pesa callback failed', err as any);
      return { ResultCode: 1, ResultDesc: 'Rejected' };
    }
  }

  // =================== list payments ===================
  async listPayments(requester: Requester, invoiceId?: string) {
    const filter: Record<string, any> = {};
    if (requester.role === 'superadmin') {
      if (invoiceId && isValidObjectId(invoiceId)) {
        filter.invoiceId = new Types.ObjectId(invoiceId);
      }
    } else if (requester.role === 'admin' || requester.role === 'director') {
      if (!requester.companyId || !isValidObjectId(requester.companyId)) {
        throw new ForbiddenException('Invalid company scope');
      }
      filter.companyId = new Types.ObjectId(requester.companyId);
      if (invoiceId && isValidObjectId(invoiceId)) {
        filter.invoiceId = new Types.ObjectId(invoiceId);
      }
    } else {
      throw new ForbiddenException('Insufficient permissions');
    }

    return this.paymentModel.find(filter).sort({ createdAt: -1 }).lean().exec();
  }

  // =================== get invoice PDF buffer (download) ===================
  async getInvoicePdf(
    invoiceId: string,
    requester: Requester,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (!isValidObjectId(invoiceId)) {
      throw new NotFoundException('Invoice not found');
    }

    const invoice = await this.invoiceModel.findById(invoiceId).exec();
    if (!invoice) throw new NotFoundException('Invoice not found');

    if (
      requester.role !== 'superadmin' &&
      requester.companyId &&
      invoice.companyId.toString() !== requester.companyId
    ) {
      throw new ForbiddenException('You cannot access this invoice');
    }

    const company = await this.companyModel
      .findById(invoice.companyId)
      .exec();
    if (!company) throw new NotFoundException('Company not found');

    const settings = await this.systemSettingsService.get();

    const buffer = await this.invoicePdfService.render({
      invoice: {
        _id: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
        description: invoice.description,
        amount: invoice.amount,
        currency: invoice.currency,
        status: invoice.status,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        paidAt: invoice.paidAt,
        periodStart: invoice.periodStart,
        periodEnd: invoice.periodEnd,
        planSnapshot: invoice.planSnapshot,
        notes: invoice.notes,
      },
      company: {
        name: company.name,
        companyCode: company.companyCode,
        contactPerson: company.contactPerson,
        email: company.email,
        phone: company.phone,
        address: company.address,
      },
      appUrl: settings.appUrl,
    });

    return { buffer, filename: `${invoice.invoiceNumber}.pdf` };
  }

  // =================== email invoice (user-facing) ===================
  async sendInvoiceEmail(
    invoiceId: string,
    dto: SendInvoiceEmailDto,
    requester: Requester,
  ) {
    if (!isValidObjectId(invoiceId)) {
      throw new NotFoundException('Invoice not found');
    }

    const invoice = await this.invoiceModel.findById(invoiceId).exec();
    if (!invoice) throw new NotFoundException('Invoice not found');

    if (
      requester.role !== 'superadmin' &&
      requester.companyId &&
      invoice.companyId.toString() !== requester.companyId
    ) {
      throw new ForbiddenException('You cannot send this invoice');
    }

    if (invoice.status === 'cancelled') {
      throw new BadRequestException('Cannot email a cancelled invoice');
    }

    if (invoice.lastEmailedAt) {
      const elapsed = Date.now() - invoice.lastEmailedAt.getTime();
      if (elapsed < EMAIL_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((EMAIL_COOLDOWN_MS - elapsed) / 1000);
        throw new ConflictException({
          message: `Invoice was emailed recently. Try again in ${retryAfterSeconds} seconds.`,
          retryAfterSeconds,
          error: 'Conflict',
          statusCode: 409,
        });
      }
    }

    const company = await this.companyModel
      .findById(invoice.companyId)
      .exec();
    if (!company) throw new NotFoundException('Company not found');

    const recipients = await this.resolveRecipients(invoice, dto);

    const settings = await this.systemSettingsService.get();
    const appUrl = settings.appUrl.replace(/\/$/, '');

    const { pdfBuffer, subject, html } = await this.prepareInvoiceEmail(
      invoice,
      company,
      appUrl,
      dto,
    );

    const sentAt = new Date();

    let messageId = '';
    try {
      const result = await this.mailService.sendMail({
        to: recipients,
        cc: dto.cc && dto.cc.length ? dto.cc : undefined,
        subject,
        html,
        attachments: [
          {
            filename: `${invoice.invoiceNumber}.pdf`,
            content: pdfBuffer.toString('base64'),
          },
        ],
      });
      messageId = result.id;
    } catch (err: any) {
      this.logger.error(
        `Failed to send invoice ${invoice.invoiceNumber}: ${err.message}`,
      );
      throw new ServiceUnavailableException(
        'Email service is temporarily unavailable. Try again in a minute or download the PDF and send manually.',
      );
    }

    const updated = await this.invoiceModel
      .findByIdAndUpdate(
        invoice._id,
        {
          $set: { lastEmailedAt: sentAt },
          $inc: { emailSendCount: 1 },
        },
        { new: true },
      )
      .exec();

    return {
      success: true,
      invoiceNumber: invoice.invoiceNumber,
      to: recipients,
      cc: dto.cc ?? [],
      subject,
      messageId,
      sentAt: sentAt.toISOString(),
      lastEmailedAt: sentAt.toISOString(),
      emailSendCount: updated?.emailSendCount ?? invoice.emailSendCount + 1,
    };
  }

  // =================== email invoice (system / lifecycle) ===================
  /**
   * Sends an invoice email without requester scoping or cooldown check.
   * Used by the lifecycle cron when auto-generating renewal invoices.
   * Returns { sent: false } on failure rather than throwing, so the cron
   * can log and continue.
   */
  async sendInvoiceEmailAsSystem(
    invoiceId: string,
  ): Promise<{ sent: boolean; messageId?: string; error?: string }> {
    if (!isValidObjectId(invoiceId)) {
      return { sent: false, error: 'Invalid invoice ID' };
    }

    const invoice = await this.invoiceModel.findById(invoiceId).exec();
    if (!invoice) return { sent: false, error: 'Invoice not found' };

    if (invoice.status === 'cancelled') {
      return { sent: false, error: 'Invoice is cancelled' };
    }

    const company = await this.companyModel
      .findById(invoice.companyId)
      .exec();
    if (!company) return { sent: false, error: 'Company not found' };

    let recipients: string[];
    try {
      recipients = await this.resolveRecipients(invoice, {});
    } catch (err: any) {
      return { sent: false, error: err?.message ?? 'No recipients available' };
    }

    const settings = await this.systemSettingsService.get();
    const appUrl = settings.appUrl.replace(/\/$/, '');

    const { pdfBuffer, subject, html } = await this.prepareInvoiceEmail(
      invoice,
      company,
      appUrl,
      {},
    );

    const sentAt = new Date();

    try {
      const result = await this.mailService.sendMail({
        to: recipients,
        subject,
        html,
        attachments: [
          {
            filename: `${invoice.invoiceNumber}.pdf`,
            content: pdfBuffer.toString('base64'),
          },
        ],
      });

      await this.invoiceModel
        .findByIdAndUpdate(
          invoice._id,
          {
            $set: { lastEmailedAt: sentAt },
            $inc: { emailSendCount: 1 },
          },
          { new: true },
        )
        .exec();

      this.logger.log(
        `📧 System invoice email sent for ${invoice.invoiceNumber} to ${recipients.join(', ')}`,
      );
      return { sent: true, messageId: result.id };
    } catch (err: any) {
      this.logger.error(
        `System invoice email failed for ${invoice.invoiceNumber}: ${err.message}`,
      );
      return { sent: false, error: err?.message ?? 'Send failed' };
    }
  }

  // =================== shared helper: render PDF + build HTML ===================
  private async prepareInvoiceEmail(
    invoice: Invoice,
    company: Company,
    appUrl: string,
    dto: Partial<SendInvoiceEmailDto>,
  ): Promise<{ pdfBuffer: Buffer; subject: string; html: string }> {
    const pdfBuffer = await this.invoicePdfService.render({
      invoice: {
        _id: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
        description: invoice.description,
        amount: invoice.amount,
        currency: invoice.currency,
        status: invoice.status,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        paidAt: invoice.paidAt,
        periodStart: invoice.periodStart,
        periodEnd: invoice.periodEnd,
        planSnapshot: invoice.planSnapshot,
        notes: invoice.notes,
      },
      company: {
        name: company.name,
        companyCode: company.companyCode,
        contactPerson: company.contactPerson,
        email: company.email,
        phone: company.phone,
        address: company.address,
      },
      appUrl,
    });

    const { subject, html } = this.buildEmailHtml({
      invoice,
      company,
      dto: dto as SendInvoiceEmailDto,
      appUrl,
    });

    return { pdfBuffer, subject, html };
  }

  // =================== payment receipt email ===================
  private async sendPaymentReceiptEmail(
    invoice: Invoice,
    payment: Payment,
  ): Promise<void> {
    const company = await this.companyModel
      .findById(invoice.companyId)
      .exec();
    if (!company) return;

    const freshCompany = await this.companyModel
      .findById(invoice.companyId)
      .select('endDate')
      .lean()
      .exec();

    const recipients = await this.getCompanyAdminEmails(invoice.companyId);
    if (!recipients.length && company.email) {
      recipients.push(company.email);
    }
    if (!recipients.length) {
      this.logger.warn(
        `No recipient for receipt email on invoice ${invoice.invoiceNumber}`,
      );
      return;
    }

    const settings = await this.systemSettingsService.get();
    const appUrl = settings.appUrl.replace(/\/$/, '');
    const invoiceUrl = `${appUrl}/invoices/${invoice._id.toString()}`;

    const subject = `Payment received — Invoice ${invoice.invoiceNumber}`;
    const greeting = `Hello ${escapeHtml(company.contactPerson || company.name)},`;

    const newEndDate = (freshCompany as any)?.endDate;
    const endDateLine = newEndDate
      ? `<p>Your subscription is now active until <strong>${fmtDateShort(newEndDate)}</strong>.</p>`
      : '';

    const html = `
      <div style="font-family:Helvetica,Arial,sans-serif;color:#111827;max-width:600px;margin:0 auto;">
        <h2 style="color:#2563eb;margin-bottom:8px;">AgentPro</h2>
        <p>${greeting}</p>
        <p>We've received your payment. Thank you — your account is all set.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;border:1px solid #e5e7eb;">
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Invoice</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${escapeHtml(invoice.invoiceNumber)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Amount paid</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:bold;">${fmtMoney(payment.amount, payment.currency)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Method</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${escapeHtml(payment.method)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Receipt</td>
            <td style="padding:8px 12px;text-align:right;">${escapeHtml(payment.providerReceipt ?? '—')}</td>
          </tr>
        </table>
        ${endDateLine}
        <p style="margin-top:20px;">
          <a href="${invoiceUrl}" style="background:#2563eb;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">View invoice</a>
        </p>
        <p style="font-size:12px;color:#6b7280;margin-top:20px;">
          Or paste this URL: <span style="word-break:break-all;">${invoiceUrl}</span>
        </p>
        <br/>
        <p style="color:#6b7280;font-size:12px;">Best regards,<br/>AgentPro Team</p>
      </div>
    `;

    await this.mailService.sendMail({ to: recipients, subject, html });
    this.logger.log(
      `📧 Payment receipt sent for ${invoice.invoiceNumber} to ${recipients.join(', ')}`,
    );
  }

  // =================== helper: get admin emails for a company ===================
  async getCompanyAdminEmails(companyId: Types.ObjectId): Promise<string[]> {
    const admins = await this.userModel
      .find({ companyId, role: 'admin', status: 'active' })
      .select('email')
      .lean()
      .exec();
    return admins
      .map((a: any) => (a.email || '').trim())
      .filter(Boolean);
  }

  // =================== email helpers ===================
  private async resolveRecipients(
    invoice: Invoice,
    dto: SendInvoiceEmailDto,
  ): Promise<string[]> {
    if (dto.to) return [dto.to.trim()];

    const adminEmails = await this.getCompanyAdminEmails(invoice.companyId);
    if (adminEmails.length) return adminEmails;

    const company = await this.companyModel
      .findById(invoice.companyId)
      .select('email')
      .lean()
      .exec();
    if ((company as any)?.email) return [(company as any).email];

    throw new BadRequestException(
      'No recipient available. Provide "to" in the request body, or ensure the company has an active admin or contact email.',
    );
  }

  private buildEmailHtml(params: {
    invoice: Invoice;
    company: Company;
    dto: SendInvoiceEmailDto;
    appUrl: string;
  }): { subject: string; html: string } {
    const { invoice, company, dto, appUrl } = params;

    const defaultSubject =
      invoice.status === 'paid'
        ? `Receipt — Invoice ${invoice.invoiceNumber} from AgentPro`
        : `Invoice ${invoice.invoiceNumber} from AgentPro`;

    const subject = dto.subject?.trim() || defaultSubject;
    const greeting = `Hello ${escapeHtml(company.contactPerson || company.name)},`;
    const customMessage = dto.message?.trim()
      ? `<p>${escapeHtml(dto.message.trim())}</p>`
      : '';

    const statusLine =
      invoice.status === 'paid'
        ? `<p><strong>Status:</strong> PAID — thank you for your payment.</p>`
        : invoice.status === 'overdue'
          ? `<p><strong>Status:</strong> OVERDUE — payment is past the due date. Please pay promptly to avoid service suspension.</p>`
          : `<p><strong>Status:</strong> OPEN — please pay by ${fmtDateShort(invoice.dueDate)}.</p>`;

    const invoiceUrl = `${appUrl}/invoices/${invoice._id.toString()}`;

    const html = `
      <div style="font-family:Helvetica,Arial,sans-serif;color:#111827;max-width:600px;margin:0 auto;">
        <h2 style="color:#2563eb;margin-bottom:8px;">AgentPro</h2>
        ${customMessage}
        <p>${greeting}</p>
        <p>Please find attached invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong>.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;border:1px solid #e5e7eb;">
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Invoice</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${escapeHtml(invoice.invoiceNumber)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Amount</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:bold;">${fmtMoney(invoice.amount, invoice.currency)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Billing period</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${fmtDateShort(invoice.periodStart)} – ${fmtDateShort(invoice.periodEnd)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Due date</td>
            <td style="padding:8px 12px;text-align:right;">${fmtDateShort(invoice.dueDate)}</td>
          </tr>
        </table>
        ${statusLine}
        <p style="margin-top:20px;">
          <a href="${invoiceUrl}" style="background:#2563eb;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">View invoice</a>
        </p>
        <p style="font-size:12px;color:#6b7280;margin-top:20px;">
          Or paste this URL: <span style="word-break:break-all;">${invoiceUrl}</span>
        </p>
        <p style="margin-top:20px;">
          The full invoice is attached as a PDF (${escapeHtml(invoice.invoiceNumber)}.pdf).
        </p>
        <br/>
        <p style="color:#6b7280;font-size:12px;">Best regards,<br/>AgentPro Team</p>
      </div>
    `;

    return { subject, html };
  }

  // =================== core: mark paid + extend subscription ===================
  private async applyPaymentToInvoice(
    invoice: Invoice,
    paymentId: Types.ObjectId,
    paidAt: Date,
  ) {
    const fresh = await this.invoiceModel
      .findOneAndUpdate(
        { _id: invoice._id, subscriptionApplied: false },
        {
          $set: {
            status: 'paid',
            paidAt,
            subscriptionApplied: true,
          },
        },
        { new: true },
      )
      .exec();

    if (!fresh) {
      this.logger.warn(
        `Invoice ${invoice.invoiceNumber} already had subscription applied — skipping extension`,
      );
      return;
    }

    const company = await this.companyModel.findById(invoice.companyId).exec();
    if (!company) return;

    const cycle = invoice.planSnapshot?.billingCycle ?? 'monthly';
    const cycleDays = cycle === 'yearly' ? 365 : 30;
    const now = new Date();
    const currentEnd = company.endDate ?? now;

    let newEndDate: Date;
    if (invoice.periodEnd.getTime() > currentEnd.getTime()) {
      newEndDate = invoice.periodEnd;
    } else if (currentEnd.getTime() < now.getTime()) {
      newEndDate = addDays(now, cycleDays);
    } else {
      newEndDate = currentEnd;
    }

    await this.companyModel
      .findByIdAndUpdate(company._id, {
        $set: {
          endDate: newEndDate,
          status: 'active',
          suspendedAt: null,
          suspendedReason: null,
          archivedAt: null,
          archiveReason: null,
          trialEndsAt: null,
        },
      })
      .exec();
  }
}