import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  activateInstitutionPeriod,
  closeOtherActivePeriods,
  closeInstitutionPeriod,
  deleteUnusedInstitutionPeriod,
  periodAudit,
  withInstitutionPeriodLock,
} from '../common/academic-period-activation';
import { CreateInstitutionDto } from './dto/create-institution.dto';
import { UpdateInstitutionDto } from './dto/update-institution.dto';
import { ProvisionInstitutionDto } from './dto/provision-institution.dto';
import { UserRole } from '../users/dto/user-role.enum';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { AcademicPeriodStatus, Prisma } from '@prisma/client';
import { lockInstitution } from '../common/institution-lock';
import { Actor } from '../common/tenant';
import { lockPlatformAdministrator } from '../auth/platform-admin-lock';
import { DeleteInstitutionDto } from './dto/delete-institution.dto';
import { provisionPeriodCurriculum } from '../common/academic-period-curriculum';

// All direct tenant dependents, including archived accounts and configuration.
const unusedInstitution = {
  users: { none: {} },
  grades: { none: {} },
  groups: { none: {} },
  subjects: { none: {} },
  periods: { none: {} },
  gradingPolicy: { is: null },
} satisfies Prisma.InstitutionWhereInput;

const usedInstitutionMessage =
  'La institución tiene cuentas o configuración académica, incluso registros archivados. Suspéndela para conservar su información.';

function createId(): string {
  return 'c' + randomBytes(16).toString('hex');
}

@Injectable()
export class InstitutionsService {
  constructor(private readonly prisma: PrismaService) {}

  private institutionSelect = {
    publicId: true,
    nombre: true,
    slug: true,
    codigo: true,
    dominio: true,
    maxUsers: true,
    activa: true,
    createdAt: true,
    updatedAt: true,
  } as const;

  async create(dto: CreateInstitutionDto) {
    return this.prisma.institution.create({
      data: {
        nombre: dto.nombre,
        slug: dto.slug,
        codigo: dto.codigo,
        dominio: dto.dominio,

        maxUsers: dto.maxUsers ?? 500,
      },
      select: this.institutionSelect,
    });
  }

  async findAll() {
    // Tres consultas fijas: censo, cupos y elegibilidad (sin datos personales).
    const [institutions, countRows, unusedRows] = await Promise.all([
      this.prisma.institution.findMany({
        orderBy: { id: 'asc' },
        select: { ...this.institutionSelect, id: true },
      }),
      this.prisma.user.groupBy({
        by: ['institutionId'],
        where: {
          role: { not: 'SECRETARIA' },
          institutionId: { not: null },
          deletedAt: null,
        },
        _count: { _all: true },
      }),
      this.prisma.institution.findMany({
        where: unusedInstitution,
        select: { id: true },
      }),
    ]);

    const countMap = new Map(
      countRows.map((r) => [r.institutionId, r._count._all]),
    );

    const unusedIds = new Set(unusedRows.map((r) => r.id));
    return institutions.map(({ id: _id, ...inst }) => ({
      ...inst,
      usersCount: countMap.get(_id) ?? 0,
      canDelete: unusedIds.has(_id),
    }));
  }

  async findOne(id: number) {
    const institution = await this.prisma.institution.findUnique({
      where: { id },
      select: this.institutionSelect,
    });

    if (!institution) {
      throw new NotFoundException('Institucion no encontrada');
    }

    // Agregar conteo de usuarios no-SECRETARIA
    const usersCount = await this.prisma.user.count({
      where: {
        institutionId: id,
        role: { not: 'SECRETARIA' },
        deletedAt: null,
      },
    });

    return { ...institution, usersCount };
  }

