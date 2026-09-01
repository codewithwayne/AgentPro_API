import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Candidate } from './schemas/candidate.schema';
import { LocalPartner } from '../partners/schemas/local-partner.schema';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { UpdateCandidateDto } from './dto/update-candidate.dto';

@Injectable()
export class CandidatesService {
  constructor(
    @InjectModel(Candidate.name) private candidateModel: Model<Candidate>,
    @InjectModel(LocalPartner.name) private localPartnerModel: Model<LocalPartner>,
  ) {}

  async create(companyId: Types.ObjectId, dto: CreateCandidateDto): Promise<Candidate> {
    if (dto.referredByPartnerId && dto.referredByPartnerName) {
      throw new BadRequestException('Provide either partnerId or partnerName, not both');
    }

    let referredByPartnerId: Types.ObjectId | null = null;
    const referredByPartnerName = dto.referredByPartnerName || null;

    if (dto.referredByPartnerId) {
      referredByPartnerId = new Types.ObjectId(dto.referredByPartnerId);
      const partner = await this.localPartnerModel.findOne({
        _id: referredByPartnerId,
        companyId,
      });
      if (!partner) {
        throw new BadRequestException('Invalid partnerId or partner belongs to another company');
      }
    }

    const existing = await this.candidateModel.findOne({ companyId, phone: dto.phone });
    if (existing) {
      throw new BadRequestException('Candidate with this phone number already exists in your company');
    }

    const candidateData = {
      ...dto,
      companyId,
      referredByPartnerId,
      referredByPartnerName,
    };
    const candidate = new this.candidateModel(candidateData);
    return candidate.save();
  }

  async findAll(companyId: Types.ObjectId, filters?: any): Promise<Candidate[]> {
    const query: any = { companyId };
    if (filters?.status) query.status = filters.status;
    if (filters?.skills) query.skills = { $in: filters.skills };
    if (filters?.partnerId) query.referredByPartnerId = new Types.ObjectId(filters.partnerId);
    return this.candidateModel
      .find(query)
      .populate('referredByPartnerId', 'agencyName')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(id: string, companyId: Types.ObjectId): Promise<Candidate> {
    const candidate = await this.candidateModel
      .findOne({ _id: id, companyId })
      .populate('referredByPartnerId', 'agencyName')
      .exec();
    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }
    return candidate;
  }

  async update(id: string, companyId: Types.ObjectId, updates: UpdateCandidateDto): Promise<Candidate> {
    if (updates.referredByPartnerId && updates.referredByPartnerName) {
      throw new BadRequestException('Provide either partnerId or partnerName, not both');
    }

    if (updates.referredByPartnerId) {
      const partner = await this.localPartnerModel.findOne({
        _id: new Types.ObjectId(updates.referredByPartnerId),
        companyId,
      });
      if (!partner) {
        throw new BadRequestException('Invalid partnerId or partner belongs to another company');
      }
    }

    if (updates.phone) {
      const existing = await this.candidateModel.findOne({
        _id: { $ne: new Types.ObjectId(id) },
        companyId,
        phone: updates.phone,
      });
      if (existing) {
        throw new BadRequestException('Another candidate with this phone number already exists in your company');
      }
    }

    const candidate = await this.candidateModel
      .findOneAndUpdate(
        { _id: id, companyId },
        updates,
        { returnDocument: 'after', runValidators: true } // <-- corrected
      )
      .exec();
    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }
    return candidate;
  }

  async delete(id: string, companyId: Types.ObjectId): Promise<void> {
    const result = await this.candidateModel.deleteOne({ _id: id, companyId }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException('Candidate not found');
    }
  }

  async updateReferralLink(candidateId: string, companyId: Types.ObjectId, partnerId: Types.ObjectId): Promise<Candidate> {
    const candidate = await this.candidateModel
      .findOneAndUpdate(
        { _id: candidateId, companyId },
        { referredByPartnerId: partnerId, referredByPartnerName: null },
        { returnDocument: 'after' } // <-- corrected
      )
      .populate('referredByPartnerId', 'agencyName')
      .exec();
    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }
    return candidate;
  }
}