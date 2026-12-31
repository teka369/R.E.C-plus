import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditContextService } from '../../common/audit-context.service';
import type { Actor } from '../../common/tenant';
import { lockInstitution } from '../../common/institution-lock';
import {
  assertGlobalPlatformIdentity,
  lockPlatformAdministrator,
} from '../../auth/platform-admin-lock';
import { revokeUserCredentials } from '../../auth/user-security-lock';
import { UserRole } from '../../users/dto/user-role.enum';

@Injectable()
export class RestoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditContext: AuditContextService,
  ) {}

  /** Explicit control-plane restore. An archived school returns suspended;
   * reopening access remains a separate, audited platform action. */
  async restoreInstitution(actor: Actor, id: number) {
    return this.prisma.$transaction(
      async (tx) => {
        await lockPlatformAdministrator(tx, actor);
        const [school] = await tx.$queryRaw<
          {
            id: number;
            publicId: string;
            nombre: string;
            activa: boolean;
            deletedAt: Date | null;
          }[]
        >`SELECT id, "publicId", nombre, activa, "deletedAt"
           FROM "Institution" WHERE id = ${id} FOR UPDATE`;
        if (!school || !school.deletedAt)
          throw new NotFoundException('Institución archivada no encontrada');
        const now = new Date();
        const restored = await tx.institution.update({
          where: { id },
          data: {
            deletedAt: null,
            activa: false,
            authVersion: { increment: 1 },
          },
          select: { publicId: true, nombre: true, activa: true },
        });
        await tx.authSession.updateMany({
          where: { user: { institutionId: id }, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.passwordResetToken.updateMany({
          where: { user: { institutionId: id }, usedAt: null },
          data: { usedAt: now },
        });
        const ctx = this.auditContext.get();
        await tx.auditLog.create({
          data: {
            userId: actor.userId,
            institutionId: id,
            action: 'RESTORE',
            tableName: 'Institution',
            recordId: school.publicId,
            oldValues: {
              deletedAt: school.deletedAt.toISOString(),
              activa: school.activa,
            },
            newValues: { deletedAt: null, activa: false },
            ipAddress: ctx?.ipAddress ?? null,
            userAgent: ctx?.userAgent ?? null,
          },
        });
        return restored;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  /** A platform administrator can restore a school's administrative account,
   * not a teacher/student identity. Do not revive old credentials. The
   * administrator must explicitly reset the password after restoration. */
  async restoreSecretary(actor: Actor, key: number | string) {
    assertGlobalPlatformIdentity(actor);
    const archived = await this.prisma.user.findFirst({
      where: {
        ...(typeof key === 'number' ? { id: key } : { publicId: key }),
        role: UserRole.SECRETARIA,
        deletedAt: { not: null },
        institutionId: { not: null },
      },
      select: { id: true },
    });
    if (!archived)
      throw new NotFoundException(
        'Cuenta de Secretaría archivada no encontrada',
      );
    const id = archived.id;
    const invalidatedPassword = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      12,
    );

    return this.prisma.$transaction(
      async (tx) => {
        const users = await lockPlatformAdministrator(tx, actor, [id]);
        const target = users.find((user) => user.id === id);
        if (
          !target ||
          target.role !== UserRole.SECRETARIA ||
          target.institutionId === null ||
          !target.deletedAt
        )
          throw new NotFoundException(
            'Cuenta de Secretaría archivada no encontrada',
          );
        const school = await lockInstitution(tx, target.institutionId);
        if (!school.activa)
          throw new ConflictException(
            'Reactiva el colegio antes de restaurar esta cuenta',
          );
        const restored = await tx.user.update({
          where: { id },
          data: {
            deletedAt: null,
            password: invalidatedPassword,
            passwordExact: true,
            mustChangePassword: true,
            authVersion: { increment: 1 },
          },
          select: {
            publicId: true,
            institutionId: true,
            role: true,
            mustChangePassword: true,
          },
        });
        await revokeUserCredentials(tx, id);
        await tx.pushToken.deleteMany({ where: { userId: id } });
        const ctx = this.auditContext.get();
        await tx.auditLog.create({
          data: {
            userId: actor.userId,
            institutionId: target.institutionId,
            action: 'RESTORE',
            tableName: 'User',
            recordId: target.publicId,
            oldValues: {
              deletedAt: target.deletedAt.toISOString(),
              role: target.role,
            },
            newValues: { deletedAt: null, requiresPasswordReset: true },
            ipAddress: ctx?.ipAddress ?? null,
            userAgent: ctx?.userAgent ?? null,
          },
        });
        return { ...restored, requiresPasswordReset: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  denyAcademicRestore(): never {
    throw new ForbiddenException(
      'La restauración de registros académicos requiere un flujo institucional específico; no está disponible desde administración de plataforma',
    );
  }
}
