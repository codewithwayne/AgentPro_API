import {
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCandidateDto {
  @IsString() @IsNotEmpty() @MaxLength(100)
  firstName: string;

  @IsString() @IsNotEmpty() @MaxLength(100)
  lastName: string;

  @IsEmail()
  email: string;

  @IsString() @IsNotEmpty()
  @Matches(/^\+?[0-9 ()-]{7,20}$/, { message: 'phone must be a valid phone number' })
  phone: string;

  @IsOptional() @IsString() @MaxLength(30)
  alternativePhone?: string;

  @IsOptional() @IsString() @MaxLength(50)
  passportNumber?: string;

  @IsOptional() @IsDateString()
  dateOfBirth?: string;

  @IsOptional() @IsIn(['male', 'female', 'other'])
  gender?: string;

  @IsOptional() @IsString() @MaxLength(100)
  nationality?: string;

  @IsOptional() @IsString() @MaxLength(150)
  currentLocation?: string;

  @IsOptional() @IsString() @MaxLength(300)
  address?: string;

  @IsOptional() @IsNumber() @Min(0) @Max(50)
  experienceYears?: number;

  @IsOptional() @IsArray() @IsString({ each: true })
  skills?: string[];

  @IsOptional() @IsString() @MaxLength(150)
  currentEmployer?: string;

  @IsOptional() @IsNumber() @Min(0)
  currentSalary?: number;

  @IsOptional() @IsNumber() @Min(0)
  expectedSalary?: number;

  @IsOptional()
  @IsIn(['active', 'placed', 'inactive', 'withdrawn', 'archived', 'rejected'])
  status?: string;

  @IsOptional() @IsObject()
  nextOfKin?: {
    name: string;
    relationship: string;
    phone: string;
    email?: string;
  };

  @IsOptional() @IsObject()
  emergencyContact?: {
    name: string;
    phone: string;
    relationship: string;
  };

  @IsOptional() @IsString() @MaxLength(100)
  source?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  @IsOptional() @IsString()
  photoUrl?: string;

  @IsOptional() @IsString()
  referredByPartnerId?: string;

  @IsOptional() @IsString() @MaxLength(150)
  referredByPartnerName?: string;
}