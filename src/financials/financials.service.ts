import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, isValidObjectId, Model, Types } from 'mongoose';
import { Assignment } from '../assignments/schemas/assignment.schema';
import { Candidate } from '../candidates/schemas/candidate.schema';
import { Job } from '../jobs/schemas/job.schema';
import { LocalPartner } from '../partners/schemas/local-partner.schema';
import { OverseasPartner } from '../partners/schemas/overseas-partner.schema';
import { Company } from '../companies/company.schema';
import { FinancialTransaction } from './schemas/financial-transaction.schema';
import { num, priceJob, r2 } from './pricing';
import {
  AddChargeDto, AddPayableDto, PaymentPlanDto, PayoutDto, RecordAssignmentPaymentDto,
  RefundDto, WithdrawDto,
} from './dto/record-payment.dto';

type Id = Types.ObjectId;
const netPaid = (c: any) => r2(num(c.paidAmount) - num(c.refundedAmount));
const balanceOf = (c: any) => r2(num(c.amount) - netPaid(c)); // negative = refund owed
const total = (list: any[], fn: (x: any) => number) => r2(list.reduce((s, x) => s + fn(x), 0));
const owedKes = (p: any) => r2((num(p.amount) - num(p.paidAmount)) * num(p.estimatedRate || 1));
const costKes = (p: any) => r2(num(p.paidKes) + owedKes(p));
const fullName = (c: any) => (c ? `${c.firstName || ''} ${c.lastName || ''}`.trim() : 'Candidate');

function stageReached(a: any, stage?: string | null) {
  if (!stage) return true;
  const want = stage.toLowerCase().trim();
  return [a.currentStage, ...(a.stageHistory || []).map((h: any) => h.stage)]
    .some((s) => String(s || '').toLowerCase().trim() === want);
}

function isRefundable(a: any, c: any) {
  if (c.refundPolicy === 'refundable') return true;
  if (c.refundPolicy === 'until_stage') return !stageReached(a, c.refundUntilStage || '__never__');
  return false;
}

@Injectable()
export class FinancialsService {
  constructor(
    @InjectConnection() private connection: Connection,
    @InjectModel(Assignment.name) private assignments: Model<Assignment>,
    @InjectModel(Candidate.name) private candidates: Model<Candidate>,
    @InjectModel(Job.name) private jobs: Model<Job>,
    @InjectModel(LocalPartner.name) private locals: Model<LocalPartner>,
    @InjectModel(OverseasPartner.name) private overseas: Model<OverseasPartner>,
    @InjectModel(Company.name) private companies: Model<Company>,
    @InjectModel(FinancialTransaction.name) private txs: Model<FinancialTransaction>,
    @InjectModel('Charge') private charges: Model<any>,
    @InjectModel('Payable') private payables: Model<any>,
    @InjectModel('FinancialCounter') private counters: Model<any>,
  ) {}

  /* ───────── helpers ───────── */

  private transactions?: boolean;
  private queue: Promise<unknown> = Promise.resolve();

  private async supportsTransactions() {
    if (this.transactions === undefined) {
      const info: any = await this.connection.db!.admin().command({ hello: 1 });
      this.transactions = !!info.setName || info.msg === 'isdbgrid';
      if (!this.transactions) {
        console.warn('Financials: MongoDB is standalone, so money writes run without transactions.');
      }
    }
    return this.transactions;
  }

  /**
   * Replica set (e.g. Atlas): a real transaction.
   * Standalone (local development): writes run one at a time in this server process.
   * Every check is made before the first save, but a crash midway can leave a partial entry.
   */
  private async atomic<T>(work: (s: ClientSession) => Promise<T>): Promise<T> {
    if (!(await this.supportsTransactions())) {
      const run = this.queue.then(() => work(undefined as unknown as ClientSession));
      this.queue = run.catch(() => undefined);
      return run;
    }
    const session = await this.connection.startSession();
    try {
      let out: T;
      await session.withTransaction(async () => { out = await work(session); });
      return out!;
    } finally {
      await session.endSession();
    }
  }

