import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateCompanyStatusDto {
  @IsIn(['active', 'suspended', 'archived'])
  status: 'active' | 'suspended' | 'archived';

  @IsOptional() @IsString() @MaxLength(500)
  reason?: string;
}