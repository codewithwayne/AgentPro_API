import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class RecordManualPaymentDto {
  @IsIn(['bank_transfer', 'cash', 'manual'])
  method: 'bank_transfer' | 'cash' | 'manual';

  @IsString() @IsNotEmpty() @MaxLength(120)
  providerReceipt: string; // bank slip no, receipt no, etc.

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1)
  amount?: number; // defaults to invoice amount

  @IsOptional() @IsDateString()
  paidAt?: string; // defaults to now

  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;
}