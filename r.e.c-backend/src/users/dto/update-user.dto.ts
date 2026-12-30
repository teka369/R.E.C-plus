import { OmitType, PartialType, PickType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto';

// Password changes have a dedicated, transactional endpoint.
export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, ['password'] as const),
) {}

// The institutional login email, role and school are managed by administration.
export class UpdateProfileDto extends PartialType(
  PickType(CreateUserDto, ['nombres', 'apellidos'] as const),
) {}
