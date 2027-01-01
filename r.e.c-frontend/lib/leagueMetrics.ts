import type { GradePerformance, LeagueMetricEvidence } from "@/lib/performanceApi";

type ProgressReport = {
  asistenciaPromedio?: number | null;
  metricEvidence?: LeagueMetricEvidence;
};

/** Support existing backend clients without interpreting the legacy alias as
 * a measured attendance rate. Explicit null from the new contract wins. */
export function leagueProgress(report: ProgressReport | null | undefined) {
  return report?.metricEvidence
    ? report.metricEvidence.progressAverage
    : report?.asistenciaPromedio ?? null;
}

export function highestSubjectProgress(report: GradePerformance | null | undefined) {
  return report?.metricEvidence
    ? report.metricEvidence.highestSubjectProgressAverage
    : report?.porcentajeCursoMayorAsistencia ?? null;
}

export function leagueTraceRows(stats: GradePerformance | null | undefined) {
  const breakdown = stats?.scoreBreakdown;
  if (!breakdown || !stats) return [];
  const factors = [
    { key: "Promedio", raw: stats.promedioGeneral ?? null, component: breakdown.promedio },
    { key: "Progreso de materia", raw: leagueProgress(stats), component: breakdown.asistencia },
    { key: "Aprobación", raw: stats.aprobacion ?? null, component: breakdown.aprobacion },
    { key: "Reducción de ausencias registradas", raw: stats.reduccionAusencias ?? null, component: breakdown.recuperacionAusencias },
  ];
  return factors.map(({ key, raw, component }) => ({
    key, raw,
    // Zero contribution remains the actual formula, but zero is not evidence.
    normalized: raw == null ? null : component.normalized,
    weight: component.weight,
    contribution: component.contribution,
  }));
}

export const LEAGUE_ATTENDANCE_NOTE =
  "El progreso registrado de las materias no mide asistencia. No hay una tasa de asistencia verificable; las inasistencias son sumas de los registros académicos disponibles.";

export const LEAGUE_MISSING_SCORE_NOTE =
  "Sin datos no significa cero real. Un factor sin datos aporta 0 al puntaje actual; los cambios en registros o matrícula también pueden alterar las ausencias registradas.";
