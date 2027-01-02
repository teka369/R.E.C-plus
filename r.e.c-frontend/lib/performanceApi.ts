import api from "@/lib/axios";

// ── Shared ───────────────────────────────────────────────────────────────────

export type GradeEntry = {
  label: string;
  value: number | null;
  period?: number;
  inasistenciasJustificadas?: number;
  inasistenciasInjustificadas?: number;
};

export type AcademicEvaluationGrade = {
  templateUpdatedAt?: string;
  /** id de AcademicEvaluation en backend (overview v2 / estudiante v2) */
  evaluationId?: number;
  titulo: string;
  tipo: string;
  orden: number;
  termSlot?: number | null;
  porcentaje: number | null;
  nota: number;
  competencyCategory?: string | null;
};

/** Ítems de `evaluaciones` en GET estudiante `?v=2` */
export type StudentEvaluationV2 = {
  evaluationId?: number;
  title: string;
  type?: string;
  orden: number;
  termSlot?: number | null;
  weight?: number | null;
  grade: number;
  competencyCategory?: string | null;
  updatedAt?: string;
  updatedByTeacherId?: number | null;
};

// ── Grade Performance (group-level stats) ────────────────────────────────────

export type GradePerformance = {
  id: number;
  groupId: number;
  promedioGeneral: number | null;
  /** Legacy name: mean registered subject progress, not attendance. */
  asistenciaPromedio: number | null;
  aprobacion: number | null;
  mejorAsignatura: string | null;
  estudiantesDestacados: string | null;
  inasistenciasJustificadas: number | null;
  inasistenciasInjustificadas: number | null;
  /** Legacy name: highest subject progress average. */
  porcentajeCursoMayorAsistencia: number | null;
  variacionPromedio: number | null;
  variacionAprobacion: number | null;
  reduccionAusencias: number | null;
  tendenciaGeneral: string | null;
  leagueScore?: number;
  scoreBreakdown?: ScoreBreakdown;
  derivedSignals?: DerivedSignals;
  metricEvidence?: LeagueMetricEvidence;
  createdAt: string;
  updatedAt: string;
};

export type ScoreComponent = {
  raw: number;
  normalized: number;
  weight: number;
  contribution: number;
};

export type ScoreBreakdown = {
  promedio: ScoreComponent;
  asistencia: ScoreComponent;
  aprobacion: ScoreComponent;
  recuperacionAusencias: ScoreComponent;
  total: number;
};

export type DerivedSignals = {
  recoveryCompletionRate: number | null;
  resourcesPerSubject: number;
  activeSyllabusRate: number;
};

/** Evidence from the exact scoped academic records used in this calculation.
 * Record counts are not the number of planned or attended classes. */
export type LeagueMetricEvidence = {
  progressSource: "SUBJECT_PROGRESS";
  progressAverage: number | null;
  highestSubjectProgressAverage: number | null;
  progressRecordCount: number;
  academicRecordCount: number;
  attendanceRate: null;
};

export type GradeRankingRow = {
  groupId: number;
  groupName: string;
  gradeId: number;
  gradeName: string;
  score: number;
  promedioGeneral: number | null;
  /** Legacy name: mean registered subject progress, not attendance. */
  asistenciaPromedio: number | null;
  aprobacion: number | null;
  hasStats: boolean;
  scoreBreakdown: ScoreBreakdown;
  derivedSignals: DerivedSignals;
  metricEvidence?: LeagueMetricEvidence;
};

export type UpsertGradePerformanceInput = {
  promedioGeneral?: number;
  asistenciaPromedio?: number;
  aprobacion?: number;
  mejorAsignatura?: string;
  tendenciaGeneral?: string;
};

// ── Student Academic Record ───────────────────────────────────────────────────

export type StudentAcademicRecord = {
  /**
   * Identificador público del registro académico (UUID en backend).
   * Nota: no es incremental numérico.
   */
  id: string;
  subjectId: number;
  subject: { id: number; nombre: string };
  /**
   * Fuente canónica: v1 = AcademicEvaluationGrade; v2 estudiante = StudentEvaluationV2.
   */
  evaluaciones?: Array<AcademicEvaluationGrade | StudentEvaluationV2>;

  /** Respuestas antiguas / compat; la UI docente v2 no los usa como fuente de lectura */
  parcial1?: number | null;
  parcial2?: number | null;
  parcial3?: number | null;
  parcial4?: number | null;
  gradesJson?: string | null;

  notaFinal: number | null;
  promedioMateria: number | null;
  progresoMateria: number | null;
  inasistenciasJustificadas: number;
  inasistenciasInjustificadas: number;
  totalInasistencias?: number;
  observaciones: string | null;
  updatedAt: string;
  finalSource?: string | null;
  finalOverride?: number | null;
};

