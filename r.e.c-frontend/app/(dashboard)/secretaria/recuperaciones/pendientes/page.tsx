"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  recoveryApi, type PendingBand, type PendingInbox,
  type PendingRequest, type PendingSearch, type RecoveryRequestType,
} from "@/lib/recoveryApi";

const initial: PendingSearch = { page: 1, limit: 10 };
const field = "placeholder:text-rec-text-secondary mt-1 min-h-11 w-full min-w-0 border px-3 text-sm font-normal";
const button = "min-h-[44px] border border-rec-border-strong bg-rec-bg-elevated px-4 text-sm disabled:opacity-50";
const date = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
});
const dates = {
  BEFORE: "Antes del período activo",
  WITHIN: "Durante el período activo",
  AFTER: "Después del período activo",
  UNKNOWN: "Sin período activo",
};

function waiting(start: string, checked: string) {
  const minutes = Math.floor((Date.parse(checked) - Date.parse(start)) / 60000);
  if (minutes < 0) return "Revisar fecha";
  if (minutes < 1) return "Menos de 1 min en espera";
  if (minutes < 60) return minutes + " min en espera";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + " h en espera";
  const days = Math.floor(hours / 24);
  return days + (days === 1 ? " día" : " días") + " en espera";
}

function RequestRow({ item, checked }: { item: PendingRequest; checked: string }) {
  return (
    <li className="grid gap-x-4 gap-y-2 px-4 py-4 text-sm [overflow-wrap:anywhere] md:grid-cols-[1.1fr_1fr_1fr] sm:px-5">
      <div className="min-w-0">
        <h3 className="text-base font-semibold">{item.student.nombres} {item.student.apellidos}</h3>
        <p>{item.group.grade.nombre} · {item.group.nombre}</p>
        <p className="mt-1 text-xs text-rec-text-secondary">
          {item.type === "RECOVERY" ? "Recuperación" : "Refuerzo"} #{item.id}
        </p>
      </div>
      <div className="min-w-0">
        <p className="font-semibold">{item.subject.nombre}</p>
        <p>Docente registrado · {item.teacher.nombres} {item.teacher.apellidos}</p>
        {item.band !== "UNKNOWN" && (
          <p className={item.currentAssignment ? "mt-1 text-xs text-rec-text-secondary" : "mt-1 text-xs font-semibold text-rec-warning-text"}>
            {item.currentAssignment ? "Vínculo académico vigente" : "Revisar matrícula o asignación"}
          </p>
        )}
      </div>
      <div className="min-w-0 md:text-right">
        <p className="mb-1 inline-flex rounded-md bg-rec-bg-muted px-2 py-1 font-semibold tabular-nums">{waiting(item.requestedAt, checked)}</p>
        <time className="block" dateTime={item.requestedAt}>{date.format(new Date(item.requestedAt))}</time>
        <p className="mt-1 text-xs text-rec-text-secondary">{dates[item.band]}</p>
      </div>
      <details className="md:col-span-3">
        <summary className="min-h-11 w-fit cursor-pointer py-3 font-semibold text-rec-text-secondary">Motivo de la solicitud</summary>
        <p className="whitespace-pre-wrap rounded-lg bg-rec-bg-muted p-3">{item.reason}</p>
      </details>
    </li>
  );
}

