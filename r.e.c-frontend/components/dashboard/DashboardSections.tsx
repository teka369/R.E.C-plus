"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { RecoveryDashboardSummary } from "@/lib/recoveryApi";
import type { ScheduleEntry, ScheduleEvent } from "@/lib/scheduleApi";

type QueryView<T> = {
  data: T | null;
  loading: boolean;
  error: boolean;
  reload: () => void;
};
type ScheduleData = { entries: ScheduleEntry[]; events: ScheduleEvent[] };

export function DashboardFailure({
  message,
  retry,
  label,
}: {
  message: string;
  retry: () => void;
  label: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-lg border border-rec-danger-border bg-rec-danger-bg px-3 py-3 text-sm text-rec-danger-text sm:flex-row sm:items-center sm:justify-between"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={retry}
        className="min-h-11 shrink-0 rounded-md px-3 font-semibold underline"
      >
        {label}
      </button>
    </div>
  );
}
export function dashboardPendingText(
  role: "teacher" | "student",
  query: QueryView<RecoveryDashboardSummary>,
) {
  if (query.error) return "Recuperaciones no disponibles";
  if (!query.data) return "Consultando recuperaciones…";
  return role === "teacher"
    ? `${query.data.currentPending} ${query.data.currentPending === 1 ? "solicitud pendiente" : "solicitudes pendientes"} vigente${query.data.currentPending === 1 ? "" : "s"}`
    : `${query.data.currentPending} ${query.data.currentPending === 1 ? "recuperación pendiente" : "recuperaciones pendientes"} vigente${query.data.currentPending === 1 ? "" : "s"}`;
}
const DATE_FORMAT = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeZone: "America/Bogota",
});
const EVENT_FORMAT = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Bogota",
});
const DAY_FORMAT = new Intl.DateTimeFormat("es-CO", {
  weekday: "long",
  timeZone: "America/Bogota",
});
const DAY_NO = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "America/Bogota",
});
const dayNumber: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};
const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function DashboardRecoverySection({
  id,
  role,
  query,
  now,
}: {
  id: string;
  role: "teacher" | "student";
  query: QueryView<RecoveryDashboardSummary>;
  now: number | null;
}) {
  const summary = query.data;
  const status = summary?.history.statusBreakdown;
  const active =
    summary?.window.startAt && summary.window.endAt && now !== null
      ? now >= Date.parse(summary.window.startAt) &&
        now <= Date.parse(summary.window.endAt)
      : summary?.window.active;
  return (
    <section
      id={id}
      aria-label="Resumen de recuperaciones"
      className="space-y-3"
    >
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">
          Recuperaciones
        </h2>
        <Link
          href={
            role === "teacher"
              ? "/docente/recuperaciones"
              : "/estudiante/recuperaciones"
          }
          prefetch={false}
          className="text-sm font-semibold text-rec-primary"
        >
          {role === "teacher" ? "Gestionar" : "Ver seguimiento"}
        </Link>
      </div>
      {query.error ? (
        <DashboardFailure
          message="No se pudieron consultar las recuperaciones."
          retry={query.reload}
          label="Reintentar recuperaciones"
        />
      ) : !summary ? (
        <p role="status" className="text-sm text-rec-text-muted">
          Consultando recuperaciones…
        </p>
      ) : (
        <>
          <div className="space-y-1 text-sm text-rec-text-secondary">
            <p className="font-semibold">{dashboardPendingText(role, query)}</p>
            {summary.historicalPending > 0 && (
              <p>
                {summary.historicalPending}{" "}
                {summary.historicalPending === 1
                  ? "pendiente anterior sin asignación o matrícula vigente"
                  : "pendientes anteriores sin asignación o matrícula vigente"}
                . Consúltalos con Secretaría.
              </p>
            )}
            <p className="text-xs text-rec-text-muted">
              Historial completo: {status?.PENDING ?? 0} pendientes ·{" "}
              {status?.APPROVED ?? 0} aprobadas · {status?.COMPLETED ?? 0}{" "}
              completadas · {status?.REJECTED ?? 0} rechazadas.
            </p>
            {!active && (
              <p className="text-xs text-rec-warning-text">
                {summary.window.academicPeriodId === null
                  ? "No hay período académico activo."
                  : "La ventana de recuperación está cerrada."}{" "}
                El historial sigue disponible.
              </p>
            )}
          </div>
          {summary.pendingPreview.length === 0 ? (
            <p className="text-sm text-rec-text-muted">
              No hay solicitudes pendientes con asignación vigente.
            </p>
          ) : (
            <>
              <p className="text-xs font-medium text-rec-text-muted">
                {summary.currentPending > summary.pendingPreview.length
                  ? "Las 4 solicitudes vigentes que más tiempo llevan esperando"
                  : "Solicitudes vigentes pendientes"}
                :
              </p>
              <ul
                className="divide-y divide-rec-border-default border-y border-rec-border-default"
                aria-label="Pendientes vigentes"
              >
                {summary.pendingPreview.map((item) => (
                  <li key={item.id} className="py-3 text-sm">
                    <p className="font-medium text-rec-text-primary">
                      {item.subjectName} · {item.groupName}
                    </p>
                    {role === "teacher" && item.studentName && (
                      <p className="text-xs text-rec-text-secondary">
                        {item.studentName}
                      </p>
                    )}
                    <p className="text-xs text-rec-text-muted">
                      Solicitada{" "}
                      {DATE_FORMAT.format(new Date(item.requestedAt))}
                      {item.dueDate
                        ? ` · vence ${DATE_FORMAT.format(new Date(item.dueDate))}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

export function DashboardScheduleSections({
  todayId,
  eventsId,
  href,
  query,
  contextReady,
  contextError,
  retryContext,
  now,
  groupNames,
  teacherPairs,
  children,
}: {
  todayId: string;
  eventsId: string;
  href: string;
  query: QueryView<ScheduleData>;
  contextReady: boolean;
  contextError: boolean;
  retryContext: () => void;
  now: number | null;
  groupNames?: Map<number, string>;
  teacherPairs?: Set<string>;
  children?: ReactNode;
}) {
  const label = now === null ? "hoy" : DAY_FORMAT.format(new Date(now));
  const day = now === null ? null : dayNumber[DAY_NO.format(new Date(now))];
  const entries = (query.data?.entries ?? []).filter(
    (e) =>
      !teacherPairs ||
      e.subjectId == null ||
      teacherPairs.has(`${e.groupId}:${e.subjectId}`),
  );
  const today = entries
    .filter((e) => e.dayOfWeek === day)
    .sort((a, b) => a.startMinutes - b.startMinutes || a.id - b.id)
    .slice(0, 4);
  const events = (query.data?.events ?? [])
    .filter((e) => now !== null && Date.parse(e.startAt) >= now)
    .sort(
      (a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.id - b.id,
    )
    .slice(0, 5);
  const failure = contextError || query.error;
  const loading = !contextReady || query.loading || now === null;
  const state = (empty: ReactNode, content: ReactNode) =>
    failure ? (
      <p className="text-sm text-rec-text-muted">Agenda no disponible.</p>
    ) : loading ? (
      <p role="status" className="text-sm text-rec-text-muted">
        Consultando agenda…
      </p>
    ) : (
      content || empty
    );
  return (
    <>
      <section id={todayId} className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-rec-text-primary">
            {teacherPairs ? "Hoy en mis materias" : "Hoy en el horario"}
          </h2>
          <Link
            href={href}
            prefetch={false}
            className="text-sm font-semibold text-rec-primary"
          >
            Ver horario
          </Link>
        </div>
        {failure ? (
          <DashboardFailure
            message={
              contextError
                ? "No se pudo consultar tu grupo o asignaciones."
                : "No se pudo consultar el horario completo."
            }
            retry={contextError ? retryContext : query.reload}
            label="Reintentar horario"
          />
        ) : (
          state(
            <p className="text-sm text-rec-text-muted">
              No hay bloques cargados para {label}.
            </p>,
            today.length > 0 ? (
              <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
                {today.map((e) => (
                  <li
                    key={e.id}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-rec-text-primary">
                        {e.title || "Bloque"}
                      </p>
                      {groupNames?.has(e.groupId) && (
                        <p className="text-xs text-rec-text-muted">
                          {groupNames.get(e.groupId)}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-rec-text-muted">
                      {clock(e.startMinutes)}–{clock(e.endMinutes)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null,
          )
        )}
      </section>
      {children}
      <section id={eventsId} className="space-y-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">
          Próximos eventos (30 días)
        </h2>
        {state(
          <p className="text-sm text-rec-text-muted">
            No hay eventos próximos en tus grupos.
          </p>,
          events.length > 0 ? (
            <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
              {events.map((e) => (
                <li key={e.id} className="py-3 text-sm">
                  <p className="font-medium text-rec-text-primary">{e.title}</p>
                  <p className="text-xs text-rec-text-muted">
                    {EVENT_FORMAT.format(new Date(e.startAt))}
                    {groupNames?.has(e.groupId)
                      ? ` · ${groupNames.get(e.groupId)}`
                      : ""}
                    {e.location ? ` · ${e.location}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : null,
        )}
      </section>
    </>
  );
}
