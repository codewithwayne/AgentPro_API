import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';

export interface InvoiceDocumentProps {
  invoice: {
    _id?: string;
    invoiceNumber: string;
    description: string;
    amount: number;
    currency: string;
    status: string;
    issueDate: string | Date;
    dueDate: string | Date;
    paidAt?: string | Date | null;
    periodStart: string | Date;
    periodEnd: string | Date;
    planSnapshot: {
      name: string;
      code: string;
      price: number;
      currency: string;
      billingCycle: string;
    };
    notes?: string | null;
  };
  company: {
    name: string;
    companyCode: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
  };
  appUrl: string;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function fmtDate(d: string | Date): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${String(date.getUTCDate()).padStart(2, '0')} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function fmtAmount(n: number, currency: string): string {
  const num = n.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${currency} ${num}`;
}

function statusStyle(status: string) {
  switch (status) {
    case 'paid':
      return { bg: '#dcfce7', fg: '#166534', label: 'PAID' };
    case 'overdue':
      return { bg: '#fee2e2', fg: '#991b1b', label: 'OVERDUE' };
    case 'cancelled':
      return { bg: '#f3f4f6', fg: '#374151', label: 'CANCELLED' };
    default:
      return { bg: '#fef3c7', fg: '#92400e', label: 'OPEN' };
  }
}

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 10,
    fontFamily: 'Helvetica',
    color: '#111827',
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 30,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  brand: { fontSize: 18, fontWeight: 'bold', color: '#2563eb' },
  brandSub: { fontSize: 9, color: '#6b7280', marginTop: 4 },
  invoiceTitleWrap: { alignItems: 'flex-end' },
  invoiceTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#111827',
    letterSpacing: 2,
  },
  invoiceNumber: { fontSize: 10, color: '#6b7280', marginTop: 4 },
  badge: {
    fontSize: 9,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 3,
    marginTop: 8,
    letterSpacing: 1,
  },
  row: { flexDirection: 'row', marginBottom: 20 },
  col: { flex: 1 },
  colRight: { flex: 1, alignItems: 'flex-end' },
  sectionTitle: {
    fontSize: 9,
    color: '#6b7280',
    textTransform: 'uppercase',
    marginBottom: 6,
    letterSpacing: 1,
    fontWeight: 'bold',
  },
  bodyLine: { fontSize: 10, lineHeight: 1.6, color: '#374151' },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
    fontSize: 10,
    width: 200,
  },
  metaLabel: { color: '#6b7280' },
  metaValue: { color: '#111827', fontWeight: 'bold' },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f9fafb',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#e5e7eb',
  },
  tableHeaderCell: {
    fontSize: 9,
    color: '#374151',
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  colDescription: { flex: 3, fontSize: 10, color: '#111827' },
  colCycle: { flex: 1, fontSize: 10, color: '#374151', textAlign: 'center' },
  colAmount: {
    flex: 1,
    fontSize: 10,
    color: '#111827',
    textAlign: 'right',
    fontWeight: 'bold',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: '#111827',
  },
  totalLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    marginRight: 20,
    color: '#374151',
    paddingTop: 4,
  },
  totalAmount: { fontSize: 16, fontWeight: 'bold', color: '#111827' },
  notesBox: {
    marginTop: 20,
    padding: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 4,
  },
  notesLabel: {
    fontSize: 9,
    color: '#6b7280',
    fontWeight: 'bold',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  notesText: { fontSize: 10, color: '#374151', lineHeight: 1.5 },
  payBox: {
    marginTop: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 4,
  },
  payLabel: {
    fontSize: 9,
    color: '#6b7280',
    fontWeight: 'bold',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  payText: { fontSize: 10, color: '#374151', lineHeight: 1.5 },
  payUrl: { fontSize: 10, color: '#2563eb', marginTop: 2 },
  footer: {
    position: 'absolute',
    bottom: 30,
    left: 40,
    right: 40,
    textAlign: 'center',
    fontSize: 8,
    color: '#9ca3af',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
});

export function InvoiceDocument({
  invoice,
  company,
  appUrl,
}: InvoiceDocumentProps) {
  const status = statusStyle(invoice.status);
  const cycleLabel =
    invoice.planSnapshot?.billingCycle === 'yearly' ? 'Yearly' : 'Monthly';
  const cleanAppUrl = appUrl.replace(/\/$/, '');
  const invoiceUrl = invoice._id
    ? `${cleanAppUrl}/invoices/${invoice._id}`
    : cleanAppUrl;

  return (
    <Document
      title={`Invoice ${invoice.invoiceNumber}`}
      author="AgentPro"
      subject={`Invoice ${invoice.invoiceNumber} — ${company.name}`}
    >
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>AgentPro</Text>
            <Text style={styles.brandSub}>Recruitment Management</Text>
          </View>
          <View style={styles.invoiceTitleWrap}>
            <Text style={styles.invoiceTitle}>INVOICE</Text>
            <Text style={styles.invoiceNumber}>{invoice.invoiceNumber}</Text>
            <Text
              style={[
                styles.badge,
                { backgroundColor: status.bg, color: status.fg },
              ]}
            >
              {status.label}
            </Text>
          </View>
        </View>

        {/* Bill to + Details */}
        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.sectionTitle}>Bill To</Text>
            <Text style={[styles.bodyLine, { fontWeight: 'bold' }]}>
              {company.name}
            </Text>
            <Text style={styles.bodyLine}>Code: {company.companyCode}</Text>
            {company.contactPerson ? (
              <Text style={styles.bodyLine}>{company.contactPerson}</Text>
            ) : null}
            {company.email ? (
              <Text style={styles.bodyLine}>{company.email}</Text>
            ) : null}
            {company.phone ? (
              <Text style={styles.bodyLine}>{company.phone}</Text>
            ) : null}
            {company.address ? (
              <Text style={styles.bodyLine}>{company.address}</Text>
            ) : null}
          </View>
          <View style={styles.colRight}>
            <Text style={styles.sectionTitle}>Invoice Details</Text>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Issued:</Text>
              <Text style={styles.metaValue}>
                {fmtDate(invoice.issueDate)}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Due:</Text>
              <Text style={styles.metaValue}>{fmtDate(invoice.dueDate)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Period:</Text>
              <Text style={styles.metaValue}>
                {fmtDate(invoice.periodStart)} – {fmtDate(invoice.periodEnd)}
              </Text>
            </View>
            {invoice.status === 'paid' && invoice.paidAt ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Paid:</Text>
                <Text style={styles.metaValue}>{fmtDate(invoice.paidAt)}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Line items */}
        <View style={styles.tableHeader}>
          <Text style={[styles.tableHeaderCell, { flex: 3 }]}>Description</Text>
          <Text
            style={[styles.tableHeaderCell, { flex: 1, textAlign: 'center' }]}
          >
            Cycle
          </Text>
          <Text
            style={[styles.tableHeaderCell, { flex: 1, textAlign: 'right' }]}
          >
            Amount
          </Text>
        </View>
        <View style={styles.tableRow}>
          <Text style={styles.colDescription}>{invoice.description}</Text>
          <Text style={styles.colCycle}>{cycleLabel}</Text>
          <Text style={styles.colAmount}>
            {fmtAmount(invoice.amount, invoice.currency)}
          </Text>
        </View>

        {/* Total */}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>TOTAL</Text>
          <Text style={styles.totalAmount}>
            {fmtAmount(invoice.amount, invoice.currency)}
          </Text>
        </View>

        {/* Notes */}
        {invoice.notes ? (
          <View style={styles.notesBox}>
            <Text style={styles.notesLabel}>Notes</Text>
            <Text style={styles.notesText}>{invoice.notes}</Text>
          </View>
        ) : null}

        {/* Payment instructions */}
        <View style={styles.payBox}>
          <Text style={styles.payLabel}>Payment Instructions</Text>
          <Text style={styles.payText}>
            {invoice.status === 'paid'
              ? 'This invoice has been paid in full. Thank you for your business.'
              : `Please pay this invoice by ${fmtDate(invoice.dueDate)}. Payment can be made via your AgentPro dashboard:`}
          </Text>
          {invoice.status !== 'paid' ? (
            <Text style={styles.payUrl}>{invoiceUrl}</Text>
          ) : null}
        </View>

        {/* Footer */}
        <Text style={styles.footer}>AgentPro · {cleanAppUrl}</Text>
      </Page>
    </Document>
  );
}

/**
 * Render the invoice document to a PDF Buffer.
 * Kept in this .tsx file so JSX is available.
 */
export async function renderInvoiceDocument(
  props: InvoiceDocumentProps,
): Promise<Buffer> {
  // Lazy require avoids pulling @react-pdf/renderer at module load if ever needed.
  const { renderToBuffer } = await import('@react-pdf/renderer');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return renderToBuffer(<InvoiceDocument {...props} /> as any);
}