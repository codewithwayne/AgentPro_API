import { IsString, IsOptional } from 'class-validator';

export class CreateAssignmentDto {
  @IsString()
  candidateId: string;

  @IsString()
  jobId: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
