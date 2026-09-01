import {
  IsString,
  IsOptional,
  IsNumber,
  Min,
  IsIn,
  IsArray,
  IsDateString,
  ValidateNested,
  IsBoolean,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

class CostComponentDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsIn(['partner', 'direct', 'both'])
  applicableTo: 'partner' | 'direct' | 'both';

  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;   // <-- add this field

  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateJobDto {
  // Optional partner link
  @IsOptional()
  @IsString()
  linkedPartnerId?: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  location: string;

  @IsNumber()
  @Min(0)
  fixedSalary: number;

  @IsOptional()
  @IsString()
  currency?: string; // default to KES

  // Requirements
  @IsOptional()
  @IsIn(['male', 'female', 'any'])
  gender?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minAge?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxAge?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredCertificates?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredLanguages?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  experienceYearsRequired?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  otherRequirements?: string[];

  // Cost components – dynamic
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CostComponentDto)
  costComponents?: CostComponentDto[];

  @IsOptional()
  @IsIn(['open', 'filled', 'on hold', 'closed'])
  status?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  serviceCharge?: number;

  @IsOptional()
  @IsDateString()
  applicationDeadline?: string;

  // Optional local job fields
  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  employmentType?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'stages must contain at least one stage' })
  @IsString({ each: true })
  stages?: string[];

  // Selects which recruitment pipeline to use for this job.
  // 'default' = use the system default template (recommended)
  // 'overseas' | 'domestic' | 'office' = use the named template
  // 'custom' = use the supplied `stages` array (required)
  @IsOptional()
  @IsIn(['default', 'overseas', 'domestic', 'office', 'custom'], {
    message:
      "stageChoice must be one of: 'default', 'overseas', 'domestic', 'office', 'custom'",
  })
  stageChoice?: 'default' | 'overseas' | 'domestic' | 'office' | 'custom';
}