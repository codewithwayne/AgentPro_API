import { Type } from 'class-transformer';
import {
  IsArray, IsIn, IsMongoId, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested,
} from 'class-validator';

const money = { maxDecimalPlaces: 2 };

export class AllocationDto {
  @IsMongoId() chargeId: string;
  @IsNumber(money) @Min(0.01) amount: number;
}

export class RecordAssignmentPaymentDto {
  @IsNumber(money) @Min(1) amount: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AllocationDto)
  allocations?: AllocationDto[];
  @IsOptional() @IsString() method?: string;
  @IsOptional() @IsString() reference?: string;
  @IsOptional() @IsString() notes?: string;
}

export class RefundDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => AllocationDto)
  allocations: AllocationDto[];
  @IsOptional() @IsString() method?: string;
  @IsOptional() @IsString() reference?: string;
  @IsOptional() @IsString() notes?: string;
}

export class AddChargeDto {
  @IsString() @IsNotEmpty() label: string;
  @IsNumber(money) @Min(0.01) amount: number;
  @IsOptional() @IsNumber(money) @Min(0) actualCost?: number;
  @IsOptional() @IsString() payee?: string;
  @IsOptional() @IsString() dueStage?: string;
  @IsOptional() @IsIn(['refundable', 'non_refundable', 'until_stage']) refundPolicy?: string;
  @IsOptional() @IsString() refundUntilStage?: string;
}

export class PaymentPlanDto {
  @IsMongoId() chargeId: string;
  @IsNumber(money) @Min(0) deposit: number;
  @IsString() @IsNotEmpty() balanceDueStage: string;
}

export class AddPayableDto {
  @IsString() @IsNotEmpty() label: string;
  @IsString() @IsNotEmpty() payee: string;
  @IsNumber(money) @Min(0.01) amount: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsNumber() @Min(0.000001) rate?: number;
}

export class PayoutDto {
  @IsNumber(money) @Min(0.01) amount: number; // in the payable's currency
  @IsOptional() @IsNumber() @Min(0.000001) exchangeRate?: number;
  @IsOptional() @IsString() method?: string;
  @IsOptional() @IsString() reference?: string;
  @IsOptional() @IsString() notes?: string;
}

export class RetainDto {
  @IsMongoId() chargeId: string;
  @IsNumber(money) @Min(0) amount: number;
}

export class WithdrawDto {
  @IsString() @IsNotEmpty() reason: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => RetainDto) retain: RetainDto[];
  @IsOptional() @IsArray() @IsMongoId({ each: true }) keepPayableIds?: string[];
}

export class VoidDto {
  @IsString() @IsNotEmpty() reason: string;
}
