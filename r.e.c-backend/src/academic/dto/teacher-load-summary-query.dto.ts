import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class TeacherLoadSummaryQuery {
  // Optional for compatibility with existing clients. The dashboard only
  // requests the eight rows that it actually renders.
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
