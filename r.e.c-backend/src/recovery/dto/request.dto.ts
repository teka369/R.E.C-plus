import {
  IsDateString,
  IsEnum,
  IsInt,
  IsIn,
  Matches,
  NotContains,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { RecoveryRequestStatus, RecoveryRequestType } from '@prisma/client';
import { PaginationQuery } from '../../common/dto/pagination.dto';

export class CreateRecoveryRequestDto {
  @IsInt()
  subjectId: number;

  @IsEnum(RecoveryRequestType)
  type: RecoveryRequestType;

  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason: string;
}

export class UpdateRecoveryRequestStatusDto {
  @IsEnum(RecoveryRequestStatus)
  status: RecoveryRequestStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  teacherComment?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  finalScore?: number;
}

export class RecoveryRequestQuery extends PaginationQuery {
  @IsOptional()
  @IsEnum(RecoveryRequestStatus)
  status?: RecoveryRequestStatus;
}

export class PendingInboxQuery extends PaginationQuery {
  @IsOptional()
  @IsEnum(RecoveryRequestType)
  type?: RecoveryRequestType;

  @IsOptional()
  @IsIn(['BEFORE', 'WITHIN', 'AFTER'])
  band?: 'BEFORE' | 'WITHIN' | 'AFTER';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(/^\s*(?:\S+\s+){0,5}\S*$/)
  @NotContains(String.fromCharCode(0))
  q?: string;
}