export type UpsertStudentAcademicEvaluationPayload = {
  updateMetadata?: boolean;
  expectedTemplateUpdatedAt?: string;
  evaluationId?: number;
  title: string;
  type?: string;
  termSlot?: number | null;
  weight?: number | null;
  grade?: number | null;
};

export type UpsertStudentAcademicInput = {
  expectedAcademicPeriodId?: number;
  expectedOfferingId?: number;
  /** Payload canónico v2 (recomendado en docente) */
  evaluations?: UpsertStudentAcademicEvaluationPayload[];
  finalOverride?: number | null;
  parcial1?: number;
  parcial2?: number;
  parcial3?: number;
  parcial4?: number;
  notaFinal?: number;
  progresoMateria?: number;
  inasistenciasJustificadas?: number;
  inasistenciasInjustificadas?: number;
  observaciones?: string;
};

// ── Student Academic Response (single student) ───────────────────────────────

export type StudentAcademicSimulatorInputs = {
  termSlotsAvailable?: number[];
  gradeScaleMax: number;
  passingThreshold: number;
  pendingEvaluations?: number;
  currentAverage?: number;
};

export type StudentAcademicResponse = {
  student: { id: number; nombres: string; apellidos: string; email: string };
  group: { id: number; nombre: string; grade: { id: number; nombre: string } };
  summary: {
    promedioGeneral: number | null;
    materiasConRegistro: number;
    inasistenciasJustificadas: number;
    inasistenciasInjustificadas: number;
    totalInasistencias: number;
  };
  records: StudentAcademicRecord[];
  /** Registros históricos sin período verificable; no cuentan en el período actual. */
  legacyRecords?: StudentAcademicRecord[];
  /** GET ?v=2 */
  academicPeriod?: AcademicPeriodSummary | null;
  termSlotsAvailable?: number[];
  simulatorInputs?: StudentAcademicSimulatorInputs;
  /** GET ?v=2 — vigencia de la política del período. */
  gradingPolicyStatus?: 'CURRENT' | 'FROZEN' | 'UNVERIFIED';
  /** GET ?v=2 — política institucional de calificación */
  gradingMode?: string;
  competencyWeights?: Record<string, number>;
};

// ── Group Academic Overview ───────────────────────────────────────────────────

export type AcademicPeriodSummary = {
  id: number;
  codigo: string | null;
  nombre: string;
  estado: string;
  tipo?: string;
  fechaInicio?: string;
  fechaFin?: string;
  fechaCierre?: string | null;
};

export type GroupStudentEntry = {
  student: { id: number; nombres: string; apellidos: string; email: string };
  promedioGeneral: number | null;
  records: StudentAcademicRecord[];
  /** Registros históricos sin período verificable; no cuentan en el período actual. */
  legacyRecords?: StudentAcademicRecord[];
};

export type GroupAcademicOverview = {
  group: { id: number; nombre: string; grade: { id: number; nombre: string } };
  subjects: Array<{ id: number; nombre: string }>;
  students: GroupStudentEntry[];
  /** Presente con GET ?v=2 */
  academicPeriod?: AcademicPeriodSummary | null;
  /** Cortes con al menos una evaluación en el grupo (v2); si no hay, [1–4] */
  termSlotsAvailable?: number[];
  /** GET ?v=2 — política institucional de calificación */
  gradingMode?: string;
  /** Escala de lectura y límite de captura (la API de entrada sigue limitada a 5). */
  gradeScaleMax?: number;
  gradeInputMax?: number;
  competencyWeights?: Record<string, number>;
  stats?: {
    passingThreshold: number;
    totalStudents: number;
    coverageCount: number;
    groupAverage: number | null;
    approvedCount: number;
    approvalRate: number;
  };
};

