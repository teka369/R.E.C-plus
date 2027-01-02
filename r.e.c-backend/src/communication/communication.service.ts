import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  FeedbackEstado as PrismaFeedbackEstado,
  FeedbackTipo as PrismaFeedbackTipo,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFeedbackDto, UpdateFeedbackDto } from './dto/feedback.dto';
import { SendMessageDto } from './dto/message.dto';
import { CreateNotificationDto } from './dto/notification.dto';
import { ActivityFeedItemDto } from './dto/activity-feed-item.dto';
import { UserRole } from '../users/dto/user-role.enum';
import { Actor } from '../common/tenant';
import { TenantScopedService } from '../common/tenant-scoped.service';
import { AppGatewayService } from '../gateway/app-gateway.service';
import {
  PaginationQuery,
  paginateParams,
  buildPaginatedResult,
  PaginatedResult,
} from '../common/dto/pagination.dto';
import { FirebaseAdminService } from '../services/firebase-admin.service';
import { UsersService } from '../users/users.service';
import { currentEnrollment } from '../common/current-enrollment';
import { feedbackTenantWhere } from '../common/feedback-tenant-scope';
import {
  lockAcademicStaff,
  lockAcademicRecoveryActor,
} from '../common/academic-offering-write';
import {
  readFreeMessagingEnabled,
  requireFreeMessaging,
} from '../common/free-messaging-policy';
import {
  hasTeacherCurriculum,
  readTeacherCurriculum,
  teacherCurriculumScope,
} from '../common/teacher-curriculum';

