import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class PromoteGroupMappingDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  sourceGroupId: number;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  targetGroupId: number;

  @IsArray()
  @ArrayMaxSize(1000)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(2147483647, { each: true })
  repeatStudentIds: number[];

  // Compatibility for existing clients; the current web UI always supplies
  // the exact source roster reviewed by Secretaría.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(2147483647, { each: true })
  expectedStudentIds?: number[];
}

export class PromoteGradeDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  sourceGradeId: number;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  targetGradeId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  expectedPeriodId?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PromoteGroupMappingDto)
  mappings: PromoteGroupMappingDto[];
}
