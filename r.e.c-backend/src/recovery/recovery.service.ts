import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../users/dto/user-role.enum';
import {
  Prisma,
  RecoveryActivity,
  RecoveryActivityStatus,
  RecoveryActivityAttachment,
  RecoveryRequest,
  RecoveryRequestStatus,
} from '@prisma/client';
import * as path from 'node:path';
import {
  CreateRecoveryActivityDto,
  CreateRecoveryMessageDto,
  CreateRecoveryRequestDto,
  PendingInboxQuery,
  RecoveryRequestQuery,
  UpdateRecoveryActivityDto,
  UpdateRecoveryRequestStatusDto,
} from './dto';
import {
  paginateParams,
  buildPaginatedResult,
  PaginatedResult,
} from '../common/dto/pagination.dto';

import { Actor } from '../common/tenant';
import { requireFreeMessaging } from '../common/free-messaging-policy';
import { lockAcademicRecoveryActor } from '../common/academic-offering-write';
import { AuditContextService } from '../common/audit-context.service';
import { activeRecoveryWindow } from '../common/recovery-window';
import {
  discardUnpublishedRecoveryFile,
  readRecoveryFile,
  recoveryAttachmentDirectory,
  stageRecoveryFile,
  validateRecoveryUpload,
} from '../common/utils/recovery-files';
import { RECOVERY_ATTACHMENT_MIME_TYPES } from '../common/utils/recovery-download';
import { currentEnrollment } from '../common/current-enrollment';
import { hasTeacherCurriculum } from '../common/teacher-curriculum';
import {
  canReadRecoveryRequest,
  currentRecoveryRequestIds,
  currentRecoveryPendingPreview,
  recoveryAccessSelect,
  recoveryRequestTenantWhere,
} from '../common/recovery-request-scope';
import {
  countSchoolPending,
  pendingInSchool,
  readPendingInbox,
} from './pending-inbox';
import { isRecoveryWindowActive } from './recovery.utils';
import { TenantScopedService } from '../common/tenant-scoped.service';
import { AppGatewayService } from '../gateway/app-gateway.service';
import { FirebaseAdminService } from '../services/firebase-admin.service';

