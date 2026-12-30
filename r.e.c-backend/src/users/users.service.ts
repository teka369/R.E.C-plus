import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { lockInstitution } from '../common/institution-lock';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserRole } from './dto/user-role.enum';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import {
  PaginationQuery,
  paginateParams,
  buildPaginatedResult,
  PaginatedResult,
} from '../common/dto/pagination.dto';

import { Actor } from '../common/tenant';
import { TenantScopedService } from '../common/tenant-scoped.service';
import { generateInitialPassword } from './initial-password.util';

function createId(): string {
  return 'c' + randomBytes(16).toString('hex');
}

@Injectable()
export class UsersService extends TenantScopedService {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  private normalizeRole(role?: UserRole): UserRole {
    if (role === UserRole.SUPER_ADMIN) return UserRole.SUPER_ADMIN;
    if (role === UserRole.PROFESOR) return UserRole.PROFESOR;
    if (role === UserRole.SECRETARIA) return UserRole.SECRETARIA;
    return UserRole.ESTUDIANTE;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private resolveTargetInstitution(
    actor: Actor,
    dto: { institutionId?: number },
  ): number | null {
    if (actor.role === UserRole.SUPER_ADMIN) {
      if (dto.institutionId !== undefined) return dto.institutionId;
      return null;
    }

    return this.getActorInstitutionId(actor);
  }

  private async assertTenantVisibility(
    actor: Actor,
    userId: number,
  ): Promise<void> {
    if (actor.role === UserRole.SUPER_ADMIN) return;

    const actorInstitutionId = this.getActorInstitutionId(actor);
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { institutionId: true },
    });

