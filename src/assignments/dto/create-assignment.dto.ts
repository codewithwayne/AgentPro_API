import { IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, Min } from 'class-validator';

export class CreateAssignmentDto {
  @IsString() @IsNotEmpty()
  jobId: string;

  @IsString() @IsNotEmpty()
  candidateId: string;

  @IsOptional() @IsString()
  notes?: string;

  @IsOptional() @IsNumber() @Min(0)
  feeCharged?: number;

  @IsOptional() @IsObject()
  feeBreakdown?: {
    serviceCharge: number;
    passThroughTotal: number;
    markup: number;
    agencyRevenueTotal: number;
    total: number;
  };
}