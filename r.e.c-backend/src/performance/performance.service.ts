import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import {
  EvaluacionTipo,
  GradingMode,
  Prisma,
  SyllabusStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  hasTeacherCurriculum,
  readTeacherCurriculum,
} from '../common/teacher-curriculum';
import { publicationTenantScope } from '../common/publication-tenant-scope';
import { recoveryRequestTenantWhere } from '../common/recovery-request-scope';
import { UserRole } from '../users/dto/user-role.enum';
import { UpsertGradePerformanceDto } from './dto/performance.dto';
import {
  MAX_ACADEMIC_INPUT_GRADE,
  UpsertStudentAcademicDto,
  UpsertStudentAcademicEvaluationDto,
} from './dto/student-academic.dto';

type GradePerformanceRow = {
  id: number;
  groupId: number;
  academicPeriodId: number;
  promedioGeneral: number | null;
  asistenciaPromedio: number | null;
  aprobacion: number | null;
  mejorAsignatura: string | null;
  inasistenciasJustificadas: number | null;
  inasistenciasInjustificadas: number | null;
  porcentajeCursoMayorAsistencia: number | null;
  variacionPromedio: number | null;
  variacionAprobacion: number | null;
  reduccionAusencias: number | null;
  tendenciaGeneral: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type GradeRankingRow = {
  groupId: number;
  groupName: string;
  gradeId: number;
  gradeName: string;
  score: number;
  promedioGeneral: number | null;
  asistenciaPromedio: number | null;
  aprobacion: number | null;
  hasStats: boolean;
  scoreBreakdown: ScoreBreakdown;
  derivedSignals: DerivedSignals;
  metricEvidence: LeagueMetricEvidence;
};

type ScoreComponent = {
  raw: number;
  normalized: number;
  weight: number;
  contribution: number;
};

type ScoreBreakdown = {
  promedio: ScoreComponent;
  asistencia: ScoreComponent;
  aprobacion: ScoreComponent;
  recuperacionAusencias: ScoreComponent;
  total: number;
};

type DerivedSignals = {
  recoveryCompletionRate: number | null;
  resourcesPerSubject: number;
  activeSyllabusRate: number;
};

/** The legacy attendance aliases are derived from subject progress,
 * not from attendance events. Do not infer an attendance rate from them. */
type LeagueMetricEvidence = {
  progressSource: 'SUBJECT_PROGRESS';
  progressAverage: number | null;
  highestSubjectProgressAverage: number | null;
  progressRecordCount: number;
  academicRecordCount: number;
  attendanceRate: null;
};

function isRegisteredProgress(value: number | null): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

// Academic overviews expose only these projected fields. Keep unrelated
// columns and full catalog models out of large roster queries.
const academicOverviewPeriodSelect = {
  id: true,
  nombre: true,
  codigo: true,
  tipo: true,
  estado: true,
  fechaInicio: true,
  fechaFin: true,
  fechaCierre: true,
  closedGradingPolicy: true,
} satisfies Prisma.AcademicPeriodSelect;

const academicOverviewRecordSelect = {
  publicId: true,
  studentId: true,
  subjectId: true,
  academicOfferingId: true,
  notaFinal: true,
  progresoMateria: true,
  inasistenciasJustificadas: true,
  inasistenciasInjustificadas: true,
  observaciones: true,
  createdAt: true,
  updatedAt: true,
  finalSource: true,
  finalOverride: true,
  subject: { select: { id: true, nombre: true } },
} satisfies Prisma.StudentAcademicRecordSelect;

type GradingCalculationInput = {
  nota: number;
  porcentaje: number | null;
  competencyCategory: string | null;
};
type LeagueGradingPolicy = {
  gradeScaleMax: number;
  passingThreshold: number;
  gradingMode: GradingMode;
  competencyWeightsRecord: Record<string, number>;
};

type RecomputedGradePerformance = GradePerformanceRow & {
  leagueScore: number;
  scoreBreakdown: ScoreBreakdown;
  derivedSignals: DerivedSignals;
  metricEvidence: LeagueMetricEvidence;
};

import { Actor } from '../common/tenant';
import { TenantScopedService } from '../common/tenant-scoped.service';
import { currentEnrollment } from '../common/current-enrollment';
import {
  COMPETENCY_CATEGORIES,
  DEFAULT_COMPETENCY_WEIGHTS,
  usableCompetencyWeights,
} from '../common/competency-weights';
import { academicSubjectScope } from '../common/academic-subject-scope';
import { parseClosedGradingPolicy } from '../common/closed-grading-policy';
import { auditAcademicEvaluation } from '../common/academic-evaluation-audit';
import { rectifyClosedAcademicFinal } from '../common/closed-academic-rectification';
import { ClosedFinalRectificationDto } from './dto/closed-final-rectification.dto';
import {
  lockAcademicStaff,
  lockAcademicGroupAccess,
  lockActiveAcademicOffering,
  lockUniqueActiveAcademicPeriod,
  uniqueActivePeriod,
} from '../common/academic-offering-write';

@Injectable()
export class PerformanceService extends TenantScopedService {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  private async findGroupByGradeName(
    actor: Actor,
    grade: string,
    db: Prisma.TransactionClient,
  ) {
    const group = await db.group.findFirst({
      where: {
        nombre: grade,
        institutionId: this.getActorInstitutionId(actor),
        grade: { institutionId: this.getActorInstitutionId(actor) },
      },
    });
    if (!group) throw new NotFoundException('Grado/Grupo no encontrado');
    return group;
  }

  private async ensureWriteAccess(
    actor: Actor,
    groupId: number,
    db: Prisma.TransactionClient,
  ) {
    if (actor.role === UserRole.SECRETARIA) {
      const group = await db.group.findFirst({
        where: {
          id: groupId,
          institutionId: this.getActorInstitutionId(actor),
          grade: { institutionId: this.getActorInstitutionId(actor) },
        },
        select: { id: true },
      });
      if (!group) throw new ForbiddenException('Grupo fuera de su institucion');
      return;
    }

    if (actor.role === UserRole.PROFESOR) {
      const isDirector = await db.group.findFirst({
        where: {
          id: groupId,
          directorId: actor.userId,
          institutionId: this.getActorInstitutionId(actor),
          grade: { institutionId: this.getActorInstitutionId(actor) },
        },
      });
      if (isDirector) return;

      const assign = await hasTeacherCurriculum(
        db,
        this.getActorInstitutionId(actor),
        actor.userId,
        { groupId },
      );
      if (assign) return;
    }

    throw new ForbiddenException(
      'No autorizado para editar estadísticas de este grupo',
    );
  }

  private async ensureCanViewGroupPerformance(
    actor: Actor,
    groupId: number,
    db: Prisma.TransactionClient,
  ) {
    if (actor.role === UserRole.SECRETARIA) {
      const group = await db.group.findFirst({
        where: {
          id: groupId,
          institutionId: this.getActorInstitutionId(actor),
          grade: { institutionId: this.getActorInstitutionId(actor) },
        },
        select: { id: true },
      });
      if (!group) throw new ForbiddenException('Grupo fuera de su institucion');
      return;
    }

    if (actor.role === UserRole.PROFESOR) {
      const isDirector = await db.group.findFirst({
        where: {
          id: groupId,
          directorId: actor.userId,
          institutionId: this.getActorInstitutionId(actor),
          grade: { institutionId: this.getActorInstitutionId(actor) },
        },
        select: { id: true },
      });
      if (isDirector) return;

      const assignment = await hasTeacherCurriculum(
        db,
        this.getActorInstitutionId(actor),
        actor.userId,
        { groupId },
      );
      if (assignment) return;
    }

    if (actor.role === UserRole.ESTUDIANTE) {
      const studentGroup = await db.studentGroup.findFirst({
        where: {
          studentId: actor.userId,
          ...currentEnrollment(this.getActorInstitutionId(actor)),
          group: {
            institutionId: this.getActorInstitutionId(actor),
            grade: { institutionId: this.getActorInstitutionId(actor) },
          },
        },
        select: { groupId: true },
      });
      if (studentGroup?.groupId === groupId) return;
    }

    throw new ForbiddenException('No autorizado');
  }

  private async ensureCanViewGradePerformance(
    actor: Actor,
    gradeId: number,
    db: Prisma.TransactionClient,
  ) {
    if (actor.role === UserRole.SECRETARIA) {
      const exists = await db.group.findFirst({
        where: {
          gradeId,
          institutionId: this.getActorInstitutionId(actor),
          grade: { institutionId: this.getActorInstitutionId(actor) },
        },
        select: { id: true },
      });
      if (!exists) throw new ForbiddenException('No autorizado');
      return;
    }

    if (actor.role === UserRole.PROFESOR) {
      const directorGroup = await db.group.findFirst({
        where: {
          gradeId,
          directorId: actor.userId,
          institutionId: this.getActorInstitutionId(actor),
          grade: { institutionId: this.getActorInstitutionId(actor) },
        },
        select: { id: true },
      });
      if (directorGroup) return;

      const assignment = await hasTeacherCurriculum(
        db,
        this.getActorInstitutionId(actor),
        actor.userId,
        { gradeId },
      );
      if (assignment) return;
    }

    if (actor.role === UserRole.ESTUDIANTE) {
      const studentGroup = await db.studentGroup.findFirst({
        where: {
          studentId: actor.userId,
          ...currentEnrollment(this.getActorInstitutionId(actor)),
          group: {
            institutionId: this.getActorInstitutionId(actor),
            grade: { institutionId: this.getActorInstitutionId(actor) },
          },
        },
        include: { group: true },
      });
      if (studentGroup?.group.gradeId === gradeId) return;
    }

    throw new ForbiddenException('No autorizado');
  }

  private clamp(value: number, min = 0, max = 100) {
    return Math.min(max, Math.max(min, value));
  }

  private assertValidGradeScale(policy: {
    gradeScaleMax: number;
    passingThreshold: number;
  }) {
    if (
      !Number.isFinite(policy.gradeScaleMax) ||
      policy.gradeScaleMax <= 0 ||
      !Number.isFinite(policy.passingThreshold) ||
      policy.passingThreshold < 0 ||
      policy.passingThreshold > policy.gradeScaleMax
    ) {
      throw new ConflictException(
        'La política de calificación institucional no es válida. Contacta a Secretaría.',
      );
    }
  }

  private isGradeInScale(value: number, max: number) {
    return Number.isFinite(value) && value >= 0 && value <= max;
  }

  private validateAcademicGradeInput(
    dto: UpsertStudentAcademicDto,
    gradeScaleMax: number,
  ) {
    // Keep the established 0–5 entry contract (including mobile clients);
    // a school with a smaller valid scale must have the stricter limit.
    const max = Math.min(MAX_ACADEMIC_INPUT_GRADE, gradeScaleMax);
    const submitted = Array.isArray(dto.evaluations)
      ? dto.evaluations.map((entry) => entry.grade)
      : [dto.parcial1, dto.parcial2, dto.parcial3, dto.parcial4];
    if (
      [...submitted, dto.finalOverride].some(
        (value) => value != null && !this.isGradeInScale(value, max),
      )
    ) {
      throw new BadRequestException(
        `Las notas deben estar entre 0 y ${max} según la escala institucional y el límite de captura.`,
      );
    }
    // Legacy notaFinal is intentionally not a grade write; finalOverride is.
  }

  private async leagueGradingPolicy(
    db: Prisma.TransactionClient,
    institutionId: number,
  ): Promise<LeagueGradingPolicy> {
    const policy = (await db.institutionGradingPolicy.findUnique({
      where: { institutionId },
      select: {
        gradeScaleMax: true,
        passingThreshold: true,
        gradingMode: true,
        competencyWeights: true,
      },
    })) ?? {
      gradeScaleMax: 5,
      passingThreshold: 3,
      gradingMode: GradingMode.SIMPLE,
      competencyWeights: DEFAULT_COMPETENCY_WEIGHTS,
    };
    this.assertValidGradeScale(policy);
    return {
      gradeScaleMax: policy.gradeScaleMax,
      passingThreshold: policy.passingThreshold,
      gradingMode: policy.gradingMode,
      competencyWeightsRecord: usableCompetencyWeights(
        policy.competencyWeights,
        policy.gradingMode,
      ),
    };
  }

  private sameLeagueGradingPolicy(
    left: LeagueGradingPolicy,
    right: LeagueGradingPolicy,
  ) {
    return (
      left.gradeScaleMax === right.gradeScaleMax &&
      left.passingThreshold === right.passingThreshold &&
      left.gradingMode === right.gradingMode &&
      (left.gradingMode !== GradingMode.COMPETENCY ||
        COMPETENCY_CATEGORIES.every(
          (category) =>
            (left.competencyWeightsRecord[category] ?? 0) ===
            (right.competencyWeightsRecord[category] ?? 0),
        ))
    );
  }

  private buildScoreBreakdown(input: {
    promedioGeneral: number | null;
    asistenciaPromedio: number | null;
    aprobacion: number | null;
    reduccionAusencias: number | null;
    gradeScaleMax: number;
  }): ScoreBreakdown {
    const weights = {
      promedio: 0.45,
      asistencia: 0.25,
      aprobacion: 0.25,
      recuperacionAusencias: 0.05,
    };

    const promedioNormalized = this.clamp(
      ((input.promedioGeneral ?? 0) / input.gradeScaleMax) * 100,
    );
    const asistenciaNormalized = this.clamp(input.asistenciaPromedio ?? 0);
    const aprobacionNormalized = this.clamp(input.aprobacion ?? 0);
    const recuperacionAusenciasNormalized = this.clamp(
      input.reduccionAusencias ?? 0,
    );

    const promedioContribution = Number(
      (promedioNormalized * weights.promedio).toFixed(2),
    );
    const asistenciaContribution = Number(
      (asistenciaNormalized * weights.asistencia).toFixed(2),
    );
    const aprobacionContribution = Number(
      (aprobacionNormalized * weights.aprobacion).toFixed(2),
    );
    const recuperacionAusenciasContribution = Number(
      (recuperacionAusenciasNormalized * weights.recuperacionAusencias).toFixed(
        2,
      ),
    );

    const total = Number(
      (
        promedioContribution +
        asistenciaContribution +
        aprobacionContribution +
        recuperacionAusenciasContribution
      ).toFixed(1),
    );

    return {
      promedio: {
        raw: input.promedioGeneral ?? 0,
        normalized: Number(promedioNormalized.toFixed(2)),
        weight: weights.promedio,
        contribution: promedioContribution,
      },
      asistencia: {
        raw: input.asistenciaPromedio ?? 0,
        normalized: Number(asistenciaNormalized.toFixed(2)),
        weight: weights.asistencia,
        contribution: asistenciaContribution,
      },
      aprobacion: {
        raw: input.aprobacion ?? 0,
        normalized: Number(aprobacionNormalized.toFixed(2)),
        weight: weights.aprobacion,
        contribution: aprobacionContribution,
      },
      recuperacionAusencias: {
        raw: input.reduccionAusencias ?? 0,
        normalized: Number(recuperacionAusenciasNormalized.toFixed(2)),
        weight: weights.recuperacionAusencias,
        contribution: recuperacionAusenciasContribution,
      },
      total,
    };
  }

  private buildEmptyBreakdown(): ScoreBreakdown {
    return this.buildScoreBreakdown({
      promedioGeneral: 0,
      gradeScaleMax: 5,
      asistenciaPromedio: 0,
      aprobacion: 0,
      reduccionAusencias: 0,
    });
  }

  private buildDefaultSignals(): DerivedSignals {
    return {
      recoveryCompletionRate: null,
      resourcesPerSubject: 0,
      activeSyllabusRate: 0,
    };
  }

  /** Re-evaluate the complete permission + facts + persistence unit after a
   * serialization race. Never return a rolled-back candidate or retry unrelated errors.
   * No explicit school/academic row locks: only changing the derived snapshot contends. */
  private async withLeagueSnapshot<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        });
      } catch (error) {
        // The only unique write in this transaction is the derived (group,
        // period) row; a concurrent first materialization can also return P2002.
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          (error.code !== 'P2034' && error.code !== 'P2002')
        )
          throw error;
        if (attempt >= 2)
          throw new ConflictException(
            'Las estadísticas se están actualizando. Intenta de nuevo.',
          );
        await new Promise((resolve) => setTimeout(resolve, 12 * (attempt + 1)));
      }
    }
  }

  private async activeLeaguePeriod(
    db: Prisma.TransactionClient,
    school: number,
  ) {
    const period = uniqueActivePeriod(
      await db.academicPeriod.findMany({
        where: { estado: 'ACTIVE', institutionId: school },
        orderBy: { id: 'asc' },
        take: 2,
        select: { id: true },
      }),
    );
    if (!period)
      throw new NotFoundException(
        'No hay período académico activo. Contacta a Secretaría.',
      );
    return period.id;
  }

  /** Retain the last observed change for each metric independently. A GET with
   * unchanged source values must not manufacture a new zero delta. */
  private lastChange(
    current: number | null,
    previous: number | null | undefined,
    savedDelta: number | null | undefined,
  ) {
    if (current == null || previous == null) return null;
    return current === previous
      ? (savedDelta ?? null)
      : Number((current - previous).toFixed(2));
  }

  private async recomputeGroupPerformance(
    db: Prisma.TransactionClient,
    groupId: number,
    school: number,
    expected?: {
      gradeId: number;
      periodId: number;
      policy: LeagueGradingPolicy;
    },
  ): Promise<RecomputedGradePerformance> {
    const group = await db.group.findUnique({
      where: {
        id: groupId,
        institutionId: school,
        grade: { institutionId: school },
        ...(expected ? { gradeId: expected.gradeId } : {}),
      },
      select: {
        id: true,
        institutionId: true,
        _count: {
          select: {
            subjects: {
              where: {
                isActive: true,
                subject: { institutionId: school, deletedAt: null },
              },
            },
          },
        },
      },
    });
    if (!group) throw new NotFoundException('Grupo no encontrado');

    const periodId = await this.activeLeaguePeriod(db, school);
    if (expected && periodId !== expected.periodId)
      throw new ConflictException(
        'El período académico cambió. Actualiza las ligas.',
      );

    const policy = await this.leagueGradingPolicy(db, school);
    if (expected && !this.sameLeagueGradingPolicy(policy, expected.policy)) {
      throw new ConflictException(
        'La política de calificación cambió. Actualiza las ligas.',
      );
    }

    const previousWithTop = await db.gradePerformance.findUnique({
      where: {
        groupId_academicPeriodId: { groupId, academicPeriodId: periodId },
      },
      include: {
        topStudents: {
          select: { fullName: true, average: true, rank: true },
          orderBy: [{ rank: 'asc' }, { id: 'asc' }],
        },
      },
    });
    // Keep individual names out of the aggregate response, even on a no-op.
    const previous = previousWithTop
      ? (({ topStudents, ...row }) => ({ row, topStudents }))(previousWithTop)
      : null;
    const previousRow = previous?.row ?? null;

    const records = await db.studentAcademicRecord.findMany({
      where: {
        groupId,
        // A corrupt legacy offering can still have a foreign subject FK.
        // It must never contribute grade facts or another school’s subject name.
        subject: { institutionId: school },
        academicOffering: {
          academicPeriodId: periodId,
          deletedAt: null,
        },
        student: {
          studentGroups: {
            some: {
              ...currentEnrollment(school),
              groupId,
              academicPeriodId: periodId,
            },
          },
        },
      },
      select: {
        studentId: true,
        subjectId: true,
        academicOfferingId: true,
        notaFinal: true,
        progresoMateria: true,
        inasistenciasJustificadas: true,
        inasistenciasInjustificadas: true,
        subject: { select: { nombre: true } },
        student: { select: { nombres: true, apellidos: true } },
      },
      orderBy: [{ studentId: 'asc' }, { subjectId: 'asc' }, { id: 'asc' }],
    });

    // Final grades are already authoritative. Only load fallback evaluations
    // for records with no final grade, avoiding a whole extra enrollment and
    // evaluation read for a fully finalized group (zero counts as final).
    const fallbackRecords = records.filter(
      (record) => record.notaFinal == null && record.academicOfferingId != null,
    );
    const fallbackStudentIds = [
      ...new Set(fallbackRecords.map((record) => record.studentId)),
    ];
    const studentGroups =
      fallbackStudentIds.length > 0
        ? await db.studentGroup.findMany({
            where: {
              groupId,
              studentId: { in: fallbackStudentIds },
              ...currentEnrollment(school),
              academicPeriodId: periodId,
            },
            select: { id: true, studentId: true },
          })
        : [];
    const sgByStudentId = new Map(
      studentGroups.map((sg) => [sg.studentId, sg.id]),
    );
    const offeringIds = [
      ...new Set(
        fallbackRecords
          .map((record) => record.academicOfferingId)
          .filter((id): id is number => id != null),
      ),
    ];
    const allEvalGrades =
      offeringIds.length > 0 && studentGroups.length > 0
        ? await db.evaluationGrade.findMany({
            where: {
              studentGroupId: { in: studentGroups.map((sg) => sg.id) },
              academicEvaluation: { academicOfferingId: { in: offeringIds } },
            },
            select: {
              studentGroupId: true,
              nota: true,
              academicEvaluation: {
                select: {
                  academicOfferingId: true,
                  porcentaje: true,
                  competencyCategory: true,
                },
              },
            },
          })
        : [];
    const evalGradesIndex = new Map<string, GradingCalculationInput[]>();
    allEvalGrades.forEach((g) => {
      const key = `${g.studentGroupId}_${g.academicEvaluation.academicOfferingId}`;
      const list = evalGradesIndex.get(key) ?? [];
      list.push({
        nota: g.nota,
        porcentaje: g.academicEvaluation.porcentaje ?? null,
        competencyCategory: g.academicEvaluation.competencyCategory ?? null,
      });
      evalGradesIndex.set(key, list);
    });

    // Match the source readers' tenant boundaries. Explicit soft-delete
    // predicates also apply to the transaction client, not just the root.
    const publicationScope = publicationTenantScope(school);
    const materialsCount = await db.studyMaterial.count({
      where: { groupId, ...publicationScope, deletedAt: null },
    });
    const activeSyllabiCount = await db.syllabus.count({
      where: { groupId, ...publicationScope, status: SyllabusStatus.ACTIVO },
    });
    const recoveryCounts = await db.recoveryRequest.groupBy({
      by: ['status'],
      where: { groupId, ...recoveryRequestTenantWhere(school) },
      _count: { _all: true },
    });

    const normalized = records.map((record) => {
      if (record.notaFinal != null)
        return { record, gradeValue: record.notaFinal };
      const sgId = sgByStudentId.get(record.studentId);
      const offeringId = record.academicOfferingId;
      const evalGrades =
        sgId != null && offeringId != null
          ? (evalGradesIndex.get(`${sgId}_${offeringId}`) ?? [])
          : [];
      return {
        record,
        gradeValue: this.computeGradeForPolicy(
          evalGrades,
          policy.gradingMode,
          policy.competencyWeightsRecord,
        ),
      };
    });

    const gradeValues = normalized
      .map((item) => item.gradeValue)
      .filter((v): v is number => typeof v === 'number');
    const { gradeScaleMax, passingThreshold } = policy;

    const promedioGeneral = this.average(gradeValues);

    const aprobacion =
      gradeValues.length > 0
        ? Number(
            (
              (gradeValues.filter((value) => value >= passingThreshold).length /
                gradeValues.length) *
              100
            ).toFixed(2),
          )
        : null;

    const progressValues = normalized
      .map((item) => item.record.progresoMateria)
      .filter(isRegisteredProgress);
    // Keep the persisted and response aliases for compatibility. The actual
    // source is progress, not an attendance rate; return explicit provenance.
    const asistenciaPromedio = this.average(progressValues);

    // An empty data set is not a verified zero-absence group and cannot
    // earn a reduction merely because its records disappeared.
    const inasistenciasJustificadas = normalized.length
      ? normalized.reduce(
          (acc, item) => acc + item.record.inasistenciasJustificadas,
          0,
        )
      : null;
    const inasistenciasInjustificadas = normalized.length
      ? normalized.reduce(
          (acc, item) => acc + item.record.inasistenciasInjustificadas,
          0,
        )
      : null;
    const totalAusencias =
      inasistenciasJustificadas == null || inasistenciasInjustificadas == null
        ? null
        : inasistenciasJustificadas + inasistenciasInjustificadas;

    const bySubject = new Map<
      number,
      { name: string; grades: number[]; progress: number[] }
    >();
    normalized.forEach((item) => {
      const subjectId = item.record.subjectId;
      const current = bySubject.get(subjectId) ?? {
        name: item.record.subject.nombre,
        grades: [],
        progress: [],
      };
      if (typeof item.gradeValue === 'number')
        current.grades.push(item.gradeValue);
      if (isRegisteredProgress(item.record.progresoMateria)) {
        current.progress.push(item.record.progresoMateria);
      }
      bySubject.set(subjectId, current);
    });

    let mejorAsignatura: string | null = null;
    let mejorAsignaturaAvg: number | null = null;
    let porcentajeCursoMayorAsistencia: number | null = null;

    let bestSubjectId: number | null = null;
    bySubject.forEach((entry, subjectId) => {
      const avgGrade = this.average(entry.grades);
      const avgProgress = this.average(entry.progress);
      if (
        avgGrade != null &&
        (mejorAsignaturaAvg == null ||
          avgGrade > mejorAsignaturaAvg ||
          (avgGrade === mejorAsignaturaAvg &&
            (bestSubjectId == null || subjectId < bestSubjectId)))
      ) {
        mejorAsignaturaAvg = avgGrade;
        mejorAsignatura = entry.name;
        bestSubjectId = subjectId;
      }
      if (
        avgProgress != null &&
        (porcentajeCursoMayorAsistencia == null ||
          avgProgress > porcentajeCursoMayorAsistencia)
      ) {
        porcentajeCursoMayorAsistencia = avgProgress;
      }
    });

    const byStudent = new Map<number, { fullName: string; grades: number[] }>();
    normalized.forEach((item) => {
      const studentId = item.record.studentId;
      const existing = byStudent.get(studentId) ?? {
        fullName:
          `${item.record.student.nombres} ${item.record.student.apellidos}`.trim(),
        grades: [],
      };
      if (typeof item.gradeValue === 'number')
        existing.grades.push(item.gradeValue);
      byStudent.set(studentId, existing);
    });

    const topStudents = Array.from(byStudent.entries())
      .map(([studentId, entry]) => ({
        studentId,
        fullName: entry.fullName,
        average: this.average(entry.grades),
      }))
      .filter(
        (
          entry,
        ): entry is { studentId: number; fullName: string; average: number } =>
          typeof entry.average === 'number',
      )
      .sort((a, b) => b.average - a.average || a.studentId - b.studentId)
      .slice(0, 3)
      .map(({ fullName, average }, index) => ({
        fullName,
        average,
        rank: index + 1,
      }));

    const variacionPromedio = this.lastChange(
      promedioGeneral,
      previousRow?.promedioGeneral,
      previousRow?.variacionPromedio,
    );
    const variacionAprobacion = this.lastChange(
      aprobacion,
      previousRow?.aprobacion,
      previousRow?.variacionAprobacion,
    );
    const previousTotalAusencias =
      (previousRow?.inasistenciasJustificadas ?? 0) +
      (previousRow?.inasistenciasInjustificadas ?? 0);
    const reduccionAusencias =
      totalAusencias == null ||
      previousRow == null ||
      (previousRow.inasistenciasJustificadas == null &&
        previousRow.inasistenciasInjustificadas == null)
        ? null
        : previousTotalAusencias === totalAusencias
          ? (previousRow.reduccionAusencias ?? null)
          : previousTotalAusencias > 0
            ? Number(
                (
                  ((previousTotalAusencias - totalAusencias) /
                    previousTotalAusencias) *
                  100
                ).toFixed(2),
              )
            : null;

    const recoveryTotal = recoveryCounts.reduce(
      (total, row) => total + row._count._all,
      0,
    );
    const completedRecoveries =
      recoveryCounts.find((row) => row.status === 'COMPLETED')?._count._all ??
      0;
    const recoveryCompletionRate =
      recoveryTotal > 0
        ? Number(((completedRecoveries / recoveryTotal) * 100).toFixed(2))
        : null;
    const subjectsCount = Math.max(1, group._count.subjects);
    const resourcesPerSubject = Number(
      (materialsCount / subjectsCount).toFixed(2),
    );
    const activeSyllabusRate = Number(
      ((activeSyllabiCount / subjectsCount) * 100).toFixed(2),
    );

    const trendSignals = [
      Math.sign(variacionPromedio ?? 0),
      Math.sign(variacionAprobacion ?? 0),
      Math.sign(reduccionAusencias ?? 0),
      recoveryCompletionRate != null
        ? recoveryCompletionRate >= 60
          ? 1
          : -1
        : 0,
      resourcesPerSubject >= 1 && activeSyllabusRate >= 50 ? 1 : 0,
    ].reduce((acc, value) => acc + value, 0);

    const tendenciaGeneral =
      trendSignals >= 3
        ? 'POSITIVA'
        : trendSignals >= 1
          ? 'ESTABLE'
          : trendSignals <= -2
            ? 'EN_RIESGO'
            : 'MIXTA';

    const values = {
      promedioGeneral,
      asistenciaPromedio,
      aprobacion,
      mejorAsignatura,
      inasistenciasJustificadas,
      inasistenciasInjustificadas,
      porcentajeCursoMayorAsistencia,
      variacionPromedio,
      variacionAprobacion,
      reduccionAusencias,
      tendenciaGeneral,
    };
    const persistedTop = previous?.topStudents ?? [];
    const topChanged =
      persistedTop.length !== topStudents.length ||
      topStudents.some((entry, index) => {
        const stored = persistedTop[index];
        return (
          !stored ||
          stored.fullName !== entry.fullName ||
          stored.average !== entry.average ||
          stored.rank !== entry.rank
        );
      });
    const unchanged =
      previousRow != null &&
      (Object.keys(values) as (keyof typeof values)[]).every(
        (key) => previousRow[key] === values[key],
      );

    let row: GradePerformanceRow;
    if (unchanged && !topChanged) {
      // No upsert, updatedAt churn or deleted/reinserted children for an identical read.
      row = previousRow;
    } else {
      // Even if only the children changed, write the root first. Its unique
      // (group, period) row serializes conflicting refreshes under RepeatableRead.
      row = await db.gradePerformance.upsert({
        where: {
          groupId_academicPeriodId: { groupId, academicPeriodId: periodId },
        },
        update: values,
        create: { groupId, academicPeriodId: periodId, ...values },
      });
      if (topChanged) {
        if (persistedTop.length > 0)
          await db.performanceTopStudent.deleteMany({
            where: { gradePerformanceId: row.id },
          });
        if (topStudents.length > 0)
          await db.performanceTopStudent.createMany({
            data: topStudents.map((entry) => ({
              gradePerformanceId: row.id,
              ...entry,
            })),
          });
      }
    }
    const scoreBreakdown = this.buildScoreBreakdown({
      promedioGeneral: row.promedioGeneral,
      gradeScaleMax,
      asistenciaPromedio: row.asistenciaPromedio,
      aprobacion: row.aprobacion,
      reduccionAusencias: row.reduccionAusencias,
    });
    const derivedSignals: DerivedSignals = {
      recoveryCompletionRate,
      resourcesPerSubject,
      activeSyllabusRate,
    };

    return {
      ...row,
      leagueScore: scoreBreakdown.total,
      scoreBreakdown,
      derivedSignals,
      metricEvidence: {
        progressSource: 'SUBJECT_PROGRESS',
        progressAverage: asistenciaPromedio,
        highestSubjectProgressAverage: porcentajeCursoMayorAsistencia,
        progressRecordCount: progressValues.length,
        academicRecordCount: normalized.length,
        attendanceRate: null,
      },
    };
  }

  private average(values: Array<number | null | undefined>) {
    const present = values.filter((x): x is number => typeof x === 'number');
    if (present.length === 0) return null;
    const total = present.reduce((sum, item) => sum + item, 0);
    return Number((total / present.length).toFixed(2));
  }

  private computePromedioFromEvalGrades(grades: number[]): number | null {
    if (grades.length === 0) return null;
    return this.average(grades);
  }

  private computeWeightedPromedio(
    input: Array<{ nota: number; porcentaje: number | null }>,
  ) {
    const valid = input.filter((i) => typeof i.nota === 'number');
    if (valid.length === 0) return null;
    const hasWeights = valid.some((i) => typeof i.porcentaje === 'number');
    if (!hasWeights)
      return this.computePromedioFromEvalGrades(valid.map((i) => i.nota));

    const weighted = valid
      .filter((i) => typeof i.porcentaje === 'number' && i.porcentaje > 0)
      .map((i) => ({ nota: i.nota, w: i.porcentaje as number }));
    if (weighted.length === 0) {
      return this.computePromedioFromEvalGrades(valid.map((i) => i.nota));
    }
    const totalW = weighted.reduce((acc, x) => acc + x.w, 0);
    if (totalW <= 0)
      return this.computePromedioFromEvalGrades(valid.map((i) => i.nota));
    const value = weighted.reduce((acc, x) => acc + x.nota * x.w, 0) / totalW;
    return Number(value.toFixed(2));
  }

  private computeCompetencyFinal(
    grades: Array<{ nota: number; competencyCategory: string | null }>,
    weights: Record<string, number>,
  ): number | null {
    const categories = COMPETENCY_CATEGORIES;

    const categoryAverages: Record<string, number | null> = {};
    for (const cat of categories) {
      const catGrades = grades.filter((g) => g.competencyCategory === cat);
      if (catGrades.length === 0) {
        categoryAverages[cat] = null;
        continue;
      }
      const avg =
        catGrades.reduce((sum, g) => sum + g.nota, 0) / catGrades.length;
      categoryAverages[cat] = Number(avg.toFixed(2));
    }

    const filledCategories = categories.filter(
      (c) => categoryAverages[c] !== null,
    );
    if (filledCategories.length === 0) return null;

    const totalWeight = filledCategories.reduce(
      (sum, c) => sum + (weights[c] ?? 0),
      0,
    );
    if (totalWeight === 0) return null;

    const weighted = filledCategories.reduce(
      (sum, c) =>
        sum + (categoryAverages[c]! * (weights[c] ?? 0)) / totalWeight,
      0,
    );

    return Number(weighted.toFixed(2));
  }

  /** Use precisely the same policy calculator for persisted final grades and
   * provisional v2/league reads. Never overwrite a stored final from a read. */
  private computeGradeForPolicy(
    input: GradingCalculationInput[],
    mode: GradingMode,
    weights: Record<string, number>,
  ) {
    return mode === GradingMode.COMPETENCY
      ? this.computeCompetencyFinal(input, weights)
      : this.computeWeightedPromedio(input);
  }

  /** Misma lógica de fallback que en upsertStudentAcademic (findUnique + defaults). */
  private async getInstitutionGradingPolicyWithWeights(
    institutionId: number,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const policy = (await db.institutionGradingPolicy.findUnique({
      where: { institutionId },
    })) ?? {
      allowClosedPeriodEdits: false,
      allowFinalOverride: true,
      gradeScaleMax: 5,
      passingThreshold: 3.0,
      gradingMode: GradingMode.SIMPLE,
      competencyWeights: DEFAULT_COMPETENCY_WEIGHTS,
    };

    this.assertValidGradeScale(policy);
    const competencyWeightsRecord = usableCompetencyWeights(
      policy.competencyWeights,
      policy.gradingMode,
    );

    return { policy, competencyWeightsRecord };
  }

  private async ensureCanViewStudentAcademic(
    actor: Actor,
    studentId: number,
    db: Prisma.TransactionClient,
  ): Promise<
    { groupId: number; subjectIds: number[] | undefined } | undefined
  > {
    if (actor.role === UserRole.SECRETARIA) {
      const belongs = await db.user.findFirst({
        where: {
          id: studentId,
          ...this.scopeToInstitution(actor),
          role: UserRole.ESTUDIANTE,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!belongs) throw new ForbiddenException('No autorizado');
      return;
    }
    if (actor.role === UserRole.ESTUDIANTE) {
      if (actor.userId !== studentId)
        throw new ForbiddenException('No autorizado');
      return;
    }
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException(
        'No autorizado para consultar notas de estudiantes',
      );
    const assignment = await db.studentGroup.findFirst({
      where: {
        studentId,
        ...currentEnrollment(this.getActorInstitutionId(actor)),
      },
      select: { groupId: true },
    });
    if (!assignment)
      throw new NotFoundException('Estudiante sin grupo asignado');
    return {
      groupId: assignment.groupId,
      subjectIds: await academicSubjectScope(db, actor, assignment.groupId),
    };
  }

  async getByGrade(actor: Actor, grade: string) {
    const school = this.getActorInstitutionId(actor);
    return this.withLeagueSnapshot(async (tx) => {
      const group = await this.findGroupByGradeName(actor, grade, tx);
      await this.ensureCanViewGroupPerformance(actor, group.id, tx);
      return this.recomputeGroupPerformance(tx, group.id, school);
    });
  }

  async getByGroup(actor: Actor, groupId: number) {
    const school = this.getActorInstitutionId(actor);
    return this.withLeagueSnapshot(async (tx) => {
      await this.ensureCanViewGroupPerformance(actor, groupId, tx);
      return this.recomputeGroupPerformance(tx, groupId, school);
    });
  }

  async upsertByGrade(
    actor: Actor,
    grade: string,
    dto: UpsertGradePerformanceDto,
  ) {
    void dto;
    const school = this.getActorInstitutionId(actor);
    return this.withLeagueSnapshot(async (tx) => {
      const group = await this.findGroupByGradeName(actor, grade, tx);
      await this.ensureWriteAccess(actor, group.id, tx);
      return this.recomputeGroupPerformance(tx, group.id, school);
    });
  }

  async getGradeRanking(actor: Actor, gradeId: number) {
    const school = this.getActorInstitutionId(actor);
    const { groups, periodId, policy } = await this.withLeagueSnapshot(
      async (tx) => {
        await this.ensureCanViewGradePerformance(actor, gradeId, tx);
        const groups = await tx.group.findMany({
          where: {
            gradeId,
            institutionId: school,
            grade: { institutionId: school },
          },
          select: {
            id: true,
            nombre: true,
            gradeId: true,
            grade: { select: { nombre: true } },
          },
          orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        });
        return {
          groups,
          periodId: groups.length
            ? await this.activeLeaguePeriod(tx, school)
            : null,
          policy: groups.length
            ? await this.leagueGradingPolicy(tx, school)
            : null,
        };
      },
    );

    if (periodId == null || policy == null) return [];
    const rows: GradeRankingRow[] = [];
    // Bound the per-request connection fan-out; an independent transaction for
    // each group avoids locking or rewriting the entire grade as one operation.
    const batchSize = 4;
    for (let index = 0; index < groups.length; index += batchSize) {
      const batch = await Promise.all(
        groups.slice(index, index + batchSize).map(async (group) => {
          const perf = await this.withLeagueSnapshot(async (tx) => {
            // A grade-level ranking deliberately includes its groups, but a revoked
            // enrollment/assignment between batches must not grant further reads.
            await this.ensureCanViewGradePerformance(actor, gradeId, tx);
            return this.recomputeGroupPerformance(tx, group.id, school, {
              gradeId,
              periodId,
              policy,
            });
          });
          return {
            groupId: group.id,
            groupName: group.nombre,
            gradeId: group.gradeId,
            gradeName: group.grade.nombre,
            score: perf.leagueScore,
            promedioGeneral: perf.promedioGeneral,
            asistenciaPromedio: perf.asistenciaPromedio,
            aprobacion: perf.aprobacion,
            hasStats: perf.promedioGeneral != null || perf.aprobacion != null,
            scoreBreakdown: perf.scoreBreakdown ?? this.buildEmptyBreakdown(),
            derivedSignals: perf.derivedSignals ?? this.buildDefaultSignals(),
            metricEvidence: perf.metricEvidence,
          };
        }),
      );
      rows.push(...batch);
    }

    rows.sort(
      (a, b) =>
        b.score - a.score ||
        a.groupName.localeCompare(b.groupName, 'es', { sensitivity: 'base' }) ||
        a.groupId - b.groupId,
    );
    return rows;
  }

  private async readActiveOverviewPeriod(
    db: Prisma.TransactionClient,
    institutionId: number,
  ) {
    const periods = await db.academicPeriod.findMany({
      where: { estado: 'ACTIVE', institutionId },
      orderBy: { id: 'asc' },
      take: 2,
      select: academicOverviewPeriodSelect,
    });
    const active = uniqueActivePeriod(periods) ?? null;
    // An old closure reactivated for administrative work retains its marker.
    // Do not reinterpret that unverified gradebook with today's policy.
    if (
      active?.closedGradingPolicy != null &&
      !parseClosedGradingPolicy(active.closedGradingPolicy)
    )
      throw new ConflictException(
        'La regla histórica requiere conciliación. Cierra el período para consultar las notas conservadas.',
      );
    return active;
  }

  /** A report must not pair a pre-commit final, new evaluation grades,
   * or a different active period. The same read snapshot includes scope. */
  async getStudentAcademic(actor: Actor, studentId: number, version = 1) {
    return this.prisma.$transaction(
      (tx) => this.readStudentAcademic(tx, actor, studentId, version),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async readStudentAcademic(
    db: Prisma.TransactionClient,
    actor: Actor,
    studentId: number,
    version: number,
  ) {
    const teacherScope = await this.ensureCanViewStudentAcademic(
      actor,
      studentId,
      db,
    );

    const student = await db.user.findUnique({
      where: { id: studentId, deletedAt: null, role: UserRole.ESTUDIANTE },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        email: true,
        institutionId: true,
      },
    });

    if (!student) throw new NotFoundException('Estudiante no encontrado');
    if (
      actor.role !== UserRole.SUPER_ADMIN &&
      student.institutionId !== this.getActorInstitutionId(actor)
    ) {
      throw new ForbiddenException('No autorizado');
    }

    if (!student.institutionId)
      throw new NotFoundException('Estudiante sin institución');
    const institutionIdStudent = student.institutionId;
    const activePeriod = await this.readActiveOverviewPeriod(
      db,
      institutionIdStudent,
    );
    const studentGroup = await db.studentGroup.findFirst({
      where: {
        studentId,
        ...(activePeriod
          ? {
              ...currentEnrollment(institutionIdStudent),
              academicPeriodId: activePeriod.id,
              group: {
                institutionId: institutionIdStudent,
                grade: { institutionId: institutionIdStudent },
              },
            }
          : {
              deletedAt: null,
              group: {
                institutionId: institutionIdStudent,
                grade: { institutionId: institutionIdStudent },
              },
              student: {
                institutionId: institutionIdStudent,
                role: 'ESTUDIANTE',
                deletedAt: null,
              },
              academicPeriod: {
                institutionId: institutionIdStudent,
                estado: 'CLOSED',
              },
            }),
      },
      select: {
        id: true,
        groupId: true,
        academicPeriodId: true,
        group: {
          select: {
            id: true,
            nombre: true,
            grade: { select: { id: true, nombre: true } },
          },
        },
      },
      orderBy: [{ academicPeriod: { fechaFin: 'desc' } }, { id: 'desc' }],
    });
    if (!studentGroup)
      throw new NotFoundException('Estudiante sin matrícula para este período');
    if (teacherScope && studentGroup.groupId !== teacherScope.groupId)
      throw new ConflictException(
        'La matrícula cambió. Actualiza la gestión académica.',
      );
    const activeAcademicPeriodV2 =
      version === 2
        ? (activePeriod ??
          (await db.academicPeriod.findFirst({
            where: {
              id: studentGroup.academicPeriodId,
              institutionId: institutionIdStudent,
              estado: 'CLOSED',
            },
            select: academicOverviewPeriodSelect,
          })))
        : null;

    const closed = activeAcademicPeriodV2?.estado === 'CLOSED';
    const frozen = closed
      ? parseClosedGradingPolicy(activeAcademicPeriodV2.closedGradingPolicy)
      : null;
    const unverified = version === 2 && closed && !frozen;
    const gradingPolicyV2 =
      version !== 2 || unverified
        ? null
        : frozen
          ? {
              policy: frozen,
              competencyWeightsRecord: frozen.competencyWeights,
            }
          : await this.getInstitutionGradingPolicyWithWeights(
              institutionIdStudent,
              db,
            );

    const records = await db.studentAcademicRecord.findMany({
      where: {
        studentId,
        groupId: studentGroup.groupId,
        subject: { institutionId: institutionIdStudent },
        ...(teacherScope?.subjectIds
          ? { subjectId: { in: teacherScope.subjectIds } }
          : {}),
        OR: [
          { academicOfferingId: null },
          {
            academicOffering: {
              academicPeriodId: studentGroup.academicPeriodId,
              deletedAt: null,
            },
          },
        ],
      },
      select: academicOverviewRecordSelect,
      orderBy: { subject: { nombre: 'asc' } },
    });

    // Batch-fetch evaluation grades para este estudiante
    const studentSgId = studentGroup.id;
    const recordOfferingIds = Array.from(
      new Set(
        records
          .map((r) => r.academicOfferingId)
          .filter((id): id is number => id != null),
      ),
    );
    const studentEvalGrades =
      recordOfferingIds.length > 0
        ? await db.evaluationGrade.findMany({
            where: {
              studentGroupId: studentSgId,
              academicEvaluation: {
                academicOfferingId: { in: recordOfferingIds },
              },
            },
            select: {
              nota: true,
              updatedAt: true,
              updatedByTeacherId: true,
              academicEvaluation: {
                select: {
                  id: true,
                  titulo: true,
                  tipo: true,
                  orden: true,
                  termSlot: true,
                  porcentaje: true,
                  academicOfferingId: true,
                  competencyCategory: true,
                },
              },
            },
            orderBy: { academicEvaluation: { orden: 'asc' } },
          })
        : [];
    const evalByOfferingForStudent = new Map<number, Array<any>>();
    studentEvalGrades.forEach((g) => {
      const oid = g.academicEvaluation.academicOfferingId;
      const list = evalByOfferingForStudent.get(oid) ?? [];
      list.push(
        version === 2
          ? {
              evaluationId: g.academicEvaluation.id,
              title: g.academicEvaluation.titulo,
              type: g.academicEvaluation.tipo,
              orden: g.academicEvaluation.orden,
              termSlot: g.academicEvaluation.termSlot,
              weight: g.academicEvaluation.porcentaje,
              grade: g.nota,
              competencyCategory:
                g.academicEvaluation.competencyCategory ?? null,
              updatedAt: g.updatedAt,
              updatedByTeacherId: g.updatedByTeacherId,
            }
          : {
              titulo: g.academicEvaluation.titulo,
              tipo: g.academicEvaluation.tipo,
              orden: g.academicEvaluation.orden,
              porcentaje: g.academicEvaluation.porcentaje,
              nota: g.nota,
            },
      );
      evalByOfferingForStudent.set(oid, list);
    });

    const normalize = (record: (typeof records)[number]) => {
      const evaluaciones =
        record.academicOfferingId != null
          ? (evalByOfferingForStudent.get(record.academicOfferingId) ?? [])
          : [];
      const promedioMateria = unverified
        ? null
        : gradingPolicyV2
          ? this.computeGradeForPolicy(
              evaluaciones.map(
                (e: {
                  grade: number;
                  weight: number | null;
                  competencyCategory: string | null;
                }) => ({
                  nota: e.grade,
                  porcentaje: e.weight ?? null,
                  competencyCategory: e.competencyCategory ?? null,
                }),
              ),
              gradingPolicyV2.policy.gradingMode,
              gradingPolicyV2.competencyWeightsRecord,
            )
          : this.computePromedioFromEvalGrades(
              evaluaciones
                .map((e: { nota?: number }) => e.nota)
                .filter((x): x is number => typeof x === 'number'),
            );
      return {
        id: record.publicId,
        subjectId: record.subjectId,
        subject: { id: record.subject.id, nombre: record.subject.nombre },
        evaluaciones,
        notaFinal: record.notaFinal,
        promedioMateria,
        progresoMateria: record.progresoMateria,
        inasistenciasJustificadas: record.inasistenciasJustificadas,
        inasistenciasInjustificadas: record.inasistenciasInjustificadas,
        totalInasistencias:
          record.inasistenciasJustificadas + record.inasistenciasInjustificadas,
        observaciones: record.observaciones,
        updatedAt: record.updatedAt,
        finalSource: record.finalSource,
        finalOverride: record.finalOverride,
      };
    };
    const normalized = records
      .filter((r) => r.academicOfferingId != null)
      .map(normalize);
    const legacyRecords = records
      .filter((r) => r.academicOfferingId == null)
      .map(normalize);

    // Do not present a partial or inferred historical average as verified.
    const promedioGeneral = unverified
      ? null
      : this.average(
          normalized.map((item) =>
            item.notaFinal != null ? item.notaFinal : item.promedioMateria,
          ),
        );

    const totalJustificadas = normalized.reduce(
      (acc, item) => acc + item.inasistenciasJustificadas,
      0,
    );
    const totalInjustificadas = normalized.reduce(
      (acc, item) => acc + item.inasistenciasInjustificadas,
      0,
    );

    let termSlotsAvailableV2: number[] | undefined;
    if (version === 2) {
      // Records were already constrained to this exact enrollment period.
      // The second offering lookup was redundant.
      const slots = new Set<number>();
      studentEvalGrades.forEach((g) => {
        const slot = g.academicEvaluation.termSlot;
        if (typeof slot === 'number' && slot >= 1 && slot <= 4) slots.add(slot);
      });
      const derived = Array.from(slots).sort((a, b) => a - b);
      termSlotsAvailableV2 = derived.length > 0 ? derived : [1, 2, 3, 4];
    }

    return {
      student,
      group: {
        id: studentGroup.group.id,
        nombre: studentGroup.group.nombre,
        grade: {
          id: studentGroup.group.grade.id,
          nombre: studentGroup.group.grade.nombre,
        },
      },
      summary: {
        promedioGeneral,
        materiasConRegistro: normalized.length,
        inasistenciasJustificadas: totalJustificadas,
        inasistenciasInjustificadas: totalInjustificadas,
        totalInasistencias: totalJustificadas + totalInjustificadas,
      },
      records: normalized,
      legacyRecords,
      ...(version === 2
        ? {
            academicPeriod: activeAcademicPeriodV2,
            termSlotsAvailable: termSlotsAvailableV2,
            gradingPolicyStatus: unverified
              ? 'UNVERIFIED'
              : frozen
                ? 'FROZEN'
                : 'CURRENT',
            ...(gradingPolicyV2
              ? {
                  gradingMode: gradingPolicyV2.policy.gradingMode,
                  competencyWeights: gradingPolicyV2.competencyWeightsRecord,
                  simulatorInputs: {
                    termSlotsAvailable: termSlotsAvailableV2,
                    gradeScaleMax: gradingPolicyV2.policy.gradeScaleMax,
                    passingThreshold: gradingPolicyV2.policy.passingThreshold,
                  },
                }
              : {}),
          }
        : {}),
    };
  }

  async getGroupAcademicOverview(actor: Actor, groupId: number, version = 1) {
    return this.prisma.$transaction(
      (tx) => this.readGroupAcademicOverview(tx, actor, groupId, version),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  /** Separate, read-only history entry point. Never falls back to an active
   * period or unlinked legacy records. Both authorization and data use the
   * same repeatable-read snapshot. */
  async getClosedGroupAcademicOverview(
    actor: Actor,
    groupId: number,
    periodId: number,
  ) {
    return this.prisma.$transaction(
      (tx) => this.readGroupAcademicOverview(tx, actor, groupId, 2, periodId),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async readClosedGroupScope(
    db: Prisma.TransactionClient,
    actor: Actor,
    groupId: number,
    periodId: number,
  ) {
    const school = this.getActorInstitutionId(actor);
    if (actor.role !== UserRole.SECRETARIA && actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('No autorizado');
    const staff = await db.user.findFirst({
      where: {
        id: actor.userId,
        institutionId: school,
        role: actor.role,
        deletedAt: null,
        institution: { activa: true, deletedAt: null },
      },
      select: { id: true },
    });
    if (!staff) throw new ForbiddenException('No autorizado');
    const group = await db.group.findFirst({
      where: {
        id: groupId,
        institutionId: school,
        grade: { institutionId: school },
      },
      select: {
        id: true,
        nombre: true,
        institutionId: true,
        grade: { select: { id: true, nombre: true } },
      },
    });
    if (!group) throw new NotFoundException('Grupo o período no disponible');
    // A current teaching assignment is necessary even for a group director.
    // Retained mirrors alone do not survive revocation as authorization.
    const current =
      actor.role === UserRole.PROFESOR
        ? await readTeacherCurriculum(db, school, actor.userId, { groupId })
        : null;
    if (current && !current.length)
      throw new ForbiddenException('No autorizado para este historial');
    const period = await db.academicPeriod.findFirst({
      where: { id: periodId, institutionId: school, estado: 'CLOSED' },
      select: academicOverviewPeriodSelect,
    });
    if (!period) throw new NotFoundException('Grupo o período no disponible');
    if (current && !period.fechaCierre)
      throw new ForbiddenException('No autorizado para este historial');
    const offerings = await db.academicOffering.findMany({
      where: {
        groupId,
        academicPeriodId: period.id,
        deletedAt: null,
        subject: { institutionId: school, deletedAt: null },
        ...(period.fechaCierre
          ? { createdAt: { lte: period.fechaCierre } }
          : {}),
        ...(current
          ? {
              subjectId: { in: current.map((a) => a.subjectId) },
              teacherOfferingAssignments: {
                some: {
                  teacherId: actor.userId,
                  createdAt: { lte: period.fechaCierre! },
                },
              },
            }
          : {}),
      },
      select: { id: true, subject: { select: { id: true, nombre: true } } },
      orderBy: { subjectId: 'asc' },
    });
    if (!offerings.length)
      throw new NotFoundException('Grupo o período no disponible');
    return {
      group: { ...group, subjects: offerings },
      period,
      offeringIds: offerings.map((o) => o.id),
    };
  }

  private async readGroupAcademicOverview(
    db: Prisma.TransactionClient,
    actor: Actor,
    groupId: number,
    version: number,
    closedPeriodId?: number,
  ) {
    const historical =
      closedPeriodId === undefined
        ? null
        : await this.readClosedGroupScope(db, actor, groupId, closedPeriodId);
    const subjectScope = historical
      ? historical.group.subjects.map((o) => o.subject.id)
      : await academicSubjectScope(db, actor, groupId);

    const group =
      historical?.group ??
      (await db.group.findUnique({
        where: { id: groupId },
        select: {
          id: true,
          nombre: true,
          institutionId: true,
          grade: { select: { id: true, nombre: true } },
          subjects: {
            where: {
              isActive: true,
              ...(subjectScope ? { subjectId: { in: subjectScope } } : {}),
              subject: {
                institutionId: this.getActorInstitutionId(actor),
                deletedAt: null,
              },
            },
            select: { subject: { select: { id: true, nombre: true } } },
          },
        },
      }));
    if (!group) throw new NotFoundException('Grupo no encontrado');
    if (
      actor.role !== UserRole.SUPER_ADMIN &&
      group.institutionId !== this.getActorInstitutionId(actor)
    ) {
      throw new ForbiddenException('No autorizado');
    }

    const selectedPeriod =
      historical?.period ??
      (await this.readActiveOverviewPeriod(db, group.institutionId));
    const students = selectedPeriod
      ? await db.studentGroup.findMany({
          where: {
            groupId,
            ...(historical
              ? {
                  deletedAt: null,
                  // Withdrawn/deleted enrollments are not part of this retained
                  // class roster. Their reconciliation remains with Secretaría.
                  status: { in: ['ACTIVE', 'CLOSED', 'PROMOTED', 'REPEATING'] },
                  ...(historical.period.fechaCierre
                    ? { createdAt: { lte: historical.period.fechaCierre } }
                    : {}),
                  academicPeriod: {
                    institutionId: group.institutionId,
                    estado: 'CLOSED',
                  },
                  student: {
                    institutionId: group.institutionId,
                    role: 'ESTUDIANTE',
                    deletedAt: null,
                  },
                }
              : currentEnrollment(group.institutionId)),
            academicPeriodId: selectedPeriod.id,
          },
          select: {
            id: true,
            studentId: true,
            student: {
              select: {
                id: true,
                nombres: true,
                apellidos: true,
                email: !historical,
              },
            },
          },
          orderBy: [{ student: { apellidos: 'asc' } }, { id: 'asc' }],
        })
      : [];

    const records =
      selectedPeriod && students.length
        ? await db.studentAcademicRecord.findMany({
            where: {
              groupId,
              studentId: { in: students.map((row) => row.studentId) },
              subject: { institutionId: group.institutionId },
              ...(subjectScope ? { subjectId: { in: subjectScope } } : {}),
              ...(historical
                ? { academicOfferingId: { in: historical.offeringIds } }
                : {
                    OR: [
                      { academicOfferingId: null },
                      {
                        academicOffering: {
                          academicPeriodId: selectedPeriod.id,
                          deletedAt: null,
                        },
                      },
                    ],
                  }),
            },
            select: academicOverviewRecordSelect,
          })
        : [];

    const byStudent = new Map<number, typeof records>();
    records.forEach((record) => {
      const list = byStudent.get(record.studentId) ?? [];
      list.push(record);
      byStudent.set(record.studentId, list);
    });

    // Batch-fetch evaluation grades para todos los estudiantes del grupo
    const allSgIds = students.map((s) => s.id);
    const groupOfferingIds = Array.from(
      new Set(
        records
          .map((r) => r.academicOfferingId)
          .filter((id): id is number => id != null),
      ),
    );
    const groupEvalGrades =
      groupOfferingIds.length > 0 && allSgIds.length > 0
        ? await db.evaluationGrade.findMany({
            where: {
              studentGroupId: { in: allSgIds },
              academicEvaluation: {
                academicOfferingId: { in: groupOfferingIds },
              },
            },
            select: {
              studentGroupId: true,
              nota: true,
              academicEvaluation: {
                select: {
                  id: true,
                  titulo: true,
                  tipo: true,
                  orden: true,
                  termSlot: true,
                  porcentaje: true,
                  competencyCategory: true,
                  academicOfferingId: true,
                  updatedAt: true,
                },
              },
            },
            orderBy: [{ academicEvaluation: { orden: 'asc' } }, { id: 'asc' }],
          })
        : [];
    const groupEvalIndex = new Map<
      string,
      Array<{
        evaluationId: number;
        templateUpdatedAt: Date;
        titulo: string;
        tipo: string;
        orden: number;
        termSlot: number | null;
        porcentaje: number | null;
        competencyCategory: string | null;
        nota: number;
      }>
    >();
    groupEvalGrades.forEach((g) => {
      const key = `${g.studentGroupId}_${g.academicEvaluation.academicOfferingId}`;
      const list = groupEvalIndex.get(key) ?? [];
      list.push({
        evaluationId: g.academicEvaluation.id,
        templateUpdatedAt: g.academicEvaluation.updatedAt,
        titulo: g.academicEvaluation.titulo,
        tipo: g.academicEvaluation.tipo,
        orden: g.academicEvaluation.orden,
        termSlot: g.academicEvaluation.termSlot,
        porcentaje: g.academicEvaluation.porcentaje,
        competencyCategory: g.academicEvaluation.competencyCategory ?? null,
        nota: g.nota,
      });
      groupEvalIndex.set(key, list);
    });

    const institutionIdForPeriod =
      actor.role === UserRole.SUPER_ADMIN
        ? group.institutionId
        : this.getActorInstitutionId(actor);

    const frozen = historical?.period.fechaCierre
      ? parseClosedGradingPolicy(historical.period.closedGradingPolicy)
      : null;
    const unverified = historical !== null && !frozen;
    // Advisory capability only for Secretaría, in the same read snapshot.
    // The rectification write still acquires locks and rechecks all permissions.
    const secretaryHistory =
      historical !== null && actor.role === UserRole.SECRETARIA;
    const rectificationPermission =
      secretaryHistory && frozen
        ? await db.institutionGradingPolicy.findUnique({
            where: { institutionId: group.institutionId },
            select: { allowClosedPeriodEdits: true, allowFinalOverride: true },
          })
        : null;
    const rectificationAvailable = Boolean(
      frozen &&
      rectificationPermission?.allowClosedPeriodEdits &&
      rectificationPermission.allowFinalOverride,
    );
    const gradingPolicyGroupV2 = unverified
      ? null
      : frozen
        ? { policy: frozen, competencyWeightsRecord: frozen.competencyWeights }
        : version === 2
          ? await this.getInstitutionGradingPolicyWithWeights(
              institutionIdForPeriod,
              db,
            )
          : null;

    const normalizedStudents = students.map((item) => {
      const studentRecords = byStudent.get(item.student.id) ?? [];

      const normalize = (record: (typeof records)[number]) => {
        const evaluaciones =
          record.academicOfferingId != null
            ? (groupEvalIndex.get(`${item.id}_${record.academicOfferingId}`) ??
              [])
            : [];
        const promedioMateria = unverified
          ? null
          : gradingPolicyGroupV2
            ? this.computeGradeForPolicy(
                evaluaciones,
                gradingPolicyGroupV2.policy.gradingMode,
                gradingPolicyGroupV2.competencyWeightsRecord,
              )
            : this.computePromedioFromEvalGrades(
                evaluaciones.map((e) => e.nota),
              );
        return {
          id: record.publicId,
          subjectId: record.subjectId,
          subject: { id: record.subject.id, nombre: record.subject.nombre },
          evaluaciones,
          notaFinal: record.notaFinal,
          promedioMateria,
          progresoMateria: record.progresoMateria,
          inasistenciasJustificadas: record.inasistenciasJustificadas,
          inasistenciasInjustificadas: record.inasistenciasInjustificadas,
          observaciones: record.observaciones,
          updatedAt: record.updatedAt,
          finalSource: record.finalSource,
          finalOverride: record.finalOverride,
          ...(secretaryHistory
            ? {
                rectificationEligible: Boolean(
                  rectificationAvailable &&
                  historical?.period.fechaCierre &&
                  record.createdAt <= historical.period.fechaCierre &&
                  record.notaFinal != null &&
                  Number.isFinite(record.notaFinal) &&
                  record.academicOfferingId != null,
                ),
              }
            : {}),
        };
      };
      const normalizedRecords = studentRecords
        .filter((r) => r.academicOfferingId != null)
        .map(normalize);
      const legacyRecords = studentRecords
        .filter((r) => r.academicOfferingId == null)
        .map(normalize);

      const promedioGeneral = unverified
        ? null
        : this.average(
            normalizedRecords.map((record) =>
              record.notaFinal != null
                ? record.notaFinal
                : record.promedioMateria,
            ),
          );

      return {
        student: historical
          ? {
              id: item.student.id,
              nombres: item.student.nombres,
              apellidos: item.student.apellidos,
            }
          : item.student,
        promedioGeneral,
        records: normalizedRecords,
        legacyRecords,
      };
    });

    // Métricas canónicas de cabecera para UI (Fase A).
    const passingThreshold = unverified
      ? null
      : (gradingPolicyGroupV2?.policy.passingThreshold ?? 3);
    const studentsWithGrade = normalizedStudents.filter(
      (s) => typeof s.promedioGeneral === 'number',
    );
    const groupAvg = this.average(
      studentsWithGrade.map((s) => s.promedioGeneral),
    );
    const approvedCount = studentsWithGrade.filter(
      (s) =>
        passingThreshold !== null &&
        (s.promedioGeneral ?? 0) >= passingThreshold,
    ).length;
    const totalStudents = normalizedStudents.length;
    const coverageCount = studentsWithGrade.length;
    const approvalRate =
      totalStudents > 0
        ? Number(((approvedCount / totalStudents) * 100).toFixed(2))
        : 0;

    const academicPeriodV2 =
      version === 2
        ? (selectedPeriod ??
          (await db.academicPeriod.findFirst({
            where: { estado: 'CLOSED', institutionId: institutionIdForPeriod },
            orderBy: [{ fechaCierre: 'desc' }, { id: 'desc' }],
            select: academicOverviewPeriodSelect,
          })))
        : null;

    const termSlotsDerived = new Set<number>();
    groupEvalGrades.forEach((g) => {
      const ts = g.academicEvaluation.termSlot;
      if (typeof ts === 'number' && ts >= 1 && ts <= 4)
        termSlotsDerived.add(ts);
    });
    const termSlotsAvailableV2 =
      termSlotsDerived.size > 0
        ? Array.from(termSlotsDerived).sort((a, b) => a - b)
        : [1, 2, 3, 4];

    return {
      group: {
        id: group.id,
        nombre: group.nombre,
        grade: { id: group.grade.id, nombre: group.grade.nombre },
      },
      subjects: group.subjects
        .filter(
          (item) => !subjectScope || subjectScope.includes(item.subject.id),
        )
        .map((item) => ({
          id: item.subject.id,
          nombre: item.subject.nombre,
        })),
      students: normalizedStudents,
      ...(historical
        ? {
            readOnly: true,
            scope:
              actor.role === UserRole.PROFESOR
                ? 'ASSIGNED_SUBJECTS'
                : 'RETAINED_GROUP',
            gradingPolicyStatus: unverified ? 'UNVERIFIED' : 'FROZEN',
            ...(secretaryHistory
              ? {
                  rectification: {
                    status: unverified
                      ? 'UNVERIFIED'
                      : rectificationAvailable
                        ? 'AVAILABLE'
                        : 'SCHOOL_DISABLED',
                    maxGrade:
                      rectificationAvailable && frozen
                        ? Math.min(
                            frozen.gradeScaleMax,
                            MAX_ACADEMIC_INPUT_GRADE,
                          )
                        : null,
                  },
                }
              : {}),
            academicPeriod: {
              id: historical.period.id,
              nombre: historical.period.nombre,
              codigo: historical.period.codigo,
              tipo: historical.period.tipo,
              estado: historical.period.estado,
              fechaInicio: historical.period.fechaInicio,
              fechaFin: historical.period.fechaFin,
              fechaCierre: historical.period.fechaCierre,
            },
            termSlotsAvailable: termSlotsAvailableV2,
          }
        : {}),
      ...(version === 2 && gradingPolicyGroupV2
        ? {
            ...(historical ? {} : { academicPeriod: academicPeriodV2 }),
            termSlotsAvailable: termSlotsAvailableV2,
            gradingMode: gradingPolicyGroupV2.policy.gradingMode,
            gradeScaleMax: gradingPolicyGroupV2.policy.gradeScaleMax,
            ...(historical
              ? {}
              : {
                  gradeInputMax: Math.min(
                    MAX_ACADEMIC_INPUT_GRADE,
                    gradingPolicyGroupV2.policy.gradeScaleMax,
                  ),
                }),
            competencyWeights: gradingPolicyGroupV2.competencyWeightsRecord,
          }
        : {}),
      stats: {
        passingThreshold,
        totalStudents,
        coverageCount,
        groupAverage: groupAvg,
        approvedCount: unverified ? null : approvedCount,
        approvalRate: unverified ? null : approvalRate,
      },
    };
  }

  async rectifyClosedFinal(
    actor: Actor,
    groupId: number,
    periodId: number,
    studentId: number,
    subjectId: number,
    dto: ClosedFinalRectificationDto,
  ) {
    return this.prisma.$transaction(
      (tx) =>
        rectifyClosedAcademicFinal(
          tx,
          actor,
          groupId,
          periodId,
          studentId,
          subjectId,
          dto,
        ),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );
  }

  async upsertStudentAcademic(
    actor: Actor,
    groupId: number,
    studentId: number,
    subjectId: number,
    dto: UpsertStudentAcademicDto,
  ) {
    if (actor.role !== UserRole.SECRETARIA && actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('No autorizado para editar notas');
    const institutionId = this.getActorInstitutionId(actor);
    return this.prisma.$transaction(
      async (tx) => {
        const { users } = await lockAcademicStaff(tx, actor, [studentId]);
        const student = users.find((u) => u.id === studentId);
        if (
          !student ||
          student.deletedAt ||
          student.role !== UserRole.ESTUDIANTE ||
          student.institutionId !== institutionId
        )
          throw new NotFoundException('El estudiante no pertenece a ese grupo');
        await lockAcademicGroupAccess(
          tx,
          actor,
          institutionId,
          groupId,
          subjectId,
        );
        const period = await lockUniqueActiveAcademicPeriod(
          tx,
          institutionId,
          dto.expectedAcademicPeriodId,
        );
        const studentGroup = await tx.studentGroup.findFirst({
          where: {
            studentId,
            groupId,
            ...currentEnrollment(institutionId),
            academicPeriodId: period.id,
          },
          select: { id: true },
        });
        if (!studentGroup)
          throw new NotFoundException('El estudiante no pertenece a ese grupo');
        const offering = await lockActiveAcademicOffering(
          tx,
          period,
          groupId,
          subjectId,
        );
        if (
          dto.expectedOfferingId != null &&
          dto.expectedOfferingId !== offering.id
        )
          throw new ConflictException(
            'La oferta cambió. Actualiza la gestión académica antes de guardar.',
          );
        const { policy, competencyWeightsRecord } =
          await this.getInstitutionGradingPolicyWithWeights(institutionId, tx);
        this.validateAcademicGradeInput(dto, policy.gradeScaleMax);
        const recordKey = {
          studentId_academicOfferingId: {
            studentId,
            academicOfferingId: offering.id,
          },
        };
        const previousRecord = await tx.studentAcademicRecord.findUnique({
          where: recordKey,
        });
        if (
          previousRecord &&
          (previousRecord.groupId !== groupId ||
            previousRecord.subjectId !== subjectId)
        )
          throw new ConflictException(
            'El registro académico tiene un contexto inconsistente',
          );
        const previousGrades = await tx.evaluationGrade.findMany({
          where: {
            studentGroupId: studentGroup.id,
            academicEvaluation: { academicOfferingId: offering.id },
          },
          select: {
            id: true,
            nota: true,
            academicEvaluationId: true,
            updatedByTeacherId: true,
          },
        });
        const isV2 = Array.isArray(dto.evaluations);
        const changesGrade =
          dto.finalOverride !== undefined ||
          (Array.isArray(dto.evaluations)
            ? dto.evaluations.some(
                (entry) => entry.grade != null || entry.evaluationId != null,
              )
            : [dto.parcial1, dto.parcial2, dto.parcial3, dto.parcial4].some(
                (grade) => grade != null,
              ));
        const preserveFinal = previousRecord != null && !changesGrade;

        // Templates belong to the offering, not an individual student.
        // Do not silently rewrite metadata already used by another enrollment.
        const templateSelect = {
          id: true,
          academicOfferingId: true,
          titulo: true,
          tipo: true,
          porcentaje: true,
          termSlot: true,
          orden: true,
          competencyCategory: true,
          updatedAt: true,
        } as const;
        const ensureParcialTemplate = async (orden: number) => {
          const existing = await tx.academicEvaluation.findUnique({
            where: {
              academicOfferingId_orden: {
                academicOfferingId: offering.id,
                orden,
              },
            },
            select: templateSelect,
          });
          if (existing) {
            if (
              existing.tipo !== EvaluacionTipo.PARCIAL ||
              (existing.termSlot !== orden &&
                !(
                  existing.termSlot === null &&
                  existing.titulo === `Parcial ${orden}`
                ))
            )
              throw new ConflictException(
                'El parcial no corresponde a la evaluación registrada. Usa la gestión académica actualizada.',
              );
            return existing;
          }
          const created = await tx.academicEvaluation.create({
            data: {
              academicOfferingId: offering.id,
              titulo: `Parcial ${orden}`,
              tipo: EvaluacionTipo.PARCIAL,
              orden,
              termSlot: orden,
            },
            select: templateSelect,
          });
          await auditAcademicEvaluation(
            tx,
            actor,
            institutionId,
            null,
            created,
          );
          return created;
        };
        const ensureV2Template = async (
          input: UpsertStudentAcademicEvaluationDto,
        ) => {
          // A new blank row is not a request to erase an existing grade
          // matched by title. Removal requires a persisted evaluation ID.
          if (!input.evaluationId && input.grade == null) return null;
          const matches = input.evaluationId
            ? []
            : await tx.academicEvaluation.findMany({
                where: {
                  academicOfferingId: offering.id,
                  titulo: input.title,
                  termSlot: input.termSlot ?? null,
                },
                select: templateSelect,
                take: 2,
              });
          if (matches.length > 1)
            throw new ConflictException(
              'Hay varias evaluaciones con el mismo título y corte. Identifica la evaluación antes de guardar.',
            );
          const existing = input.evaluationId
            ? await tx.academicEvaluation.findUnique({
                where: { id: input.evaluationId },
                select: templateSelect,
              })
            : matches[0];
          if (
            input.evaluationId &&
            (!existing || existing.academicOfferingId !== offering.id)
          )
            throw new NotFoundException(
              'Evaluación no encontrada para esta oferta',
            );
          if (existing) {
            // An explicitly removed grade must never change shared metadata.
            if (input.grade == null || input.updateMetadata === false)
              return existing;
            const changes: Prisma.AcademicEvaluationUpdateInput = {
              ...(input.title !== existing.titulo
                ? { titulo: input.title }
                : {}),
              ...(input.type != null && input.type !== existing.tipo
                ? { tipo: input.type as EvaluacionTipo }
                : {}),
              ...(input.weight !== undefined &&
              input.weight !== existing.porcentaje
                ? { porcentaje: input.weight }
                : {}),
              ...(input.termSlot !== undefined &&
              input.termSlot !== existing.termSlot
                ? { termSlot: input.termSlot }
                : {}),
            };
            if (!Object.keys(changes).length) return existing;
            if (
              input.expectedTemplateUpdatedAt &&
              new Date(input.expectedTemplateUpdatedAt).getTime() !==
                existing.updatedAt.getTime()
            )
              throw new ConflictException(
                'La evaluación cambió. Actualiza la gestión académica antes de modificar sus datos.',
              );
            const other = await tx.evaluationGrade.findFirst({
              where: {
                academicEvaluationId: existing.id,
                studentGroupId: { not: studentGroup.id },
              },
              select: { id: true },
            });
            if (other)
              throw new ConflictException(
                'Esta evaluación tiene notas de otros estudiantes. Conserva su título, corte y peso antes de guardar.',
              );
            const updated = await tx.academicEvaluation.update({
              where: { id: existing.id },
              data: changes,
              select: templateSelect,
            });
            await auditAcademicEvaluation(
              tx,
              actor,
              institutionId,
              existing,
              updated,
            );
            return updated;
          }
          // Blank new cell: neither a grade nor a template is being recorded.
          if (input.grade == null) return null;
          const last = await tx.academicEvaluation.findFirst({
            where: { academicOfferingId: offering.id },
            orderBy: { orden: 'desc' },
            select: { orden: true },
          });
          const created = await tx.academicEvaluation.create({
            data: {
              academicOfferingId: offering.id,
              titulo: input.title,
              tipo:
                (input.type as EvaluacionTipo | undefined) ??
                EvaluacionTipo.PARCIAL,
              porcentaje: input.weight ?? null,
              orden: (last?.orden ?? 0) + 1,
              termSlot: input.termSlot ?? null,
            },
            select: templateSelect,
          });
          await auditAcademicEvaluation(
            tx,
            actor,
            institutionId,
            null,
            created,
          );
          return created;
        };

        // ── Guardado de evaluaciones ───────────────────────────────────────────────
        if (isV2 && Array.isArray(dto.evaluations)) {
          // v2 tiene prioridad
          const seen = new Set<number>();
          for (const evInput of dto.evaluations) {
            const template = await ensureV2Template(evInput);
            if (!template) continue;
            if (seen.has(template.id))
              throw new BadRequestException('Evaluación repetida');
            seen.add(template.id);
            if (evInput.grade == null) {
              await tx.evaluationGrade.deleteMany({
                where: {
                  academicEvaluationId: template.id,
                  studentGroupId: studentGroup.id,
                },
              });
              continue;
            }
            await tx.evaluationGrade.upsert({
              where: {
                academicEvaluationId_studentGroupId: {
                  academicEvaluationId: template.id,
                  studentGroupId: studentGroup.id,
                },
              },
              update: { nota: evInput.grade, updatedByTeacherId: actor.userId },
              create: {
                academicEvaluationId: template.id,
                studentGroupId: studentGroup.id,
                nota: evInput.grade,
                updatedByTeacherId: actor.userId,
              },
            });
          }
        } else {
          // v1 compat: parciales 1..4 → evaluaciones canónicas
          const parciales = [
            { orden: 1, nota: dto.parcial1 },
            { orden: 2, nota: dto.parcial2 },
            { orden: 3, nota: dto.parcial3 },
            { orden: 4, nota: dto.parcial4 },
          ];
          for (const p of parciales) {
            if (p.nota == null) continue;
            const template = await ensureParcialTemplate(p.orden);
            await tx.evaluationGrade.upsert({
              where: {
                academicEvaluationId_studentGroupId: {
                  academicEvaluationId: template.id,
                  studentGroupId: studentGroup.id,
                },
              },
              update: { nota: p.nota, updatedByTeacherId: actor.userId },
              create: {
                academicEvaluationId: template.id,
                studentGroupId: studentGroup.id,
                nota: p.nota,
                updatedByTeacherId: actor.userId,
              },
            });
          }
        }

        const subject = await tx.subject.findUnique({
          where: { id: subjectId, deletedAt: null, institutionId },
          select: { id: true, nombre: true },
        });
        if (!subject) {
          throw new NotFoundException('Materia no encontrada');
        }

        const evalGradesResult = await tx.evaluationGrade.findMany({
          where: {
            studentGroupId: studentGroup.id,
            academicEvaluation: { academicOfferingId: offering.id },
          },
          include: {
            academicEvaluation: {
              select: {
                id: true,
                titulo: true,
                tipo: true,
                orden: true,
                termSlot: true,
                porcentaje: true,
                competencyCategory: true,
              },
            },
          },
          orderBy: { academicEvaluation: { orden: 'asc' } },
        });

        const evaluaciones = evalGradesResult.map((g) => ({
          id: g.academicEvaluation.id,
          title: g.academicEvaluation.titulo,
          type: g.academicEvaluation.tipo,
          orden: g.academicEvaluation.orden,
          termSlot: g.academicEvaluation.termSlot,
          weight: g.academicEvaluation.porcentaje,
          grade: g.nota,
          updatedAt: g.updatedAt,
          updatedByTeacherId: g.updatedByTeacherId,
        }));

        const computedFinal = this.computeGradeForPolicy(
          evalGradesResult.map((g) => ({
            nota: g.nota,
            porcentaje: g.academicEvaluation.porcentaje,
            competencyCategory: g.academicEvaluation.competencyCategory ?? null,
          })),
          policy.gradingMode,
          competencyWeightsRecord,
        );

        // An omitted override is not an instruction to clear an existing
        // manual final grade (e.g. attendance or one competency cell edit).
        const requestedOverride =
          dto.finalOverride === undefined
            ? (previousRecord?.finalOverride ?? null)
            : dto.finalOverride;
        const wantsOverride = requestedOverride != null;
        const canOverride = Boolean(policy.allowFinalOverride);
        const finalValue = preserveFinal
          ? previousRecord.notaFinal
          : wantsOverride && canOverride
            ? requestedOverride
            : computedFinal;
        const finalSource = preserveFinal
          ? previousRecord.finalSource
          : wantsOverride && canOverride
            ? 'OVERRIDE'
            : finalValue != null
              ? 'COMPUTED'
              : 'NONE';
        const finalOverride = preserveFinal
          ? previousRecord.finalOverride
          : wantsOverride && canOverride
            ? requestedOverride
            : null;

        // An invalid historical grade cannot create a new invalid definitive.
        // No unrelated attendance/observations edit rewrites the grade history.
        if (
          !preserveFinal &&
          ((finalValue != null &&
            !this.isGradeInScale(finalValue, policy.gradeScaleMax)) ||
            (finalSource !== 'OVERRIDE' &&
              evalGradesResult.some(
                (grade) =>
                  !this.isGradeInScale(grade.nota, policy.gradeScaleMax),
              )))
        ) {
          throw new ConflictException(
            'Hay notas históricas fuera de la escala institucional. Corrige esas notas o el ajuste manual antes de recalcular la definitiva.',
          );
        }

        const changes = {
          ...(preserveFinal
            ? {}
            : {
                notaFinal: finalValue,
                finalSource,
                finalOverride,
                finalUpdatedAt: new Date(),
              }),
          progresoMateria: dto.progresoMateria,
          inasistenciasJustificadas: dto.inasistenciasJustificadas,
          inasistenciasInjustificadas: dto.inasistenciasInjustificadas,
          observaciones: dto.observaciones,
          updatedByTeacherId: actor.userId,
        };
        const updatedRecord = await tx.studentAcademicRecord.upsert({
          where: recordKey,
          update: changes,
          create: {
            studentId,
            groupId,
            subjectId,
            academicOfferingId: offering.id,
            ...changes,
            inasistenciasJustificadas: dto.inasistenciasJustificadas ?? 0,
            inasistenciasInjustificadas: dto.inasistenciasInjustificadas ?? 0,
          },
          select: {
            id: true,
            publicId: true,
            studentId: true,
            groupId: true,
            subjectId: true,
            notaFinal: true,
            finalSource: true,
            finalOverride: true,
            finalUpdatedAt: true,
            progresoMateria: true,
            inasistenciasJustificadas: true,
            inasistenciasInjustificadas: true,
            observaciones: true,
            updatedAt: true,
            academicOfferingId: true,
          },
        });

        const snapshot = (row: {
          notaFinal: number | null;
          finalSource: string;
          finalOverride: number | null;
          progresoMateria: number | null;
          inasistenciasJustificadas: number;
          inasistenciasInjustificadas: number;
          observaciones: string | null;
        }): Prisma.InputJsonObject => ({
          academicOfferingId: offering.id,
          studentId,
          groupId,
          subjectId,
          notaFinal: row.notaFinal,
          finalSource: row.finalSource,
          finalOverride: row.finalOverride,
          progresoMateria: row.progresoMateria,
          inasistenciasJustificadas: row.inasistenciasJustificadas,
          inasistenciasInjustificadas: row.inasistenciasInjustificadas,
          observaciones: row.observaciones,
        });
        const audits: Prisma.AuditLogCreateManyInput[] = [
          {
            userId: actor.userId,
            institutionId,
            tableName: 'StudentAcademicRecord',
            action: previousRecord ? 'UPDATE' : 'CREATE',
            recordId: String(updatedRecord.id),
            oldValues: previousRecord
              ? snapshot(previousRecord)
              : Prisma.DbNull,
            newValues: snapshot(updatedRecord),
          },
        ];
        const beforeById = new Map(previousGrades.map((g) => [g.id, g]));
        for (const grade of evalGradesResult) {
          const before = beforeById.get(grade.id);
          beforeById.delete(grade.id);
          if (
            before?.nota === grade.nota &&
            before.updatedByTeacherId === grade.updatedByTeacherId
          )
            continue;
          audits.push({
            userId: actor.userId,
            institutionId,
            tableName: 'EvaluationGrade',
            action: before ? 'UPDATE' : 'CREATE',
            recordId: String(grade.id),
            oldValues: before ? { ...before } : Prisma.DbNull,
            newValues: {
              academicEvaluationId: grade.academicEvaluationId,
              studentGroupId: studentGroup.id,
              nota: grade.nota,
              updatedByTeacherId: grade.updatedByTeacherId,
            },
          });
        }
        for (const before of beforeById.values())
          audits.push({
            userId: actor.userId,
            institutionId,
            tableName: 'EvaluationGrade',
            action: 'DELETE',
            recordId: String(before.id),
            oldValues: { ...before },
            newValues: Prisma.DbNull,
          });
        await tx.auditLog.createMany({ data: audits });

        return {
          record: {
            id: updatedRecord.publicId,
            studentId: updatedRecord.studentId,
            groupId: updatedRecord.groupId,
            subjectId: updatedRecord.subjectId,
            subject,
            evaluaciones: evalGradesResult.map((g) => ({
              titulo: g.academicEvaluation.titulo,
              tipo: g.academicEvaluation.tipo,
              orden: g.academicEvaluation.orden,
              porcentaje: g.academicEvaluation.porcentaje,
              nota: g.nota,
            })),
            notaFinal: updatedRecord.notaFinal,
            promedioMateria: computedFinal,
            progresoMateria: updatedRecord.progresoMateria,
            inasistenciasJustificadas: updatedRecord.inasistenciasJustificadas,
            inasistenciasInjustificadas:
              updatedRecord.inasistenciasInjustificadas,
            observaciones: updatedRecord.observaciones,
            updatedAt: updatedRecord.updatedAt,
            finalSource: updatedRecord.finalSource,
            finalOverride: updatedRecord.finalOverride,
            finalUpdatedAt: updatedRecord.finalUpdatedAt,
          },
          evaluaciones,
          final: {
            value: finalValue,
            source: finalSource,
            override: finalOverride,
          },
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
      },
    );
  }
}
