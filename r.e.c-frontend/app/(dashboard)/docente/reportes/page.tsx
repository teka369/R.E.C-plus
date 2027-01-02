"use client";

import { useEffect, useRef, useState } from "react";
import { FiDownload, FiRefreshCw } from "react-icons/fi";
import { useAuth } from "@/hooks/useAuth";
import { academicApi, type ReportPeriod, type TeacherAssignment } from "@/lib/academicApi";
import { performanceApi } from "@/lib/performanceApi";
import { getBoundRevision } from "@/lib/client-session";
import { sameSessionRevision } from "@/lib/session-revision";
import {
  activeAssignments, buildClosedReport, buildReport, needsCategories, ReportUnavailable, slotName, slots, unavailable, type Slot, type TeacherReport,
} from "@/lib/teacherReport";
import ReportPreview from "./ReportPreview";

const control = "mt-1 min-h-11 w-full min-w-0 rounded-xl border border-rec-border-default bg-rec-bg-elevated px-3 text-sm font-medium text-rec-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--role-primary)]";
const retry = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rec-border-default bg-rec-bg-elevated px-4 text-sm font-semibold text-rec-text-primary hover:bg-rec-soft";

export default function TeacherReportsPage() {
  const { user } = useAuth();
  const [revision, setRevision] = useState(0);
  const teacher = Number(user?.id);
  return (
    <section className="mx-auto max-w-7xl space-y-5 text-rec-text-primary">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-rec-border-default pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Seguimiento docente</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Reportes académicos</h1>
          <p className="mt-1 text-sm text-rec-text-secondary">Consulta una materia del período activo o cerrado y descarga las matrículas autorizadas.</p>
        </div>
        <button type="button" className={retry} onClick={() => setRevision(v => v + 1)}>
          <FiRefreshCw aria-hidden /> Actualizar asignaciones
        </button>
      </header>
      {user?.role === "PROFESOR" && teacher > 0
        ? <Assignments key={teacher + ":" + revision} teacher={teacher} />
        : <p role="status">Verificando la sesión docente…</p>}
    </section>
  );
}

