import { OmitType } from '@nestjs/mapped-types';
import { UpdateCompanySettingsDto } from './update-company-settings.dto';

// Company admin cannot edit feature flags — superadmin only.
export class UpdateCompanyOwnSettingsDto extends OmitType(
  UpdateCompanySettingsDto,
  ['features'] as const,
) {}