import {
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Company } from '../companies/company.schema';
import { Invoice } from '../billing/schemas/invoice.schema';
import { User } from '../users/schema/user.schema';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { BillingService } from '../billing/billing.service';
import { MailService } from '../mail/mail.service';

const DAY_MS = 24 * 60 * 60 * 1000;

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function fmtDateShort(d: string | Date): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${String(date.getUTCDate()).padStart(2, '0')} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function fmtMoney(n: number, currency: string): string {
  const num = n.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${currency} ${num}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class LifecycleService {
  private readonly logger = new Logger(LifecycleService.name);

  constructor(
    @InjectModel(Company.name) private companyModel: Model<Company>,
    @InjectModel(Invoice.name) private invoiceModel: Model<Invoice>,
    @InjectModel(User.name) private userModel: Model<User>,
    private systemSettingsService: SystemSettingsService,
    private billingService: BillingService,
    private mailService: MailService,
  ) {}

  @Cron('0 2 * * *', { timeZone: 'Africa/Nairobi' })
  async dailyRun() {
    this.logger.log('🕒 Starting daily lifecycle run');
    try {
      const result = await this.runLifecycle();
      this.logger.log(
        `🕒 Daily lifecycle complete: transitions=${result.transitions.length}, overdue=${result.overdueMarked}, autoInvoices=${result.autoInvoices.length}, emails=${JSON.stringify(result.emails)}`,
      );
    } catch (err) {
      this.logger.error('Daily lifecycle failed', err as any);
    }
  }

  async runLifecycle() {
    const settings = await this.systemSettingsService.get();
    const now = new Date();

    const { transitions, suspendedEmailed } = await this.applyStatusTransitions(
      settings,
      now,
    );
    const { marked: overdueMarked, emailed: overdueEmailed } =
      await this.markOverdueInvoices(now);
    const { invoices: autoInvoices, emailed: autoInvoiceEmailed } =
      settings.autoInvoiceEnabled
        ? await this.generateAutoInvoices(settings, now)
        : { invoices: [], emailed: 0 };

    return {
      runAt: now,
      transitions,
      overdueMarked,
      autoInvoices: autoInvoices.map((inv) => ({
        _id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        companyId: inv.companyId,
        amount: inv.amount,
        periodStart: inv.periodStart,
        periodEnd: inv.periodEnd,
      })),
      emails: {
        autoInvoices: autoInvoiceEmailed,
        overdue: overdueEmailed,
        suspended: suspendedEmailed,
      },
    };
  }

  // =================== status transitions ===================
  private async applyStatusTransitions(
    settings: any,
    now: Date,
  ): Promise<{
    transitions: Array<{
      companyId: string;
      companyName: string;
      from: string;
      to: string;
    }>;
    suspendedEmailed: number;
  }> {
    const {
      pastDueAfterDays = 0,
      suspendAfterDays = 7,
      archiveAfterDays = 30,
    } = settings;

    const transitions: Array<{
      companyId: string;
      companyName: string;
      from: string;
      to: string;
    }> = [];
    let suspendedEmailed = 0;

    // 1. active / trial companies with endDate in the past
    const activeOrTrial = await this.companyModel
      .find({
        status: { $in: ['trial', 'active'] },
        endDate: { $lt: now },
      })
      .exec();

    for (const company of activeOrTrial) {
      const daysPastEnd = (now.getTime() - company.endDate.getTime()) / DAY_MS;

      if (daysPastEnd >= suspendAfterDays) {
        await this.companyModel
          .findByIdAndUpdate(company._id, {
            $set: {
              status: 'suspended',
              suspendedAt: now,
              suspendedReason: 'Auto-suspended: subscription expired',
            },
          })
          .exec();
        transitions.push({
          companyId: company._id.toString(),
          companyName: company.name,
          from: company.status,
          to: 'suspended',
        });
        try {
          const ok = await this.sendSuspendedEmail(company);
          if (ok) suspendedEmailed++;
        } catch (err) {
          this.logger.error(
            `Failed to send suspension email for ${company.name}`,
            err as any,
          );
        }
      } else if (daysPastEnd >= pastDueAfterDays) {
        await this.companyModel
          .findByIdAndUpdate(company._id, { $set: { status: 'past_due' } })
          .exec();
        transitions.push({
          companyId: company._id.toString(),
          companyName: company.name,
          from: company.status,
          to: 'past_due',
        });
      }
    }

    // 2. past_due companies → suspended
    const pastDue = await this.companyModel
      .find({ status: 'past_due' })
      .exec();

    for (const company of pastDue) {
      const daysPastEnd = (now.getTime() - company.endDate.getTime()) / DAY_MS;
      if (daysPastEnd >= suspendAfterDays) {
        await this.companyModel
          .findByIdAndUpdate(company._id, {
            $set: {
              status: 'suspended',
              suspendedAt: now,
              suspendedReason: 'Auto-suspended: subscription expired',
            },
          })
          .exec();
        transitions.push({
          companyId: company._id.toString(),
          companyName: company.name,
          from: 'past_due',
          to: 'suspended',
        });
        try {
          const ok = await this.sendSuspendedEmail(company);
          if (ok) suspendedEmailed++;
        } catch (err) {
          this.logger.error(
            `Failed to send suspension email for ${company.name}`,
            err as any,
          );
        }
      }
    }

    // 3. suspended companies → archived
    const suspended = await this.companyModel
      .find({ status: 'suspended' })
      .exec();

    for (const company of suspended) {
      const anchor = company.suspendedAt ?? company.endDate;
      const daysSinceAnchor = (now.getTime() - anchor.getTime()) / DAY_MS;

      if (daysSinceAnchor >= archiveAfterDays) {
        await this.companyModel
          .findByIdAndUpdate(company._id, {
            $set: {
              status: 'archived',
              archivedAt: now,
              archiveReason: 'Auto-archived: long dormancy after suspension',
            },
          })
          .exec();
        transitions.push({
          companyId: company._id.toString(),
          companyName: company.name,
          from: 'suspended',
          to: 'archived',
        });
        // No email on archive — archiving is a dormancy action, not an active nudge
      }
    }

    return { transitions, suspendedEmailed };
  }

  // =================== overdue invoices ===================
  private async markOverdueInvoices(
    now: Date,
  ): Promise<{ marked: number; emailed: number }> {
    const toMark = await this.invoiceModel
      .find({ status: 'open', dueDate: { $lt: now } })
      .exec();

    if (toMark.length === 0) return { marked: 0, emailed: 0 };

    const result = await this.invoiceModel
      .updateMany(
        { _id: { $in: toMark.map((i) => i._id) } },
        { $set: { status: 'overdue' } },
      )
      .exec();

    let emailed = 0;
    for (const invoice of toMark) {
      try {
        const ok = await this.sendOverdueEmail(invoice);
        if (ok) emailed++;
      } catch (err) {
        this.logger.error(
          `Failed to send overdue email for ${invoice.invoiceNumber}`,
          err as any,
        );
      }
    }

    return { marked: result.modifiedCount ?? 0, emailed };
  }

  // =================== auto-invoice renewal ===================
  private async generateAutoInvoices(
    settings: any,
    now: Date,
  ): Promise<{ invoices: Invoice[]; emailed: number }> {
    const created: Invoice[] = [];
    let emailed = 0;
    const daysBefore = settings.autoInvoiceDaysBefore ?? 3;
    const threshold = addDays(now, daysBefore);

    const issuerId = await this.getSystemIssuerId();
    if (!issuerId) {
      this.logger.warn(
        'No active superadmin found — cannot auto-generate renewal invoices',
      );
      return { invoices: created, emailed };
    }

    const expiring = await this.companyModel
      .find({
        status: { $in: ['trial', 'active'] },
        endDate: { $gt: now, $lte: threshold },
      })
      .exec();

    for (const company of expiring) {
      const hasOpen = await this.invoiceModel
        .exists({
          companyId: company._id,
          status: { $in: ['open', 'overdue'] },
        })
        .exec();
      if (hasOpen) continue;

      try {
        const invoice = await this.billingService.createInvoice(
          {
            companyId: company._id.toString(),
            notes: 'Auto-generated renewal invoice',
          },
          issuerId,
        );
        created.push(invoice);

        // Try to email — failure shouldn't roll back invoice creation
        try {
          const result = await this.billingService.sendInvoiceEmailAsSystem(
            invoice._id.toString(),
          );
          if (result.sent) emailed++;
        } catch (emailErr) {
          this.logger.error(
            `Failed to email auto-invoice ${invoice.invoiceNumber}`,
            emailErr as any,
          );
        }
      } catch (err) {
        if (err instanceof ConflictException) {
          continue;
        }
        this.logger.warn(
          `Auto-invoice failed for company ${company._id}: ${(err as Error).message}`,
        );
      }
    }

    return { invoices: created, emailed };
  }

  private async getSystemIssuerId(): Promise<string | null> {
    const superadmin = await this.userModel
      .findOne({ role: 'superadmin', status: 'active' })
      .select('_id')
      .lean()
      .exec();
    return superadmin ? String((superadmin as any)._id) : null;
  }

  // =================== email: overdue reminder ===================
  private async sendOverdueEmail(invoice: Invoice): Promise<boolean> {
    const company = await this.companyModel
      .findById(invoice.companyId)
      .exec();
    if (!company) return false;

    const recipients = await this.billingService.getCompanyAdminEmails(
      invoice.companyId,
    );
    if (!recipients.length && company.email) recipients.push(company.email);
    if (!recipients.length) return false;

    const settings = await this.systemSettingsService.get();
    const appUrl = settings.appUrl.replace(/\/$/, '');
    const invoiceUrl = `${appUrl}/invoices/${invoice._id.toString()}`;

    const subject = `Overdue: Invoice ${invoice.invoiceNumber} is past due`;
    const greeting = `Hello ${escapeHtml(company.contactPerson || company.name)},`;

    const html = `
      <div style="font-family:Helvetica,Arial,sans-serif;color:#111827;max-width:600px;margin:0 auto;">
        <h2 style="color:#dc2626;margin-bottom:8px;">Invoice overdue</h2>
        <p>${greeting}</p>
        <p>Invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong> is now past its due date (${fmtDateShort(invoice.dueDate)}). Please settle it to avoid interruption to your account.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;border:1px solid #e5e7eb;">
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Invoice</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${escapeHtml(invoice.invoiceNumber)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Amount due</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:bold;">${fmtMoney(invoice.amount, invoice.currency)}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;background:#f9fafb;font-size:12px;color:#6b7280;text-transform:uppercase;font-weight:bold;">Due date</td>
            <td style="padding:8px 12px;text-align:right;">${fmtDateShort(invoice.dueDate)}</td>
          </tr>
        </table>
        <p style="margin-top:20px;">
          <a href="${invoiceUrl}" style="background:#dc2626;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">Pay now</a>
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
      `📧 Overdue reminder sent for ${invoice.invoiceNumber} to ${recipients.join(', ')}`,
    );
    return true;
  }

  // =================== email: account suspended ===================
  private async sendSuspendedEmail(company: Company): Promise<boolean> {
    const recipients = await this.billingService.getCompanyAdminEmails(
      company._id as Types.ObjectId,
    );
    if (!recipients.length && company.email) recipients.push(company.email);
    if (!recipients.length) return false;

    const settings = await this.systemSettingsService.get();
    const appUrl = settings.appUrl.replace(/\/$/, '');

    const subject = 'Your AgentPro account has been suspended';
    const greeting = `Hello ${escapeHtml(company.contactPerson || company.name)},`;

    const html = `
      <div style="font-family:Helvetica,Arial,sans-serif;color:#111827;max-width:600px;margin:0 auto;">
        <h2 style="color:#dc2626;margin-bottom:8px;">Account suspended</h2>
        <p>${greeting}</p>
        <p>Your AgentPro account for <strong>${escapeHtml(company.name)}</strong> has been suspended because the subscription expired on ${fmtDateShort(company.endDate)}.</p>
        <p>While suspended, your team has <strong>read-only</strong> access — you can view data but cannot create or edit records.</p>
        <p>To restore full access, please pay any outstanding invoices from your dashboard, or contact support.</p>
        <p style="margin-top:20px;">
          <a href="${appUrl}/billing" style="background:#2563eb;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">Go to billing</a>
        </p>
        <p style="font-size:12px;color:#6b7280;margin-top:20px;">
          Or paste this URL: <span style="word-break:break-all;">${appUrl}/billing</span>
        </p>
        <br/>
        <p style="color:#6b7280;font-size:12px;">Best regards,<br/>AgentPro Team</p>
      </div>
    `;

    await this.mailService.sendMail({ to: recipients, subject, html });
    this.logger.log(
      `📧 Suspension notice sent for ${company.name} to ${recipients.join(', ')}`,
    );
    return true;
  }
}