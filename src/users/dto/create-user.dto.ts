export class CreateUserDto {
  companyId?: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  role: string;
  superadminCode?: string;
}