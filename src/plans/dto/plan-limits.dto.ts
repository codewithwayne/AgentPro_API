import { IsInt, IsOptional, Min } from 'class-validator';

export class PlanLimitsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  maxUsers?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxCandidates?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxJobs?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxPartners?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxAssignments?: number;
}