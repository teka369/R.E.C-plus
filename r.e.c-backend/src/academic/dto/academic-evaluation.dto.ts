import { CompetencyCategory, EvaluacionTipo } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateAcademicEvaluationDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  titulo: string;

  @IsOptional()
  @IsEnum(EvaluacionTipo)
  tipo?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  porcentaje?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  orden?: number;

  // A null cut is intentional; do not infer it from the display order.
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  termSlot?: number | null;

  @IsOptional()
  @IsEnum(CompetencyCategory)
  competencyCategory?: string;
}

export class UpdateAcademicEvaluationDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  titulo?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(EvaluacionTipo)
  tipo?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  porcentaje?: number | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(1000000)
  orden?: number;
}
