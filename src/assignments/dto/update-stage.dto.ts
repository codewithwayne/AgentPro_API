import { IsString, IsOptional } from 'class-validator';

export class UpdateStageDto {
  @IsString()
  stage: string;

  @IsOptional()
  @IsString()
  note?: string;
}
