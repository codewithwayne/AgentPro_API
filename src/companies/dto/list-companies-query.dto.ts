import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { COMPANY_STATUSES } from '../company.schema';

export class ListCompaniesQueryDto {
  @IsOptional()
  @IsIn(COMPANY_STATUSES as unknown as string[])
  status?: string;

  @IsOptional() @IsString()
  planId?: string;

  @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  page: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsIn(['name', 'createdAt', 'endDate', 'status', 'companyCode'])
  sort: string = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}