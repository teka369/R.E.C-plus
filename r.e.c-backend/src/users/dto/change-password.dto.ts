import { IsOptional, IsString, Length } from 'class-validator';

export class ChangePasswordDto {
  @IsOptional()
  @IsString()
  @Length(6, 128)
  currentPassword?: string;

  @IsString()
  @Length(8, 72)
  newPassword: string;
}
