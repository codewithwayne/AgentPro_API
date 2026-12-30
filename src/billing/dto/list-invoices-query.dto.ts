import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { INVOICE_STATUSES } from '../schemas/invoice.schema';

export class ListInvoicesQueryDto {
  @IsOptional() @IsIn(INVOICE_STATUSES as unknown as string[])
  status?: string;

  @IsOptional() @IsString()
  companyId?: string; // superadmin filter only

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  page: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit: number = 20;
}