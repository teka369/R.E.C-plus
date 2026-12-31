import { IsDateString, IsInt, IsOptional, Min } from 'class-validator';

export class SetRecoveryPeriodDto {
  @IsDateString()
  startAt: string;

  @IsDateString()
  endAt: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedAcademicPeriodId?: number;
}

export class RecoveryPeriodViewDto {
  academicPeriodId: number | null;
  active: boolean;
  startAt: string | null;
  endAt: string | null;
}