@Injectable()
export class RecoveryService extends TenantScopedService {
  private readonly logger = new Logger(RecoveryService.name);
  private readonly uploadsRoot = path.join(
    process.cwd(),
    'uploads',
    'recovery',
  );

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => AppGatewayService))
    private readonly appGatewayService: AppGatewayService,
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly auditContext: AuditContextService,
  ) {
    super();
  }

  private async notify(
    userId: number,
    school: number,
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
      const recipient = await this.prisma.user.findFirst({
        where: { id: userId, institutionId: school, deletedAt: null },
        select: { id: true },
      });
      if (!recipient) return;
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

  private async getOpenRecoveryPeriodId(
    actor: Actor,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const window = await activeRecoveryWindow(
      db,
      this.getActorInstitutionId(actor),
    );
    return window?.startAt &&
      window.endAt &&
      isRecoveryWindowActive(window.startAt, window.endAt)
      ? window.id
      : null;
  }

  private async ensureRecoveryPeriodActive(
    actor: Actor,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    // Secretaría can resolve historical institutional cases. Platform
    // administrators never take part in individual academic recovery.
    if (actor.role === UserRole.SECRETARIA) return null;
    const active = await this.getOpenRecoveryPeriodId(actor, db);
    if (!active) {
      throw new BadRequestException('El periodo de recuperación está inactivo');
    }
    return active;
  }

  private async ensureGroupViewAccess(actor: Actor, groupId: number) {
    const school = this.getActorInstitutionId(actor);
    const group = await this.prisma.group.findFirst({
      where: {
        id: groupId,
        institutionId: school,
        grade: { institutionId: school },
      },
      select: { id: true, directorId: true },
    });
    if (!group) throw new ForbiddenException('Grupo fuera de su institución');
    if (actor.role === UserRole.SECRETARIA) return;
    // The group endpoints return only the assigned teacher's requests, never
    // a student's group-wide records. Historical assignments are not grants.
    if (actor.role === UserRole.PROFESOR) {
      if (
        group.directorId === actor.userId ||
        (await hasTeacherCurriculum(this.prisma, school, actor.userId, {
          groupId,
        }))
      )
        return;
      const history = await this.prisma.recoveryRequest.findFirst({
        where: {
          ...recoveryRequestTenantWhere(school),
          groupId,
          teacherId: actor.userId,
        },
        select: { id: true },
      });
      if (history) return;
    }
    throw new ForbiddenException('No autorizado para este grupo');
  }

  private async getRequestOrThrow(
    id: number,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const request = await db.recoveryRequest.findUnique({
      where: { id, deletedAt: null },
      select: {
        ...recoveryAccessSelect,
        id: true,
        groupId: true,
        subjectId: true,
        status: true,
        respondedAt: true,
        requestedAt: true,
        dueDate: true,
        finalScore: true,
        teacherComment: true,
        type: true,
      },
    });
    if (!request) throw new NotFoundException('Solicitud no encontrada');
    return request;
  }

  /** Current recovery membership is stricter than personal historical read.
   * The GroupSubject may predate period versioning (null pointer), but a
   * pointer to any other period must not grant operational access. */
  private recoveryEnrollmentWhere(
    school: number,
    periodId: number,
    subjectId: number,
    teacherId?: number,
  ): Prisma.StudentGroupWhereInput {
    return {
      ...currentEnrollment(school),
      academicPeriodId: periodId,
      group: {
        institutionId: school,
        grade: { institutionId: school },
        subjects: {
          some: {
            subjectId,
            isActive: true,
            OR: [{ academicPeriodId: periodId }, { academicPeriodId: null }],
            subject: { institutionId: school, deletedAt: null },
          },
        },
        ...(teacherId === undefined
          ? {}
          : {
              teacherAssignments: {
                some: {
                  teacherId,
                  subjectId,
                  teacher: {
                    institutionId: school,
                    role: UserRole.PROFESOR,
                    deletedAt: null,
                  },
                },
              },
            }),
      },
    };
  }

  private async ensureRequestAccess(
    actor: Actor,
    requestId: number,
    operationalPeriodId?: number | null,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    this.getActorInstitutionId(actor);
    const request = await this.getRequestOrThrow(requestId, db);
    if (!canReadRecoveryRequest(actor, request))
      throw new ForbiddenException('No autorizado para esta solicitud');
    if (operationalPeriodId != null && actor.role !== UserRole.SECRETARIA) {
      const current = await currentRecoveryRequestIds(
        db,
        this.getActorInstitutionId(actor),
        [request.id],
        operationalPeriodId,
      );
      if (!current.has(request.id))
        throw new ForbiddenException(
          'La matrícula o asignación ya no está vigente. Consulta con Secretaría para continuar este proceso.',
        );
    }
    return request;
  }

  private async lockRecoverySubject(
    tx: Prisma.TransactionClient,
    school: number,
    subjectId: number,
  ) {
    const rows = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM "Subject" WHERE id=${subjectId}
        AND "institutionId"=${school} AND "deletedAt" IS NULL FOR SHARE`;
    return rows.length > 0;
  }

  // Lock the same participant rows as enrollment/identity writers, then the
  // institution, then the request. The first read is only for lock IDs, not
  // authorization to mutate. Never lock a request belonging to another school.
  private async withRequestWrite<T>(
    actor: Actor,
    id: number,
    operation: (
      tx: Prisma.TransactionClient,
      row: Awaited<ReturnType<RecoveryService['getRequestOrThrow']>>,
    ) => Promise<T>,
  ) {
    const candidate = await this.ensureRequestAccess(actor, id);
    const school = this.getActorInstitutionId(actor);
    return this.prisma.$transaction(
      async (tx) => {
        await lockAcademicRecoveryActor(tx, actor, [
          candidate.studentId,
          candidate.teacherId,
        ]);
        if (
          actor.role !== UserRole.SECRETARIA &&
          !(await this.lockRecoverySubject(tx, school, candidate.subjectId))
        )
          throw new ForbiddenException('La materia ya no está vigente');
        const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT r.id FROM "RecoveryRequest" r JOIN "Group" g ON g.id=r."groupId"
        WHERE r.id=${id} AND r."deletedAt" IS NULL AND g."institutionId"=${school}
          AND r."studentId"=${candidate.studentId} AND r."teacherId"=${candidate.teacherId}
          AND r."groupId"=${candidate.groupId} AND r."subjectId"=${candidate.subjectId}
        FOR NO KEY UPDATE OF r`;
        if (!locked.length) {
          // Preserve not-found semantics for a concurrently cancelled case.
          await this.ensureRequestAccess(actor, id, undefined, tx);
          throw new ConflictException(
            'La solicitud cambió; actualiza y vuelve a intentar',
          );
        }
        const activePeriodId = await this.ensureRecoveryPeriodActive(actor, tx);
        const row = await this.ensureRequestAccess(
          actor,
          id,
          activePeriodId,
          tx,
        );
        return operation(tx, row);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );
  }

  private async auditRequest(
    tx: Prisma.TransactionClient,
    actor: Actor,
    before: Pick<
      RecoveryRequest,
      | 'id'
      | 'studentId'
      | 'teacherId'
      | 'groupId'
      | 'subjectId'
      | 'type'
      | 'status'
      | 'requestedAt'
      | 'respondedAt'
      | 'dueDate'
      | 'finalScore'
      | 'teacherComment'
      | 'deletedAt'
    > | null,
    after: RecoveryRequest,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
  ) {
    // Trace all lifecycle/grade metadata without duplicating sensitive student
    // reasons or teacher free text in a platform-level audit record.
    const snapshot = (
      r: NonNullable<typeof before>,
    ): Prisma.InputJsonObject => ({
      studentId: r.studentId,
      teacherId: r.teacherId,
      groupId: r.groupId,
      subjectId: r.subjectId,
      type: r.type,
      status: r.status,
      requestedAt: r.requestedAt.toISOString(),
      respondedAt: r.respondedAt?.toISOString() ?? null,
      dueDate: r.dueDate?.toISOString() ?? null,
      finalScore: r.finalScore,
      hasTeacherComment: Boolean(r.teacherComment),
      deletedAt: r.deletedAt?.toISOString() ?? null,
    });
    await this.auditRecoveryRecord(
      tx,
      actor,
      'RecoveryRequest',
      after.id,
      action,
      before ? snapshot(before) : null,
      snapshot(after),
    );
  }

  private async auditRecoveryRecord(
    tx: Prisma.TransactionClient,
    actor: Actor,
    tableName:
      'RecoveryRequest' | 'RecoveryActivity' | 'RecoveryActivityAttachment',
    id: number,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    before: Prisma.InputJsonObject | null,
    after: Prisma.InputJsonObject | null,
  ) {
    const metadata = this.auditContext.get();
    await tx.auditLog.create({
      data: {
        userId: actor.userId,
        institutionId: this.getActorInstitutionId(actor),
        tableName,
        recordId: String(id),
        action,
        oldValues: before ?? Prisma.DbNull,
        newValues: after ?? Prisma.DbNull,
        ipAddress: metadata?.ipAddress ?? null,
        userAgent: metadata?.userAgent ?? null,
      },
    });
  }

  private async auditActivity(
    tx: Prisma.TransactionClient,
    actor: Actor,
    before: RecoveryActivity | null,
    after: RecoveryActivity | null,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
  ) {
    const snapshot = (a: RecoveryActivity): Prisma.InputJsonObject => ({
      requestId: a.requestId,
      teacherId: a.teacherId,
      activityType: a.activityType,
      status: a.status,
      score: a.score,
      startAt: a.startAt?.toISOString() ?? null,
      dueAt: a.dueAt.toISOString(),
      hasAttachmentUrl: Boolean(a.attachmentUrl),
    });
    const id = after?.id ?? before?.id;
    if (id === undefined)
      throw new Error('Missing recovery activity audit identity');
    await this.auditRecoveryRecord(
      tx,
      actor,
      'RecoveryActivity',
      id,
      action,
      before ? snapshot(before) : null,
      after ? snapshot(after) : null,
    );
  }

  private async auditAttachment(
    tx: Prisma.TransactionClient,
    actor: Actor,
    before: RecoveryActivityAttachment | null,
    after: RecoveryActivityAttachment,
  ) {
    // Do not duplicate user-provided names, content, or server paths in audit.
    const snapshot = (
      a: RecoveryActivityAttachment,
    ): Prisma.InputJsonObject => ({
      activityId: a.activityId,
      mimeType: a.mimeType,
      uploadedById: a.uploadedById,
      uploadedAt: a.uploadedAt.toISOString(),
    });
    await this.auditRecoveryRecord(
      tx,
      actor,
      'RecoveryActivityAttachment',
      after.id,
      before ? 'UPDATE' : 'CREATE',
      before ? snapshot(before) : null,
      snapshot(after),
    );
  }

  async assertRequestAccess(actor: Actor, requestId: number) {
    return this.ensureRequestAccess(actor, requestId);
  }

  buildRecoveryRoom(tenantId: number | null | undefined, requestId: number) {
    return `recovery-${tenantId ?? 'global'}-${requestId}`;
  }

  private async getActivityOrThrow(
    id: number,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const activity = await db.recoveryActivity.findUnique({
      where: { id },
      include: { teacher: { select: { institutionId: true } } },
    });

    if (!activity) throw new NotFoundException('Actividad no encontrada');
    return activity;
  }

  private async ensureActivityAccess(
    actor: Actor,
    activity: Awaited<ReturnType<RecoveryService['getActivityOrThrow']>>,
    operationalPeriodId?: number | null,
  ) {
    const request = await this.ensureRequestAccess(
      actor,
      activity.requestId,
      operationalPeriodId,
    );
    if (activity.teacher.institutionId !== this.getActorInstitutionId(actor))
      throw new ForbiddenException('Actividad fuera de su institución');
    return request;
  }

  private assertActivityWriteRole(
    actor: Actor,
    teacherId: number,
    allowSecretary: boolean,
  ) {
    if (allowSecretary && actor.role === UserRole.SECRETARIA) return;
    if (actor.role !== UserRole.PROFESOR || actor.userId !== teacherId)
      throw new ForbiddenException(
        'Solo el profesor creador puede modificar la actividad',
      );
  }

  private async withActivityWrite<T>(
    actor: Actor,
    id: number,
    allowSecretary: boolean,
    operation: (
      tx: Prisma.TransactionClient,
      activity: Awaited<ReturnType<RecoveryService['getActivityOrThrow']>>,
      request: Awaited<ReturnType<RecoveryService['getRequestOrThrow']>>,
    ) => Promise<T>,
  ) {
    const candidate = await this.getActivityOrThrow(id);
    this.assertActivityWriteRole(actor, candidate.teacherId, allowSecretary);
    await this.ensureActivityAccess(actor, candidate);
    return this.withRequestWrite(
      actor,
      candidate.requestId,
      async (tx, request) => {
        const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM "RecoveryActivity" WHERE id=${id} AND "requestId"=${request.id}
          AND "teacherId"=${candidate.teacherId} FOR NO KEY UPDATE`;
        if (!locked.length) {
          await this.getActivityOrThrow(id, tx);
          throw new ConflictException(
            'La actividad cambió; actualiza y vuelve a intentar',
          );
        }
        const activity = await this.getActivityOrThrow(id, tx);
        this.assertActivityWriteRole(actor, activity.teacherId, allowSecretary);
        if (
          activity.teacher.institutionId !== this.getActorInstitutionId(actor)
        )
          throw new ForbiddenException('Actividad fuera de su institución');
        return operation(tx, activity, request);
      },
    );
  }

  async createRequest(actor: Actor, dto: CreateRecoveryRequestDto) {
    if (actor.role !== UserRole.ESTUDIANTE) {
      throw new ForbiddenException('Solo estudiantes pueden crear solicitudes');
    }

    const school = this.getActorInstitutionId(actor);
    const created = await this.prisma.$transaction(
      async (tx) => {
        await lockAcademicRecoveryActor(tx, actor);
        const academicPeriodId = await this.getOpenRecoveryPeriodId(actor, tx);
        if (academicPeriodId === null) {
          throw new BadRequestException(
            'El periodo de recuperación está inactivo',
          );
        }

        if (!(await this.lockRecoverySubject(tx, school, dto.subjectId)))
          throw new BadRequestException('La materia no está disponible');
        const studentGroup = await tx.studentGroup.findFirst({
          where: {
            ...this.recoveryEnrollmentWhere(
              school,
              academicPeriodId,
              dto.subjectId,
            ),
            studentId: actor.userId,
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { groupId: true },
        });

        if (!studentGroup) {
          throw new BadRequestException(
            'El estudiante no tiene la materia asociada a ningún grupo',
          );
        }

        const assignment = await tx.teacherAssignment.findFirst({
          where: {
            groupId: studentGroup.groupId,
            subjectId: dto.subjectId,
            group: { institutionId: school, grade: { institutionId: school } },
            subject: { institutionId: school, deletedAt: null },
            teacher: {
              institutionId: school,
              role: UserRole.PROFESOR,
              deletedAt: null,
            },
          },
          orderBy: { id: 'asc' },
          select: { teacherId: true },
        });

        if (!assignment) {
          throw new BadRequestException(
            'No hay profesor asignado a la materia en el grupo',
          );
        }

        const created = await tx.recoveryRequest.create({
          data: {
            studentId: actor.userId,
            teacherId: assignment.teacherId,
            groupId: studentGroup.groupId,
            subjectId: dto.subjectId,
            type: dto.type,
            reason: dto.reason,
          },
          include: {
            subject: { select: { id: true, nombre: true } },
            group: { select: { id: true, nombre: true } },
          },
        });

        await this.auditRequest(tx, actor, null, created, 'CREATE');
        return created;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );

    await this.notify(
      created.teacherId,
      school,
      '🩺 Nueva solicitud de recuperación',
      `Un estudiante solicitó recuperación en ${dto.subjectId ? 'la materia asignada' : 'tu grupo'}.`,
      'GENERAL',
    );

    return created;
  }

  private async scopedRequestPage(
    actor: Actor,
    where: Prisma.RecoveryRequestWhereInput,
    pagination: RecoveryRequestQuery = {},
  ): Promise<PaginatedResult<object>> {
    const { skip, take, page, limit } = paginateParams(pagination);
    const scoped = {
      ...recoveryRequestTenantWhere(this.getActorInstitutionId(actor)),
      ...where,
      ...(pagination.status ? { status: pagination.status } : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.recoveryRequest.findMany({
        where: scoped,
        include: {
          subject: { select: { id: true, nombre: true } },
          group: { select: { id: true, nombre: true } },
          teacher: { select: { id: true, nombres: true, apellidos: true } },
          student: { select: { id: true, nombres: true, apellidos: true } },
        },
        skip,
        take,
        orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.recoveryRequest.count({ where: scoped }),
    ]);
    const current =
      actor.role === UserRole.SECRETARIA
        ? new Set(data.map((row) => row.id))
        : await currentRecoveryRequestIds(
            this.prisma,
            this.getActorInstitutionId(actor),
            data.map((row) => row.id),
          );
    return buildPaginatedResult(
      data.map((row) => ({ ...row, currentAssignment: current.has(row.id) })),
      total,
      page,
      limit,
    );
  }

  async listMyRequests(actor: Actor, pagination?: RecoveryRequestQuery) {
    if (actor.role !== UserRole.ESTUDIANTE)
      throw new ForbiddenException('Solo estudiantes');
    return this.scopedRequestPage(
      actor,
      { studentId: actor.userId },
      pagination,
    );
  }

  async listAssignedRequests(actor: Actor, pagination?: RecoveryRequestQuery) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('Solo docentes');
    return this.scopedRequestPage(
      actor,
      { teacherId: actor.userId },
      pagination,
    );
  }

  async listGroupRequests(
    actor: Actor,
    groupId: number,
    pagination?: RecoveryRequestQuery,
  ) {
    await this.ensureGroupViewAccess(actor, groupId);
    return this.scopedRequestPage(
      actor,
      {
        groupId,
        ...(actor.role === UserRole.PROFESOR
          ? { teacherId: actor.userId }
          : {}),
      },
      pagination,
    );
  }

  async pendingInbox(actor: Actor, query: PendingInboxQuery) {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException('Solo Secretaría');
    const school = this.getActorInstitutionId(actor);
    return this.prisma.$transaction(
      (tx) => readPendingInbox(tx, school, query),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async getPendingCount(actor: Actor): Promise<{ pending: number }> {
    if (
      actor.role !== UserRole.ESTUDIANTE &&
      actor.role !== UserRole.PROFESOR &&
      actor.role !== UserRole.SECRETARIA
    ) {
      return { pending: 0 };
    }

    const school = this.getActorInstitutionId(actor);
    if (actor.role === UserRole.SECRETARIA) {
      return { pending: await countSchoolPending(this.prisma, school) };
    }
    const own =
      actor.role === UserRole.ESTUDIANTE
        ? { studentId: actor.userId }
        : { teacherId: actor.userId };
    const pending = await this.prisma.recoveryRequest.count({
      where: { ...pendingInSchool(school), ...own },
    });
    return { pending };
  }

  async updateRequestStatus(
    actor: Actor,
    id: number,
    dto: UpdateRecoveryRequestStatusDto,
  ) {
    if (
      actor.role !== UserRole.PROFESOR &&
      actor.role !== UserRole.SECRETARIA
    ) {
      throw new ForbiddenException('No autorizado');
    }

    if (
      dto.status === RecoveryRequestStatus.COMPLETED &&
      dto.finalScore == null
    ) {
      throw new BadRequestException(
        'Para completar la solicitud debes enviar finalScore',
      );
    }

    const updated = await this.withRequestWrite(
      actor,
      id,
      async (tx, request) => {
        const updated = await tx.recoveryRequest.update({
          where: { id, deletedAt: null },
          data: {
            status: dto.status,
            teacherComment: dto.teacherComment,
            dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
            finalScore: dto.finalScore,
            respondedAt:
              dto.status === RecoveryRequestStatus.APPROVED ||
              dto.status === RecoveryRequestStatus.REJECTED ||
              dto.status === RecoveryRequestStatus.COMPLETED
                ? new Date()
                : request.respondedAt,
          },
        });

        await this.auditRequest(tx, actor, request, updated, 'UPDATE');
        return updated;
      },
    );

    const statusMessages: Record<string, { title: string; body: string }> = {
      APPROVED: {
        title: '✅ Recuperación aprobada',
        body: 'Tu solicitud de recuperación fue aprobada por tu profesor.',
      },
      REJECTED: {
        title: '❌ Recuperación rechazada',
        body: 'Tu solicitud de recuperación fue rechazada.',
      },
      COMPLETED: {
        title: '🎓 Recuperación completada',
        body: 'Tu proceso de recuperación fue marcado como completado.',
      },
      PENDING: {
        title: '⏳ Recuperación en revisión',
        body: 'Tu solicitud de recuperación está siendo revisada.',
      },
    };
    const msg = statusMessages[dto.status];
    if (msg) {
      await this.notify(
        updated.studentId,
        this.getActorInstitutionId(actor),
        msg.title,
        msg.body,
        'GENERAL',
      );
    }

    return updated;
  }

  async listActivities(actor: Actor, requestId: number) {
    await this.ensureRequestAccess(actor, requestId);

    const activities = await this.prisma.recoveryActivity.findMany({
      where: {
        requestId,
        teacher: { institutionId: this.getActorInstitutionId(actor) },
      },
      orderBy: { dueAt: 'asc' },
    });

    if (activities.length === 0) return [];

    // N+1 fix: una sola consulta para todas las actividades en lugar de una por actividad
    const activityIds = activities.map((a) => a.id);
    const attachmentsWithIds =
      await this.prisma.recoveryActivityAttachment.findMany({
        where: { activityId: { in: activityIds } },
        select: { activityId: true },
        distinct: ['activityId'],
      });
    const attachmentMap = new Map(
      attachmentsWithIds.map((a) => [a.activityId, true]),
    );

    return activities.map((item) => ({
      ...item,
      hasAttachment: attachmentMap.get(item.id) ?? false,
    }));
  }

  async createActivity(
    actor: Actor,
    requestId: number,
    dto: CreateRecoveryActivityDto,
  ) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException(
        'Solo el profesor asignado puede crear actividades',
      );
    if (
      dto.startAt &&
      new Date(dto.startAt).getTime() >= new Date(dto.dueAt).getTime()
    )
      throw new BadRequestException(
        'La fecha de inicio debe ser anterior a la fecha límite',
      );
    const { created, studentId } = await this.withRequestWrite(
      actor,
      requestId,
      async (tx, request) => {
        if (request.status === RecoveryRequestStatus.REJECTED)
          throw new BadRequestException(
            'No se pueden agregar actividades a una solicitud rechazada',
          );
        const created = await tx.recoveryActivity.create({
          data: {
            requestId,
            teacherId: actor.userId,
            title: dto.title,
            description: dto.description,
            activityType: dto.activityType,
            startAt: dto.startAt ? new Date(dto.startAt) : null,
            dueAt: new Date(dto.dueAt),
            attachmentUrl: dto.attachmentUrl ?? null,
          },
        });
        await this.auditActivity(tx, actor, null, created, 'CREATE');
        return { created, studentId: request.studentId };
      },
    );
    await this.notify(
      studentId,
      this.getActorInstitutionId(actor),
      '📝 Nueva actividad de recuperación',
      'Tu profesor asignó una nueva actividad. Abre REC para consultarla.',
      'GENERAL',
    );
    return created;
  }

  async updateActivity(
    actor: Actor,
    id: number,
    dto: UpdateRecoveryActivityDto,
  ) {
    if (dto.status === RecoveryActivityStatus.EVALUATED && dto.score == null)
      throw new BadRequestException(
        'Para evaluar la actividad debes enviar score',
      );
    const { updated, studentId } = await this.withActivityWrite(
      actor,
      id,
      false,
      async (tx, activity, request) => {
        if (
          dto.dueAt &&
          activity.startAt &&
          new Date(dto.dueAt).getTime() <= activity.startAt.getTime()
        )
          throw new BadRequestException(
            'La fecha límite debe ser posterior a la fecha de inicio',
          );
        const updated = await tx.recoveryActivity.update({
          where: { id },
          data: {
            status: dto.status,
            score: dto.score,
            dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
            attachmentUrl: dto.attachmentUrl,
          },
        });
        await this.auditActivity(tx, actor, activity, updated, 'UPDATE');
        return { updated, studentId: request.studentId };
      },
    );
    await this.notify(
      studentId,
      this.getActorInstitutionId(actor),
      '📝 Actividad actualizada',
      'La actividad de tu recuperación fue actualizada por tu profesor.',
      'GENERAL',
    );
    return updated;
  }

  async deleteRequest(actor: Actor, id: number) {
    const request = await this.withRequestWrite(actor, id, async (tx, row) => {
      if (
        actor.role !== UserRole.SECRETARIA &&
        !(actor.role === UserRole.PROFESOR && row.teacherId === actor.userId) &&
        !(
          actor.role === UserRole.ESTUDIANTE &&
          row.studentId === actor.userId &&
          row.status === RecoveryRequestStatus.PENDING
        )
      )
        throw new ForbiddenException(
          'No autorizado para eliminar esta solicitud',
        );

      // Transactions bypass the service's soft-delete/audit interceptors.
      const archived = await tx.recoveryRequest.update({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      await this.auditRequest(tx, actor, row, archived, 'DELETE');
      return archived;
    });
    if (actor.role === UserRole.ESTUDIANTE) {
      await this.notify(
        request.teacherId,
        this.getActorInstitutionId(actor),
        '🗑️ Solicitud cancelada',
        'Un estudiante canceló su solicitud de recuperación.',
        'GENERAL',
      );
    }
    return { id, deleted: true };
  }

  async deleteActivity(actor: Actor, id: number) {
    const studentId = await this.withActivityWrite(
      actor,
      id,
      true,
      async (tx, activity, request) => {
        await tx.recoveryActivity.delete({ where: { id } });
        await this.auditActivity(tx, actor, activity, null, 'DELETE');
        return request.studentId;
      },
    );
    await this.notify(
      studentId,
      this.getActorInstitutionId(actor),
      '🗑️ Actividad eliminada',
      'Una actividad de tu recuperación fue eliminada.',
      'GENERAL',
    );
    return { id, deleted: true };
  }

  async uploadActivityAttachment(
    actor: Actor,
    activityId: number,
    file: { originalname: string; mimetype: string; buffer: Buffer },
  ): Promise<{
    activityId: number;
    originalName: string;
    mimeType: string;
    uploadedAt: string;
  }> {
    const input = validateRecoveryUpload(file, (mime) =>
      RECOVERY_ATTACHMENT_MIME_TYPES.has(mime),
    );
    // Preflight avoids staging files for obviously unauthorized requests.
    const candidate = await this.getActivityOrThrow(activityId);
    this.assertActivityWriteRole(actor, candidate.teacherId, false);
    const activePeriodId = await this.ensureRecoveryPeriodActive(actor);
    await this.ensureActivityAccess(actor, candidate, activePeriodId);
    const staged = await stageRecoveryFile(
      this.uploadsRoot,
      recoveryAttachmentDirectory(activityId),
      input,
    );
    const saved = await this.withActivityWrite(
      actor,
      activityId,
      false,
      async (tx, activity, request) => {
        if (
          activity.requestId !== candidate.requestId ||
          request.id !== candidate.requestId
        )
          throw new ConflictException('La actividad cambió durante la subida');
        const previous = await tx.recoveryActivityAttachment.findUnique({
          where: { activityId },
        });
        const data = {
          originalName: input.originalName,
          mimeType: input.mimeType,
          filePath: staged.filePath,
          uploadedById: actor.userId,
        };
        const result = await tx.recoveryActivityAttachment.upsert({
          where: { activityId },
          create: { activityId, ...data },
          update: { ...data, uploadedAt: new Date() },
        });
        await this.auditAttachment(tx, actor, previous, result);
        return result;
      },
    ).catch(async (error) => {
      await discardUnpublishedRecoveryFile(staged, async (filePath) =>
        Boolean(
          await this.prisma.recoveryActivityAttachment.findFirst({
            where: { filePath },
            select: { id: true },
          }),
        ),
      );
      throw error;
    });
    return {
      activityId: saved.activityId,
      originalName: saved.originalName,
      mimeType: saved.mimeType,
      uploadedAt: saved.uploadedAt.toISOString(),
    };
  }

  async getActivityAttachment(
    actor: Actor,
    activityId: number,
  ): Promise<{
    activityId: number;
    originalName: string;
    mimeType: string;
    fileContent: Buffer;
    uploadedAt: Date;
  }> {
    this.getActorInstitutionId(actor);
    const activity = await this.getActivityOrThrow(activityId);
    await this.ensureActivityAccess(actor, activity);

    const attachment = await this.prisma.recoveryActivityAttachment.findUnique({
      where: { activityId },
    });

    if (!attachment) {
      throw new NotFoundException('La actividad no tiene archivo adjunto');
    }

    try {
      const fileContent = await readRecoveryFile(
        this.uploadsRoot,
        attachment.filePath,
        [recoveryAttachmentDirectory(activityId)],
      );
      return {
        activityId: attachment.activityId,
        originalName: attachment.originalName,
        mimeType: attachment.mimeType,
        fileContent,
        uploadedAt: attachment.uploadedAt,
      };
    } catch {
      this.logger.warn(
        `Archivo adjunto no accesible para actividad ${activityId}`,
      );
      throw new NotFoundException(
        'El archivo adjunto no se encuentra en el servidor',
      );
    }
  }

  async listMessages(actor: Actor, requestId: number) {
    await this.ensureRequestAccess(actor, requestId);

    return this.prisma.recoveryMessage.findMany({
      where: {
        requestId,
        author: { institutionId: this.getActorInstitutionId(actor) },
      },
      include: {
        author: {
          select: { id: true, nombres: true, apellidos: true, role: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createMessage(
    actor: Actor,
    requestId: number,
    dto: CreateRecoveryMessageDto,
  ) {
    if (
      typeof dto.body !== 'string' ||
      !dto.body.trim() ||
      dto.body.length > 2000
    )
      throw new BadRequestException(
        'Escribe un mensaje de 1 a 2000 caracteres',
      );
    const body = dto.body.trim();
    const { message, recipientId } = await this.withRequestWrite(
      actor,
      requestId,
      async (tx, req) => {
        // withRequestWrite has revalidated the actor and holds the school lock.
        await requireFreeMessaging(tx, this.getActorInstitutionId(actor));
        const saved = await tx.recoveryMessage.create({
          data: { requestId, authorId: actor.userId, body },
          include: {
            author: {
              select: { id: true, nombres: true, apellidos: true, role: true },
            },
          },
        });
        return {
          message: saved,
          recipientId:
            actor.userId === req.studentId ? req.teacherId : req.studentId,
        };
      },
    );
    // Keep private academic conversation content out of push notifications.
    const bodyShort = 'Tienes un mensaje nuevo. Abre REC para consultarlo.';
    await this.notify(
      recipientId,
      this.getActorInstitutionId(actor),
      '💬 Nuevo mensaje en recuperación',
      bodyShort,
      'MESSAGE',
    );

    return message;
  }

  async statsByGroup(actor: Actor, groupId: number) {
    await this.ensureGroupViewAccess(actor, groupId);

    const where = {
      ...recoveryRequestTenantWhere(this.getActorInstitutionId(actor)),
      groupId,
      ...(actor.role === UserRole.PROFESOR ? { teacherId: actor.userId } : {}),
    };

    return { groupId, ...(await this.summarizeRequests(where)) };
  }

  async dashboardSummary(actor: Actor) {
    if (actor.role !== UserRole.PROFESOR && actor.role !== UserRole.ESTUDIANTE)
      throw new ForbiddenException('Solo docentes y estudiantes');
    const school = this.getActorInstitutionId(actor);
    const own =
      actor.role === UserRole.PROFESOR
        ? { teacherId: actor.userId }
        : { studentId: actor.userId };
    // Consistent snapshot across historical totals, window and current queue.
    return this.prisma.$transaction(
      async (tx) => {
        const window = await activeRecoveryWindow(tx, school);
        const history = await this.summarizeRequests(
          { ...recoveryRequestTenantWhere(school), ...own },
          tx,
        );
        const current = window
          ? await currentRecoveryPendingPreview(tx, school, actor, window.id)
          : { currentPending: 0, pendingPreview: [] };
        return {
          history,
          ...current,
          historicalPending:
            (history.statusBreakdown.PENDING ?? 0) - current.currentPending,
          window: {
            academicPeriodId: window?.id ?? null,
            active: !!(
              window?.startAt &&
              window.endAt &&
              isRecoveryWindowActive(window.startAt, window.endAt)
            ),
            startAt: window?.startAt ?? null,
            endAt: window?.endAt ?? null,
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async statsAssigned(actor: Actor) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('Solo docentes');
    return this.summarizeRequests({
      ...recoveryRequestTenantWhere(this.getActorInstitutionId(actor)),
      teacherId: actor.userId,
    });
  }

  private async summarizeRequests(
    where: Prisma.RecoveryRequestWhereInput,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const byStatus = await db.recoveryRequest.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    });
    const total = byStatus.reduce((sum, item) => sum + item._count._all, 0);
    const approvedOrCompleted = byStatus
      .filter(
        (item) =>
          item.status === RecoveryRequestStatus.APPROVED ||
          item.status === RecoveryRequestStatus.COMPLETED,
      )
      .reduce((sum, item) => sum + item._count._all, 0);

    const statusBreakdown = byStatus.reduce<Record<string, number>>(
      (acc, item) => {
        acc[item.status] = item._count._all;
        return acc;
      },
      {},
    );

    return {
      total,
      statusBreakdown,
      approvalRate:
        total === 0
          ? 0
          : Number(((approvedOrCompleted / total) * 100).toFixed(2)),
    };
  }

  async statsByStudent(actor: Actor, studentId: number) {
    if (actor.role === UserRole.ESTUDIANTE && actor.userId !== studentId) {
      throw new ForbiddenException('No autorizado');
    }

    const where: Prisma.RecoveryRequestWhereInput = {
      ...recoveryRequestTenantWhere(this.getActorInstitutionId(actor)),
      studentId,
      ...(actor.role === UserRole.PROFESOR ? { teacherId: actor.userId } : {}),
    };

    const [byStatus, avgFinalScore] = await Promise.all([
      this.prisma.recoveryRequest.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
      this.prisma.recoveryRequest.aggregate({
        where: { ...where, finalScore: { not: null } },
        _avg: { finalScore: true },
      }),
    ]);
    const total = byStatus.reduce((sum, item) => sum + item._count._all, 0);
    if (
      (actor.role === UserRole.PROFESOR ||
        actor.role === UserRole.SECRETARIA) &&
      total === 0
    ) {
      throw new ForbiddenException('No autorizado');
    }

    const statusBreakdown = byStatus.reduce<Record<string, number>>(
      (acc, item) => {
        acc[item.status] = item._count._all;
        return acc;
      },
      {},
    );

    return {
      studentId,
      total,
      statusBreakdown,
      avgFinalScore: avgFinalScore._avg.finalScore ?? null,
    };
  }
}
