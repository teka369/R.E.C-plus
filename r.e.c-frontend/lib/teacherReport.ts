import { computeAverage, displayAverage } from "./academicGrades";
import { COMPETENCY_ORDER, computeCompetencyFinal, parseCompetencyWeights } from "./competencyConfig";
import type { GroupOfferingRow, TeacherAssignment } from "./academicApi";
import type { ClosedGroupAcademicOverview, GroupAcademicOverview, StudentAcademicRecord } from "./performanceApi";

export const slots = ["all", "1", "2", "3", "4"] as const;
export type Slot = typeof slots[number];
export const slotName = (slot: Slot) => slot === "all" ? "Período completo" : "Corte " + slot;
export const results = { meets: "Alcanza el mínimo", risk: "En riesgo", missing: "Sin nota" } as const;
export type Result = keyof typeof results;
export const scoreText = (n: number | null) => n === null ? "—" : n.toFixed(2).replace(".", ",");
export const percentage = (count: number, total: number) => total ? Math.round(100 * count / total) + " %" : "—";

export class ReportUnavailable extends Error {}
const incomplete = "Los datos del grupo están incompletos o repetidos. Actualiza antes de continuar.";
const missingWeights = "No se pudieron validar las categorías o los pesos de la materia. Revisa la configuración con Secretaría.";
export const unavailable = "La asignación ya no está disponible. Actualiza tus grupos y materias.";

export function activeAssignments(list: TeacherAssignment[], teacher: number) {
  const pairs = new Map<string, TeacherAssignment>();
  for (const a of list) {
    if (a.curriculumActive === false || (a.teacherId != null && a.teacherId !== teacher)) continue;
    if (!Number.isSafeInteger(a.group.id) || !Number.isSafeInteger(a.subject.id)) continue;
    pairs.set(a.group.id + ":" + a.subject.id, a);
  }
  return Array.from(pairs.values());
}

// Older v2 responses omit the category. Resolve only those entries from
// the current offering, matching by evaluation ID and never by column order.
export function needsCategories(data: GroupAcademicOverview, subjectId: number, slot: Slot) {
  return data.gradingMode === "COMPETENCY" && data.academicPeriod?.estado === "ACTIVE" &&
    data.students.some(entry => entry.records.some(record =>
      record.subjectId === subjectId && (slot !== "all" || record.notaFinal == null) &&
      record.evaluaciones?.some(e => e.competencyCategory === undefined &&
        (slot === "all" || e.termSlot === Number(slot)))));
}

function competencyScore(record: StudentAcademicRecord, slot: Slot, categories: Map<number, string | null>,
  weights: Record<string, number>) {
  if (slot === "all" && record.notaFinal != null) return record.notaFinal;
  const grades = (record.evaluaciones ?? []).filter(e => slot === "all" || e.termSlot === Number(slot)).map(e => {
    const category = e.competencyCategory !== undefined
      ? e.competencyCategory : e.evaluationId == null ? undefined : categories.get(e.evaluationId);
    if (category === undefined || (category !== null && !COMPETENCY_ORDER.some(c => c === category))) {
      throw new ReportUnavailable(missingWeights);
    }
    return { nota: "nota" in e ? e.nota : e.grade, competencyCategory: category };
  });
  return computeCompetencyFinal(grades, weights);
}

export function buildReport(data: GroupAcademicOverview, pair: TeacherAssignment, slot: Slot,
  offerings: GroupOfferingRow[] = []) {
  return buildReportForPeriod(data, pair, slot, offerings);
}

export function buildClosedReport(data: ClosedGroupAcademicOverview, pair: TeacherAssignment, periodId: number) {
  return buildReportForPeriod(data, pair, "all", [], periodId);
}