    if (!target || target.institutionId !== actorInstitutionId) {
      throw new BadRequestException(
        'Usuario fuera del alcance de su institucion',
      );
    }
  }

  private async assertTenantVisibilityByPublicId(
    actor: Actor,
    publicId: string,
  ): Promise<void> {
    if (actor.role === UserRole.SUPER_ADMIN) return;

    const actorInstitutionId = this.getActorInstitutionId(actor);
    const target = await this.prisma.user.findUnique({
      where: { publicId },
      select: { institutionId: true },
    });

    if (!target || target.institutionId !== actorInstitutionId) {
      throw new BadRequestException(
        'Usuario fuera del alcance de su institucion',
      );
    }
  }

  private async resolveInternalId(publicId: string): Promise<number> {
    const user = await this.prisma.user.findUnique({
      where: { publicId },
      select: { id: true },
    });
    if (!user) throw new BadRequestException('Usuario no encontrado');
    return user.id;
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    return 'Error desconocido';
  }

  /**
   * Count only after locking this school. Any operation that consumes a new
   * seat must perform the final write in the same transaction.
   */
  private async assertAvailableSeat(
    tx: Prisma.TransactionClient,
    institutionId: number,
  ) {
    const institution = await lockInstitution(tx, institutionId);
    const usersCount = await tx.user.count({
      where: { institutionId, role: { not: 'SECRETARIA' } },
    });
    this.assertBelowLimit(usersCount, institution.maxUsers);
  }

  private assertBelowLimit(usersCount: number, maxUsers: number) {
    if (usersCount >= maxUsers) {
      throw new BadRequestException(
        `Límite de usuarios alcanzado. Máximo: ${maxUsers}, Actuales: ${usersCount}. Contacte al administrador para aumentar.`,
      );
    }
  }

  // Fast rejection avoids expensive bcrypt work for a full school (especially
  // large bulk imports). This snapshot is NOT the authorization to write:
  // a successful precheck must still acquire the lock and recheck capacity.
  private async precheckAvailableSeat(institutionId: number) {
    const institution = await this.prisma.institution.findUnique({
      where: { id: institutionId },
      select: {
        maxUsers: true,
        _count: {
          select: { users: { where: { role: { not: 'SECRETARIA' } } } },
        },
      },
    });
    if (!institution) {
      throw new BadRequestException('Institución no encontrada');
    }
    this.assertBelowLimit(institution._count.users, institution.maxUsers);
  }

  async create(actor: Actor, data: CreateUserDto) {
    const role = this.normalizeRole(data.role);
    if (actor.role !== UserRole.SUPER_ADMIN && role === UserRole.SUPER_ADMIN) {
      throw new BadRequestException(
        'Solo SUPER_ADMIN puede crear usuarios SUPER_ADMIN',
      );
    }

    const institutionId = this.resolveTargetInstitution(actor, data);
    if (institutionId !== null && role !== UserRole.SECRETARIA) {
      await this.precheckAvailableSeat(institutionId);
    }

    const codigo = createId();
    const generatedPassword = !data.password;
    const plainPassword = data.password || generateInitialPassword();
    if (plainPassword === codigo) {
      throw new BadRequestException(
        'La contraseña no puede ser el código de usuario',
      );
    }
    const hashedPassword = await bcrypt.hash(plainPassword, 12);

    const createUser = (tx: Prisma.TransactionClient) =>
      tx.user.create({
        data: {
          institutionId,
          nombres: data.nombres,
          apellidos: data.apellidos,
          email: this.normalizeEmail(data.email),
          password: hashedPassword,
          codigo,
          role,
          mustChangePassword: generatedPassword,
        },
        select: {
          id: true,
          publicId: true,
          institutionId: true,
          nombres: true,
          apellidos: true,
          email: true,
          codigo: true,
          role: true,
          mustChangePassword: true,
          createdAt: true,
          updatedAt: true,
        },
      });

    // Keep expensive password hashing outside the database lock.
    const created =
      institutionId !== null && role !== UserRole.SECRETARIA
        ? await this.prisma.$transaction(
            async (tx) => {
              await this.assertAvailableSeat(tx, institutionId);
              return createUser(tx);
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
          )
        : await createUser(this.prisma);

    if (!generatedPassword) return created;
    return { ...created, temporaryPassword: plainPassword };
  }

  async findAll(
    actor: Actor,
    role?: UserRole,
    institutionId?: number,
    pagination?: PaginationQuery,
  ): Promise<PaginatedResult<object>> {
    const resolvedRole = role ? this.normalizeRole(role) : undefined;
    const where =
      actor.role === UserRole.SUPER_ADMIN
        ? {
            ...(resolvedRole ? { role: resolvedRole } : {}),
            ...(institutionId ? { institutionId } : {}),
          }
        : {
            ...(resolvedRole ? { role: resolvedRole } : {}),
            institutionId: this.getActorInstitutionId(actor),
          };

    const { skip, take, page, limit } = paginateParams(pagination ?? {});

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        select: {
          id: true,
          publicId: true,
          institutionId: true,
          nombres: true,
          apellidos: true,
          email: true,
          codigo: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { id: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return buildPaginatedResult(data, total, page, limit);
  }

  async findOne(actor: Actor, id: number) {
    await this.assertTenantVisibility(actor, id);

    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        publicId: true,
        institutionId: true,
        nombres: true,
        apellidos: true,
        email: true,
        codigo: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        institution: { select: { dominio: true } },
      },
    });
  }

  async findOneByPublicId(actor: Actor, publicId: string) {
    await this.assertTenantVisibilityByPublicId(actor, publicId);

    return this.prisma.user.findUnique({
      where: { publicId },
      select: {
        id: true,
        publicId: true,
        institutionId: true,
        nombres: true,
        apellidos: true,
        email: true,
        codigo: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        institution: { select: { dominio: true } },
      },
    });
  }

  async update(actor: Actor, id: number, data: UpdateUserDto) {
    // Validar que id sea un número válido
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) {
      throw new BadRequestException('ID de usuario inválido');
    }

    if (
      actor.role !== UserRole.SUPER_ADMIN &&
      data.role === UserRole.SUPER_ADMIN
    ) {
      throw new BadRequestException(
        'Solo SUPER_ADMIN puede asignar rol SUPER_ADMIN',
      );
    }

    const updateInstitutionId =
      actor.role === UserRole.SUPER_ADMIN
        ? data.institutionId
        : this.getActorInstitutionId(actor);

    return this.prisma.$transaction(
      async (tx) => {
        // Lock the target user first, so role changes/transfers cannot race
        // with another update using stale membership or role information.
        const [current] = await tx.$queryRaw<
          { institutionId: number | null; role: UserRole }[]
        >`SELECT "institutionId", role FROM "User" WHERE id = ${id} FOR NO KEY UPDATE`;
        if (
          !current ||
          (actor.role !== UserRole.SUPER_ADMIN &&
            current.institutionId !== this.getActorInstitutionId(actor))
        ) {
          throw new BadRequestException(
            'Usuario fuera del alcance de su institucion',
          );
        }

        const nextInstitutionId =
          updateInstitutionId !== undefined
            ? updateInstitutionId
            : current.institutionId;
        const nextRole = data.role
          ? this.normalizeRole(data.role)
          : current.role;
        if (
          nextInstitutionId !== null &&
          nextRole !== UserRole.SECRETARIA &&
          (current.institutionId !== nextInstitutionId ||
            current.role === UserRole.SECRETARIA)
        ) {
          await this.assertAvailableSeat(tx, nextInstitutionId);
        }

        return tx.user.update({
          where: { id },
          data: {
            institutionId:
              updateInstitutionId !== undefined
                ? updateInstitutionId
                : undefined,
            nombres: data.nombres ?? undefined,
            apellidos: data.apellidos ?? undefined,
            email: data.email ? this.normalizeEmail(data.email) : undefined,
            role: data.role ? this.normalizeRole(data.role) : undefined,
          },
          select: {
            id: true,
            publicId: true,
            institutionId: true,
            nombres: true,
            apellidos: true,
            email: true,
            codigo: true,
            role: true,
            createdAt: true,
            updatedAt: true,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async updateByPublicId(actor: Actor, publicId: string, data: UpdateUserDto) {
    const internalId = await this.resolveInternalId(publicId);
    return this.update(actor, internalId, data);
  }

  async removeByPublicId(actor: Actor, publicId: string) {
    const internalId = await this.resolveInternalId(publicId);
    return this.remove(actor, internalId);
  }

  async remove(actor: Actor, id: number) {
    await this.assertTenantVisibility(actor, id);

    return this.prisma.user.delete({ where: { id } });
  }

  // Preserve partial success per row; each row uses the same authorization,
  // password and quota-safe transaction as an individual registration.
  async bulkCreate(actor: Actor, items: CreateUserDto[]) {
    const results: {
      index: number;
      id?: number;
      codigo?: string;
      temporaryPassword?: string;
      error?: string;
    }[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const created = await this.create(actor, items[i]);
        results.push({
          index: i,
          id: created.id,
          codigo: created.codigo,
          ...('temporaryPassword' in created
            ? { temporaryPassword: created.temporaryPassword }
            : {}),
        });
      } catch (error: unknown) {
        results.push({ index: i, error: this.getErrorMessage(error) });
      }
    }
    const created = results.filter((r) => r.id).length;
    const failed = results.filter((r) => r.error).length;
    return { created, failed, results };
  }

  // Método para cambiar contraseña
  async changePassword(id: number, newPassword: string) {
    const hashed = await bcrypt.hash(newPassword, 12);
    return this.prisma.user.update({
      where: { id },
      data: { password: hashed, mustChangePassword: false },
      select: {
        publicId: true,
        nombres: true,
        apellidos: true,
        email: true,
      },
    });
  }

  // Cambiar contraseña validando la actual (para el propio usuario)
  async changePasswordWithValidation(
    id: number,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new BadRequestException('Usuario no encontrado');

    // Validación estricta: la contraseña almacenada debe estar hasheada
    const isHashed =
      typeof user.password === 'string' && user.password.startsWith('$2');
    if (!isHashed) {
      // Rechazar flujos inseguros: solicitar restablecimiento administrativo
      throw new BadRequestException(
        'La contraseña almacenada es inválida. Solicite un restablecimiento a Secretaría.',
      );
    }
    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid)
      throw new BadRequestException('La contraseña actual no es correcta');

    const hashed = await bcrypt.hash(newPassword, 12);
    return this.prisma.user.update({
      where: { id },
      data: { password: hashed, mustChangePassword: false },
      select: {
        publicId: true,
        nombres: true,
        apellidos: true,
        email: true,
      },
    });
  }

  async changePasswordByPublicId(publicId: string, newPassword: string) {
    const internalId = await this.resolveInternalId(publicId);
    return this.changePassword(internalId, newPassword);
  }

  async changePasswordWithValidationByPublicId(
    publicId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const internalId = await this.resolveInternalId(publicId);
    return this.changePasswordWithValidation(
      internalId,
      currentPassword,
      newPassword,
    );
  }

  async savePushToken(
    userId: number,
    token: string,
    platform: string,
  ): Promise<void> {
    await this.prisma.pushToken.upsert({
      where: { userId_token: { userId, token } },
      update: { platform },
      create: { userId, token, platform },
    });
  }

  async getPushTokensByUser(userId: number): Promise<string[]> {
    const tokens = await this.prisma.pushToken.findMany({
      where: { userId },
      select: { token: true },
    });
    return tokens.map((t) => t.token);
  }

  async getPushTokensByInstitution(institutionId: number): Promise<string[]> {
    const tokens = await this.prisma.pushToken.findMany({
      where: { user: { institutionId } },
      select: { token: true },
    });
    return tokens.map((t) => t.token);
  }
}
