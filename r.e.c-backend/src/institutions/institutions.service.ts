import {
  BadRequestException,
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
import { provisionPeriodCurriculum } from '../common/academic-period-curriculum';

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
    // 2 queries fijas independientemente del número de instituciones (antes: 1 + N)
    const [institutions, countRows] = await Promise.all([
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
    ]);

    const countMap = new Map(
      countRows.map((r) => [r.institutionId, r._count._all]),
    );

    return institutions.map(({ id: _id, ...inst }) => ({
      ...inst,
      usersCount: countMap.get(_id) ?? 0,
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

  async update(id: number, dto: UpdateInstitutionDto) {
    return this.prisma.$transaction(
      async (tx) => {
        // Same row lock used by login/refresh: either issuance commits before
        // suspension and is revoked here, or issuance sees the inactive state.
        await lockInstitution(tx, id);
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
        return { ...updated, usersCount };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async updateByPublicId(publicId: string, dto: UpdateInstitutionDto) {
    const internalId = await this.resolveInternalId(publicId);
    return this.update(internalId, dto);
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

  async deleteByPublicId(publicId: string) {
    const internalId = await this.resolveInternalId(publicId);
    return this.delete(internalId);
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

  async delete(institutionId: number) {
    const institution = await this.prisma.institution.findUnique({
      where: { id: institutionId },
    });
    if (!institution) throw new NotFoundException('Institucion no encontrada');

    await this.prisma.$transaction(async (tx) => {
      // Obtener IDs de usuarios de la institución
      const users = await tx.user.findMany({
        where: { institutionId },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);

      if (userIds.length > 0) {
        // Borrar datos de comunicación ligados a usuarios
        await tx.message.deleteMany({
          where: {
            OR: [
              { senderId: { in: userIds } },
              { recipientId: { in: userIds } },
            ],
          },
        });
        await tx.notification.deleteMany({
          where: { userId: { in: userIds } },
        });
        await tx.feedback.deleteMany({ where: { teacherId: { in: userIds } } });
        await tx.authSession.deleteMany({ where: { userId: { in: userIds } } });

        // Borrar recuperaciones ligadas a usuarios
        await tx.recoveryMessage.deleteMany({
          where: { authorId: { in: userIds } },
        });
        const recoveryRequests = await tx.recoveryRequest.findMany({
          where: {
            OR: [
              { studentId: { in: userIds } },
              { teacherId: { in: userIds } },
            ],
          },
          select: { id: true },
        });
        if (recoveryRequests.length > 0) {
          const rrIds = recoveryRequests.map((r) => r.id);
          const activities = await tx.recoveryActivity.findMany({
            where: { requestId: { in: rrIds } },
            select: { id: true },
          });
          if (activities.length > 0) {
            await tx.recoveryActivityAttachment.deleteMany({
              where: { activityId: { in: activities.map((a) => a.id) } },
            });
            await tx.recoveryActivity.deleteMany({
              where: { id: { in: activities.map((a) => a.id) } },
            });
          }
          await tx.recoveryRequest.deleteMany({ where: { id: { in: rrIds } } });
        }
      }

      // Obtener grupos de la institución para borrar en cascada
      const groups = await tx.group.findMany({
        where: { institutionId },
        select: { id: true },
      });
      const groupIds = groups.map((g) => g.id);

      if (groupIds.length > 0) {
        // Borrar asignaciones de estudiantes
        await tx.studentGroup.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        // Borrar asignaciones de profesores
        await tx.teacherAssignment.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        // Borrar horarios
        await tx.weeklyScheduleEntry.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        await tx.scheduleNote.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        await tx.scheduleEvent.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        // Borrar materiales de estudio
        await tx.studyMaterial.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        // Delete records before offerings: the FK protects period attribution.
        await tx.studentAcademicRecord.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        // Evaluations cascade from offerings.
        await tx.academicOffering.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        await tx.gradePerformance.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        // Borrar relaciones grupo-materia
        await tx.groupSubject.deleteMany({
          where: { groupId: { in: groupIds } },
        });
        // Borrar info de grupo
        await tx.groupInfo.deleteMany({ where: { groupId: { in: groupIds } } });
      }

      // Borrar usuarios de la institución
      await tx.user.deleteMany({ where: { institutionId } });

      // Borrar períodos académicos (cascade maneja recoveryConfig, recoverySchedule, syllabus)
      await tx.academicPeriod.deleteMany({ where: { institutionId } });

      // Borrar materias de la institución
      await tx.subject.deleteMany({ where: { institutionId } });

      // Explicit institution purge already removed dependencies above.
      // Groups must precede grades now that the FK protects academic history.
      await tx.group.deleteMany({ where: { institutionId } });
      await tx.grade.deleteMany({ where: { institutionId } });

      // Finalmente, borrar la institución
      await tx.institution.delete({ where: { id: institutionId } });
    });

    return { deleted: true, id: institutionId };
  }
}
