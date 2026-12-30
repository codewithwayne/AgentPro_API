import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateStageTemplateDto {
  @IsString() @IsNotEmpty() @MaxLength(100)
  name: string;

  @IsOptional() @IsString() @MaxLength(300)
  description?: string;

  @IsOptional() @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, {
    message: 'key must be 2-40 chars of lowercase letters, digits, or hyphens',
  })
  key?: string;

  @IsArray() @ArrayMinSize(1) @IsString({ each: true })
  stages: string[];

  @IsOptional() @IsArray()
  documentRequirements?: Array<{
    type: string;
    label: string;
    stage?: string | null;
    required?: boolean;
  }>;
}