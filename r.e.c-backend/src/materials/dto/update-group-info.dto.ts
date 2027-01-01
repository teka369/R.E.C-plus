import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsNumber,
  IsObject,
  MaxLength,
  ValidateIf,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

class MetricsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  promedio_general?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  asistencia?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  tareas_completadas?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  participacion?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  disciplina?: number;
}

export class UpdateGroupInfoDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  summary?: string;

  // Omitted: preserve; []: clear. Null is not an array.
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(1000, { each: true })
  highlights?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MetricsDto)
  metrics?: MetricsDto;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  links?: string[];
}
