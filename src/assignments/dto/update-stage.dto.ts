import { IsOptional, IsString } from 'class-validator';

export class UpdateStageDto {
  @IsOptional() @IsString()
  stage?: string;

  @IsOptional() @IsString()
  currentStage?: string;

  @IsOptional() @IsString()
  note?: string;
}