import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { BulkPreflightDto } from './dto/bulk-preflight.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto, UpdateProfileDto } from './dto/update-user.dto';
import type { Actor } from '../common/tenant';
import { UserRole } from './dto/user-role.enum';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { SavePushTokenDto } from './dto/push-token.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ListUsersQuery } from './dto/list-users.dto';

type AuthenticatedRequest = { user: Actor & { email: string } };

@Controller('users')
@ApiTags('Users')
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SECRETARIA, UserRole.SUPER_ADMIN)
  @Post()
  create(@Body() dto: CreateUserDto, @Req() req: AuthenticatedRequest) {
    return this.usersService.create(req.user, dto);
  }

  // Exact, school-scoped duplicate hints. Never enumerate other tenants.
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SECRETARIA)
  @Post('bulk/preflight')
  @HttpCode(200)
  bulkPreflight(
    @Body() dto: BulkPreflightDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.bulkPreflight(req.user, dto.emails);
  }

  // Registro masivo de usuarios (SECRETARIA) — máximo 200 por request
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SECRETARIA, UserRole.SUPER_ADMIN)
  @Post('bulk')
  bulkCreate(@Body() dtos: unknown[], @Req() req: AuthenticatedRequest) {
    if (!Array.isArray(dtos) || dtos.length === 0) {
      throw new BadRequestException(
        'Se requiere un arreglo con al menos 1 usuario',
      );
    }
    if (dtos.length > 200) {
      throw new BadRequestException('Máximo 200 usuarios por solicitud');
    }
    return this.usersService.bulkCreate(req.user, dtos);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SECRETARIA, UserRole.SUPER_ADMIN)
  @Get()
  findAll(@Query() query: ListUsersQuery, @Req() req: AuthenticatedRequest) {
    const { role, institutionId, page, limit, q } = query;
    return this.usersService.findAll(
      req.user,
      role,
      institutionId,
      { page, limit },
      q,
    );
  }

  // Obtener perfil del usuario actual (DEBE estar antes de /:id)
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async getProfile(@Req() req: AuthenticatedRequest) {
    if (!req.user?.userId) {
      throw new ForbiddenException('No autorizado: identidad no válida');
    }
    return this.usersService.findOne(req.user, req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('push-token')
  async savePushToken(
    @Body() dto: SavePushTokenDto,
    @Req() req: AuthenticatedRequest,
  ) {
    await this.usersService.savePushToken(req.user, dto.token, dto.platform);
    return { saved: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.usersService.findOneByPublicId(req.user, id);
  }

  // Static self-service routes must precede /:id routes.
  @UseGuards(JwtAuthGuard)
  @Patch('me')
  updateProfile(
    @Body() dto: UpdateProfileDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.updateProfile(req.user, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me/password')
  changeMyPassword(
    @Body() dto: ChangePasswordDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.changePassword(req.user, req.user.userId, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SECRETARIA, UserRole.SUPER_ADMIN)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.updateByPublicId(req.user, id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SECRETARIA, UserRole.SUPER_ADMIN)
  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.usersService.removeByPublicId(req.user, id);
  }

  // Legacy public-ID route: service resolves self vs administrative reset,
  // verifies current password for every self change and rechecks tenant atomically.
  @UseGuards(JwtAuthGuard)
  @Patch(':id/password')
  changePassword(
    @Param('id') id: string,
    @Body() dto: ChangePasswordDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.changePasswordByPublicId(req.user, id, dto);
  }
}
