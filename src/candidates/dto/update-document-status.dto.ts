import { IsIn } from 'class-validator';
import { DOCUMENT_STATUSES } from '../schemas/candidate.schema';

export class UpdateDocumentStatusDto {
  @IsIn(DOCUMENT_STATUSES as unknown as string[])
  status: 'pending' | 'verified' | 'rejected' | 'on_hold';
}