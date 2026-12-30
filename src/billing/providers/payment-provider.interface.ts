export interface InitiatePaymentResult {
  providerRef: string; // e.g. CheckoutRequestID
  customerMessage?: string;
}

export interface QueryPaymentResult {
  providerRef: string;
  status: 'pending' | 'success' | 'failed';
  providerReceipt?: string;
  failureReason?: string;
}

export interface PaymentProvider {
  readonly name: string;
  initiate(invoiceId: string, amount: number, phone: string, reference: string): Promise<InitiatePaymentResult>;
  queryStatus(providerRef: string): Promise<QueryPaymentResult>;
  handleCallback(payload: any): Promise<QueryPaymentResult>;
}