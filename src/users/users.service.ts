import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User } from './schema/user.schema';
import { Company } from '../companies/company.schema';
import { MailService } from '../mail/mail.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { AuthTokensService } from '../auth-tokens/auth-tokens.service';
import { PlansService } from '../plans/plans.service';
import { InviteUserDto } from './dto/invite-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

export interface CreateInvitedInput {
  companyId: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  role: string;
}

type Requester = {
  userId: string;
  companyId?: string;
  role: string;
};

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private userModel: Model<User>,
    @InjectModel(Company.name) private companyModel: Model<Company>,
    private mailService: MailService,
    private systemSettingsService: SystemSettingsService,
    private authTokensService: AuthTokensService,
    private plansService: PlansService,
  ) {}

  // ============ low-level create ============
  async createInvited(input: CreateInvitedInput) {
    const user = new this.userModel({
      companyId: input.companyId,
      name: input.name,
      email: input.email.toLowerCase(),
      phone: input.phone,
      password: null,
      role: input.role,
      status: 'invited',
    });
    const saved = await user.save();

    const settings = await this.systemSettingsService.get();
    const rawToken = await this.authTokensService.issue(
      saved._id as Types.ObjectId,
      'invite',
      settings.inviteExpiryHours,
    );

    const inviteLink = `${settings.appUrl.replace(/\/$/, '')}/accept-invite?token=${rawToken}`;

    let emailSent = false;
    try {
      await this.mailService.sendMail({
        to: saved.email,
        subject: 'Welcome to AgentPro — Set your password',
        html: `
          <h2>Welcome, ${saved.name}!</h2>
          <p>You've been invited to join AgentPro. Click the link below to set your password and activate your account:</p>
          <p><a href="${inviteLink}" style="background:#2563eb;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">Accept invitation</a></p>
          <p>If the button doesn't work, paste this URL into your browser:</p>
          <p style="word-break:break-all;">${inviteLink}</p>
          <p>This link expires in ${settings.inviteExpiryHours} hours.</p>
          <br/>
          <p>Best regards,<br/>AgentPro Team</p>
        `,
      });
      emailSent = true;
    } catch (err) {
      this.logger.error(`Failed to send invite email to ${saved.email}`, err as any);
    }

    this.logger.log(`📧 Invite link for ${saved.email}: ${inviteLink}`);
    return { user: saved, inviteLink, emailSent };
  }

  // ============ high-level invite with plan limit ============
  async inviteToCompany(companyId: string, dto: InviteUserDto) {
    if (!isValidObjectId(companyId)) {
      throw new BadRequestException('Invalid companyId');
    }
    const company = await this.companyModel.findById(companyId).exec();
    if (!company) throw new NotFoundException('Company not found');

    const plan = await this.plansService.findByIdOrThrow(company.planId.toString());
    const activeAndInvited = await this.userModel
      .countDocuments({
        companyId: company._id,
        status: { $in: ['active', 'invited'] },
      })
      .exec();

    if (activeAndInvited >= plan.limits.maxUsers) {
      throw new ConflictException(
        `Plan limit reached (${activeAndInvited}/${plan.limits.maxUsers} users). Upgrade the plan to add more.`,
      );
    }

    const { user, inviteLink, emailSent } = await this.createInvited({
      companyId: company._id as Types.ObjectId,
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      role: dto.role,
    });

    return {
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
      },
      inviteLink,
      emailSent,
    };
  }

  // ============ lookups ============
  async findByEmail(email: string): Promise<User | null> {
    return this.userModel.findOne({ email: email.toLowerCase() }).exec();
  }

  async findById(id: string): Promise<User | null> {
    if (!isValidObjectId(id)) return null;
    return this.userModel.findById(id).exec();
  }

  async findByIdOrThrow(id: string): Promise<User> {
    const u = await this.findById(id);
    if (!u) throw new NotFoundException('User not found');
    return u;
  }

  async markSignIn(userId: string) {
    if (!isValidObjectId(userId)) return;
    await this.userModel
      .updateOne({ _id: userId }, { $set: { lastSignIn: new Date() } })
      .exec();
  }

  // ============ list with filters ============
  async listUsers(requester: Requester, query: ListUsersQueryDto = {}) {
    const filter: Record<string, any> = {};

    if (requester.role === 'superadmin') {
      if (query.companyId) {
        if (!isValidObjectId(query.companyId)) {
          throw new BadRequestException('Invalid companyId');
        }
        filter.companyId = new Types.ObjectId(query.companyId);
      }
    } else if (requester.role === 'admin' || requester.role === 'director') {
      if (!requester.companyId || !isValidObjectId(requester.companyId)) {
        throw new ForbiddenException('Invalid company scope');
      }
      filter.companyId = new Types.ObjectId(requester.companyId);
    } else {
      throw new ForbiddenException('Insufficient permissions');
    }

    if (query.role) filter.role = query.role;
    if (query.status) filter.status = query.status;
    if (query.search) {
      const rx = new RegExp(this.escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }

    const users = await this.userModel
      .find(filter)
      .select('-password -superadminCode')
      .populate('companyId', 'name companyCode')
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    return users.map((user: any) => {
      if (user.companyId && typeof user.companyId === 'object' && user.companyId.name) {
        user.companyName = user.companyId.name;
        user.companyCode = user.companyId.companyCode;
      }
      return user;
    });
  }

  // ============ get one (scoped) ============
  async getUser(requester: Requester, id: string) {
    if (!isValidObjectId(id)) throw new NotFoundException('User not found');
    const user = await this.userModel
      .findById(id)
      .select('-password -superadminCode')
      .populate('companyId', 'name companyCode')
      .lean()
      .exec();
    if (!user) throw new NotFoundException('User not found');

    this.assertCanManage(requester, user as any);

    if ((user as any).companyId && typeof (user as any).companyId === 'object') {
      (user as any).companyName = (user as any).companyId.name;
      (user as any).companyCode = (user as any).companyId.companyCode;
    }
    return user;
  }

  // ============ /me ============
  async getMe(userId: string) {
    const user = await this.userModel
      .findById(userId)
      .select('-password -superadminCode')
      .populate('companyId', 'name companyCode')
      .lean()
      .exec();
    if (!user) throw new NotFoundException('User not found');
    if ((user as any).companyId && typeof (user as any).companyId === 'object') {
      (user as any).companyName = (user as any).companyId.name;
      (user as any).companyCode = (user as any).companyId.companyCode;
    }
    return user;
  }

  // ============ update user ============
  async updateUser(requester: Requester, id: string, dto: UpdateUserDto) {
    const target = await this.findByIdOrThrow(id);
    this.assertCanManage(requester, target);

    if (
      target._id.toString() === requester.userId &&
      dto.role &&
      dto.role !== target.role
    ) {
      throw new BadRequestException('Cannot change your own role');
    }

    if (
      dto.role &&
      dto.role !== 'admin' &&
      target.role === 'admin' &&
      target.status === 'active'
    ) {
      const remainingAdmins = await this.userModel
        .countDocuments({
          companyId: target.companyId,
          role: 'admin',
          status: 'active',
          _id: { $ne: target._id },
        })
        .exec();
      if (remainingAdmins === 0) {
        throw new BadRequestException(
          'Cannot demote the last active admin of the company',
        );
      }
    }

    if (requester.role === 'director') {
      if (target.role !== 'agent') {
        throw new ForbiddenException('Directors can only edit agents');
      }
      if (dto.role && dto.role !== target.role) {
        throw new ForbiddenException('Directors cannot change roles');
      }
    }

    const update: Record<string, any> = {};
    if (dto.name !== undefined) update.name = dto.name;
    if (dto.phone !== undefined) update.phone = dto.phone;
    if (dto.role !== undefined) update.role = dto.role;

    if (!Object.keys(update).length) {
      return this.userModel
        .findById(id)
        .select('-password -superadminCode')
        .exec();
    }

    return this.userModel
      .findByIdAndUpdate(id, update, { new: true })
      .select('-password -superadminCode')
      .exec();
  }

  // ============ update status ============
  async updateStatus(
    requester: Requester,
    id: string,
    status: 'active' | 'disabled',
  ) {
    const target = await this.findByIdOrThrow(id);
    this.assertCanManage(requester, target);

    if (target._id.toString() === requester.userId) {
      throw new BadRequestException('Cannot change your own status');
    }

    if (target.status === 'invited' && status === 'active') {
      throw new BadRequestException(
        'Invited users must accept the invite before being activated',
      );
    }

    if (status === 'disabled' && target.status === 'active') {
      if (target.role === 'admin' && target.companyId) {
        const remainingAdmins = await this.userModel
          .countDocuments({
            companyId: target.companyId,
            role: 'admin',
            status: 'active',
            _id: { $ne: target._id },
          })
          .exec();
        if (remainingAdmins === 0) {
          throw new BadRequestException(
            'Cannot disable the last active admin of the company',
          );
        }
      }
      if (target.role === 'superadmin' && !target.companyId) {
        const remainingSuperadmins = await this.userModel
          .countDocuments({
            role: 'superadmin',
            status: 'active',
            _id: { $ne: target._id },
          })
          .exec();
        if (remainingSuperadmins === 0) {
          throw new BadRequestException(
            'Cannot disable the last active superadmin',
          );
        }
      }
    }

    return this.userModel
      .findByIdAndUpdate(id, { status }, { new: true })
      .select('-password -superadminCode')
      .exec();
  }

  // ============ resend invite ============
  async resendInvite(requester: Requester, id: string) {
    const target = await this.findByIdOrThrow(id);
    this.assertCanManage(requester, target);

    if (target.status !== 'invited') {
      throw new BadRequestException(
        'Only invited users can be re-invited. Use password reset instead.',
      );
    }

    const settings = await this.systemSettingsService.get();
    const rawToken = await this.authTokensService.issue(
      target._id as Types.ObjectId,
      'invite',
      settings.inviteExpiryHours,
    );
    const inviteLink = `${settings.appUrl.replace(/\/$/, '')}/accept-invite?token=${rawToken}`;

    let emailSent = false;
    try {
      await this.mailService.sendMail({
        to: target.email,
        subject: 'Reminder — Set your AgentPro password',
        html: `
          <h2>Hello ${target.name},</h2>
          <p>Here is a fresh link to set your password and activate your account:</p>
          <p><a href="${inviteLink}" style="background:#2563eb;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">Accept invitation</a></p>
          <p>If the button doesn't work, paste this URL into your browser:</p>
          <p style="word-break:break-all;">${inviteLink}</p>
          <p>This link expires in ${settings.inviteExpiryHours} hours.</p>
          <br/>
          <p>Best regards,<br/>AgentPro Team</p>
        `,
      });
      emailSent = true;
    } catch (err) {
      this.logger.error(`Failed to send invite email to ${target.email}`, err as any);
    }

    this.logger.log(`📧 Re-sent invite link for ${target.email}: ${inviteLink}`);
    return { inviteLink, emailSent };
  }

  // ============ delete user ============
  async removeUser(requester: Requester, id: string) {
    const target = await this.findByIdOrThrow(id);
    this.assertCanManage(requester, target);

    if (target._id.toString() === requester.userId) {
      throw new BadRequestException('Cannot delete yourself');
    }

    if (target.role === 'admin' && target.status === 'active' && target.companyId) {
      const remainingAdmins = await this.userModel
        .countDocuments({
          companyId: target.companyId,
          role: 'admin',
          status: 'active',
          _id: { $ne: target._id },
        })
        .exec();
      if (remainingAdmins === 0) {
        throw new BadRequestException(
          'Cannot delete the last active admin of the company',
        );
      }
    }

    if (target.role === 'superadmin' && !target.companyId) {
      const remainingSuperadmins = await this.userModel
        .countDocuments({
          role: 'superadmin',
          status: 'active',
          _id: { $ne: target._id },
        })
        .exec();
      if (remainingSuperadmins === 0) {
        throw new BadRequestException('Cannot delete the last active superadmin');
      }
    }

    await this.authTokensService.deleteForUsers([target._id as any]);
    await this.userModel.deleteOne({ _id: target._id }).exec();

    return { deleted: true };
  }

  // ============ change own password ============
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.findByIdOrThrow(userId);

    if (!user.password) {
      throw new BadRequestException(
        'Account has no password yet. Complete the invite first.',
      );
    }

    const match = await bcrypt.compare(dto.currentPassword, user.password);
    if (!match) {
      throw new BadRequestException('Current password is incorrect');
    }

    const hashed = await bcrypt.hash(dto.newPassword, 10);
    await this.userModel
      .updateOne({ _id: user._id }, { $set: { password: hashed } })
      .exec();

    return { success: true };
  }

  // ============ permission helper ============
  private assertCanManage(requester: Requester, target: User | any) {
    if (requester.role === 'agent') {
      throw new ForbiddenException('Agents cannot manage users');
    }

    if (requester.role === 'superadmin') {
      return;
    }

    if (
      !target.companyId ||
      target.companyId.toString() !== requester.companyId
    ) {
      throw new ForbiddenException('You can only manage users in your company');
    }

    if (target.role === 'superadmin') {
      throw new ForbiddenException('Cannot manage superadmins');
    }

    if (requester.role === 'director' && target.role !== 'agent') {
      throw new ForbiddenException('Directors can only manage agents');
    }
  }

  private escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}