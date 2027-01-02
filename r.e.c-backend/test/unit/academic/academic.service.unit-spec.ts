import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AcademicService } from '../../../src/academic/academic.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';
import type { Actor } from '../../../src/common/tenant';

describe('AcademicService (unit)', () => {
  const prisma = {
    institutionGradingPolicy: { findUnique: jest.fn(), upsert: jest.fn() },
    grade: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    group: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    subject: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    groupSubject: {
      create: jest.fn(),
      findFirst: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    studentGroup: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
      createMany: jest.fn(),
    },
    user: { findUnique: jest.fn(), findFirst: jest.fn() },
    auditLog: { create: jest.fn(), createMany: jest.fn() },
    teacherAssignment: {
      create: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    teacherOfferingAssignment: {
      createManyAndReturn: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    academicPeriod: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      updateManyAndReturn: jest.fn(),
    },
    academicOffering: {
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    evaluationGrade: { findFirst: jest.fn() },
    academicEvaluation: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };

  const gateway = { emitToTenant: jest.fn(), emitToUser: jest.fn() };
  const firebase = { sendToTokens: jest.fn() };

  let service: AcademicService;

  const secretariaActor: Actor = {
    userId: 1,
    role: UserRole.SECRETARIA,
    institutionId: 100,
  };

  const superAdminActor: Actor = {
    userId: 99,
    role: UserRole.SUPER_ADMIN,
    institutionId: null,
  };

  const profesorActor: Actor = {
    userId: 5,
    role: UserRole.PROFESOR,
    institutionId: 100,
  };

  const estudianteActor: Actor = {
    userId: 20,
    role: UserRole.ESTUDIANTE,
    institutionId: 100,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.studentGroup.updateMany.mockResolvedValue({ count: 0 });
    service = new AcademicService(
      prisma as never,
      gateway as never,
      firebase as never,
    );
  });

  describe('grading policy integrity', () => {
    it.each([
      { COGNITIVE: -10, PROCEDURAL: 110 },
      {
        COGNITIVE: 30,
        PROCEDURAL: 30,
        ATTITUDINAL: 30,
        SELF_EVAL: 5,
        CO_EVAL: 4.7,
      },
      { COGNITIVE: 60, UNKNOWN: 40 },
      { COGNITIVE: 100, PROCEDURAL: '0' },
      { COGNITIVE: 100, PROCEDURAL: false },
      { COGNITIVE: 100, PROCEDURAL: null },
      { COGNITIVE: Infinity, PROCEDURAL: -Infinity },
      null,
    ])(
      'rejects an invalid competency configuration before persisting (%j)',
      async (competencyWeights) => {
        prisma.institutionGradingPolicy.upsert.mockResolvedValue({ id: 1 });
        await expect(
          service.updateGradingPolicy(secretariaActor, {
            gradingMode: 'COMPETENCY',
            competencyWeights: competencyWeights as never,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.institutionGradingPolicy.upsert).not.toHaveBeenCalled();
      },
    );

    it('accepts a valid fractional partial map, canonicalizes missing keys to zero, and audits the write', async () => {
      mockEnrollmentTransaction();
      prisma.academicPeriod.findMany.mockResolvedValue([]);
      prisma.institutionGradingPolicy.findUnique.mockResolvedValue(null);
      const weights = {
        COGNITIVE: 60.1,
        PROCEDURAL: 39.9,
        ATTITUDINAL: 0,
        SELF_EVAL: 0,
        CO_EVAL: 0,
      };
      prisma.institutionGradingPolicy.upsert.mockResolvedValue({
        id: 7,
        gradingMode: 'COMPETENCY',
        competencyWeights: weights,
      });
      await service.updateGradingPolicy(secretariaActor, {
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: 60.1, PROCEDURAL: 39.9 },
      });
      expect(prisma.institutionGradingPolicy.upsert).toHaveBeenCalledWith({
        where: { institutionId: 100 },
        create: {
          institutionId: 100,
          gradingMode: 'COMPETENCY',
          competencyWeights: weights,
        },
        update: { gradingMode: 'COMPETENCY', competencyWeights: weights },
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 1,
            institutionId: 100,
            action: 'CREATE',
            tableName: 'InstitutionGradingPolicy',
            recordId: '7',
          }),
        }),
      );
    });

    it('does not rewrite a valid legacy partial map for a semantically unchanged configuration', async () => {
      mockEnrollmentTransaction();
      const previous = {
        id: 7,
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: 100 },
      };
      prisma.institutionGradingPolicy.findUnique.mockResolvedValue(previous);
      expect(
        await service.updateGradingPolicy(secretariaActor, {
          gradingMode: 'COMPETENCY',
          competencyWeights: { COGNITIVE: 100, PROCEDURAL: 0 },
        }),
      ).toEqual(previous);
      expect(prisma.institutionGradingPolicy.upsert).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
      expect(await service.getGradingPolicy(secretariaActor)).toEqual({
        gradingMode: 'COMPETENCY',
        competencyWeights: {
          COGNITIVE: 100,
          PROCEDURAL: 0,
          ATTITUDINAL: 0,
          SELF_EVAL: 0,
          CO_EVAL: 0,
        },
      });
    });

    it('allows configuration inspection but blocks activation of invalid historical weights without repair', async () => {
      mockEnrollmentTransaction();
      const previous = {
        id: 7,
        gradingMode: 'SIMPLE',
        competencyWeights: { COGNITIVE: -10, PROCEDURAL: 110 },
      };
      prisma.institutionGradingPolicy.findUnique.mockResolvedValue(previous);
      expect(await service.getGradingPolicy(secretariaActor)).toEqual({
        gradingMode: 'SIMPLE',
        competencyWeights: previous.competencyWeights,
      });
      await expect(
        service.updateGradingPolicy(secretariaActor, {
          gradingMode: 'COMPETENCY',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.institutionGradingPolicy.upsert).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });
  });

  function mockEnrollmentTransaction() {
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.$queryRaw.mockImplementation(
      async (strings: TemplateStringsArray) => {
        if (strings.join('').includes('"Institution"'))
          return [{ id: 100, activa: true, authVersion: 0, deletedAt: null }];
        const student = await prisma.user.findUnique.mock.results.at(-1)?.value;
        return [
          {
            id: 1,
            role: UserRole.SECRETARIA,
            institutionId: 100,
            authVersion: 0,
            deletedAt: null,
          },
          {
            id: 99,
            role: UserRole.SUPER_ADMIN,
            institutionId: null,
            authVersion: 0,
            deletedAt: null,
          },
          ...(student ? [student] : []),
        ];
      },
    );
    prisma.studentGroup.findMany.mockResolvedValue([]);
    prisma.studentGroup.findFirst.mockResolvedValue(null);
    prisma.auditLog.create.mockResolvedValue({});
  }

  function mockEvaluationTransaction(periods = [{ id: 5 }]) {
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.$queryRaw.mockReset();
    prisma.$queryRaw.mockImplementation((strings: TemplateStringsArray) => {
      const sql = strings.join('');
      if (sql.includes('"User"'))
        return Promise.resolve([
          {
            id: 1,
            role: UserRole.SECRETARIA,
            institutionId: 100,
            authVersion: 0,
            deletedAt: null,
          },
        ]);
      if (sql.includes('"Institution"'))
        return Promise.resolve([
          { id: 100, activa: true, authVersion: 0, deletedAt: null },
        ]);
      if (sql.includes('"Group"'))
        return Promise.resolve([{ id: 10, directorId: null }]);
      if (sql.includes('"AcademicPeriod"')) return Promise.resolve(periods);
      if (sql.includes('"GroupSubject"')) return Promise.resolve([{ id: 50 }]);
      if (sql.includes('"AcademicOffering"'))
        return Promise.resolve([{ id: 100 }]);
      throw new Error('Unexpected transaction query');
    });
    prisma.academicOffering.findFirst.mockReset().mockResolvedValue({
      id: 100,
      groupId: 10,
      subjectId: 1,
      academicPeriodId: 5,
    });
    prisma.academicEvaluation.findFirst.mockReset().mockResolvedValue(null);
    prisma.evaluationGrade.findFirst.mockReset().mockResolvedValue(null);
    prisma.academicEvaluation.findUnique.mockReset();
    prisma.auditLog.create.mockResolvedValue({});
  }

  let assignmentPeriod: number | null;
  let assignmentTeacher: {
    id: number;
    role: UserRole;
    institutionId: number;
  } | null;
  function mockAssignmentTransaction() {
    assignmentPeriod = 5;
    assignmentTeacher = { id: 5, role: UserRole.PROFESOR, institutionId: 100 };
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.$queryRaw
      .mockReset()
      .mockImplementation((strings: TemplateStringsArray) => {
        const sql = strings.join('');
        if (sql.includes('"User"'))
          return Promise.resolve([
            {
              id: 1,
              role: UserRole.SECRETARIA,
              institutionId: 100,
              authVersion: 0,
              deletedAt: null,
            },
            ...(assignmentTeacher ? [assignmentTeacher] : []),
          ]);
        if (sql.includes('"Institution"'))
          return Promise.resolve([
            { id: 100, activa: true, authVersion: 0, deletedAt: null },
          ]);
        if (sql.includes('"Group"')) return Promise.resolve([{ id: 10 }]);
        if (sql.includes('"Subject"'))
          return Promise.resolve([
            { id: 1, institutionId: 100, deletedAt: null },
          ]);
        if (sql.includes('"AcademicPeriod"'))
          return Promise.resolve(
            assignmentPeriod ? [{ id: assignmentPeriod }] : [],
          );
        throw new Error('Unexpected transaction query');
      });
    prisma.group.findFirst
      .mockReset()
      .mockResolvedValue({ id: 10, institutionId: 100 });
    prisma.groupSubject.findFirst.mockReset().mockResolvedValue(null);
    prisma.groupSubject.findUnique.mockReset().mockResolvedValue(null);
    prisma.groupSubject.create
      .mockReset()
      .mockImplementation(({ data }) =>
        Promise.resolve({ id: 50, ...data, weeklyHours: null }),
      );
    prisma.groupSubject.update.mockReset().mockImplementation(({ data }) =>
      Promise.resolve({
        id: 50,
        groupId: 10,
        subjectId: 1,
        academicPeriodId: 5,
        weeklyHours: null,
        ...data,
      }),
    );
    prisma.academicOffering.findUnique.mockReset().mockResolvedValue(null);
    prisma.academicOffering.findMany.mockReset().mockResolvedValue([]);
    prisma.academicOffering.create
      .mockReset()
      .mockImplementation(({ data }) =>
        Promise.resolve({ id: 200, ...data, deletedAt: null }),
      );
    prisma.teacherAssignment.findUnique.mockReset().mockResolvedValue(null);
    prisma.teacherAssignment.findFirst.mockReset().mockResolvedValue(null);
    prisma.teacherAssignment.findMany.mockReset().mockResolvedValue([]);
    prisma.teacherAssignment.create
      .mockReset()
      .mockImplementation(({ data }) => Promise.resolve({ id: 30, ...data }));
    prisma.teacherOfferingAssignment.findMany.mockReset().mockResolvedValue([]);
    prisma.teacherOfferingAssignment.createManyAndReturn
      .mockReset()
      .mockResolvedValue([]);
    prisma.auditLog.create.mockResolvedValue({});
    prisma.auditLog.createMany.mockResolvedValue({ count: 1 });
  }

  // ─── Grados ────────────────────────────────────────────────────────────

  describe('createGrade', () => {
    it('crea un grado con institutionId del actor', async () => {
      prisma.grade.create.mockResolvedValue({
        id: 1,
        nombre: 'Primero',
        institutionId: 100,
      });

      const result = await service.createGrade(secretariaActor, {
        nombre: 'Primero',
      });

      expect(result.nombre).toBe('Primero');
      expect(prisma.grade.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { institutionId: 100, nombre: 'Primero' },
        }),
      );
    });

    it('lanza ForbiddenException para SUPER_ADMIN (sin institutionId)', async () => {
      await expect(
        service.createGrade(superAdminActor, { nombre: 'Test' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('listGrades', () => {
    it('consulta de nuevo la página con alcance y orden estables', async () => {
      prisma.grade.findMany
        .mockResolvedValueOnce([{ id: 1, nombre: 'Primero', groups: [] }])
        .mockResolvedValueOnce([
          { id: 1, nombre: 'Primero', groups: [{ id: 3 }] },
        ]);
      prisma.grade.count.mockResolvedValue(4);

      const first = await service.listGrades(secretariaActor, {
        page: 2,
        limit: 2,
      });
      const second = await service.listGrades(secretariaActor, {
        page: 2,
        limit: 2,
      });
      expect(first.data[0]).toEqual({ id: 1, nombre: 'Primero', groups: [] });
      expect(second.data[0]).toEqual({
        id: 1,
        nombre: 'Primero',
        groups: [{ id: 3 }],
      });
      expect(second.meta).toEqual({
        total: 4,
        page: 2,
        limit: 2,
        totalPages: 2,
      });
      expect(prisma.grade.findMany).toHaveBeenCalledTimes(2);
      expect(prisma.grade.findMany).toHaveBeenLastCalledWith({
        where: { institutionId: 100 },
        include: { groups: true },
        orderBy: { id: 'asc' },
        skip: 2,
        take: 2,
      });
      expect(prisma.grade.count).toHaveBeenLastCalledWith({
        where: { institutionId: 100 },
      });
    });

    it('devuelve meta y lista vacía para una página fuera del rango', async () => {
      prisma.grade.findMany.mockResolvedValue([]);
      prisma.grade.count.mockResolvedValue(1);

      const result = await service.listGrades(secretariaActor, {
        page: 2,
        limit: 1,
      });
      expect(result).toEqual({
        data: [],
        meta: { total: 1, page: 2, limit: 1, totalPages: 1 },
      });
    });

    it('SUPER_ADMIN no filtra por institución', async () => {
      prisma.grade.findMany.mockResolvedValue([]);
      prisma.grade.count.mockResolvedValue(0);

      await service.listGrades(superAdminActor);

      expect(prisma.grade.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });
  });

  describe('getGrade', () => {
    it('retorna grado con grupos incluidos', async () => {
      prisma.grade.findFirst.mockResolvedValue({
        id: 1,
        nombre: 'Primero',
        groups: [],
      });

      const result = await service.getGrade(secretariaActor, 1);

      expect(result.nombre).toBe('Primero');
    });

    it('lanza NotFoundException si el grado no existe', async () => {
      prisma.grade.findFirst.mockResolvedValue(null);

      await expect(service.getGrade(secretariaActor, 999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateGrade', () => {
    it('actualiza el nombre del grado', async () => {
      prisma.grade.findFirst.mockResolvedValue({
        id: 1,
        nombre: 'Primero',
        groups: [],
      });
      prisma.grade.update.mockResolvedValue({
        id: 1,
        nombre: 'Primero A',
      });

      const result = await service.updateGrade(secretariaActor, 1, {
        nombre: 'Primero A',
      });

      expect(result.nombre).toBe('Primero A');
    });
  });

  function mockCatalogRemoval(kind: 'Grade' | 'Group', linked = false) {
    const delegate = kind === 'Grade' ? prisma.grade : prisma.group;
    const id = kind === 'Grade' ? 1 : 10;
    delegate.findFirst
      .mockReset()
      .mockResolvedValueOnce({ institutionId: 100 })
      .mockResolvedValueOnce(linked ? { id } : null);
    delegate.delete.mockReset().mockResolvedValue({
      id,
      nombre: 'Prueba',
      gradeId: 1,
      directorId: null,
    });
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.$queryRaw
      .mockReset()
      .mockImplementation((strings: TemplateStringsArray) => {
        const sql = strings.join('');
        if (sql.includes('"User"'))
          return Promise.resolve([
            {
              id: 1,
              role: UserRole.SECRETARIA,
              institutionId: 100,
              authVersion: 0,
              deletedAt: null,
            },
          ]);
        if (sql.includes('"Institution"'))
          return Promise.resolve([
            { id: 100, activa: true, authVersion: 0, deletedAt: null },
          ]);
        if (sql.includes('"' + kind + '"') && sql.includes('FOR UPDATE'))
          return Promise.resolve([{ id }]);
        throw new Error('Unexpected catalog query');
      });
    prisma.auditLog.create.mockResolvedValue({});
  }

  describe('deleteGrade', () => {
    it('elimina un grado sin grupos y deja auditoría, no avisos de notas', async () => {
      mockCatalogRemoval('Grade');
      const result = await service.deleteGrade(secretariaActor, 1);
      expect(result.id).toBe(1);
      expect(prisma.grade.delete).toHaveBeenCalledWith({
        where: { id: 1, institutionId: 100 },
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tableName: 'Grade',
          recordId: '1',
          institutionId: 100,
          userId: 1,
          action: 'DELETE',
        }),
      });
      expect(gateway.emitToUser).not.toHaveBeenCalled();
    });
    it('rechaza grado con cualquier grupo sin escribir ni auditar un borrado falso', async () => {
      mockCatalogRemoval('Grade', true);
      await expect(service.deleteGrade(secretariaActor, 1)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.grade.delete).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });
  });

  // ─── Grupos ────────────────────────────────────────────────────────────

  describe('createGroup', () => {
    it('crea un grupo asociado a un grado existente', async () => {
      prisma.grade.findFirst.mockResolvedValue({
        id: 1,
        institutionId: 100,
      });
      prisma.group.create.mockResolvedValue({
        id: 10,
        nombre: '1A',
        gradeId: 1,
        institutionId: 100,
      });

      const result = await service.createGroup(secretariaActor, {
        nombre: '1A',
        gradeId: 1,
      });

      expect(result.nombre).toBe('1A');
    });

    it('lanza BadRequestException si el grado no existe', async () => {
      prisma.grade.findFirst.mockResolvedValue(null);

      await expect(
        service.createGroup(secretariaActor, { nombre: '1A', gradeId: 999 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('listGroups', () => {
    it('retorna lista paginada de grupos', async () => {
      prisma.group.findMany.mockResolvedValue([{ id: 10, nombre: '1A' }]);
      prisma.group.count.mockResolvedValue(1);

      const result = (await service.listGroups(secretariaActor)) as any;

      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(prisma.group.findMany).toHaveBeenCalledWith({
        where: { institutionId: 100 },
        include: { grade: true, subjects: { where: { isActive: true } } },
        orderBy: { id: 'asc' },
        skip: 0,
        take: 20,
      });
    });
  });

  describe('getGroup', () => {
    it('lanza NotFoundException si el grupo no existe', async () => {
      prisma.group.findFirst.mockResolvedValue(null);

      await expect(service.getGroup(secretariaActor, 999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateGroup', () => {
    it('actualiza nombre del grupo', async () => {
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        nombre: '1A',
        grade: {},
        subjects: [],
      });
      prisma.group.update.mockResolvedValue({ id: 10, nombre: '1B' });

      const result = await service.updateGroup(secretariaActor, 10, {
        nombre: '1B',
      });

      expect(result.nombre).toBe('1B');
    });

    it('valida grado destino en cambio de grado', async () => {
      prisma.group.findFirst.mockResolvedValueOnce({
        id: 10,
        nombre: '1A',
        grade: {},
        subjects: [],
      });
      prisma.grade.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.updateGroup(secretariaActor, 10, { gradeId: 999 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('deleteGroup', () => {
    it('elimina solo el grupo sin datos asociados y registra auditoría', async () => {
      mockCatalogRemoval('Group');
      await service.deleteGroup(secretariaActor, 10);
      expect(prisma.group.delete).toHaveBeenCalledWith({
        where: { id: 10, institutionId: 100 },
      });
      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tableName: 'Group',
          recordId: '10',
          institutionId: 100,
          userId: 1,
          action: 'DELETE',
        }),
      });
      expect(gateway.emitToUser).not.toHaveBeenCalled();
    });
    it('rechaza grupo con datos vinculados, incluso históricos', async () => {
      mockCatalogRemoval('Group', true);
      await expect(service.deleteGroup(secretariaActor, 10)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.group.delete).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });
    it('traduce conflicto FK de la BD sin confirmar eliminación', async () => {
      mockCatalogRemoval('Group');
      prisma.group.delete.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('FK', {
          code: 'P2003',
          clientVersion: '7.10.1',
        }),
      );
      await expect(service.deleteGroup(secretariaActor, 10)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });
    it('no permite a docente eliminar estructura aunque invoque directamente el servicio', async () => {
      await expect(service.deleteGroup(profesorActor, 10)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.group.findFirst).not.toHaveBeenCalled();
    });
  });

  // ─── Materias ──────────────────────────────────────────────────────────

  describe('createSubject', () => {
    it('crea una materia', async () => {
      prisma.subject.create.mockResolvedValue({
        id: 1,
        nombre: 'Matemáticas',
        codigo: 'MAT',
        institutionId: 100,
      });

      const result = await service.createSubject(secretariaActor, {
        nombre: 'Matemáticas',
        codigo: 'MAT',
      });

      expect(result.nombre).toBe('Matemáticas');
    });
  });

  describe('listSubjects', () => {
    it('retorna materias paginadas', async () => {
      prisma.subject.findMany.mockResolvedValue([{ id: 1, nombre: 'Mat' }]);
      prisma.subject.count.mockResolvedValue(1);

      const result = (await service.listSubjects(secretariaActor)) as any;

      expect(result.data).toHaveLength(1);
      expect(prisma.subject.findMany).toHaveBeenCalledWith({
        where: { institutionId: 100 },
        orderBy: { id: 'asc' },
        skip: 0,
        take: 20,
      });
    });
  });

  describe('getSubject', () => {
    it('lanza NotFoundException si la materia no existe', async () => {
      prisma.subject.findFirst.mockResolvedValue(null);

      await expect(service.getSubject(secretariaActor, 999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('deleteSubject', () => {
    it('elimina la materia', async () => {
      prisma.subject.findFirst.mockResolvedValue({ id: 1, nombre: 'Mat' });
      prisma.subject.delete.mockResolvedValue({ id: 1 });

      await service.deleteSubject(secretariaActor, 1);

      expect(prisma.subject.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    });
  });

  // ─── Asignar materia a grupo ──────────────────────────────────────────

  describe('assignSubjectToGroup', () => {
    beforeEach(mockAssignmentTransaction);
    it('asigna materia al grupo y enlaza AcademicOffering si hay período activo', async () => {
      const result = await service.assignSubjectToGroup(secretariaActor, {
        groupId: 10,
        subjectId: 1,
      });
      expect(result).toMatchObject({
        id: 50,
        academicPeriodId: 5,
        academicOfferingId: 200,
      });
      expect(prisma.academicOffering.create).toHaveBeenCalledWith({
        data: {
          groupId: 10,
          subjectId: 1,
          academicPeriodId: 5,
          groupSubjectId: 50,
          isActive: true,
        },
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
    it('retorna groupSubject sin offering si no hay período activo', async () => {
      assignmentPeriod = null;
      const result = await service.assignSubjectToGroup(secretariaActor, {
        groupId: 10,
        subjectId: 1,
      });
      expect(result).toMatchObject({ id: 50, academicPeriodId: null });
      expect(prisma.academicOffering.create).not.toHaveBeenCalled();
    });
  });

  // ─── Asignar estudiante a grupo ───────────────────────────────────────

  describe('assignStudentToGroup', () => {
    beforeEach(mockEnrollmentTransaction);
    const studentUser = {
      id: 20,
      role: 'ESTUDIANTE',
      institutionId: 100,
    };

    it('asigna estudiante a grupo con período activo', async () => {
      prisma.user.findUnique.mockResolvedValue(studentUser);
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.academicPeriod.findFirst.mockResolvedValue({ id: 5 });
      prisma.studentGroup.findFirst.mockResolvedValue(null);
      prisma.studentGroup.updateMany.mockResolvedValue({ count: 0 });
      prisma.studentGroup.create.mockResolvedValue({
        studentId: 20,
        groupId: 10,
        academicPeriodId: 5,
      });

      const result = await service.assignStudentToGroup(secretariaActor, {
        studentId: 20,
        groupId: 10,
      });

      expect(result.groupId).toBe(10);
      expect(prisma.studentGroup.updateMany).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
    });

    it('restaura asignación soft-deleted al mismo grupo sin create (evita P2002)', async () => {
      prisma.user.findUnique.mockResolvedValue(studentUser);
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.academicPeriod.findFirst.mockResolvedValue({ id: 5 });
      const previous = {
        id: 77,
        studentId: 20,
        groupId: 10,
        academicPeriodId: 5,
        deletedAt: new Date(),
        status: 'WITHDRAWN',
        endedAt: new Date(),
      };
      prisma.studentGroup.findFirst.mockResolvedValue(previous);
      prisma.studentGroup.update.mockResolvedValue({
        ...previous,
        deletedAt: null,
        endedAt: null,
        status: 'ACTIVE',
      });
      const result = await service.assignStudentToGroup(secretariaActor, {
        studentId: 20,
        groupId: 10,
      });
      expect(result.id).toBe(77);
      expect(prisma.studentGroup.create).not.toHaveBeenCalled();
      expect(prisma.studentGroup.update).toHaveBeenCalledWith({
        where: { id: 77 },
        data: { deletedAt: null, status: 'ACTIVE', endedAt: null },
      });
    });

    it('retorna asignación existente si el estudiante ya está en el mismo grupo', async () => {
      prisma.user.findUnique.mockResolvedValue(studentUser);
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.academicPeriod.findFirst.mockResolvedValue({ id: 5 });
      prisma.studentGroup.findMany.mockResolvedValue([
        { studentId: 20, groupId: 10 },
      ]);
      const result = await service.assignStudentToGroup(secretariaActor, {
        studentId: 20,
        groupId: 10,
      });

      expect(result.groupId).toBe(10);
      expect(prisma.studentGroup.create).not.toHaveBeenCalled();
    });

    it('rechaza si el estudiante ya tiene otro grupo asignado', async () => {
      prisma.user.findUnique.mockResolvedValue(studentUser);
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.academicPeriod.findFirst.mockResolvedValue({ id: 5 });
      prisma.studentGroup.findMany.mockResolvedValue([
        { studentId: 20, groupId: 99 },
      ]);

      await expect(
        service.assignStudentToGroup(secretariaActor, {
          studentId: 20,
          groupId: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza si el usuario no es ESTUDIANTE', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...studentUser,
        role: 'PROFESOR',
      });

      await expect(
        service.assignStudentToGroup(secretariaActor, {
          studentId: 20,
          groupId: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza si el estudiante no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.assignStudentToGroup(secretariaActor, {
          studentId: 999,
          groupId: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza si el grupo no existe', async () => {
      prisma.user.findUnique.mockResolvedValue(studentUser);
      prisma.group.findUnique.mockResolvedValue(null);

      await expect(
        service.assignStudentToGroup(secretariaActor, {
          studentId: 20,
          groupId: 999,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza si no hay período académico activo', async () => {
      prisma.user.findUnique.mockResolvedValue(studentUser);
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.academicPeriod.findFirst.mockResolvedValue(null);
      prisma.studentGroup.findFirst.mockResolvedValue(null);

      await expect(
        service.assignStudentToGroup(secretariaActor, {
          studentId: 20,
          groupId: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza cross-tenant: estudiante de otra institución', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...studentUser,
        institutionId: 200,
      });

      await expect(
        service.assignStudentToGroup(secretariaActor, {
          studentId: 20,
          groupId: 10,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza cross-tenant: grupo de otra institución', async () => {
      prisma.user.findUnique.mockResolvedValue(studentUser);
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 200,
      });

      await expect(
        service.assignStudentToGroup(secretariaActor, {
          studentId: 20,
          groupId: 10,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza inconsistencia tenant entre estudiante y grupo', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...studentUser,
        institutionId: 100,
      });
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 200,
      });

      await expect(
        service.assignStudentToGroup(
          { userId: 99, role: UserRole.SUPER_ADMIN },
          { studentId: 20, groupId: 10 },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── Asignar profesor ─────────────────────────────────────────────────

  describe('assignTeacher', () => {
    beforeEach(mockAssignmentTransaction);
    it('asigna profesor a grupo y materia', async () => {
      assignmentPeriod = null;
      const result = await service.assignTeacher(secretariaActor, {
        teacherId: 5,
        groupId: 10,
        subjectId: 1,
      });
      expect(result).toMatchObject({ teacherId: 5, academicOfferingId: null });
      expect(prisma.groupSubject.create).toHaveBeenCalledWith({
        data: {
          groupId: 10,
          subjectId: 1,
          isActive: true,
          academicPeriodId: null,
        },
      });
    });
    it('rechaza si el usuario no es PROFESOR', async () => {
      assignmentTeacher = {
        id: 5,
        role: UserRole.ESTUDIANTE,
        institutionId: 100,
      };
      await expect(
        service.assignTeacher(secretariaActor, {
          teacherId: 5,
          groupId: 10,
          subjectId: 1,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
    });
    it('rechaza si el profesor no existe', async () => {
      assignmentTeacher = null;
      await expect(
        service.assignTeacher(secretariaActor, {
          teacherId: 999,
          groupId: 10,
          subjectId: 1,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
    });
    it('rechaza cross-tenant: profesor de otra institución', async () => {
      assignmentTeacher = {
        id: 5,
        role: UserRole.PROFESOR,
        institutionId: 200,
      };
      await expect(
        service.assignTeacher(secretariaActor, {
          teacherId: 5,
          groupId: 10,
          subjectId: 1,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
    });
  });

  // ─── Director de grupo ────────────────────────────────────────────────

  describe('assignGroupDirector', () => {
    it('asigna director al grupo', async () => {
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 5,
        role: 'PROFESOR',
        institutionId: 100,
      });
      prisma.group.update.mockResolvedValue({
        id: 10,
        directorId: 5,
      });

      const result = await service.assignGroupDirector(secretariaActor, 10, 5);

      expect(result.directorId).toBe(5);
    });

    it('rechaza si el usuario no es PROFESOR', async () => {
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 5,
        role: 'ESTUDIANTE',
        institutionId: 100,
      });

      await expect(
        service.assignGroupDirector(secretariaActor, 10, 5),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza cross-tenant: director de otra institución', async () => {
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        institutionId: 100,
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 5,
        role: 'PROFESOR',
        institutionId: 200,
      });

      await expect(
        service.assignGroupDirector(secretariaActor, 10, 5),
      ).rejects.toThrow();
    });
  });

  // ─── Listar estudiantes de grupo ──────────────────────────────────────

  describe('listGroupStudents', () => {
    it('retorna los estudiantes del grupo', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.studentGroup.findMany.mockResolvedValue([
        {
          student: {
            id: 20,
            nombres: 'Juan',
            apellidos: 'Lopez',
            email: 'j@t.co',
            codigo: 'COD1',
            role: 'ESTUDIANTE',
          },
        },
      ]);

      const result = await service.listGroupStudents(secretariaActor, 10);

      expect(result).toHaveLength(1);
      expect(result[0].nombres).toBe('Juan');
    });

    it('lanza BadRequestException si el grupo no existe', async () => {
      prisma.group.findFirst.mockResolvedValue(null);

      await expect(
        service.listGroupStudents(secretariaActor, 999),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── Períodos Académicos ──────────────────────────────────────────────

  describe('createAcademicPeriod', () => {
    beforeEach(mockPeriodTransaction);
    it('crea un período académico en estado DRAFT', async () => {
      prisma.academicPeriod.findUnique.mockResolvedValue(null);
      prisma.academicPeriod.create.mockResolvedValue({
        id: 1,
        nombre: '2026-1',
        estado: 'DRAFT',
      });

      const result = await service.createAcademicPeriod(secretariaActor, {
        nombre: '2026-1',
        codigo: 'P1',
        fechaInicio: '2026-01-15',
        fechaFin: '2026-06-15',
      });

      expect(result.estado).toBe('DRAFT');
      expect(prisma.academicPeriod.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            institutionId: 100,
            nombre: '2026-1',
            estado: 'DRAFT',
          }),
        }),
      );
    });
  });

  describe('listAcademicPeriods', () => {
    it('retorna períodos paginados', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([
        { id: 1, nombre: '2026-1' },
      ]);
      prisma.academicPeriod.count.mockResolvedValue(1);

      const result = await service.listAcademicPeriods(secretariaActor);

      expect(result.data).toHaveLength(1);
    });
  });

  describe('getAcademicPeriod', () => {
    it('lanza NotFoundException si el período no existe', async () => {
      prisma.academicPeriod.findFirst.mockResolvedValue(null);

      await expect(
        service.getAcademicPeriod(secretariaActor, 999),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getActivePeriod', () => {
    it('retorna el período activo', async () => {
      prisma.academicPeriod.findFirst.mockResolvedValue({
        id: 1,
        nombre: '2026-1',
        estado: 'ACTIVE',
      });

      const result = (await service.getActivePeriod(secretariaActor)) as any;

      expect(result.estado).toBe('ACTIVE');
    });

    it('lanza NotFoundException si no hay período activo', async () => {
      prisma.academicPeriod.findFirst.mockResolvedValue(null);

      await expect(service.getActivePeriod(secretariaActor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('vuelve a consultar PostgreSQL entre solicitudes', async () => {
      prisma.academicPeriod.findFirst
        .mockResolvedValueOnce({ id: 2, estado: 'ACTIVE' })
        .mockResolvedValueOnce(null);

      await expect(service.getActivePeriod(secretariaActor)).resolves.toEqual({
        id: 2,
        estado: 'ACTIVE',
      });
      await expect(service.getActivePeriod(secretariaActor)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.academicPeriod.findFirst).toHaveBeenCalledTimes(2);
    });
  });

  function mockPeriodTransaction() {
    prisma.institutionGradingPolicy.findUnique.mockResolvedValue(null);
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    prisma.$queryRaw.mockImplementation((strings: TemplateStringsArray) => {
      const sql = strings.join('');
      if (sql.includes('"User"'))
        return Promise.resolve([
          {
            id: 1,
            role: UserRole.SECRETARIA,
            institutionId: 100,
            authVersion: 0,
            deletedAt: null,
          },
        ]);
      if (sql.includes('FROM "Institution"'))
        return Promise.resolve([
          { id: 100, activa: true, authVersion: 0, deletedAt: null },
        ]);
      if (sql.includes('AS invalid'))
        return Promise.resolve([{ invalid: false }]);
      if (sql.includes('count(*)')) return Promise.resolve([{ count: 0n }]);
      throw new Error('Unexpected period query');
    });
    prisma.$executeRaw.mockResolvedValue(0);
    prisma.academicPeriod.updateManyAndReturn.mockResolvedValue([]);
    prisma.auditLog.create.mockResolvedValue({});
  }

  describe('activateAcademicPeriod', () => {
    beforeEach(mockPeriodTransaction);

    it('cierra período anterior y activa el nuevo', async () => {
      prisma.academicPeriod.findFirst.mockResolvedValue({
        id: 2,
        institutionId: 100,
        estado: 'DRAFT',
        fechaInicio: new Date('2026-01-15'),
        fechaFin: new Date('2026-06-15'),
      });
      prisma.academicPeriod.updateManyAndReturn.mockResolvedValue([]);
      prisma.academicPeriod.update.mockResolvedValue({
        id: 2,
        estado: 'ACTIVE',
      });

      const result = await service.activateAcademicPeriod(secretariaActor, 2);

      expect(result.estado).toBe('ACTIVE');
      expect(prisma.academicPeriod.updateManyAndReturn).toHaveBeenCalledWith({
        where: { institutionId: 100, estado: 'ACTIVE', id: { not: 2 } },
        data: { estado: 'CLOSED', fechaCierre: expect.any(Date) },
      });
    });
  });

  describe('closeAcademicPeriod', () => {
    beforeEach(mockPeriodTransaction);
    it('cierra el período y establece fechaCierre', async () => {
      prisma.academicPeriod.findFirst.mockResolvedValue({
        id: 2,
        institutionId: 100,
        estado: 'ACTIVE',
      });
      prisma.academicPeriod.update.mockResolvedValue({
        id: 2,
        estado: 'CLOSED',
      });

      const result = await service.closeAcademicPeriod(secretariaActor, 2);

      expect(result.estado).toBe('CLOSED');
    });
  });

  // ─── Evaluaciones ─────────────────────────────────────────────────────

  describe('createEvaluation', () => {
    beforeEach(mockEvaluationTransaction);
    it('crea una evaluación para una oferta válida', async () => {
      prisma.academicOffering.findFirst.mockResolvedValue({
        id: 100,
        groupId: 10,
        subjectId: 1,
        academicPeriodId: 5,
      });
      prisma.academicEvaluation.findFirst.mockResolvedValue(null);
      prisma.academicEvaluation.create.mockResolvedValue({
        id: 1,
        titulo: 'Parcial 1',
        orden: 1,
      });

      const result = await service.createEvaluation(secretariaActor, 100, {
        titulo: 'Parcial 1',
        orden: 1,
      });

      expect(result.titulo).toBe('Parcial 1');
      expect(prisma.academicEvaluation.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ termSlot: null }),
      });
    });

    it('persiste el corte indicado en la plantilla de competencias', async () => {
      prisma.academicOffering.findFirst.mockResolvedValue({
        id: 100,
        groupId: 10,
        subjectId: 1,
        academicPeriodId: 5,
      });
      prisma.academicEvaluation.findFirst.mockResolvedValue(null);
      prisma.academicEvaluation.create.mockResolvedValue({
        id: 1,
        titulo: 'Proyecto',
        orden: 1,
        termSlot: 4,
        competencyCategory: 'PROCEDURAL',
      });
      await service.createEvaluation(secretariaActor, 100, {
        titulo: 'Proyecto',
        termSlot: 4,
        competencyCategory: 'PROCEDURAL',
      });
      expect(prisma.academicEvaluation.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          termSlot: 4,
          competencyCategory: 'PROCEDURAL',
        }),
      });
    });

    it('rechaza creación aunque la oferta indique uno de dos períodos activos', async () => {
      mockEvaluationTransaction([{ id: 5 }, { id: 6 }]);
      prisma.academicEvaluation.create.mockResolvedValue({
        id: 1,
        titulo: 'Ambigua',
        orden: 1,
      });
      await expect(
        service.createEvaluation(secretariaActor, 100, { titulo: 'Ambigua' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.academicEvaluation.create).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });

    it('rechaza si la oferta no existe', async () => {
      prisma.academicOffering.findFirst.mockResolvedValue(null);

      await expect(
        service.createEvaluation(secretariaActor, 999, {
          titulo: 'Test',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza orden duplicado', async () => {
      prisma.academicOffering.findFirst.mockResolvedValue({
        id: 100,
        groupId: 10,
        subjectId: 1,
        academicPeriodId: 5,
      });
      prisma.academicEvaluation.findFirst.mockResolvedValue({
        id: 5,
        orden: 1,
      });

      await expect(
        service.createEvaluation(secretariaActor, 100, {
          titulo: 'Dup',
          orden: 1,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('deleteEvaluation', () => {
    beforeEach(mockEvaluationTransaction);
    it('elimina la evaluación', async () => {
      prisma.academicEvaluation.findFirst.mockResolvedValueOnce({
        academicOfferingId: 100,
      });
      prisma.academicEvaluation.findUnique.mockResolvedValue({
        id: 1,
        academicOfferingId: 100,
      });
      prisma.academicEvaluation.delete.mockResolvedValue({ id: 1 });

      const result = await service.deleteEvaluation(secretariaActor, 1);

      expect(result).toEqual({ deleted: true });
    });

    it('lanza NotFoundException si no existe', async () => {
      prisma.academicEvaluation.findUnique.mockResolvedValue(null);

      await expect(
        service.deleteEvaluation(secretariaActor, 999),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza evaluación de otra institución', async () => {
      prisma.academicEvaluation.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.deleteEvaluation(secretariaActor, 1),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── deleteGroupSubject ───────────────────────────────────────────────

  describe('deleteGroupSubject', () => {
    beforeEach(mockAssignmentTransaction);
    it('retira la asignación grupo-materia sin eliminar historial', async () => {
      prisma.groupSubject.findFirst.mockResolvedValue({
        groupId: 10,
        subjectId: 1,
      });
      prisma.groupSubject.findUnique.mockResolvedValue({
        id: 50,
        groupId: 10,
        subjectId: 1,
        isActive: true,
        academicPeriodId: 5,
      });
      await service.deleteGroupSubject(secretariaActor, 50);
      expect(prisma.groupSubject.update).toHaveBeenCalledWith({
        where: { id: 50 },
        data: { isActive: false },
      });
      expect(prisma.groupSubject.delete).not.toHaveBeenCalled();
    });
    it('lanza NotFoundException si no existe', async () => {
      await expect(
        service.deleteGroupSubject(secretariaActor, 999),
      ).rejects.toThrow(NotFoundException);
    });
    it('rechaza asignación de otra institución por filtro de relación', async () => {
      await expect(
        service.deleteGroupSubject(secretariaActor, 50),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.groupSubject.findFirst).toHaveBeenCalledWith({
        where: { id: 50, group: { institutionId: 100 } },
        select: { groupId: true, subjectId: true },
      });
    });
  });

  describe('deleteTeacherAssignment', () => {
    beforeEach(mockAssignmentTransaction);
    it('elimina asignación docente', async () => {
      prisma.teacherAssignment.findFirst.mockResolvedValue({
        groupId: 10,
        subjectId: 1,
        teacherId: 5,
      });
      prisma.teacherAssignment.findUnique.mockResolvedValue({
        id: 30,
        groupId: 10,
        subjectId: 1,
        teacherId: 5,
        academicOfferingId: null,
      });
      prisma.teacherAssignment.delete.mockResolvedValue({ id: 30 });
      await service.deleteTeacherAssignment(secretariaActor, 30);
      expect(prisma.teacherAssignment.delete).toHaveBeenCalledWith({
        where: { id: 30 },
      });
    });
    it('lanza NotFoundException si la asignación no existe', async () => {
      await expect(
        service.deleteTeacherAssignment(secretariaActor, 999),
      ).rejects.toThrow(NotFoundException);
    });
    it('limpia relación canónica operativa por par aunque puntero legacy sea otro', async () => {
      prisma.teacherAssignment.findFirst.mockResolvedValue({
        groupId: 10,
        subjectId: 1,
        teacherId: 5,
      });
      prisma.teacherAssignment.findUnique.mockResolvedValue({
        id: 30,
        groupId: 10,
        subjectId: 1,
        teacherId: 5,
        academicOfferingId: 199,
      });
      prisma.teacherAssignment.delete.mockResolvedValue({ id: 30 });
      prisma.teacherOfferingAssignment.findMany.mockResolvedValue([
        { id: 23, teacherId: 5, academicOfferingId: 200 },
      ]);
      await service.deleteTeacherAssignment(secretariaActor, 30);
      expect(prisma.teacherOfferingAssignment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            teacherId: 5,
            academicOffering: {
              groupId: 10,
              subjectId: 1,
              academicPeriod: { estado: { not: 'CLOSED' } },
            },
          },
        }),
      );
      expect(prisma.teacherOfferingAssignment.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [23] } },
      });
    });
  });

  // ─── deleteStudentGroup ───────────────────────────────────────────────

  describe('deleteStudentGroup', () => {
    beforeEach(mockEnrollmentTransaction);
    it('retira la matrícula actual sin eliminar la fila', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        institutionId: 100,
        role: 'ESTUDIANTE',
      });
      prisma.academicPeriod.findFirst.mockResolvedValue({ id: 5 });
      const enrollment = {
        id: 22,
        studentId: 20,
        groupId: 10,
        academicPeriodId: 5,
        status: 'ACTIVE',
      };
      prisma.studentGroup.findMany.mockResolvedValue([enrollment]);
      prisma.studentGroup.update.mockResolvedValue({
        ...enrollment,
        status: 'WITHDRAWN',
        endedAt: new Date(),
        deletedAt: new Date(),
      });
      const result = await service.deleteStudentGroup(secretariaActor, 20);
      expect(result).toEqual({ deleted: 1 });
      expect(prisma.studentGroup.deleteMany).not.toHaveBeenCalled();
      expect(prisma.studentGroup.update).toHaveBeenCalledWith({
        where: { id: 22 },
        data: {
          status: 'WITHDRAWN',
          endedAt: expect.any(Date),
          deletedAt: expect.any(Date),
        },
      });
    });
    it('rechaza estudiante de otra institución', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        institutionId: 200,
        role: 'ESTUDIANTE',
      });
      await expect(
        service.deleteStudentGroup(secretariaActor, 20),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── previewPromoteGrade ──────────────────────────────────────────────

  describe('previewPromoteGrade', () => {
    it('rechaza si grado origen y destino son iguales', async () => {
      await expect(
        service.previewPromoteGrade(secretariaActor, {
          sourceGradeId: 1,
          targetGradeId: 1,
          mappings: [],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza si grado origen no existe', async () => {
      prisma.grade.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.previewPromoteGrade(secretariaActor, {
          sourceGradeId: 1,
          targetGradeId: 2,
          mappings: [],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── updateEvaluation ─────────────────────────────────────────────────

  describe('updateEvaluation', () => {
    beforeEach(mockEvaluationTransaction);
    it('actualiza una evaluación', async () => {
      prisma.academicEvaluation.findFirst.mockResolvedValueOnce({
        academicOfferingId: 100,
      });
      prisma.academicEvaluation.findUnique.mockResolvedValue({
        id: 1,
        orden: 1,
        academicOfferingId: 100,
        academicOffering: { group: { institutionId: 100 } },
      });
      prisma.academicEvaluation.update.mockResolvedValue({
        id: 1,
        titulo: 'Parcial 1 (mod)',
      });

      const result = await service.updateEvaluation(secretariaActor, 1, {
        titulo: 'Parcial 1 (mod)',
      });

      expect(result.titulo).toBe('Parcial 1 (mod)');
    });

    it('lanza NotFoundException si la evaluación no existe', async () => {
      prisma.academicEvaluation.findUnique.mockResolvedValue(null);

      await expect(
        service.updateEvaluation(secretariaActor, 999, { titulo: 'X' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza conflicto de orden', async () => {
      prisma.academicEvaluation.findFirst.mockResolvedValueOnce({
        academicOfferingId: 100,
      });
      prisma.academicEvaluation.findUnique.mockResolvedValue({
        id: 1,
        orden: 1,
        academicOfferingId: 100,
        academicOffering: { group: { institutionId: 100 } },
      });
      prisma.academicEvaluation.findFirst.mockResolvedValue({
        id: 2,
        orden: 3,
      });

      await expect(
        service.updateEvaluation(secretariaActor, 1, { orden: 3 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── listGroupSubjects ────────────────────────────────────────────────

  describe('listGroupSubjects', () => {
    it('retorna materias del grupo', async () => {
      prisma.group.findFirst.mockResolvedValue({
        id: 10,
        grade: {},
        subjects: [],
      });
      prisma.groupSubject.findMany.mockResolvedValue([
        { id: 50, subject: { nombre: 'Mat' } },
      ]);

      const result = await service.listGroupSubjects(secretariaActor, 10);

      expect(result).toHaveLength(1);
    });
  });

  // ─── listStudentSubjects ──────────────────────────────────────────────

  describe('listStudentSubjects', () => {
    beforeEach(() =>
      prisma.user.findFirst.mockResolvedValue({ institutionId: 100 }),
    );
    it('retorna vacío si el estudiante no tiene grupo', async () => {
      prisma.studentGroup.findFirst.mockResolvedValue(null);

      const result = await service.listStudentSubjects(estudianteActor, 20);

      expect(result).toEqual([]);
    });

    it('retorna materias del grupo del estudiante', async () => {
      prisma.studentGroup.findFirst.mockResolvedValue({
        studentId: 20,
        groupId: 10,
        group: { institutionId: 100 },
      });
      prisma.groupSubject.findMany.mockResolvedValue([
        { id: 50, subject: { nombre: 'Mat' } },
      ]);

      const result = await service.listStudentSubjects(estudianteActor, 20);

      expect(result).toHaveLength(1);
    });
  });

  // ─── getStudentGroup ──────────────────────────────────────────────────

  describe('getStudentGroup', () => {
    beforeEach(() =>
      prisma.user.findFirst.mockResolvedValue({ institutionId: 100 }),
    );
    it('retorna grupo del estudiante', async () => {
      prisma.studentGroup.findFirst.mockResolvedValue({
        studentId: 20,
        groupId: 10,
        group: { id: 10, grade: { id: 1 } },
      });

      const result = await service.getStudentGroup(estudianteActor, 20);

      expect(result!.groupId).toBe(10);
    });
  });

  // ─── listTeacherAssignments ───────────────────────────────────────────

  describe('listTeacherAssignments', () => {
    it('retorna asignaciones del profesor actual', async () => {
      prisma.user.findFirst.mockResolvedValue({ institutionId: 100 });
      prisma.$queryRaw.mockResolvedValue([
        { id: 30, groupId: 10, subjectId: 1, curriculumActive: true },
      ]);
      prisma.teacherAssignment.findMany.mockResolvedValue([
        { id: 30, teacherId: 5 },
      ]);

      const result = await service.listTeacherAssignments(profesorActor, 5);

      expect(result).toHaveLength(1);
    });

    it('rechaza consulta a profesor de otra institución', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.listTeacherAssignments(secretariaActor, 99),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── updateAcademicPeriod ─────────────────────────────────────────────

  describe('updateAcademicPeriod', () => {
    beforeEach(mockPeriodTransaction);
    it('actualiza campos del período', async () => {
      prisma.academicPeriod.findFirst.mockResolvedValue({
        id: 1,
        institutionId: 100,
        nombre: '2026-1',
        fechaInicio: new Date('2026-01-15'),
        fechaFin: new Date('2026-06-15'),
      });
      prisma.academicPeriod.update.mockResolvedValue({
        id: 1,
        nombre: '2026-1 (mod)',
      });

      const result = await service.updateAcademicPeriod(secretariaActor, 1, {
        nombre: '2026-1 (mod)',
      });

      expect(result.nombre).toBe('2026-1 (mod)');
    });
  });

  // ─── updateSubject ────────────────────────────────────────────────────

  describe('updateSubject', () => {
    it('actualiza nombre de la materia', async () => {
      prisma.subject.findFirst.mockResolvedValue({ id: 1, nombre: 'Mat' });
      prisma.subject.update.mockResolvedValue({
        id: 1,
        nombre: 'Matemáticas',
      });

      const result = await service.updateSubject(secretariaActor, 1, {
        nombre: 'Matemáticas',
      });

      expect(result.nombre).toBe('Matemáticas');
    });
  });
});
