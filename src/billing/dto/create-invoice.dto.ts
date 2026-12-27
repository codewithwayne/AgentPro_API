import { IsDateString, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateInvoiceDto {
  @IsString() @IsNotEmpty()
  companyId: string;

  @IsOptional() @IsString()
  planId?: string; // defaults to company's current planId

  @IsOptional() @IsString() @MaxLength(300)
  description?: string; // defaults to "{plan.name} plan — {period}"

  @IsOptional() @IsDateString()
  periodStart?: string;

  @IsOptional() @IsDateString()
  periodEnd?: string;

  @IsOptional() @IsDateString()
  dueDate?: string; // defaults to issueDate + SystemSettings.invoiceDueDays

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;
}