@Injectable()
export class CommunicationService extends TenantScopedService {
  constructor(
    private prisma: PrismaService,
    private readonly appGatewayService: AppGatewayService,
    private readonly usersService: UsersService,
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
      await this.pushToUser(userId, title, body, type);
    } catch {
      /* best-effort */
    }
  }

  private async pushToUser(
    userId: number,
    title: string,
    body: string,
    type: string,
  ) {
    try {
      const tokens = await this.usersService.getPushTokensByUser(userId);
      await this.firebaseAdmin.sendToTokens(tokens, title, body, { type });
    } catch {
      /* best-effort */
    }
  }

  // Feedback
  async createFeedback(dto: CreateFeedbackDto, actor: Actor) {
    if (actor.role !== UserRole.PROFESOR) {
      throw new ForbiddenException('Solo profesores pueden crear feedback');
    }
    const assignment = await hasTeacherCurriculum(
      this.prisma,
      this.getActorInstitutionId(actor),
      actor.userId,
      { groupId: dto.groupId, subjectId: dto.subjectId },
    );
    if (!assignment) {
      throw new ForbiddenException(
        'No puede crear feedback para este grupo/materia',
      );
    }

    // Validación cross-tenant: verificar que grupo pertenece a la institución del actor
    const group = await this.prisma.group.findFirst({
      where: {
        id: dto.groupId,
        institutionId: this.getActorInstitutionId(actor),
      },
      select: { id: true, institutionId: true },
    });
    if (!group) {
      throw new ForbiddenException('El grupo no pertenece a su institución');
    }

    const student = await this.prisma.user.findFirst({
      where: {
        id: dto.studentId,
        institutionId: this.getActorInstitutionId(actor),
        role: UserRole.ESTUDIANTE,
      },
      select: { id: true, institutionId: true },
    });
    if (!student) {
      throw new ForbiddenException(
        'El estudiante no pertenece a su institución',
      );
    }

    // Defensa en profundidad: verificar consistencia tenant grupo-estudiante
    if (group.institutionId !== student.institutionId) {
      throw new ForbiddenException(
        'Inconsistencia detectada: grupo y estudiante no pertenecen a la misma institución',
      );
    }

    const enrollment = await this.prisma.studentGroup.findFirst({
      where: {
        studentId: dto.studentId,
        groupId: dto.groupId,
        ...currentEnrollment(group.institutionId),
      },
      select: { id: true },
    });
    if (!enrollment) {
      throw new ForbiddenException('El estudiante no está activo en ese grupo');
    }

    const feedback = await this.prisma.feedback.create({
      data: {
        teacherId: actor.userId,
        studentId: dto.studentId,
        groupId: dto.groupId,
        subjectId: dto.subjectId ?? null,
        title: dto.title,
        content: dto.content,
        tipo: (dto.tipo ??
          PrismaFeedbackTipo.INFORMATIVA) as PrismaFeedbackTipo,
        estado: (dto.estado ??
          PrismaFeedbackEstado.PENDIENTE) as PrismaFeedbackEstado,
        feedbackStrengths: dto.strengths?.items?.length
          ? {
              create: dto.strengths.items.map((texto, i) => ({
                texto,
                orden: i,
              })),
            }
          : undefined,
        feedbackImprovements: dto.improvements?.items?.length
          ? {
              create: dto.improvements.items.map((texto, i) => ({
                texto,
                orden: i,
              })),
            }
          : undefined,
      },
      include: {
        feedbackStrengths: { orderBy: { orden: 'asc' } },
        feedbackImprovements: { orderBy: { orden: 'asc' } },
      },
    });
    await this.notify(
      dto.studentId,
      '⭐ Nuevo feedback de tu profesor',
      `Tu profesor dejó feedback: "${dto.title}".`,
      'FEEDBACK',
    );
    return {
      ...feedback,
      strengths: {
        items: (feedback.feedbackStrengths ?? []).map((x) => x.texto),
      },
      improvements: {
        items: (feedback.feedbackImprovements ?? []).map((x) => x.texto),
      },
    };
  }

  async updateFeedback(
    feedbackId: number,
    dto: UpdateFeedbackDto,
    actor: Actor,
  ) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('Solo el autor puede editar este feedback');
    const school = this.getActorInstitutionId(actor);
    const { existing, updated } = await this.prisma.$transaction(
      async (tx) => {
        const scope = {
          ...feedbackTenantWhere(school),
          id: feedbackId,
          teacherId: actor.userId,
        };
        // Resolve only the authorized participant ID before acquiring the
        // shared academic/identity locks in their established order.
        const target = await tx.feedback.findFirst({
          where: scope,
          select: { studentId: true },
        });
        if (!target) {
          const found = await tx.feedback.findUnique({
            where: { id: feedbackId },
            select: { id: true },
          });
          if (!found) throw new NotFoundException('Feedback no encontrado');
          throw new ForbiddenException(
            'Solo el autor de la institución puede editar este feedback',
          );
        }
        await lockAcademicStaff(tx, actor, [target.studentId]);
        const where = { ...scope, studentId: target.studentId };
        // ReadCommitted refreshes the boundary after any lock wait.
        const existing = await tx.feedback.findFirst({
          where,
          select: {
            studentId: true,
            groupId: true,
            subjectId: true,
            title: true,
          },
        });
        if (
          !existing ||
          !(await hasTeacherCurriculum(tx, school, actor.userId, {
            groupId: existing.groupId,
            subjectId: existing.subjectId ?? undefined,
          }))
        )
          throw new ForbiddenException(
            'Ya no está asignado al currículo vigente de este feedback',
          );
        if (dto.strengths !== undefined) {
          await tx.feedbackStrength.deleteMany({ where: { feedbackId } });
          if (dto.strengths.items.length > 0) {
            await tx.feedbackStrength.createMany({
              data: dto.strengths.items.map((texto, i) => ({
                feedbackId,
                texto,
                orden: i,
              })),
            });
          }
        }
        if (dto.improvements !== undefined) {
          await tx.feedbackImprovement.deleteMany({ where: { feedbackId } });
          if (dto.improvements.items.length > 0) {
            await tx.feedbackImprovement.createMany({
              data: dto.improvements.items.map((texto, i) => ({
                feedbackId,
                texto,
                orden: i,
              })),
            });
          }
        }
        const updated = await tx.feedback.update({
          where,
          data: {
            ...(dto.title !== undefined ? { title: dto.title } : {}),
            ...(dto.content !== undefined ? { content: dto.content } : {}),
            ...(dto.tipo !== undefined
              ? { tipo: dto.tipo as PrismaFeedbackTipo }
              : {}),
            ...(dto.estado !== undefined
              ? { estado: dto.estado as PrismaFeedbackEstado }
              : {}),
          },
          include: {
            feedbackStrengths: { orderBy: { orden: 'asc' } },
            feedbackImprovements: { orderBy: { orden: 'asc' } },
          },
        });
        return { existing, updated };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    // External delivery must never execute for a rolled-back edit.
    await this.notify(
      existing.studentId,
      '⭐ Feedback actualizado',
      `Tu profesor actualizó el feedback "${existing.title}".`,
      'FEEDBACK',
    );
    return {
      ...updated,
      strengths: {
        items: (updated.feedbackStrengths ?? []).map((x) => x.texto),
      },
      improvements: {
        items: (updated.feedbackImprovements ?? []).map((x) => x.texto),
      },
    };
  }

  async deleteFeedback(feedbackId: number, actor: Actor) {
    if (actor.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException(
        'El administrador de plataforma no gestiona observaciones individuales',
      );
    const existing = await this.prisma.feedback.findUnique({
      where: { id: feedbackId },
      include: { group: { select: { institutionId: true } } },
    });
    if (!existing) throw new NotFoundException('Feedback no encontrado');

    if (existing.group.institutionId !== this.getActorInstitutionId(actor)) {
      throw new ForbiddenException('Feedback fuera de su institucion');
    }

    if (actor.role === UserRole.PROFESOR) {
      if (
        existing.teacherId !== actor.userId ||
        !(await hasTeacherCurriculum(
          this.prisma,
          this.getActorInstitutionId(actor),
          actor.userId,
          {
            groupId: existing.groupId,
            subjectId: existing.subjectId ?? undefined,
          },
        ))
      )
        throw new ForbiddenException(
          'No autorizado para eliminar este feedback',
        );
    } else if (actor.role !== UserRole.SECRETARIA) {
      throw new ForbiddenException('No autorizado para eliminar este feedback');
    }
    await this.prisma.feedback.delete({ where: { id: feedbackId } });
    return { deleted: true };
  }

  /** The page and its total share one predicate and one read snapshot. */
  private async feedbackPageWithParts(
    db: Prisma.TransactionClient,
    where: Prisma.FeedbackWhereInput,
    pagination: PaginationQuery,
  ) {
    const { skip, take, page, limit } = paginateParams(pagination);
    const [data, total] = await Promise.all([
      db.feedback.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          feedbackStrengths: { orderBy: { orden: 'asc' } },
          feedbackImprovements: { orderBy: { orden: 'asc' } },
        },
        skip,
        take,
      }),
      db.feedback.count({ where }),
    ]);
    return buildPaginatedResult(
      data.map((fb) => ({
        ...fb,
        strengths: { items: (fb.feedbackStrengths ?? []).map((x) => x.texto) },
        improvements: {
          items: (fb.feedbackImprovements ?? []).map((x) => x.texto),
        },
      })),
      total,
      page,
      limit,
    );
  }

  async listFeedbackByGroup(
    groupId: number,
    actor: Actor,
    pagination: PaginationQuery = {},
  ) {
    if (actor.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException(
        'El administrador de plataforma no gestiona observaciones individuales',
      );
    if (actor.role !== UserRole.SECRETARIA && actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('No autorizado');
    const school = this.getActorInstitutionId(actor);
    return this.prisma.$transaction(
      async (tx) => {
        if (
          actor.role === UserRole.PROFESOR &&
          !(await hasTeacherCurriculum(tx, school, actor.userId, { groupId }))
        )
          throw new ForbiddenException('No enseña en este grupo');
        return this.feedbackPageWithParts(
          tx,
          { groupId, ...feedbackTenantWhere(school) },
          pagination,
        );
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async listFeedbackByStudent(
    studentId: number,
    actor: Actor,
    pagination: PaginationQuery = {},
  ) {
    if (actor.role === UserRole.SUPER_ADMIN)
      throw new ForbiddenException(
        'El administrador de plataforma no gestiona observaciones individuales',
      );
    const personalHistory =
      actor.role === UserRole.SECRETARIA ||
      (actor.role === UserRole.ESTUDIANTE && actor.userId === studentId);
    if (!personalHistory && actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('No autorizado');
    const school = this.getActorInstitutionId(actor);
    return this.prisma.$transaction(
      async (tx) => {
        const base = { studentId, ...feedbackTenantWhere(school) };
        if (personalHistory)
          return this.feedbackPageWithParts(tx, base, pagination);

        // Teachers can inspect another student's current assigned groups;
        // personal/secretarial history above is not restricted to enrollment.
        const { skip, take, page, limit } = paginateParams(pagination);
        const studentGroups = await tx.studentGroup.findMany({
          where: { studentId, ...currentEnrollment(school) },
          select: { groupId: true },
        });
        const groupIds = studentGroups.map((g) => g.groupId);
        if (groupIds.length === 0)
          return buildPaginatedResult([], 0, page, limit);
        const teacherGroups = await readTeacherCurriculum(
          tx,
          school,
          actor.userId,
          {
            groupIds,
          },
        );
        const allowedGroupIds = [
          ...new Set(teacherGroups.map((row) => row.groupId)),
        ];
        if (allowedGroupIds.length === 0)
          throw new ForbiddenException(
            'No autorizado para ver feedback de este estudiante',
          );
        const where = { ...base, groupId: { in: allowedGroupIds } };
        const [data, total] = await Promise.all([
          tx.feedback.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          }),
          tx.feedback.count({ where }),
        ]);
        return buildPaginatedResult(data, total, page, limit);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  // Mensajes
  async messagingCapability(actor: Actor) {
    return {
      freeMessagingEnabled: await readFreeMessagingEnabled(
        this.prisma,
        this.getActorInstitutionId(actor),
      ),
    };
  }

  async sendMessage(dto: SendMessageDto, actor: Actor) {
    const school = this.getActorInstitutionId(actor);
    // Closed schools do not inspect recipients. When enabled, scope the
    // related identity before acquiring locks, then revalidate under lock.
    await requireFreeMessaging(this.prisma, school);
    const recipient = await this.prisma.user.findUnique({
      where: { id: dto.recipientId },
      select: { id: true, institutionId: true },
    });
    if (!recipient) throw new NotFoundException('Destinatario no encontrado');
    if (recipient.institutionId !== school)
      throw new ForbiddenException(
        'No autorizado para mensajeria entre instituciones',
      );

    const message = await this.prisma.$transaction(
      async (tx) => {
        const { users } = await lockAcademicRecoveryActor(tx, actor, [
          recipient.id,
        ]);
        const target = users.find((u) => u.id === recipient.id);
        if (!target || target.deletedAt || target.institutionId !== school)
          throw new ForbiddenException(
            'Destinatario no disponible en su institución',
          );
        // FOR SHARE on the institution row is held through the insert.
        await requireFreeMessaging(tx, school);
        return tx.message.create({
          data: {
            senderId: actor.userId,
            recipientId: recipient.id,
            content: dto.content,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    await this.notify(
      recipient.id,
      '💬 Nuevo mensaje',
      'Tienes un nuevo mensaje en Recedu.',
      'MESSAGE',
    );
    return message;
  }

  async inbox(
    actor: Actor,
    pagination?: PaginationQuery,
  ): Promise<PaginatedResult<object>> {
    const where = {
      recipientId: actor.userId,
      recipient: { institutionId: this.getActorInstitutionId(actor) },
    };
    const { skip, take, page, limit } = paginateParams(pagination ?? {});
    const [data, total] = await Promise.all([
      this.prisma.message.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.message.count({ where }),
    ]);
    return buildPaginatedResult(data, total, page, limit);
  }

  async sent(
    actor: Actor,
    pagination?: PaginationQuery,
  ): Promise<PaginatedResult<object>> {
    const where = {
      senderId: actor.userId,
      sender: { institutionId: this.getActorInstitutionId(actor) },
    };
    const { skip, take, page, limit } = paginateParams(pagination ?? {});
    const [data, total] = await Promise.all([
      this.prisma.message.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.message.count({ where }),
    ]);
    return buildPaginatedResult(data, total, page, limit);
  }

  async markMessageRead(messageId: number, actor: Actor) {
    this.getActorInstitutionId(actor);
    const msg = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (!msg) throw new NotFoundException('Mensaje no encontrado');
    if (msg.recipientId !== actor.userId)
      throw new ForbiddenException(
        'Solo el destinatario puede marcar como leído',
      );
    return this.prisma.message.update({
      where: { id: messageId },
      data: { readAt: new Date() },
    });
  }

  // Notificaciones
  async getActivityFeed(
    actor: Actor,
    limit: number,
  ): Promise<ActivityFeedItemDto[]> {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException(
        'No autorizado para consultar la actividad institucional',
      );
    if (!Number.isInteger(limit) || limit < 1 || limit > 20)
      throw new BadRequestException('Límite de actividad inválido');
    const institutionId = this.getActorInstitutionId(actor);

    const [students, teacherAssignments, groups, recoveries] =
      await Promise.all([
        this.prisma.user.findMany({
          where: { institutionId, role: UserRole.ESTUDIANTE, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: limit,
          select: { id: true, nombres: true, apellidos: true, createdAt: true },
        }),
        this.prisma.$queryRaw<
          {
            teacherName: string;
            groupName: string;
            subjectName: string;
            createdAt: Date;
          }[]
        >`
          SELECT trim(concat_ws(' ',u.nombres,u.apellidos)) AS "teacherName",
                 g.nombre AS "groupName",s.nombre AS "subjectName",a."createdAt"
          ${teacherCurriculumScope(institutionId)}
          AND gs.id IS NOT NULL
          ORDER BY a."createdAt" DESC,a.id DESC LIMIT ${limit}
        `,
        this.prisma.group.findMany({
          where: { institutionId, grade: { institutionId } },
          orderBy: { createdAt: 'desc' },
          take: limit,
          select: { id: true, nombre: true, createdAt: true },
        }),
        this.prisma.recoveryRequest.findMany({
          where: {
            group: { institutionId, grade: { institutionId } },
            student: {
              institutionId,
              role: UserRole.ESTUDIANTE,
              deletedAt: null,
            },
            teacher: {
              institutionId,
              role: UserRole.PROFESOR,
              deletedAt: null,
            },
            subject: { institutionId, deletedAt: null },
          },
          orderBy: { requestedAt: 'desc' },
          take: limit,
          include: {
            student: { select: { nombres: true, apellidos: true } },
            subject: { select: { nombre: true } },
          },
        }),
      ]);

    const studentItems: ActivityFeedItemDto[] = students.map((student) => ({
      type: 'STUDENT_ENROLLED',
      description: `Cuenta de estudiante ${student.nombres} ${student.apellidos} registrada`,
      date: student.createdAt.toISOString(),
      href: '/secretaria/estudiantes',
    }));

    const teacherAssignmentItems: ActivityFeedItemDto[] =
      teacherAssignments.map((assignment) => ({
        type: 'TEACHER_ASSIGNED',
        description: `${assignment.teacherName} asignado a ${assignment.groupName} — ${assignment.subjectName}`,
        date: assignment.createdAt.toISOString(),
        href: '/secretaria/docentes',
      }));

    const groupItems: ActivityFeedItemDto[] = groups.map((group) => ({
      type: 'GROUP_CREATED',
      description: `Grupo ${group.nombre} creado`,
      date: group.createdAt.toISOString(),
      href: '/secretaria/academico?tab=resumen',
    }));

    const recoveryItems: ActivityFeedItemDto[] = recoveries.map((recovery) => ({
      type: 'RECOVERY_REQUESTED',
      description: `Recuperación de ${recovery.student.nombres} ${recovery.student.apellidos} en ${recovery.subject.nombre}`,
      date: recovery.requestedAt.toISOString(),
      href: '/secretaria/recuperaciones',
    }));

    return [
      ...studentItems,
      ...teacherAssignmentItems,
      ...groupItems,
      ...recoveryItems,
    ]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, limit);
  }

  async listNotifications(
    actor: Actor,
    pagination?: PaginationQuery,
  ): Promise<PaginatedResult<object>> {
    const where = {
      userId: actor.userId,
      ...(actor.role === UserRole.SUPER_ADMIN
        ? {}
        : { user: { institutionId: this.getActorInstitutionId(actor) } }),
    };
    const { skip, take, page, limit } = paginateParams(pagination ?? {});
    const [data, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
    ]);
    return buildPaginatedResult(data, total, page, limit);
  }

  async createNotification(dto: CreateNotificationDto, actor: Actor) {
    if (actor.role !== UserRole.SECRETARIA) {
      throw new ForbiddenException(
        'Solo SECRETARIA puede crear notificaciones',
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, institutionId: true },
    });
    if (!target) throw new NotFoundException('Usuario destino no encontrado');

    if (target.institutionId !== this.getActorInstitutionId(actor)) {
      throw new ForbiddenException(
        'No autorizado para crear notificaciones cruzadas',
      );
    }

    const saved = await this.prisma.notification.create({
      data: {
        userId: dto.userId,
        title: dto.title,
        body: dto.body,
        type: dto.type ?? undefined,
      },
    });
    if (saved.userId) {
      void this.appGatewayService.emitToUser(
        saved.userId,
        'notification:new',
        saved,
      );
    } else {
      void this.appGatewayService.emitToTenant(
        this.getActorInstitutionId(actor),
        'notification:new',
        saved,
      );
    }
    return saved;
  }

  async markNotificationRead(notificationId: number, actor: Actor) {
    const notif = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notif) throw new NotFoundException('Notificación no encontrada');
    if (notif.userId !== actor.userId)
      throw new ForbiddenException('No autorizado');
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }
}
