import type { AcademicEvaluationGrade, GroupStudentEntry, StudentAcademicRecord } from "./performanceApi";
import { computeCompetencyFinal } from "./competencyConfig";

export type Grade = { grade: number | null; weight: number | null };
export type NormalizedEval = Grade & {
  title: string;
  grade: number;
  termSlot: number | null;
  competencyCategory: string | null;
  updatedAt?: string;
};

// Only older payloads without the field used the order as a cut.
// An explicit null is an unassigned evaluation, even if it is first.
export function legacySlot(e: AcademicEvaluationGrade) {
  if (e.termSlot !== undefined) return e.termSlot;
  return e.orden >= 1 && e.orden <= 4 ? e.orden : null;
}

export function normalizeEvaluations(record: StudentAcademicRecord): NormalizedEval[] {
  const out: NormalizedEval[] = [];
  for (const e of record.evaluaciones ?? []) {
    if (!e || typeof e !== "object") continue;
    if ("grade" in e && Number.isFinite(e.grade)) {
      out.push({
        title: e.title, grade: e.grade, weight: e.weight ?? null,
        termSlot: e.termSlot ?? null, competencyCategory: e.competencyCategory ?? null, updatedAt: e.updatedAt,
      });
    } else if ("nota" in e && Number.isFinite(e.nota)) {
      out.push({
        title: e.titulo, grade: e.nota, weight: e.porcentaje ?? null,
        termSlot: legacySlot(e), competencyCategory: e.competencyCategory ?? null,
      });
    }
  }
  return out;
}

export function computeAverage(values: (number | null)[]) {
  const valid = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (!valid.length) return null;
  return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2));
}

// Mirrors PerformanceService.computeWeightedPromedio in SIMPLE mode.
// Missing grades never count as zero. A positive weight switches the
// denominator to the sum of positive weights of graded evaluations.
export function gradeSummary(rows: Grade[]) {
  const graded = rows.filter((e): e is Grade & { grade: number } =>
    e.grade != null && Number.isFinite(e.grade),
  );
  const weighted = graded.filter((e) => (e.weight ?? 0) > 0);
  const weight = weighted.reduce((sum, e) => sum + (e.weight ?? 0), 0);
  const points = weighted.reduce((sum, e) => sum + e.grade * (e.weight ?? 0), 0);
  return {
    average: weight > 0 ? Number((points / weight).toFixed(2)) : computeAverage(graded.map(e => e.grade)),
    weighted: weight > 0,
    excluded: weight > 0 ? graded.length - weighted.length : 0,
  };
}

export type AcademicDisplayPolicy = {
  gradingMode?: string;
  competencyWeights?: Record<string, number>;
};

export function displayAverage(
  record: StudentAcademicRecord,
  filter: string,
  evaluations = normalizeEvaluations(record),
  policy?: AcademicDisplayPolicy | null,
) {
  if (filter === "all" && record.notaFinal != null) return record.notaFinal;
  const selected = filter === "all"
    ? evaluations
    : evaluations.filter(e => e.termSlot === Number(filter));
  if (policy?.gradingMode === "COMPETENCY") {
    // The bulletin, summary and coverage all use the same category calculator.
    // A zero or missing category weight cannot manufacture a provisional grade.
    return computeCompetencyFinal(
      selected.map(e => ({ nota: e.grade, competencyCategory: e.competencyCategory })),
      policy.competencyWeights ?? {},
    );
  }
  if (filter === "all") return record.promedioMateria ?? gradeSummary(selected).average;
  return gradeSummary(selected).average;
}

/** One displayed score per student, regardless of how many subjects have
 * grades. Missing grades do not enter the average; a real zero does. */
export function averageAcademicRecords(
  records: StudentAcademicRecord[], filter: string, policy?: AcademicDisplayPolicy | null,
) {
  return computeAverage(records.map(record => displayAverage(record, filter, undefined, policy)));
}

/** The director's authorized API scope may exceed their teaching assignments.
 * Every KPI in the editor uses the same visible subjects for every cut. */
export function summarizeTeachingGroup(
  students: GroupStudentEntry[], visibleSubjectIds: ReadonlySet<number>,
  filter: string, passingThreshold: number, policy?: AcademicDisplayPolicy | null,
) {
  const averages = students.map(({ records }) =>
    averageAcademicRecords(records.filter(record => visibleSubjectIds.has(record.subjectId)), filter, policy),
  ).filter((average): average is number => average != null);
  const total = students.length;
  const aprobados = averages.filter(average => average >= passingThreshold).length;
  const coverage = averages.length;
  return {
    total, aprobados, coverage,
    promedio: computeAverage(averages),
    pctAprobados: total ? Math.round(100 * aprobados / total) : 0,
    pctCobertura: total ? Math.round(100 * coverage / total) : 0,
    enRiesgo: averages.filter(average => average < passingThreshold).length,
  };
}

export function gradeLabel(value: number | null, minimum: number) {
  if (value == null) return "Sin nota";
  if (value < minimum) return "En riesgo";
  return value >= 4 ? "Aprobado" : "Suficiente";
}

export function parseWeight(raw: string) {
  const text = raw.trim().replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) && n >= 0 && n <= 100 ? n : NaN;
}

// Only rows explicitly left blank in the simulator are hypothetical pending
// evaluations. Observed cuts do not tell us how many assessments remain.
export function simulateGrades(rows: Grade[], target: number, max: number) {
  if (rows.some(({ grade, weight }) =>
    (grade != null && (!Number.isFinite(grade) || grade < 0 || grade > max)) ||
    (weight != null && (!Number.isFinite(weight) || weight < 0 || weight > 100))
  )) return { kind: "invalid" as const, average: null };

  const { average } = gradeSummary(rows);
  const weighted = rows.some(e => (e.weight ?? 0) > 0);
  if (weighted && rows.some(e => !e.weight)) {
    return { kind: "mixed" as const, average };
  }
  const pending = rows.filter(e => e.grade == null);
  if (!pending.length) return { kind: "current" as const, average };

  const units = (e: Grade) => weighted ? e.weight ?? 0 : 1;
  const total = rows.reduce((sum, e) => sum + units(e), 0);
  const remaining = pending.reduce((sum, e) => sum + units(e), 0);
  const earned = rows.reduce((sum, e) => sum + (e.grade ?? 0) * units(e), 0);
  const maximum = gradeSummary(rows.map(e => ({ ...e, grade: e.grade ?? max }))).average!;
  if (maximum < target) return { kind: "impossible" as const, average, maximum };

  // Aim for the threshold before rounding, without relying on a generous
  // rounding rule at the boundary. Keep a reachable maximum in range.
  const required = (target * total - earned) / remaining;
  const needed = Math.min(max, Math.max(0, Math.ceil(required * 100 - 1e-9) / 100));
  return { kind: "needed" as const, average, needed, count: pending.length };
}
