import { IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateStudentGroupDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  groupId: number;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  expectedGroupId?: number | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  expectedPeriodId?: number;
}

export class AssignStudentGroupDto extends UpdateStudentGroupDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  studentId: number;
}

export class RemoveStudentGroupQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  expectedGroupId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  expectedPeriodId?: number;
}
