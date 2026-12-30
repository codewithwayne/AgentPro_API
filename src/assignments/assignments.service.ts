import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Assignment } from './schemas/assignment.schema';
import { Candidate } from '../candidates/schemas/candidate.schema';
import { Job } from '../jobs/schemas/job.schema';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateStageDto } from './dto/update-stage.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { StageTemplatesService } from '../stage-templates/stage-templates.service';
import { FinancialsService } from '../financials/financials.service';
import { priceJob } from '../financials/pricing';

const CANDIDATE_FIELDS = 'firstName lastName email phone photoUrl status referredByPartnerId referredByPartnerName';
const JOB_FIELDS =
  'title location country currency fixedSalary salaryKes requiredNumber stages status linkedPartnerId requiredDocuments';

@Injectable()
export class AssignmentsService {
  constructor(
    @InjectModel(Assignment.name) private assignmentModel: Model<Assignment>,
    @InjectModel(Candidate.name) private candidateModel: Model<Candidate>,
    @InjectModel(Job.name) private jobModel: Model<Job>,
    private readonly stageTemplatesService: StageTemplatesService,
    private readonly financials: FinancialsService,
  ) {}

  async create(companyId: Types.ObjectId, dto: CreateAssignmentDto): Promise<any> {
    if (!isValidObjectId(dto.candidateId) || !isValidObjectId(dto.jobId)) {
      throw new BadRequestException('Invalid candidateId or jobId');
    }
    const candidateId = new Types.ObjectId(dto.candidateId);
    const jobId = new Types.ObjectId(dto.jobId);

    const candidate: any = await this.candidateModel.findOne({ _id: candidateId, companyId });
    if (!candidate) throw new BadRequestException('Candidate not found or does not belong to your company');
    const job: any = await this.jobModel.findOne({ _id: jobId, companyId });
    if (!job) throw new BadRequestException('Job not found or does not belong to your company');

    if (await this.assignmentModel.exists({ companyId, candidateId, jobId })) {
      throw new ConflictException('Assignment already exists for this candidate and job');
    }
    if (await this.assignmentModel.exists({ companyId, candidateId, withdrawnAt: null })) {
      throw new ConflictException(
        'Candidate is already assigned to another job. Remove them from the current assignment before reassigning.',
      );
    }
    const required = job.requiredNumber || 1;
    const currentCount = await this.assignmentModel.countDocuments({ companyId, jobId, withdrawnAt: null });
    if (currentCount >= required) {
      throw new ConflictException(`Job is full — all ${required} required slot(s) are filled`);
    }
    if (job.status === 'closed' || job.status === 'on hold') {
      throw new ConflictException(`Cannot assign to a job with status "${job.status}"`);
    }

    const stages = job.stages?.length ? job.stages : (await this.stageTemplatesService.getDefault()).stages;
    const target = candidate.referredByPartnerId || candidate.referredByPartnerName ? 'partner' : 'direct';
    const price = priceJob(job, target, candidate.referredByPartnerId || null);
    const feeCharged = dto.feeCharged ?? price.commission;

    const assignment = await this.assignmentModel.create({
      companyId,
      candidateId,
      jobId,
      partnerId: candidate.referredByPartnerId || job.linkedPartnerId || null,
      currentStage: stages[0],
      assignedAt: new Date(),
      stageHistory: [{ stage: stages[0], changedAt: new Date(), note: 'Assigned to job' }],
      feeCharged: Number(feeCharged),
      feeBreakdown: dto.feeBreakdown || {
        serviceCharge: price.serviceCharge,
        passThroughTotal: price.cost,
        markup: price.markup,
        agencyRevenueTotal: price.profit,
        total: price.total,
      },
      pricingVersion: 2,
      notes: dto.notes,
    });

    await this.financials.ensureBilled(companyId, String(assignment._id));

    candidate.status = 'placed';
    await candidate.save();

    if (currentCount + 1 >= required && job.status !== 'filled') {
      job.status = 'filled';
      job.filledDate = new Date();
      await job.save();
    }
    return this.findOne(String(assignment._id), companyId);
  }