function buildReportForPeriod(data: GroupAcademicOverview | ClosedGroupAcademicOverview, pair: TeacherAssignment, slot: Slot,
  offerings: GroupOfferingRow[], closedPeriodId?: number) {
  const { academicPeriod, stats, students, gradingMode, group } = data;
  const historical = closedPeriodId !== undefined;
  if (historical) {
    if (!academicPeriod || academicPeriod.estado !== "CLOSED" || academicPeriod.id !== closedPeriodId ||
        !("readOnly" in data) || data.readOnly !== true || data.scope !== "ASSIGNED_SUBJECTS") {
      throw new ReportUnavailable(unavailable);
    }
    if (data.gradingPolicyStatus !== "FROZEN") {
      throw new ReportUnavailable("Regla histórica sin verificar. Secretaría debe conciliar este período antes de generar o descargar el reporte.");
    }
    if (!academicPeriod.fechaCierre || !Number.isFinite(Date.parse(academicPeriod.fechaCierre))) {
      throw new ReportUnavailable(incomplete);
    }
  } else if (!academicPeriod || academicPeriod.estado !== "ACTIVE" || "readOnly" in data) {
    throw new ReportUnavailable("No hay un período activo. Consulta con Secretaría antes de generar el informe.");
  }
  const matchingSubjects = data.subjects.filter(s => s.id === pair.subject.id);
  const subject = matchingSubjects[0];
  if (matchingSubjects.length !== 1 || group.id !== pair.group.id) throw new ReportUnavailable(unavailable);
  if (!stats || typeof stats.passingThreshold !== "number" || !Number.isFinite(stats.passingThreshold) || stats.totalStudents !== students.length ||
      !Number.isSafeInteger(academicPeriod.id) || !slots.includes(slot) ||
      (gradingMode !== "COMPETENCY" && gradingMode !== "SIMPLE")) {
    throw new ReportUnavailable(incomplete);
  }
  const threshold = stats.passingThreshold;
  if (historical && (typeof data.gradeScaleMax !== "number" || !Number.isFinite(data.gradeScaleMax) ||
      data.gradeScaleMax <= 0 || threshold < 0 || threshold > data.gradeScaleMax)) {
    throw new ReportUnavailable(incomplete);
  }
  const competencies = gradingMode === "COMPETENCY";
  const weights = competencies ? parseCompetencyWeights(data.competencyWeights) : null;
  if (competencies && !weights) throw new ReportUnavailable(missingWeights);
  const matching = offerings.filter(o => o.subjectId === subject.id && o.groupId === group.id);
  if (matching.length > 1) throw new ReportUnavailable(missingWeights);
  const categories = new Map(matching[0]?.academicEvaluations.map(e => [e.id, e.competencyCategory]));
  const seen = new Set<number>();
  const rows = students.map(entry => {
    const { student, records } = entry;
    if (!Number.isSafeInteger(student.id) || seen.has(student.id)) throw new ReportUnavailable(incomplete);
    seen.add(student.id);
    // legacyRecords are outside the active period, even when subjectId matches.
    const current = records.filter(r => r.subjectId === subject.id);
    if (current.length > 1) throw new ReportUnavailable(incomplete);
    const record = current[0];
    if (record && (!Array.isArray(record.evaluaciones) ||
        record.evaluaciones.some(e => !Number.isFinite("nota" in e ? e.nota : e.grade)))) {
      throw new ReportUnavailable(incomplete);
    }
    const final = record?.notaFinal ?? null;
    const manual = final !== null && (record.finalSource === "OVERRIDE" || record.finalOverride != null);
    let score: number | null = null;
    if (record) {
      // Closed reports use the canonical server result. A null result cannot
      // be replaced by a client-side average, even with raw evaluations present.
      if (historical) {
        if (record.notaFinal === undefined || record.promedioMateria === undefined)
          throw new ReportUnavailable(incomplete);
        score = record.notaFinal ?? record.promedioMateria;
      } else if (!competencies) score = displayAverage(record, slot);
      else score = competencyScore(record, slot, categories, weights!);
    }
    const justified = record?.inasistenciasJustificadas ?? null;
    const unjustified = record?.inasistenciasInjustificadas ?? null;
    if ([score, final].some(v => v != null && !Number.isFinite(v)) ||
        [justified, unjustified].some(v => v != null && (!Number.isSafeInteger(v) || v < 0))) {
      throw new ReportUnavailable(incomplete);
    }
    if (historical && [score, final].some(v => v !== null && (v < 0 || v > data.gradeScaleMax!))) {
      throw new ReportUnavailable(incomplete);
    }
    const result: Result = score === null ? "missing" : score >= threshold ? "meets" : "risk";
    return {
      studentId: student.id, name: student.apellidos + ", " + student.nombres,
      score, result, final, manual, justified, unjustified,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "es") || a.studentId - b.studentId);

  const counts = { meets: 0, risk: 0, missing: 0 };
  const frequency = new Map<number, number>();
  for (const row of rows) {
    counts[row.result]++;
    if (row.score != null) frequency.set(row.score, (frequency.get(row.score) ?? 0) + 1);
  }
  const distribution = Array.from(frequency, ([score, count]) => ({ score, count }))
    .sort((a, b) => a.score - b.score);
  return {
    periodId: academicPeriod.id, period: academicPeriod.nombre, groupId: group.id,
    group: [group.grade?.nombre, group.nombre].filter(Boolean).join(" · "),
    subjectId: subject.id, subject: subject.nombre, slot, threshold, competencies, rows, counts, distribution,
    total: rows.length, graded: rows.length - counts.missing, average: computeAverage(rows.map(r => r.score)),
    ...(historical ? { history: {
      closedAt: academicPeriod.fechaCierre!,
      code: academicPeriod.codigo,
      scale: data.gradeScaleMax!,
      weights,
    } } : {}),
  };
}

export type TeacherReport = ReturnType<typeof buildReport>;

export function calculationNote(report: TeacherReport) {
  if (report.history) return "Período cerrado: definitiva guardada o resultado canónico con la regla congelada al cierre (escala " +
    scoreText(report.history.scale) + "). No se recalcula con la política actual. Sólo esta materia y matrículas históricas retenidas; excluye registros retirados, eliminados, trasladados o sin vínculo verificable.";
  if (report.competencies) {
    return report.slot === "all"
      ? "Se usa la definitiva guardada o, si falta, el cálculo por competencias con los pesos del colegio."
      : "El corte pondera las categorías con nota según los pesos del colegio. La definitiva cubre todo el período.";
  }
  return report.slot === "all"
    ? "Se usa la definitiva guardada o, si falta, el promedio de las evaluaciones de la materia."
    : "El promedio del corte usa los pesos de las evaluaciones. La definitiva cubre todo el período, incluidos los ajustes manuales.";
}
