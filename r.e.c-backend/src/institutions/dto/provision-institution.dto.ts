import {
  ArrayMinSize,
  ArrayMaxSize,
  IsDefined,
  IsArray,
  IsEmail,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CreateInstitutionDto } from './create-institution.dto';

export class ProvisionSecretaryDto {
  @IsString()
  @Length(1, 60)
  nombres: string;

  @IsString()
  @Length(1, 60)
  apellidos: string;

  @IsEmail()
  email: string;

  @IsString()
  @Length(8, 72)
  password: string;
}

export class ProvisionInstitutionDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => CreateInstitutionDto)
  institution: CreateInstitutionDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ProvisionSecretaryDto)
  secretarias: ProvisionSecretaryDto[];
}
