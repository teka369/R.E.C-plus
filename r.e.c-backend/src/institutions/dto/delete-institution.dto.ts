import { IsString, Length } from 'class-validator';

export class DeleteInstitutionDto {
  @IsString()
  @Length(2, 120)
  confirmationName: string;
}
