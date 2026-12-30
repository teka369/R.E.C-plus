import { IsInt, Min } from 'class-validator';

export class AssignGroupSubjectDto {
  @IsInt()
  @Min(1)
  groupId: number;

  @IsInt()
  @Min(1)
  subjectId: number;
}

export class AssignTeacherDto extends AssignGroupSubjectDto {
  @IsInt()
  @Min(1)
  teacherId: number;
}
