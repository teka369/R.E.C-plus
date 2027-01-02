import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AcademicPeriodStatus,
  AcademicEvaluation,
  CompetencyCategory,
  EnrollmentStatus,
  EvaluacionTipo,
  GradingMode,
  Prisma,
  StudentGroup,
} from '@prisma/client';
import {
  readTeacherCurriculum,
  teacherCurriculumScope,
} from '../common/teacher-curriculum';
import { UpdateGradingPolicyDto } from './dto/update-grading-policy.dto';
import {
  matchesClosedCalculationPolicy,
  parseClosedGradingPolicy,
} from '../common/closed-grading-policy';
import { PrismaService } from '../prisma/prisma.service';
import {
  activateInstitutionPeriod,
  closeInstitutionPeriod,
  createInstitutionPeriodRecord,
  updateInstitutionPeriodRecord,
} from '../common/academic-period-activation';
import { UserRole } from '../users/dto/user-role.enum';
import { lockUserSecurity } from '../auth/user-security-lock';
import { lockInstitution } from '../common/institution-lock';
import { matchesAuthVersion } from '../auth/institution-auth-version';
import { currentSchoolUserScope } from '../common/current-school-user-scope';
import {
  currentEnrollment,
  currentGroupRecipients,
} from '../common/current-enrollment';
import { PromoteGradeDto } from './dto/promote-grade.dto';
import { StudentDirectoryQuery } from './dto/student-directory.dto';
import { RemoveStudentGroupQuery } from './dto/update-student-group.dto';
import {
  CreateAcademicEvaluationDto,
  UpdateAcademicEvaluationDto,
} from './dto/academic-evaluation.dto';
import {
  lockAcademicStaff,
  lockAcademicAssignmentManager,
  lockAcademicGroupAccess,
  lockActiveAcademicOffering,
  lockUniqueActiveAcademicPeriod,
} from '../common/academic-offering-write';

import {
  CreateAcademicPeriodDto,
  UpdateAcademicPeriodDto,
} from '../common/dto/academic-period.dto';

interface CreateGradeDto {
  nombre: string;
}

interface CreateGroupDto {
  nombre: string;
  gradeId: number;
}

interface CreateSubjectDto {
  nombre: string;
  codigo?: string;
  /** Si se envía, notifica a estudiantes activos de ese grupo al crear la materia. */
  groupId?: number;
}

interface AssignStudentGroupDto {
  studentId: number;
  groupId: number;
  expectedGroupId?: number | null;
  expectedPeriodId?: number;
}

type PromotionSummaryItem = {
  sourceGroupId: number;
  sourceGroupName?: string;
  targetGroupId: number;
  targetGroupName?: string;
  promotedCount: number;
  repeatCount: number;
  promotedStudentIds?: number[];
  repeatStudentIds?: number[];
  beforeCount?: number;
  afterCount?: number;
};

import { Actor } from '../common/tenant';
import { academicSubjectScope } from '../common/academic-subject-scope';
import { auditAcademicEvaluation } from '../common/academic-evaluation-audit';
import {
  DEFAULT_COMPETENCY_WEIGHTS,
  equalCompetencyWeights,
  parseCompetencyWeights,
  usableCompetencyWeights,
} from '../common/competency-weights';
import {
  AssignGroupSubjectDto,
  AssignTeacherDto,
} from './dto/academic-assignment.dto';
import {
  AssignmentContext,
  assignmentAudit,
  ensureAcademicCurriculum,
  syncAcademicTeachers,
  revokeAcademicTeacherMirrors,
  groupSubjectSnapshot,
  offeringSnapshot,
  teacherAssignmentSnapshot,
} from '../common/academic-assignment-sync';
import { TenantScopedService } from '../common/tenant-scoped.service';
import {
  PaginationQuery,
  paginateParams,
  buildPaginatedResult,
} from '../common/dto/pagination.dto';
import { TeacherLoadSummaryDto } from './dto/teacher-load-summary.dto';
import { AppGatewayService } from '../gateway/app-gateway.service';
import { FirebaseAdminService } from '../services/firebase-admin.service';

