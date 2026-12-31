"use client";

import Link from "next/link";
import RecoveryHistory from "@/components/RecoveryHistory";
import { useEffect, useState } from "react";
import { useRecoveryWindow } from "@/hooks/useRecoveryWindow";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "N/D";
  return new Date(iso).toLocaleString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "N/D";
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((ms % 3600000) / 60000);
  return `${hours}h ${mins}m`;
}

function MiniCountdown({ targetIso, label }: { targetIso: string; label: string }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const remaining = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  if (remaining === 0) return null;
  return (
    <div className="mt-3 rounded-lg border border-current/20 bg-current/5 px-3 py-2 text-xs">
      <span className="font-medium opacity-70">{label}: </span>
      <span className="font-bold tabular-nums">
        {days > 0 ? `${days}d ` : ""}
        {pad(hours)}:{pad(minutes)}:{pad(seconds)}
      </span>
    </div>
  );
}

export default function SecretariaRecuperacionesPage() {
  const { config, periodLoading: loading, periodActive, periodError, nowMs, retryPeriod } = useRecoveryWindow();

  const now = nowMs;
  const hasDateWindow =
    config != null && config.startAt != null && config.endAt != null;

  const startMs =
    config != null && config.startAt != null
      ? new Date(config.startAt).getTime()
      : NaN;
  const endMs =
    config != null && config.endAt != null
      ? new Date(config.endAt).getTime()
      : NaN;

  const isFuture =
    hasDateWindow && !Number.isNaN(startMs) && startMs > now;
  const isPast = hasDateWindow && !Number.isNaN(endMs) && endMs < now;
  const remaining =
    hasDateWindow && !Number.isNaN(endMs)
      ? Math.max(0, endMs - now)
      : 0;
  const totalDuration =
    hasDateWindow && !Number.isNaN(startMs) && !Number.isNaN(endMs)
      ? endMs - startMs
      : 0;
  const progress =
    hasDateWindow && totalDuration > 0 && !Number.isNaN(startMs)
      ? Math.min(
          100,
          Math.max(0, ((now - startMs) / totalDuration) * 100),
        )
      : 0;

  const periodInactive = !!config && !periodActive;

  const heroStatusLabel = !config
    ? null
    : periodActive
      ? "Activo"
      : !hasDateWindow
        ? "Sin configurar"
        : isFuture
          ? "Proximo"
          : "Finalizado";

  const statusBg = periodActive
    ? "border-rec-success-border bg-rec-success-bg text-rec-success-text"
    : !hasDateWindow
      ? "border-rec-border-strong bg-rec-bg-base text-rec-text-muted"
      : isFuture
        ? "border-rec-info-border bg-rec-info-bg text-rec-info-text"
        : "border-rec-border-strong bg-rec-bg-base text-rec-text-muted";

  const barColor = periodActive
    ? remaining < 86400000
      ? "bg-rec-danger-solid"
      : remaining < 3 * 86400000
        ? "bg-rec-chart-amber"
        : "bg-rec-primary"
    : isPast
      ? "bg-rec-text-subtle"
      : "bg-[var(--rec-info-text)]";

  return (
    <section className="sec-page space-y-6">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Recuperaciones</h1>
          <p className="sec-subtitle max-w-2xl">
            {loading ? "Cargando el periodo…" : heroStatusLabel || "Administra el periodo y el horario oficial."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/secretaria/recuperaciones/pendientes"
            prefetch={false}
            className="rec-btn-primary inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold"
          >
            Ver pendientes
          </Link>
          <Link
            href="/secretaria/recuperaciones/configuracion"
            prefetch={false}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-rec-border-strong px-4 text-sm font-semibold"
          >
            Configurar periodo
          </Link>
        </div>
      </header>

      {!loading && periodInactive && (
        <div
          role="status"
          className="rounded-xl border border-rec-warning-border bg-rec-warning-bg px-4 py-3 text-sm text-rec-warning-text"
        >
          <p className="font-semibold">No hay período de recuperaciones activo</p>
          <p className="mt-1 text-xs opacity-90">
            Puedes definir fechas desde{" "}
            <Link
              href="/secretaria/recuperaciones/configuracion"
              className="font-medium underline underline-offset-2"
            >
              Configuración
            </Link>
            .
          </p>
        </div>
      )}

      {periodError && <div role="alert" className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text">
        No se pudo consultar el periodo. <button type="button" className="min-h-11 font-semibold underline" onClick={retryPeriod}>Reintentar periodo</button>
      </div>}
      {loading && (
        <div className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-5">
          <p className="text-sm text-rec-text-subtle">Cargando estado del periodo...</p>
        </div>
      )}

      {!loading && config && (
        <div className={`rounded-xl border-2 p-5 ${statusBg}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              {periodActive
                ? "Periodo activo"
                : !hasDateWindow
                  ? "Sin periodo configurado"
                  : isFuture
                    ? "Periodo proximo"
                    : "Periodo finalizado"}
            </h2>
            <Link
              href="/secretaria/recuperaciones/configuracion"
              className="rounded-lg border border-current/30 bg-rec-bg-elevated/70 px-3 py-1 text-xs font-medium hover:bg-rec-bg-elevated transition"
            >
              Gestionar
            </Link>
          </div>

          <div className="flex flex-wrap gap-6 text-sm">
            <div>
              <p className="text-xs opacity-60">Inicio</p>
              <p className="font-medium">{fmtDateTime(config.startAt)}</p>
            </div>
            <div>
              <p className="text-xs opacity-60">Fin</p>
              <p className="font-medium">{fmtDateTime(config.endAt)}</p>
            </div>
            <div>
              <p className="text-xs opacity-60">Duracion total</p>
              <p className="font-medium">{fmtDuration(totalDuration)}</p>
            </div>
            {periodActive && (
              <div>
                <p className="text-xs opacity-60">Restante</p>
                <p className={`font-semibold ${remaining < 86400000 ? "text-rec-danger-text" : remaining < 3 * 86400000 ? "text-rec-warning-text" : ""}`}>
                  {fmtDuration(remaining)}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs opacity-50">
              <span>{Math.round(progress)}% completado</span>
              <span>
                {periodActive
                  ? `${Math.round(100 - progress)}% restante`
                  : isPast
                    ? "Finalizado"
                    : "Sin iniciar"}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-black/10">
              <div
                className={`h-full rounded-full transition-all duration-1000 ${barColor}`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {periodActive && remaining > 0 && config.endAt != null && (
            <MiniCountdown targetIso={config.endAt} label="Cierra en" />
          )}
          {isFuture && config.startAt != null && (
            <MiniCountdown targetIso={config.startAt} label="Abre en" />
          )}
          {isPast && (
            <p className="mt-3 text-xs opacity-60">
              Finalizo el {fmtDateTime(config.endAt)}. Ve a Configuracion para abrir un nuevo periodo.
            </p>
          )}

          {periodActive && remaining < 86400000 && remaining > 0 && (
            <div className="mt-3 rounded-lg border border-rec-danger-border bg-rec-danger-bg px-3 py-2 text-xs font-semibold text-rec-danger-text">
              El periodo cierra en menos de 24 horas. Considera extenderlo si es necesario.
            </div>
          )}
          {periodActive && remaining >= 86400000 && remaining < 3 * 86400000 && (
            <div className="mt-3 rounded-lg border border-rec-warning-border bg-rec-warning-bg px-3 py-2 text-xs text-rec-warning-text">
              El periodo cierra en menos de 3 dias.
            </div>
          )}
        </div>
      )}

      <nav aria-label="Operaciones de recuperación">
        <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
          <li>
            <Link href="/secretaria/recuperaciones/configuracion" prefetch={false} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
              <span className="font-medium text-rec-text-primary">Configurar periodo</span>
              <span className="text-xs text-rec-text-muted">{!loading && config ? (periodActive ? "Activo" : "Inactivo") : "Fechas"}</span>
            </Link>
          </li>
          <li>
            <Link href="/secretaria/recuperaciones/horario" prefetch={false} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
              <span className="font-medium text-rec-text-primary">Horario oficial</span>
              <span className="text-xs text-rec-text-muted">Archivo para docentes y estudiantes</span>
            </Link>
          </li>
        </ul>
      </nav>
      <RecoveryHistory />
    </section>
  );
}
