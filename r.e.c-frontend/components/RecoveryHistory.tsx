"use client";

import { useEffect, useState } from "react";
import { academicApi, type Grade, type Group } from "@/lib/academicApi";
import { recoveryApi, type RecoveryRequest, type RecoveryRequestPage } from "@/lib/recoveryApi";

const statusLabels: Record<RecoveryRequest["status"], string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  COMPLETED: "Completada",
};

const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" }) : "—";

type GroupOption = Group & { grade?: Grade };
const buttonClass = "min-h-11 rounded-lg border border-rec-border-default px-3 text-sm font-medium disabled:opacity-50";

export default function RecoveryHistory() {
  const [groups, setGroups] = useState<GroupOption[]>([]);
  const [groupError, setGroupError] = useState(false);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupRetry, setGroupRetry] = useState(0);
  const [groupId, setGroupId] = useState("");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; value: RecoveryRequestPage } | null>(null);
  const [errorKey, setErrorKey] = useState("");
  const queryKey = `${groupId}:${page}:${retry}`;
  const current = result?.key === queryKey ? result.value : null;
  const failed = errorKey === queryKey;

  useEffect(() => {
    const abort = new AbortController();
    academicApi.listGroups(abort.signal).then(data => {
      if (!abort.signal.aborted) setGroups(data);
    }).catch(() => {
      if (!abort.signal.aborted) setGroupError(true);
    }).finally(() => {
      if (!abort.signal.aborted) setGroupsLoading(false);
    });
    return () => abort.abort();
  }, [groupRetry]);

  useEffect(() => {
    if (!groupId) return;
    const abort = new AbortController();
    recoveryApi.listGroupRequestPage(Number(groupId), { page, limit: 12, signal: abort.signal })
      .then(value => {
        if (!abort.signal.aborted) setResult({ key: queryKey, value });
      }).catch(() => {
        if (!abort.signal.aborted) setErrorKey(queryKey);
      });
    return () => abort.abort();
  }, [groupId, page, queryKey]);

  return (
    <section id="tour-rec-history" aria-labelledby="rec-history-title" className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 sm:p-5 space-y-4">
      <div>
        <h2 id="rec-history-title" className="text-lg font-semibold text-rec-text-primary">Historial y resultados</h2>
        <p className="mt-1 text-sm text-rec-text-muted">Consulta solicitudes y resultados por grupo, incluso después del cierre. Este historial no sustituye el acta oficial del colegio.</p>
      </div>
      <div className="max-w-sm">
        <label htmlFor="rec-history-group" className="block text-sm font-medium">Grupo</label>
        <select id="rec-history-group" value={groupId} disabled={groupsLoading || groupError}
          onChange={event => { setGroupId(event.target.value); setPage(1); setRetry(0); }}
          className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-base px-3 text-sm">
          <option value="">{groupsLoading ? "Cargando grupos…" : "Selecciona un grupo"}</option>
          {groups.map(group => <option key={group.id} value={group.id}>{group.grade ? `${group.grade.nombre} · ` : ""}{group.nombre}</option>)}
        </select>
      </div>
      {groupError && <div role="alert" className="text-sm text-rec-danger-text">No se pudieron cargar los grupos. <button type="button" className={buttonClass} onClick={() => { setGroupsLoading(true); setGroupError(false); setGroupRetry(n => n + 1); }}>Reintentar grupos</button></div>}
      {!groupsLoading && !groupError && groups.length === 0 && <p className="text-sm text-rec-text-muted">No hay grupos registrados todavía.</p>}
      {groupId && !current && !failed && <p role="status" className="text-sm text-rec-text-muted">Cargando solicitudes…</p>}
      {groupId && failed && <div role="alert" className="text-sm text-rec-danger-text">No se pudo consultar el historial. <button type="button" className={buttonClass} onClick={() => setRetry(n => n + 1)}>Reintentar historial</button></div>}
      {groupId && current && (
        <>
          <p role="status" className="text-sm text-rec-text-muted">
            {current.meta.total === 0 ? "No hay solicitudes en este grupo." : `${current.meta.total} solicitudes · página ${current.meta.page} de ${current.meta.totalPages}`}
          </p>
          <ul className="divide-y divide-rec-border-default">
            {current.data.map(item => (
              <li key={item.id} className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="min-w-0 break-words">
                  <p className="font-semibold text-rec-text-primary">{item.student ? `${item.student.nombres} ${item.student.apellidos}` : "Estudiante no disponible"}</p>
                  <p className="text-sm text-rec-text-muted">{item.subject?.nombre ?? "Materia no disponible"} · {item.type === "REINFORCEMENT" ? "Refuerzo" : "Recuperación"}</p>
                  <p className="text-sm text-rec-text-muted">Docente: {item.teacher ? `${item.teacher.nombres} ${item.teacher.apellidos}` : "No disponible"}</p>
                  <p className="mt-1 text-xs text-rec-text-muted">Solicitud: {dateLabel(item.requestedAt)}</p>
                </div>
                <div className="min-w-0 break-words text-sm sm:text-right">
                  <p className="font-semibold">{statusLabels[item.status]}</p>
                  <p>Nota final: {item.finalScore ?? "Sin registrar"}</p>
                  <p className="text-xs text-rec-text-muted">Respuesta: {dateLabel(item.respondedAt)}</p>
                  {item.teacherComment && <p className="mt-1 text-rec-text-muted">{item.teacherComment}</p>}
                </div>
              </li>
            ))}
          </ul>
          {current.meta.totalPages > 1 && <nav aria-label="Páginas del historial" className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className={buttonClass} disabled={page <= 1} onClick={() => setPage(n => n - 1)}>Anterior</button>
            <button type="button" className={buttonClass} disabled={page >= current.meta.totalPages} onClick={() => setPage(n => n + 1)}>Siguiente</button>
          </nav>}
        </>
      )}
    </section>
  );
}
