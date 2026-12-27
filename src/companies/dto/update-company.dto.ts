import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class UpdateCompanyDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150)
  name?: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100)
  contactPerson?: string;

  @IsOptional() @IsString()
  @Matches(/^\+?[0-9 ()-]{7,20}$/, { message: 'phone must be a valid phone number' })
  phone?: string;

  @IsOptional() @IsEmail()
  email?: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(300)
  address?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  internalNotes?: string;
}