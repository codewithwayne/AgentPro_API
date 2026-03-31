import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Company } from './company.schema';
import { CreateCompanyDto } from './dto/create-company.dto';

@Injectable()
export class CompaniesService {
  constructor(
    @InjectModel(Company.name)
    private companyModel: Model<Company>,
  ) {}

async create(createCompanyDto: CreateCompanyDto): Promise<Company> {
  const companyCode = this.generateCompanyCode();
  const company = new this.companyModel({
    ...createCompanyDto,
    companyCode,
  });
  return company.save();
}

private generateCompanyCode(): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const l1 = letters[Math.floor(Math.random() * 26)];
  const l2 = letters[Math.floor(Math.random() * 26)];
  const numbers = Math.floor(100 + Math.random() * 900);
  return `${l1}${l2}-${numbers}`;
}

async findAll(): Promise<Company[]> {
 return this.companyModel.find().exec();
}

async findOne(id: string): Promise<Company | null> {
  return this.companyModel.findById(id).exec();
}

async findByCode(companyCode: string): Promise<Company | null> {
  return this.companyModel.findOne({ companyCode }).exec();
}
}