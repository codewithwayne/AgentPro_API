import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Assignment } from './schemas/assignment.schema';
import { Candidate } from '../candidates/schemas/candidate.schema';
import { Job } from '../jobs/schemas/job.schema';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateStageDto } from './dto/update-stage.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { StageTemplatesService } from '../stage-templates/stage-templates.service';

@Injectable()
export class AssignmentsService {
  constructor(
    @InjectModel(Assignment.name) private assignmentModel: Model<Assignment>,
    @InjectModel(Candidate.name) private candidateModel: Model<Candidate>,
    @InjectModel(Job.name) private jobModel: Model<Job>,
    private readonly stageTemplatesService: StageTemplatesService,
  ) {}

  async create(companyId: Types.ObjectId, dto: CreateAssignmentDto): Promise<Assignment> {
    // Validate candidate exists and belongs to company
    const candidate = await this.candidateModel.findOne({
      _id: dto.candidateId,
      companyId,
    });
    if (!candidate) {
      throw new BadRequestException('Candidate not found or does not belong to your company');
    }

    // Validate job exists and belongs to company
    const job = await this.jobModel.findOne({
      _id: dto.jobId,
      companyId,
    });
    if (!job) {
      throw new BadRequestException('Job not found or does not belong to your company');
    }

    // Ensure job has stages array, fall back to the system default template
    const stages =
      job.stages && job.stages.length > 0
        ? job.stages
        : (await this.stageTemplatesService.getDefault()).stages;
    const firstStage = stages[0];

    // Check if assignment already exists
    const existingAssignment = await this.assignmentModel.findOne({
      companyId,
      candidateId: new Types.ObjectId(dto.candidateId),
      jobId: new Types.ObjectId(dto.jobId),
    });
    if (existingAssignment) {
      throw new BadRequestException('Assignment already exists for this candidate and job');
    }

    // Create assignment
    const assignmentData = {
      companyId,
      candidateId: new Types.ObjectId(dto.candidateId),
      jobId: new Types.ObjectId(dto.jobId),
      currentStage: firstStage,
      stageHistory: [
        {
          stage: firstStage,
          changedAt: new Date(),
          note: 'Initial stage',
        },
      ],
      notes: dto.notes,
    };

    const assignment = new this.assignmentModel(assignmentData);
    return assignment.save();
  }

  async findAll(companyId: Types.ObjectId, filters?: any): Promise<Assignment[]> {
    const query: any = { companyId };

    if (filters?.candidateId) {
      query.candidateId = new Types.ObjectId(filters.candidateId);
    }
    if (filters?.jobId) {
      query.jobId = new Types.ObjectId(filters.jobId);
    }
    if (filters?.currentStage) {
      query.currentStage = filters.currentStage;
    }

    // Partner filter: either job's linkedPartnerId or candidate's referredByPartnerId
    if (filters?.partnerId) {
      const partnerObjectId = new Types.ObjectId(filters.partnerId);
      query.$or = [
        { jobId: { $in: await this.getJobIdsByPartner(partnerObjectId, companyId) } },
        { candidateId: { $in: await this.getCandidateIdsByPartner(partnerObjectId, companyId) } },
      ];
    }

    const assignments = await this.assignmentModel
      .find(query)
      .populate('candidateId', 'firstName lastName email phone status referredByPartnerId')
      .populate('jobId', 'title location status stages linkedPartnerId')
      .sort({ createdAt: -1 })
      .exec();

    return assignments;
  }

  async findOne(id: string, companyId: Types.ObjectId): Promise<Assignment> {
    const assignment = await this.assignmentModel
      .findOne({ _id: id, companyId })
      .populate('candidateId', 'firstName lastName email phone status referredByPartnerId')
      .populate('jobId', 'title location status stages linkedPartnerId')
      .exec();
    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }
    return assignment;
  }

  async updateStage(id: string, companyId: Types.ObjectId, stageDto: UpdateStageDto): Promise<Assignment> {
    const assignment = await this.assignmentModel.findOne({ _id: id, companyId });
    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }

    // Get job to validate stage
    const job = await this.jobModel.findOne({ _id: assignment.jobId, companyId });
    if (!job) {
      throw new NotFoundException('Associated job not found');
    }

    const stages =
      job.stages && job.stages.length > 0
        ? job.stages
        : (await this.stageTemplatesService.getDefault()).stages;

    // Validate new stage exists in job's stages
    if (!stages.includes(stageDto.stage)) {
      throw new BadRequestException(`Invalid stage. Valid stages are: ${stages.join(', ')}`);
    }

    // Update currentStage and append to history
    assignment.currentStage = stageDto.stage;
    assignment.stageHistory.push({
      stage: stageDto.stage,
      changedAt: new Date(),
      note: stageDto.note || '',
    });

    return assignment.save();
  }

  async updateAssignment(id: string, companyId: Types.ObjectId, updates: UpdateAssignmentDto): Promise<Assignment> {
    const assignment = await this.assignmentModel
      .findOneAndUpdate(
        { _id: id, companyId },
        { notes: updates.notes },
        { new: true, runValidators: true },
      )
      .populate('candidateId', 'firstName lastName email phone status referredByPartnerId')
      .populate('jobId', 'title location status stages linkedPartnerId')
      .exec();

    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }
    return assignment;
  }

  async delete(id: string, companyId: Types.ObjectId): Promise<void> {
    const result = await this.assignmentModel.deleteOne({ _id: id, companyId }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException('Assignment not found');
    }
  }

  // Helper methods for partner filtering
  private async getJobIdsByPartner(partnerId: Types.ObjectId, companyId: Types.ObjectId): Promise<Types.ObjectId[]> {
    const jobs = await this.jobModel.find({ companyId, linkedPartnerId: partnerId }).select('_id').exec();
    return jobs.map(job => job._id);
  }

  private async getCandidateIdsByPartner(partnerId: Types.ObjectId, companyId: Types.ObjectId): Promise<Types.ObjectId[]> {
    const candidates = await this.candidateModel
      .find({ companyId, referredByPartnerId: partnerId })
      .select('_id')
      .exec();
    return candidates.map(candidate => candidate._id);
  }
}