  private async nextNumber(companyId: Id, prefix: 'INV' | 'RCT' | 'RFD', session: ClientSession) {
    const c: any = await this.counters.findOneAndUpdate(
      { _id: `${companyId}:${prefix}` },
      { $inc: { seq: 1 } },
      { new: true, upsert: true, session },
    );
    return `${prefix}-${String(c.seq).padStart(5, '0')}`;
  }

  private async findOwned(model: Model<any>, companyId: Id, id: string, label: string, session?: ClientSession): Promise<any> {
    const doc = isValidObjectId(id)
      ? await model.findOne({ _id: id, companyId }).session(session || null)
      : null;
    if (!doc) throw new NotFoundException(`${label} not found`);
    return doc;
  }

  private async partnerName(id: any, session: ClientSession) {
    if (!id) return 'Overseas agent';
    const p: any =
      (await this.overseas.findById(id).session(session).lean()) ||
      (await this.locals.findById(id).session(session).lean());
    return p?.agencyName || 'Overseas agent';
  }

  /** Keep the cached figures on the assignment in step with its charges. */
  private async sync(a: any, session: ClientSession) {
    const list = await this.charges.find({ assignmentId: a._id }).session(session);
    a.feeCharged = total(list, (c) => num(c.amount));
    a.amountPaid = total(list, netPaid);
    a.paymentStatus = a.amountPaid <= 0 ? 'unpaid' : a.amountPaid >= a.feeCharged ? 'paid' : 'partial';
    await a.save({ session });
  }

  /** Creates the charges and payables for an assignment, once. */
  async ensureBilled(companyId: Id, assignmentId: string) {
    await this.atomic(async (session) => {
      const a = await this.findOwned(this.assignments, companyId, assignmentId, 'Assignment', session);
      if (a.billedAt) return;
      await this.charges.deleteMany({ companyId, assignmentId: a._id }, { session });
      await this.payables.deleteMany({ companyId, assignmentId: a._id }, { session });
      const job: any = await this.jobs.findOne({ _id: a.jobId, companyId }).session(session).lean();
      const candidate: any = await this.candidates.findById(a.candidateId).session(session).lean();
      const target = candidate?.referredByPartnerId || candidate?.referredByPartnerName ? 'partner' : 'direct';
      const price = job ? priceJob(job, target) : null;
      // Assignments made before this release keep their single fee, so nothing is double billed
      const isNew = a.pricingVersion === 2;
      const invoiceNumber = await this.nextNumber(companyId, 'INV', session);
      const base = { companyId, assignmentId: a._id, candidateId: a.candidateId };
      const chargeBase = { ...base, jobId: a.jobId, invoiceNumber };
      const newCharges: any[] = [];
      const newPayables: any[] = [];

      const commission = num(a.feeCharged);
      if (commission > 0 || num(a.amountPaid) > 0) {
        newCharges.push({
          ...chargeBase, kind: 'commission', label: 'Commission', amount: commission,
          paidAmount: num(a.amountPaid),
          refundPolicy: job?.commissionRefundPolicy || 'refundable',
          refundUntilStage: job?.commissionRefundUntilStage || null,
        });
      }
      if (price && price.serviceCharge > 0) {
        const currency = job.serviceChargeCurrency || 'KES';
        const foreign = currency !== 'KES' && num(job.serviceChargeAmount) > 0;
        newPayables.push({
          ...base,
          payee: await this.partnerName(job.linkedPartnerId, session),
          label: 'Service charge',
          currency: foreign ? currency : 'KES',
          amount: foreign ? num(job.serviceChargeAmount) : price.serviceCharge,
          estimatedRate: foreign ? num(job.serviceChargeRate) : 1,
        });
      }
      if (price && isNew) {
        for (const item of [...price.included, ...price.separate]) {
          if (item.billing === 'separate' && item.price > 0) {
            newCharges.push({
              ...chargeBase, kind: 'item', label: item.name, amount: item.price,
              refundPolicy: item.refundPolicy, refundUntilStage: item.refundUntilStage,
            });
          }
          if (item.cost > 0) {
            newPayables.push({ ...base, payee: item.payeeName || item.name, label: item.name, amount: item.cost });
          }
        }
      }
      for (const c of newCharges) await this.charges.create([c], { session });
      for (const p of newPayables) await this.payables.create([p], { session });
      a.billedAt = new Date();
      await this.sync(a, session);
    });
  }

