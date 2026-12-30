import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateJobDto {
  @IsString() @IsNotEmpty() @MaxLength(200)
  title: string;

  @IsOptional() @IsString() @MaxLength(200)
  clientCompanyName?: string | null;

  @IsOptional() @IsString() @MaxLength(5000)
  description?: string;

  @IsString() @IsNotEmpty() @MaxLength(200)
  location: string;

  @IsOptional() @IsString()
  country?: string;

  @IsOptional() @IsString()
  countryCode?: string;

  @IsNumber() @Min(0)
  fixedSalary: number;

  @IsOptional() @IsString()
  currency?: string;

  @IsOptional() @IsNumber() @Min(0)
  salaryKes?: number;

  @IsOptional() @IsNumber() @Min(0)
  exchangeRate?: number;

  @IsOptional() @IsIn(['male', 'female', 'any'])
  gender?: string;

  @IsOptional() @IsInt() @Min(16)
  minAge?: number;

  @IsOptional() @IsInt() @Min(16)
  maxAge?: number;

  @IsOptional() @IsArray() @IsString({ each: true })
  requiredCertificates?: string[];

  @IsOptional() @IsArray() @IsString({ each: true })
  requiredLanguages?: string[];

  @IsOptional() @IsNumber() @Min(0)
  experienceYearsRequired?: number;

  @IsOptional() @IsArray() @IsString({ each: true })
  otherRequirements?: string[];

  @IsOptional() @IsInt() @Min(1)
  requiredNumber?: number;

  @IsOptional() @IsNumber() @Min(0)
  serviceCharge?: number;

  @IsOptional() @IsIn(['fixed', 'percentage'])
  markupType?: 'fixed' | 'percentage';

  @IsOptional() @IsNumber() @Min(0)
  markupValue?: number;

  @IsOptional() @IsArray()
  @Type(() => Object) // keeps each object intact
  costComponents?: any[];

  @IsOptional() @IsString()
  partnerId?: string;

  @IsOptional() @IsString()
  linkedPartnerId?: string;

  @IsOptional() @IsString()
  stageChoice?: string;

  @IsOptional() @IsArray() @IsString({ each: true })
  stages?: string[];

  @IsOptional() @IsBoolean()
  saveAsTemplate?: boolean;

  @IsOptional() @IsString()
  customTemplateName?: string;

  @IsOptional() @IsArray()
  @Type(() => Object) // keeps each object intact
  requiredDocuments?: Array<{
    type: string;
    label: string;
    stage?: string | null;
    required?: boolean;
  }>;

  @IsOptional() @IsIn(['open', 'filled', 'on hold', 'closed'])
  status?: string;

  @IsOptional() @IsDateString()
  applicationDeadline?: string;

  @IsOptional() @IsString()
  department?: string;

  @IsOptional() @IsString()
  employmentType?: string;

    @IsOptional() @IsString()
  serviceChargeCurrency?: string;

  @IsOptional() @IsNumber() @Min(0)
  serviceChargeAmount?: number;

  @IsOptional() @IsNumber() @Min(0)
  serviceChargeRate?: number;

  @IsOptional() @IsNumber() @Min(0)
  partnerDiscount?: number;

  @IsOptional() @IsIn(['refundable', 'non_refundable', 'until_stage'])
  commissionRefundPolicy?: string;

  @IsOptional() @IsString()
  commissionRefundUntilStage?: string | null;
}