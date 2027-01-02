"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { academicApi, type Group, type Grade, type ReportPeriod } from "@/lib/academicApi";
import { performanceApi, type ClosedGroupAcademicOverview, type ClosedFinalRectificationInput } from "@/lib/performanceApi";
import { buildRectification, rectificationTarget, sameRectificationTarget, verifySecretaryHistory, type RectificationTarget } from "@/lib/closedHistory";
import { getBoundRevision } from "@/lib/client-session";
import { sameSessionRevision } from "@/lib/session-revision";

const control = "mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-rec-border-default bg-rec-bg-elevated px-3 py-2 text-sm text-rec-text-primary";
const primary = "inline-flex min-h-11 items-center justify-center rounded-xl bg-rec-primary px-4 py-2 text-sm font-semibold text-rec-text-on-primary disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-xl border border-rec-border-default bg-rec-bg-elevated px-4 py-2 text-sm font-semibold disabled:opacity-50";
const card = "rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-4 sm:p-5";
const gradeText = (value: number | null | undefined) => typeof value === "number" && Number.isFinite(value) ? String(value).replace(".", ",") : "Sin nota";

export default function SecretariaHistoryPage() {
  const { user } = useAuth();
  return (
    <section className="sec-page mx-auto max-w-7xl space-y-5 text-rec-text-primary">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-rec-border-default pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría · Gestión académica</p>
          <h1 className="sec-title mt-1">Historial de calificaciones</h1>
          <p className="sec-subtitle mt-1 max-w-2xl">Consulta períodos cerrados sin reabrir el libro de notas. Una rectificación requiere autorización institucional y queda registrada.</p>
        </div>
        <Link href="/secretaria/academico" className={secondary}>Volver a estructura</Link>
      </header>
      {user?.role === "SECRETARIA" && Number(user.id) > 0
        ? <HistoryWorkspace key={user.id} />
        : <p role="status">Esta consulta está disponible exclusivamente para Secretaría.</p>}
    </section>
  );
}

function HistoryWorkspace() {
  const [attempt, setAttempt] = useState(0);
  return <Catalog key={attempt} reload={() => setAttempt(n => n + 1)} />;
}

