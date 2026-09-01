export class CreateUserDto {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: string;
  companyCode?: string;     // add this – used during registration
  companyId?: string;       // optional, might be set directly by superadmin
  superadminCode?: string;
}