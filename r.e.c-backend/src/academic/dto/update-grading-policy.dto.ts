import { IsEnum, IsObject, ValidateIf } from 'class-validator';
import { GradingMode } from '@prisma/client';

export class UpdateGradingPolicyDto {
  @IsEnum(GradingMode)
  gradingMode: GradingMode;

  @ValidateIf(
    (dto: UpdateGradingPolicyDto) => dto.competencyWeights !== undefined,
  )
  @IsObject()
  competencyWeights?: Record<string, number>;
}
