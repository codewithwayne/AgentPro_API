import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ListUsersQueryDto {
  @IsOptional()
  @IsIn(['superadmin', 'admin', 'director', 'agent'])
  role?: string;

  @IsOptional()
  @IsIn(['invited', 'active', 'disabled'])
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  // Only honoured for superadmin — company users always see their own company.
  @IsOptional()
  @IsString()
  companyId?: string;
}