import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly apiKey: string;
  private readonly senderEmail: string;
  private readonly senderName: string;
  private readonly apiUrl = 'https://api.brevo.com/v3/smtp/email';

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('BREVO_API_KEY', '');
    this.senderEmail = this.configService.get<string>('BREVO_SENDER_EMAIL', 'noreply@yourdomain.com');
    this.senderName = this.configService.get<string>('BREVO_SENDER_NAME', 'Your App Name');
  }

  async sendMail(data: {
    to: { email: string; name?: string }[];
    subject: string;
    htmlContent: string;
    replyTo?: { email: string; name?: string };
  }) {
    try {
      const payload = {
        sender: { email: this.senderEmail, name: this.senderName },
        to: data.to,
        subject: data.subject,
        htmlContent: data.htmlContent,
        ...(data.replyTo && { replyTo: data.replyTo }),
      };

      const response = await axios.post(this.apiUrl, payload, {
        headers: {
          'api-key': this.apiKey,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      });

      this.logger.log(`Email sent to ${data.to.map(t => t.email).join(', ')} - MessageId: ${response.data?.messageId}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send email: ${error.response?.data?.message || error.message}`, error.stack);
      return false;
    }
  }
}