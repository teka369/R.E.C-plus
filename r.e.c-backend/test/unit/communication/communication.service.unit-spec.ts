import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommunicationService } from '../../../src/communication/communication.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';
import * as academicLocks from '../../../src/common/academic-offering-write';
import type { Actor } from '../../../src/common/tenant';

describe('CommunicationService (unit)', () => {
  const prisma = {
    feedback: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    feedbackStrength: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    feedbackImprovement: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    institution: { findFirst: jest.fn() },
    group: { findFirst: jest.fn() },
    user: { findFirst: jest.fn(), findUnique: jest.fn() },
    studentGroup: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    message: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    notification: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
  };

  const appGatewayService = {
    emitToUser: jest.fn(),
    emitToTenant: jest.fn(),
  };

  const usersService = {
    getPushTokensByUser: jest.fn().mockResolvedValue([]),
  };

  const firebaseAdmin = {
    sendToTokens: jest.fn().mockResolvedValue(undefined),
  };

  let service: CommunicationService;

  const profesorActor: Actor = {
    userId: 5,
    role: UserRole.PROFESOR,
    institutionId: 100,
  };

  const secretariaActor: Actor = {
    userId: 1,
    role: UserRole.SECRETARIA,
    institutionId: 100,
  };

  const estudianteActor: Actor = {
    userId: 20,
    role: UserRole.ESTUDIANTE,
    institutionId: 100,
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const superAdminActor: Actor = {
    userId: 99,
    role: UserRole.SUPER_ADMIN,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.feedback.findFirst.mockReset().mockResolvedValue(null);
    prisma.feedback.update.mockReset();
    prisma.feedbackStrength.deleteMany.mockReset();
    prisma.feedbackStrength.createMany.mockReset();
    prisma.feedbackImprovement.deleteMany.mockReset();
    prisma.feedbackImprovement.createMany.mockReset();
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
    );
    service = new CommunicationService(
      prisma as never,
      appGatewayService as never,
      usersService as never,
      firebaseAdmin as never,
    );
  });

  // ─── Feedback ─────────────────────────────────────────────────────────

  describe('createFeedback', () => {
    it('crea feedback como profesor con asignación válida', async () => {
      prisma.$queryRaw.mockResolvedValue([{ allowed: true }]);
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.user.findFirst.mockResolvedValue({
        id: 20,
        institutionId: 100,
      });
      prisma.studentGroup.findFirst.mockResolvedValue({ id: 100 });
      prisma.feedback.create.mockResolvedValue({
        id: 1,
        teacherId: 5,
        studentId: 20,
      });

      const result = await service.createFeedback(
        {
          groupId: 10,
          studentId: 20,
          title: 'Buen desempeño',
          content: 'Excelente trabajo',
        },
        profesorActor,
      );

      expect(result.id).toBe(1);
    });

    it('rechaza si el actor no es PROFESOR', async () => {
      await expect(
        service.createFeedback(
          { groupId: 10, studentId: 20, title: 'T', content: 'C' },
          secretariaActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza si el profesor no tiene asignación al grupo', async () => {
      prisma.$queryRaw.mockResolvedValue([{ allowed: false }]);

      await expect(
        service.createFeedback(
          { groupId: 10, studentId: 20, title: 'T', content: 'C' },
          profesorActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza si el estudiante no pertenece a la institución', async () => {
      prisma.$queryRaw.mockResolvedValue([{ allowed: true }]);
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.createFeedback(
          { groupId: 10, studentId: 999, title: 'T', content: 'C' },
          profesorActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza si el estudiante no está activo en el grupo', async () => {
      prisma.$queryRaw.mockResolvedValue([{ allowed: true }]);
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.user.findFirst.mockResolvedValue({
        id: 20,
        institutionId: 100,
      });
      prisma.studentGroup.findFirst.mockResolvedValue(null);

      await expect(
        service.createFeedback(
          { groupId: 10, studentId: 20, title: 'T', content: 'C' },
          profesorActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateFeedback', () => {
    const current = {
      id: 1,
      groupId: 10,
      subjectId: 1,
      studentId: 20,
      teacherId: 5,
      title: 'Before',
      group: { institutionId: 100 },
    };
    const coherentWhere = {
      group: { institutionId: 100, grade: { institutionId: 100 } },
      student: { institutionId: 100 },
      teacher: { institutionId: 100 },
      OR: [{ subjectId: null }, { subject: { institutionId: 100 } }],
    };
    function mockAcademicLocks() {
      prisma.$queryRaw.mockImplementation((parts: TemplateStringsArray) => {
        const sql = parts.join('');
        if (sql.includes('FROM "User"') && sql.includes('FOR NO KEY UPDATE'))
          return [
            {
              id: 5,
              role: 'PROFESOR',
              institutionId: 100,
              deletedAt: null,
              authVersion: 0,
            },
            {
              id: 20,
              role: 'ESTUDIANTE',
              institutionId: 100,
              deletedAt: null,
              authVersion: 0,
            },
          ];
        if (sql.includes('FROM "Institution"'))
          return [{ id: 100, activa: true, deletedAt: null, authVersion: 0 }];
        return [{ allowed: true }];
      });
    }

    it.each(['child', 'root'] as const)(
      'rolls both collections back on a %s write failure without notification',
      async (failure) => {
        mockAcademicLocks();
        prisma.feedback.findUnique.mockResolvedValue(current);
        prisma.feedback.findFirst.mockResolvedValue(current);
        let strengths = ['Old strength'];
        let improvements = ['Old improvement'];
        prisma.$transaction.mockImplementation(async (callback) => {
          const previousStrengths = [...strengths];
          const previousImprovements = [...improvements];
          try {
            return await callback(prisma);
          } catch (error) {
            strengths = previousStrengths;
            improvements = previousImprovements;
            throw error;
          }
        });
        prisma.feedbackStrength.deleteMany.mockImplementation(() => {
          strengths = [];
          return { count: 1 };
        });
        prisma.feedbackStrength.createMany.mockImplementation(() => {
          strengths = ['New strength'];
          return { count: 1 };
        });
        prisma.feedbackImprovement.deleteMany.mockImplementation(() => {
          improvements = [];
          return { count: 1 };
        });
        prisma.feedbackImprovement.createMany.mockImplementation(() => {
          if (failure === 'child') throw new Error('Synthetic child failure');
          improvements = ['New improvement'];
          return { count: 1 };
        });
        prisma.feedback.update.mockRejectedValue(
          new Error('Synthetic root failure'),
        );
        await expect(
          service.updateFeedback(
            1,
            {
              strengths: { items: ['New strength'] },
              improvements: { items: ['New improvement'] },
              title: 'New title',
            },
            profesorActor,
          ),
        ).rejects.toThrow(`Synthetic ${failure} failure`);
        expect(strengths).toEqual(['Old strength']);
        expect(improvements).toEqual(['Old improvement']);
        expect(prisma.notification.create).not.toHaveBeenCalled();
      },
    );

    it('rejects an incoherent observation before mutating child rows', async () => {
      mockAcademicLocks();
      prisma.feedback.findUnique.mockResolvedValue(current);
      prisma.feedback.findFirst.mockResolvedValue(null);
      prisma.feedback.update.mockResolvedValue(current);
      await expect(
        service.updateFeedback(1, { strengths: { items: [] } }, profesorActor),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.feedback.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ...coherentWhere, id: 1, teacherId: 5 },
          select: { studentId: true },
        }),
      );
      expect(prisma.feedbackStrength.deleteMany).not.toHaveBeenCalled();
      expect(prisma.feedbackImprovement.deleteMany).not.toHaveBeenCalled();
      expect(prisma.feedback.update).not.toHaveBeenCalled();
    });

    it('actualiza feedback del autor', async () => {
      mockAcademicLocks();
      prisma.feedback.findFirst.mockResolvedValue(current);
      prisma.feedback.update.mockResolvedValue({
        id: 1,
        title: 'Actualizado',
      });

      const result = await service.updateFeedback(
        1,
        { title: 'Actualizado' },
        profesorActor,
      );

      expect(result.title).toBe('Actualizado');
    });

    it('rechaza si el feedback no existe', async () => {
      prisma.feedback.findUnique.mockResolvedValue(null);

      await expect(
        service.updateFeedback(999, { title: 'X' }, profesorActor),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza si el feedback es de otra institución', async () => {
      prisma.feedback.findUnique.mockResolvedValue({
        id: 1,
        teacherId: 5,
        group: { institutionId: 200 },
      });

      await expect(
        service.updateFeedback(1, { title: 'X' }, profesorActor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza si el actor no es el autor', async () => {
      prisma.feedback.findUnique.mockResolvedValue({
        id: 1,
        teacherId: 999,
        group: { institutionId: 100 },
      });

      await expect(
        service.updateFeedback(1, { title: 'X' }, profesorActor),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('deleteFeedback', () => {
    it('elimina feedback del autor', async () => {
      prisma.$queryRaw.mockResolvedValue([{ allowed: true }]);
      prisma.feedback.findUnique.mockResolvedValue({
        id: 1,
        groupId: 10,
        subjectId: 1,
        teacherId: 5,
        group: { institutionId: 100 },
      });
      prisma.feedback.delete.mockResolvedValue({ id: 1 });

      const result = await service.deleteFeedback(1, profesorActor);

      expect(result).toEqual({ deleted: true });
    });

    it('rechaza si no existe', async () => {
      prisma.feedback.findUnique.mockResolvedValue(null);

      await expect(service.deleteFeedback(999, profesorActor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rechaza profesor que no es autor ni admin', async () => {
      prisma.feedback.findUnique.mockResolvedValue({
        id: 1,
        teacherId: 999,
        group: { institutionId: 100 },
      });

      await expect(service.deleteFeedback(1, profesorActor)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('feedback tenant scope', () => {
    const scope = {
      group: { institutionId: 100, grade: { institutionId: 100 } },
      student: { institutionId: 100 },
      teacher: { institutionId: 100 },
      OR: [{ subjectId: null }, { subject: { institutionId: 100 } }],
    };

    it.each([
      ['group', secretariaActor],
      ['group', profesorActor],
      ['student', secretariaActor],
      ['student', estudianteActor],
      ['student', profesorActor],
    ] as const)(
      'uses the same coherent institutional scope for %s rows and totals (%j)',
      async (kind, actor) => {
        prisma.feedback.findMany.mockResolvedValue([]);
        prisma.feedback.count.mockResolvedValue(0);
        prisma.studentGroup.findMany.mockResolvedValue([{ groupId: 10 }]);
        prisma.$queryRaw.mockResolvedValue([
          { allowed: true, groupId: 10, subjectId: 3 },
        ]);
        const result =
          kind === 'group'
            ? await service.listFeedbackByGroup(10, actor, {
                page: 2,
                limit: 3,
              })
            : await service.listFeedbackByStudent(20, actor, {
                page: 2,
                limit: 3,
              });
        const where = {
          ...scope,
          ...(kind === 'group' ? { groupId: 10 } : { studentId: 20 }),
          ...(kind === 'student' && actor.role === UserRole.PROFESOR
            ? { groupId: { in: [10] } }
            : {}),
        };
        expect(result.meta).toEqual({
          total: 0,
          page: 2,
          limit: 3,
          totalPages: 0,
        });
        expect(prisma.feedback.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where, skip: 3, take: 3 }),
        );
        expect(prisma.feedback.count).toHaveBeenCalledWith({ where });
        expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
          isolationLevel: 'RepeatableRead',
        });
      },
    );
  });

  describe('listFeedbackByGroup', () => {
    it('SECRETARIA puede listar feedback del grupo', async () => {
      prisma.feedback.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.feedback.count.mockResolvedValue(1);

      const result = await service.listFeedbackByGroup(10, secretariaActor);

      expect(result.data).toHaveLength(1);
    });

    it('PROFESOR con asignación puede listar', async () => {
      prisma.$queryRaw.mockResolvedValue([{ allowed: true }]);
      prisma.feedback.findMany.mockResolvedValue([]);
      prisma.feedback.count.mockResolvedValue(0);

      const result = await service.listFeedbackByGroup(10, profesorActor);

      expect(result.data).toHaveLength(0);
    });

    it('PROFESOR sin asignación recibe ForbiddenException', async () => {
      prisma.$queryRaw.mockResolvedValue([{ allowed: false }]);

      await expect(
        service.listFeedbackByGroup(10, profesorActor),
      ).rejects.toThrow(ForbiddenException);
    });

    it('ESTUDIANTE recibe ForbiddenException', async () => {
      await expect(
        service.listFeedbackByGroup(10, estudianteActor),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── Mensajes ─────────────────────────────────────────────────────────

  describe('sendMessage', () => {
    beforeEach(() => {
      prisma.institution.findFirst
        .mockReset()
        .mockResolvedValue({ freeMessagingEnabled: true });
      jest.spyOn(academicLocks, 'lockAcademicRecoveryActor').mockResolvedValue({
        school: 100,
        users: [{ id: 20, institutionId: 100, deletedAt: null }] as never,
      });
    });
    afterEach(() => jest.restoreAllMocks());

    it('mensajería libre cerrada: no persiste ni notifica', async () => {
      prisma.institution.findFirst.mockResolvedValue({
        freeMessagingEnabled: false,
      });
      prisma.user.findUnique.mockResolvedValue({ id: 20, institutionId: 100 });
      prisma.message.create.mockResolvedValue({ id: 1 });
      await expect(
        service.sendMessage(
          { recipientId: 20, content: 'Mensaje' },
          profesorActor,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.message.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('revalida la política bajo el bloqueo aunque el preflight fuera positivo', async () => {
      prisma.institution.findFirst
        .mockResolvedValueOnce({ freeMessagingEnabled: true })
        .mockResolvedValueOnce({ freeMessagingEnabled: false });
      prisma.user.findUnique.mockResolvedValue({ id: 20, institutionId: 100 });
      await expect(
        service.sendMessage(
          { recipientId: 20, content: 'Mensaje' },
          profesorActor,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.message.create).not.toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('capability no permite una institución inexistente o archivada', async () => {
      prisma.institution.findFirst.mockResolvedValue(null);
      await expect(service.messagingCapability(profesorActor)).resolves.toEqual(
        { freeMessagingEnabled: false },
      );
      expect(prisma.institution.findFirst).toHaveBeenCalledWith({
        where: { id: 100, activa: true, deletedAt: null },
        select: { freeMessagingEnabled: true },
      });
    });

    it('envía mensaje a destinatario de la misma institución', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        institutionId: 100,
      });
      prisma.message.create.mockResolvedValue({
        id: 1,
        senderId: 5,
        recipientId: 20,
      });

      const result = await service.sendMessage(
        { recipientId: 20, content: 'Hola' },
        profesorActor,
      );

      expect(result.senderId).toBe(5);
    });

    it('rechaza si el destinatario no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.sendMessage(
          { recipientId: 999, content: 'Hola' },
          profesorActor,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza mensajería entre instituciones diferentes', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        institutionId: 200,
      });

      await expect(
        service.sendMessage(
          { recipientId: 20, content: 'Hola' },
          profesorActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('inbox', () => {
    it('retorna mensajes recibidos paginados', async () => {
      prisma.message.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.message.count.mockResolvedValue(1);

      const result = await service.inbox(profesorActor);

      expect(result.data).toHaveLength(1);
    });
  });

  describe('sent', () => {
    it('retorna mensajes enviados paginados', async () => {
      prisma.message.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.message.count.mockResolvedValue(1);

      const result = await service.sent(profesorActor);

      expect(result.data).toHaveLength(1);
    });
  });

  describe('markMessageRead', () => {
    it('marca mensaje como leído por el destinatario', async () => {
      prisma.message.findUnique.mockResolvedValue({
        id: 1,
        recipientId: 5,
      });
      prisma.message.update.mockResolvedValue({ id: 1, readAt: new Date() });

      const result = await service.markMessageRead(1, profesorActor);

      expect(result.readAt).toBeDefined();
    });

    it('rechaza si el mensaje no existe', async () => {
      prisma.message.findUnique.mockResolvedValue(null);

      await expect(service.markMessageRead(999, profesorActor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rechaza si el actor no es el destinatario', async () => {
      prisma.message.findUnique.mockResolvedValue({
        id: 1,
        recipientId: 999,
      });

      await expect(service.markMessageRead(1, profesorActor)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  // ─── Notificaciones ───────────────────────────────────────────────────

  describe('createNotification', () => {
    it('SECRETARIA crea notificación', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        institutionId: 100,
      });
      prisma.notification.create.mockResolvedValue({
        id: 1,
        userId: 20,
        title: 'Aviso',
      });

      const result = await service.createNotification(
        { userId: 20, title: 'Aviso', body: 'Cuerpo' },
        secretariaActor,
      );

      expect(result.title).toBe('Aviso');
    });

    it('rechaza si el actor no es SECRETARIA', async () => {
      await expect(
        service.createNotification(
          { userId: 20, title: 'X', body: 'Y' },
          profesorActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza si el usuario destino no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.createNotification(
          { userId: 999, title: 'X', body: 'Y' },
          secretariaActor,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza notificación cross-tenant', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        institutionId: 200,
      });

      await expect(
        service.createNotification(
          { userId: 20, title: 'X', body: 'Y' },
          secretariaActor,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('listNotifications', () => {
    it('retorna notificaciones paginadas', async () => {
      prisma.notification.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.notification.count.mockResolvedValue(1);

      const result = await service.listNotifications(profesorActor);

      expect(result.data).toHaveLength(1);
    });
  });

  describe('markNotificationRead', () => {
    it('marca notificación como leída', async () => {
      prisma.notification.findUnique.mockResolvedValue({
        id: 1,
        userId: 5,
      });
      prisma.notification.update.mockResolvedValue({
        id: 1,
        readAt: new Date(),
      });

      const result = await service.markNotificationRead(1, profesorActor);

      expect(result.readAt).toBeDefined();
    });

    it('rechaza si la notificación no existe', async () => {
      prisma.notification.findUnique.mockResolvedValue(null);

      await expect(
        service.markNotificationRead(999, profesorActor),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza si el actor no es el dueño', async () => {
      prisma.notification.findUnique.mockResolvedValue({
        id: 1,
        userId: 999,
      });

      await expect(
        service.markNotificationRead(1, profesorActor),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('listFeedbackByStudent', () => {
    it('SECRETARIA puede listar feedback por estudiante', async () => {
      prisma.feedback.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.feedback.count.mockResolvedValue(1);

      const result = await service.listFeedbackByStudent(20, secretariaActor);

      expect(result.data).toHaveLength(1);
    });

    it('El propio estudiante puede ver su feedback', async () => {
      prisma.feedback.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.feedback.count.mockResolvedValue(1);

      const result = await service.listFeedbackByStudent(20, estudianteActor);

      expect(result.data).toHaveLength(1);
    });
  });
});
