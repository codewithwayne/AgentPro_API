import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { CompaniesService } from '../companies/companies.service';
import { AuthTokensService } from '../auth-tokens/auth-tokens.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { MailService } from '../mail/mail.service';

const PASSWORD_RESET_EXPIRY_HOURS = 1;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private usersService: UsersService,
    private companiesService: CompaniesService,
    private jwtService: JwtService,
    private authTokensService: AuthTokensService,
    private systemSettingsService: SystemSettingsService,
    private mailService: MailService,
  ) {}

  // =================== regular login ===================
  async login(email: string, password: string, companyCode: string) {
    const company = await this.companiesService.findByCode(companyCode);
    if (!company) {
      throw new UnauthorizedException('Invalid company code');
    }

    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.companyId || user.companyId.toString() !== company._id.toString()) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status !== 'active') {
      throw new UnauthorizedException('Account is not active');
    }

    const payload = {
      userId: user._id,
      companyId: company._id,
      companyName: company.name,
      role: user.role,
    };

    await this.usersService.markSignIn(user._id.toString());

    return { access_token: this.jwtService.sign(payload) };
  }

  // =================== superadmin login ===================
  async loginSuperAdmin(email: string, password: string, superadminCode: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user || user.role !== 'superadmin') {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.superadminCode) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const codeMatch = await bcrypt.compare(superadminCode, user.superadminCode);
    if (!codeMatch) {
      throw new UnauthorizedException('Invalid superadmin code');
    }

    if (user.status !== 'active') {
      throw new UnauthorizedException('Account is not active');
    }

    const payload = { userId: user._id, role: user.role };

    await this.usersService.markSignIn(user._id.toString());

    return { access_token: this.jwtService.sign(payload) };
  }

  // =================== classify invite token ===================
  /**
   * Shared classification for validate + accept.
   * Throws the appropriate exception, or returns the token doc + user.
   */
  private async classifyInviteToken(token: string) {
    if (!token || !token.trim()) {
      throw new BadRequestException({
        message:
          'This invite link is missing a token. Ask your admin to resend the invite.',
        code: 'INVITE_INVALID',
      });
    }

    const tokenDoc = await this.authTokensService.findByRawToken(token, 'invite');

    if (!tokenDoc) {
      throw new BadRequestException({
        message:
          'We could not find this invite. Check the link or ask your admin for a new one.',
        code: 'INVITE_INVALID',
      });
    }

    if (tokenDoc.usedAt) {
      throw new ConflictException({
        message:
          'This invite has already been accepted. Please log in instead.',
        code: 'INVITE_ALREADY_USED',
      });
    }

    if (tokenDoc.expiresAt.getTime() <= Date.now()) {
      throw new GoneException({
        message:
          'This invite has expired. Ask your admin to resend the invite.',
        code: 'INVITE_EXPIRED',
      });
    }

    const user = await this.usersService.findById(tokenDoc.userId.toString());
    if (!user) {
      throw new NotFoundException({
        message: 'The user for this invite no longer exists.',
        code: 'INVITE_USER_GONE',
      });
    }

    if (user.status === 'active') {
      throw new ConflictException({
        message:
          'This invite has already been accepted. Please log in instead.',
        code: 'INVITE_ALREADY_USED',
      });
    }

    if (user.status === 'disabled') {
      throw new ForbiddenException({
        message:
          'This account has been disabled. Please contact your administrator.',
        code: 'INVITE_USER_DISABLED',
      });
    }

    // status === 'invited' -> OK
    return { tokenDoc, user };
  }

  // =================== validate invite (read-only) ===================
  async validateInvite(token: string) {
    const { tokenDoc, user } = await this.classifyInviteToken(token);

    let company: any = null;
    if (user.companyId) {
      company = await this.companiesService.findOne(user.companyId.toString());
    }

    return {
      valid: true,
      user: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
      company: company
        ? {
            name: company.name,
            companyCode: company.companyCode,
          }
        : null,
      expiresAt: tokenDoc.expiresAt,
    };
  }

  // =================== accept invite ===================
  async acceptInvite(token: string, password: string) {
    const { tokenDoc, user } = await this.classifyInviteToken(token);

    const hashed = await bcrypt.hash(password, 10);
    user.password = hashed;
    user.status = 'active';
    await user.save();

    // Mark this invite token as used (do NOT delete — allows "already used" detection)
    await this.authTokensService.consume(tokenDoc);

    if (!user.companyId) {
      return { success: true };
    }

    const company = await this.companiesService.findOne(
      user.companyId.toString(),
    );

    const payload = {
      userId: user._id,
      companyId: user.companyId,
      companyName: company?.name,
      role: user.role,
    };

    await this.usersService.markSignIn(user._id.toString());

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        companyId: user.companyId,
        companyName: company?.name,
        companyCode: company?.companyCode,
      },
    };
  }

  // =================== forgot password ===================
  async forgotPassword(email: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      return { success: true };
    }

    if (user.status !== 'active' || !user.password) {
      return { success: true };
    }

    const rawToken = await this.authTokensService.issue(
      user._id as Types.ObjectId,
      'password_reset',
      PASSWORD_RESET_EXPIRY_HOURS,
    );

    const settings = await this.systemSettingsService.get();
    const resetLink = `${settings.appUrl.replace(/\/$/, '')}/reset-password?token=${rawToken}`;

    try {
      await this.mailService.sendMail({
        to: user.email,
        subject: 'Reset your AgentPro password',
        html: `
          <h2>Hello ${user.name},</h2>
          <p>Someone requested a password reset for your AgentPro account. Click the link below to set a new password:</p>
          <p><a href="${resetLink}" style="background:#2563eb;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">Reset password</a></p>
          <p>If the button doesn't work, paste this URL into your browser:</p>
          <p style="word-break:break-all;">${resetLink}</p>
          <p>This link expires in ${PASSWORD_RESET_EXPIRY_HOURS} hour(s).</p>
          <p>If you didn't request this, you can safely ignore this email — your password will not change.</p>
          <br/>
          <p>Best regards,<br/>AgentPro Team</p>
        `,
      });
    } catch (err) {
      this.logger.error(
        `Failed to send password reset email to ${user.email}`,
        err as any,
      );
    }

    this.logger.log(`📧 Password reset link for ${user.email}: ${resetLink}`);

    return { success: true };
  }

  // =================== reset password ===================
  async resetPassword(token: string, newPassword: string) {
    const tokenDoc = await this.authTokensService.verify(token, 'password_reset');
    if (!tokenDoc) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const user = await this.usersService.findById(tokenDoc.userId.toString());
    if (!user) {
      throw new BadRequestException('User no longer exists');
    }

    if (user.status !== 'active') {
      throw new BadRequestException(
        'Account is not active. Please contact an administrator.',
      );
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    user.password = hashed;
    await user.save();

    await this.authTokensService.deleteForUsers([user._id as Types.ObjectId]);

    return { success: true };
  }
}