"use client";

import { getErrorMessage } from "@/lib/errors";
import {
  computeAverage, displayAverage, gradeLabel, gradeSummary, legacySlot, normalizeEvaluations, parseWeight, type AcademicDisplayPolicy,
} from "@/lib/academicGrades";
import { LegacyAcademicRecords } from "@/components/LegacyAcademicRecords";
import { Suspense, type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAcademicSave } from "@/hooks/useAcademicSave";
import { useAuth } from "@/hooks/useAuth";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import dynamic from "next/dynamic";
const CompetencyGradeView = dynamic(
  () => import("@/components/docente/CompetencyGradeView"),
  { ssr: false },
);
import { academicApi, type GroupOfferingRow, type TeacherAssignment } from "@/lib/academicApi";
import {
  performanceApi,
  type AcademicEvaluationGrade,
  type GroupAcademicOverview,
  type StudentAcademicRecord,
  type StudentEvaluationV2,
  type UpsertStudentAcademicInput,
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
  FiSave,
  FiX,
} from "react-icons/fi";

const COBERTURA_GRUPO_TOOLTIP =
  "Porcentaje de estudiantes con al menos una nota registrada en el corte seleccionado.";

const COBERTURA_ESTUDIANTE_TOOLTIP =
  "Porcentaje de materias con al menos una nota registrada en el corte seleccionado (respecto al total de materias asignadas al docente en este grupo).";

// ── Types ─────────────────────────────────────────────────────────────────────

type EvaluationEditorRow = {
  clientId: string;
  evaluationId?: number;
  templateUpdatedAt?: string;
  metadataEdited?: boolean;
  gradeEdited?: boolean;
  title: string;
  termSlot: number | null;
  weight: string;
  grade: string;
};

type RemovedPersistedEvaluation = { evaluationId: number; title: string };

type SubjectFormState = {
  evaluations: EvaluationEditorRow[];
  removedPersisted: RemovedPersistedEvaluation[];
  justificadas: string;
  injustificadas: string;
  observaciones: string;
};

type SubjectDraft = { form: SubjectFormState; version?: string };

