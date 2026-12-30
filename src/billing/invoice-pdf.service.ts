import { Injectable } from '@nestjs/common';
import {
  InvoiceDocumentProps,
  renderInvoiceDocument,
} from './pdf/invoice-document';

@Injectable()
export class InvoicePdfService {
  async render(props: InvoiceDocumentProps): Promise<Buffer> {
    return renderInvoiceDocument(props);
  }
}