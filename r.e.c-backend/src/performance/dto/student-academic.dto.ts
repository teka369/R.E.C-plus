import { EvaluacionTipo } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  ArrayMaxSize,
  IsEnum,
  IsNotEmpty,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export type GradeEntryJson = { label: string; value: number };

export class UpsertStudentAcademicEvaluationDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  evaluationId?: number;

  @IsOptional()
  @IsBoolean()
  updateMetadata?: boolean;

  @IsOptional()
  @IsDateString()
  expectedTemplateUpdatedAt?: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsEnum(EvaluacionTipo)
  type?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  termSlot?: 1 | 2 | 3 | 4 | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  weight?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  grade?: number | null;
}

export class UpsertStudentAcademicDto {
  // Prevent a stale form from writing into a newly opened period/offering.
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedAcademicPeriodId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedOfferingId?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  parcial1?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  parcial2?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  parcial3?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  parcial4?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  notaFinal?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  progresoMateria?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  inasistenciasJustificadas?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  inasistenciasInjustificadas?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observaciones?: string;

  // ── v2 (canónico) ───────────────────────────────────────────────────────────

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => UpsertStudentAcademicEvaluationDto)
  evaluations?: UpsertStudentAcademicEvaluationDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  finalOverride?: number | null;
}
