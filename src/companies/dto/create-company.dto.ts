import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateCompanyDto {
  // --- company ---
  @IsString() @IsNotEmpty() @MaxLength(150)
  name: string;

  @IsString() @IsNotEmpty() @MaxLength(100)
  contactPerson: string;

  @IsString() @IsNotEmpty()
  @Matches(/^\+?[0-9 ()-]{7,20}$/, { message: 'phone must be a valid phone number' })
  phone: string;

  @IsEmail()
  email: string;

  @IsString() @IsNotEmpty() @MaxLength(300)
  address: string;

  @IsString() @IsNotEmpty()
  planId: string;

  @IsOptional() @IsBoolean()
  startWithTrial?: boolean;

  // If true, an initial invoice for the granted period is created automatically.
  // Use true for pay-upfront clients; leave false for trial clients.
  @IsOptional() @IsBoolean()
  issueInitialInvoice?: boolean;

  // --- first admin ---
  @IsString() @IsNotEmpty() @MaxLength(100)
  adminName: string;

  @IsEmail()
  adminEmail: string;

  @IsString() @IsNotEmpty()
  @Matches(/^\+?[0-9 ()-]{7,20}$/, { message: 'adminPhone must be a valid phone number' })
  adminPhone: string;
}