import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PerformanceService } from '../../../src/performance/performance.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';
import type { Actor } from '../../../src/common/tenant';

describe('PerformanceService (unit)', () => {
  const prisma = {
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    auditLog: { createMany: jest.fn(), create: jest.fn() },
    group: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    user: { findFirst: jest.fn(), findUnique: jest.fn() },
    teacherAssignment: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    studentGroup: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    gradePerformance: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    academicPeriod: { findFirst: jest.fn(), findMany: jest.fn() },
    institutionGradingPolicy: { findUnique: jest.fn() },
    studentAcademicRecord: {
      findMany: jest.fn(),
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn(),
    },
    evaluationGrade: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    studyMaterial: { count: jest.fn() },
    syllabus: { count: jest.fn() },
    recoveryRequest: { findMany: jest.fn(), groupBy: jest.fn() },
    performanceTopStudent: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    academicOffering: { findUnique: jest.fn(), findMany: jest.fn() },
    academicEvaluation: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    subject: { findUnique: jest.fn() },
  };

  let service: PerformanceService;

  const secretariaActor: Actor = {
    userId: 1,
    role: UserRole.SECRETARIA,
    institutionId: 100,
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const superAdminActor: Actor = {
    userId: 99,
    role: UserRole.SUPER_ADMIN,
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
    prisma.$transaction
      .mockReset()
      .mockImplementation((callback: (tx: typeof prisma) => Promise<unknown>) =>
        callback(prisma),
      );
    prisma.institutionGradingPolicy.findUnique
      .mockReset()
      .mockResolvedValue(null);
    prisma.academicPeriod.findMany.mockReset().mockResolvedValue([]);
    service = new PerformanceService(prisma as never);
  });

  // ─── ensureWriteAccess (vía upsertByGrade) ────────────────────────────

  describe('ensureWriteAccess — acceso de escritura', () => {
    it('permite SECRETARIA con grupo de su institución', async () => {
      // findGroupByGradeName
      prisma.group.findFirst
        .mockResolvedValueOnce({ id: 10, nombre: 'Primero' }) // findGroupByGradeName
        .mockResolvedValueOnce({ id: 10 }); // ensureWriteAccess (SECRETARIA check)
      setupRecompute();

      await expect(
        service.upsertByGrade(secretariaActor, 'Primero', {}),
      ).resolves.toBeDefined();
    });

    it('rechaza SECRETARIA si el grupo no es de su institución', async () => {
      prisma.group.findFirst
        .mockResolvedValueOnce({ id: 10, nombre: 'Primero' })
        .mockResolvedValueOnce(null);

      await expect(
        service.upsertByGrade(secretariaActor, 'Primero', {}),
      ).rejects.toThrow(ForbiddenException);
    });

    it('permite PROFESOR director del grupo', async () => {
      prisma.group.findFirst
        .mockResolvedValueOnce({ id: 10, nombre: 'Primero' }) // findGroupByGradeName
        .mockResolvedValueOnce({ id: 10, directorId: 5 }); // ensureWriteAccess — isDirector
      setupRecompute();

      await expect(
        service.upsertByGrade(profesorActor, 'Primero', {}),
      ).resolves.toBeDefined();
    });

    it('permite PROFESOR con teacherAssignment', async () => {
      prisma.group.findFirst
        .mockResolvedValueOnce({ id: 10, nombre: 'Primero' }) // findGroupByGradeName
        .mockResolvedValueOnce(null); // ensureWriteAccess — not director
      prisma.$queryRaw.mockResolvedValue([{ allowed: true }]);
      setupRecompute();

      await expect(
        service.upsertByGrade(profesorActor, 'Primero', {}),
      ).resolves.toBeDefined();
    });

    it('rechaza PROFESOR sin dirección ni asignación', async () => {
      prisma.group.findFirst
        .mockResolvedValueOnce({ id: 10, nombre: 'Primero' })
        .mockResolvedValueOnce(null); // not director
      prisma.$queryRaw.mockResolvedValue([{ allowed: false }]);

      await expect(
        service.upsertByGrade(profesorActor, 'Primero', {}),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rechaza ESTUDIANTE para escritura', async () => {
      prisma.group.findFirst.mockResolvedValueOnce({
        id: 10,
        nombre: 'Primero',
      });

      await expect(
        service.upsertByGrade(estudianteActor, 'Primero', {}),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── findGroupByGradeName ─────────────────────────────────────────────

  describe('getByGrade', () => {
    it('lanza NotFoundException si el grupo no existe', async () => {
      prisma.group.findFirst.mockResolvedValue(null);

      await expect(
        service.getByGrade(secretariaActor, 'NoExiste'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── getByGroup ───────────────────────────────────────────────────────

  describe('getByGroup', () => {
    it('permite SECRETARIA ver performance de grupo de su institución', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute();

      const result = await service.getByGroup(secretariaActor, 10);

      expect(result).toBeDefined();
      expect(result.leagueScore).toBeDefined();
    });

    it('rechaza SECRETARIA si el grupo no existe en su institución', async () => {
      prisma.group.findFirst.mockResolvedValue(null);

      await expect(service.getByGroup(secretariaActor, 999)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('permite ESTUDIANTE si pertenece al grupo', async () => {
      prisma.group.findFirst.mockResolvedValue(null); // not SECRETARIA/SA check skipped
      prisma.studentGroup.findFirst.mockResolvedValue({
        groupId: 10,
        studentId: 20,
      });
      setupRecompute();

      await expect(
        service.getByGroup(estudianteActor, 10),
      ).resolves.toBeDefined();
    });

    it('rechaza ESTUDIANTE si no pertenece al grupo', async () => {
      prisma.group.findFirst.mockResolvedValue(null);
      prisma.studentGroup.findFirst.mockResolvedValue({ groupId: 99 });

      await expect(service.getByGroup(estudianteActor, 10)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  // ─── recomputeGroupPerformance (indirectamente vía getByGroup) ─────

  describe('recomputeGroupPerformance', () => {
    const publicationWhere = {
      groupId: 10,
      group: { institutionId: 100, grade: { institutionId: 100 } },
      subject: { institutionId: 100, deletedAt: null },
      teacher: { institutionId: 100 },
    };

    it.each(['material', 'syllabus', 'recovery'] as const)(
      'scopes %s league counts to coherent institutional history',
      async (kind) => {
        prisma.group.findFirst.mockResolvedValue({ id: 10 });
        setupRecompute();
        const result = await service.getByGroup(secretariaActor, 10);
        expect(result.derivedSignals).toEqual({
          recoveryCompletionRate: null,
          resourcesPerSubject: 0,
          activeSyllabusRate: 0,
        });
        if (kind === 'material') {
          expect(prisma.studyMaterial.count).toHaveBeenCalledWith({
            where: { ...publicationWhere, deletedAt: null },
          });
        } else if (kind === 'syllabus') {
          expect(prisma.syllabus.count).toHaveBeenCalledWith({
            where: { ...publicationWhere, status: 'ACTIVO' },
          });
        } else {
          expect(prisma.recoveryRequest.groupBy).toHaveBeenCalledWith({
            by: ['status'],
            where: {
              ...publicationWhere,
              subject: { institutionId: 100 },
              student: { institutionId: 100 },
              deletedAt: null,
            },
            _count: { _all: true },
          });
        }
      },
    );

    it.each([
      {
        max: 10,
        threshold: 7,
        note: 4,
        normalized: 40,
        approval: 0,
        score: 18,
      },
      {
        max: 5,
        threshold: 3.5,
        note: 3.2,
        normalized: 64,
        approval: 0,
        score: 28.8,
      },
      {
        max: 5,
        threshold: 3.5,
        note: 3.5,
        normalized: 70,
        approval: 100,
        score: 56.5,
      },
    ])(
      'uses the institution policy ($max, $threshold) for grades of $note',
      async ({ max, threshold, note, normalized, approval, score }) => {
        prisma.group.findFirst.mockResolvedValue({ id: 10 });
        setupRecompute({ records: [createRecord(20, 1, { notaFinal: note })] });
        prisma.institutionGradingPolicy.findUnique.mockResolvedValue({
          gradeScaleMax: max,
          passingThreshold: threshold,
        });
        const result = await service.getByGroup(secretariaActor, 10);
        expect(result.scoreBreakdown.promedio.normalized).toBe(normalized);
        expect(result.aprobacion).toBe(approval);
        expect(result.leagueScore).toBe(score);
        expect(prisma.institutionGradingPolicy.findUnique).toHaveBeenCalledWith(
          {
            where: { institutionId: 100 },
            select: {
              gradeScaleMax: true,
              passingThreshold: true,
              gradingMode: true,
              competencyWeights: true,
            },
          },
        );
      },
    );

    it('uses the established default 0–5 scale and 3 passing threshold when there is no policy', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({
        records: [
          createRecord(20, 1, { notaFinal: 2 }),
          createRecord(21, 1, { notaFinal: 4 }),
        ],
      });
      const result = await service.getByGroup(secretariaActor, 10);
      expect(result.promedioGeneral).toBe(3);
      expect(result.aprobacion).toBe(50);
      expect(result.scoreBreakdown.promedio.normalized).toBe(60);
      expect(result.leagueScore).toBe(39.5);
    });

    it.each([
      { gradeScaleMax: 0, passingThreshold: 0 },
      { gradeScaleMax: 5, passingThreshold: 6 },
      { gradeScaleMax: 5, passingThreshold: -1 },
      { gradeScaleMax: Infinity, passingThreshold: 3 },
    ])(
      'refuses invalid grading policy without materializing a misleading result',
      async (policy) => {
        prisma.group.findFirst.mockResolvedValue({ id: 10 });
        setupRecompute();
        prisma.institutionGradingPolicy.findUnique.mockResolvedValue(policy);
        await expect(service.getByGroup(secretariaActor, 10)).rejects.toThrow(
          ConflictException,
        );
        expect(prisma.gradePerformance.upsert).not.toHaveBeenCalled();
        expect(prisma.studentAcademicRecord.findMany).not.toHaveBeenCalled();
      },
    );

    it.each(['SIMPLE', 'COMPETENCY'] as const)(
      'uses the authoritative %s calculation for pending league grades',
      async (gradingMode) => {
        prisma.group.findFirst.mockResolvedValue({ id: 10 });
        setupRecompute({
          records: [createRecord(20, 1, { notaFinal: null })],
          students: [{ id: 100, studentId: 20 }],
        });
        prisma.institutionGradingPolicy.findUnique.mockResolvedValue({
          gradeScaleMax: 5,
          passingThreshold: 3,
          gradingMode,
          competencyWeights: { COGNITIVE: 80, PROCEDURAL: 20 },
        });
        prisma.evaluationGrade.findMany.mockResolvedValue([
          {
            studentGroupId: 100,
            nota: 2,
            academicEvaluation: {
              academicOfferingId: 200,
              porcentaje: 80,
              competencyCategory: 'COGNITIVE',
            },
          },
          {
            studentGroupId: 100,
            nota: 4,
            academicEvaluation: {
              academicOfferingId: 200,
              porcentaje: 20,
              competencyCategory: 'PROCEDURAL',
            },
          },
        ]);
        const result = await service.getByGroup(secretariaActor, 10);
        expect(result.promedioGeneral).toBe(2.4);
        expect(result.aprobacion).toBe(0);
        expect(result.leagueScore).toBe(21.6);
      },
    );

    it('does not invent a competency result from uncategorized or zero-weight categories', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({
        records: [createRecord(20, 1, { notaFinal: null })],
        students: [{ id: 100, studentId: 20 }],
      });
      prisma.institutionGradingPolicy.findUnique.mockResolvedValue({
        gradeScaleMax: 5,
        passingThreshold: 3,
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: 100, PROCEDURAL: 0 },
      });
      prisma.evaluationGrade.findMany.mockResolvedValue([
        {
          studentGroupId: 100,
          nota: 5,
          academicEvaluation: {
            academicOfferingId: 200,
            porcentaje: null,
            competencyCategory: null,
          },
        },
        {
          studentGroupId: 100,
          nota: 4,
          academicEvaluation: {
            academicOfferingId: 200,
            porcentaje: null,
            competencyCategory: 'PROCEDURAL',
          },
        },
      ]);
      const result = await service.getByGroup(secretariaActor, 10);
      expect(result.promedioGeneral).toBeNull();
      expect(result.aprobacion).toBeNull();
      expect(result.leagueScore).toBe(0);
    });

    it('refuses to produce a league snapshot from invalid active competency weights', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({ records: [createRecord(20, 1, { notaFinal: null })] });
      prisma.institutionGradingPolicy.findUnique.mockResolvedValue({
        gradeScaleMax: 5,
        passingThreshold: 3,
        gradingMode: 'COMPETENCY',
        competencyWeights: { COGNITIVE: -10, PROCEDURAL: 110 },
      });
      await expect(service.getByGroup(secretariaActor, 10)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.studentAcademicRecord.findMany).not.toHaveBeenCalled();
      expect(prisma.gradePerformance.upsert).not.toHaveBeenCalled();
    });

    it('does not use dormant invalid competency weights in SIMPLE mode', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({ records: [createRecord(20, 1, { notaFinal: 4 })] });
      prisma.institutionGradingPolicy.findUnique.mockResolvedValue({
        gradeScaleMax: 5,
        passingThreshold: 3,
        gradingMode: 'SIMPLE',
        competencyWeights: { COGNITIVE: -10, PROCEDURAL: 110 },
      });
      expect(await service.getByGroup(secretariaActor, 10)).toMatchObject({
        promedioGeneral: 4,
        leagueScore: 61,
      });
    });

    it('does not award absence recovery when no academic records remain', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({
        records: [],
        previousPerformance: {
          promedioGeneral: 4,
          aprobacion: 100,
          inasistenciasJustificadas: 4,
          inasistenciasInjustificadas: 2,
          topStudents: [],
        },
      });
      const result = await service.getByGroup(secretariaActor, 10);
      expect(result.inasistenciasJustificadas).toBeNull();
      expect(result.inasistenciasInjustificadas).toBeNull();
      expect(result.reduccionAusencias).toBeNull();
      expect(result.leagueScore).toBe(0);
      expect(result.metricEvidence).toEqual({
        progressSource: 'SUBJECT_PROGRESS',
        progressAverage: null,
        highestSubjectProgressAverage: null,
        progressRecordCount: 0,
        academicRecordCount: 0,
        attendanceRate: null,
      });
    });

    it('distinguishes registered progress including zero from unknown attendance and invalid legacy values', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      const first = createRecord(20, 1, { notaFinal: 4, progresoMateria: 0 });
      first.inasistenciasJustificadas = 5;
      setupRecompute({
        records: [
          first,
          createRecord(21, 2, { notaFinal: 4, progresoMateria: 80 }),
          createRecord(22, 2, { notaFinal: 4, progresoMateria: null }),
          createRecord(23, 3, { notaFinal: 4, progresoMateria: 110 }),
          createRecord(24, 3, { notaFinal: 4, progresoMateria: NaN }),
        ],
      });
      const result = await service.getByGroup(secretariaActor, 10);
      expect(result.metricEvidence).toEqual({
        progressSource: 'SUBJECT_PROGRESS',
        progressAverage: 40,
        highestSubjectProgressAverage: 80,
        progressRecordCount: 2,
        academicRecordCount: 5,
        attendanceRate: null,
      });
      expect(result.asistenciaPromedio).toBe(40);
      expect(result.porcentajeCursoMayorAsistencia).toBe(80);
      expect(result.inasistenciasJustificadas).toBe(5);
      expect(result.leagueScore).toBe(71);
    });

    it('repeated reads of unchanged facts keep the score, trend and variation without rewriting the snapshot', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      const record = createRecord(20, 1, { notaFinal: 4, progresoMateria: 80 });
      record.inasistenciasJustificadas = 2;
      setupRecompute({
        records: [record],
        students: [{ id: 100, studentId: 20 }],
        previousPerformance: {
          id: 1,
          promedioGeneral: 3,
          aprobacion: 50,
          inasistenciasJustificadas: 4,
          inasistenciasInjustificadas: 0,
          topStudents: [{ fullName: 'Anterior', average: 3, rank: 1 }],
        },
      });
      const first = await service.getByGroup(secretariaActor, 10);
      expect(first.leagueScore).toBe(83.5);
      expect(first.reduccionAusencias).toBe(50);
      expect(first.tendenciaGeneral).toBe('POSITIVA');
      prisma.gradePerformance.findUnique.mockResolvedValue({
        ...first,
        topStudents: [{ fullName: 'Test User', average: 4, rank: 1 }],
      });
      const second = await service.getByGroup(secretariaActor, 10);
      expect(second.leagueScore).toBe(first.leagueScore);
      expect(second.reduccionAusencias).toBe(first.reduccionAusencias);
      expect(second.tendenciaGeneral).toBe(first.tendenciaGeneral);
      expect(second.variacionPromedio).toBe(1);
      expect(second.variacionAprobacion).toBe(50);
      expect(second.updatedAt).toEqual(first.updatedAt);
      expect(second).not.toHaveProperty('topStudents');
      expect(prisma.gradePerformance.upsert).toHaveBeenCalledTimes(1);
      expect(prisma.performanceTopStudent.deleteMany).toHaveBeenCalledTimes(1);
      expect(prisma.performanceTopStudent.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.studentGroup.findMany).not.toHaveBeenCalled();
      expect(prisma.evaluationGrade.findMany).not.toHaveBeenCalled();
      expect(prisma.studentAcademicRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ subject: { institutionId: 100 } }),
          select: expect.not.objectContaining({ observaciones: true }),
        }),
      );
    });

    it('keeps each last change independently when another fact changes, and never downloads recovery rows', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      const record = createRecord(20, 1, { notaFinal: 4, progresoMateria: 80 });
      record.inasistenciasJustificadas = 2;
      setupRecompute({
        records: [record],
        students: [{ id: 100, studentId: 20 }],
        previousPerformance: {
          promedioGeneral: 3,
          aprobacion: 50,
          inasistenciasJustificadas: 4,
          inasistenciasInjustificadas: 0,
          topStudents: [],
        },
      });
      prisma.recoveryRequest.groupBy.mockResolvedValue([
        { status: 'COMPLETED', _count: { _all: 3 } },
        { status: 'PENDING', _count: { _all: 2 } },
      ]);
      const first = await service.getByGroup(secretariaActor, 10);
      prisma.gradePerformance.findUnique.mockResolvedValue({
        ...first,
        topStudents: [{ fullName: 'Test User', average: 4, rank: 1 }],
      });
      record.notaFinal = 3.5;
      const second = await service.getByGroup(secretariaActor, 10);
      expect(second.variacionPromedio).toBe(-0.5);
      expect(second.variacionAprobacion).toBe(50);
      expect(second.reduccionAusencias).toBe(50);
      expect(second.derivedSignals.recoveryCompletionRate).toBe(60);
      expect(prisma.recoveryRequest.findMany).not.toHaveBeenCalled();
      expect(prisma.gradePerformance.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'RepeatableRead',
      });
    });

    it('treats zero variation as neutral and does not rewrite unchanged top students', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      const record = createRecord(20, 1, { notaFinal: 4, progresoMateria: 80 });
      record.inasistenciasJustificadas = 2;
      setupRecompute({
        records: [record],
        students: [{ id: 100, studentId: 20 }],
        previousPerformance: {
          id: 1,
          promedioGeneral: 4,
          aprobacion: 100,
          variacionPromedio: 0,
          variacionAprobacion: 0,
          inasistenciasJustificadas: 2,
          inasistenciasInjustificadas: 0,
          reduccionAusencias: 0,
          tendenciaGeneral: 'EN_RIESGO',
          topStudents: [{ fullName: 'Test User', average: 4, rank: 1 }],
        },
      });
      const result = await service.getByGroup(secretariaActor, 10);
      expect(result.tendenciaGeneral).toBe('MIXTA');
      expect(result.variacionPromedio).toBe(0);
      expect(result.reduccionAusencias).toBe(0);
      expect(prisma.gradePerformance.upsert).toHaveBeenCalledTimes(1);
      expect(prisma.performanceTopStudent.deleteMany).not.toHaveBeenCalled();
      expect(prisma.performanceTopStudent.createMany).not.toHaveBeenCalled();
    });

    it('stably orders tied students and refreshes only changed children under the root write', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      const firstStudent = createRecord(20, 1, {
        notaFinal: 4,
        progresoMateria: 80,
      });
      const secondStudent = createRecord(21, 1, {
        notaFinal: 4,
        progresoMateria: 80,
      });
      firstStudent.student.nombres = 'A';
      secondStudent.student.nombres = 'B';
      setupRecompute({
        records: [secondStudent, firstStudent],
        students: [
          { id: 101, studentId: 21 },
          { id: 100, studentId: 20 },
        ],
      });
      const first = await service.getByGroup(secretariaActor, 10);
      expect(prisma.performanceTopStudent.createMany).toHaveBeenLastCalledWith({
        data: [
          { gradePerformanceId: 1, fullName: 'A User', average: 4, rank: 1 },
          { gradePerformanceId: 1, fullName: 'B User', average: 4, rank: 2 },
        ],
      });
      prisma.gradePerformance.findUnique.mockResolvedValue({
        ...first,
        topStudents: [
          { fullName: 'B User', average: 4, rank: 1 },
          { fullName: 'A User', average: 4, rank: 2 },
        ],
      });
      const second = await service.getByGroup(secretariaActor, 10);
      expect(second.leagueScore).toBe(first.leagueScore);
      expect(second).not.toHaveProperty('topStudents');
      expect(prisma.gradePerformance.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.performanceTopStudent.deleteMany).toHaveBeenCalledTimes(1);
      expect(prisma.performanceTopStudent.createMany).toHaveBeenCalledTimes(2);
      prisma.gradePerformance.findUnique.mockResolvedValue({
        ...second,
        topStudents: [
          { fullName: 'A User', average: 4, rank: 1 },
          { fullName: 'B User', average: 4, rank: 2 },
        ],
      });
      await service.getByGroup(secretariaActor, 10);
      expect(prisma.gradePerformance.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.performanceTopStudent.createMany).toHaveBeenCalledTimes(2);
    });

    it('retries the whole snapshot on serialization conflict, not only the last write', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute();
      prisma.$transaction.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('concurrent snapshot', {
          code: 'P2034',
          clientVersion: '7.10.1',
        }),
      );
      await expect(
        service.getByGroup(secretariaActor, 10),
      ).resolves.toBeDefined();
      expect(prisma.$transaction).toHaveBeenCalledTimes(2);
      expect(prisma.gradePerformance.upsert).toHaveBeenCalledTimes(1);
      expect(prisma.performanceTopStudent.deleteMany).not.toHaveBeenCalled();
    });

    it('stops after bounded conflict retries and propagates unrelated failures', async () => {
      const conflict = new Prisma.PrismaClientKnownRequestError('busy', {
        code: 'P2034',
        clientVersion: '7.10.1',
      });
      prisma.$transaction.mockRejectedValue(conflict);
      await expect(service.getByGroup(secretariaActor, 10)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.$transaction).toHaveBeenCalledTimes(3);
      prisma.$transaction
        .mockClear()
        .mockRejectedValue(new Error('Fixture unrelated'));
      await expect(service.getByGroup(secretariaActor, 10)).rejects.toThrow(
        'Fixture unrelated',
      );
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('calcula performance con registros vacíos', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({ records: [], students: [] });

      const result = await service.getByGroup(secretariaActor, 10);

      expect(result.promedioGeneral).toBeNull();
      expect(result.aprobacion).toBeNull();
      expect(result.tendenciaGeneral).toBeDefined();
    });

    it('calcula promedioGeneral correctamente con registros', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({
        records: [
          createRecord(20, 1, { notaFinal: 4.0, progresoMateria: 80 }),
          createRecord(21, 1, { notaFinal: 3.5, progresoMateria: 90 }),
        ],
        students: [
          { id: 100, studentId: 20 },
          { id: 101, studentId: 21 },
        ],
      });

      const result = await service.getByGroup(secretariaActor, 10);

      expect(result.promedioGeneral).toBe(3.75);
    });

    it('queries fallback grades only for students without a finalized result and preserves zero', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      const finalized = createRecord(20, 1, {
        notaFinal: 0,
        progresoMateria: 80,
      });
      const pending = createRecord(21, 1, {
        notaFinal: null,
        progresoMateria: 90,
      });
      setupRecompute({
        records: [finalized, pending],
        students: [{ id: 101, studentId: 21 }],
      });
      prisma.evaluationGrade.findMany.mockResolvedValue([
        {
          studentGroupId: 101,
          nota: 4,
          academicEvaluation: { academicOfferingId: 200 },
        },
      ]);
      const result = await service.getByGroup(secretariaActor, 10);
      expect(result.promedioGeneral).toBe(2);
      expect(prisma.studentGroup.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            studentId: { in: [21] },
            groupId: 10,
            academicPeriodId: 5,
          }),
        }),
      );
      expect(prisma.evaluationGrade.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            studentGroupId: { in: [101] },
            academicEvaluation: { academicOfferingId: { in: [200] } },
          },
        }),
      );
    });

    it('incluye scoreBreakdown con valores normalizados', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({
        records: [
          createRecord(20, 1, {
            notaFinal: 4.0,
            progresoMateria: 85,
          }),
        ],
        students: [{ id: 100, studentId: 20 }],
      });

      const result = await service.getByGroup(secretariaActor, 10);

      expect(result.scoreBreakdown).toBeDefined();
      expect(result.scoreBreakdown.promedio.weight).toBe(0.45);
      expect(result.scoreBreakdown.asistencia.weight).toBe(0.25);
      expect(result.scoreBreakdown.aprobacion.weight).toBe(0.25);
    });

    it('calcula tendencia MIXTA cuando no hay datos previos', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({
        records: [createRecord(20, 1, { notaFinal: 3.0 })],
        students: [{ id: 100, studentId: 20 }],
        previousPerformance: null,
      });

      const result = await service.getByGroup(secretariaActor, 10);

      expect(['MIXTA', 'ESTABLE', 'EN_RIESGO']).toContain(
        result.tendenciaGeneral,
      );
    });

    it('detecta mejorAsignatura correctamente', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute({
        records: [
          createRecord(20, 1, { notaFinal: 4.5 }, 'Matemáticas'),
          createRecord(20, 2, { notaFinal: 3.0 }, 'Español'),
        ],
        students: [{ id: 100, studentId: 20 }],
      });

      const result = await service.getByGroup(secretariaActor, 10);

      expect(result.mejorAsignatura).toBe('Matemáticas');
    });

    it('no materializa una liga si hay dos períodos activos', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      setupRecompute();
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 5 }, { id: 6 }]);
      await expect(service.getByGroup(secretariaActor, 10)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.gradePerformance.upsert).not.toHaveBeenCalled();
      expect(prisma.performanceTopStudent.createMany).not.toHaveBeenCalled();
    });

    it('lanza NotFoundException si no hay período activo', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        institutionId: 100,
        grade: { id: 1 },
        _count: { subjects: 0 },
      });
      prisma.academicPeriod.findMany.mockResolvedValue([]);

      const result = service.getByGroup(secretariaActor, 10);
      await expect(result).rejects.toThrow(NotFoundException);
      await expect(result).rejects.toThrow(
        'No hay período académico activo. Contacta a Secretaría.',
      );
    });

    it('lanza NotFoundException si el grupo no existe en recompute', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findUnique.mockResolvedValue(null);

      await expect(service.getByGroup(secretariaActor, 10)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─── getGradeRanking ──────────────────────────────────────────────────

  describe('getGradeRanking', () => {
    it('retorna ranking ordenado por score', async () => {
      // ensureCanViewGradePerformance — SECRETARIA
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      // findMany para el ranking
      prisma.group.findMany.mockResolvedValue([
        {
          id: 10,
          nombre: '1A',
          gradeId: 1,
          grade: { id: 1, nombre: 'Primero' },
        },
        {
          id: 11,
          nombre: '1B',
          gradeId: 1,
          grade: { id: 1, nombre: 'Primero' },
        },
      ]);

      // Cada grupo llama a recomputeGroupPerformance
      prisma.group.findUnique
        .mockResolvedValueOnce({
          id: 10,
          institutionId: 100,
          grade: { id: 1 },
          _count: { subjects: 1 },
        })
        .mockResolvedValueOnce({
          id: 11,
          institutionId: 100,
          grade: { id: 1 },
          _count: { subjects: 1 },
        });

      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 5 }]);

      prisma.gradePerformance.findUnique.mockResolvedValue(null);
      prisma.studentAcademicRecord.findMany.mockResolvedValue([]);
      prisma.studentGroup.findMany.mockResolvedValue([]);
      prisma.evaluationGrade.findMany.mockResolvedValue([]);
      prisma.studyMaterial.count.mockResolvedValue(0);
      prisma.syllabus.count.mockResolvedValue(0);
      prisma.recoveryRequest.groupBy.mockResolvedValue([]);
      prisma.gradePerformance.upsert.mockResolvedValue({
        id: 1,
        groupId: 10,
        promedioGeneral: null,
        asistenciaPromedio: null,
        aprobacion: null,
        mejorAsignatura: null,
        inasistenciasJustificadas: 0,
        inasistenciasInjustificadas: 0,
        porcentajeCursoMayorAsistencia: null,
        variacionPromedio: null,
        variacionAprobacion: null,
        reduccionAusencias: null,
        tendenciaGeneral: 'MIXTA',
      });
      prisma.performanceTopStudent.deleteMany.mockResolvedValue({ count: 0 });

      const result = await service.getGradeRanking(secretariaActor, 1);

      expect(result).toHaveLength(2);
      expect(result[0]).toHaveProperty('score');
      expect(result[0]).toHaveProperty('scoreBreakdown');
    });

    it('caps concurrent group snapshots at four and preserves one active period for the ranking', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      const groups = Array.from({ length: 9 }, (_, i) => ({
        id: i + 10,
        nombre: 'Grupo ' + i,
        gradeId: 1,
        grade: { nombre: 'Primero' },
      }));
      prisma.group.findMany.mockResolvedValue(groups);
      setupRecompute();
      let inFlight = 0;
      let peak = 0;
      prisma.group.findUnique.mockImplementation(async () => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 6));
        inFlight--;
        return { id: 10, institutionId: 100, _count: { subjects: 1 } };
      });
      const result = await service.getGradeRanking(secretariaActor, 1);
      expect(result).toHaveLength(9);
      expect(peak).toBe(4);
      expect(prisma.group.findUnique).toHaveBeenCalledTimes(9);
      expect(prisma.academicPeriod.findMany).toHaveBeenCalledTimes(10);
      expect(prisma.$transaction).toHaveBeenCalledTimes(10);
    });

    it('rejects a ranking rather than mixing groups across a period transition', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findMany.mockResolvedValue([
        {
          id: 10,
          nombre: 'Primero A',
          gradeId: 1,
          grade: { nombre: 'Primero' },
        },
      ]);
      setupRecompute();
      prisma.academicPeriod.findMany
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ id: 6 }]);
      await expect(service.getGradeRanking(secretariaActor, 1)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.gradePerformance.upsert).not.toHaveBeenCalled();
    });

    it('rejects ranking if the grading policy changes between snapshots', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findMany.mockResolvedValue([
        {
          id: 10,
          nombre: 'Primero A',
          gradeId: 1,
          grade: { nombre: 'Primero' },
        },
      ]);
      setupRecompute();
      prisma.institutionGradingPolicy.findUnique
        .mockResolvedValueOnce({ gradeScaleMax: 5, passingThreshold: 3 })
        .mockResolvedValueOnce({ gradeScaleMax: 5, passingThreshold: 3.5 });
      await expect(service.getGradeRanking(secretariaActor, 1)).rejects.toThrow(
        'La política de calificación cambió. Actualiza las ligas.',
      );
      expect(prisma.gradePerformance.upsert).not.toHaveBeenCalled();
    });

    it.each([
      {
        changedMode: 'SIMPLE',
        changedWeights: { COGNITIVE: 80, PROCEDURAL: 20 },
      },
      {
        changedMode: 'COMPETENCY',
        changedWeights: { COGNITIVE: 20, PROCEDURAL: 80 },
      },
    ])(
      'rejects ranking if mode or relevant category weights change',
      async ({ changedMode, changedWeights }) => {
        prisma.group.findFirst.mockResolvedValue({ id: 10 });
        prisma.group.findMany.mockResolvedValue([
          {
            id: 10,
            nombre: 'Primero A',
            gradeId: 1,
            grade: { nombre: 'Primero' },
          },
        ]);
        setupRecompute();
        prisma.institutionGradingPolicy.findUnique
          .mockResolvedValueOnce({
            gradeScaleMax: 5,
            passingThreshold: 3,
            gradingMode: 'COMPETENCY',
            competencyWeights: { COGNITIVE: 80, PROCEDURAL: 20 },
          })
          .mockResolvedValueOnce({
            gradeScaleMax: 5,
            passingThreshold: 3,
            gradingMode: changedMode,
            competencyWeights: changedWeights,
          });
        await expect(
          service.getGradeRanking(secretariaActor, 1),
        ).rejects.toThrow(
          'La política de calificación cambió. Actualiza las ligas.',
        );
        expect(prisma.gradePerformance.upsert).not.toHaveBeenCalled();
      },
    );

    it('rechaza ESTUDIANTE sin grupo en el grado', async () => {
      prisma.group.findFirst.mockResolvedValue(null); // skip SECRETARIA/SA
      prisma.$queryRaw.mockResolvedValue([{ allowed: false }]); // skip PROFESOR
      prisma.studentGroup.findFirst.mockResolvedValue({
        group: { gradeId: 99 },
      });

      await expect(service.getGradeRanking(estudianteActor, 1)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  // ─── getStudentAcademic ───────────────────────────────────────────────

  describe('getStudentAcademic', () => {
    it('retorna datos académicos del estudiante propio', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        nombres: 'Juan',
        apellidos: 'Lopez',
        email: 'juan@t.co',
        institutionId: 100,
      });
      prisma.studentGroup.findFirst.mockResolvedValue({
        id: 100,
        studentId: 20,
        groupId: 10,
        academicPeriodId: 5,
        group: { id: 10, nombre: '1A', grade: { id: 1, nombre: 'Primero' } },
      });
      prisma.studentAcademicRecord.findMany.mockResolvedValue([
        {
          id: 1,
          studentId: 20,
          groupId: 10,
          subjectId: 1,
          notaFinal: 4.0,
          progresoMateria: 85,
          inasistenciasJustificadas: 1,
          inasistenciasInjustificadas: 2,
          observaciones: null,
          updatedAt: new Date(),
          academicOfferingId: 200,
          subject: { id: 1, nombre: 'Matemáticas' },
        },
      ]);
      prisma.evaluationGrade.findMany.mockResolvedValue([]);

      const result = await service.getStudentAcademic(estudianteActor, 20);

      expect(result.student.id).toBe(20);
      expect(result.summary.promedioGeneral).toBe(4);
      expect(result.records).toHaveLength(1);
    });

    it('incluye academicPeriod, termSlotsAvailable derivado y simulatorInputs cuando v=2', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 20,
        nombres: 'Juan',
        apellidos: 'Lopez',
        email: 'juan@t.co',
        institutionId: 100,
      });
      prisma.studentGroup.findFirst.mockResolvedValue({
        id: 100,
        studentId: 20,
        groupId: 10,
        academicPeriodId: 5,
        group: { id: 10, nombre: '1A', grade: { id: 1, nombre: 'Primero' } },
      });
      prisma.studentAcademicRecord.findMany.mockResolvedValue([
        {
          id: 1,
          publicId: 'rec-1',
          studentId: 20,
          groupId: 10,
          subjectId: 1,
          notaFinal: null,
          progresoMateria: 85,
          inasistenciasJustificadas: 1,
          inasistenciasInjustificadas: 2,
          observaciones: null,
          updatedAt: new Date(),
          academicOfferingId: 200,
          subject: { id: 1, nombre: 'Matemáticas' },
        },
      ]);
      prisma.academicPeriod.findMany.mockResolvedValue([
        {
          id: 5,
          nombre: '2026',
          codigo: '2026-T1',
          tipo: 'TERM',
          estado: 'ACTIVE',
          fechaInicio: new Date(),
          fechaFin: new Date(),
          fechaCierre: null,
        },
      ]);
      (prisma as any).institutionGradingPolicy = {
        findUnique: jest
          .fn()
          .mockResolvedValue({ gradeScaleMax: 5, passingThreshold: 3.0 }),
      };
      prisma.evaluationGrade.findMany.mockResolvedValue([
        {
          id: 400,
          academicEvaluationId: 300,
          nota: 4.0,
          updatedAt: new Date(),
          updatedByTeacherId: 1,
          academicEvaluation: {
            id: 300,
            titulo: 'Parcial 1',
            tipo: 'PARCIAL',
            orden: 1,
            termSlot: 1,
            porcentaje: null,
            academicOfferingId: 200,
          },
        },
      ]);

      const result = await service.getStudentAcademic(estudianteActor, 20, 2);

      expect(result.academicPeriod?.id).toBe(5);
      expect(result.termSlotsAvailable).toEqual([1]);
      expect(result.simulatorInputs.termSlotsAvailable).toEqual([1]);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      });
      expect(prisma.academicOffering.findMany).not.toHaveBeenCalled();
      expect(result.simulatorInputs.gradeScaleMax).toBe(5);
      expect(result.simulatorInputs.passingThreshold).toBe(3.0);
      expect(result.records[0].evaluaciones).toHaveLength(1);
    });

    it.each(['SIMPLE', 'COMPETENCY'] as const)(
      'v2 pondera igual en grupo y estudiante sin definitiva (%s)',
      async (gradingMode) => {
        prisma.user.findUnique.mockResolvedValue({
          id: 20,
          institutionId: 100,
        });
        prisma.studentGroup.findFirst.mockResolvedValue({
          id: 100,
          studentId: 20,
          groupId: 10,
          academicPeriodId: 5,
          group: { id: 10, nombre: '1A', grade: { id: 1, nombre: 'Primero' } },
        });
        prisma.studentAcademicRecord.findMany.mockResolvedValue([
          {
            studentId: 20,
            subjectId: 1,
            notaFinal: null,
            academicOfferingId: 200,
            subject: { id: 1, nombre: 'Matemáticas' },
            inasistenciasJustificadas: 0,
            inasistenciasInjustificadas: 0,
          },
        ]);
        prisma.academicPeriod.findMany.mockResolvedValue([
          {
            id: 5,
            estado: 'ACTIVE',
          },
        ]);
        (prisma as any).institutionGradingPolicy = { findUnique: jest.fn() };
        (prisma as any).institutionGradingPolicy.findUnique.mockResolvedValue({
          gradingMode,
          competencyWeights: { COGNITIVE: 80, PROCEDURAL: 20 },
          gradeScaleMax: 5,
          passingThreshold: 3.5,
        });
        const entries = [2, 4].map((nota, i) => ({
          studentGroupId: 100,
          nota,
          academicEvaluation: {
            id: 300 + i,
            academicOfferingId: 200,
            orden: i + 1,
            titulo: 'Parcial ' + (i + 1),
            tipo: 'PARCIAL',
            termSlot: 1,
            porcentaje: i === 0 ? 80 : 20,
            competencyCategory: i === 0 ? 'COGNITIVE' : 'PROCEDURAL',
          },
        }));
        prisma.evaluationGrade.findMany.mockResolvedValue(entries);
        const weighted = await service.getStudentAcademic(
          estudianteActor,
          20,
          2,
        );
        expect(weighted.records[0].promedioMateria).toBe(2.4);
        expect(weighted.summary.promedioGeneral).toBe(2.4);
        prisma.group.findFirst.mockResolvedValue({ id: 10 });
        prisma.group.findUnique.mockResolvedValue({
          id: 10,
          nombre: '1A',
          institutionId: 100,
          grade: { id: 1, nombre: 'Primero' },
          subjects: [{ subject: { id: 1, nombre: 'Matemáticas' } }],
        });
        prisma.studentGroup.findMany.mockResolvedValue([
          { id: 100, studentId: 20, student: { id: 20 } },
        ]);
        const group = await service.getGroupAcademicOverview(
          secretariaActor,
          10,
          2,
        );
        expect(group.students[0].records[0].promedioMateria).toBe(2.4);
        expect(
          group.students[0].records[0].evaluaciones[0].competencyCategory,
        ).toBe('COGNITIVE');
        const legacy = await service.getStudentAcademic(estudianteActor, 20, 1);
        expect(legacy.records[0].promedioMateria).toBe(3);
        expect(group.stats).toMatchObject({
          groupAverage: 2.4,
          passingThreshold: 3.5,
          approvedCount: 0,
        });
      },
    );

    it.each([
      { gradeScaleMax: 0, passingThreshold: 3 },
      { gradeScaleMax: 4, passingThreshold: 4.5 },
      { gradeScaleMax: NaN, passingThreshold: 3 },
    ])(
      'rechaza escala institucional inválida en la consulta v2 (%j)',
      async (policy) => {
        prisma.user.findUnique.mockResolvedValue({
          id: 20,
          institutionId: 100,
        });
        prisma.academicPeriod.findMany.mockResolvedValue([
          { id: 5, estado: 'ACTIVE' },
        ]);
        prisma.studentGroup.findFirst.mockResolvedValue({
          id: 100,
          groupId: 10,
          academicPeriodId: 5,
          group: { id: 10, nombre: '1A', grade: { id: 1, nombre: 'Primero' } },
        });
        prisma.institutionGradingPolicy.findUnique.mockResolvedValue({
          ...policy,
          gradingMode: 'SIMPLE',
        });
        prisma.studentAcademicRecord.findMany.mockResolvedValue([]);
        await expect(
          service.getStudentAcademic(estudianteActor, 20, 2),
        ).rejects.toThrow(ConflictException);
        expect(prisma.studentAcademicRecord.findMany).not.toHaveBeenCalled();
      },
    );

    it('rechaza ESTUDIANTE viendo otro estudiante', async () => {
      await expect(
        service.getStudentAcademic(estudianteActor, 999),
      ).rejects.toThrow(ForbiddenException);
    });

    it('lanza NotFoundException si el estudiante no existe', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 30 }); // ensureCanView pass
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.getStudentAcademic(secretariaActor, 30),
      ).rejects.toThrow(NotFoundException);
    });

    it('lanza NotFoundException si el estudiante no tiene grupo', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 30 });
      prisma.user.findUnique.mockResolvedValue({
        id: 30,
        nombres: 'Test',
        apellidos: 'User',
        email: 't@t.co',
        institutionId: 100,
      });
      prisma.studentGroup.findFirst.mockResolvedValue(null);

      await expect(
        service.getStudentAcademic(secretariaActor, 30),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── getGroupAcademicOverview ─────────────────────────────────────────

  describe('getGroupAcademicOverview', () => {
    it('retorna overview del grupo con estudiantes', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 5 }]);
      // ensureCanManageGroupAcademic — SECRETARIA
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        nombre: '1A',
        institutionId: 100,
        grade: { id: 1, nombre: 'Primero' },
        subjects: [{ subject: { id: 1, nombre: 'Mat' } }],
      });
      prisma.studentGroup.findMany.mockResolvedValue([
        {
          id: 100,
          student: {
            id: 20,
            nombres: 'Juan',
            apellidos: 'Lopez',
            email: 'j@t.co',
          },
        },
      ]);
      prisma.studentAcademicRecord.findMany.mockResolvedValue([
        {
          id: 1,
          studentId: 20,
          groupId: 10,
          subjectId: 1,
          notaFinal: 4.0,
          progresoMateria: 85,
          inasistenciasJustificadas: 0,
          inasistenciasInjustificadas: 1,
          observaciones: null,
          updatedAt: new Date(),
          academicOfferingId: 200,
          subject: { id: 1, nombre: 'Mat' },
        },
      ]);
      prisma.evaluationGrade.findMany.mockResolvedValue([]);

      const result = await service.getGroupAcademicOverview(
        secretariaActor,
        10,
      );

      expect(result.group.id).toBe(10);
      expect(result.students).toHaveLength(1);
      expect(result.subjects).toHaveLength(1);
    });

    it('incluye academicPeriod y termSlotsAvailable cuando v=2', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        nombre: '1A',
        institutionId: 100,
        grade: { id: 1, nombre: 'Primero' },
        subjects: [{ subject: { id: 1, nombre: 'Mat' } }],
      });
      prisma.studentGroup.findMany.mockResolvedValue([]);
      prisma.studentAcademicRecord.findMany.mockResolvedValue([]);
      prisma.evaluationGrade.findMany.mockResolvedValue([]);
      prisma.academicPeriod.findMany.mockResolvedValue([
        {
          id: 5,
          nombre: '2026',
          codigo: '2026-T1',
          tipo: 'TERM',
          estado: 'ACTIVE',
          fechaInicio: new Date(),
          fechaFin: new Date(),
          fechaCierre: null,
        },
      ]);

      const result = await service.getGroupAcademicOverview(
        secretariaActor,
        10,
        2,
      );

      expect(result.academicPeriod?.id).toBe(5);
      expect(result.termSlotsAvailable).toEqual([1, 2, 3, 4]);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      });
      expect(prisma.studentGroup.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ academicPeriodId: 5 }),
        }),
      );
    });

    it('rechaza dos períodos activos sin mezclar matrícula ni notas', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findUnique.mockResolvedValue({
        id: 10,
        nombre: '1A',
        institutionId: 100,
        grade: { id: 1, nombre: 'Primero' },
        subjects: [],
      });
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 5 }, { id: 6 }]);
      await expect(
        service.getGroupAcademicOverview(secretariaActor, 10, 2),
      ).rejects.toThrow(ConflictException);
      expect(prisma.studentGroup.findMany).not.toHaveBeenCalled();
      expect(prisma.studentAcademicRecord.findMany).not.toHaveBeenCalled();
      prisma.user.findUnique.mockResolvedValue({ id: 20, institutionId: 100 });
      await expect(
        service.getStudentAcademic(estudianteActor, 20, 2),
      ).rejects.toThrow(ConflictException);
      expect(prisma.studentGroup.findFirst).not.toHaveBeenCalled();
    });

    it('usa el cliente transaccional también para autorización, período y lecturas', async () => {
      const tx = {
        ...prisma,
        group: {
          ...prisma.group,
          findFirst: jest.fn().mockResolvedValue({ id: 10 }),
          findUnique: jest.fn().mockResolvedValue({
            id: 10,
            nombre: '1A',
            institutionId: 100,
            grade: { id: 1, nombre: 'Primero' },
            subjects: [],
          }),
        },
        academicPeriod: {
          findMany: jest.fn().mockResolvedValue([{ id: 5, estado: 'ACTIVE' }]),
          findFirst: jest.fn(),
        },
        studentGroup: {
          ...prisma.studentGroup,
          findMany: jest.fn().mockResolvedValue([]),
        },
        institutionGradingPolicy: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      };
      prisma.$transaction.mockImplementation((operation) => operation(tx));
      const result = await service.getGroupAcademicOverview(
        secretariaActor,
        10,
        2,
      );
      expect(result.academicPeriod?.id).toBe(5);
      expect(tx.group.findFirst).toHaveBeenCalledTimes(1);
      expect(tx.group.findUnique).toHaveBeenCalledTimes(1);
      expect(tx.academicPeriod.findMany).toHaveBeenCalledTimes(1);
      expect(tx.studentGroup.findMany).toHaveBeenCalledTimes(1);
      expect(tx.institutionGradingPolicy.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.group.findFirst).not.toHaveBeenCalled();
      expect(prisma.group.findUnique).not.toHaveBeenCalled();
      expect(prisma.academicPeriod.findMany).not.toHaveBeenCalled();
      expect(prisma.studentGroup.findMany).not.toHaveBeenCalled();
      expect(prisma.institutionGradingPolicy.findUnique).not.toHaveBeenCalled();
      expect(prisma.studentAcademicRecord.findMany).not.toHaveBeenCalled();
    });

    it('lanza NotFoundException si el grupo no existe', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.group.findUnique.mockResolvedValue(null);

      await expect(
        service.getGroupAcademicOverview(secretariaActor, 10),
      ).rejects.toThrow(NotFoundException);
    });

    it('rechaza PROFESOR sin asignación al grupo', async () => {
      prisma.group.findFirst.mockResolvedValue(null); // not director
      prisma.$queryRaw.mockResolvedValue([]);

      await expect(
        service.getGroupAcademicOverview(profesorActor, 10),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── upsertStudentAcademic ────────────────────────────────────────────

  describe('upsertStudentAcademic', () => {
    const mockWriteTransaction = (periods = [{ id: 5 }]) => {
      prisma.$transaction.mockImplementation((operation) => operation(prisma));
      prisma.$queryRaw.mockReset();
      prisma.$queryRaw
        .mockResolvedValueOnce([
          {
            id: 1,
            role: UserRole.SECRETARIA,
            institutionId: 100,
            authVersion: 0,
          },
          {
            id: 20,
            role: UserRole.ESTUDIANTE,
            institutionId: 100,
            authVersion: 0,
          },
        ])
        .mockResolvedValueOnce([
          { id: 100, activa: true, authVersion: 0, deletedAt: null },
        ])
        .mockResolvedValueOnce([{ id: 10, directorId: null }])
        .mockResolvedValueOnce(periods)
        .mockResolvedValueOnce([{ id: 50 }])
        .mockResolvedValueOnce([{ id: 200 }]);
      prisma.studentAcademicRecord.findUnique.mockResolvedValue(null);
      prisma.evaluationGrade.findMany.mockReset().mockResolvedValueOnce([]);
    };
    beforeEach(() => mockWriteTransaction());
    it('crea/actualiza registro académico del estudiante', async () => {
      // ensureCanManageGroupAcademic — SECRETARIA
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      // ensureCanUpdateSubject — SECRETARIA (bypass)
      prisma.studentGroup.findFirst.mockResolvedValue({
        id: 100,
        studentId: 20,
        groupId: 10,
        academicPeriodId: 5,
      });
      (prisma as any).groupSubject = {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 50, group: { institutionId: 1 } }),
      };
      prisma.academicPeriod.findFirst.mockResolvedValue({ id: 5 });
      prisma.academicOffering.findUnique.mockResolvedValue({
        id: 200,
        academicPeriod: { id: 5, estado: 'ACTIVE' },
      });
      (prisma as any).institutionGradingPolicy = {
        findUnique: jest.fn().mockResolvedValue(null),
      };
      prisma.studentAcademicRecord.upsert.mockResolvedValueOnce({
        id: 1,
        publicId: 'rec-uuid',
        studentId: 20,
        groupId: 10,
        subjectId: 1,
        notaFinal: 4.0,
        finalSource: 'COMPUTED',
        finalOverride: null,
        finalUpdatedAt: new Date(),
        progresoMateria: 85,
        inasistenciasJustificadas: 0,
        inasistenciasInjustificadas: 1,
        observaciones: null,
        updatedAt: new Date(),
        academicOfferingId: 200,
      });
      prisma.subject.findUnique.mockResolvedValue({
        id: 1,
        nombre: 'Matemáticas',
      });
      (prisma as any).academicEvaluation = {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 300, porcentaje: null }),
      };
      prisma.evaluationGrade.upsert.mockResolvedValue({ id: 400 });
      prisma.evaluationGrade.findMany.mockResolvedValue([
        {
          id: 400,
          academicEvaluationId: 300,
          nota: 4.0,
          updatedAt: new Date(),
          updatedByTeacherId: 1,
          academicEvaluation: {
            id: 300,
            titulo: 'Parcial 1',
            tipo: 'PARCIAL',
            orden: 1,
            termSlot: 1,
            porcentaje: null,
          },
        },
      ]);

      const result = await service.upsertStudentAcademic(
        secretariaActor,
        10,
        20,
        1,
        { parcial1: 4.0, progresoMateria: 85, inasistenciasInjustificadas: 1 },
      );

      expect(result.final.value).toBe(4.0);
      expect(result.record.notaFinal).toBe(4.0);
      expect(result.record.subject.nombre).toBe('Matemáticas');
      expect(prisma.studentGroup.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            studentId: 20,
            groupId: 10,
            academicPeriodId: 5,
          }),
        }),
      );
    });

    it.each([
      { parcial1: 4.1 },
      { evaluations: [{ title: 'Proyecto', grade: 4.1 }] },
      { finalOverride: 4.1 },
    ])(
      'rechaza entrada por encima de la escala institucional antes de escribir (%j)',
      async (dto) => {
        prisma.studentGroup.findFirst.mockResolvedValue({
          id: 100,
          academicPeriodId: 5,
        });
        prisma.institutionGradingPolicy.findUnique.mockResolvedValue({
          gradingMode: 'SIMPLE',
          gradeScaleMax: 4,
          passingThreshold: 2.5,
          allowFinalOverride: true,
        });
        (prisma as any).academicEvaluation = {
          findUnique: jest.fn().mockResolvedValue(null),
          findMany: jest.fn().mockResolvedValue([]),
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 300, porcentaje: null }),
        };
        prisma.subject.findUnique.mockResolvedValue({
          id: 1,
          nombre: 'Matemáticas',
        });
        prisma.evaluationGrade.upsert.mockResolvedValue({ id: 400 });
        prisma.evaluationGrade.findMany.mockResolvedValue([
          {
            id: 400,
            academicEvaluationId: 300,
            nota: 4.1,
            updatedByTeacherId: 1,
            academicEvaluation: {
              id: 300,
              titulo: 'Proyecto',
              tipo: 'PARCIAL',
              orden: 1,
              termSlot: 1,
              porcentaje: null,
            },
          },
        ]);
        prisma.studentAcademicRecord.upsert.mockResolvedValue({
          id: 1,
          publicId: 'rec',
          studentId: 20,
          subjectId: 1,
          groupId: 10,
          notaFinal: 4.1,
          finalSource: 'COMPUTED',
          finalOverride: null,
          progresoMateria: null,
          inasistenciasJustificadas: 0,
          inasistenciasInjustificadas: 0,
          observaciones: null,
          updatedAt: new Date(),
        });
        await expect(
          service.upsertStudentAcademic(secretariaActor, 10, 20, 1, dto),
        ).rejects.toThrow(/0.*4/);
        expect(prisma.evaluationGrade.upsert).not.toHaveBeenCalled();
        expect(prisma.studentAcademicRecord.upsert).not.toHaveBeenCalled();
        expect(prisma.auditLog.createMany).not.toHaveBeenCalled();
      },
    );

    it('rechaza notas con dos períodos activos incluso si el cliente indica uno', async () => {
      mockWriteTransaction([{ id: 5 }, { id: 6 }]);
      prisma.studentGroup.findFirst.mockResolvedValue({
        id: 100,
        academicPeriodId: 5,
      });
      prisma.subject.findUnique.mockResolvedValue({
        id: 1,
        nombre: 'Matemáticas',
      });
      prisma.institutionGradingPolicy.findUnique.mockResolvedValue(null);
      prisma.evaluationGrade.findMany.mockResolvedValue([]);
      prisma.studentAcademicRecord.upsert.mockResolvedValue({
        id: 1,
        publicId: 'rec',
        studentId: 20,
        subjectId: 1,
        groupId: 10,
        notaFinal: 4,
        finalSource: 'OVERRIDE',
        finalOverride: 4,
        progresoMateria: null,
        inasistenciasJustificadas: 0,
        inasistenciasInjustificadas: 0,
        observaciones: null,
      });
      await expect(
        service.upsertStudentAcademic(secretariaActor, 10, 20, 1, {
          expectedAcademicPeriodId: 5,
          finalOverride: 4,
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.studentGroup.findFirst).not.toHaveBeenCalled();
      expect(prisma.studentAcademicRecord.upsert).not.toHaveBeenCalled();
      expect(prisma.auditLog.createMany).not.toHaveBeenCalled();
    });

    it('rechaza si el estudiante no pertenece al grupo', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 10 });
      prisma.studentGroup.findFirst.mockResolvedValue(null);
      (prisma as any).groupSubject = {
        findFirst: jest.fn().mockResolvedValue({ id: 50 }),
      };

      await expect(
        service.upsertStudentAcademic(secretariaActor, 10, 20, 1, {
          notaFinal: 4.0,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── Helpers ──────────────────────────────────────────────────────────

  function createRecord(
    studentId: number,
    subjectId: number,
    overrides: {
      notaFinal?: number | null;
      progresoMateria?: number | null;
    } = {},
    subjectName = 'Materia',
  ) {
    return {
      id: Math.random(),
      studentId,
      groupId: 10,
      subjectId,
      notaFinal: overrides.notaFinal ?? null,
      progresoMateria: overrides.progresoMateria ?? null,
      inasistenciasJustificadas: 0,
      inasistenciasInjustificadas: 0,
      observaciones: null,
      updatedAt: new Date(),
      academicOfferingId: 200,
      subject: { id: subjectId, nombre: subjectName },
      student: { id: studentId, nombres: 'Test', apellidos: 'User' },
    };
  }

  function setupRecompute(
    opts: {
      records?: ReturnType<typeof createRecord>[];
      students?: { id: number; studentId: number }[];
      previousPerformance?: object | null;
    } = {},
  ) {
    const records = opts.records ?? [];
    const students = opts.students ?? [];

    prisma.group.findUnique.mockResolvedValue({
      id: 10,
      institutionId: 100,
      grade: { id: 1, nombre: 'Primero' },
      _count: { subjects: 1 },
    });
    prisma.academicPeriod.findMany.mockResolvedValue([{ id: 5 }]);
    prisma.gradePerformance.findUnique.mockResolvedValue(
      opts.previousPerformance !== undefined ? opts.previousPerformance : null,
    );
    prisma.studentAcademicRecord.findMany.mockResolvedValue(records);
    prisma.studentGroup.findMany.mockResolvedValue(students);
    prisma.evaluationGrade.findMany.mockResolvedValue([]);
    prisma.studyMaterial.count.mockResolvedValue(0);
    prisma.syllabus.count.mockResolvedValue(0);
    prisma.recoveryRequest.groupBy.mockResolvedValue([]);
    prisma.gradePerformance.upsert.mockImplementation(
      // eslint-disable-next-line @typescript-eslint/require-await
      async (args: any) => ({
        id: 1,
        groupId: 10,
        academicPeriodId: 5,
        ...args.create,
        ...args.update,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    prisma.performanceTopStudent.deleteMany.mockResolvedValue({ count: 0 });
    prisma.performanceTopStudent.createMany.mockResolvedValue({ count: 0 });
  }
});
