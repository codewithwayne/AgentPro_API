import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { Company } from '../../companies/company.schema';

@Injectable()
export class CompanyStatusGuard implements CanActivate {
  constructor(
    @InjectModel(Company.name) private companyModel: Model<Company>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || user.role === 'superadmin' || !user.companyId) {
      return true;
    }
    if (!isValidObjectId(user.companyId)) {
      return true;
    }

    const company = await this.companyModel.findById(user.companyId).exec();
    if (!company) {
      throw new ForbiddenException('Company not found');
    }

    const status: string = (company as any).status ?? 'active';

    if (status === 'archived') {
      throw new ForbiddenException(
        'This company account has been archived. Please contact support.',
      );
    }

    if (status === 'suspended') {
      const method: string = (request.method ?? 'GET').toUpperCase();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        throw new ForbiddenException(
          'This company account is suspended. Read-only access only.',
        );
      }
    }

    return true;
  }
}