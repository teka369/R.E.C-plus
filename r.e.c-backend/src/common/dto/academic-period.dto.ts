import { AcademicPeriodType } from '@prisma/client';
import {
  IsEnum,
  IsISO8601,
  IsString,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

// Calendar day or explicit zoned timestamp; never server-local datetime.
export const periodDatePattern =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2}))?$/;

export class CreateInstitutionPeriodDto {
  @IsString()
  @Length(1, 120)
  @Matches(/\S/)
  nombre: string;

  @IsString()
  @Length(1, 60)
  @Matches(/\S/)
  codigo: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(AcademicPeriodType)
  tipo?: AcademicPeriodType;

  @Matches(periodDatePattern)
  @IsISO8601({ strict: true, strictSeparator: true })
  fechaInicio: string;

  @Matches(periodDatePattern)
  @IsISO8601({ strict: true, strictSeparator: true })
  fechaFin: string;
}

export class UpdateInstitutionPeriodDto extends PartialType(
  CreateInstitutionPeriodDto,
  { skipNullProperties: false },
) {}

export class CreateAcademicPeriodDto extends CreateInstitutionPeriodDto {
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @Matches(periodDatePattern)
  @IsISO8601({ strict: true, strictSeparator: true })
  fechaCierre?: string | null;
}

export class UpdateAcademicPeriodDto extends PartialType(
  CreateAcademicPeriodDto,
  { skipNullProperties: false },
) {}
