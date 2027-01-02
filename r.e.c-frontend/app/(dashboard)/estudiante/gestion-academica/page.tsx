"use client";

import { LegacyAcademicRecords } from "@/components/LegacyAcademicRecords";
import {
  computeAverage, displayAverage, gradeLabel, gradeSummary, legacySlot,
  normalizeEvaluations, parseWeight, simulateGrades, type NormalizedEval,
} from "@/lib/academicGrades";
import { useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import CompetencyBulletin from "@/components/estudiante/CompetencyBulletin";
import {
  performanceApi,
  type AcademicEvaluationGrade,
  type StudentAcademicRecord,
  type StudentAcademicResponse,
  type StudentEvaluationV2,
} from "@/lib/performanceApi";
import {
  FiAlertTriangle,
  FiBook,
  FiCheckCircle,
  FiChevronDown,
  FiChevronUp,
  FiInfo,
  FiMinus,
  FiPlus,
  FiZap,
} from "react-icons/fi";

const COBERTURA_MATERIA_TOOLTIP =
  "100%: esta materia tiene al menos una nota en el corte seleccionado. 0%: aún no hay notas registradas en ese corte.";

/** Evaluaciones para boletín COMPETENCY (respeta filtro de corte). */
function mapCompetencyEvaluations(
  record: StudentAcademicRecord,
  termSlotFilter: string,
): Array<{ titulo: string; competencyCategory: string | null; nota: number | null }> {
  const raw = record.evaluaciones ?? [];
  const out: Array<{ titulo: string; competencyCategory: string | null; nota: number | null }> = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    let titulo: string;
    let nota: number | null;
    let termSlot: number | null = null;
    let competencyCategory: string | null = null;

    if ("grade" in e && typeof (e as { grade: unknown }).grade === "number") {
      const v = e as StudentEvaluationV2;
      titulo = v.title;
      nota = v.grade;
      termSlot = typeof v.termSlot === "number" ? v.termSlot : null;
      competencyCategory = v.competencyCategory ?? null;
    } else if ("nota" in e) {
      const v = e as AcademicEvaluationGrade;
      titulo = v.titulo;
      nota = typeof v.nota === "number" ? v.nota : null;
      termSlot = legacySlot(v);
      competencyCategory = v.competencyCategory ?? null;
    } else continue;

    if (termSlotFilter !== "all") {
      const slot = Number(termSlotFilter);
      if (termSlot !== slot) continue;
    }
    out.push({ titulo, competencyCategory, nota });
  }
  return out;
}

function getRecordAbsences(record: StudentAcademicRecord): { justificadas: number; injustificadas: number } {
  return {
    justificadas: record.inasistenciasJustificadas ?? 0,
    injustificadas: record.inasistenciasInjustificadas ?? 0,
  };
}

function getTermSlotFilterLabel(termSlotFilter: string): string {
  return termSlotFilter === "all" ? "Todos los cortes" : `Corte ${termSlotFilter}`;
}

function groupEvalsBySlot(evals: NormalizedEval[]): Map<number | "none", NormalizedEval[]> {
  const map = new Map<number | "none", NormalizedEval[]>();
  for (const e of evals) {
    const key: number | "none" =
      e.termSlot != null && e.termSlot >= 1 && e.termSlot <= 4 ? e.termSlot : "none";
    const list = map.get(key) ?? [];
    list.push(e);
    map.set(key, list);
  }
  return map;
}

function formatEvalLine(ev: NormalizedEval): string {
  const parts = [ev.title];
  if (ev.weight != null && ev.weight > 0) {
    parts.push(`${ev.weight}%`);
  }
  parts.push(ev.grade.toFixed(2));
  return parts.join(" — ");
}

function gradeColor(value: number | null | undefined, passingThreshold: number): string {
  if (value == null) return "text-rec-text-subtle";
  if (value >= Math.max(4, passingThreshold)) return "text-rec-primary";
  if (value >= passingThreshold) return "text-rec-warning-text";
  return "text-rec-danger-text";
}