  async findOneByPublicId(publicId: string) {
    const institution = await this.prisma.institution.findUnique({
      where: { publicId },
      select: { ...this.institutionSelect, id: true },
    });

    if (!institution) {
      throw new NotFoundException('Institucion no encontrada');
    }

    const usersCount = await this.prisma.user.count({
      where: {
        institutionId: institution.id,
        role: { not: 'SECRETARIA' },
        deletedAt: null,
      },
    });

    // Exclude internal `id` from response — expose publicId only
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id: _id, ...rest } = institution;
    return { ...rest, usersCount };
  }

  private async resolveInternalId(publicId: string): Promise<number> {
    const inst = await this.prisma.institution.findUnique({
      where: { publicId },
      select: { id: true },
    });
    if (!inst) throw new NotFoundException('Institucion no encontrada');
    return inst.id;
  }

  async updateByPublicId(
    actor: Actor,
    publicId: string,
    dto: UpdateInstitutionDto,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        // Same row lock used by login/refresh: either issuance commits before
        // suspension and is revoked here, or issuance sees the inactive state.
        await lockPlatformAdministrator(tx, actor);
        const target = await tx.institution.findUnique({
          where: { publicId },
          select: { id: true },
        });
        if (!target) throw new NotFoundException('Institución no encontrada');
        const { id } = target;
        await lockInstitution(tx, id);
        const previous = await tx.institution.findUniqueOrThrow({
          where: { id },
          select: this.institutionSelect,
        });
        const updated = await tx.institution.update({
          where: { id },
          data: {
            nombre: dto.nombre,
            slug: dto.slug,
            codigo: dto.codigo,
            dominio: dto.dominio,
            activa: dto.activa,
            authVersion: dto.activa === false ? { increment: 1 } : undefined,
            maxUsers: dto.maxUsers,
          },
          select: this.institutionSelect,
        });
        if (dto.activa === false) {
          // Idempotent repair for older partially completed suspensions.
          // Relation filtering avoids fetching and materializing user IDs.
          await tx.authSession.updateMany({
            where: { user: { institutionId: id }, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        const usersCount = await tx.user.count({
          where: {
            institutionId: id,
            role: { not: 'SECRETARIA' },
            deletedAt: null,
          },
        });
        // No credentials or student data in this audit event.
        await tx.auditLog.create({
          data: {
            userId: actor.userId,
            institutionId: id,
            tableName: 'Institution',
            recordId: updated.publicId,
            action: 'UPDATE',
            oldValues: {
              nombre: previous.nombre,
              slug: previous.slug,
              codigo: previous.codigo,
              dominio: previous.dominio,
              activa: previous.activa,
              maxUsers: previous.maxUsers,
            },
            newValues: {
              nombre: updated.nombre,
              slug: updated.slug,
              codigo: updated.codigo,
              dominio: updated.dominio,
              activa: updated.activa,
              maxUsers: updated.maxUsers,
            },
          },
        });
        return { ...updated, usersCount };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async provision(dto: ProvisionInstitutionDto) {
    if (!dto.secretarias || dto.secretarias.length === 0) {
      throw new BadRequestException(
        'Se requiere al menos una secretaria para provisionar la institución',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const institution = await tx.institution.create({
        data: {
          nombre: dto.institution.nombre,
          slug: dto.institution.slug,
          codigo: dto.institution.codigo,
          dominio: dto.institution.dominio,
          maxUsers: dto.institution.maxUsers ?? 500,
        },
      });

      const secretarias = await Promise.all(
        dto.secretarias.map(async (sec) => {
          if (!sec.password || sec.password.length < 8) {
            throw new BadRequestException(
              'Cada secretaria debe tener una contraseña de al menos 8 caracteres',
            );
          }

          const codigo = createId();
          const hashedPassword = await bcrypt.hash(sec.password, 12);

          return tx.user.create({
            data: {
              institutionId: institution.id,
              nombres: sec.nombres,
              apellidos: sec.apellidos,
              email: sec.email.trim().toLowerCase(),
              password: hashedPassword,
              codigo,
              role: UserRole.SECRETARIA,
            },
            select: {
              publicId: true,
              nombres: true,
              apellidos: true,
              email: true,
              codigo: true,
              role: true,
              institutionId: true,
            },
          });
        }),
      );

      return {
        institution: {
          publicId: institution.publicId,
          nombre: institution.nombre,
          slug: institution.slug,
          maxUsers: institution.maxUsers,
          activa: institution.activa,
        },
        secretarias,
      };
    });
  }

  async listPeriodsByPublicId(publicId: string) {
    const internalId = await this.resolveInternalId(publicId);
    return this.listPeriods(internalId);
  }

  async getActivePeriodByPublicId(publicId: string) {
    const internalId = await this.resolveInternalId(publicId);
    return this.getActivePeriod(internalId);
  }

  async createPeriodByPublicId(
    actor: Actor,
    publicId: string,
    dto: {
      nombre: string;
      codigo: string;
      tipo?: string;
      fechaInicio: string;
      fechaFin: string;
    },
  ) {
    const internalId = await this.resolveInternalId(publicId);
    return this.createPeriod(actor, internalId, dto);
  }

  async activatePeriodByPublicId(
    actor: Actor,
    publicId: string,
    periodId: number,
  ) {
    const internalId = await this.resolveInternalId(publicId);
    return this.activatePeriod(actor, internalId, periodId);
  }

  async closePeriodByPublicId(
    actor: Actor,
    publicId: string,
    periodId: number,
  ) {
    const internalId = await this.resolveInternalId(publicId);
    return this.closePeriod(actor, internalId, periodId);
  }

  async updatePeriodByPublicId(
    publicId: string,
    periodId: number,
    dto: {
      nombre?: string;
      codigo?: string;
      tipo?: string;
      fechaInicio?: string;
      fechaFin?: string;
    },
  ) {
    const internalId = await this.resolveInternalId(publicId);
    return this.updatePeriod(internalId, periodId, dto);
  }

  async deletePeriodByPublicId(
    actor: Actor,
    publicId: string,
    periodId: number,
  ) {
    const internalId = await this.resolveInternalId(publicId);
    return this.deletePeriod(actor, internalId, periodId);
  }

  async listPeriods(institutionId: number) {
    return this.prisma.academicPeriod.findMany({
      where: { institutionId },
      orderBy: { fechaInicio: 'desc' },
    });
  }

  async getActivePeriod(institutionId: number) {
    return this.prisma.academicPeriod.findFirst({
      where: { institutionId, estado: AcademicPeriodStatus.ACTIVE },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPeriod(
    actor: Actor,
    institutionId: number,
    dto: {
      nombre: string;
      codigo: string;
      tipo?: string;
      fechaInicio: string;
      fechaFin: string;
    },
  ) {
    return withInstitutionPeriodLock(
      this.prisma,
      actor,
      institutionId,
      async (tx) => {
        const existing = await tx.academicPeriod.findUnique({
          where: {
            institutionId_codigo: { institutionId, codigo: dto.codigo },
          },
        });
        if (existing) {
          throw new BadRequestException(
            `Ya existe un periodo con codigo "${dto.codigo}" en esta institucion`,
          );
        }

        // The platform action is explicitly "Crear periodo activo".
        // Closing previous periods and creating the replacement are atomic.
        await closeOtherActivePeriods(tx, actor, institutionId);
        const period = await tx.academicPeriod.create({
          data: {
            institutionId,
            nombre: dto.nombre,
            codigo: dto.codigo,
            tipo: (dto.tipo ?? 'TERM') as 'TERM' | 'RECOVERY' | 'INTERSESSION',
            estado: AcademicPeriodStatus.ACTIVE,
            fechaInicio: new Date(dto.fechaInicio),
            fechaFin: new Date(dto.fechaFin),
          },
        });
        await provisionPeriodCurriculum(tx, actor, institutionId, period.id);
        await tx.auditLog.create({
          data: periodAudit(actor, institutionId, period, 'CREATE', null),
        });
        return period;
      },
    );
  }

  async activatePeriod(actor: Actor, institutionId: number, periodId: number) {
    return activateInstitutionPeriod(
      this.prisma,
      actor,
      institutionId,
      periodId,
    );
  }

  async closePeriod(actor: Actor, institutionId: number, periodId: number) {
    return closeInstitutionPeriod(this.prisma, actor, institutionId, periodId);
  }

  async updatePeriod(
    institutionId: number,
    periodId: number,
    dto: {
      nombre?: string;
      codigo?: string;
      tipo?: string;
      fechaInicio?: string;
      fechaFin?: string;
    },
  ) {
    const period = await this.prisma.academicPeriod.findFirst({
      where: { id: periodId, institutionId },
    });
    if (!period) throw new NotFoundException('Periodo no encontrado');

    return this.prisma.academicPeriod.update({
      where: { id: periodId },
      data: {
        ...(dto.nombre !== undefined ? { nombre: dto.nombre } : {}),
        ...(dto.codigo !== undefined ? { codigo: dto.codigo } : {}),
        ...(dto.tipo !== undefined
          ? { tipo: dto.tipo as 'TERM' | 'RECOVERY' | 'INTERSESSION' }
          : {}),
        ...(dto.fechaInicio ? { fechaInicio: new Date(dto.fechaInicio) } : {}),
        ...(dto.fechaFin ? { fechaFin: new Date(dto.fechaFin) } : {}),
      },
    });
  }

  async deletePeriod(actor: Actor, institutionId: number, periodId: number) {
    return deleteUnusedInstitutionPeriod(
      this.prisma,
      actor,
      institutionId,
      periodId,
    );
  }

  async deleteByPublicId(
    actor: Actor,
    publicId: string,
    dto: DeleteInstitutionDto,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await lockPlatformAdministrator(tx, actor);
          // FOR UPDATE, not NO KEY UPDATE: block new tenant FK references.
          // Subsequent ReadCommitted predicate sees inserts that committed first.
          const [school] = await tx.$queryRaw<
            {
              id: number;
              publicId: string;
              nombre: string;
              activa: boolean;
              deletedAt: Date | null;
            }[]
          >`SELECT id, "publicId", nombre, activa, "deletedAt"
             FROM "Institution" WHERE "publicId" = ${publicId} FOR UPDATE`;
          if (!school || school.deletedAt)
            throw new NotFoundException('Institución no encontrada');
          if (dto.confirmationName !== school.nombre)
            throw new ConflictException(
              'El nombre de confirmación no coincide. Actualiza la lista y vuelve a intentarlo.',
            );
          const unused = await tx.institution.findFirst({
            where: { id: school.id, ...unusedInstitution },
            select: { id: true },
          });
          if (!unused) throw new ConflictException(usedInstitutionMessage);
          // No cascading purge. Restrictive FKs independently enforce this rule.
          await tx.institution.delete({ where: { id: school.id } });
          await tx.auditLog.create({
            data: {
              userId: actor.userId,
              institutionId: school.id,
              tableName: 'Institution',
              recordId: school.publicId,
              action: 'DELETE',
              oldValues: { nombre: school.nombre, activa: school.activa },
            },
          });
          return { deleted: true, publicId: school.publicId };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2003')
          throw new ConflictException(usedInstitutionMessage);
        if (error.code === 'P2025')
          throw new NotFoundException('Institución no encontrada');
      }
      throw error;
    }
  }
}