@Injectable()
export class AcademicService extends TenantScopedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appGatewayService: AppGatewayService,
    private readonly firebaseAdmin: FirebaseAdminService,
  ) {
    super();
  }

  private async notify(
    userId: number,
    title: string,
    body: string,
    type:
      | 'GENERAL'
      | 'MATERIAL'
      | 'PERFORMANCE'
      | 'SCHEDULE'
      | 'MESSAGE'
      | 'FEEDBACK',
  ) {
    try {
      const n = await this.prisma.notification.create({
        data: { userId, title, body, type },
      });
      void this.appGatewayService.emitToUser(userId, 'notification:new', n);
      const tokens = await this.prisma.pushToken.findMany({
        where: { userId },
        select: { token: true },
      });
      if (tokens.length > 0) {
        await this.firebaseAdmin.sendToTokens(
          tokens.map((t) => t.token),
          title,
          body,
          { type },
        );
      }
    } catch {
      /* best-effort */
    }
  }

  private async notifyGroup(
    groupId: number,
    title: string,
    body: string,
    type:
      | 'GENERAL'
      | 'MATERIAL'
      | 'PERFORMANCE'
      | 'SCHEDULE'
      | 'MESSAGE'
      | 'FEEDBACK',
  ) {
    try {
      const students = await currentGroupRecipients(this.prisma, groupId);
      for (let i = 0; i < students.length; i += 20)
        await Promise.all(
          students
            .slice(i, i + 20)
            .map((id) => this.notify(id, title, body, type)),
        );
    } catch {
      /* best-effort */
    }
  }

  /** The editor must be able to inspect and repair invalid historical weights.
   * Do not substitute guessed defaults for an existing malformed row. */
  private async institutionGradingPolicy(institutionId: number) {
    return (
      (await this.prisma.institutionGradingPolicy.findUnique({
        where: { institutionId },
      })) ?? {
        allowClosedPeriodEdits: false,
        allowFinalOverride: true,
        gradeScaleMax: 5,
        passingThreshold: 3,
        gradingMode: GradingMode.SIMPLE,
        competencyWeights: DEFAULT_COMPETENCY_WEIGHTS,
      }
    );
  }

  async getGradingPolicy(actor: Actor) {
    const institutionId = this.getActorInstitutionId(actor);
    const policy = await this.institutionGradingPolicy(institutionId);
    return {
      gradingMode: policy.gradingMode,
      competencyWeights:
        parseCompetencyWeights(policy.competencyWeights) ??
        (actor.role === UserRole.SECRETARIA ? policy.competencyWeights : null),
    };
  }

  async updateGradingPolicy(actor: Actor, dto: UpdateGradingPolicyDto) {
    const institutionId = this.getActorInstitutionId(actor);
    const supplied = dto.competencyWeights !== undefined;
    const weights = supplied
      ? parseCompetencyWeights(dto.competencyWeights)
      : null;
    if (supplied && !weights) {
      throw new BadRequestException(
        'Los pesos de competencias deben corresponder a categorías conocidas, ser números entre 0 y 100 y sumar exactamente 100%.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Grade writes share the school lock; changing the model must not race
      // with an academic write or continue under revoked staff/institution access.
      await lockAcademicAssignmentManager(tx, actor, institutionId);
      const previous = await tx.institutionGradingPolicy.findUnique({
        where: { institutionId },
      });
      const previousWeights = previous
        ? parseCompetencyWeights(previous.competencyWeights)
        : DEFAULT_COMPETENCY_WEIGHTS;
      if (
        !supplied &&
        dto.gradingMode === GradingMode.COMPETENCY &&
        !previousWeights
      ) {
        throw new ConflictException(
          'La política de competencias guardada no es válida. Envía pesos corregidos para activarla.',
        );
      }
      if (
        previous &&
        previous.gradingMode === dto.gradingMode &&
        (!supplied ||
          (weights &&
            previousWeights &&
            equalCompetencyWeights(weights, previousWeights)))
      ) {
        return previous;
      }

      // Only a reactivated, previously frozen period restricts ordinary
      // policy changes. New periods and institutions with only closed history
      // may adopt their next SIEE rule without rewriting that history.
      const reopened = await tx.academicPeriod.findMany({
        where: {
          institutionId,
          estado: AcademicPeriodStatus.ACTIVE,
          closedGradingPolicy: { not: Prisma.DbNull },
        },
        select: { closedGradingPolicy: true },
      });
      const candidate = {
        gradingMode: dto.gradingMode,
        competencyWeights: weights ?? previousWeights,
        gradeScaleMax: previous?.gradeScaleMax ?? 5,
        passingThreshold: previous?.passingThreshold ?? 3,
      };
      if (
        reopened.some((period) => {
          const frozen = parseClosedGradingPolicy(period.closedGradingPolicy);
          return frozen && !matchesClosedCalculationPolicy(frozen, candidate);
        })
      ) {
        throw new ConflictException(
          'Hay un período reabierto con una regla de cierre verificada. Ciérralo antes de cambiar la política institucional.',
        );
      }

      const result = await tx.institutionGradingPolicy.upsert({
        where: { institutionId },
        update: {
          gradingMode: dto.gradingMode,
          ...(weights ? { competencyWeights: weights } : {}),
        },
        create: {
          institutionId,
          gradingMode: dto.gradingMode,
          competencyWeights: weights ?? DEFAULT_COMPETENCY_WEIGHTS,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.userId,
          institutionId,
          action: previous ? 'UPDATE' : 'CREATE',
          tableName: 'InstitutionGradingPolicy',
          recordId: String(result.id),
          oldValues: previous
            ? {
                gradingMode: previous.gradingMode,
                competencyWeights: previous.competencyWeights,
              }
            : undefined,
          newValues: {
            gradingMode: result.gradingMode,
            competencyWeights: result.competencyWeights,
          },
        },
      });
      return result;
    });
  }

  // Grados
  async createGrade(actor: Actor, dto: CreateGradeDto) {
    return this.prisma.grade.create({
      data: {
        institutionId: this.getActorInstitutionId(actor),
        nombre: dto.nombre,
      },
    });
  }

  // Los catálogos se leen de PostgreSQL: las escrituras pueden cambiar
  // relaciones de varios listados, también desde otra instancia.
  async listGrades(actor: Actor, pagination: PaginationQuery = {}) {
    const { skip, take, page, limit } = paginateParams(pagination);
    const where = this.scopeToInstitution(actor);
    const [data, total] = await Promise.all([
      this.prisma.grade.findMany({
        where,
        include: { groups: true },
        orderBy: { id: 'asc' },
        skip,
        take,
      }),
      this.prisma.grade.count({ where }),
    ]);
    return buildPaginatedResult(data, total, page, limit);
  }

  async getGrade(actor: Actor, id: number) {
    const grade = await this.prisma.grade.findFirst({
      where: { id, ...this.scopeToInstitution(actor) },
      include: { groups: true },
    });
    if (!grade) throw new NotFoundException('Grado no encontrado');
    return grade;
  }

  async updateGrade(actor: Actor, id: number, dto: { nombre: string }) {
    await this.getGrade(actor, id);
    return this.prisma.grade.update({
      where: { id },
      data: { nombre: dto.nombre },
    });
  }

  /** Lock the school and the actual catalog row before testing dependencies.
   * FOR UPDATE excludes competing FK key-share locks, including writers that
   * don't use the school lock. Fresh read-committed snapshots include a child
   * inserted by a transaction that committed while we waited.
   */
  private async withCatalogRemoval<T>(
    actor: Actor,
    kind: 'Grade' | 'Group',
    id: number,
    conflict: string,
    operation: (tx: Prisma.TransactionClient, school: number) => Promise<T>,
  ) {
    if (
      actor.role !== UserRole.SECRETARIA &&
      actor.role !== UserRole.SUPER_ADMIN
    )
      throw new ForbiddenException(
        'No autorizado para eliminar estructura académica',
      );
    const query = {
      where: { id, ...this.scopeToInstitution(actor) },
      select: { institutionId: true } as const,
    };
    const target =
      kind === 'Grade'
        ? await this.prisma.grade.findFirst(query)
        : await this.prisma.group.findFirst(query);
    const notFound =
      kind === 'Grade' ? 'Grado no encontrado' : 'Grupo no encontrado';
    if (!target) throw new NotFoundException(notFound);
    const school = target.institutionId;
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await lockAcademicAssignmentManager(tx, actor, school);
          const locked =
            kind === 'Grade'
              ? await tx.$queryRaw<
                  { id: number }[]
                >`SELECT id FROM "Grade" WHERE id=${id} AND "institutionId"=${school} FOR UPDATE`
              : await tx.$queryRaw<
                  { id: number }[]
                >`SELECT id FROM "Group" WHERE id=${id} AND "institutionId"=${school} FOR UPDATE`;
          if (!locked.length) throw new NotFoundException(notFound);
          return operation(tx, school);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          timeout: 15000,
        },
      );
    } catch (error) {
      // The database independently protects every reference even when someone
      // writes via another API/SQL. Never turn a failed FK into false success.
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2003') throw new ConflictException(conflict);
        if (error.code === 'P2025') throw new NotFoundException(notFound);
      }
      throw error;
    }
  }

  async deleteGrade(actor: Actor, id: number) {
    const conflict =
      'El grado tiene grupos vinculados. Solo puedes eliminar un grado sin grupos; conserva su historial académico.';
    return this.withCatalogRemoval(
      actor,
      'Grade',
      id,
      conflict,
      async (tx, school) => {
        const linked = await tx.grade.findFirst({
          where: { id, institutionId: school, groups: { some: {} } },
          select: { id: true },
        });
        if (linked) throw new ConflictException(conflict);
        const deleted = await tx.grade.delete({
          where: { id, institutionId: school },
        });
        await tx.auditLog.create({
          data: {
            institutionId: school,
            userId: actor.userId,
            tableName: 'Grade',
            recordId: String(id),
            action: 'DELETE',
            oldValues: { nombre: deleted.nombre },
            newValues: Prisma.DbNull,
          },
        });
        return deleted;
      },
    );
  }

  // Grupos
  async createGroup(actor: Actor, dto: CreateGroupDto) {
    const grade = await this.prisma.grade.findFirst({
      where: { id: dto.gradeId, ...this.scopeToInstitution(actor) },
      select: { id: true, institutionId: true },
    });
    if (!grade) throw new BadRequestException('Grado no encontrado');

    const result = await this.prisma.group.create({
      data: {
        institutionId: grade.institutionId,
        nombre: dto.nombre,
        gradeId: dto.gradeId,
      },
    });
    try {
      void this.appGatewayService.emitToTenant(
        grade.institutionId,
        'notification:new',
        {
          title: '🏫 Nuevo grupo creado',
          body: `El grupo "${dto.nombre}" fue creado en tu institución.`,
        },
      );
    } catch {
      /* best-effort */
    }
    return result;
  }

  async listGroups(actor: Actor, pagination: PaginationQuery = {}) {
    const { skip, take, page, limit } = paginateParams(pagination);
    const where = this.scopeToInstitution(actor);
    const [data, total] = await Promise.all([
      this.prisma.group.findMany({
        where,
        include: { grade: true, subjects: { where: { isActive: true } } },
        orderBy: { id: 'asc' },
        skip,
        take,
      }),
      this.prisma.group.count({ where }),
    ]);
    return buildPaginatedResult(data, total, page, limit);
  }

  async getGroup(actor: Actor, id: number) {
    const group = await this.prisma.group.findFirst({
      where: { id, ...this.scopeToInstitution(actor) },
      include: { grade: true, subjects: { where: { isActive: true } } },
    });
    if (!group) throw new NotFoundException('Grupo no encontrado');
    return group;
  }

  async updateGroup(
    actor: Actor,
    id: number,
    dto: { nombre?: string; gradeId?: number },
  ) {
    await this.getGroup(actor, id);

    if (dto.gradeId) {
      const grade = await this.prisma.grade.findFirst({
        where: { id: dto.gradeId, ...this.scopeToInstitution(actor) },
        select: { id: true },
      });
      if (!grade) throw new BadRequestException('Grado destino no encontrado');
    }

    const result = await this.prisma.group.update({
      where: { id },
      data: {
        ...(dto.nombre ? { nombre: dto.nombre } : {}),
        ...(dto.gradeId ? { gradeId: dto.gradeId } : {}),
      },
    });
    await this.notifyGroup(
      id,
      '🏫 Grupo actualizado',
      `La información de tu grupo fue actualizada.`,
      'GENERAL',
    );
    return result;
  }

  async deleteGroup(actor: Actor, id: number) {
    const conflict =
      'El grupo tiene datos vinculados (incluido el historial académico). Solo puedes eliminar grupos sin registros asociados. Conserva este grupo.';
    return this.withCatalogRemoval(
      actor,
      'Group',
      id,
      conflict,
      async (tx, school) => {
        // Do not filter active/visible records. Historical and soft-deleted
        // enrollment, materials, offerings and other references still matter.
        const linked = await tx.group.findFirst({
          where: {
            id,
            institutionId: school,
            OR: [
              { students: { some: {} } },
              { subjects: { some: {} } },
              { academicOfferings: { some: {} } },
              { teacherAssignments: { some: {} } },
              { info: { isNot: null } },
              { studyMaterials: { some: {} } },
              { syllabi: { some: {} } },
              { feedbacks: { some: {} } },
              { scheduleEntries: { some: {} } },
              { scheduleNotes: { some: {} } },
              { events: { some: {} } },
              { recoveryRequests: { some: {} } },
              { performances: { some: {} } },
              { academicRecords: { some: {} } },
            ],
          },
          select: { id: true },
        });
        if (linked) throw new ConflictException(conflict);
        const deleted = await tx.group.delete({
          where: { id, institutionId: school },
        });
        await tx.auditLog.create({
          data: {
            institutionId: school,
            userId: actor.userId,
            tableName: 'Group',
            recordId: String(id),
            action: 'DELETE',
            oldValues: {
              nombre: deleted.nombre,
              gradeId: deleted.gradeId,
              directorId: deleted.directorId,
            },
            newValues: Prisma.DbNull,
          },
        });
        return deleted;
      },
    );
  }

  // Materias
  async createSubject(actor: Actor, dto: CreateSubjectDto) {
    const institutionId = this.getActorInstitutionId(actor);

    // Validar el grupo (si se envia) ANTES de cualquier escritura o efecto secundario.
    if (dto.groupId != null) {
      const group = await this.prisma.group.findUnique({
        where: { id: dto.groupId },
        select: { institutionId: true },
      });
      if (
        !group ||
        (actor.role !== UserRole.SUPER_ADMIN &&
          group.institutionId !== institutionId)
      ) {
        throw new ForbiddenException(
          'No se puede notificar a un grupo de otra institucion',
        );
      }
    }

    const result = await this.prisma.subject.create({
      data: {
        institutionId,
        nombre: dto.nombre,
        codigo: dto.codigo,
      },
    });

    if (dto.groupId != null) {
      await this.notifyGroup(
        dto.groupId,
        '📖 Nueva materia agregada',
        `La materia "${dto.nombre}" fue agregada a tu grupo.`,
        'GENERAL',
      );
    }
    return result;
  }

  async listSubjects(actor: Actor, pagination: PaginationQuery = {}) {
    const { skip, take, page, limit } = paginateParams(pagination);
    const where = this.scopeToInstitution(actor);
    const [data, total] = await Promise.all([
      this.prisma.subject.findMany({
        where,
        orderBy: { id: 'asc' },
        skip,
        take,
      }),
      this.prisma.subject.count({ where }),
    ]);
    return buildPaginatedResult(data, total, page, limit);
  }

  async getSubject(actor: Actor, id: number) {
    const subject = await this.prisma.subject.findFirst({
      where: { id, ...this.scopeToInstitution(actor) },
    });
    if (!subject) throw new NotFoundException('Materia no encontrada');
    return subject;
  }

  async updateSubject(
    actor: Actor,
    id: number,
    dto: { nombre?: string; codigo?: string },
  ) {
    await this.getSubject(actor, id);
    const result = await this.prisma.subject.update({
      where: { id },
      data: {
        ...(dto.nombre ? { nombre: dto.nombre } : {}),
        ...(dto.codigo !== undefined ? { codigo: dto.codigo } : {}),
      },
    });
    const links = await this.prisma.groupSubject.findMany({
      where: { subjectId: id, isActive: true },
      select: { groupId: true },
    });
    const seen = new Set<number>();
    for (const { groupId } of links) {
      if (seen.has(groupId)) continue;
      seen.add(groupId);
      await this.notifyGroup(
        groupId,
        '📖 Materia actualizada',
        `La materia "${result.nombre}" fue actualizada.`,
        'GENERAL',
      );
    }
    return result;
  }

  async deleteSubject(actor: Actor, id: number) {
    await this.getSubject(actor, id);
    const result = await this.prisma.subject.delete({ where: { id } });
    return result;
  }

  // Curriculum and teacher mappings share the institution-exclusive lock.
  // Resolve the actual school before entering the transaction, then re-check
  // it under lock rather than trusting a SUPER_ADMIN global filter.
  private async withAcademicAssignment<T>(
    actor: Actor,
    groupId: number,
    subjectId: number,
    teacherIds: number[],
    operation: (
      tx: Prisma.TransactionClient,
      ctx: AssignmentContext,
      users: Awaited<ReturnType<typeof lockAcademicAssignmentManager>>['users'],
    ) => Promise<T>,
    allowArchivedSubject = false,
  ) {
    if (
      actor.role !== UserRole.SECRETARIA &&
      actor.role !== UserRole.SUPER_ADMIN
    )
      throw new ForbiddenException('No autorizado para gestionar asignaciones');
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, ...this.scopeToInstitution(actor) },
      select: { institutionId: true },
    });
    if (!group) throw new NotFoundException('Grupo no encontrado');
    const school = group.institutionId;
    return this.prisma.$transaction(
      async (tx) => {
        const { users } = await lockAcademicAssignmentManager(
          tx,
          actor,
          school,
          teacherIds,
        );
        const lockedGroup = await tx.$queryRaw<
          { id: number }[]
        >`SELECT id FROM "Group" WHERE id=${groupId} AND "institutionId"=${school} FOR SHARE`;
        if (!lockedGroup.length)
          throw new NotFoundException('Grupo no encontrado');
        const [subject] = await tx.$queryRaw<
          { id: number; institutionId: number; deletedAt: Date | null }[]
        >`
        SELECT id,"institutionId","deletedAt" FROM "Subject" WHERE id=${subjectId} FOR SHARE`;
        if (!subject || (!allowArchivedSubject && subject.deletedAt))
          throw new NotFoundException('Materia no encontrada');
        if (subject.institutionId !== school)
          throw new ForbiddenException(
            'La materia y el grupo deben pertenecer al mismo colegio',
          );
        // Lock actual active period row as well against the direct close endpoint.
        const periods = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM "AcademicPeriod" WHERE "institutionId"=${school} AND estado='ACTIVE' FOR SHARE`;
        if (periods.length > 1)
          throw new ConflictException(
            'El colegio tiene períodos activos inconsistentes',
          );
        return operation(
          tx,
          {
            school,
            groupId,
            subjectId,
            periodId: periods[0]?.id ?? null,
            actor,
          },
          users,
        );
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );
  }

  async assignSubjectToGroup(actor: Actor, dto: AssignGroupSubjectDto) {
    return this.withAcademicAssignment(
      actor,
      dto.groupId,
      dto.subjectId,
      [],
      async (tx, ctx) => {
        const { link, offering } = await ensureAcademicCurriculum(
          tx,
          ctx,
          true,
        );
        await syncAcademicTeachers(tx, ctx, offering?.id ?? null);
        return offering ? { ...link, academicOfferingId: offering.id } : link;
      },
    );
  }

  async listGroupSubjects(actor: Actor, groupId: number) {
    const group = await this.getGroup(actor, groupId);
    return this.prisma.groupSubject.findMany({
      where: {
        groupId,
        isActive: true,
        subject: { institutionId: group.institutionId, deletedAt: null },
      },
      include: { subject: true },
    });
  }

  async deleteGroupSubject(actor: Actor, id: number) {
    const initial = await this.prisma.groupSubject.findFirst({
      where: { id, group: this.scopeToInstitution(actor) },
      select: { groupId: true, subjectId: true },
    });
    if (!initial)
      throw new NotFoundException('Asignación grupo-materia no encontrada');
    return this.withAcademicAssignment(
      actor,
      initial.groupId,
      initial.subjectId,
      [],
      async (tx, ctx) => {
        const link = await tx.groupSubject.findUnique({ where: { id } });
        if (
          !link ||
          link.groupId !== ctx.groupId ||
          link.subjectId !== ctx.subjectId
        )
          throw new NotFoundException('Asignación grupo-materia no encontrada');
        // This is a curriculum withdrawal, not a deletion of academic history.
        const next = link.isActive
          ? await tx.groupSubject.update({
              where: { id },
              data: { isActive: false },
            })
          : link;
        const offers = await tx.academicOffering.findMany({
          where: {
            groupId: ctx.groupId,
            subjectId: ctx.subjectId,
            isActive: true,
            academicPeriod: { estado: { not: 'CLOSED' } },
          },
        });
        const assignments = await tx.teacherAssignment.findMany({
          where: { groupId: ctx.groupId, subjectId: ctx.subjectId },
        });
        await revokeAcademicTeacherMirrors(tx, ctx);
        const audits: Prisma.AuditLogCreateManyInput[] = [];
        if (next !== link)
          audits.push(
            assignmentAudit(
              ctx,
              'GroupSubject',
              id,
              groupSubjectSnapshot(link),
              groupSubjectSnapshot(next),
            ),
          );
        if (offers.length) {
          await tx.academicOffering.updateMany({
            where: { id: { in: offers.map((o) => o.id) } },
            data: { isActive: false },
          });
          audits.push(
            ...offers.map((o) =>
              assignmentAudit(
                ctx,
                'AcademicOffering',
                o.id,
                offeringSnapshot(o),
                offeringSnapshot({ ...o, isActive: false }),
              ),
            ),
          );
        }
        if (assignments.length) {
          await tx.teacherAssignment.deleteMany({
            where: { id: { in: assignments.map((a) => a.id) } },
          });
          audits.push(
            ...assignments.map((a) =>
              assignmentAudit(
                ctx,
                'TeacherAssignment',
                a.id,
                teacherAssignmentSnapshot(a),
                null,
              ),
            ),
          );
        }
        if (audits.length) await tx.auditLog.createMany({ data: audits });
        return next;
      },
      true,
    );
  }

  /** Enrollment writes are institutional operations. The actual student
   * school is authoritative and credentials/periods are rechecked under lock. */
  private async withEnrollmentWrite<T>(
    actor: Actor,
    studentId: number,
    operation: (
      tx: Prisma.TransactionClient,
      school: number,
      periodId: number,
    ) => Promise<T>,
  ) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('No autorizado');
    const student = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: { id: true, institutionId: true, role: true, deletedAt: true },
    });
    if (
      !student ||
      student.deletedAt ||
      student.role !== 'ESTUDIANTE' ||
      !student.institutionId
    )
      throw new BadRequestException('Estudiante no encontrado');
    const school = student.institutionId;
    if (school !== this.getActorInstitutionId(actor))
      throw new ForbiddenException(
        'Estudiante fuera del alcance de su institución',
      );

    return this.prisma.$transaction(
      async (tx) => {
        const locked = await lockUserSecurity(tx, [actor.userId, studentId]);
        const staff = locked.find((u) => u.id === actor.userId);
        const target = locked.find((u) => u.id === studentId);
        if (
          !staff ||
          staff.deletedAt ||
          staff.role !== actor.role ||
          staff.institutionId !== (actor.institutionId ?? null) ||
          !matchesAuthVersion(staff.authVersion, actor.userAuthVersion)
        )
          throw new UnauthorizedException(
            'La cuenta cambió; vuelve a iniciar sesión',
          );
        if (
          !target ||
          target.deletedAt ||
          target.role !== UserRole.ESTUDIANTE ||
          target.institutionId !== school
        )
          throw new ConflictException(
            'El estudiante cambió; actualiza el directorio',
          );
        const institution = await lockInstitution(tx, school, 'shared');
        if (
          !institution.activa ||
          !matchesAuthVersion(
            institution.authVersion,
            actor.institutionAuthVersion,
          )
        )
          throw new UnauthorizedException(
            'La institución cambió; vuelve a iniciar sesión',
          );
        if (
          actor.sessionFamilyId &&
          !(await tx.authSession.findFirst({
            where: {
              userId: actor.userId,
              familyId: actor.sessionFamilyId,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
            select: { id: true },
          }))
        )
          throw new UnauthorizedException('Sesión revocada');
        return operation(
          tx,
          school,
          (
            await tx.academicPeriod.findFirst({
              where: {
                institutionId: school,
                estado: AcademicPeriodStatus.ACTIVE,
              },
              select: { id: true },
            })
          )?.id ?? 0,
        );
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private enrollmentAuditData(
    actor: Actor,
    school: number,
    before: StudentGroup | null,
    after: StudentGroup,
  ): Prisma.AuditLogCreateManyInput {
    const snapshot = (row: StudentGroup) => ({
      studentId: row.studentId,
      groupId: row.groupId,
      academicPeriodId: row.academicPeriodId,
      status: row.status,
      endedAt: row.endedAt?.toISOString() ?? null,
      deletedAt: row.deletedAt?.toISOString() ?? null,
    });
    return {
      userId: actor.userId,
      institutionId: school,
      tableName: 'StudentGroup',
      recordId: String(after.id),
      action: before ? 'UPDATE' : 'CREATE',
      oldValues: before ? snapshot(before) : Prisma.JsonNull,
      newValues: snapshot(after),
    };
  }

  private async auditEnrollment(
    tx: Prisma.TransactionClient,
    actor: Actor,
    school: number,
    before: StudentGroup | null,
    after: StudentGroup,
  ) {
    await tx.auditLog.create({
      data: this.enrollmentAuditData(actor, school, before, after),
    });
  }

  private async withdrawEnrollment(
    tx: Prisma.TransactionClient,
    actor: Actor,
    school: number,
    current: StudentGroup,
  ) {
    const now = new Date();
    const withdrawn = await tx.studentGroup.update({
      where: { id: current.id },
      // Keep the row and its evaluation relations. The existing soft-delete
      // convention also prevents legacy consumers from using this membership.
      data: {
        status: EnrollmentStatus.WITHDRAWN,
        endedAt: now,
        deletedAt: now,
      },
    });
    await this.auditEnrollment(tx, actor, school, current, withdrawn);
  }

  // Deprecated POST still refuses implicit moves; PUT is an atomic replacement.
  async assignStudentToGroup(
    actor: Actor,
    dto: AssignStudentGroupDto,
    replace = false,
  ) {
    return this.withEnrollmentWrite(
      actor,
      dto.studentId,
      async (tx, school, periodId) => {
        const group = await tx.group.findUnique({
          where: { id: dto.groupId },
          select: { id: true, institutionId: true },
        });
        if (!group) throw new BadRequestException('Grupo no encontrado');
        if (group.institutionId !== school)
          throw new ForbiddenException(
            'Grupo fuera del alcance de su institución',
          );
        if (
          dto.expectedPeriodId !== undefined &&
          dto.expectedPeriodId !== periodId
        )
          throw new ConflictException(
            'El período académico cambió; actualiza el directorio',
          );
        if (!periodId)
          throw new BadRequestException('No hay período académico activo');
        const current = await tx.studentGroup.findMany({
          where: {
            studentId: dto.studentId,
            academicPeriodId: periodId,
            ...currentEnrollment(school),
          },
          take: 2,
        });
        if (current.length > 1)
          throw new ConflictException(
            'Hay matrículas activas inconsistentes. Contacta soporte.',
          );
        const existing = current[0];
        if (
          dto.expectedGroupId !== undefined &&
          (existing?.groupId ?? null) !== dto.expectedGroupId
        )
          throw new ConflictException(
            'El grupo cambió desde que abriste el directorio. Actualízalo.',
          );
        if (existing?.groupId === dto.groupId) return existing;
        if (existing && !replace)
          throw new BadRequestException(
            'El estudiante ya tiene un grupo asignado. Usa el cambio de grupo.',
          );
        // Validate before withdrawing, and commit both writes together.
        const previous = await tx.studentGroup.findFirst({
          where: {
            studentId: dto.studentId,
            groupId: group.id,
            academicPeriodId: periodId,
          },
        });
        if (
          previous &&
          previous.status !== EnrollmentStatus.WITHDRAWN &&
          !(
            previous.status === EnrollmentStatus.ACTIVE &&
            previous.deletedAt !== null
          )
        )
          throw new ConflictException(
            'La matrícula de destino tiene un estado histórico; revisa el caso.',
          );
        if (existing)
          await this.withdrawEnrollment(tx, actor, school, existing);
        const data = {
          studentId: dto.studentId,
          groupId: group.id,
          academicPeriodId: periodId,
        };
        const saved = previous
          ? await tx.studentGroup.update({
              where: { id: previous.id },
              data: {
                deletedAt: null,
                status: EnrollmentStatus.ACTIVE,
                endedAt: null,
              },
            })
          : await tx.studentGroup.create({ data });
        await this.auditEnrollment(tx, actor, school, previous, saved);
        return saved;
      },
    );
  }

  async listStudentSubjects(actor: Actor, studentId: number) {
    const assignment = await this.getStudentGroup(actor, studentId);
    if (!assignment) return [];
    return this.prisma.groupSubject.findMany({
      where: {
        groupId: assignment.groupId,
        isActive: true,
        subject: {
          institutionId: assignment.group.institutionId,
          deletedAt: null,
        },
      },
      include: { subject: true },
    });
  }

  async getStudentGroup(actor: Actor, studentId: number) {
    if (
      actor.role === UserRole.SUPER_ADMIN ||
      (actor.role !== UserRole.SECRETARIA && actor.userId !== studentId)
    )
      throw new ForbiddenException('No autorizado');
    const student = await this.prisma.user.findFirst({
      where: {
        id: studentId,
        role: UserRole.ESTUDIANTE,
        deletedAt: null,
        ...currentSchoolUserScope(actor),
      },
      select: { institutionId: true },
    });
    if (!student?.institutionId)
      throw new BadRequestException(
        'Estudiante fuera del alcance de su institución',
      );
    const school = student.institutionId;
    return this.prisma.studentGroup.findFirst({
      where: {
        studentId,
        ...currentEnrollment(school),
        student: {
          institutionId: school,
          role: UserRole.ESTUDIANTE,
          deletedAt: null,
          ...currentSchoolUserScope(actor),
        },
      },
      include: { group: { include: { grade: true } } },
      orderBy: { id: 'desc' },
    });
  }

  async deleteStudentGroup(
    actor: Actor,
    studentId: number,
    expected: RemoveStudentGroupQuery = {},
  ) {
    const deleted = await this.withEnrollmentWrite(
      actor,
      studentId,
      async (tx, school, periodId) => {
        if (
          expected.expectedPeriodId !== undefined &&
          expected.expectedPeriodId !== periodId
        )
          throw new ConflictException(
            'El período académico cambió; actualiza el directorio',
          );
        if (!periodId) return 0;
        const rows = await tx.studentGroup.findMany({
          where: {
            studentId,
            academicPeriodId: periodId,
            ...currentEnrollment(school),
          },
          take: 2,
        });
        if (rows.length > 1)
          throw new ConflictException(
            'Hay matrículas activas inconsistentes. Contacta soporte.',
          );
        if (
          expected.expectedGroupId !== undefined &&
          rows[0]?.groupId !== expected.expectedGroupId
        )
          throw new ConflictException(
            'El grupo cambió desde que abriste el directorio. Actualízalo.',
          );
        if (rows[0]) await this.withdrawEnrollment(tx, actor, school, rows[0]);
        return rows.length;
      },
    );
    if (deleted)
      await this.notify(
        studentId,
        '🎓 Retiro de grupo',
        'Se retiró tu matrícula del grupo actual.',
        'GENERAL',
      );
    return { deleted };
  }

  async studentDirectory(actor: Actor, query: StudentDirectoryQuery) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('No autorizado');
    const school = this.getActorInstitutionId(actor);
    const current = currentEnrollment(school);
    const base: Prisma.UserWhereInput = {
      ...currentSchoolUserScope(actor),
      role: UserRole.ESTUDIANTE,
      deletedAt: null,
    };
    const terms = (query.q ?? '').trim().split(/\s+/).filter(Boolean);
    const where: Prisma.UserWhereInput = {
      ...base,
      ...(query.groupId
        ? { studentGroups: { some: { ...current, groupId: query.groupId } } }
        : {}),
      AND: terms.map((term) => {
        const match = {
          contains: term.replace(/[\\%_]/g, (char) => '\\' + char),
          mode: 'insensitive' as const,
        };
        return {
          OR: [
            { nombres: match },
            { apellidos: match },
            { email: match },
            { codigo: match },
            {
              studentGroups: {
                some: {
                  ...current,
                  group: {
                    institutionId: school,
                    OR: [{ nombre: match }, { grade: { nombre: match } }],
                  },
                },
              },
            },
          ],
        };
      }),
    };
    const { skip, take, page, limit } = paginateParams(query);
    return this.prisma.$transaction(
      async (tx) => {
        const staff = await tx.user.findFirst({
          where: {
            ...currentSchoolUserScope(actor),
            id: actor.userId,
            role: UserRole.SECRETARIA,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!staff)
          throw new UnauthorizedException(
            'La cuenta o institución cambió; vuelve a iniciar sesión',
          );
        const [rows, total, schoolTotal, withGroup, activePeriod] =
          await Promise.all([
            tx.user.findMany({
              where,
              skip,
              take,
              orderBy: { id: 'desc' },
              select: {
                id: true,
                publicId: true,
                nombres: true,
                apellidos: true,
                email: true,
                codigo: true,
                role: true,
                studentGroups: {
                  where: current,
                  take: 2,
                  orderBy: { id: 'desc' },
                  select: {
                    group: {
                      select: {
                        id: true,
                        nombre: true,
                        grade: { select: { nombre: true } },
                      },
                    },
                  },
                },
              },
            }),
            tx.user.count({ where }),
            tx.user.count({ where: base }),
            tx.user.count({
              where: { ...base, studentGroups: { some: current } },
            }),
            tx.academicPeriod.findFirst({
              where: {
                institutionId: school,
                estado: AcademicPeriodStatus.ACTIVE,
              },
              select: { id: true, nombre: true },
            }),
          ]);
        const data = rows.map(({ studentGroups, ...student }) => ({
          ...student,
          currentGroup:
            studentGroups.length === 1 ? studentGroups[0].group : null,
          enrollmentConflict: studentGroups.length > 1,
        }));
        return {
          ...buildPaginatedResult(data, total, page, limit),
          census: {
            total: schoolTotal,
            withGroup,
            withoutGroup: schoolTotal - withGroup,
          },
          activePeriod,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async assignTeacher(actor: Actor, dto: AssignTeacherDto) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('Operación reservada a Secretaría');
    return this.withAcademicAssignment(
      actor,
      dto.groupId,
      dto.subjectId,
      [dto.teacherId],
      async (tx, ctx, users) => {
        const teacher = users.find((u) => u.id === dto.teacherId);
        if (!teacher || teacher.deletedAt)
          throw new BadRequestException('Profesor no encontrado');
        if (teacher.role !== UserRole.PROFESOR)
          throw new BadRequestException('El usuario no es PROFESOR');
        if (teacher.institutionId !== ctx.school)
          throw new ForbiddenException(
            'Profesor fuera del alcance de su institución',
          );
        const { offering } = await ensureAcademicCurriculum(tx, ctx, false);
        const key = {
          teacherId: dto.teacherId,
          groupId: ctx.groupId,
          subjectId: ctx.subjectId,
        };
        const prior = await tx.teacherAssignment.findUnique({
          where: { teacherId_groupId_subjectId: key },
        });
        // Create the global working assignment if missing, then synchronize all
        // valid active teachers on the pair against the exact school offering.
        const saved =
          prior ??
          (await tx.teacherAssignment.create({
            data: { ...key, academicOfferingId: offering?.id ?? null },
          }));
        if (!prior)
          await tx.auditLog.create({
            data: assignmentAudit(
              ctx,
              'TeacherAssignment',
              saved.id,
              null,
              teacherAssignmentSnapshot(saved),
            ),
          });
        await syncAcademicTeachers(tx, ctx, offering?.id ?? null);
        return { ...saved, academicOfferingId: offering?.id ?? null };
      },
    );
  }

  private async resolveTeacherAssignmentSchool(
    actor: Actor,
    teacherId: number,
  ) {
    if (
      actor.role !== UserRole.SECRETARIA &&
      !(actor.role === UserRole.PROFESOR && actor.userId === teacherId)
    )
      throw new ForbiddenException(
        'No autorizado para consultar estas asignaciones',
      );
    const teacher = await this.prisma.user.findFirst({
      where: {
        id: teacherId,
        role: UserRole.PROFESOR,
        deletedAt: null,
        ...this.scopeToInstitution(actor),
      },
      select: { institutionId: true },
    });
    if (!teacher?.institutionId)
      throw new BadRequestException(
        'Profesor fuera del alcance de su institución',
      );
    return teacher.institutionId;
  }

  async listTeacherAssignments(actor: Actor, teacherId: number) {
    const school = await this.resolveTeacherAssignmentSchool(actor, teacherId);
    const visible = await readTeacherCurriculum(
      this.prisma,
      school,
      teacherId,
      {
        // Configuration staff can diagnose and remove a same-school stale link.
        // Teachers only see their actual operational curriculum.
        includeInactive: actor.role !== UserRole.PROFESOR,
      },
    );
    if (!visible.length) return [];
    const activeById = new Map(
      visible.map((row) => [row.id, row.curriculumActive]),
    );
    const assignments = await this.prisma.teacherAssignment.findMany({
      where: {
        id: { in: visible.map((row) => row.id) },
        teacherId,
        group: { institutionId: school, grade: { institutionId: school } },
        subject: { institutionId: school, deletedAt: null },
        teacher: {
          institutionId: school,
          role: UserRole.PROFESOR,
          deletedAt: null,
        },
      },
      include: { group: { include: { grade: true } }, subject: true },
      orderBy: { id: 'asc' },
    });
    return assignments.map((row) => ({
      ...row,
      curriculumActive: activeById.get(row.id) ?? false,
    }));
  }

  async getTeacherLoadSummary(
    actor: Actor,
    limit?: number,
  ): Promise<TeacherLoadSummaryDto[]> {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException(
        'No autorizado para consultar la carga docente',
      );
    const school = this.getActorInstitutionId(actor);
    if (
      limit !== undefined &&
      (!Number.isInteger(limit) || limit < 1 || limit > 100)
    )
      throw new BadRequestException('Límite de carga docente inválido');
    // Aggregate in PostgreSQL; no assignment array, user ID lookup or
    // fabricated fallback name. Stable tie break for top-N clients.
    return this.prisma.$queryRaw<TeacherLoadSummaryDto[]>`
      SELECT a."teacherId", trim(concat_ws(' ', u.nombres, u.apellidos)) AS "teacherName",
             count(*)::int AS "assignmentCount"
      ${teacherCurriculumScope(school)}
      AND gs.id IS NOT NULL
      GROUP BY a."teacherId", u.nombres, u.apellidos
      ORDER BY "assignmentCount" DESC, a."teacherId" ASC
      ${limit === undefined ? Prisma.empty : Prisma.sql`LIMIT ${limit}`}
    `;
  }

  async deleteTeacherAssignment(actor: Actor, id: number) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('Operación reservada a Secretaría');
    const initial = await this.prisma.teacherAssignment.findFirst({
      where: { id, group: this.scopeToInstitution(actor) },
      select: { groupId: true, subjectId: true, teacherId: true },
    });
    if (!initial)
      throw new NotFoundException('Asignación docente no encontrada');
    return this.withAcademicAssignment(
      actor,
      initial.groupId,
      initial.subjectId,
      [initial.teacherId],
      async (tx, ctx) => {
        const assignment = await tx.teacherAssignment.findUnique({
          where: { id },
        });
        if (
          !assignment ||
          assignment.groupId !== ctx.groupId ||
          assignment.subjectId !== ctx.subjectId ||
          assignment.teacherId !== initial.teacherId
        )
          throw new NotFoundException('Asignación docente no encontrada');
        await revokeAcademicTeacherMirrors(tx, ctx, assignment.teacherId);
        const deleted = await tx.teacherAssignment.delete({ where: { id } });
        await tx.auditLog.create({
          data: assignmentAudit(
            ctx,
            'TeacherAssignment',
            id,
            teacherAssignmentSnapshot(assignment),
            null,
          ),
        });
        return deleted;
      },
      true,
    );
  }

  // Asignar director de grupo
  async assignGroupDirector(actor: Actor, groupId: number, directorId: number) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('Operación reservada a Secretaría');
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, ...this.scopeToInstitution(actor) },
    });
    if (!group) throw new BadRequestException('Grupo no encontrado');

    const user = await this.prisma.user.findUnique({
      where: { id: directorId },
      select: { id: true, institutionId: true, role: true, deletedAt: true },
    });
    if (!user || user.deletedAt)
      throw new BadRequestException('Usuario no encontrado');
    if (user.institutionId !== this.getActorInstitutionId(actor)) {
      throw new ForbiddenException(
        'Usuario fuera del alcance de su institucion',
      );
    }
    if (user.role !== 'PROFESOR')
      throw new BadRequestException('El usuario no es PROFESOR');

    // Defensa en profundidad: verificar consistencia tenant director-grupo
    if (user.institutionId !== group.institutionId) {
      throw new ForbiddenException(
        'Inconsistencia detectada: director y grupo deben pertenecer a la misma institución',
      );
    }

    const updated = await this.prisma.group.update({
      where: { id: groupId },
      data: { directorId },
    });
    return updated;
  }

  // Listar estudiantes de un grupo
  async listGroupStudents(actor: Actor, groupId: number) {
    if (actor.role !== UserRole.SECRETARIA && actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException(
        'No autorizado para consultar estudiantes del grupo',
      );
    const group = await this.prisma.group.findFirst({
      where: {
        id: groupId,
        ...this.scopeToInstitution(actor),
        ...(actor.role === UserRole.PROFESOR
          ? {
              OR: [
                { directorId: actor.userId },
                { teacherAssignments: { some: { teacherId: actor.userId } } },
              ],
            }
          : {}),
      },
    });
    if (!group) throw new BadRequestException('Grupo no encontrado');
    const sg = await this.prisma.studentGroup.findMany({
      where: { groupId, ...currentEnrollment(group.institutionId) },
      distinct: ['studentId'],
      select: {
        student: {
          select: {
            id: true,
            nombres: true,
            apellidos: true,
            email: true,
            codigo: true,
            role: true,
          },
        },
      },
    });
    return sg.map((x) => ({
      id: x.student.id,
      nombres: x.student.nombres,
      apellidos: x.student.apellidos,
      email: x.student.email,
      codigo: x.student.codigo,
      role: x.student.role,
    }));
  }

  // Promotion keeps the existing institutional decision (selected
  // repeaters), but only operates on current enrollment and never changes old periods.
  private async promotionSchool(actor: Actor, dto: PromoteGradeDto) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('No autorizado');
    if (dto.sourceGradeId === dto.targetGradeId)
      throw new BadRequestException(
        'El grado de origen y destino no pueden ser iguales',
      );
    const sourceGrade = await this.prisma.grade.findFirst({
      where: { id: dto.sourceGradeId, ...this.scopeToInstitution(actor) },
    });
    if (!sourceGrade)
      throw new BadRequestException('Grado origen no encontrado');
    const targetGrade = await this.prisma.grade.findFirst({
      where: { id: dto.targetGradeId, ...this.scopeToInstitution(actor) },
    });
    if (!targetGrade)
      throw new BadRequestException('Grado destino no encontrado');
    if (sourceGrade.institutionId !== targetGrade.institutionId)
      throw new ForbiddenException(
        'Los grados pertenecen a instituciones distintas',
      );
    if (
      !dto.mappings.length ||
      new Set(dto.mappings.map((m) => m.sourceGroupId)).size !==
        dto.mappings.length
    )
      throw new BadRequestException(
        'Selecciona cada grupo de origen una sola vez',
      );
    return { school: sourceGrade.institutionId, sourceGrade, targetGrade };
  }

  private sameIds(a: number[], b: number[]) {
    const sortedB = [...b].sort((x, y) => x - y);
    return (
      a.length === b.length &&
      [...a].sort((x, y) => x - y).every((id, i) => id === sortedB[i])
    );
  }

  private async promotionPlan(
    tx: Prisma.TransactionClient,
    school: number,
    dto: PromoteGradeDto,
  ) {
    const period = await tx.academicPeriod.findFirst({
      where: { institutionId: school, estado: AcademicPeriodStatus.ACTIVE },
      select: { id: true, nombre: true },
    });
    if (!period)
      throw new BadRequestException('No hay período académico activo');
    if (
      dto.expectedPeriodId !== undefined &&
      dto.expectedPeriodId !== period.id
    )
      throw new ConflictException(
        'El período cambió; vuelve a simular la promoción',
      );
    const groupIds = [
      ...new Set(
        dto.mappings.flatMap((m) => [m.sourceGroupId, m.targetGroupId]),
      ),
    ];
    const groups = await tx.group.findMany({
      where: { id: { in: groupIds }, institutionId: school },
      select: { id: true, nombre: true, gradeId: true },
    });
    const byId = new Map(groups.map((g) => [g.id, g]));
    for (const mapping of dto.mappings) {
      if (
        byId.get(mapping.sourceGroupId)?.gradeId !== dto.sourceGradeId ||
        byId.get(mapping.targetGroupId)?.gradeId !== dto.targetGradeId
      )
        throw new BadRequestException(
          'Los grupos no corresponden a los grados de esta institución',
        );
    }
    const current = await tx.studentGroup.findMany({
      where: {
        ...currentEnrollment(school),
        academicPeriodId: period.id,
        groupId: { in: groupIds },
      },
    });
    const byGroup = new Map<number, StudentGroup[]>();
    for (const row of current) {
      const list = byGroup.get(row.groupId) ?? [];
      list.push(row);
      byGroup.set(row.groupId, list);
    }
    const sourceRows = dto.mappings.flatMap(
      (m) => byGroup.get(m.sourceGroupId) ?? [],
    );
    if (sourceRows.length > 1000)
      throw new BadRequestException(
        'Promueve hasta 1000 estudiantes por operación. Divide los grupos en lotes.',
      );
    const sourceStudentIds = sourceRows.map((r) => r.studentId);
    const allMemberships = sourceStudentIds.length
      ? await tx.studentGroup.findMany({
          where: {
            ...currentEnrollment(school),
            academicPeriodId: period.id,
            studentId: { in: sourceStudentIds },
          },
          select: { studentId: true },
        })
      : [];
    if (
      new Set(sourceStudentIds).size !== sourceStudentIds.length ||
      allMemberships.length !== sourceStudentIds.length
    )
      throw new ConflictException(
        'Hay matrículas activas incompatibles; revisa el directorio antes de promover',
      );
    const summary: PromotionSummaryItem[] = [];
    const moves: { before: StudentGroup; targetGroupId: number }[] = [];
    const added = new Map<number, number>();
    for (const mapping of dto.mappings) {
      const src = byId.get(mapping.sourceGroupId)!;
      const dst = byId.get(mapping.targetGroupId)!;
      const enrollments = byGroup.get(src.id) ?? [];
      const allIds = enrollments.map((row) => row.studentId);
      const repeatSet = new Set(mapping.repeatStudentIds);
      if (
        repeatSet.size !== mapping.repeatStudentIds.length ||
        mapping.repeatStudentIds.some((id) => !allIds.includes(id))
      )
        throw new BadRequestException(
          'Hay repetidores que no pertenecen a la matrícula actual del grupo',
        );
      if (
        mapping.expectedStudentIds &&
        !this.sameIds(allIds, mapping.expectedStudentIds)
      )
        throw new ConflictException(
          'La matrícula cambió; vuelve a cargar el grupo y simular',
        );
      const selected = enrollments.filter(
        (row) => !repeatSet.has(row.studentId),
      );
      moves.push(
        ...selected.map((before) => ({ before, targetGroupId: dst.id })),
      );
      const beforeCount =
        (byGroup.get(dst.id)?.length ?? 0) + (added.get(dst.id) ?? 0);
      added.set(dst.id, (added.get(dst.id) ?? 0) + selected.length);
      summary.push({
        sourceGroupId: src.id,
        sourceGroupName: src.nombre,
        targetGroupId: dst.id,
        targetGroupName: dst.nombre,
        promotedCount: selected.length,
        repeatCount: repeatSet.size,
        promotedStudentIds: selected.map((x) => x.studentId),
        repeatStudentIds: [...repeatSet],
        beforeCount,
        afterCount: beforeCount + selected.length,
      });
    }
    // A target enrollment in the same period (even archived) may have
    // grades/history. Never silently skipDuplicates after closing the source.
    if (moves.length) {
      const destinationRows = await tx.studentGroup.findMany({
        where: {
          academicPeriodId: period.id,
          studentId: { in: moves.map((m) => m.before.studentId) },
          groupId: { in: [...new Set(moves.map((m) => m.targetGroupId))] },
        },
        select: { studentId: true, groupId: true },
      });
      const existing = new Set(
        destinationRows.map((r) => `${r.studentId}:${r.groupId}`),
      );
      if (
        moves.some((m) =>
          existing.has(`${m.before.studentId}:${m.targetGroupId}`),
        )
      )
        throw new ConflictException(
          'Ya existe una matrícula en el grupo destino para este período. Revisa el historial antes de promover.',
        );
    }
    return { period, sourceRows, summary, moves };
  }

  async previewPromoteGrade(actor: Actor, dto: PromoteGradeDto) {
    const { school, sourceGrade, targetGrade } = await this.promotionSchool(
      actor,
      dto,
    );
    return this.prisma.$transaction(
      async (tx) => {
        const plan = await this.promotionPlan(tx, school, dto);
        return {
          ok: true,
          sourceGrade: { id: sourceGrade.id, nombre: sourceGrade.nombre },
          targetGrade: { id: targetGrade.id, nombre: targetGrade.nombre },
          period: plan.period,
          summary: plan.summary,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  // ─── Períodos Académicos ────────────────────────────────────────────────────

  async createAcademicPeriod(actor: Actor, dto: CreateAcademicPeriodDto) {
    const created = await createInstitutionPeriodRecord(
      this.prisma,
      actor,
      this.getActorInstitutionId(actor),
      dto,
      false,
    );
    try {
      void this.appGatewayService.emitToTenant(
        actor.institutionId ?? null,
        'notification:new',
        {
          title: '📅 Nuevo período académico',
          body: `El período "${dto.nombre}" fue creado.`,
        },
      );
    } catch {
      /* best-effort */
    }
    return created;
  }

  async listAcademicPeriods(actor: Actor, pagination: PaginationQuery = {}) {
    const where = this.scopeToInstitution(actor);
    const { skip, take, page, limit } = paginateParams(pagination);
    const [data, total] = await Promise.all([
      this.prisma.academicPeriod.findMany({
        where,
        orderBy: { fechaInicio: 'desc' },
        skip,
        take,
      }),
      this.prisma.academicPeriod.count({ where }),
    ]);
    return buildPaginatedResult(data, total, page, limit);
  }

  async getAcademicPeriod(actor: Actor, id: number) {
    const p = await this.prisma.academicPeriod.findFirst({
      where: { id, ...this.scopeToInstitution(actor) },
    });
    if (!p) throw new NotFoundException('Período académico no encontrado');
    return p;
  }

  async getActivePeriod(actor: Actor) {
    // El período activo gobierna el flujo académico; debe reflejar el
    // estado confirmado en PostgreSQL, incluso tras escrituras de otra instancia.
    const p = await this.prisma.academicPeriod.findFirst({
      where: {
        estado: AcademicPeriodStatus.ACTIVE,
        ...this.scopeToInstitution(actor),
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!p) throw new NotFoundException('No hay período académico activo');
    return p;
  }

  async updateAcademicPeriod(
    actor: Actor,
    id: number,
    dto: UpdateAcademicPeriodDto,
  ) {
    const period = await this.getAcademicPeriod(actor, id);
    const updated = await updateInstitutionPeriodRecord(
      this.prisma,
      actor,
      period.institutionId,
      id,
      dto,
    );
    try {
      void this.appGatewayService.emitToTenant(
        period.institutionId,
        'notification:new',
        {
          title: '📅 Período académico actualizado',
          body: `El período académico fue modificado.`,
        },
      );
    } catch {
      /* best-effort */
    }
    return updated;
  }

  async activateAcademicPeriod(actor: Actor, id: number) {
    // Resolve the authorized period's actual institution, never the
    // SUPER_ADMIN global read scope. Both APIs share the same transition.
    const period = await this.getAcademicPeriod(actor, id);
    return activateInstitutionPeriod(
      this.prisma,
      actor,
      period.institutionId,
      id,
    );
  }

  async closeAcademicPeriod(actor: Actor, id: number) {
    const period = await this.getAcademicPeriod(actor, id);
    return closeInstitutionPeriod(this.prisma, actor, period.institutionId, id);
  }

  // ─── Ofertas Académicas (AcademicOffering) ──────────────────────────────────

  /** Operational offering data is not a platform-administration permission. */
  private async offeringReadScope(
    actor: Actor,
    groupId: number,
    periodId?: number,
  ) {
    if (actor.role === UserRole.ESTUDIANTE) {
      const enrollment = await this.prisma.studentGroup.findFirst({
        where: {
          studentId: actor.userId,
          groupId,
          ...currentEnrollment(this.getActorInstitutionId(actor)),
          ...(periodId !== undefined ? { academicPeriodId: periodId } : {}),
        },
        select: { academicPeriodId: true },
      });
      if (!enrollment)
        throw new ForbiddenException('No autorizado para esta oferta');
      return { subjectIds: undefined, periodId: enrollment.academicPeriodId };
    }
    return {
      subjectIds: await academicSubjectScope(this.prisma, actor, groupId),
      periodId,
    };
  }

  private async authorizeOfferingRead(actor: Actor, offeringId: number) {
    if (actor.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException(
        'No autorizado para consultar ofertas académicas',
      );
    const offering = await this.prisma.academicOffering.findFirst({
      where: {
        id: offeringId,
        deletedAt: null,
        OR: [{ isActive: true }, { academicPeriod: { estado: 'CLOSED' } }],
        group: { institutionId: this.getActorInstitutionId(actor) },
        academicPeriod: { institutionId: this.getActorInstitutionId(actor) },
        subject: { institutionId: this.getActorInstitutionId(actor) },
        ...(actor.role === UserRole.ESTUDIANTE
          ? {
              isActive: true,
              subject: {
                institutionId: this.getActorInstitutionId(actor),
                deletedAt: null,
              },
            }
          : {}),
      },
      select: {
        id: true,
        groupId: true,
        subjectId: true,
        academicPeriodId: true,
      },
    });
    if (!offering)
      throw new NotFoundException('Oferta académica no encontrada');
    const scope = await this.offeringReadScope(
      actor,
      offering.groupId,
      offering.academicPeriodId,
    );
    if (scope.subjectIds && !scope.subjectIds.includes(offering.subjectId))
      throw new ForbiddenException('No autorizado para esta materia');
    return offering;
  }

  async listGroupOfferings(actor: Actor, groupId: number, periodId?: number) {
    if (actor.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException(
        'No autorizado para consultar ofertas académicas',
      );
    const school = this.getActorInstitutionId(actor);
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, institutionId: school },
    });
    if (!group) throw new NotFoundException('Grupo no encontrado');
    const scope = await this.offeringReadScope(actor, groupId, periodId);
    const academicPeriodId =
      scope.periodId ??
      (
        await this.prisma.academicPeriod.findFirst({
          where: { institutionId: school, estado: AcademicPeriodStatus.ACTIVE },
          select: { id: true },
        })
      )?.id;
    // No active period is not permission to enumerate every historical offering.
    if (!academicPeriodId) return [];
    return this.prisma.academicOffering.findMany({
      where: {
        groupId,
        academicPeriodId,
        deletedAt: null,
        OR: [{ isActive: true }, { academicPeriod: { estado: 'CLOSED' } }],
        ...(actor.role === UserRole.ESTUDIANTE ? { isActive: true } : {}),
        ...(scope.subjectIds ? { subjectId: { in: scope.subjectIds } } : {}),
        academicPeriod: { institutionId: school },
        group: { institutionId: school },
        subject: { institutionId: school },
      },
      include: {
        subject: { select: { id: true, nombre: true, codigo: true } },
        academicPeriod: { select: { id: true, nombre: true, estado: true } },
        teacherAssignments: {
          where: {
            teacher: {
              institutionId: school,
              role: UserRole.PROFESOR,
              deletedAt: null,
            },
            group: { institutionId: school },
            subject: { institutionId: school },
          },
          include: {
            teacher: { select: { id: true, nombres: true, apellidos: true } },
          },
        },
        academicEvaluations: { orderBy: { orden: 'asc' } },
      },
      orderBy: { subject: { nombre: 'asc' } },
    });
  }

  async getOfferingDetail(actor: Actor, offeringId: number) {
    const authorized = await this.authorizeOfferingRead(actor, offeringId);
    const school = this.getActorInstitutionId(actor);
    const offering = await this.prisma.academicOffering.findFirst({
      where: {
        id: offeringId,
        ...(actor.role !== UserRole.SUPER_ADMIN
          ? { group: { institutionId: this.getActorInstitutionId(actor) } }
          : {}),
      },
      include: {
        group: { include: { grade: true } },
        subject: true,
        academicPeriod: true,
        teacherAssignments: {
          where: {
            teacher: {
              institutionId: school,
              role: UserRole.PROFESOR,
              deletedAt: null,
            },
            groupId: authorized.groupId,
            subjectId: authorized.subjectId,
            group: { institutionId: school },
            subject: { institutionId: school },
          },
          include: {
            teacher: { select: { id: true, nombres: true, apellidos: true } },
          },
        },
        teacherOfferingAssignments: {
          where: {
            teacher: {
              institutionId: school,
              role: UserRole.PROFESOR,
              deletedAt: null,
            },
          },
          include: {
            teacher: { select: { id: true, nombres: true, apellidos: true } },
          },
        },
        academicEvaluations: { orderBy: { orden: 'asc' } },
        studyMaterials: { orderBy: { createdAt: 'desc' } },
        syllabi: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!offering)
      throw new NotFoundException('Oferta académica no encontrada');

    const policy = await this.institutionGradingPolicy(
      offering.group.institutionId,
    );
    const competencyWeightsRecord = usableCompetencyWeights(
      policy.competencyWeights,
      policy.gradingMode,
    );

    return {
      ...offering,
      gradingMode: policy.gradingMode,
      competencyWeights: competencyWeightsRecord,
    };
  }

  // ─── Evaluaciones (AcademicEvaluation) ─────────────────────────────────────

  async listEvaluations(actor: Actor, offeringId: number) {
    await this.authorizeOfferingRead(actor, offeringId);
    return this.prisma.academicEvaluation.findMany({
      where: { academicOfferingId: offeringId },
      orderBy: { orden: 'asc' },
    });
  }

  private async withEvaluationWrite<T>(
    actor: Actor,
    offeringId: number,
    operation: (
      tx: Prisma.TransactionClient,
      context: { school: number; groupId: number },
    ) => Promise<T>,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const { school } = await lockAcademicStaff(tx, actor);
        const offering = await tx.academicOffering.findFirst({
          where: {
            id: offeringId,
            deletedAt: null,
            group: { institutionId: school },
          },
          select: {
            id: true,
            groupId: true,
            subjectId: true,
            academicPeriodId: true,
          },
        });
        if (!offering)
          throw new NotFoundException('Oferta académica no encontrada');
        await lockAcademicGroupAccess(
          tx,
          actor,
          school,
          offering.groupId,
          offering.subjectId,
        );
        const period = await lockUniqueActiveAcademicPeriod(
          tx,
          school,
          offering.academicPeriodId,
        );
        const current = await lockActiveAcademicOffering(
          tx,
          period,
          offering.groupId,
          offering.subjectId,
        );
        if (current.id !== offeringId)
          throw new ConflictException('La oferta cambió.');
        return operation(tx, { school, groupId: offering.groupId });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );
  }

  private async withEvaluationById<T>(
    actor: Actor,
    evalId: number,
    operation: (
      tx: Prisma.TransactionClient,
      ev: AcademicEvaluation,
      context: { school: number; groupId: number },
    ) => Promise<T>,
  ) {
    if (actor.role !== UserRole.PROFESOR && actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('No autorizado para editar evaluaciones');
    // Resolve within tenant, then re-read under the common offering lock.
    const ev = await this.prisma.academicEvaluation.findFirst({
      where: {
        id: evalId,
        academicOffering: {
          deletedAt: null,
          group: { institutionId: this.getActorInstitutionId(actor) },
        },
      },
      select: { academicOfferingId: true },
    });
    if (!ev) throw new NotFoundException('Evaluación no encontrada');
    return this.withEvaluationWrite(
      actor,
      ev.academicOfferingId,
      async (tx, context) => {
        const current = await tx.academicEvaluation.findUnique({
          where: { id: evalId },
        });
        if (!current || current.academicOfferingId !== ev.academicOfferingId)
          throw new NotFoundException('Evaluación no encontrada');
        return operation(tx, current, context);
      },
    );
  }

  async createEvaluation(
    actor: Actor,
    offeringId: number,
    dto: CreateAcademicEvaluationDto,
  ) {
    const { result, groupId } = await this.withEvaluationWrite(
      actor,
      offeringId,
      async (tx, context) => {
        const orden =
          dto.orden ??
          ((
            await tx.academicEvaluation.findFirst({
              where: { academicOfferingId: offeringId },
              orderBy: { orden: 'desc' },
              select: { orden: true },
            })
          )?.orden ?? 0) + 1;
        if (
          await tx.academicEvaluation.findFirst({
            where: { academicOfferingId: offeringId, orden },
          })
        )
          throw new BadRequestException(
            `Ya existe una evaluación con orden ${orden} en esta oferta`,
          );
        const result = await tx.academicEvaluation.create({
          data: {
            academicOfferingId: offeringId,
            titulo: dto.titulo,
            tipo: (dto.tipo ?? EvaluacionTipo.PARCIAL) as EvaluacionTipo,
            porcentaje: dto.porcentaje ?? null,
            orden,
            termSlot: dto.termSlot ?? null,
            competencyCategory:
              (dto.competencyCategory as CompetencyCategory | undefined) ??
              null,
          },
        });
        await auditAcademicEvaluation(tx, actor, context.school, null, result);
        return { result, groupId: context.groupId };
      },
    );
    await this.notifyGroup(
      groupId,
      '📝 Nueva evaluación programada',
      'Tu profesor programó una nueva evaluación.',
      'PERFORMANCE',
    );
    return result;
  }

  async updateEvaluation(
    actor: Actor,
    evalId: number,
    dto: UpdateAcademicEvaluationDto,
  ) {
    const { result, groupId, changed } = await this.withEvaluationById(
      actor,
      evalId,
      async (tx, ev, context) => {
        const data: Prisma.AcademicEvaluationUpdateInput = {
          ...(dto.titulo !== undefined && dto.titulo !== ev.titulo
            ? { titulo: dto.titulo }
            : {}),
          ...(dto.tipo !== undefined && dto.tipo !== ev.tipo
            ? { tipo: dto.tipo as EvaluacionTipo }
            : {}),
          ...(dto.porcentaje !== undefined && dto.porcentaje !== ev.porcentaje
            ? { porcentaje: dto.porcentaje }
            : {}),
          ...(dto.orden !== undefined && dto.orden !== ev.orden
            ? { orden: dto.orden }
            : {}),
        };
        if (!Object.keys(data).length)
          return { result: ev, groupId: context.groupId, changed: false };
        if (
          (data.tipo !== undefined ||
            data.porcentaje !== undefined ||
            data.orden !== undefined) &&
          (await tx.evaluationGrade.findFirst({
            where: { academicEvaluationId: evalId },
            select: { id: true },
          }))
        )
          throw new ConflictException(
            'Esta evaluación ya tiene notas. No se puede cambiar su peso, tipo u orden sin recalcular el historial.',
          );
        if (
          data.orden !== undefined &&
          (await tx.academicEvaluation.findFirst({
            where: {
              academicOfferingId: ev.academicOfferingId,
              orden: dto.orden,
              id: { not: evalId },
            },
          }))
        )
          throw new BadRequestException(
            `Ya existe una evaluación con orden ${dto.orden} en esta oferta`,
          );
        const result = await tx.academicEvaluation.update({
          where: { id: evalId },
          data,
        });
        await auditAcademicEvaluation(tx, actor, context.school, ev, result);
        return { result, groupId: context.groupId, changed: true };
      },
    );
    if (changed)
      await this.notifyGroup(
        groupId,
        '📝 Evaluación actualizada',
        'Una evaluación fue modificada por tu profesor.',
        'PERFORMANCE',
      );
    return result;
  }

  async deleteEvaluation(actor: Actor, evalId: number) {
    const { groupId } = await this.withEvaluationById(
      actor,
      evalId,
      async (tx, ev, context) => {
        if (
          await tx.evaluationGrade.findFirst({
            where: { academicEvaluationId: evalId },
            select: { id: true },
          })
        )
          throw new ConflictException(
            'No se puede eliminar una evaluación que contiene notas registradas.',
          );
        await tx.academicEvaluation.delete({ where: { id: evalId } });
        await auditAcademicEvaluation(tx, actor, context.school, ev, null);
        return { groupId: context.groupId };
      },
    );
    await this.notifyGroup(
      groupId,
      '📝 Evaluación cancelada',
      'Una evaluación fue cancelada por tu profesor.',
      'PERFORMANCE',
    );
    return { deleted: true };
  }

  // ─── Listado de ofertas de un profesor ─────────────────────────────────────
  //
  // Casos de prueba esperados:
  // - SUPER_ADMIN no consulta asignaciones individuales del docente
  // - SECRETARIA consulta docente de su institución → debe pasar
  // - PROFESOR consulta sus propias ofertas → debe pasar
  // - ESTUDIANTE intenta consultar cualquier docente → debe lanzar ForbiddenException

  async listTeacherOfferings(
    actor: Actor,
    teacherId: number,
    periodId?: number,
  ) {
    const school = await this.resolveTeacherAssignmentSchool(actor, teacherId);
    const academicPeriodId =
      periodId ??
      (
        await this.prisma.academicPeriod.findFirst({
          where: { institutionId: school, estado: 'ACTIVE' },
          select: { id: true },
        })
      )?.id;
    if (!academicPeriodId) return [];
    const current = await readTeacherCurriculum(this.prisma, school, teacherId);
    const pairs = current.map(({ groupId, subjectId }) => ({
      groupId,
      subjectId,
    }));
    return this.prisma.teacherOfferingAssignment.findMany({
      where: {
        teacherId,
        academicOffering: {
          academicPeriodId,
          deletedAt: null,
          group: { institutionId: school, grade: { institutionId: school } },
          subject: { institutionId: school },
          academicPeriod: { institutionId: school },
          OR: [
            ...(pairs.length ? [{ isActive: true, OR: pairs }] : []),
            { academicPeriod: { estado: 'CLOSED' } },
          ],
        },
      },
      include: {
        academicOffering: {
          include: {
            group: { include: { grade: true } },
            subject: { select: { id: true, nombre: true } },
            academicPeriod: {
              select: { id: true, nombre: true, estado: true },
            },
            academicEvaluations: { orderBy: { orden: 'asc' } },
          },
        },
      },
    });
  }

  async promoteGrade(actor: Actor, dto: PromoteGradeDto) {
    const { school, sourceGrade, targetGrade } = await this.promotionSchool(
      actor,
      dto,
    );
    const initial = await this.prisma.$transaction(
      (tx) => this.promotionPlan(tx, school, dto),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return this.prisma.$transaction(
      async (tx) => {
        // Same lock order as account and enrollment writes: sorted user rows
        // first, institution second. Verify the roster again after taking locks.
        const locked = await lockUserSecurity(tx, [
          actor.userId,
          ...initial.sourceRows.map((row) => row.studentId),
        ]);
        const staff = locked.find((u) => u.id === actor.userId);
        if (
          !staff ||
          staff.deletedAt ||
          staff.role !== actor.role ||
          staff.institutionId !== (actor.institutionId ?? null) ||
          !matchesAuthVersion(staff.authVersion, actor.userAuthVersion)
        )
          throw new UnauthorizedException(
            'La cuenta cambió; vuelve a iniciar sesión',
          );
        const inst = await lockInstitution(tx, school);
        if (
          !inst.activa ||
          (actor.role !== UserRole.SUPER_ADMIN &&
            !matchesAuthVersion(inst.authVersion, actor.institutionAuthVersion))
        )
          throw new UnauthorizedException(
            'La institución cambió; vuelve a iniciar sesión',
          );
        if (
          actor.sessionFamilyId &&
          !(await tx.authSession.findFirst({
            where: {
              userId: actor.userId,
              familyId: actor.sessionFamilyId,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
            select: { id: true },
          }))
        )
          throw new UnauthorizedException('Sesión revocada');
        const plan = await this.promotionPlan(tx, school, dto);
        if (
          initial.period.id !== plan.period.id ||
          !this.sameIds(
            initial.sourceRows.map((r) => r.id),
            plan.sourceRows.map((r) => r.id),
          )
        )
          throw new ConflictException(
            'La matrícula cambió; vuelve a simular la promoción',
          );
        if (plan.moves.length) {
          const now = new Date();
          const updated = await tx.studentGroup.updateMany({
            where: {
              id: { in: plan.moves.map((m) => m.before.id) },
              ...currentEnrollment(school),
              academicPeriodId: plan.period.id,
            },
            data: { status: EnrollmentStatus.PROMOTED, endedAt: now },
          });
          if (updated.count !== plan.moves.length)
            throw new ConflictException(
              'La matrícula cambió durante la promoción',
            );
          const created = await tx.studentGroup.createManyAndReturn({
            data: plan.moves.map((m) => ({
              studentId: m.before.studentId,
              groupId: m.targetGroupId,
              academicPeriodId: plan.period.id,
              status: EnrollmentStatus.ACTIVE,
            })),
          });
          // Existing rows and evaluations remain. Audit records are committed
          // together with the two sets of enrollment changes, not asynchronously.
          await tx.auditLog.createMany({
            data: [
              ...plan.moves.map(({ before }) =>
                this.enrollmentAuditData(actor, school, before, {
                  ...before,
                  status: EnrollmentStatus.PROMOTED,
                  endedAt: now,
                }),
              ),
              ...created.map((row) =>
                this.enrollmentAuditData(actor, school, null, row),
              ),
            ],
          });
        }
        return {
          ok: true,
          sourceGrade: { id: sourceGrade.id, nombre: sourceGrade.nombre },
          targetGrade: { id: targetGrade.id, nombre: targetGrade.nombre },
          period: plan.period,
          summary: plan.summary,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
