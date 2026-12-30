import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateInvoiceDto {
  @IsOptional() @IsDateString()
  dueDate?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  // Only 'cancelled' is allowed via PATCH. 'paid' happens via payment endpoints.
  @IsOptional() @IsIn(['cancelled'])
  status?: 'cancelled';
}