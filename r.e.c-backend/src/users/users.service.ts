import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  ConflictException,
  HttpException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EnrollmentStatus, Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { lockInstitution } from '../common/institution-lock';
import { currentSchoolUserScope } from '../common/current-school-user-scope';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto, UpdateProfileDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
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
import {
  lockUserSecurity,
  revokeUserCredentials,
} from '../auth/user-security-lock';
import { matchesAuthVersion } from '../auth/institution-auth-version';
import { hasValidRoleInstitution } from '../auth/role-institution.util';
import {
  assertNewPassword,
  verifyPassword,
} from '../auth/password-policy.util';
import {
  assertGlobalPlatformIdentity,
  lockPlatformAdministrator,
} from '../auth/platform-admin-lock';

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

  private assertRoleSchool(role: UserRole, institutionId: number | null) {
    if (!hasValidRoleInstitution(role, institutionId))
      throw new BadRequestException(
        'SUPER_ADMIN es global; los demás roles requieren una institución',
      );
  }

  private profileScope(actor: Actor): Prisma.UserWhereInput {
    if (actor.role === UserRole.SUPER_ADMIN) {
      assertGlobalPlatformIdentity(actor);
      return {
        deletedAt: null,
        OR: [
          { id: actor.userId },
          { role: UserRole.SECRETARIA, institutionId: { not: null } },
        ],
      };
    }
    return {
      ...currentSchoolUserScope(actor),
      deletedAt: null,
      role: { not: UserRole.SUPER_ADMIN },
      ...(actor.role === UserRole.SECRETARIA ? {} : { id: actor.userId }),
    };
  }

  private async readProfile(
    actor: Actor,
    key: { id: number } | { publicId: string },
  ) {
    const profile = await this.prisma.user.findFirst({
      where: { AND: [key, this.profileScope(actor)] },
      select: {
        id: true,
        publicId: true,
        institutionId: true,
        nombres: true,
        apellidos: true,
        email: true,
        codigo:
          actor.role !== UserRole.SUPER_ADMIN ||
          ('id' in key && key.id === actor.userId),
        role: true,
        mustChangePassword: true,
        createdAt: true,
        updatedAt: true,
        institution: { select: { dominio: true } },
      },
    });
    if (!profile) {
      if (actor.role === UserRole.SUPER_ADMIN)
        throw new ForbiddenException(
          'Cuenta fuera del alcance de administración de plataforma',
        );
      if (actor.role !== UserRole.SECRETARIA)
        throw new ForbiddenException('No autorizado');
      throw new BadRequestException(
        'Usuario fuera del alcance de su institución',
      );
    }
    return profile;
  }

  private async resolveInternalId(
    actor: Actor,
    publicId: string,
  ): Promise<number> {
    if (actor.role === UserRole.SUPER_ADMIN) {
      const scoped = await this.prisma.user.findFirst({
        where: { AND: [{ publicId }, this.profileScope(actor)] },
        select: { id: true },
      });
      if (!scoped)
        throw new ForbiddenException(
          'Cuenta fuera del alcance de administración de plataforma',
        );
      return scoped.id;
    }
    const user = await this.prisma.user.findUnique({
      where: { publicId },
      select: { id: true },
    });
    if (!user) throw new BadRequestException('Usuario no encontrado');
    return user.id;
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpException && error.getStatus() < 500)
      return error.message;
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    )
      return 'Ya existe un usuario con estos datos de acceso';
    return 'No fue posible registrar este usuario';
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
      where: { institutionId, role: { not: 'SECRETARIA' }, deletedAt: null },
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
          select: {
            users: { where: { role: { not: 'SECRETARIA' }, deletedAt: null } },
          },
        },
      },
    });
    if (!institution) {
      throw new BadRequestException('Institución no encontrada');
    }
    this.assertBelowLimit(institution._count.users, institution.maxUsers);
  }

  /** Platform support mutations must leave an atomic, minimal audit event.
   * Do not persist emails, names, recovery codes or credential values here. */
  private async auditPlatformAccount(
    tx: Prisma.TransactionClient,
    actor: Actor,
    target: { publicId: string; institutionId: number | null },
    action: 'CREATE' | 'UPDATE' | 'ARCHIVE' | 'PASSWORD_RESET',
    newValues: Prisma.InputJsonObject,
  ) {
    if (actor.role !== UserRole.SUPER_ADMIN || target.institutionId === null)
      return;
    await tx.auditLog.create({
      data: {
        userId: actor.userId,
        institutionId: target.institutionId,
        tableName: 'User',
        recordId: target.publicId,
        action,
        newValues,
      },
    });
  }

  async create(actor: Actor, data: CreateUserDto) {
    this.assertAdministrator(actor);
    const role = this.normalizeRole(data.role);
    if (actor.role === UserRole.SUPER_ADMIN && role !== UserRole.SECRETARIA)
      throw new ForbiddenException(
        'Administración de plataforma solo crea cuentas de Secretaría',
      );
    if (actor.role !== UserRole.SUPER_ADMIN && role === UserRole.SUPER_ADMIN) {
      throw new BadRequestException(
        'Solo SUPER_ADMIN puede crear usuarios SUPER_ADMIN',
      );
    }

    const institutionId = this.resolveTargetInstitution(actor, data);
    this.assertRoleSchool(role, institutionId);
    if (institutionId !== null && role !== UserRole.SECRETARIA) {
      await this.precheckAvailableSeat(institutionId);
    }

    const codigo = createId();
    const generatedPassword = !data.password;
    const plainPassword = data.password || generateInitialPassword();
    assertNewPassword(plainPassword, codigo);
    const hashedPassword = await bcrypt.hash(plainPassword, 12);

    const createUser = (tx: Prisma.TransactionClient) =>
      tx.user.create({
        data: {
          institutionId,
          nombres: data.nombres,
          apellidos: data.apellidos,
          email: this.normalizeEmail(data.email),
          password: hashedPassword,
          passwordExact: true,
          codigo,
          role,
          mustChangePassword:
            generatedPassword || actor.role === UserRole.SUPER_ADMIN,
        },
        select: {
          id: true,
          publicId: true,
          institutionId: true,
          nombres: true,
          apellidos: true,
          email: true,
          codigo: actor.role !== UserRole.SUPER_ADMIN,
          role: true,
          mustChangePassword: true,
          createdAt: true,
          updatedAt: true,
        },
      });

    // Keep expensive password hashing outside the database lock.
    const created = await this.prisma.$transaction(
      async (tx) => {
        if (actor.role === UserRole.SUPER_ADMIN) {
          await lockPlatformAdministrator(tx, actor);
          const school = await lockInstitution(tx, institutionId!);
          if (!school.activa)
            throw new ConflictException(
              'Reactiva el colegio antes de crear una cuenta',
            );
        } else {
          await this.lockedActor(tx, actor, [actor.userId]);
        }
        if (institutionId !== null && actor.role !== UserRole.SUPER_ADMIN) {
          if (role !== UserRole.SECRETARIA)
            await this.assertAvailableSeat(tx, institutionId);
          else await lockInstitution(tx, institutionId);
        }
        const user = await createUser(tx);
        await this.auditPlatformAccount(tx, actor, user, 'CREATE', {
          role: user.role,
          mustChangePassword: user.mustChangePassword,
        });
        return user;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    if (!generatedPassword) return created;
    return { ...created, temporaryPassword: plainPassword };
  }

  async findAll(
    actor: Actor,
    role?: UserRole,
    institutionId?: number,
    pagination?: PaginationQuery,
    q?: string,
  ): Promise<PaginatedResult<object>> {
    this.assertAdministrator(actor);
    const resolvedRole = role ? this.normalizeRole(role) : undefined;
    const platform = actor.role === UserRole.SUPER_ADMIN;
    if (
      platform &&
      (!Number.isSafeInteger(institutionId) ||
        institutionId! < 1 ||
        (resolvedRole && resolvedRole !== UserRole.SECRETARIA))
    )
      throw new ForbiddenException(
        'Selecciona un colegio para consultar sus cuentas de Secretaría',
      );
    const scope: Prisma.UserWhereInput =
      actor.role === UserRole.SUPER_ADMIN
        ? { role: UserRole.SECRETARIA, institutionId }
        : {
            role:
              resolvedRole && resolvedRole !== UserRole.SUPER_ADMIN
                ? resolvedRole
                : resolvedRole
                  ? { in: [] }
                  : { not: UserRole.SUPER_ADMIN },
            ...currentSchoolUserScope(actor),
          };

    const terms = (q ?? '').trim().split(/\s+/).filter(Boolean);
    const where: Prisma.UserWhereInput = {
      ...scope,
      deletedAt: null,
      ...(terms.length
        ? {
            AND: terms.map((term) => {
              const contains = term.replace(/[\\%_]/g, (char) => '\\' + char);
              const match = { contains, mode: 'insensitive' as const };
              return {
                OR: [
                  { nombres: match },
                  { apellidos: match },
                  { email: match },
                  ...(!platform ? [{ codigo: match }] : []),
                ],
              };
            }),
          }
        : {}),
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
          codigo: !platform,
          role: true,
          mustChangePassword: true,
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
    return this.readProfile(actor, { id });
  }

  async findOneByPublicId(actor: Actor, publicId: string) {
    return this.readProfile(actor, { publicId });
  }

  /** Lock both actors in stable order and recheck the identity used to
   * authorize the write. A target transfer or actor demotion cannot race
   * password resets or role changes. */
  private async lockedActor(
    tx: Prisma.TransactionClient,
    actor: Actor,
    ids: number[],
  ) {
    if (actor.role === UserRole.SUPER_ADMIN)
      assertGlobalPlatformIdentity(actor);
    const users = await lockUserSecurity(tx, ids);
    const currentActor = users.find((user) => user.id === actor.userId);
    if (
      !currentActor ||
      currentActor.deletedAt ||
      currentActor.role !== actor.role ||
      currentActor.institutionId !== (actor.institutionId ?? null) ||
      !matchesAuthVersion(currentActor.authVersion, actor.userAuthVersion)
    ) {
      throw new UnauthorizedException(
        'La cuenta cambió; vuelve a iniciar sesión',
      );
    }
    if (currentActor.institutionId !== null) {
      // Administrative writes may consume a seat in this school: acquire
      // the exclusive lock first instead of upgrading a shared lock later.
      const school = await lockInstitution(
        tx,
        currentActor.institutionId,
        actor.role === UserRole.SECRETARIA ? 'exclusive' : 'shared',
      );
      if (
        !school.activa ||
        !matchesAuthVersion(school.authVersion, actor.institutionAuthVersion)
      )
        throw new UnauthorizedException(
          'La institución cambió; vuelve a iniciar sesión',
        );
    }
    if (actor.sessionFamilyId) {
      const active = await tx.authSession.findFirst({
        where: {
          userId: actor.userId,
          familyId: actor.sessionFamilyId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (!active) throw new UnauthorizedException('Sesión revocada');
    }
    return users;
  }

  private async lockedTarget(
    tx: Prisma.TransactionClient,
    actor: Actor,
    targetId: number,
  ) {
    const platformOther =
      actor.role === UserRole.SUPER_ADMIN && actor.userId !== targetId;
    const users = platformOther
      ? await lockPlatformAdministrator(tx, actor, [targetId])
      : await this.lockedActor(tx, actor, [actor.userId, targetId]);
    const target = users.find((user) => user.id === targetId);
    if (platformOther) {
      if (
        !target ||
        target.deletedAt ||
        target.role !== UserRole.SECRETARIA ||
        target.institutionId === null
      )
        throw new ForbiddenException(
          'Cuenta fuera del alcance de administración de plataforma',
        );
      await lockInstitution(tx, target.institutionId);
    }
    if (!target || target.deletedAt)
      throw new BadRequestException('Usuario no encontrado');
    if (
      actor.role !== UserRole.SUPER_ADMIN &&
      (target.institutionId !== this.getActorInstitutionId(actor) ||
        target.role === UserRole.SUPER_ADMIN)
    ) {
      throw new BadRequestException(
        'Usuario fuera del alcance de su institución',
      );
    }
    return target;
  }

  private assertAdministrator(actor: Actor) {
    if (actor.role === UserRole.SUPER_ADMIN)
      assertGlobalPlatformIdentity(actor);
    if (
      actor.role !== UserRole.SECRETARIA &&
      actor.role !== UserRole.SUPER_ADMIN
    ) {
      throw new ForbiddenException('No autorizado');
    }
  }

  private async assertRoleChangeSafe(
    tx: Prisma.TransactionClient,
    id: number,
    roleChanged: boolean,
  ) {
    if (!roleChanged) return;
    const linked = await tx.user.findFirst({
      where: {
        id,
        OR: [
          {
            studentGroups: {
              some: {
                status: EnrollmentStatus.ACTIVE,
                endedAt: null,
                deletedAt: null,
              },
            },
          },
          { teacherAssignments: { some: {} } },
          { teacherOfferingAssignments: { some: {} } },
          { directedGroups: { some: {} } },
        ],
      },
      select: { id: true },
    });
    if (linked)
      throw new ConflictException(
        'El usuario tiene asignaciones activas. Retíralas o reasígnalas antes de cambiar su rol.',
      );
  }

  async update(actor: Actor, id: number, data: UpdateUserDto) {
    this.assertAdministrator(actor);
    if (!Number.isSafeInteger(id) || id < 1)
      throw new BadRequestException('ID de usuario inválido');
    if (
      actor.role !== UserRole.SUPER_ADMIN &&
      data.role === UserRole.SUPER_ADMIN
    ) {
      throw new BadRequestException(
        'Solo SUPER_ADMIN puede asignar rol SUPER_ADMIN',
      );
    }
    return this.prisma.$transaction(
      async (tx) => {
        const current = await this.lockedTarget(tx, actor, id);
        if (
          data.institutionId !== undefined &&
          data.institutionId !== current.institutionId
        )
          throw new ForbiddenException(
            'No se puede trasladar una cuenta entre colegios desde este endpoint',
          );
        if (
          actor.role === UserRole.SUPER_ADMIN &&
          (id === actor.userId ||
            (data.role !== undefined && data.role !== UserRole.SECRETARIA))
        )
          throw new ForbiddenException(
            'Administración de plataforma no cambia el rol de una cuenta',
          );
        const nextRole = data.role
          ? this.normalizeRole(data.role)
          : current.role;
        this.assertRoleSchool(nextRole, current.institutionId);
        await this.assertRoleChangeSafe(tx, id, current.role !== nextRole);
        const nextEmail =
          data.email != null ? this.normalizeEmail(data.email) : current.email;
        if (
          current.institutionId !== null &&
          nextRole !== UserRole.SECRETARIA &&
          current.role === UserRole.SECRETARIA
        )
          await this.assertAvailableSeat(tx, current.institutionId);
        const changed =
          current.role !== nextRole || current.email !== nextEmail;
        const updated = await tx.user.update({
          where: { id },
          data: {
            nombres: data.nombres ?? undefined,
            apellidos: data.apellidos ?? undefined,
            email: nextEmail,
            role: nextRole,
            ...(changed ? { authVersion: { increment: 1 } } : {}),
          },
          select: {
            id: true,
            publicId: true,
            institutionId: true,
            nombres: true,
            apellidos: true,
            email: true,
            codigo: actor.role !== UserRole.SUPER_ADMIN,
            role: true,
            createdAt: true,
            updatedAt: true,
          },
        });
        if (changed) await revokeUserCredentials(tx, id);
        await this.auditPlatformAccount(tx, actor, current, 'UPDATE', {
          fields: Object.keys(data),
          authVersionChanged: changed,
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async updateProfile(actor: Actor, data: UpdateProfileDto) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockedTarget(tx, actor, actor.userId);
      return tx.user.update({
        where: { id: actor.userId },
        data: {
          nombres: data.nombres ?? undefined,
          apellidos: data.apellidos ?? undefined,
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
    });
  }

  async updateByPublicId(actor: Actor, publicId: string, data: UpdateUserDto) {
    const internalId = await this.resolveInternalId(actor, publicId);
    return this.update(actor, internalId, data);
  }

  async removeByPublicId(actor: Actor, publicId: string) {
    const internalId = await this.resolveInternalId(actor, publicId);
    return this.remove(actor, internalId);
  }

  async remove(actor: Actor, id: number) {
    this.assertAdministrator(actor);
    return this.prisma.$transaction(async (tx) => {
      const current = await this.lockedTarget(tx, actor, id);
      if (actor.userId === id)
        throw new ConflictException('No puedes dar de baja tu propia cuenta');
      if (current.role === UserRole.PROFESOR) {
        const assigned = await tx.user.findFirst({
          where: {
            id,
            OR: [
              { teacherAssignments: { some: {} } },
              { teacherOfferingAssignments: { some: {} } },
              { directedGroups: { some: {} } },
            ],
          },
          select: { id: true },
        });
        if (assigned)
          throw new ConflictException(
            'Reasigna las responsabilidades del docente antes de darlo de baja',
          );
      }
      const now = new Date();
      // Transaction delegates do not inherit the Prisma service interceptors.
      // Explicit archive preserves the student's previous records and closes
      // active enrollments; credentials and push registrations are revoked.
      await tx.studentGroup.updateMany({
        where: {
          studentId: id,
          status: EnrollmentStatus.ACTIVE,
          deletedAt: null,
        },
        data: { status: EnrollmentStatus.WITHDRAWN, endedAt: now },
      });
      const archived = await tx.user.update({
        where: { id },
        data: { deletedAt: now, authVersion: { increment: 1 } },
        select: { id: true, publicId: true },
      });
      await revokeUserCredentials(tx, id, now);
      await tx.pushToken.deleteMany({ where: { userId: id } });
      await this.auditPlatformAccount(tx, actor, current, 'ARCHIVE', {
        role: current.role,
        deletedAt: now.toISOString(),
      });
      return archived;
    });
  }

  async bulkPreflight(actor: Actor, emails: string[]) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('No autorizado');
    const normalized = [
      ...new Set(emails.map((email) => this.normalizeEmail(email))),
    ];
    const records = await this.prisma.user.findMany({
      where: {
        ...currentSchoolUserScope(actor),
        role: { not: UserRole.SUPER_ADMIN },
        // Archived school accounts still reserve their unique email.
        // Explicit predicate also opts out of the root soft-delete interceptor.
        OR: [{ deletedAt: null }, { deletedAt: { not: null } }],
        email: { in: normalized },
      },
      select: { email: true },
    });
    return { existingEmails: records.map(({ email }) => email) };
  }

  // Preserve partial success per row; each row uses the same authorization,
  // password and quota-safe transaction as an individual registration.
  async bulkCreate(actor: Actor, items: unknown[]) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('La carga masiva corresponde a Secretaría');
    const results: {
      index: number;
      id?: number;
      codigo?: string;
      temporaryPassword?: string;
      error?: string;
    }[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const item = items[i];
        if (!item || typeof item !== 'object' || Array.isArray(item))
          throw new BadRequestException('Fila inválida: se requiere un objeto');
        const dto = plainToInstance(CreateUserDto, item);
        const errors = await validate(dto, {
          whitelist: true,
          forbidNonWhitelisted: true,
          forbidUnknownValues: true,
        });
        if (errors.length) {
          const fields = errors.map((error) => error.property).join(', ');
          throw new BadRequestException('Campos inválidos: ' + fields);
        }
        const created = await this.create(actor, dto);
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

  async changePasswordByPublicId(
    actor: Actor,
    publicId: string,
    dto: ChangePasswordDto,
  ) {
    const id = await this.resolveInternalId(actor, publicId);
    return this.changePassword(actor, id, dto);
  }

  async changePassword(actor: Actor, id: number, dto: ChangePasswordDto) {
    const self = actor.userId === id;
    if (!self) this.assertAdministrator(actor);
    if (self && !dto.currentPassword)
      throw new ForbiddenException('La contraseña actual es requerida');
    // Precheck visibility before expensive bcrypt; it is repeated under lock.
    const snapshot = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        institutionId: true,
        password: true,
        passwordExact: true,
        codigo: true,
        authVersion: true,
        deletedAt: true,
      },
    });
    if (actor.role === UserRole.SUPER_ADMIN) {
      assertGlobalPlatformIdentity(actor);
      if (
        !snapshot ||
        snapshot.deletedAt ||
        (!self &&
          (String(snapshot.role) !== String(UserRole.SECRETARIA) ||
            snapshot.institutionId === null))
      )
        throw new ForbiddenException(
          'Cuenta fuera del alcance de administración de plataforma',
        );
    }
    if (!snapshot || snapshot.deletedAt)
      throw new BadRequestException('Usuario no encontrado');
    if (
      actor.role !== UserRole.SUPER_ADMIN &&
      (snapshot.institutionId !== this.getActorInstitutionId(actor) ||
        String(snapshot.role) === String(UserRole.SUPER_ADMIN))
    ) {
      throw new BadRequestException(
        'Usuario fuera del alcance de su institución',
      );
    }
    if (self) {
      if (!snapshot.password.startsWith('$2')) {
        throw new BadRequestException(
          'La contraseña almacenada es inválida. Solicite un restablecimiento a Secretaría.',
        );
      }
      if (
        !(await verifyPassword(
          dto.currentPassword!,
          snapshot.password,
          snapshot.passwordExact,
          6,
        ))
      ) {
        throw new BadRequestException('La contraseña actual no es correcta');
      }
    }
    assertNewPassword(dto.newPassword, snapshot.codigo);
    const hashed = await bcrypt.hash(dto.newPassword, 12);

    return this.prisma.$transaction(
      async (tx) => {
        const current = await this.lockedTarget(tx, actor, id);
        // A concurrent reset/transfer/identity edit must not be overwritten
        // using a stale password or authorization snapshot.
        if (
          current.authVersion !== snapshot.authVersion ||
          current.password !== snapshot.password ||
          (current.passwordExact === true) !== (snapshot.passwordExact === true)
        ) {
          throw new ConflictException('La cuenta cambió. Vuelve a intentar.');
        }
        assertNewPassword(dto.newPassword, current.codigo);
        const user = await tx.user.update({
          where: { id },
          data: {
            password: hashed,
            passwordExact: true,
            mustChangePassword: !self,
            authVersion: { increment: 1 },
          },
          select: {
            publicId: true,
            nombres: true,
            apellidos: true,
            email: true,
            mustChangePassword: true,
          },
        });
        await revokeUserCredentials(tx, id);
        if (!self)
          await this.auditPlatformAccount(
            tx,
            actor,
            current,
            'PASSWORD_RESET',
            { mustChangePassword: true },
          );
        return user;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async savePushToken(
    actor: Actor,
    token: string,
    platform: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockedActor(tx, actor, [actor.userId]);
      const userId = actor.userId;
      await tx.pushToken.upsert({
        where: { userId_token: { userId, token } },
        update: { platform },
        create: { userId, token, platform },
      });
    });
  }

  async getPushTokensByUser(userId: number): Promise<string[]> {
    const tokens = await this.prisma.pushToken.findMany({
      where: { userId, user: { deletedAt: null } },
      select: { token: true },
    });
    return tokens.map((t) => t.token);
  }

  async getPushTokensByInstitution(institutionId: number): Promise<string[]> {
    const tokens = await this.prisma.pushToken.findMany({
      where: { user: { institutionId, deletedAt: null } },
      select: { token: true },
    });
    return tokens.map((t) => t.token);
  }
}