/** Historical read-only API; deliberately not assignable to the grade editor. */
export type ClosedGroupAcademicOverview = Omit<GroupAcademicOverview,
  "students" | "academicPeriod" | "stats" | "gradeInputMax"> & {
  readOnly: true;
  scope: "ASSIGNED_SUBJECTS" | "RETAINED_GROUP";
  gradingPolicyStatus: "FROZEN" | "UNVERIFIED";
  academicPeriod: AcademicPeriodSummary;
  rectification?: { status: "AVAILABLE" | "SCHOOL_DISABLED" | "UNVERIFIED"; maxGrade: number | null };
  students: (Omit<GroupStudentEntry, "student" | "records"> & {
    student: Omit<GroupStudentEntry["student"], "email">;
    records: (StudentAcademicRecord & { rectificationEligible?: boolean })[];
  })[];
  stats: Omit<NonNullable<GroupAcademicOverview["stats"]>, "passingThreshold" | "approvedCount" | "approvalRate"> & {
    passingThreshold: number | null;
    approvedCount: number | null;
    approvalRate: number | null;
  };
};

export type ClosedFinalRectificationInput = {
  expectedRecordId: string;
  expectedUpdatedAt: string;
  expectedNotaFinal: number;
  nuevaDefinitiva: number;
  motivo: string;
  referenciaAutorizacion: string;
};

export type ClosedFinalRectificationResult = {
  recordId: string;
  periodId: number;
  notaFinal: number;
  finalOverride: number;
  finalSource: "OVERRIDE";
  updatedAt: string;
  auditId: number;
  fecha: string;
};

// ── API ───────────────────────────────────────────────────────────────────────

export const performanceApi = {
  async getByGrade(grade: string): Promise<GradePerformance | null> {
    const res = await api.get<GradePerformance | null>(
      `/performance/grades/${encodeURIComponent(grade)}`,
    );
    return res.data;
  },

  async getByGroup(groupId: number, signal?: AbortSignal): Promise<GradePerformance | null> {
    const res = await api.get<GradePerformance | null>(`/performance/groups/${groupId}`, { signal });
    return res.data;
  },

  async getGradeRanking(gradeId: number, signal?: AbortSignal): Promise<GradeRankingRow[]> {
    const res = await api.get<GradeRankingRow[]>(`/performance/grades/${gradeId}/ranking`, { signal });
    return res.data;
  },

  async upsertByGrade(
    grade: string,
    payload: UpsertGradePerformanceInput,
  ): Promise<GradePerformance | null> {
    const res = await api.post<GradePerformance | null>(
      `/performance/grades/${encodeURIComponent(grade)}`,
      payload,
    );
    return res.data;
  },

  async upsertGradePerformance(
    gradeId: number,
    payload: UpsertGradePerformanceInput,
  ): Promise<GradePerformance> {
    const res = await api.post<GradePerformance>(`/performance/grades/${gradeId}`, payload);
    return res.data;
  },

  async getStudentAcademic(studentId: number, signal?: AbortSignal): Promise<StudentAcademicResponse> {
    const res = await api.get<StudentAcademicResponse>(
      `/performance/students/${studentId}/academic?v=2`, {signal},
    );
    return res.data;
  },

  async getGroupAcademicOverview(groupId: number, signal?: AbortSignal): Promise<GroupAcademicOverview> {
    const res = await api.get<GroupAcademicOverview>(
      `/performance/groups/${groupId}/students-academic?v=2`, { signal },
    );
    return res.data;
  },

  async getClosedGroupAcademicOverview(groupId: number, periodId: number, signal?: AbortSignal): Promise<ClosedGroupAcademicOverview> {
    const res = await api.get<ClosedGroupAcademicOverview>(
      `/performance/groups/${groupId}/closed-periods/${periodId}/students-academic`, { signal },
    );
    return res.data;
  },

  async rectifyClosedFinal(groupId: number, periodId: number, studentId: number, subjectId: number,
    payload: ClosedFinalRectificationInput, signal?: AbortSignal): Promise<ClosedFinalRectificationResult> {
    // One attempt per deliberate confirmation: even a 401 requires a fresh
    // consultation, not the client's usual transparent authentication retry.
    const config = { signal, _retried: true };
    const res = await api.post<ClosedFinalRectificationResult>(
      `/performance/groups/${groupId}/closed-periods/${periodId}/students/${studentId}/subjects/${subjectId}/rectify-final`,
      payload, config,
    );
    return res.data;
  },

  async upsertStudentAcademic(
    groupId: number,
    studentId: number,
    subjectId: number,
    payload: UpsertStudentAcademicInput,
  ): Promise<StudentAcademicRecord> {
    const res = await api.post<{ record: StudentAcademicRecord }>(
      `/performance/groups/${groupId}/students/${studentId}/subjects/${subjectId}/academic`,
      payload,
    );
    return res.data.record;
  },
};