  private async backfill(companyId: Id) {
    const pending = await this.assignments.find({ companyId, billedAt: null }).select('_id').lean();
    for (const a of pending as any[]) await this.ensureBilled(companyId, String(a._id));
  }

  /* ───────── reads ───────── */

  async getSummary(companyId: Id) {
    await this.backfill(companyId);
    const [assignments, charges, payables, txs] = await Promise.all([
      this.assignments.find({ companyId })
        .populate('candidateId', 'firstName lastName phone referredByPartnerName')
        .populate('jobId', 'title').lean(),
      this.charges.find({ companyId }).lean(),
      this.payables.find({ companyId }).lean(),
      this.txs.find({ companyId, voidedAt: null }).lean(),
    ]);
    const byAssignment = new Map((assignments as any[]).map((a) => [String(a._id), a]));
    const group = (list: any[]) => {
      const m = new Map<string, any[]>();
      list.forEach((x) => m.set(String(x.assignmentId), [...(m.get(String(x.assignmentId)) || []), x]));
      return m;
    };

    const receivables: any[] = [];
    let totalOutstanding = 0, totalDueNow = 0, totalRefundsOwed = 0;
    for (const [id, list] of group(charges as any[])) {
      const a: any = byAssignment.get(id);
      if (!a) continue;
      const balance = total(list, (c) => Math.max(0, balanceOf(c)));
      const dueNow = total(list.filter((c) => stageReached(a, c.dueStage)), (c) => Math.max(0, balanceOf(c)));
      const refundDue = total(list, (c) => Math.max(0, -balanceOf(c)));
      totalOutstanding += balance; totalDueNow += dueNow; totalRefundsOwed += refundDue;
      if (balance > 0 || refundDue > 0) {
        receivables.push({
          assignmentId: id,
          candidateName: fullName(a.candidateId),
          candidatePhone: a.candidateId?.phone || null,
          jobTitle: a.jobId?.title || null,
          feeCharged: total(list, (c) => num(c.amount)),
          amountPaid: total(list, netPaid),
          balance, dueNow, refundDue,
          currentStage: a.currentStage,
          withdrawn: !!a.withdrawnAt,
        });
      }
    }

    const payableRows = (payables as any[])
      .filter((p) => num(p.amount) > num(p.paidAmount))
      .map((p) => ({
        ...p,
        outstanding: r2(p.amount - p.paidAmount),
        outstandingKes: owedKes(p),
        candidateName: fullName((byAssignment.get(String(p.assignmentId)) as any)?.candidateId),
      }));

    const billed = total(charges as any[], (c) => num(c.amount));
    const cost = total(payables as any[], costKes);
    const flow = (d: 'in' | 'out') => total((txs as any[]).filter((t) => t.direction === d), (t) => num(t.amount));
    return {
      totals: {
        totalBilled: billed,
        totalCollected: total(charges as any[], netPaid),
        totalOutstanding: r2(totalOutstanding),
        totalDueNow: r2(totalDueNow),
        totalRefundsOwed: r2(totalRefundsOwed),
        totalPayablesKes: total(payables as any[], owedKes),
        totalPassThrough: cost, // expected cost
        totalAgencyRevenue: r2(billed - cost), // expected profit
        cashPosition: r2(flow('in') - flow('out')),
      },
      receivables,
      payables: payableRows,
    };
  }

