import { IsString, IsEmail, IsNotEmpty, IsArray, IsOptional, IsBoolean } from 'class-validator';

export class CreateOverseasPartnerDto {
  @IsNotEmpty()
  @IsString()
  agencyName: string;

  @IsNotEmpty()
  @IsString()
  contactPerson: string;

  @IsNotEmpty()
  @IsString()
  phone: string;

  @IsNotEmpty()
  @IsEmail()
  email: string;

  @IsNotEmpty()
  @IsString()
  country: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  contracts?: string[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}