function Catalog({ reload }: { reload: () => void }) {
  const [catalog, setCatalog] = useState<{ groups: (Group & { grade?: Grade })[]; periods: ReportPeriod[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState("");
  const [group, setGroup] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    const session = getBoundRevision();
    Promise.all([academicApi.listGroups(request.signal), academicApi.listReportPeriods(request.signal)]).then(([groups, periods]) => {
      if (request.signal.aborted) return;
      if (!sameSessionRevision(session, getBoundRevision())) throw new Error("Sesión cambiada");
      setCatalog({ groups, periods: periods.filter(p => p.estado === "CLOSED") });
    }).catch(() => {
      if (!request.signal.aborted) setFailed(true);
    });
    return () => request.abort();
  }, []);

  if (failed) return <div role="alert" className={card}><p>No se pudo consultar el catálogo de la institución.</p><button onClick={reload} className={secondary}>Reintentar catálogo</button></div>;
  if (!catalog) return <p role="status">Consultando grupos y períodos…</p>;
  if (!catalog.periods.length || !catalog.groups.length)
    return <p role="status" className={card}>No hay períodos cerrados o grupos disponibles en esta institución.</p>;

  return <>
    <div className={card}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold">Período cerrado
          <select className={control} value={period} disabled={busy} onChange={e => setPeriod(e.target.value)}>
            <option value="">Selecciona un período</option>
            {catalog.periods.map(p => <option key={p.id} value={p.id}>{p.nombre} · {p.codigo || "#" + p.id}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm font-semibold">Grupo
          <select className={control} value={group} disabled={busy} onChange={e => setGroup(e.target.value)}>
            <option value="">Selecciona un grupo</option>
            {catalog.groups.map(g => <option key={g.id} value={g.id}>{[g.grade?.nombre, g.nombre].filter(Boolean).join(" · ")}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-3 text-sm text-rec-text-secondary">El catálogo no concede permisos sobre el historial. Se verifica cada consulta contra las matrículas y ofertas retenidas del período.</p>
    </div>
    {period && group
      ? <HistoryView key={`${group}:${period}:${revision}`} groupId={Number(group)} periodId={Number(period)}
          reload={() => setRevision(v => v + 1)} onBusy={setBusy} />
      : <p role="status" className="text-sm text-rec-text-secondary">Selecciona el período cerrado y el grupo para consultar.</p>}
  </>;
}

function HistoryView({ groupId, periodId, reload, onBusy }: {
  groupId: number; periodId: number; reload: () => void; onBusy: (busy: boolean) => void;
}) {
  const [data, setData] = useState<ClosedGroupAcademicOverview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [subject, setSubject] = useState("");
  const [target, setTarget] = useState<RectificationTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const mutation = useRef<AbortController | null>(null);

  async function current(signal: AbortSignal, revision: string | null) {
    const overview = await performanceApi.getClosedGroupAcademicOverview(groupId, periodId, signal);
    signal.throwIfAborted();
    if (!sameSessionRevision(revision, getBoundRevision())) throw new Error("Sesión cambiada");
    return verifySecretaryHistory(overview, groupId, periodId);
  }

  useEffect(() => {
    const request = new AbortController();
    const revision = getBoundRevision();
    performanceApi.getClosedGroupAcademicOverview(groupId, periodId, request.signal).then(overview => {
      if (request.signal.aborted) return;
      if (!sameSessionRevision(revision, getBoundRevision())) throw new Error("Sesión cambiada");
      setData(verifySecretaryHistory(overview, groupId, periodId));
    }).catch(() => {
      if (!request.signal.aborted) setError("No se pudo verificar el historial de este grupo y período.");
    });
    return () => {
      request.abort();
      mutation.current?.abort();
    };
  }, [groupId, periodId]);

  async function confirm(candidate: RectificationTarget, input: ClosedFinalRectificationInput) {
    if (mutation.current || candidate.groupId !== groupId || candidate.periodId !== periodId) return;
    const revision = getBoundRevision();
    const request = new AbortController();
    mutation.current = request;
    setBusy(true); onBusy(true); setNotice("");
    let auditId: number | null = null;
    let sent = false;
    try {
      const fresh = await current(request.signal, revision);
      const verified = rectificationTarget(fresh, candidate.studentId, candidate.subjectId);
      if (!sameRectificationTarget(candidate, verified)) {
        setData(fresh); setTarget(null);
        setNotice("El registro o los permisos cambiaron. No se envió la rectificación; revisa la consulta actualizada.");
        return;
      }
      request.signal.throwIfAborted();
      sent = true;
      const result = await performanceApi.rectifyClosedFinal(groupId, periodId, candidate.studentId, candidate.subjectId, input, request.signal);
      if (result.recordId !== candidate.recordId || result.periodId !== periodId || result.notaFinal !== input.nuevaDefinitiva ||
          result.finalOverride !== input.nuevaDefinitiva || result.finalSource !== "OVERRIDE" || !Number.isSafeInteger(result.auditId) || result.auditId <= 0 ||
          !sameSessionRevision(revision, getBoundRevision())) throw new Error("Resultado sin verificar");
      auditId = result.auditId;
      if (request.signal.aborted) return;
      setTarget(null); setData(null);
      const refreshed = await current(request.signal, revision);
      setData(refreshed);
      setNotice(`Rectificación registrada. Auditoría #${auditId}. Historial actualizado.`);
    } catch {
      if (!request.signal.aborted) {
        setTarget(null); setData(null);
        setError(auditId !== null
          ? `Rectificación registrada (auditoría #${auditId}), pero no se pudo recargar el historial. Consulta de nuevo.`
          : sent
            ? "No se pudo confirmar la rectificación. Consulta de nuevo y verifica la definitiva antes de intentar otro cambio."
            : "No se envió la rectificación: no pudimos verificar el historial y los permisos. Consulta de nuevo.");
      }
    } finally {
      mutation.current = null;
      if (!request.signal.aborted) { setBusy(false); onBusy(false); }
    }
  }

  if (error) return <div role="alert" className={card}><p>{error}</p><button className={secondary} onClick={reload}>Reintentar consulta</button></div>;
  if (!data) return <p role="status">Verificando el historial…</p>;
  const subjectId = (data.subjects.find(s => String(s.id) === subject) ?? data.subjects[0])?.id;
  const frozen = data.gradingPolicyStatus === "FROZEN";
  return <div className="space-y-4" aria-busy={busy}>
    <div className={card}>
      <h2 className="text-xl font-semibold [overflow-wrap:anywhere]">{data.group.grade.nombre} · {data.group.nombre}</h2>
      <p className="mt-1 text-sm text-rec-text-secondary">{data.academicPeriod.nombre} · Cerrado · Sólo lectura</p>
      <p className="mt-2 text-sm font-medium">{frozen ? "Regla congelada al cierre" : "Regla histórica sin verificar"}</p>
      {frozen && <p className="mt-1 text-sm text-rec-text-secondary">
        {data.gradingMode === "COMPETENCY" ? "Competencias" : "Calificación simple"} · Escala {gradeText(data.gradeScaleMax)} · Mínimo {gradeText(data.stats.passingThreshold)}
      </p>}
      {!frozen
        ? <p role="alert" className="mt-2 rounded-lg bg-rec-warning-bg p-3 text-sm text-rec-warning-text">Requiere conciliación con evidencia escolar. Se conservan las notas registradas; no se infieren promedios ni se permiten rectificaciones.</p>
        : data.rectification?.status !== "AVAILABLE"
          ? <p role="status" className="mt-2 rounded-lg bg-rec-bg-muted p-3 text-sm">Rectificaciones deshabilitadas por la institución. Consulta la autorización escolar antes de continuar.</p>
          : <p className="mt-2 text-sm text-rec-text-secondary">Se permite solicitar la rectificación de una definitiva existente y elegible, con motivo y referencia de autorización. El permiso se comprueba nuevamente al confirmar.</p>}
      <label className="mt-4 block max-w-lg text-sm font-semibold">Materia histórica
        <select className={control} value={subjectId ?? ""} disabled={busy || !data.subjects.length}
          onChange={event => { setSubject(event.target.value); setTarget(null); }}>
          {data.subjects.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
      </label>
      <p className="mt-3 text-xs text-rec-text-secondary">Sólo matrículas históricas retenidas. Los registros retirados, eliminados, trasladados o tardíos requieren revisión aparte.</p>
    </div>
    {notice && <p role="status" className="rounded-xl bg-rec-bg-muted p-3 text-sm">{notice}</p>}
    {target && <CorrectionForm key={target.recordId + target.updatedAt} target={target} busy={busy} onCancel={() => setTarget(null)} onConfirm={confirm} />}
    <div className={card}>
      <h3 className="font-semibold">Estudiantes · {data.students.length}</h3>
      {!data.students.length && <p className="mt-2 text-sm text-rec-text-secondary">No hay matrículas retenidas para este período y grupo.</p>}
      <div className="mt-3 divide-y divide-rec-border-default">
        {data.students.map(entry => {
          const record = entry.records.find(r => r.subjectId === subjectId);
          const eligible = subjectId === undefined ? null : rectificationTarget(data, entry.student.id, subjectId);
          return <article key={entry.student.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="min-w-0">
              <h4 className="font-medium [overflow-wrap:anywhere]">{entry.student.apellidos} {entry.student.nombres}</h4>
              <p className="mt-1 text-sm">Definitiva registrada: <strong>{gradeText(record?.notaFinal)}</strong>{frozen && <> · Promedio calculado: {gradeText(record?.promedioMateria)}</>}</p>
              {record?.evaluaciones?.length ? <details className="mt-1 text-sm text-rec-text-secondary">
                <summary className="cursor-pointer">Notas registradas ({record.evaluaciones.length})</summary>
                <ul className="mt-2 list-inside list-disc">
                  {record.evaluaciones.map((e, i) => <li className="[overflow-wrap:anywhere]" key={i}>
                    {"titulo" in e ? e.titulo : e.title}: {gradeText("nota" in e ? e.nota : e.grade)}
                  </li>)}
                </ul>
              </details> : null}
            </div>
            {eligible
              ? <button className={secondary + " w-full min-w-0 whitespace-normal [overflow-wrap:anywhere] sm:w-auto"} disabled={busy} onClick={() => { setTarget(eligible); setNotice(""); }}>Rectificar definitiva de {eligible.studentName}</button>
              : <span className="text-xs text-rec-text-secondary">Sólo consulta</span>}
          </article>;
        })}
      </div>
    </div>
  </div>;
}

function CorrectionForm({ target, busy, onCancel, onConfirm }: {
  target: RectificationTarget; busy: boolean; onCancel: () => void;
  onConfirm: (target: RectificationTarget, input: ClosedFinalRectificationInput) => Promise<void>;
}) {
  const [newGrade, setNewGrade] = useState("");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState<ClosedFinalRectificationInput | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  function prepare(event: React.FormEvent) {
    event.preventDefault();
    try { setReview(buildRectification(target, newGrade, reason, reference)); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Revisa los datos."); }
  }
  return <section className={card + " space-y-3"} aria-labelledby="rectification-title">
    <h3 ref={title} tabIndex={-1} id="rectification-title" className="text-lg font-semibold">Rectificación auditada</h3>
    <p className="text-sm [overflow-wrap:anywhere]">{target.studentName} · {target.subjectName} · {target.groupName} · {target.periodName}</p>
    <p className="text-sm">Definitiva anterior: <strong>{gradeText(target.previous)}</strong> · Máximo permitido: {gradeText(target.maxGrade)}</p>
    {review ? <div className="space-y-3">
      <p className="text-sm font-semibold">Confirma el cambio de {gradeText(target.previous)} a {gradeText(review.nuevaDefinitiva)}.</p>
      <p className="text-sm [overflow-wrap:anywhere]">Motivo: {review.motivo}</p>
      <p className="text-sm [overflow-wrap:anywhere]">Referencia: {review.referenciaAutorizacion}</p>
      <p className="text-sm text-rec-text-secondary">Al confirmar se registrarán el responsable, la fecha y los valores anterior y nuevo. El servidor volverá a verificar los permisos y la versión del registro.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} disabled={busy} onClick={() => void onConfirm(target, review)}>{busy ? "Verificando autorización…" : "Confirmar rectificación"}</button>
        <button type="button" className={secondary} disabled={busy} onClick={() => setReview(null)}>Volver a revisar</button>
        <button type="button" className={secondary} disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </div> : <form onSubmit={prepare} className="space-y-3">
      <label className="block max-w-xs text-sm font-semibold">Nueva definitiva
        <input required className={control} inputMode="decimal" value={newGrade} onChange={e => setNewGrade(e.target.value)} />
      </label>
      <label className="block text-sm font-semibold">Motivo de la rectificación
        <textarea required className={control} rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
      </label>
      <label className="block text-sm font-semibold">Referencia de autorización escolar
        <input required className={control} maxLength={120} value={reference} onChange={e => setReference(e.target.value)} />
      </label>
      <p className="text-xs text-rec-text-secondary">Usa una referencia opaca al documento custodiado por la institución, sin datos sensibles ni adjuntos.</p>
      {error && <p role="alert" className="text-sm text-rec-danger-text">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary}>Revisar rectificación</button>
        <button type="button" className={secondary} onClick={onCancel}>Cancelar</button>
      </div>
    </form>}
  </section>;
}
