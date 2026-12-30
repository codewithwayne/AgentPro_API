import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Candidate } from './schemas/candidate.schema';
import { LocalPartner } from '../partners/schemas/local-partner.schema';
import { Assignment } from '../assignments/schemas/assignment.schema';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { UpdateCandidateDto } from './dto/update-candidate.dto';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class CandidatesService {
  constructor(
    @InjectModel(Candidate.name) private candidateModel: Model<Candidate>,
    @InjectModel(LocalPartner.name) private localPartnerModel: Model<LocalPartner>,
    @InjectModel(Assignment.name) private assignmentModel: Model<Assignment>,
    private readonly storageService: StorageService,
  ) {}

  async create(companyId: Types.ObjectId, dto: CreateCandidateDto): Promise<Candidate> {
    if (dto.referredByPartnerId && dto.referredByPartnerName) {
      throw new BadRequestException('Provide either partnerId or partnerName, not both');
    }

    let referredByPartnerId: Types.ObjectId | null = null;
    const referredByPartnerName = dto.referredByPartnerName || null;

    if (dto.referredByPartnerId) {
      if (!isValidObjectId(dto.referredByPartnerId)) {
        throw new BadRequestException('Invalid partnerId');
      }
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
      throw new BadRequestException(
        'Candidate with this phone number already exists in your company',
      );
    }

    const candidate = new this.candidateModel({
      ...dto,
      companyId,
      referredByPartnerId,
      referredByPartnerName,
      status: dto.status || 'active',
      documents: [],
      photoUrl: dto.photoUrl || null,
    });
    return candidate.save();
  }

  async findAll(companyId: Types.ObjectId, filters?: any): Promise<any[]> {
    const query: any = { companyId };
    if (filters?.status) query.status = filters.status;
    if (filters?.skills) query.skills = { $in: filters.skills };
    if (filters?.partnerId && isValidObjectId(filters.partnerId)) {
      query.referredByPartnerId = new Types.ObjectId(filters.partnerId);
    }

    const candidates = await this.candidateModel
      .find(query)
      .populate('referredByPartnerId', 'agencyName')
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    const ids = candidates.map((c: any) => c._id);
    const assignments = ids.length
      ? await this.assignmentModel
          .find({ companyId, candidateId: { $in: ids } })
          .populate(
            'jobId',
            'title location country currency fixedSalary salaryKes requiredNumber stages status',
          )
          .sort({ createdAt: -1 })
          .lean()
          .exec()
      : [];

    const byCandidate = new Map<string, any>();
    for (const a of assignments as any[]) {
      const cid = String(a.candidateId);
      if (!byCandidate.has(cid)) byCandidate.set(cid, a);
    }

    return candidates.map((c: any) => {
      const a = byCandidate.get(String(c._id)) || null;
      return {
        ...c,
        documents: this.normalizeDocuments(c.documents),
        assignment: a,
        currentJob: a?.jobId || null,
        assignedJob: a?.jobId || null,
      };
    });
  }

  async findOne(id: string, companyId: Types.ObjectId): Promise<any> {
    if (!isValidObjectId(id)) throw new NotFoundException('Candidate not found');
    const candidate = await this.candidateModel
      .findOne({ _id: id, companyId })
      .populate('referredByPartnerId', 'agencyName')
      .lean()
      .exec();
    if (!candidate) throw new NotFoundException('Candidate not found');

    const assignments = await this.assignmentModel
      .find({ companyId, candidateId: candidate._id })
      .populate(
        'jobId',
        'title location country currency fixedSalary salaryKes requiredNumber stages status linkedPartnerId requiredDocuments',
      )
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    return {
      ...candidate,
      documents: this.normalizeDocuments((candidate as any).documents),
      assignments,
      assignment: assignments[0] || null,
      currentJob: (assignments[0] as any)?.jobId || null,
      assignedJob: (assignments[0] as any)?.jobId || null,
    };
  }

  async update(
    id: string,
    companyId: Types.ObjectId,
    updates: UpdateCandidateDto,
  ): Promise<Candidate> {
    if (updates.referredByPartnerId && updates.referredByPartnerName) {
      throw new BadRequestException('Provide either partnerId or partnerName, not both');
    }

    if (updates.referredByPartnerId) {
      if (!isValidObjectId(updates.referredByPartnerId)) {
        throw new BadRequestException('Invalid partnerId');
      }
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
        throw new BadRequestException(
          'Another candidate with this phone number already exists in your company',
        );
      }
    }

    const candidate = await this.candidateModel
      .findOneAndUpdate({ _id: id, companyId }, updates, {
        returnDocument: 'after',
        runValidators: true,
      })
      .exec();
    if (!candidate) throw new NotFoundException('Candidate not found');
    return candidate;
  }

  async updateStatus(
    id: string,
    companyId: Types.ObjectId,
    status: string,
  ): Promise<Candidate> {
    const candidate = await this.candidateModel
      .findOneAndUpdate(
        { _id: id, companyId },
        { $set: { status } },
        { new: true, runValidators: true },
      )
      .exec();
    if (!candidate) throw new NotFoundException('Candidate not found');
    return candidate;
  }

  async delete(id: string, companyId: Types.ObjectId): Promise<void> {
    const result = await this.candidateModel.deleteOne({ _id: id, companyId }).exec();
    if (result.deletedCount === 0) throw new NotFoundException('Candidate not found');
    await this.assignmentModel
      .deleteMany({ companyId, candidateId: new Types.ObjectId(id) })
      .exec();
  }

  async updateReferralLink(
    candidateId: string,
    companyId: Types.ObjectId,
    partnerId: Types.ObjectId,
  ): Promise<Candidate> {
    const candidate = await this.candidateModel
      .findOneAndUpdate(
        { _id: candidateId, companyId },
        { referredByPartnerId: partnerId, referredByPartnerName: null },
        { returnDocument: 'after' },
      )
      .populate('referredByPartnerId', 'agencyName')
      .exec();
    if (!candidate) throw new NotFoundException('Candidate not found');
    return candidate;
  }

  // ============ PHOTO ============
  async uploadPhoto(
    id: string,
    companyId: Types.ObjectId,
    file: Express.Multer.File,
  ): Promise<{ photoUrl: string; url: string }> {
    if (!file) throw new BadRequestException('No file provided');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException('Photo must be a JPEG, PNG, WEBP or GIF image');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Photo must be 5MB or smaller');
    }

    const candidate = await this.candidateModel.findOne({ _id: id, companyId }).exec();
    if (!candidate) throw new NotFoundException('Candidate not found');

    const oldPhoto = candidate.photoUrl;
    const saved = await this.storageService.saveFile(file, 'candidates/photos');
    candidate.photoUrl = saved.url;
    await candidate.save();
    if (oldPhoto && oldPhoto !== saved.url) {
      await this.storageService.deleteByUrl(oldPhoto);
    }
    return { photoUrl: saved.url, url: saved.url };
  }

  // ============ DOCUMENTS ============
  async addDocument(
    id: string,
    companyId: Types.ObjectId,
    file: Express.Multer.File,
    name?: string,
    type?: string,
    stage?: string,
  ): Promise<{ document: any }> {
    if (!file) throw new BadRequestException('No file provided');
    const allowed = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException('Document must be PDF, image, or Word document');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new BadRequestException('Document must be 10MB or smaller');
    }

    const candidate = await this.candidateModel.findOne({ _id: id, companyId }).exec();
    if (!candidate) throw new NotFoundException('Candidate not found');

    const saved = await this.storageService.saveFile(file, 'candidates/documents');
    const doc = {
      _id: new Types.ObjectId(),
      name: (name || file.originalname || 'Document').trim(),
      fileName: file.originalname || saved.filename,
      url: saved.url,
      fileUrl: saved.url,
      type: (type || 'other').trim(),
      stage: stage ? stage.trim() : null,
      mimeType: file.mimetype,
      size: file.size,
      status: 'pending' as const,
      uploadedAt: new Date(),
    };
    candidate.documents = candidate.documents || [];
    candidate.documents.push(doc as any);
    await candidate.save();
    return { document: doc };
  }

  async updateDocumentStatus(
    id: string,
    companyId: Types.ObjectId,
    documentId: string,
    status: 'pending' | 'verified' | 'rejected' | 'on_hold',
  ): Promise<{ document: any }> {
    const candidate = await this.candidateModel.findOne({ _id: id, companyId }).exec();
    if (!candidate) throw new NotFoundException('Candidate not found');

    const doc = (candidate.documents || []).find(
      (d: any) => String(d._id) === String(documentId),
    );
    if (!doc) throw new NotFoundException('Document not found');
    (doc as any).status = status;
    await candidate.save();
    return { document: doc };
  }

  async deleteDocument(
    id: string,
    companyId: Types.ObjectId,
    documentId: string,
  ): Promise<{ deleted: true }> {
    const candidate = await this.candidateModel.findOne({ _id: id, companyId }).exec();
    if (!candidate) throw new NotFoundException('Candidate not found');
    const target = (candidate.documents || []).find(
      (d: any) => String(d._id) === String(documentId),
    );
    if (!target) throw new NotFoundException('Document not found');
    candidate.documents = (candidate.documents || []).filter(
      (d: any) => String(d._id) !== String(documentId),
    ) as any;
    await candidate.save();
    await this.storageService.deleteByUrl((target as any).url || (target as any).fileUrl);
    return { deleted: true };
  }

  private normalizeDocuments(docs: any[] | undefined): any[] {
    if (!docs || !Array.isArray(docs)) return [];
    return docs.map((d: any) => {
      if (typeof d === 'string') {
        return {
          _id: null,
          name: 'Document',
          fileName: d.split('/').pop() || 'Document',
          url: d,
          fileUrl: d,
          type: 'other',
          stage: null,
          status: 'pending',
          uploadedAt: null,
        };
      }
      return {
        ...d,
        name: d.name || d.fileName || 'Document',
        fileName: d.fileName || d.name || 'Document',
        url: d.url || d.fileUrl,
        fileUrl: d.fileUrl || d.url,
        type: d.type || 'other',
        stage: d.stage ?? null,
        status: d.status || 'pending',
      };
    });
  }
}