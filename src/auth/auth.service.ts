import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { CompaniesService } from '../companies/companies.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private companiesService: CompaniesService,
    private jwtService: JwtService,
  ) {}

  async login(email: string, password: string, companyCode: string) {
    // Step 1: Find the company
    const company = await this.companiesService.findByCode(companyCode);
    if (!company) {
      throw new UnauthorizedException('Invalid company code');
    }

    // Step 2: Find the user
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Step 3: Verify that the user belongs to the specified company
    if (!user.companyId || user.companyId.toString() !== company._id.toString()) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Step 4: Verify password
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Step 5: Generate JWT
    const payload = {
      userId: user._id,
      companyId: company._id,
      companyName: company.name,
      role: user.role,
    };

    return {
      access_token: this.jwtService.sign(payload),
    };
  }

  async loginSuperAdmin(email: string, password: string, superadminCode: string) {
    // Step 1: Find the user
    const user = await this.usersService.findByEmail(email);
    if (!user || user.role !== 'superadmin') {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Step 2: Verify superadmin code
    if (!user.superadminCode) {
    throw new UnauthorizedException('Invalid credentials');
    }

    const codeMatch = await bcrypt.compare(superadminCode, user.superadminCode);
    if (!codeMatch) {
    throw new UnauthorizedException('Invalid superadmin code');
    }

    // Step 3: Verify password
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Step 4: Generate JWT — no companyId for superadmin
    const payload = {
      userId: user._id,
      role: user.role,
    };

    return {
      access_token: this.jwtService.sign(payload),
    };
  }
}