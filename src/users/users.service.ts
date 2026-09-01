import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from './schema/user.schema';
import { CreateUserDto } from './dto/create-user.dto';
import { CompaniesService } from '../companies/companies.service';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private userModel: Model<User>,
    private companiesService: CompaniesService,
    private mailService: MailService, // <-- inject MailService
  ) {}

  async create(createUserDto: CreateUserDto): Promise<User> {
    let { companyId, companyCode, password, superadminCode, ...rest } = createUserDto;

    // Resolve companyId from companyCode if provided
    if (companyCode && !companyId) {
      const company = await this.companiesService.findByCode(companyCode);
      if (!company) {
        throw new BadRequestException('Invalid company code');
      }
      companyId = company._id.toString();
    }

    // Hash password
    if (password) {
      const salt = await bcrypt.genSalt();
      password = await bcrypt.hash(password, salt);
    }

    // Hash superadminCode if present
    if (superadminCode) {
      const salt = await bcrypt.genSalt();
      superadminCode = await bcrypt.hash(superadminCode, salt);
    }

    const newUser = new this.userModel({
      ...rest,
      companyId: companyId || null,
      password,
      superadminCode,
    });

    const savedUser = await newUser.save();

    // --- Send welcome email (only if email exists) ---
    if (savedUser.email) {
      const loginLink = 'http://localhost:3002/login'; 
      await this.mailService.sendMail({
        to: [{ email: savedUser.email, name: savedUser.name }],
        subject: 'Welcome to AgentPro – Your account has been created',
        htmlContent: `
          <h2>Welcome, ${savedUser.name}!</h2>
          <p>An administrator has created an account for you on AgentPro.</p>
          <p><strong>Your login credentials:</strong></p>
          <ul>
            <li>Email: ${savedUser.email}</li>
            <li>Temporary password: ${createUserDto.password} (the plaintext password you set)</li>
          </ul>
          <p>We strongly recommend you change your password after your first login.</p>
          <p><a href="${loginLink}">Click here to log in</a></p>
          <br/>
          <p>Best regards,<br/>AgentPro Team</p>
        `,
      });
    }

    return savedUser;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userModel.findOne({ email }).exec();
  }

  async findById(id: string): Promise<User | null> {
    return this.userModel.findById(id).exec();
  }
}