function draftKey(group: number, period: number | undefined, student: number, subject: number) {
  return [group, period, student, subject].join(":");
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function newClientId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function toNum(value: string): number | undefined {
  const t = value.trim();
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

function needsGradeSubmission(row: EvaluationEditorRow) {
  return row.evaluationId == null || !!row.gradeEdited || !!row.metadataEdited;
}

function fromRecord(record: StudentAcademicRecord | undefined): SubjectFormState {
  const evals = record?.evaluaciones ?? [];
  const evaluations: EvaluationEditorRow[] = evals.map((e) => {
    if (e && typeof e === "object" && "grade" in e && typeof (e as { grade: unknown }).grade === "number") {
      const v = e as StudentEvaluationV2;
      return {
        clientId: newClientId(),
        evaluationId: v.evaluationId,
        title: v.title,
        termSlot:
          typeof v.termSlot === "number" && v.termSlot >= 1 && v.termSlot <= 4 ? v.termSlot : null,
        weight: v.weight == null ? "" : String(v.weight),
        grade: String(v.grade),
      };
    }
    const v = e as AcademicEvaluationGrade;
    return {
      clientId: newClientId(),
      evaluationId: v.evaluationId,
      templateUpdatedAt: v.templateUpdatedAt,
      title: v.titulo,
      termSlot: legacySlot(v),
      weight: v.porcentaje == null ? "" : String(v.porcentaje),
      grade: typeof v.nota === "number" ? String(v.nota) : "",
    };
  });

  return {
    evaluations,
    removedPersisted: [],
    justificadas: String(record?.inasistenciasJustificadas ?? 0),
    injustificadas: String(record?.inasistenciasInjustificadas ?? 0),
    observaciones: record?.observaciones ?? "",
  };
}

function gradeColor(value: number | null | undefined, passingThreshold: number): string {
  if (value == null) return "text-rec-text-subtle";
  if (value >= Math.max(4, passingThreshold)) return "text-[color:var(--rec-primary)]";
  if (value >= passingThreshold) return "text-rec-warning-text";
  return "text-rec-danger-text";
}

function gradeBadgeClass(value: number | null | undefined, passingThreshold: number): string {
  if (value == null) return "bg-rec-bg-muted text-rec-text-subtle";
  if (value >= Math.max(4, passingThreshold)) return "bg-[color:var(--rec-soft)] text-[color:var(--rec-primary-strong)]";
  if (value >= passingThreshold) return "bg-rec-warning-bg text-rec-warning-text";
  return "bg-rec-danger-bg-strong text-rec-danger-text";
}

function getRecordAbsences(record: StudentAcademicRecord): {
  justificadas: number;
  injustificadas: number;
} {
  return {
    justificadas: record.inasistenciasJustificadas ?? 0,
    injustificadas: record.inasistenciasInjustificadas ?? 0,
  };
}

function getStudentAbsenceTotals(records: StudentAcademicRecord[]): {
  justificadas: number;
  injustificadas: number;
  total: number;
} {
  const totals = records.reduce(
    (acc, record) => {
      const abs = getRecordAbsences(record);
      acc.justificadas += abs.justificadas;
      acc.injustificadas += abs.injustificadas;
      return acc;
    },
    { justificadas: 0, injustificadas: 0 },
  );
  return { ...totals, total: totals.justificadas + totals.injustificadas };
}

function getTermSlotFilterLabel(termSlotFilter: string): string {
  return termSlotFilter === "all" ? "Todos los cortes" : `Corte ${termSlotFilter}`;
}

function getStudentAverageForFilter(
  records: StudentAcademicRecord[],
  termSlotFilter: string,
  policy?: AcademicDisplayPolicy | null,
): number | null {
  return computeAverage(records.map((r) => displayAverage(r, termSlotFilter, undefined, policy)));
}

function filterRecordsForTeacher(
  records: StudentAcademicRecord[],
  subjectIds: Set<number>,
): StudentAcademicRecord[] {
  if (subjectIds.size === 0) return [];
  return records.filter((r) => subjectIds.has(r.subjectId));
}

function recordCountsForProgress(record: StudentAcademicRecord, filter: string, policy?: AcademicDisplayPolicy | null) {
  return displayAverage(record, filter, undefined, policy) != null;
}

function resolveCannotSaveGradesReason(overview: GroupAcademicOverview | null): string | null {
  const ap = overview?.academicPeriod;
  if (ap == null) return "No hay período académico activo. Contacta a Secretaría.";
  if (ap.estado === "CLOSED") return "No puedes editar notas en un período cerrado.";
  if (ap.estado !== "ACTIVE") return "No hay período académico activo. Contacta a Secretaría.";
  return null;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DocenteGestionAcademicaPage() {
  return (
    <Suspense fallback={<p role="status">Cargando gestión académica…</p>}>
      <AcademicRoute />
    </Suspense>
  );
}

function AcademicRoute() {
  const { user } = useAuth();
  const params = useSearchParams();
  // Only use the exact pair returned by the teacher's assignments. Duplicate
  // or incomplete parameters must never silently open the first group.
  const group = params.getAll("groupId");
  const subject = params.getAll("subjectId");
  const shortcut = !group.length && !subject.length ? null
    : group.length === 1 && subject.length === 1 ? `${group[0]}:${subject[0]}` : "invalid";
  return <AcademicEditor key={`${user?.id}/${shortcut}`} teacherId={Number(user?.id)} shortcut={shortcut} />;
}

function AcademicEditor({ teacherId, shortcut }: { teacherId: number; shortcut: string | null }) {
  const [preferredSubject, setPreferredSubject] = useState<number | null>(null);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const selectedGroupRef=useRef("");
  useEffect(()=>{selectedGroupRef.current=selectedGroupId;},[selectedGroupId]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [overview, setOverview] = useState<GroupAcademicOverview | null>(null);
  const [loadingAssignments, setLoadingAssignments] = useState(true);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Drafts are scoped to this mounted teacher session. Never persist student
  // information in browser storage or reuse it across academic periods.
  const [drafts, setDrafts] = useState<Record<string, SubjectDraft>>({});
  const clearDraft = (key: string) => setDrafts(current => {
    const next = { ...current };
    delete next[key];
    return next;
  });
  const { pending, save, retryRead } = useAcademicSave({
    onError: setError,
    onRead(data, target, confirmed) {
      const { groupId, studentId, subjectId, periodId } = target;
      if (Number(selectedGroupRef.current) !== groupId) return;
      const student = data.students.find(row => row.student.id === studentId);
      const record = student?.records.find(row => row.subjectId === subjectId);
      setOverview(data);
      if (confirmed) clearDraft(draftKey(groupId, periodId, studentId, subjectId));
      if (!student || data.academicPeriod?.id !== periodId ||
          !data.subjects.some(subject => subject.id === subjectId)) {
        setSelectedStudentId("");
        setError((confirmed ? "Cambios guardados. " : "No se pudo confirmar el envío. ") +
          "Cambió el período o la asignación. Revisa el grupo antes de continuar.");
      } else if (confirmed) {
        setMessage("Gestión académica actualizada correctamente");
      } else if (record?.updatedAt === target.previousVersion) {
        setError("El registro consultado no muestra cambios. Conservamos tu borrador. Revísalo antes de volver a guardar.");
      }
      // When a response was lost and the record changed, the editor displays
      // a version conflict instead of blindly resubmitting a new evaluation.
    },
  });
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [message]);
  const [termSlotFilter, setTermSlotFilter] = useState<string>("all");
  const [groupOfferings, setGroupOfferings] = useState<GroupOfferingRow[] | null>(null);
  const [offeringsError,setOfferingsError]=useState<string|null>(null);
  const [offeringsRetry,setOfferingsRetry]=useState(0);

  const groups = useMemo(() => {
    const map = new Map<number, { id: number; label: string }>();
    assignments.forEach((item) => {
      if (!item.group?.id) return;
      map.set(item.group.id, {
        id: item.group.id,
        label: `${item.group.grade?.nombre ?? "Grado"} – ${item.group.nombre}`,
      });
    });
    return Array.from(map.values());
  }, [assignments]);

  const subjectIdsAssignedToTeacher = useMemo(() => {
    const groupId = Number(selectedGroupId);
    if (!groupId) return new Set<number>();
    return new Set(
      assignments
        .filter((item) => item.group.id === groupId)
        .map((item) => item.subject.id),
    );
  }, [assignments, selectedGroupId]);

  /** Solo materias que el docente tiene asignadas en el grupo seleccionado (no todas las del grupo). */
  const overviewSubjects = overview?.subjects;
  const subjectsForTeacher = useMemo(
    () => overviewSubjects?.filter((subject) => subjectIdsAssignedToTeacher.has(subject.id)) ?? [],
    [overviewSubjects, subjectIdsAssignedToTeacher],
  );

  // Keep totals for the whole group. Only change the order of the editors.
  const preferred = subjectsForTeacher.find(subject => subject.id === preferredSubject);
  const orderedSubjects = preferred
    ? [preferred, ...subjectsForTeacher.filter(s => s.id !== preferred.id)]
    : subjectsForTeacher;

  const slotsWithData = useMemo(() => {
    const slots = new Set<number>();
    for (const student of overview?.students ?? []) {
      for (const record of filterRecordsForTeacher(student.records, subjectIdsAssignedToTeacher)) {
        for (const ev of normalizeEvaluations(record)) {
          if (ev.termSlot != null) slots.add(ev.termSlot);
        }
      }
    }
    return slots;
  }, [overview, subjectIdsAssignedToTeacher]);

  const cannotSaveGradesReason = useMemo(() => resolveCannotSaveGradesReason(overview), [overview]);

  const isCompetencyMode = overview?.gradingMode === "COMPETENCY";

  const offeringBySubjectId = useMemo(() => {
    const m = new Map<number, GroupOfferingRow>();
    for (const row of groupOfferings ?? []) {
      m.set(row.subjectId, row);
    }
    return m;
  }, [groupOfferings]);

  const passingThreshold = overview?.stats?.passingThreshold ?? 3;
  const gradeInputMax = overview?.gradeInputMax ?? 5;

  const selectedStudent = useMemo(() => {
    const id = Number(selectedStudentId);
    if (!id || !overview) return null;
    return overview.students.find((item) => item.student.id === id) ?? null;
  }, [overview, selectedStudentId]);

  const selectedStudentAverage = useMemo(() => {
    if (!selectedStudent) return null;
    const recs = filterRecordsForTeacher(selectedStudent.records, subjectIdsAssignedToTeacher);
    return getStudentAverageForFilter(recs, termSlotFilter, overview);
  }, [selectedStudent, termSlotFilter, subjectIdsAssignedToTeacher, overview]);

  const groupStats = useMemo(() => {
    if (!overview?.stats) return null;
    const stats = overview.stats;
    const total = stats.totalStudents;
    const averages = overview.students.map(({ records }) =>
      getStudentAverageForFilter(filterRecordsForTeacher(records, subjectIdsAssignedToTeacher), termSlotFilter, overview),
    ).filter((avg): avg is number => avg != null);
    // Keep the same denominator (all enrolled students) as the server.
    const all = termSlotFilter === "all";
    const aprobados = all ? stats.approvedCount : averages.filter(avg => avg >= passingThreshold).length;
    const coverage = all ? stats.coverageCount : averages.length;
    return {
      total, aprobados, coverage,
      promedio: all ? stats.groupAverage : computeAverage(averages),
      pctAprobados: total ? Math.round(100 * aprobados / total) : 0,
      pctCobertura: total ? Math.round(100 * coverage / total) : 0,
      enRiesgo: averages.filter(avg => avg < passingThreshold).length,
    };
  }, [overview, termSlotFilter, subjectIdsAssignedToTeacher, passingThreshold]);

  useEffect(() => {
    if (!teacherId) return;
    const controller = new AbortController();
    const { signal } = controller;
    academicApi.listTeacherAssignments(teacherId, signal).then(list => {
      if (signal.aborted) return;
      const own = list.filter(a => a.curriculumActive !== false &&
        (a.teacherId == null || a.teacherId === teacherId));
      setAssignments(own);
      const assignment = shortcut === null ? own[0] : own.find(a =>
        `${a.group.id}:${a.subject.id}` === shortcut);
      if (!assignment) {
        if (shortcut !== null) setError("El enlace no corresponde a una asignación vigente. Elige un grupo disponible.");
        return;
      }
      setPreferredSubject(shortcut === null ? null : assignment.subject.id);
      setSelectedGroupId(String(assignment.group.id));
    }).catch(() => {
      if (!signal.aborted) setError("No se pudieron cargar tus grupos asignados");
    }).finally(() => {
      if (!signal.aborted) setLoadingAssignments(false);
    });
    return () => controller.abort();
  }, [teacherId, shortcut]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const groupId = Number(selectedGroupId);
      setOverview(null);
      setSelectedStudentId("");
      setGroupOfferings(null);
      if (!groupId) return;
      try {
        setLoadingOverview(true);
        setError(null);
        const data = await performanceApi.getGroupAcademicOverview(groupId);
        if (cancelled) return;
        if (data.group.id !== groupId) throw new Error("Grupo inesperado");
        setOverview(data);
        const first = data.students[0]?.student;
        setSelectedStudentId(first ? String(first.id) : "");
      } catch {
        if (!cancelled) setError("No se pudo cargar la gestión académica del grupo");
      } finally {
        if (!cancelled) setLoadingOverview(false);
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [selectedGroupId]);

  const overviewGroupId=overview?.group.id;
  const overviewPeriodId=overview?.academicPeriod?.id;
  useEffect(() => {
    const groupId = Number(selectedGroupId);
    if (!groupId || overviewGroupId !== groupId || !isCompetencyMode) return;
    const controller = new AbortController();
    void (async () => {
      try {
        setOfferingsError(null);
        const rows = await academicApi.listGroupOfferings(groupId, overviewPeriodId,controller.signal);
        if (!controller.signal.aborted) setGroupOfferings(rows);
      } catch (cause) {
        if (!controller.signal.aborted) setOfferingsError(getErrorMessage(cause,"No se pudieron cargar las evaluaciones del grupo."));
      }
    })();
    return () => controller.abort();
  }, [selectedGroupId, overviewGroupId, overviewPeriodId, isCompetencyMode, offeringsRetry]);

  const saveSubject = async (subjectId: number, form: SubjectFormState, event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const groupId = Number(selectedGroupId);
    const studentId = Number(selectedStudentId);
    if (!groupId || !studentId || overview?.group.id !== groupId ||
        !subjectIdsAssignedToTeacher.has(subjectId) || !overview.academicPeriod ||
        !overview.students.some(entry => entry.student.id === studentId)) {
      setError("Actualiza la gestión académica del grupo antes de guardar.");
      return;
    }

    const block = resolveCannotSaveGradesReason(overview);
    if (block) {
      setError(block);
      return;
    }

    // Do not replay untouched historical notes when saving attendance or
    // observations, including a grade outside a subsequently lowered scale.
    const submitted = form.evaluations.filter(needsGradeSubmission);
    const invalidGrade = submitted.find(ev => {
      const grade = toNum(ev.grade);
      return ev.grade.trim() !== "" && (grade == null || grade < 0 || grade > gradeInputMax);
    });
    if (invalidGrade) {
      setError(`La nota de “${invalidGrade.title || "Evaluación"}” debe estar entre 0 y ${gradeInputMax}.`);
      return;
    }
    const invalidWeight = submitted.find(ev => Number.isNaN(parseWeight(ev.weight)));
    if (invalidWeight) {
      setError('Revisa el peso de “' + (invalidWeight.title || "Evaluación") + '”. Usa un número de 0 a 100 o deja el campo vacío.');
      return;
    }
    const evaluationPayload = [
      ...submitted.map((ev) => ({
        evaluationId: ev.evaluationId,
        title: ev.title.trim() || "Evaluación",
        type: ev.evaluationId == null ? "PARCIAL" : undefined,
        termSlot: ev.termSlot,
        updateMetadata: ev.evaluationId == null || Boolean(ev.metadataEdited),
        expectedTemplateUpdatedAt: ev.templateUpdatedAt,
        weight: parseWeight(ev.weight),
        grade: toNum(ev.grade) ?? null,
      })),
      ...form.removedPersisted.map((r) => ({
        evaluationId: r.evaluationId,
        title: r.title.trim() || "Evaluación",
        updateMetadata: false,
        grade: null as null,
      })),
    ];

    const payload: UpsertStudentAcademicInput = {
      expectedAcademicPeriodId: overview?.academicPeriod?.id,
      evaluations: evaluationPayload,
      inasistenciasJustificadas: Number(form.justificadas),
      inasistenciasInjustificadas: Number(form.injustificadas),
      observaciones: form.observaciones.trim() || undefined,
    };

    const previousVersion = selectedStudent?.records.find(r => r.subjectId === subjectId)?.updatedAt;
    const key = draftKey(groupId, overview.academicPeriod.id, studentId, subjectId);
    if (!drafts[key] || drafts[key].version !== previousVersion) return;
    setMessage(null);
    setError(null);
    await save({ groupId, studentId, subjectId, periodId: overview.academicPeriod.id, previousVersion }, payload);
  };

  return (
    <section className="space-y-5">
      <header id="tour-ges-header" className="border-b border-rec-border-default pb-5">
        <div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi jornada</p>
            <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Gestión académica</h1>
            <p className="mt-1 text-sm text-rec-text-muted">
              Evaluaciones por corte, inasistencias y observaciones por estudiante y materia.
            </p>
            {overview?.academicPeriod != null ? (
              <p className="mt-2 text-sm text-rec-text-secondary">
                {overview.academicPeriod.nombre}
                {overview.academicPeriod.codigo ? ` (${overview.academicPeriod.codigo})` : ""}
                {overview.academicPeriod.estado === "CLOSED" ? " · período cerrado" : ""}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      {message && (
        <div role="status" className="flex items-center gap-2 rounded-xl border px-4 py-3 text-sm" style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)", color: "var(--rec-primary-strong)" }}>
          <FiCheckCircle className="w-4 h-4 flex-shrink-0" />
          <span>{message}</span>
          <button type="button" aria-label="Cerrar confirmación" className="ml-auto" onClick={() => setMessage(null)}>
            <FiX className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text">
          <FiAlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
          <button type="button" aria-label="Cerrar aviso" className="ml-auto" onClick={() => setError(null)}>
            <FiX className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadingAssignments && (
        <div className="rounded-xl bg-rec-bg-elevated border border-rec-border-default p-6 sm:p-8 text-center text-sm text-rec-text-subtle">
          Cargando grupos asignados...
        </div>
      )}

      {!loadingAssignments && groups.length === 0 && (
        <div className="rounded-xl bg-rec-bg-elevated border border-rec-border-default p-6 sm:p-8 text-center text-sm text-rec-text-subtle">
          No tienes grupos asignados para gestionar información académica.
        </div>
      )}

      {!loadingAssignments && groups.length > 0 && (
        <>
          <div id="tour-ges-controls" className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default shadow-sm p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-2 block">
                  Grupo activo
                </span>
                <select
                  className="w-full rounded-xl border px-4 py-2.5 text-sm font-medium text-rec-text-primary focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                  style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)" }}
                  value={selectedGroupId}
                  disabled={!!pending}
                  onChange={(e) => {
                    selectedGroupRef.current = e.target.value;
                    setPreferredSubject(null);
                    setOverview(null);
                    setMessage(null);
                    setError(null);
                    setSelectedGroupId(e.target.value);
                  }}
                >
                  {!selectedGroupId && <option value="" disabled>Selecciona un grupo</option>}
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-2 block">
                  Corte (filtro)
                </span>
                <select
                  className="w-full rounded-xl border px-4 py-2.5 text-sm font-medium text-rec-text-primary focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                  style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)" }}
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
            </div>

            {!loadingOverview && overview && (
              <div className="border-t border-rec-border-subtle pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-2">
                  Ciclo académico
                </p>
                {overview.academicPeriod == null ? (
                  <p className="text-sm text-rec-warning-text font-medium">
                    No hay período académico activo. Contacta a Secretaría.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-rec-text-primary">
                      {overview.academicPeriod.nombre}
                    </span>
                    {overview.academicPeriod.codigo ? (
                      <span className="text-xs text-rec-text-subtle">({overview.academicPeriod.codigo})</span>
                    ) : null}
                    {overview.academicPeriod.estado === "CLOSED" && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rec-warning-bg text-rec-warning-text border border-rec-warning-border">
                        Período cerrado
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {preferredSubject !== null && overview && !loadingOverview && (
            preferred ? (
              <p className="text-sm font-semibold text-rec-text-primary">Materia seleccionada · {preferred.nombre}</p>
            ) : (
              <p role="alert" className="text-sm text-rec-warning-text">
                La materia del enlace ya no está disponible. Revisa las asignaciones del grupo.
              </p>
            )
          )}

          {groupStats && !loadingOverview && (
            <p id="tour-ges-kpis" className="text-sm text-rec-text-secondary">
          {getTermSlotFilterLabel(termSlotFilter)} · {groupStats.total} estudiantes · promedio {groupStats.promedio?.toFixed(2) ?? "—"} · aprobación {groupStats.coverage ? groupStats.pctAprobados + "%" : "—"} ({groupStats.aprobados} de {groupStats.total}) · cobertura {groupStats.pctCobertura}% ({groupStats.coverage}/{groupStats.total})
              <InfoTooltip text={COBERTURA_GRUPO_TOOLTIP} label="Información sobre cobertura del grupo" />
              {" "}· {groupStats.enRiesgo} en riesgo bajo {passingThreshold.toFixed(2)}
            </p>
          )}

          {loadingOverview && (
            <div className="rounded-xl bg-rec-bg-elevated border border-rec-border-default p-6 sm:p-8 text-center text-sm text-rec-text-subtle">
              Cargando gestión académica del grupo...
            </div>
          )}

          {!loadingOverview && overview && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              <aside id="tour-ges-estudiantes" className="lg:col-span-1">
                <div className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default shadow-sm overflow-hidden">
                  <div className="px-4 py-3 bg-rec-bg-base border-b border-rec-border-default">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle">
                      Estudiantes ({overview.students.length})
                    </h2>
                  </div>
                  <ul className="divide-y divide-rec-border-subtle max-h-[600px] overflow-y-auto">
                    {overview.students.map((item) => {
                      const isSelected = String(item.student.id) === selectedStudentId;
                      const recordsDocente = filterRecordsForTeacher(
                        item.records,
                        subjectIdsAssignedToTeacher,
                      );
                      const totalAbs = getStudentAbsenceTotals(recordsDocente).total;
                      const studentAvg = getStudentAverageForFilter(recordsDocente, termSlotFilter, overview);
                      const atRisk =
                        (studentAvg != null && studentAvg < passingThreshold) ||
                        (termSlotFilter === "all" && totalAbs >= 8);
                      return (
                        <li key={item.student.id}>
                          <button
                            type="button"
                            className={`w-full text-left px-4 py-3 transition-colors flex items-center gap-3 ${
                              isSelected
                                ? "bg-[color:var(--rec-soft)] border-l-4 border-[color:var(--rec-primary)]"
                                : "border-l-4 border-transparent hover:bg-rec-bg-base"
                            }`}
                            disabled={!!pending}
                            onClick={() => {
                              setMessage(null);
                              setError(null);
                              setSelectedStudentId(String(item.student.id));
                            }}
                          >
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center text-rec-text-on-media text-xs font-bold flex-shrink-0"
                              style={{
                                background:
                                  "linear-gradient(135deg, var(--rec-primary-strong), var(--rec-primary))",
                              }}
                            >
                              {item.student.apellidos.charAt(0).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-rec-text-primary truncate">
                                {item.student.apellidos}, {item.student.nombres}
                              </p>
                              <p className="text-xs text-rec-text-subtle">
                                {totalAbs > 0
                              ? `${totalAbs} inasistencias acumuladas`
                                  : "Sin inasistencias"}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
                              <span className={`text-sm font-bold ${gradeColor(studentAvg, passingThreshold)}`}>
                                {studentAvg != null ? studentAvg.toFixed(2) : "—"}
                              </span>
                              {atRisk && <FiAlertTriangle className="w-3 h-3 text-rec-danger-text" />}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </aside>

              <div id="tour-ges-detalle" className="lg:col-span-2 space-y-4">
                {selectedStudent ? (
                  <>
                    <StudentSummaryCard
                      student={selectedStudent.student}
                      promedioGeneral={selectedStudentAverage}
                      records={filterRecordsForTeacher(
                        selectedStudent.records,
                        subjectIdsAssignedToTeacher,
                      )}
                      subjectsTotal={subjectsForTeacher.length}
                      termSlotFilter={termSlotFilter}
                      passingThreshold={passingThreshold}
                      policy={overview}
                    />
                    <LegacyAcademicRecords records={filterRecordsForTeacher(
                      selectedStudent.legacyRecords ?? [],
                      subjectIdsAssignedToTeacher,
                    )} />
                    <div className="space-y-3">
                      {subjectsForTeacher.length === 0 ? (
                        <div className="rounded-xl border border-rec-border-default bg-rec-bg-base px-4 py-3 text-sm text-rec-text-muted">
                          No tienes materias asignadas para este grupo en tus asignaciones docentes.
                        </div>
                      ) : isCompetencyMode && offeringsError ? (
                        <div role="alert" className="rounded-xl border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text">
                          <p>{offeringsError}</p>
                          <button type="button" className="mt-2 font-semibold underline" onClick={()=>setOfferingsRetry(n=>n+1)}>Reintentar</button>
                        </div>
                      ) : isCompetencyMode && groupOfferings === null ? (
                        <div className="rounded-xl border border-rec-border-default bg-rec-bg-base px-4 py-3 text-sm text-rec-text-muted">
                          Cargando ofertas académicas del grupo…
                        </div>
                      ) : (
                        orderedSubjects.map((subject) => {
                          const record = selectedStudent.records.find((r) => r.subjectId === subject.id);
                          const editable = subjectIdsAssignedToTeacher.has(subject.id);
                          const offering = offeringBySubjectId.get(subject.id);
                          const weights =
                            offering?.competencyWeights ?? overview.competencyWeights ?? {};

                          if (isCompetencyMode) {
                            if (!offering) {
                              return (
                                <div
                                  key={`${selectedStudent.student.id}-${subject.id}-no-offering`}
                                  className="rounded-xl border border-rec-warning-border bg-rec-warning-bg px-4 py-3 text-sm text-rec-warning-text"
                                >
                                  No hay oferta académica activa para «{subject.nombre}» en este período.
                                </div>
                              );
                            }
                            return (
                              <CompetencyGradeView
                                key={`${overview.group.id}-${subject.id}-${offering.id}`}
                                offeringId={offering.id}
                                groupId={Number(selectedGroupId)}
                                subjectId={subject.id}
                                subjectName={subject.nombre}
                                students={overview.students.map((s) => ({
                                  id: s.student.id,
                                  name: `${s.student.apellidos}, ${s.student.nombres}`,
                                }))}
                                competencyWeights={weights}
                                gradeInputMax={gradeInputMax}
                                termSlotFilter={termSlotFilter}
                                existingEvaluations={offering.academicEvaluations.map((e) => ({
                                  id: e.id,
                                  titulo: e.titulo,
                                  competencyCategory: e.competencyCategory ?? null,
                                  porcentaje: e.porcentaje,
                                  orden: e.orden,
                                  termSlot: e.termSlot ?? null,
                                }))}
                                studentRecords={overview.students.map((s) => ({
                                  studentId: s.student.id,
                                  record: s.records.find((r) => r.subjectId === subject.id),
                                }))}
                                disabled={!editable || !!cannotSaveGradesReason}
                                onSaved={async (refreshTemplates) => {
                                  const gid = Number(selectedGroupId);
                                  if (!gid) return;
                                  const data=await performanceApi.getGroupAcademicOverview(gid);
                                  if (data.group.id !== gid || data.academicPeriod?.id !== overview.academicPeriod?.id) {
                                    throw new Error("Cambió el grupo o período");
                                  }
                                  const rows=refreshTemplates
                                    ? await academicApi.listGroupOfferings(gid,data.academicPeriod?.id)
                                    : undefined;
                                  if(Number(selectedGroupRef.current)!==gid) return;
                                  setOverview(current=>current?.group.id===gid?data:current);
                                  if(rows) setGroupOfferings(rows);
                                  return data;
                                }}
                              />
                            );
                          }

                          const key = draftKey(overview.group.id, overview.academicPeriod?.id, selectedStudent.student.id, subject.id);
                          return (
                            <SubjectEditor
                              key={key}
                              subjectName={subject.nombre}
                              subjectId={subject.id}
                              initiallyExpanded={subject.id === preferredSubject}
                              record={record}
                              draft={drafts[key]}
                              onEdit={form => setDrafts(current => ({
                                ...current, [key]: { form, version: record?.updatedAt },
                              }))}
                              onDiscard={() => clearDraft(key)}
                              disabled={!editable}
                              pending={pending}
                              retryRead={retryRead}
                              termSlotFilter={termSlotFilter}
                              passingThreshold={passingThreshold}
                              gradeInputMax={gradeInputMax}
                              cannotSaveGradesReason={cannotSaveGradesReason}
                              recordFinal={{
                                notaFinal: record?.notaFinal ?? null,
                                finalSource: record?.finalSource ?? null,
                                finalOverride: record?.finalOverride ?? null,
                              }}
                              onSave={saveSubject}
                            />
                          );
                        })
                      )}
                    </div>
                  </>
                ) : (
                  <div className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default p-10 text-center text-sm text-rec-text-subtle">
                    Selecciona un estudiante para ver su gestión académica.
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StudentSummaryCard({
  student,
  promedioGeneral,
  records,
  subjectsTotal,
  termSlotFilter,
  passingThreshold,
  policy,
}: {
  student: { id: number; nombres: string; apellidos: string; email: string };
  promedioGeneral: number | null;
  records: StudentAcademicRecord[];
  subjectsTotal: number;
  termSlotFilter: string;
  passingThreshold: number;
  policy?: AcademicDisplayPolicy | null;
}) {
  const absences = getStudentAbsenceTotals(records);
  const totalJust = absences.justificadas;
  const totalInjust = absences.injustificadas;
  const totalAbs = absences.total;
  const materiasConRegistro = records.filter((r) =>
    recordCountsForProgress(r, termSlotFilter, policy),
  ).length;
  const pctProgreso =
    subjectsTotal > 0 ? Math.round((materiasConRegistro / subjectsTotal) * 100) : 0;
  const atRisk =
    (promedioGeneral != null && promedioGeneral < passingThreshold) ||
    (termSlotFilter === "all" && totalAbs >= 8);

  return (
    <div className="bg-rec-bg-elevated rounded-2xl border border-rec-border-default shadow-sm p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[var(--rec-primary)] to-[var(--rec-primary-strong)] flex items-center justify-center text-rec-text-on-primary text-lg font-black flex-shrink-0">
            {student.apellidos.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-xs text-rec-text-subtle uppercase tracking-wide font-semibold">
              Estudiante seleccionado
            </p>
            <h2 className="text-lg font-bold text-rec-text-primary">
              {student.nombres} {student.apellidos}
            </h2>
            <p className="text-sm text-rec-text-subtle">{student.email}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className={`text-3xl font-black ${gradeColor(promedioGeneral, passingThreshold)}`}>
            {promedioGeneral != null ? promedioGeneral.toFixed(2) : "—"}
          </span>
          <span
            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${gradeBadgeClass(promedioGeneral, passingThreshold)}`}
          >
            {gradeLabel(promedioGeneral, passingThreshold)}
          </span>
        </div>
      </div>

      {atRisk && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-rec-danger-bg border border-rec-danger-border px-3 py-2.5 text-xs text-rec-danger-text">
          <FiAlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span className="font-semibold">Estudiante en riesgo académico</span>
          <span className="text-rec-danger-text hidden sm:inline"> — requiere atención especial</span>
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl bg-rec-bg-base px-3 py-3">
          <p className="text-xl font-bold text-rec-text-primary">
            {materiasConRegistro}
            <span className="text-sm font-normal text-rec-text-subtle">/{subjectsTotal}</span>
          </p>
          <p className="text-xs text-rec-text-subtle mt-0.5">
            {termSlotFilter === "all" ? "Materias con notas" : `Con nota en ${getTermSlotFilterLabel(termSlotFilter)}`}
          </p>
        </div>
        <div className="rounded-xl bg-rec-warning-bg px-3 py-3">
          <p className="text-xl font-bold text-rec-warning-text">{totalJust}</p>
          <p className="text-xs text-rec-text-subtle mt-0.5">Justificadas acumuladas</p>
        </div>
        <div className="rounded-xl bg-rec-danger-bg px-3 py-3">
          <p className="text-xl font-bold text-rec-danger-text">{totalInjust}</p>
          <p className="text-xs text-rec-text-subtle mt-0.5">Injustificadas acumuladas</p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs text-rec-text-subtle mb-1.5 items-center gap-2">
          <span className="flex items-center gap-1 min-w-0">
            <span className="truncate">
              {termSlotFilter === "all"
                ? "Cobertura de notas (materias asignadas)"
                : `Cobertura en ${getTermSlotFilterLabel(termSlotFilter)}`}
            </span>
            <InfoTooltip text={COBERTURA_ESTUDIANTE_TOOLTIP} label={`Información sobre cobertura de ${student.nombres} ${student.apellidos}`} />
          </span>
          <span className="shrink-0 font-medium text-rec-text-muted">{pctProgreso}%</span>
        </div>
        <div className="h-2 bg-rec-bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[var(--rec-primary)] to-[var(--rec-primary-strong)] rounded-full transition-all duration-500"
            style={{ width: `${pctProgreso}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function SubjectEditor({
  subjectId,
  subjectName,
  record,
  draft,
  onEdit,
  onDiscard,
  initiallyExpanded,
  disabled,
  pending,
  retryRead,
  termSlotFilter,
  passingThreshold,
  gradeInputMax,
  cannotSaveGradesReason,
  recordFinal,
  onSave,
}: {
  subjectId: number;
  subjectName: string;
  record?: StudentAcademicRecord;
  draft?: SubjectDraft;
  onEdit: (form: SubjectFormState) => void;
  onDiscard: () => void;
  initiallyExpanded: boolean;
  disabled: boolean;
  pending: ReturnType<typeof useAcademicSave>["pending"];
  retryRead: () => void;
  termSlotFilter: string;
  passingThreshold: number;
  gradeInputMax: number;
  cannotSaveGradesReason: string | null;
  recordFinal: {
    notaFinal: number | null;
    finalSource: string | null | undefined;
    finalOverride: number | null | undefined;
  };
  onSave: (subjectId: number, form: SubjectFormState, event: FormEvent) => Promise<void>;
}) {
  const initial = useMemo(() => fromRecord(record), [record]);
  const form = draft?.form ?? initial;
  const conflict = !!draft && draft.version !== record?.updatedAt;
  const setForm = (update: (current: SubjectFormState) => SubjectFormState) => onEdit(update(form));
  const phase = pending?.target.subjectId === subjectId ? pending.phase : null;
  const saving = phase === "writing" || phase === "reading";
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const titleId = useId();
  const detailsId = `${titleId}-details`;
  const summaryId = `${titleId}-summary`;

  const visibleEvaluations = useMemo(() => {
    return form.evaluations.filter((ev) => {
      if (termSlotFilter === "all") return true;
      return ev.termSlot === Number(termSlotFilter);
    });
  }, [form.evaluations, termSlotFilter]);

  const summary = gradeSummary(visibleEvaluations.map(ev => ({
    grade: toNum(ev.grade) ?? null,
    weight: parseWeight(ev.weight),
  })));
  const invalidWeight = visibleEvaluations.some(ev => Number.isNaN(parseWeight(ev.weight)));
  const headerPreview = invalidWeight ? null : summary.average;
  const adjusted = termSlotFilter === "all" && recordFinal.finalSource === "OVERRIDE";
  const headerGrade = adjusted ? recordFinal.notaFinal : headerPreview;
  const totalAbs = Number(form.justificadas) + Number(form.injustificadas);

  const iconBg =
    headerGrade == null
      ? "bg-rec-bg-muted"
      : headerGrade >= Math.max(4, passingThreshold)
        ? "bg-rec-success-bg-muted"
        : headerGrade >= passingThreshold
          ? "bg-rec-warning-bg"
          : "bg-rec-danger-bg-strong";

  const iconColor =
    headerGrade == null
      ? "text-rec-text-subtle"
      : headerGrade >= Math.max(4, passingThreshold)
        ? "text-rec-primary"
        : headerGrade >= passingThreshold
          ? "text-rec-warning-text"
          : "text-rec-danger-text";

  const updateEvaluation = (clientId: string, patch: Partial<EvaluationEditorRow>) => {
    setForm((prev) => ({
      ...prev,
      evaluations: prev.evaluations.map((e) => e.clientId === clientId ? {
        ...e, ...patch,
        gradeEdited: Boolean(e.gradeEdited || patch.grade !== undefined),
        metadataEdited: Boolean(e.metadataEdited || patch.title !== undefined || patch.termSlot !== undefined || patch.weight !== undefined),
      } : e),
    }));
  };

  const removeRow = (row: EvaluationEditorRow) => {
    const persistedId = row.evaluationId;
    if (persistedId != null) {
      setForm((prev) => ({
        ...prev,
        removedPersisted: [
          ...prev.removedPersisted,
          { evaluationId: persistedId, title: row.title || "Evaluación" },
        ],
        evaluations: prev.evaluations.filter((e) => e.clientId !== row.clientId),
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        evaluations: prev.evaluations.filter((e) => e.clientId !== row.clientId),
      }));
    }
  };

  const addEvaluation = () => {
    const defaultSlot = termSlotFilter === "all" ? 1 : Number(termSlotFilter);
    const slot =
      defaultSlot >= 1 && defaultSlot <= 4 ? (defaultSlot as 1 | 2 | 3 | 4) : 1;
    setForm((prev) => ({
      ...prev,
      evaluations: [
        ...prev.evaluations,
        {
          clientId: newClientId(),
          title: "Nueva evaluación",
          termSlot: slot,
          weight: "",
          grade: "",
        },
      ],
    }));
  };

  const showSaveBlock = !disabled && cannotSaveGradesReason != null;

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
        disabled={!!phase}
        onClick={() => setExpanded((v) => !v)}
      >
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>
          <FiBook aria-hidden="true" className={`w-4 h-4 ${iconColor}`} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span id={titleId} className="text-sm font-semibold text-rec-text-primary break-words min-w-0">{subjectName}</span>
            {adjusted && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default">
                Nota ajustada
              </span>
            )}
            {form.evaluations.length > 0 && (
              <span className="text-xs text-rec-text-subtle">
                {termSlotFilter === "all"
                  ? `${form.evaluations.length} evaluación(es)`
                  : `${visibleEvaluations.length} en ${getTermSlotFilterLabel(termSlotFilter)}`}
              </span>
            )}
          </span>
          <span id={summaryId} className="flex items-center gap-3 mt-0.5 text-xs text-rec-text-subtle flex-wrap">
            {headerGrade != null ? (
              <span className={`font-semibold ${gradeColor(headerGrade, passingThreshold)}`}>
                {adjusted ? "Definitiva" : "Vista previa"} {headerGrade.toFixed(2)} · {gradeLabel(headerGrade, passingThreshold)}
              </span>
            ) : (
              <span>{invalidWeight ? "Revisa los pesos" : termSlotFilter === "all" ? "Sin notas" : "Sin notas en este corte"}</span>
            )}
            {totalAbs > 0 && (
              <span className="text-rec-warning-text">{totalAbs} ausencias acumuladas</span>
            )}
          </span>
        </span>
        {headerGrade != null && (
          <span
            className={`hidden sm:inline text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${gradeBadgeClass(headerGrade, passingThreshold)}`}
          >
            {gradeLabel(headerGrade, passingThreshold)}
          </span>
        )}
        {expanded ? (
          <FiChevronUp aria-hidden="true" className="w-4 h-4 text-rec-text-subtle flex-shrink-0" />
        ) : (
          <FiChevronDown aria-hidden="true" className="w-4 h-4 text-rec-text-subtle flex-shrink-0" />
        )}
      </button>
      {disabled && (
        <div className="ml-auto">
          <InfoTooltip
            text="No estás asignado para calificar esta materia en este grupo. Contacta a Secretaría."
            label={`Información sobre solo lectura de ${subjectName}`}
            className="text-xs px-2"
          >
            <span className="rounded-full bg-rec-warning-bg px-2 py-1 text-rec-warning-text">Solo lectura</span>
            <FiInfo aria-hidden="true" className="w-4 h-4" />
          </InfoTooltip>
        </div>
      )}
      </div>

      <div id={detailsId} hidden={!expanded}>
      {expanded && (
        <form
          onSubmit={(e) => void onSave(subjectId, form, e)}
          className="px-5 pb-5 pt-4 border-t border-rec-border-subtle"
        >
          <fieldset disabled={!!phase || conflict} className="min-w-0 space-y-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle">
                Evaluaciones (captura 0–{gradeInputMax})
              </p>
              {!disabled && (
                <button
                  type="button"
                  onClick={addEvaluation}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border border-rec-border-default bg-rec-bg-base text-rec-text-secondary hover:bg-rec-bg-muted"
                >
                  <FiPlus className="w-3.5 h-3.5" />
                  Nueva evaluación
                </button>
              )}
            </div>

            {visibleEvaluations.length === 0 && (
              <p className="text-xs text-rec-text-subtle italic mb-2">
                {termSlotFilter === "all"
                  ? "No hay evaluaciones. Añade una con el botón superior o guarda desde otro corte."
                  : `No hay evaluaciones en ${getTermSlotFilterLabel(termSlotFilter)}.`}
              </p>
            )}

            <div className="space-y-2">
              {visibleEvaluations.map((ev) => {
                const untouched = !needsGradeSubmission(ev);
                const value = toNum(ev.grade);
                const historicalOutsideLimit = untouched && value != null && (value < 0 || value > gradeInputMax);
                return (
                <div key={ev.clientId} className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-lg bg-rec-bg-muted text-rec-text-muted whitespace-nowrap">
                    {ev.termSlot != null ? `Corte ${ev.termSlot}` : "Sin corte"}
                  </span>
                  <select
                    className="w-28 rounded-xl border px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)] disabled:opacity-60"
                    style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)" }}
                    value={ev.termSlot ?? ""}
                    onChange={(e) =>
                      updateEvaluation(ev.clientId, {
                        termSlot: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    disabled={disabled}
                  >
                    <option value="">Sin corte</option>
                    <option value="1">Corte 1</option>
                    <option value="2">Corte 2</option>
                    <option value="3">Corte 3</option>
                    <option value="4">Corte 4</option>
                  </select>
                  <input
                    type="text"
                    className="flex-1 min-w-[120px] rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)] disabled:opacity-60"
                    style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)" }}
                    title="El título, corte y peso pertenecen a la evaluación compartida por el grupo."
                    placeholder="Título de la evaluación"
                    value={ev.title}
                    onChange={(e) => updateEvaluation(ev.clientId, { title: e.target.value })}
                    disabled={disabled}
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    className="w-16 rounded-xl border px-2 py-2 text-xs text-center focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)] disabled:opacity-60"
                    style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)" }}
                    placeholder="%"
                      title="Peso opcional, de 0 a 100"
                      aria-label={'Peso de ' + (ev.title || 'la evaluación')}
                      aria-invalid={Number.isNaN(parseWeight(ev.weight))}
                    value={ev.weight}
                    onChange={(e) => updateEvaluation(ev.clientId, { weight: e.target.value })}
                    disabled={disabled}
                  />
                  <input
                    type="number"
                    step={untouched ? "any" : "0.01"}
                    min={historicalOutsideLimit && value < 0 ? undefined : 0}
                    max={historicalOutsideLimit && value > gradeInputMax ? undefined : gradeInputMax}
                    title={historicalOutsideLimit ? "Nota histórica fuera del límite actual; se conserva si no la editas." : `Nota de 0 a ${gradeInputMax}`}
                    className={`w-24 rounded-xl border px-3 py-2 text-sm text-center font-semibold focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)] disabled:opacity-60 transition-colors ${
                      toNum(ev.grade) == null
                        ? "border-rec-border-default bg-rec-bg-base"
                        : (toNum(ev.grade) ?? 0) >= Math.max(4, passingThreshold)
                          ? "border-rec-success-border bg-rec-success-bg text-rec-success-text"
                          : (toNum(ev.grade) ?? 0) >= passingThreshold
                            ? "border-rec-warning-border bg-rec-warning-bg text-rec-warning-text"
                            : "border-rec-danger-border bg-rec-danger-bg text-rec-danger-text"
                    }`}
                    placeholder="Nota"
                    value={ev.grade}
                    onChange={(e) => updateEvaluation(ev.clientId, { grade: e.target.value })}
                    disabled={disabled}
                  />
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => removeRow(ev)}
                      className="w-8 h-8 rounded-xl bg-rec-danger-bg hover:bg-rec-danger-bg-strong border border-rec-danger-border flex items-center justify-center text-rec-danger-text flex-shrink-0"
                      title="Quitar evaluación"
                    >
                      <FiMinus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ); })}
            </div>

            {form.evaluations.some(ev => !needsGradeSubmission(ev) && (toNum(ev.grade) ?? 0) > gradeInputMax) && (
              <p className="mt-2 text-xs text-rec-text-muted">Las notas históricas fuera del límite de captura se conservan si no las editas.</p>
            )}
            {invalidWeight && (
              <p role="alert" className="mt-2 text-sm text-rec-danger-text">
                Usa un peso de 0 a 100 o deja el campo vacío.
              </p>
            )}
            {!invalidWeight && summary.excluded > 0 && (
              <p className="mt-2 text-sm text-rec-warning-text">
                Notas sin peso positivo que no cuentan para el promedio: {summary.excluded}.
              </p>
            )}
            {visibleEvaluations.length > 1 && headerPreview != null && (
              <div
                className={`mt-3 rounded-xl px-4 py-3 flex items-center justify-between border ${
                  headerPreview >= Math.max(4, passingThreshold)
                    ? "bg-rec-success-bg border-rec-success-border"
                    : headerPreview >= passingThreshold
                      ? "bg-rec-warning-bg border-rec-warning-border"
                      : "bg-rec-danger-bg border-rec-danger-border"
                }`}
              >
                <div>
                  <p className="text-xs text-rec-text-subtle">
                      {summary.weighted ? "Promedio ponderado" : "Promedio simple"} · {getTermSlotFilterLabel(termSlotFilter)}
                  </p>
                  <p className={`text-xl font-black mt-0.5 ${gradeColor(headerPreview, passingThreshold)}`}>
                    {headerPreview.toFixed(2)}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle mb-1">
              Definitiva guardada · todos los cortes
            </p>
            <div
              className={`w-full rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                recordFinal.notaFinal == null
                  ? "border-rec-border-default bg-rec-bg-base text-rec-text-subtle"
                  : recordFinal.notaFinal >= Math.max(4, passingThreshold)
                    ? "border-rec-success-border bg-rec-success-bg text-rec-success-text"
                    : recordFinal.notaFinal >= passingThreshold
                      ? "border-rec-warning-border bg-rec-warning-bg text-rec-warning-text"
                      : "border-rec-danger-border bg-rec-danger-bg text-rec-danger-text"
              }`}
            >
              {recordFinal.finalSource === "OVERRIDE" &&
              recordFinal.finalOverride != null &&
              !Number.isNaN(recordFinal.finalOverride) ? (
                <span className="flex flex-wrap items-center gap-2">
                  Nota ajustada: {recordFinal.finalOverride.toFixed(2)}
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-rec-bg-muted text-rec-text-secondary">
                    OVERRIDE
                  </span>
                </span>
              ) : recordFinal.finalSource === "COMPUTED" && recordFinal.notaFinal != null ? (
                <span>Promedio calculado: {recordFinal.notaFinal.toFixed(2)}</span>
              ) : recordFinal.notaFinal != null ? (
                <span>Nota final: {recordFinal.notaFinal.toFixed(2)}</span>
              ) : (
                <span className="text-rec-text-subtle">Sin nota final (sin evaluaciones o registro legacy)</span>
              )}
            </div>
            <p className="text-[11px] text-rec-text-subtle mt-1">
              La vista previa corresponde a las actividades visibles. La definitiva guardada incluye todos los cortes y conserva los ajustes manuales.
            </p>
            {termSlotFilter !== "all" && recordFinal.notaFinal != null && (
              <p className="text-[11px] text-rec-text-subtle mt-1">
                Nota final de la materia: {recordFinal.notaFinal.toFixed(2)} (todos los cortes)
              </p>
            )}
          </div>

          <fieldset className="min-w-0" disabled={disabled || saving || !!cannotSaveGradesReason}>
            <legend className="text-xs font-semibold uppercase tracking-wide text-rec-text-subtle">
              Inasistencias acumuladas de la materia
            </legend>
            <p id={titleId + "-attendance"} className="my-2 text-xs text-rec-text-secondary">
              Registra el total del período académico. Es el mismo para todos los cortes y se guarda sin desglose.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(["justificadas", "injustificadas"] as const).map(field => (
                <label key={field} className="min-w-0 text-xs text-rec-text-secondary">
                  {field === "justificadas" ? "Justificadas" : "Injustificadas"}
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    aria-describedby={titleId + "-attendance"}
                    className="mt-1 w-full rounded-xl border border-rec-border-default bg-rec-bg-base px-3 py-2 text-sm text-rec-text-primary disabled:opacity-60"
                    value={form[field]}
                    onChange={e => {
                      const value = e.target.value;
                      setForm(prev => ({ ...prev, [field]: value }));
                    }}
                  />
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-rec-text-secondary">Total acumulado: {totalAbs}</p>
          </fieldset>

          <div>
            <label className="text-xs text-rec-text-subtle mb-1.5 block">Observaciones pedagógicas</label>
            <textarea
              className="w-full rounded-xl border px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)] disabled:opacity-60"
              style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)" }}
              rows={2}
              placeholder="Observaciones sobre el desempeño del estudiante en esta materia..."
              value={form.observaciones}
              onChange={(e) => setForm((prev) => ({ ...prev, observaciones: e.target.value }))}
              disabled={disabled}
            />
          </div>

          {showSaveBlock && (
            <p className="text-sm text-rec-warning-text bg-rec-warning-bg border border-rec-warning-border rounded-xl px-3 py-2">
              {cannotSaveGradesReason}
            </p>
          )}

          {!disabled && (
            <button
              type="submit"
              disabled={!draft || !!pending || conflict || showSaveBlock}
              className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-rec-text-on-media hover:opacity-90 disabled:opacity-60 transition-all shadow-sm"
              style={{ background: "linear-gradient(135deg, var(--rec-primary-strong), var(--rec-primary))" }}
            >
              <FiSave className="w-4 h-4" />
              {phase === "writing" ? "Guardando…" : phase === "reading" ? "Consultando…" : "Guardar cambios"}
            </button>
          )}
          </fieldset>
          {(phase === "retry" || phase === "unknown") && (
            <div role="alert" className="mt-3 rounded-xl border border-rec-warning-border bg-rec-warning-bg px-4 py-3 text-sm text-rec-warning-text">
              <p className="font-semibold">{phase === "retry"
                ? "Cambios guardados. No se pudo actualizar la vista."
                : "Se perdió la confirmación del guardado. Conservamos tu borrador."}</p>
              <p>Consulta el registro sin volver a enviar las notas.</p>
              <button type="button" className="min-h-11 font-semibold underline" onClick={retryRead}>
                {phase === "retry" ? "Reintentar actualización" : "Comprobar guardado"}
              </button>
            </div>
          )}
          {conflict && (
            <div role="alert" className="mt-3 space-y-2 rounded-xl border border-rec-warning-border bg-rec-warning-bg p-4 text-sm text-rec-warning-text">
              <p>El registro cambió en el servidor. Compara tu borrador de arriba con estos datos antes de descartarlo.</p>
              <ul className="list-inside list-disc [overflow-wrap:anywhere]">
                {initial.evaluations.map(ev => <li key={ev.clientId}>
                  {ev.title} · {ev.termSlot ? `Corte ${ev.termSlot}` : "Sin corte"} · {ev.weight ? `${ev.weight}%` : "Sin peso"} · {ev.grade || "Sin nota"}
                </li>)}
              </ul>
              <p>Faltas justificadas {initial.justificadas} · Injustificadas {initial.injustificadas}</p>
              {initial.observaciones && <p className="[overflow-wrap:anywhere]">{initial.observaciones}</p>}
              <button type="button" className="min-h-11 font-semibold underline" onClick={onDiscard}>
                Descartar borrador y usar datos del servidor
              </button>
            </div>
          )}
        </form>
      )}
      </div>
    </div>
  );
}