  async findAll(companyId: Types.ObjectId, filters?: any): Promise<any[]> {
    const query: any = { companyId };
    for (const key of ['candidateId', 'jobId', 'partnerId']) {
      if (filters?.[key] && isValidObjectId(filters[key])) query[key] = new Types.ObjectId(filters[key]);
    }
    if (filters?.currentStage) query.currentStage = filters.currentStage;
    return this.assignmentModel.find(query)
      .populate('candidateId', CANDIDATE_FIELDS)
      .populate('jobId', JOB_FIELDS)
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  async findOne(id: string, companyId: Types.ObjectId): Promise<any> {
    if (!isValidObjectId(id)) throw new NotFoundException('Assignment not found');
    const assignment = await this.assignmentModel.findOne({ _id: id, companyId })
      .populate('candidateId', CANDIDATE_FIELDS)
      .populate('jobId', JOB_FIELDS)
      .lean()
      .exec();
    if (!assignment) throw new NotFoundException('Assignment not found');
    return assignment;
  }

  async updateStage(id: string, companyId: Types.ObjectId, stageDto: UpdateStageDto): Promise<Assignment> {
    const stage = stageDto.stage ?? stageDto.currentStage;
    if (!stage) throw new BadRequestException('stage or currentStage is required');

    const assignment = await this.assignmentModel.findOne({ _id: id, companyId });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (assignment.withdrawnAt) throw new BadRequestException('This candidate has withdrawn');
    const job: any = await this.jobModel.findOne({ _id: assignment.jobId, companyId });
    if (!job) throw new NotFoundException('Associated job not found');

    const stages = job.stages?.length ? job.stages : (await this.stageTemplatesService.getDefault()).stages;
    if (!stages.includes(stage)) {
      throw new BadRequestException(`Invalid stage. Valid stages are: ${stages.join(', ')}`);
    }

    assignment.currentStage = stage;
    assignment.stageHistory.push({ stage, changedAt: new Date(), note: stageDto.note || '' });

    const lower = stage.toLowerCase();
    const placed = lower.includes('deploy') || lower.includes('placed');
    const dropped = ['withdraw', 'reject', 'drop'].some((w) => lower.includes(w));
    if (placed && !assignment.deployedAt) assignment.deployedAt = new Date();
    await assignment.save();

    if (placed || dropped) {
      await this.candidateModel.updateOne(
        { _id: assignment.candidateId, companyId },
        { $set: { status: placed ? 'placed' : 'inactive' } },
      );
    }
    return assignment;
  }

  // Money fields are deliberately ignored here: they change only through /financials
  async updateAssignment(id: string, companyId: Types.ObjectId, updates: UpdateAssignmentDto): Promise<Assignment> {
    const update: any = {};
    if (updates.notes !== undefined) update.notes = updates.notes;
    const assignment = await this.assignmentModel
      .findOneAndUpdate({ _id: id, companyId }, update, { new: true, runValidators: true })
      .populate('candidateId', CANDIDATE_FIELDS)
      .populate('jobId', 'title location status stages')
      .exec();
    if (!assignment) throw new NotFoundException('Assignment not found');
    return assignment;
  }

  async delete(id: string, companyId: Types.ObjectId): Promise<{ deleted: true }> {
    const assignment = await this.assignmentModel.findOne({ _id: id, companyId });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (!(await this.financials.removeIfUnused(companyId, id))) {
      throw new ConflictException('Money has been recorded for this assignment. Use "Withdraw" on the account instead.');
    }
    await this.assignmentModel.deleteOne({ _id: id, companyId });
    await this.candidateModel.updateOne({ _id: assignment.candidateId, companyId }, { $set: { status: 'active' } });

    const job: any = await this.jobModel.findOne({ _id: assignment.jobId, companyId });
    if (job?.status === 'filled') {
      const remaining = await this.assignmentModel.countDocuments({ companyId, jobId: job._id, withdrawnAt: null });
      if (remaining < (job.requiredNumber || 1)) {
        job.status = 'open';
        await job.save();
      }
    }
    return { deleted: true };
  }
}
