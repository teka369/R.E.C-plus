import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQuery } from '../../common/dto/pagination.dto';
import {
  StudyMaterialType,
  StudyMaterialVisibility,
} from './create-study-material.dto';

export class ListStudyMaterialsDto extends PaginationQuery {
  @IsOptional()
  @Max(100000)
  override page?: number = 1;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsEnum(StudyMaterialType)
  type?: StudyMaterialType;

  @IsOptional()
  @IsEnum(StudyMaterialVisibility)
  visibility?: StudyMaterialVisibility;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  groupId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  subjectId?: number;

  @IsOptional()
  @IsIn(['true', 'false'])
  mine?: 'true' | 'false';
}
