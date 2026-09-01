import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LocalPartner } from './schemas/local-partner.schema';
import { OverseasPartner } from './schemas/overseas-partner.schema';
import { CreateLocalPartnerDto } from './dto/create-local-partner.dto';
import { CreateOverseasPartnerDto } from './dto/create-overseas-partner.dto';

@Injectable()
export class PartnersService {
  constructor(
    @InjectModel(LocalPartner.name) private localPartnerModel: Model<LocalPartner>,
    @InjectModel(OverseasPartner.name) private overseasPartnerModel: Model<OverseasPartner>,
  ) {}

  // ========== LOCAL PARTNERS ==========
  async createLocal(companyId: Types.ObjectId, dto: CreateLocalPartnerDto): Promise<LocalPartner> {
    const newPartner = new this.localPartnerModel({
      ...dto,
      companyId,
      active: dto.active ?? true,
    });
    return newPartner.save();
  }

  async findAllLocal(companyId: Types.ObjectId): Promise<LocalPartner[]> {
    const partners = await this.localPartnerModel.find({ companyId }).exec();
    partners.forEach(p => {
      if (p.active === undefined) p.active = true;
    });
    return partners;
  }

  async findOneLocal(id: string, companyId: Types.ObjectId): Promise<LocalPartner | null> {
    const partner = await this.localPartnerModel.findOne({ _id: id, companyId }).exec();
    if (partner && partner.active === undefined) {
      partner.active = true;
    }
    return partner;
  }

  async updateLocal(id: string, companyId: Types.ObjectId, updates: Partial<CreateLocalPartnerDto>): Promise<LocalPartner | null> {
    return this.localPartnerModel.findOneAndUpdate(
      { _id: id, companyId },
      updates,
      { new: true, runValidators: true },
    ).exec();
  }

  async deleteLocal(id: string, companyId: Types.ObjectId): Promise<void> {
    const result = await this.localPartnerModel.deleteOne({ _id: id, companyId }).exec();
    if (result.deletedCount === 0) {
      throw new BadRequestException('Local partner not found');
    }
  }

  // ========== OVERSEAS PARTNERS ==========
  async createOverseas(companyId: Types.ObjectId, dto: CreateOverseasPartnerDto): Promise<OverseasPartner> {
    const newPartner = new this.overseasPartnerModel({
      ...dto,
      companyId,
      active: dto.active ?? true,
    });
    return newPartner.save();
  }

  async findAllOverseas(companyId: Types.ObjectId): Promise<OverseasPartner[]> {
    const partners = await this.overseasPartnerModel.find({ companyId }).exec();
    partners.forEach(p => {
      if (p.active === undefined) p.active = true;
    });
    return partners;
  }

  async findOneOverseas(id: string, companyId: Types.ObjectId): Promise<OverseasPartner | null> {
    const partner = await this.overseasPartnerModel.findOne({ _id: id, companyId }).exec();
    if (partner && partner.active === undefined) {
      partner.active = true;
    }
    return partner;
  }

  async updateOverseas(id: string, companyId: Types.ObjectId, updates: Partial<CreateOverseasPartnerDto>): Promise<OverseasPartner | null> {
    return this.overseasPartnerModel.findOneAndUpdate(
      { _id: id, companyId },
      updates,
      { new: true, runValidators: true },
    ).exec();
  }

  async deleteOverseas(id: string, companyId: Types.ObjectId): Promise<void> {
    const result = await this.overseasPartnerModel.deleteOne({ _id: id, companyId }).exec();
    if (result.deletedCount === 0) {
      throw new BadRequestException('Overseas partner not found');
    }
  }
}