import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class UpdateSystemSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  pastDueAfterDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  suspendAfterDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(730)
  archiveAfterDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1825)
  hardDeleteEligibleAfterDays?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  inviteExpiryHours?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  invoiceDueDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  autoInvoiceDaysBefore?: number;

  @IsOptional()
  @IsBoolean()
  autoInvoiceEnabled?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/, {
    message: 'defaultCurrency must be a 3-letter uppercase currency code (e.g. KES)',
  })
  defaultCurrency?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9-]{2,10}$/, {
    message: 'invoicePrefix must be 2-10 uppercase alphanumeric characters (e.g. INV)',
  })
  invoicePrefix?: string;

  @IsOptional()
  @IsString()
  @Matches(/^https?:\/\/.+/, {
    message: 'appUrl must start with http:// or https://',
  })
  appUrl?: string;
}