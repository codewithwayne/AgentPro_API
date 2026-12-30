import { IsIn, IsNumber, IsObject, IsOptional, IsString, Min } from 'class-validator';

export class UpdateAssignmentDto {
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

  @IsOptional() @IsIn(['unpaid', 'partial', 'paid'])
  paymentStatus?: 'unpaid' | 'partial' | 'paid';

  @IsOptional() @IsNumber() @Min(0)
  amountPaid?: number;
}