  async getAccount(companyId: Id, assignmentId: string) {
  await this.ensureBilled(companyId, assignmentId);

  const a: any = await this.assignments.findOne({
    _id: assignmentId,
    companyId,
  })
    .populate('candidateId', 'firstName lastName phone')
    .populate('jobId', 'title stages')
    .lean();

  if (!a) {
    throw new NotFoundException('Assignment not found');
  }

  const companyObjectId = new Types.ObjectId(String(companyId));
  const assignmentObjectId = new Types.ObjectId(String(assignmentId));

  const [charges, payables, transactions] = await Promise.all([
    this.charges.find({
      companyId: companyObjectId,
      assignmentId: assignmentObjectId,
    })
      .sort({ createdAt: 1 })
      .lean(),

    this.payables.find({
      companyId: companyObjectId,
      assignmentId: assignmentObjectId,
    })
      .sort({ createdAt: 1 })
      .lean(),

    this.txs.find({
      companyId: companyObjectId,
      assignmentId: assignmentObjectId,
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const rows = (charges as any[]).map((c) => ({
    ...c,
    netPaid: netPaid(c),
    balance: balanceOf(c),
    isDue: stageReached(a, c.dueStage),
    refundable: isRefundable(a, c),
  }));

  const billed = total(rows, (c) => num(c.amount));
  const cost = total(payables as any[], costKes);

  return {
    assignment: a,
    candidateName: fullName(a.candidateId),
    jobTitle: a.jobId?.title || '',
    stages: a.jobId?.stages || [],

    charges: rows,

    payables: (payables as any[]).map((p) => ({
      ...p,
      outstanding: r2(num(p.amount) - num(p.paidAmount)),
    })),

    transactions,

    totals: {
      billed,
      paid: total(rows, netPaid),
      balance: total(rows, (c) => Math.max(0, c.balance)),
      refundDue: total(rows, (c) => Math.max(0, -c.balance)),
      cost,
      profit: r2(billed - cost),
    },
  };
}

  async listPartners(companyId: Id) {
    const [local, overseas] = await Promise.all([
      this.locals.find({ companyId }).select('agencyName').lean(),
      this.overseas.find({ companyId }).select('agencyName').lean(),
    ]);
    const row = (type: string) => (p: any) => ({ id: String(p._id), name: p.agencyName, type });
    return [...(local as any[]).map(row('local')), ...(overseas as any[]).map(row('overseas'))];
  }

  async getJobPricing(companyId: Id, jobId: string) {
    const j: any = await this.findOwned(this.jobs, companyId, jobId, 'Job');
    return {
      serviceChargeCurrency: j.serviceChargeCurrency,
      serviceChargeAmount: j.serviceChargeAmount,
      serviceChargeRate: j.serviceChargeRate,
      partnerDiscount: j.partnerDiscount,
      discountPartnerIds: Array.from(j.discountPartnerIds || []),
      commissionRefundPolicy: j.commissionRefundPolicy,
      commissionRefundUntilStage: j.commissionRefundUntilStage || '',
    };
  }

  async listTransactions(companyId: Id) {
    return this.txs.find({ companyId }).populate('candidateId', 'firstName lastName').sort({ createdAt: -1 }).lean();
  }

  async listInvoices(companyId: Id) {
    await this.backfill(companyId);
    const list: any[] = await this.charges.find({ companyId })
      .populate('candidateId', 'firstName lastName').sort({ createdAt: -1 }).lean();
    const map = new Map<string, any>();
    for (const c of list) {
      const row = map.get(c.invoiceNumber) || {
        number: c.invoiceNumber, issuedAt: c.createdAt, candidateName: fullName(c.candidateId),
        amount: 0, paid: 0, balance: 0,
      };
      row.amount = r2(row.amount + c.amount);
      row.paid = r2(row.paid + netPaid(c));
      row.balance = r2(row.balance + balanceOf(c));
      map.set(c.invoiceNumber, row);
    }
    return Array.from(map.values());
  }

  private async letterhead(companyId: Id) {
    const c: any = await this.companies.findById(companyId).lean();
    return {
      name: c?.name, address: c?.address, phone: c?.phone, email: c?.email,
      logoUrl: c?.settings?.logoUrl || null,
    };
  }

  // Documents show only what the candidate is charged, never the agency's costs
  async getInvoice(companyId: Id, number: string) {
    const lines: any[] = await this.charges.find({ companyId, invoiceNumber: number })
      .populate('candidateId', 'firstName lastName phone').populate('jobId', 'title').lean();
    if (!lines.length) throw new NotFoundException('Invoice not found');
    return {
      company: await this.letterhead(companyId),
      number,
      issuedAt: lines[0].createdAt,
      candidateName: fullName(lines[0].candidateId),
      candidatePhone: lines[0].candidateId?.phone,
      jobTitle: lines[0].jobId?.title,
      lines: lines.map((c) => ({
        label: c.label, amount: c.amount, paid: netPaid(c), balance: balanceOf(c),
        dueStage: c.dueStage, refundPolicy: c.refundPolicy, refundUntilStage: c.refundUntilStage,
      })),
    };
  }

  async getReceipt(companyId: Id, id: string) {
    const tx: any = isValidObjectId(id)
      ? await this.txs.findOne({ _id: id, companyId, receiptNumber: { $ne: null } })
          .populate('candidateId', 'firstName lastName phone').lean()
      : null;
    if (!tx) throw new NotFoundException('Receipt not found');
    return {
      company: await this.letterhead(companyId),
      tx,
      candidateName: fullName(tx.candidateId),
      candidatePhone: tx.candidateId?.phone,
    };
  }

  /* ───────── money in / out ───────── */

  async recordAssignmentPayment(companyId: Id, assignmentId: string, dto: RecordAssignmentPaymentDto, userId: string) {
    await this.ensureBilled(companyId, assignmentId);
    return this.atomic(async (session) => {
      const a = await this.findOwned(this.assignments, companyId, assignmentId, 'Assignment', session);
      const list: any[] = await this.charges.find({ companyId, assignmentId: a._id }).sort({ createdAt: 1 }).session(session);

      let allocations = dto.allocations;
      if (!allocations?.length) {
        // no split given: pay what is due first, oldest first
        let left = dto.amount;
        allocations = [];
        const ordered = [...list].sort((x, y) => Number(stageReached(a, y.dueStage)) - Number(stageReached(a, x.dueStage)));
        for (const c of ordered) {
          const take = r2(Math.min(left, Math.max(0, balanceOf(c))));
          if (take > 0) { allocations.push({ chargeId: String(c._id), amount: take }); left = r2(left - take); }
        }
      }
      if (total(allocations, (x) => x.amount) !== r2(dto.amount)) {
        throw new BadRequestException('The amount is more than the balance, or does not match the split');
      }

      const lines: any[] = [];
      const changed = new Set<any>();
      for (const al of allocations) {
        const c = list.find((x) => String(x._id) === al.chargeId);
        if (!c) throw new BadRequestException('Charge not found on this candidate');
        if (al.amount > balanceOf(c)) throw new BadRequestException(`${c.label}: only KES ${balanceOf(c)} is outstanding`);
        c.paidAmount = r2(c.paidAmount + al.amount);
        changed.add(c);
        lines.push({ chargeId: c._id, label: c.label, invoiceNumber: c.invoiceNumber, amount: al.amount });
      }
      for (const c of changed) await c.save({ session });

      const [tx] = await this.txs.create([{
        companyId, assignmentId: a._id, candidateId: a.candidateId, partnerId: a.partnerId || null,
        type: 'candidate_payment', direction: 'in', amount: dto.amount,
        method: dto.method, reference: dto.reference, notes: dto.notes,
        receiptNumber: await this.nextNumber(companyId, 'RCT', session),
        allocations: lines,
        balanceAfter: total(list, (c) => Math.max(0, balanceOf(c))),
        recordedBy: new Types.ObjectId(userId),
      }], { session });
      await this.sync(a, session);
      return { transactionId: tx._id, receiptNumber: tx.receiptNumber, amountPaid: a.amountPaid, paymentStatus: a.paymentStatus };
    });
  }

  async refund(companyId: Id, assignmentId: string, dto: RefundDto, userId: string) {
    return this.atomic(async (session) => {
      const a = await this.findOwned(this.assignments, companyId, assignmentId, 'Assignment', session);
      const lines: any[] = [];
      const changed = new Map<string, any>();
      for (const al of dto.allocations) {
        const c = changed.get(al.chargeId) ||
          (await this.findOwned(this.charges, companyId, al.chargeId, 'Charge', session));
        if (String(c.assignmentId) !== String(a._id)) throw new BadRequestException('Charge belongs to another candidate');
        const credit = r2(-balanceOf(c));
        if (al.amount > credit) throw new BadRequestException(`${c.label}: refund due is KES ${Math.max(0, credit)}`);
        c.refundedAmount = r2(c.refundedAmount + al.amount);
        changed.set(al.chargeId, c);
        lines.push({ chargeId: c._id, label: c.label, invoiceNumber: c.invoiceNumber, amount: al.amount });
      }
      if (!lines.length) throw new BadRequestException('Nothing to refund');
      for (const c of changed.values()) await c.save({ session });
      const [tx] = await this.txs.create([{
        companyId, assignmentId: a._id, candidateId: a.candidateId,
        type: 'refund', direction: 'out', amount: total(lines, (l) => l.amount),
        method: dto.method, reference: dto.reference, notes: dto.notes,
        receiptNumber: await this.nextNumber(companyId, 'RFD', session),
        allocations: lines, recordedBy: new Types.ObjectId(userId),
      }], { session });
      await this.sync(a, session);
      return { transactionId: tx._id };
    });
  }

  async addCharge(companyId: Id, assignmentId: string, dto: AddChargeDto) {
    await this.ensureBilled(companyId, assignmentId);
    return this.atomic(async (session) => {
      const a = await this.findOwned(this.assignments, companyId, assignmentId, 'Assignment', session);
      if (a.withdrawnAt) throw new BadRequestException('This candidate has withdrawn');
      const base = { companyId, assignmentId: a._id, candidateId: a.candidateId };
      await this.charges.create([{
        ...base, jobId: a.jobId, kind: 'custom', label: dto.label, amount: dto.amount,
        invoiceNumber: await this.nextNumber(companyId, 'INV', session),
        dueStage: dto.dueStage || null,
        refundPolicy: dto.refundPolicy || 'non_refundable',
        refundUntilStage: dto.refundUntilStage || null,
      }], { session });
      if (num(dto.actualCost) > 0) {
        await this.payables.create([{ ...base, payee: dto.payee || dto.label, label: dto.label, amount: dto.actualCost }], { session });
      }
      await this.sync(a, session);
      return { ok: true };
    });
  }

  /** "Deposit now, balance on visa". A deposit of 0 means everything is due at that stage. */
  async setPlan(companyId: Id, assignmentId: string, dto: PaymentPlanDto) {
    return this.atomic(async (session) => {
      const a = await this.findOwned(this.assignments, companyId, assignmentId, 'Assignment', session);
      if (a.withdrawnAt) throw new BadRequestException('This candidate has withdrawn');
      const c = await this.findOwned(this.charges, companyId, dto.chargeId, 'Charge', session);
      if (String(c.assignmentId) !== String(a._id)) throw new BadRequestException('Charge belongs to another candidate');
      if (dto.deposit === 0) {
        if (netPaid(c) > 0) throw new BadRequestException('Money has been paid, so enter a deposit that covers it');
        c.dueStage = dto.balanceDueStage;
        await c.save({ session });
      } else {
        if (dto.deposit >= c.amount || dto.deposit < netPaid(c)) {
          throw new BadRequestException('Deposit must be below the charge and at least what is already paid');
        }
        const { _id, createdAt, updatedAt, ...copy } = c.toObject();
        await this.charges.create([{
          ...copy, label: `${c.label} balance`, amount: r2(c.amount - dto.deposit),
          paidAmount: 0, refundedAmount: 0, dueStage: dto.balanceDueStage,
        }], { session });
        c.label = `${c.label} deposit`;
        c.amount = dto.deposit;
        c.dueStage = null;
        await c.save({ session });
      }
      return { ok: true };
    });
  }

  async addPayable(companyId: Id, assignmentId: string, dto: AddPayableDto) {
    await this.ensureBilled(companyId, assignmentId);
    const a = await this.findOwned(this.assignments, companyId, assignmentId, 'Assignment');
    const currency = dto.currency || 'KES';
    if (currency !== 'KES' && !dto.rate) throw new BadRequestException('Exchange rate is required');
    await this.payables.create({
      companyId, assignmentId: a._id, candidateId: a.candidateId, label: dto.label, payee: dto.payee,
      amount: dto.amount, currency, estimatedRate: currency === 'KES' ? 1 : dto.rate,
    });
    return { ok: true };
  }

  async payout(companyId: Id, payableId: string, dto: PayoutDto, userId: string) {
    return this.atomic(async (session) => {
      const p = await this.findOwned(this.payables, companyId, payableId, 'Payable', session);
      if (dto.amount > r2(p.amount - p.paidAmount)) throw new BadRequestException('Amount is more than what is owed');
      if (p.currency !== 'KES' && !dto.exchangeRate) throw new BadRequestException('Enter the exchange rate you paid at');
      const rate = p.currency === 'KES' ? 1 : dto.exchangeRate!;
      const kes = r2(dto.amount * rate);
      p.paidAmount = r2(p.paidAmount + dto.amount);
      p.paidKes = r2(p.paidKes + kes);
      await p.save({ session });
      await this.txs.create([{
        companyId, assignmentId: p.assignmentId, candidateId: p.candidateId, payableId: p._id,
        type: p.label === 'Service charge' ? 'partner_payout' : 'vendor_payment',
        direction: 'out', amount: kes, payee: p.payee,
        foreignAmount: dto.amount, foreignCurrency: p.currency, exchangeRate: rate,
        method: dto.method, reference: dto.reference, notes: dto.notes,
        recordedBy: new Types.ObjectId(userId),
      }], { session });
      return { ok: true };
    });
  }

  /** For entries made by mistake. The record stays, marked void. */
  async voidTransaction(companyId: Id, id: string, reason: string) {
    return this.atomic(async (session) => {
      const tx = await this.findOwned(this.txs, companyId, id, 'Transaction', session);
      if (tx.voidedAt) throw new BadRequestException('Already voided');
      if (tx.payableId) {
        const p = await this.findOwned(this.payables, companyId, String(tx.payableId), 'Payable', session);
        p.paidAmount = r2(p.paidAmount - tx.foreignAmount);
        p.paidKes = r2(p.paidKes - tx.amount);
        await p.save({ session });
      } else {
        if (!tx.allocations?.length) throw new BadRequestException('Entries from before this release cannot be voided');
        const changed = new Map<string, any>();
        for (const al of tx.allocations) {
          const key = String(al.chargeId);
          const c = changed.get(key) || (await this.findOwned(this.charges, companyId, key, 'Charge', session));
          if (tx.type === 'refund') c.refundedAmount = r2(c.refundedAmount - al.amount);
          else c.paidAmount = r2(c.paidAmount - al.amount);
          if (netPaid(c) < 0) throw new BadRequestException('Void the related refund first');
          changed.set(key, c);
        }
        for (const c of changed.values()) await c.save({ session });
      }
      tx.voidedAt = new Date();
      tx.voidReason = reason;
      await tx.save({ session });
      if (tx.assignmentId) {
        const a = await this.findOwned(this.assignments, companyId, String(tx.assignmentId), 'Assignment', session);
        await this.sync(a, session);
      }
      return { ok: true };
    });
  }

  async withdraw(companyId: Id, assignmentId: string, dto: WithdrawDto) {
    await this.ensureBilled(companyId, assignmentId);
    return this.atomic(async (session) => {
      const a = await this.findOwned(this.assignments, companyId, assignmentId, 'Assignment', session);
      if (a.withdrawnAt) throw new BadRequestException('Already withdrawn');
      const list: any[] = await this.charges.find({ companyId, assignmentId: a._id }).session(session);
      for (const c of list) {
        const chosen = dto.retain.find((r) => r.chargeId === String(c._id));
        const keep = chosen ? chosen.amount : isRefundable(a, c) ? 0 : netPaid(c);
        if (keep > netPaid(c)) throw new BadRequestException(`${c.label}: cannot keep more than was paid`);
        c.amount = keep; // what the agency retains; anything paid above it is refund due
      }
      for (const c of list) await c.save({ session });
      const payables: any[] = await this.payables.find({ companyId, assignmentId: a._id }).session(session);
      for (const p of payables) {
        if (dto.keepPayableIds?.includes(String(p._id))) continue;
        p.amount = p.paidAmount; // cancel the unpaid part
        await p.save({ session });
      }
      a.withdrawnAt = new Date();
      a.withdrawalReason = dto.reason;
      await this.sync(a, session);
      await this.candidates.updateOne({ _id: a.candidateId, companyId }, { $set: { status: 'inactive' } }, { session });
      await this.jobs.updateOne({ _id: a.jobId, companyId, status: 'filled' }, { $set: { status: 'open' } }, { session });
      return { ok: true };
    });
  }

  /** Called before an assignment is deleted. */
  async removeIfUnused(companyId: Id, assignmentId: string): Promise<boolean> {
    if (await this.txs.exists({ companyId, assignmentId })) return false;
    await this.charges.deleteMany({ companyId, assignmentId });
    await this.payables.deleteMany({ companyId, assignmentId });
    return true;
  }
}