function Assignments({ teacher }: { teacher: number }) {
  const [assignments, setAssignments] = useState<TeacherAssignment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selection, setSelection] = useState<TeacherAssignment | null>(null);
  const [slot, setSlot] = useState<Slot>("all");
  const [refresh, setRefresh] = useState(0);
  const [initial, setInitial] = useState(true);
  const [periods, setPeriods] = useState<ReportPeriod[] | null>(null);
  const [periodError, setPeriodError] = useState(false);
  const [period, setPeriod] = useState("active");
  const closedPeriodId = period === "active" ? undefined : Number(period);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    academicApi.listTeacherAssignments(teacher, signal).then(list => {
      if (!signal.aborted) setAssignments(activeAssignments(list, teacher));
    }).catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    // Discovery is school metadata only, not authorization for history.
    // A failure here never prevents accessing the current operational report.
    academicApi.listReportPeriods(signal).then(list => {
      if (!signal.aborted) setPeriods(list.filter(p => p.estado === "CLOSED"));
    }).catch(() => {
      if (!signal.aborted) setPeriodError(true);
    });
    return () => controller.abort();
  }, [teacher]);

  if (failed) return <p role="alert">No pudimos consultar tus materias. Pulsa «Actualizar asignaciones» para reintentar.</p>;
  if (!assignments) return <p role="status">Consultando grupos y materias…</p>;
  if (!assignments.length) return <p role="status">No tienes materias asignadas. Consulta con Secretaría si falta un grupo.</p>;

  const pair = selection ?? assignments[0];
  const groups = Array.from(new Map(assignments.map(a => [a.group.id, a.group])).values());
  const subjects = assignments.filter(a => a.group.id === pair.group.id);
  const choose = (next?: TeacherAssignment) => {
    if (next) {
      setInitial(false);
      setSelection(next);
      setSlot("all");
    }
  };
  return (
    <>
      <div className="grid grid-cols-1 gap-3 text-sm font-semibold text-rec-text-secondary sm:grid-cols-2 lg:grid-cols-4">
        <label className="min-w-0">Grupo
          <select className={control} value={pair.group.id}
            onChange={e => choose(assignments.find(a => a.group.id === Number(e.target.value)))}>
            {groups.map(g => <option key={g.id} value={g.id}>{[g.grade?.nombre, g.nombre].filter(Boolean).join(" · ")}</option>)}
          </select>
        </label>
        <label className="min-w-0">Materia
          <select className={control} value={pair.subject.id}
            onChange={e => choose(subjects.find(a => a.subject.id === Number(e.target.value)))}>
            {subjects.map(a => <option key={a.subject.id} value={a.subject.id}>{a.subject.nombre}</option>)}
          </select>
        </label>
        <label className="min-w-0">Período
          <select className={control} value={period} onChange={e => {
            setInitial(false);
            setPeriod(e.target.value);
            setSlot("all");
          }}>
            <option value="active">Período activo</option>
            {periods?.map(p => <option key={p.id} value={p.id}>{p.nombre} · {p.codigo || "#" + p.id} (cerrado)</option>)}
          </select>
        </label>
        <label className="min-w-0">Corte
          <select className={control} value={slot} disabled={closedPeriodId !== undefined} onChange={e => { setInitial(false); setSlot(e.target.value as Slot); }}>
            {(closedPeriodId === undefined ? slots : ["all"] as const).map(s => <option key={s} value={s}>{slotName(s)}</option>)}
          </select>
        </label>
      </div>
      {periodError && <p role="status" className="text-sm text-rec-text-secondary">No pudimos listar períodos cerrados. Actualiza asignaciones para reintentar.</p>}
      {!periods && !periodError && <p role="status" className="text-sm text-rec-text-secondary">Consultando períodos cerrados…</p>}
      {closedPeriodId !== undefined && <p className="rounded-lg bg-rec-bg-muted p-3 text-sm">Historial de sólo lectura, período completo. El acceso depende de tu asignación actual e histórica a esta materia.</p>}
      <Report key={[pair.group.id, pair.subject.id, period, slot, refresh].join(":")}
        teacher={teacher} pair={pair} slot={slot} closedPeriodId={closedPeriodId} initial={initial && !refresh} reload={() => setRefresh(n => n + 1)} />
    </>
  );
}

async function readReport(pair: TeacherAssignment, slot: Slot, signal: AbortSignal, verifyTeacher?: number, closedPeriodId?: number) {
  const session = getBoundRevision();
  // A director may be allowed to read more subjects than they teach.
  // Recheck the exact teaching assignment, including on export.
  // The initial selection comes straight from the assignment request.
  if (verifyTeacher != null) {
    const list = await academicApi.listTeacherAssignments(verifyTeacher, signal);
    if (!activeAssignments(list, verifyTeacher).some(a =>
      a.group.id === pair.group.id && a.subject.id === pair.subject.id)) {
      throw new ReportUnavailable(unavailable);
    }
  }
  signal.throwIfAborted();
  if (closedPeriodId !== undefined) {
    const data = await performanceApi.getClosedGroupAcademicOverview(pair.group.id, closedPeriodId, signal);
    signal.throwIfAborted();
    if (!sameSessionRevision(session, getBoundRevision())) throw new ReportUnavailable("La sesión cambió. Vuelve a abrir el panel.");
    return buildClosedReport(data, pair, closedPeriodId);
  }
  const data = await performanceApi.getGroupAcademicOverview(pair.group.id, signal);
  signal.throwIfAborted();
  const offerings = data.academicPeriod && needsCategories(data, pair.subject.id, slot)
    ? await academicApi.listGroupOfferings(pair.group.id, data.academicPeriod.id, signal)
    : [];
  signal.throwIfAborted();
  return buildReport(data, pair, slot, offerings);
}