function gradeBadgeClass(value: number | null | undefined, passingThreshold: number): string {
  if (value == null) return "bg-rec-bg-muted text-rec-text-subtle";
  if (value >= Math.max(4, passingThreshold)) return "bg-rec-success-bg-muted text-rec-success-text";
  if (value >= passingThreshold) return "bg-rec-warning-bg text-rec-warning-text";
  return "bg-rec-danger-bg-strong text-rec-danger-text";
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function EstudianteGestionAcademicaPage() {
  const { user } = useAuth();
  const [data, setData] = useState<StudentAcademicResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [termSlotFilter, setTermSlotFilter] = useState<string>("all");

  useEffect(() => {
    const run = async () => {
      const studentId = Number(user?.id);
      if (!studentId) return;
      try {
        setLoading(true);
        setError(null);
        const response = await performanceApi.getStudentAcademic(studentId);
        setData(response);
      } catch {
        setError("No se pudo cargar tu gestión académica");
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [user?.id]);

  const records = useMemo(() => data?.records ?? [], [data?.records]);

  const gradeScaleMax = data?.simulatorInputs?.gradeScaleMax ?? 5;
  const passingThreshold = data?.simulatorInputs?.passingThreshold ?? 3;

  const recordsWithEvals = useMemo(
    () => records.map((r) => ({ record: r, evals: normalizeEvaluations(r) })),
    [records],
  );

  const slotsWithData = useMemo(
    () => new Set(recordsWithEvals.flatMap(({ evals }) => evals.map(e => e.termSlot))),
    [recordsWithEvals],
  );

  const totalAbsences = useMemo(() => {
    if (!records.length) return 0;
    return records.reduce((acc, record) => {
      const abs = getRecordAbsences(record);
      return acc + abs.justificadas + abs.injustificadas;
    }, 0);
  }, [records]);

  const promedioFiltrado = useMemo(
    () =>
      computeAverage(
        recordsWithEvals.map(({ record, evals }) => displayAverage(record, termSlotFilter, evals, data)),
      ),
    [recordsWithEvals, termSlotFilter, data],
  );

  const materiasConRegistroFiltradas = useMemo(
    () => recordsWithEvals.filter(({ record, evals }) => displayAverage(record, termSlotFilter, evals, data) != null).length,
    [recordsWithEvals, termSlotFilter, data],
  );

  const periodProgress = useMemo(() => {
    if (!records.length) return 0;
    return Math.round((materiasConRegistroFiltradas / records.length) * 100);
  }, [materiasConRegistroFiltradas, records.length]);

  const atRisk =
    data != null &&
    ((promedioFiltrado != null && promedioFiltrado < passingThreshold) ||
      (termSlotFilter === "all" && totalAbsences >= 8));

  const globalPromedio = data?.summary.promedioGeneral;
  const globalPassing =
    globalPromedio != null && globalPromedio >= passingThreshold;

  const isCompetencyMode = data?.gradingMode === "COMPETENCY";

  return (
    <section className="space-y-5">
      <header id="tour-est-ges-header" className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi aprendizaje</p>
        <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Mis notas</h1>
        <p className="mt-1 text-sm text-rec-text-muted">Notas por corte y seguimiento por materia, con la escala de tu institución.</p>
        {data?.academicPeriod != null ? (
          <p className="mt-2 text-sm text-rec-text-secondary">
            {data.academicPeriod.nombre}
            {data.academicPeriod.codigo ? ` (${data.academicPeriod.codigo})` : ""}
            {data.academicPeriod.estado === "CLOSED" ? " · período cerrado" : ""}
          </p>
        ) : null}
      </header>

      {loading && (
        <div className="rounded-xl bg-rec-bg-elevated border border-rec-border-default p-6 sm:p-8 text-center text-sm text-rec-text-subtle">
          Cargando información académica...
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text">
          <FiAlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {!loading && data && data.gradingPolicyStatus === "UNVERIFIED" && (
        <section className="space-y-4">
          <div role="status" className="rounded-xl border border-rec-warning-border bg-rec-warning-bg p-4 text-sm text-rec-warning-text">
            Este período cerrado no tiene una política de calificación verificada.
            Secretaría debe conciliarla. Se conservan las notas registradas y las
            definitivas guardadas, sin recalcular promedios ni simular resultados.
          </div>
          {records.length === 0 && <p className="text-sm text-rec-text-muted">No hay registros por materia.</p>}
          {recordsWithEvals.map(({ record, evals }) => (
            <article key={record.id} className="rounded-xl border border-rec-border-default p-4 bg-rec-bg-elevated">
              <h2 className="font-semibold text-rec-text-primary">{record.subject.nombre}</h2>
              <p className="mt-2 text-sm text-rec-text-secondary">
                Definitiva registrada: {record.notaFinal == null ? "Sin definitiva" : record.notaFinal.toFixed(2)}
              </p>
              <p className="mt-1 text-sm text-rec-text-secondary">
                Inasistencias registradas: {getRecordAbsences(record).justificadas + getRecordAbsences(record).injustificadas}
              </p>
              {record.observaciones && <p className="mt-1 break-words text-sm text-rec-text-secondary">{record.observaciones}</p>}
              <ul className="mt-2 space-y-1 text-sm text-rec-text-muted">
                {evals.map((ev, index) => <li className="break-words" key={index}>{ev.title}: {ev.grade.toFixed(2)}</li>)}
              </ul>
            </article>
          ))}
          <LegacyAcademicRecords records={data.legacyRecords} />
        </section>
      )}

      {!loading && data && data.gradingPolicyStatus !== "UNVERIFIED" && (
        <>
          {atRisk && (
            <div className="flex items-start gap-3 rounded-xl bg-rec-danger-bg border border-rec-danger-border px-4 py-3 text-sm text-rec-danger-text">
              <FiAlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Alerta académica</p>
                <p className="text-rec-danger-text text-xs mt-0.5">
                  {termSlotFilter === "all"
                    ? "Tu promedio o número de inasistencias requieren atención. Habla con tu director de grupo."
                    : "Tu promedio en el corte seleccionado requiere atención. Habla con tu director de grupo."}
                </p>
              </div>
            </div>
          )}

          <div id="tour-est-ges-controls" className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default shadow-sm p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-2 block">
                  Corte (filtro)
                </span>
                <select
                  className="w-full rounded-xl border border-rec-border-default bg-rec-bg-base px-4 py-2.5 text-sm font-medium text-rec-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--rec-primary)]"
                  value={termSlotFilter}
                  onChange={(e) => setTermSlotFilter(e.target.value)}
                >
                  <option value="all">Todos los cortes</option>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={String(n)}>
                      Corte {n}
                      {slotsWithData.has(n) ? " · con datos" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-2">
                  Ciclo académico
                </p>
                {data.academicPeriod == null ? (
                  <p className="text-sm text-rec-warning-text font-medium">
                    No hay período académico activo. Consulta en Secretaría.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-rec-text-primary">{data.academicPeriod.nombre}</span>
                    {data.academicPeriod.codigo ? (
                      <span className="text-xs text-rec-text-subtle">({data.academicPeriod.codigo})</span>
                    ) : null}
                    {data.academicPeriod.estado === "CLOSED" && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rec-warning-bg text-rec-warning-text border border-rec-warning-border">
                        Período cerrado
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-rec-border-subtle pt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-rec-text-muted">
                Escala: <span className="font-semibold text-rec-text-primary">0 – {gradeScaleMax}</span>
              </span>
              <span className="text-rec-text-muted">
                Aprobación: mínimo{" "}
                <span className="font-semibold text-rec-text-primary">{passingThreshold.toFixed(2)}</span>
              </span>
              {termSlotFilter !== "all" ? null : globalPassing ? (
                <span className="text-rec-success-text font-semibold flex items-center gap-1">
                  <FiCheckCircle className="w-4 h-4" />
                  Tu promedio general alcanza el mínimo.
                </span>
              ) : globalPromedio != null ? (
                <span className="text-rec-text-subtle text-xs">
                  Promedio general actual: {globalPromedio.toFixed(2)}
                </span>
              ) : null}
            </div>
          </div>

          <p id="tour-est-ges-kpis" className="text-sm text-rec-text-secondary">
            {termSlotFilter === "all" ? "Promedio general" : `Promedio ${getTermSlotFilterLabel(termSlotFilter).toLowerCase()}`} {promedioFiltrado != null ? promedioFiltrado.toFixed(2) : "—"} ({gradeLabel(promedioFiltrado, passingThreshold)}) · {materiasConRegistroFiltradas} materias con nota · cobertura {periodProgress}% · {totalAbsences} inasistencias acumuladas
          </p>

          <div id="tour-est-ges-grupo" className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default shadow-sm px-5 py-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--rec-primary)] to-[var(--rec-primary-strong)] flex items-center justify-center text-rec-text-on-primary shrink-0">
              <FiCheckCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-rec-text-subtle uppercase font-semibold tracking-wide">Grupo asignado</p>
              <p className="text-sm font-bold text-rec-text-primary">
                {data.group?.grade?.nombre && data.group?.nombre
                  ? `${data.group.grade.nombre} – ${data.group.nombre}`
                  : "Sin grupo asignado"}
              </p>
            </div>
          </div>

          <div id="tour-est-ges-materias" className="space-y-3">
            {records.length === 0 ? (
              <div className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default p-6 sm:p-8 text-center text-sm text-rec-text-subtle">
                Aún no hay registros académicos cargados por tus docentes.
              </div>
            ) : isCompetencyMode ? (
              <CompetencyBulletin
                subjects={records.map((record) => ({
                  subjectName: record.subject.nombre,
                  evaluations: mapCompetencyEvaluations(record, termSlotFilter),
                  notaFinal: termSlotFilter === "all" ? record.notaFinal : null,
                  passingThreshold,
                }))}
                competencyWeights={data.competencyWeights ?? {}}
                gradePeriodName={data.academicPeriod?.nombre}
                cutSelected={termSlotFilter !== "all"}
                gradeScaleMax={gradeScaleMax}
              />
            ) : (
              records.map((record) => (
                <StudentSubjectCard
                  key={record.id}
                  record={record}
                  termSlotFilter={termSlotFilter}
                  gradeScaleMax={gradeScaleMax}
                  passingThreshold={passingThreshold}
                />
              ))
            )}
          </div>
          <LegacyAcademicRecords records={data.legacyRecords} />
        </>
      )}
    </section>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

type SimGrade = { label: string; value: string; weight: string };

function StudentSubjectCard({
  record,
  termSlotFilter,
  gradeScaleMax,
  passingThreshold,
}: {
  record: StudentAcademicRecord;
  termSlotFilter: string;
  gradeScaleMax: number;
  passingThreshold: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const titleId = useId();
  const detailsId = `${titleId}-details`;
  const summaryId = `${titleId}-summary`;

  const evals = useMemo(() => normalizeEvaluations(record), [record]);

  const visibleEvals = useMemo(() => {
    if (termSlotFilter === "all") return evals;
    const slot = Number(termSlotFilter);
    return evals.filter((e) => e.termSlot === slot);
  }, [evals, termSlotFilter]);

  const nota = displayAverage(record, termSlotFilter, evals);
  const coberturaPct = nota == null ? 0 : 100;
  const absences = getRecordAbsences(record);
  const excluded = gradeSummary(visibleEvals).excluded;

  const totalAbs = absences.justificadas + absences.injustificadas;

  const iconBg =
    nota == null ? "bg-rec-bg-muted" : nota >= Math.max(4, passingThreshold) ? "bg-rec-success-bg-muted" : nota >= passingThreshold ? "bg-rec-warning-bg" : "bg-rec-danger-bg-strong";
  const iconColor =
    nota == null ? "text-rec-text-subtle" : nota >= Math.max(4, passingThreshold) ? "text-rec-primary" : nota >= passingThreshold ? "text-rec-warning-text" : "text-rec-danger-text";
  const notaFinalBg =
    nota == null
      ? "bg-rec-bg-base border-rec-border-default"
      : nota >= Math.max(4, passingThreshold)
        ? "bg-rec-success-bg border-rec-success-border"
        : nota >= passingThreshold
          ? "bg-rec-warning-bg border-rec-warning-border"
          : "bg-rec-danger-bg border-rec-danger-border";

  const grouped = groupEvalsBySlot(visibleEvals);
  const slotOrder: Array<number | "none"> = [1, 2, 3, 4, "none"];

  return (
    <div className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-2 px-3 py-2 sm:px-5">
        <button
          type="button"
          aria-labelledby={titleId}
          aria-describedby={summaryId}
          aria-expanded={expanded}
          aria-controls={detailsId}
          className="flex min-w-0 grow basis-full items-center sm:basis-48 gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-rec-bg-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rec-primary)]"
          onClick={() => setExpanded((v) => !v)}
        >
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
            <FiBook aria-hidden="true" className={`w-4 h-4 ${iconColor}`} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span id={titleId} className="text-sm font-semibold text-rec-text-primary break-words min-w-0">{record.subject.nombre}</span>
              {termSlotFilter === "all" && record.finalSource === "OVERRIDE" && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default">
                  Nota ajustada por docente
                </span>
              )}
            </span>
            <span id={summaryId} className="flex items-center gap-3 mt-0.5 text-xs text-rec-text-subtle flex-wrap">
              {nota != null ? (
                <span className={`font-semibold ${gradeColor(nota, passingThreshold)}`}>
                  {nota.toFixed(2)} · {gradeLabel(nota, passingThreshold)}
                </span>
              ) : <span>Sin nota aún</span>}
              {totalAbs > 0 && <span className="text-rec-warning-text">{totalAbs} ausencias acumuladas</span>}
            </span>
          </span>
          {nota != null && (
            <span className={`hidden sm:inline text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${gradeBadgeClass(nota, passingThreshold)}`}>
              {gradeLabel(nota, passingThreshold)}
            </span>
          )}
          {expanded ? (
            <FiChevronUp aria-hidden="true" className="w-4 h-4 text-rec-text-subtle shrink-0" />
          ) : (
            <FiChevronDown aria-hidden="true" className="w-4 h-4 text-rec-text-subtle shrink-0" />
          )}
        </button>
        <div className="ml-auto">
          <InfoTooltip
            text={COBERTURA_MATERIA_TOOLTIP}
            label={`Cobertura ${coberturaPct}% de ${record.subject.nombre}: información`}
            className="text-xs whitespace-nowrap px-2"
          >
            <span>Cobertura {coberturaPct}%</span>
            <FiInfo aria-hidden="true" className="w-4 h-4" />
          </InfoTooltip>
        </div>
      </div>

      <div className="h-1 bg-rec-bg-muted">
        <div
          className={`h-full transition-all duration-500 ${
            coberturaPct >= 80 ? "bg-[var(--rec-primary)]" : coberturaPct >= 50 ? "bg-rec-chart-amber" : "bg-[var(--rec-danger-text)]"
          }`}
          style={{ width: `${Math.min(coberturaPct, 100)}%` }}
        />
      </div>

      <div id={detailsId} hidden={!expanded}>
      {expanded && (
        <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-rec-border-subtle space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-2">
              Mis evaluaciones
            </p>
            {excluded > 0 && (
              <p className="mb-2 text-sm text-rec-warning-text">
                Notas sin peso positivo que no cuentan para el promedio: {excluded}.
              </p>
            )}
            {visibleEvals.length === 0 ? (
              <p className="text-xs text-rec-text-subtle italic">
                {termSlotFilter === "all"
                  ? "Aún no hay evaluaciones registradas."
                  : `No hay evaluaciones en ${getTermSlotFilterLabel(termSlotFilter).toLowerCase()}.`}
                {termSlotFilter === "all" && record.notaFinal != null && (
                  <span className="block mt-1 text-rec-text-subtle">
                    Nota final registrada: {record.notaFinal.toFixed(2)} (sin detalle por evaluación).
                  </span>
                )}
              </p>
            ) : termSlotFilter === "all" ? (
              <div className="space-y-4">
                {slotOrder.map((slot) => {
                  const list = grouped.get(slot);
                  if (!list?.length) return null;
                  const slotLabel = slot === "none" ? "Sin corte asignado" : `Corte ${slot}`;
                  const slotAvg = gradeSummary(list).average;
                  return (
                    <div key={String(slot)} className="rounded-xl border border-rec-border-default bg-rec-bg-base/80 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold uppercase text-rec-text-muted">{slotLabel}</span>
                        {slotAvg != null && (
                          <span className={`text-xs font-semibold ${gradeColor(slotAvg, passingThreshold)}`}>
                            Promedio corte: {slotAvg.toFixed(2)}
                          </span>
                        )}
                      </div>
                      <ul className="space-y-1.5">
                        {list.map((ev, i) => (
                          <li
                            key={`${ev.title}-${i}`}
                            className="text-sm text-rec-text-secondary flex flex-wrap justify-between gap-2"
                          >
                            <span className="text-rec-text-muted">{formatEvalLine(ev)}</span>
                            {ev.updatedAt && (
                              <span className="text-[10px] text-rec-text-subtle">
                                {new Date(ev.updatedAt).toLocaleDateString("es-CO")}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            ) : (
              <ul className="space-y-2">
                {visibleEvals.map((ev, i) => (
                  <li
                    key={`${ev.title}-${i}`}
                    className="rounded-xl bg-rec-bg-base border border-rec-border-default px-3 py-2 text-sm text-rec-text-secondary flex flex-wrap justify-between gap-2"
                  >
                    <span>{formatEvalLine(ev)}</span>
                    {ev.updatedAt && (
                      <span className="text-[10px] text-rec-text-subtle">
                        {new Date(ev.updatedAt).toLocaleDateString("es-CO")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-xl border p-3 text-center ${notaFinalBg}`}>
              <p className="text-xs mb-1 text-rec-text-subtle">
                {termSlotFilter === "all" ? "Nota final / resumen" : `Promedio ${getTermSlotFilterLabel(termSlotFilter).toLowerCase()}`}
              </p>
              <p className={`text-2xl font-black ${gradeColor(nota, passingThreshold)}`}>{nota != null ? nota.toFixed(2) : "—"}</p>
              <p className={`text-xs font-semibold mt-0.5 ${gradeColor(nota, passingThreshold)}`}>{gradeLabel(nota, passingThreshold)}</p>
              {record.finalSource === "OVERRIDE" && record.finalOverride != null && termSlotFilter === "all" && (
                <p className="text-[10px] text-rec-text-secondary mt-1 font-semibold">
                  Ajuste docente: {record.finalOverride.toFixed(2)}
                </p>
              )}
            </div>
            <div className="rounded-xl bg-rec-bg-base border border-rec-border-default p-3">
              <p className="text-xs text-rec-text-subtle mb-1">Meta aprobación</p>
              <p className="text-2xl font-bold text-rec-text-secondary">{passingThreshold.toFixed(2)}</p>
              <p className="text-[10px] text-rec-text-subtle mt-1">Escala 0 – {gradeScaleMax}</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-2">Inasistencias de la materia · todos los cortes</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-rec-warning-bg border border-rec-warning-border p-3">
                <p className="text-xs text-rec-text-subtle mb-1">Justificadas</p>
                <p className="text-xl font-bold text-rec-warning-text">{absences.justificadas}</p>
              </div>
              <div className="rounded-xl bg-rec-danger-bg border border-rec-danger-border p-3">
                <p className="text-xs text-rec-text-subtle mb-1">Injustificadas</p>
                <p className="text-xl font-bold text-rec-danger-text">{absences.injustificadas}</p>
              </div>
              <div className="rounded-xl bg-rec-bg-base border border-rec-border-default p-3">
                <p className="text-xs text-rec-text-subtle mb-1">Total</p>
                <p className={`text-xl font-bold ${totalAbs >= 5 ? "text-rec-danger-text" : "text-rec-text-secondary"}`}>{totalAbs}</p>
              </div>
            </div>
          </div>

          {record.observaciones && (
            <div className="rounded-xl bg-rec-info-bg border border-rec-info-border px-4 py-3">
              <p className="text-xs font-semibold text-rec-info-text mb-1">Observaciones del docente</p>
              <p className="text-sm text-rec-text-secondary whitespace-pre-wrap">{record.observaciones}</p>
            </div>
          )}

          <GradeSimulator
            key={termSlotFilter}
            scope={getTermSlotFilterLabel(termSlotFilter)}
            visibleEvals={visibleEvals}
            gradeScaleMax={gradeScaleMax}
            passingThreshold={passingThreshold}
          />

          <p className="text-xs text-rec-text-subtle">
            Última actualización:{" "}
            {new Date(record.updatedAt).toLocaleDateString("es-CO", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
      )}
      </div>
    </div>
  );
}

function GradeSimulator({ scope, visibleEvals, gradeScaleMax, passingThreshold }: {
  scope: string;
  visibleEvals: NormalizedEval[];
  gradeScaleMax: number;
  passingThreshold: number;
}) {
  const [simMode, setSimMode] = useState(false);
  const [simGrades, setSimGrades] = useState<SimGrade[]>([]);
  const enterSimMode = () => {
    setSimGrades(
      visibleEvals.map((g) => ({
        label: g.title,
        value: String(g.grade),
        weight: g.weight != null ? String(g.weight) : "",
      })),
    );
    setSimMode(true);
  };

  const exitSimMode = () => {
    setSimMode(false);
    setSimGrades([]);
  };

  const toNum = (v: string) => {
    const n = Number(v.trim());
    return Number.isNaN(n) || v.trim() === "" ? null : n;
  };

  const result = simulateGrades(simGrades.map(g => ({
    grade: toNum(g.value), weight: parseWeight(g.weight),
  })), passingThreshold, gradeScaleMax);
  const simAvg = result.average;

  return (
    <div className="rounded-2xl border border-rec-border-default bg-rec-bg-muted overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <FiZap className="w-4 h-4 text-rec-text-secondary" />
          <p className="text-sm font-semibold text-rec-text-secondary">Simulador (no guarda)</p>
        </div>
        {!simMode ? (
          <button
            type="button"
            onClick={enterSimMode}
            className="text-xs font-semibold text-rec-text-secondary hover:text-rec-text-primary px-3 py-1 rounded-lg bg-rec-bg-elevated hover:bg-rec-bg-subtle transition-colors"
          >
            Simular
          </button>
        ) : (
          <button
            type="button"
            onClick={exitSimMode}
            className="text-xs font-semibold text-rec-text-subtle hover:text-rec-text-secondary px-3 py-1 rounded-lg bg-rec-bg-elevated hover:bg-rec-bg-base transition-colors"
          >
            Salir
          </button>
        )}
      </div>

      {simMode && (
        <div className="px-4 pb-4 space-y-4 border-t border-rec-border-default pt-3">
          <p className="text-xs text-rec-text-secondary">
            {scope} · Escala de 0 a {gradeScaleMax}. Meta {passingThreshold.toFixed(2)}.
            Agrega una fila por cada actividad pendiente y deja su nota vacía para estimar la meta.
            Si usas pesos, indica todos los porcentajes. Esta simulación no modifica tu definitiva.
          </p>

          <div className="space-y-2">
            {simGrades.map((g, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-rec-text-muted flex-1 min-w-[100px] truncate">{g.label}</span>
                <input
                  type="text"
                  aria-label={"Peso simulado de " + g.label}
                  inputMode="decimal"
                  placeholder="%"
                  className="w-14 rounded-xl border border-rec-border-default bg-rec-bg-elevated px-2 py-1.5 text-xs text-center"
                  value={g.weight}
                  onChange={(e) =>
                    setSimGrades((prev) =>
                      prev.map((item, idx) => (idx === i ? { ...item, weight: e.target.value } : item)),
                    )
                  }
                />
                <input
                  type="number"
                  aria-label={"Nota simulada de " + g.label}
                  step="0.01"
                  min={0}
                  max={gradeScaleMax}
                  className={`w-24 rounded-xl border px-3 py-1.5 text-sm text-center font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--rec-primary)] transition-colors ${
                    toNum(g.value) == null
                      ? "border-rec-border-default bg-rec-bg-elevated"
                      : (toNum(g.value) ?? 0) >= Math.max(4, passingThreshold)
                        ? "border-rec-success-border bg-rec-success-bg text-rec-success-text"
                        : (toNum(g.value) ?? 0) >= passingThreshold
                          ? "border-rec-warning-border bg-rec-warning-bg text-rec-warning-text"
                          : "border-rec-danger-border bg-rec-danger-bg text-rec-danger-text"
                  }`}
                  value={g.value}
                  onChange={(e) =>
                    setSimGrades((prev) =>
                      prev.map((item, idx) => (idx === i ? { ...item, value: e.target.value } : item)),
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => setSimGrades((prev) => prev.filter((_, idx) => idx !== i))}
                  className="w-7 h-7 rounded-lg bg-rec-bg-elevated hover:bg-rec-danger-bg border border-rec-border-default flex items-center justify-center text-rec-text-subtle hover:text-rec-danger-text"
                >
                  <FiMinus className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setSimGrades((prev) => [
                ...prev,
                { label: `Hipotética ${prev.length + 1}`, value: "", weight: "" },
              ])
            }
            className="flex items-center gap-1 text-xs font-semibold text-rec-text-secondary hover:text-rec-text-primary"
          >
            <FiPlus className="w-3.5 h-3.5" /> Agregar nota hipotética
          </button>

          {simGrades.length > 0 && (
            <div
              className={`rounded-xl border px-4 py-3 flex items-center justify-between ${
                simAvg == null
                  ? "bg-rec-bg-elevated border-rec-border-default"
                  : simAvg >= passingThreshold
                    ? "bg-rec-success-bg border-rec-success-border"
                    : "bg-rec-danger-bg border-rec-danger-border"
              }`}
            >
              <div>
                <p className="text-xs text-rec-text-subtle">Promedio simulado</p>
                <p className={`text-2xl font-black mt-0.5 ${gradeColor(simAvg, passingThreshold)}`}>
                  {simAvg != null ? simAvg.toFixed(2) : "—"}
                </p>
              </div>
              {simAvg != null && (
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${gradeBadgeClass(simAvg, passingThreshold)}`}>
                  {gradeLabel(simAvg, passingThreshold)}
                </span>
              )}
            </div>
          )}

          <div role="status" className="text-sm text-rec-text-secondary">
            {result.kind === "invalid" && (
              <p>Revisa los datos. Usa notas entre 0 y {gradeScaleMax} y pesos entre 0 y 100.</p>
            )}
            {result.kind === "mixed" && (
              <p>Faltan pesos positivos. El promedio de las notas registradas solo usa pesos positivos cuando los hay. Completa los pesos o bórralos todos para estimar la meta.</p>
            )}
            {result.kind === "impossible" && (
              <p>Con estos pesos y notas, el máximo posible es {result.maximum.toFixed(2)}. Consulta las opciones de apoyo con tu docente.</p>
            )}
            {result.kind === "needed" && (
              <p>Con este escenario, {result.needed.toFixed(2)} en cada actividad pendiente ({result.count}) alcanza la meta de {passingThreshold.toFixed(2)}.</p>
            )}
            {result.kind === "current" && (
              <p>Para estimar lo que falta, agrega las actividades pendientes. Los cortes disponibles no indican cuántas quedan.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
