import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto, SuperAdminLoginDto } from './dto/login.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { ValidateInviteDto } from './dto/validate-invite.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() body: LoginDto) {
    return this.authService.login(
      body.email,
      body.password,
      body.companyCode,
    );
  }

  @Post('superadmin/login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  loginSuperAdmin(@Body() body: SuperAdminLoginDto) {
    return this.authService.loginSuperAdmin(
      body.email,
      body.password,
      body.superadminCode,
    );
  }

  @Post('accept-invite/validate')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  validateInvite(@Body() body: ValidateInviteDto) {
    return this.authService.validateInvite(body.token);
  }

  @Post('accept-invite')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  acceptInvite(@Body() body: AcceptInviteDto) {
    return this.authService.acceptInvite(body.token, body.password);
  }

  @Post('forgot-password')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.authService.forgotPassword(body.email);
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.token, body.newPassword);
  }
}