import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  InitiatePaymentResult,
  PaymentProvider,
  QueryPaymentResult,
} from './payment-provider.interface';

/**
 * M-Pesa Daraja STK Push adapter — STUB.
 *
 * Once you have Daraja credentials (consumerKey, consumerSecret, shortcode,
 * passcode, callbackUrl), implement the three methods below against the
 * Safaricom API. The rest of the billing module does not need to change.
 */
@Injectable()
export class MpesaProvider implements PaymentProvider {
  readonly name = 'mpesa';

  constructor(private readonly config: ConfigService) {}

  private isConfigured(): boolean {
    return Boolean(
      this.config.get('MPESA_CONSUMER_KEY') &&
        this.config.get('MPESA_CONSUMER_SECRET') &&
        this.config.get('MPESA_SHORTCODE') &&
        this.config.get('MPESA_PASSKEY') &&
        this.config.get('MPESA_CALLBACK_URL'),
    );
  }

  async initiate(
    invoiceId: string,
    amount: number,
    phone: string,
    reference: string,
  ): Promise<InitiatePaymentResult> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'M-Pesa payments are not configured yet. Please pay via bank transfer or contact support.',
      );
    }
    throw new ServiceUnavailableException('M-Pesa provider not implemented yet');
  }

  async queryStatus(providerRef: string): Promise<QueryPaymentResult> {
    throw new ServiceUnavailableException('M-Pesa provider not implemented yet');
  }

  async handleCallback(payload: any): Promise<QueryPaymentResult> {
    throw new ServiceUnavailableException('M-Pesa provider not implemented yet');
  }
}