import { IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateCompanySettingsDto {
  @IsOptional() @IsString() @MaxLength(50)
  timezone?: string;

  @IsOptional() @IsString() @MaxLength(10)
  locale?: string;

  @IsOptional() @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be 3-letter uppercase (e.g. KES)' })
  currency?: string;

  @IsOptional() @IsString() @MaxLength(500)
  logoUrl?: string;

  @IsOptional() @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, { message: 'primaryColor must be a hex color like #RRGGBB' })
  primaryColor?: string;

  @IsOptional() @IsObject()
  features?: Record<string, boolean>;
}