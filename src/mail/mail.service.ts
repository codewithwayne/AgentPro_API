import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

export interface MailAttachment {
  filename: string;
  content: string; // base64 encoded
}

export interface SendMailInput {
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
  attachments?: MailAttachment[];
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend: Resend | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    this.from =
      this.config.get<string>('MAIL_FROM') ?? 'AgentPro <onboarding@resend.dev>';

    if (apiKey) {
      this.resend = new Resend(apiKey);
    } else {
      this.resend = null;
      this.logger.warn('⚠️ RESEND_API_KEY is not set — emails will fail to send');
    }
  }

  async sendMail(input: SendMailInput): Promise<{ id: string }> {
    if (!this.resend) {
      throw new Error('Mail service not configured (missing RESEND_API_KEY)');
    }

    const { data, error } = await this.resend.emails.send({
      from: this.from,
      to: input.to,
      cc: input.cc,
      bcc: input.bcc,
      subject: input.subject,
      html: input.html,
      replyTo: input.replyTo,
      attachments: input.attachments,
    });

    if (error) {
      this.logger.error(
        `Resend send failed: ${error.name ?? 'unknown'} — ${error.message ?? JSON.stringify(error)}`,
      );
      throw new Error(error.message ?? 'Failed to send email');
    }

    const toList = Array.isArray(input.to) ? input.to.join(', ') : input.to;
    const ccList =
      input.cc && input.cc.length
        ? Array.isArray(input.cc)
          ? input.cc.join(', ')
          : input.cc
        : null;
    this.logger.log(
      `📨 Email sent via Resend to ${toList}${ccList ? ` (cc: ${ccList})` : ''} — id=${data?.id}`,
    );
    return { id: data?.id ?? '' };
  }

  async sendTest(to: string): Promise<{ id: string }> {
    return this.sendMail({
      to,
      subject: 'AgentPro — Resend test email',
      html: `
        <h2>Resend is working ✅</h2>
        <p>This is a test email from your AgentPro backend.</p>
        <p>If you're reading this, your mail configuration is correct.</p>
        <p style="color:#6b7280;font-size:12px;">Sent at ${new Date().toISOString()}</p>
      `,
    });
  }
}