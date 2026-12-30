import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class InviteUserDto {
  @IsString() @IsNotEmpty() @MaxLength(100)
  name: string;

  @IsEmail()
  email: string;

  @IsString() @IsNotEmpty()
  @Matches(/^\+?[0-9 ()-]{7,20}$/, { message: 'phone must be a valid phone number' })
  phone: string;

  @IsIn(['admin', 'director', 'agent'])
  role: 'admin' | 'director' | 'agent';

  // Only used by superadmin via POST /users; ignored on POST /companies/:id/users
  @IsOptional() @IsString()
  companyId?: string;
}