export default function PendingRecoveriesPage() {
  const [query, setQuery] = useState(initial);
  const [result, setResult] = useState<{ query: PendingSearch; value: PendingInbox | null } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const sameQuery = result !== null && result.query === query;
  const inbox = sameQuery ? result.value : null;
  const filtered = !!(query.q?.trim() || query.type || query.band);
  const tooManyWords = (query.q?.trim().split(/\s+/).length ?? 0) > 6;

  useEffect(() => {
    if (tooManyWords) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      recoveryApi.searchPending({ ...query, q: query.q?.trim() || undefined }, signal)
        .then(value => {
          if (!signal.aborted) setResult({ query, value });
        }).catch(() => {
          if (!signal.aborted) setResult({ query, value: null });
        });
    }, query.q ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, tooManyWords]);

  function changePage(page: number) {
    heading.current?.focus();
    setQuery({ ...query, page });
  }

  return (
    <section className="sec-page space-y-5 text-rec-text-primary">
      <header>
        <Link href="/secretaria/recuperaciones" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          Volver a Recuperaciones
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="sec-title">Solicitudes pendientes</h1>
          <button type="button" className={button} disabled={!sameQuery || tooManyWords}
            onClick={() => setQuery({ ...query })}>Actualizar</button>
        </div>
        <p className="mt-1 text-sm text-rec-text-secondary">Todos los grupos del colegio, con las solicitudes más antiguas primero. Solo consulta.</p>
      </header>

      <div role="search" aria-label="Filtrar pendientes" className="grid gap-3 rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1.4fr_auto] lg:items-end">
        <label className="min-w-0 text-sm font-medium sm:col-span-2 lg:col-span-1">
          Buscar
          <input className={field} type="search" autoComplete="off" maxLength={80}
            placeholder="Estudiante, docente, grupo o materia"
            aria-invalid={tooManyWords} aria-describedby={tooManyWords ? "query-error" : undefined}
            value={query.q ?? ""}
            onChange={e => setQuery({ ...query, q: e.target.value, page: 1 })} />
        </label>
        <label className="min-w-0 text-sm font-medium">
          Tipo
          <select className={field} value={query.type ?? ""}
            onChange={e => setQuery({ ...query, type: (e.target.value || undefined) as RecoveryRequestType | undefined, page: 1 })}>
            <option value="">Ambos tipos</option>
            <option value="RECOVERY">Recuperación</option>
            <option value="REINFORCEMENT">Refuerzo</option>
          </select>
        </label>
        <label className="min-w-0 text-sm font-medium">
          Fecha de solicitud
          <select className={field} value={query.band ?? ""}
            onChange={e => setQuery({ ...query, band: (e.target.value || undefined) as PendingBand | undefined, page: 1 })}>
            <option value="">Todas las fechas</option>
            <option value="WITHIN">{dates.WITHIN}</option>
            <option value="BEFORE">{dates.BEFORE}</option>
            <option value="AFTER">{dates.AFTER}</option>
          </select>
        </label>
        <button type="button" className={button} disabled={!filtered && !query.q} onClick={() => setQuery({ ...initial })}>
          Limpiar filtros
        </button>
      </div>

      <section aria-labelledby="pending-results" className="rounded-xl border border-rec-border-default bg-rec-bg-elevated">
        <div className="space-y-1 border-b border-rec-border-default p-4 sm:px-5">
          <h2 id="pending-results" ref={heading} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold">
            {filtered ? "Resultados de la búsqueda" : "Sin responder"}
          </h2>
          <p role="status" className="text-sm font-medium">
            {tooManyWords ? null : inbox
              ? inbox.meta.total + (inbox.meta.total === 1 ? " solicitud" : " solicitudes") +
                (inbox.meta.totalPages > 1 ? " · página " + inbox.meta.page + " de " + inbox.meta.totalPages : "")
              : !sameQuery ? "Consultando pendientes…" : null}
          </p>
          {inbox && (
            <p className="text-xs text-rec-text-secondary [overflow-wrap:anywhere]">
              {inbox.period
                ? "Las fechas se comparan con el período activo «" + inbox.period.nombre + "». El vínculo refleja la matrícula y la asignación actuales."
                : "Sin período académico activo. Elige todas las fechas para consultar el historial pendiente."}
              {" "}Consulta del {date.format(new Date(inbox.checkedAt))} (Bogotá).
            </p>
          )}
        </div>
        {tooManyWords && <p id="query-error" role="alert" className="p-4 text-sm text-rec-danger-text">Usa hasta seis palabras para buscar.</p>}
        {sameQuery && !inbox && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            No se pudieron consultar los pendientes.
            <button type="button" className={button} onClick={() => setQuery({ ...query })}>Reintentar</button>
          </div>
        )}
        {inbox && (inbox.meta.total === 0 ? (
          <p className="px-4 py-8 text-center text-sm">
            {filtered ? "No hay coincidencias con estos filtros." : "No hay solicitudes pendientes en el colegio."}
          </p>
        ) : (
          <ul className="divide-y divide-rec-border-default">
            {inbox.data.map(item => <RequestRow key={item.id} item={item} checked={inbox.checkedAt} />)}
          </ul>
        ))}
        {inbox && inbox.meta.totalPages > 1 && (
          <nav aria-label="Páginas de pendientes" className="flex flex-wrap items-center justify-between gap-2 border-t border-rec-border-default p-4">
            <button type="button" className={button} disabled={inbox.meta.page === 1}
              onClick={() => changePage(inbox.meta.page - 1)}>Anterior</button>
            <button type="button" className={button} disabled={inbox.meta.page >= inbox.meta.totalPages}
              onClick={() => changePage(inbox.meta.page + 1)}>Siguiente</button>
          </nav>
        )}
      </section>
    </section>
  );
}
