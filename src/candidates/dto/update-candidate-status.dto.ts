import { IsIn } from 'class-validator';
import { CANDIDATE_STATUSES } from '../schemas/candidate.schema';

export class UpdateCandidateStatusDto {
  @IsIn(CANDIDATE_STATUSES as unknown as string[])
  status: string;
}