function problem(error: unknown) {
  if (error instanceof ReportUnavailable) return error.message;
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  if (status === 403 || status === 404) return unavailable;
  if (status === 409) return "No se pudo validar la configuración académica. Consulta con Secretaría.";
  return "No se pudo verificar el reporte. Revisa tu conexión y vuelve a intentarlo.";
}

function Report({ teacher, pair, slot, closedPeriodId, initial, reload }: {
  teacher: number; pair: TeacherAssignment; slot: Slot; closedPeriodId?: number; initial: boolean; reload: () => void;
}) {
  const [report, setReport] = useState<TeacherReport | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const download = useRef<AbortController | null>(null);
  useEffect(() => {
    const request = new AbortController();
    readReport(pair, slot, request.signal, initial && closedPeriodId === undefined ? undefined : teacher, closedPeriodId).then(value => {
      if (!request.signal.aborted) setReport(value);
    }).catch(cause => {
      if (!request.signal.aborted) setError(problem(cause));
    });
    return () => {
      request.abort();
      download.current?.abort();
    };
  }, [pair, slot, teacher, initial, closedPeriodId]);

  async function exportReport() {
    if (!report?.total || download.current) return;
    const revision = getBoundRevision();
    const request = new AbortController();
    download.current = request;
    setBusy(true);
    setNotice("");
    try {
      // Generate locally, then verify just before releasing the file. Never
      // download an old preview if access, enrollment or marks have changed.
      const { reportWorkbook } = await import("@/lib/teacherReportExcel");
      if (request.signal.aborted) return;
      const file = await reportWorkbook(report, new Date());
      if (request.signal.aborted) return;
      const fresh = await readReport(pair, slot, request.signal, teacher, closedPeriodId);
      if (request.signal.aborted) return;
      if (!sameSessionRevision(revision, getBoundRevision())) throw new ReportUnavailable("La sesión cambió. Vuelve a abrir el panel.");
      if (JSON.stringify(report) !== JSON.stringify(fresh)) {
        setReport(fresh);
        setNotice("Los datos cambiaron. Revisa la vista actualizada antes de volver a descargar.");
        return;
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      const name = [report.group, report.subject, report.period, slotName(slot)].join("-")
        .replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 135);
      link.download = "Recedu-" + (report.history ? "Historico-" + report.periodId + "-" : "") + name + ".xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setNotice(report.history
        ? "Se inició la descarga de las matrículas históricas autorizadas. Guarda el archivo en un lugar privado."
        : "Se inició la descarga del grupo completo. Guarda el archivo en un lugar privado.");
    } catch (cause) {
      if (!request.signal.aborted) {
        setReport(null);
        setError("Descarga cancelada. " + problem(cause));
      }
    } finally {
      download.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  if (error) return (
    <div className="space-y-3 rounded-xl bg-rec-danger-bg p-4">
      <p role="alert" className="text-rec-danger-text">{error}</p>
      <button type="button" className={retry} onClick={reload}>Reintentar consulta</button>
    </div>
  );
  if (!report) return <p role="status">Verificando matrícula y calificaciones…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-semibold">{report.subject} · {report.group}</h2>
          <p className="mt-1 text-sm text-rec-text-secondary">{report.period} · {report.history ? "Cerrado · Regla congelada · " : ""}{slotName(slot)} · {report.competencies ? "Competencias" : "Calificación simple"}</p>
        </div>
        <button type="button" disabled={busy || !report.total} onClick={exportReport}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#206541] px-5 text-sm font-semibold text-white hover:bg-[#174e32] disabled:opacity-60 sm:w-auto">
          <FiDownload aria-hidden size={17} /> {busy ? "Verificando descarga…" : "Descargar Excel"}
        </button>
      </div>
      {notice && <p role="status" className="rounded-lg bg-rec-bg-muted p-3 text-sm">{notice}</p>}
      {report.total ? <ReportPreview report={report} /> : <p role="status">{report.history ? "No hay matrículas históricas retenidas para este alcance." : "Este grupo no tiene estudiantes matriculados."}</p>}
    </div>
  );
}
