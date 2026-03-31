import { Controller, Post, Body } from '@nestjs/common';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { CreateUserDto } from '../users/dto/create-user.dto';

export class LoginDto {
  email: string;
  password: string;
  companyCode: string;
}

export class SuperAdminLoginDto {
  email: string;
  password: string;
  superadminCode: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  @Post('register')
  register(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Post('login')
  login(@Body() body: LoginDto) {
    return this.authService.login(
      body.email,
      body.password,
      body.companyCode,
    );
  }

  @Post('superadmin/login')
  loginSuperAdmin(@Body() body: SuperAdminLoginDto) {
    return this.authService.loginSuperAdmin(
      body.email,
      body.password,
      body.superadminCode,
    );
  }
}