"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { academicApi } from "@/lib/academicApi";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import {
  useDashboardClock,
  useDashboardSchedule,
  useDashboardSummaries,
} from "@/hooks/useDashboardData";
import {
  DashboardFailure,
  DashboardRecoverySection,
  DashboardScheduleSections,
  dashboardPendingText,
} from "@/components/dashboard/DashboardSections";
import DocenteGuideBarPreferenceCard from "@/components/docente/DocenteGuideBarPreferenceCard";

export default function DocentePanel() {
  const { user } = useAuth();
  const userId = Number(user?.id) || null;
  const { materials, recovery } = useDashboardSummaries("teacher", userId);
  const load = useCallback(
    (signal: AbortSignal) =>
      academicApi.listTeacherAssignments(userId!, signal),
    [userId],
  );
  const assignments = useKeyedQuery(userId ? String(userId) : null, load);
  const groupNames = useMemo(
    () =>
      new Map(
        (assignments.data ?? []).map((a) => [a.group.id, a.group.nombre]),
      ),
    [assignments.data],
  );
  const teacherPairs = useMemo(
    () =>
      new Set(
        (assignments.data ?? []).map((a) => `${a.group.id}:${a.subject.id}`),
      ),
    [assignments.data],
  );
  const groupIds = assignments.data === null ? null : [...groupNames.keys()];
  const schedule = useDashboardSchedule(userId, groupIds);
  const now = useDashboardClock();
  const countBlocks = schedule.data?.entries.filter(
    (entry) =>
      entry.subjectId == null ||
      teacherPairs.has(`${entry.groupId}:${entry.subjectId}`),
  ).length;
  const summary = [
    assignments.data !== null
      ? `${assignments.data.length} asignaciones`
      : assignments.error
        ? "Asignaciones no disponibles"
        : "Consultando asignaciones…",
    materials.data
      ? `${materials.data.materialsTotal} materiales · ${materials.data.syllabiTotal} temarios`
      : materials.error
        ? "Materiales y temarios no disponibles"
        : "Consultando publicaciones…",
    countBlocks !== undefined
      ? `${countBlocks} bloques de horario`
      : assignments.data?.length === 0
        ? "0 bloques de horario"
        : schedule.error || assignments.error
          ? "Horario no disponible"
          : "Consultando horario…",
  ].join(" · ");
  return (
    <div className="space-y-6">
      <section
        id="tour-docente-hero"
        className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            Mi jornada
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary sm:text-3xl">
            {user?.name || "Docente"}
          </h1>
          <p
            id="resumen-periodo"
            className="mt-2 max-w-2xl text-sm text-rec-text-secondary"
          >
            {summary}
          </p>
          {materials.error && (
            <div className="mt-2">
              <DashboardFailure
                message="No se pudieron consultar tus publicaciones."
                retry={materials.reload}
                label="Reintentar publicaciones"
              />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <Link
            id="btn-nueva-nota"
            href="/docente/gestion-academica"
            prefetch={false}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary"
          >
            Registrar notas
          </Link>
          <p
            id="tour-docente-pulso"
            className="text-sm text-rec-text-secondary"
          >
            {dashboardPendingText("teacher", recovery)}
          </p>
        </div>
      </section>
      <DashboardScheduleSections
        todayId="tour-actividad-semanal"
        eventsId="tour-docente-agenda"
        href="/docente/horarios"
        query={schedule}
        contextReady={assignments.data !== null}
        contextError={assignments.error}
        retryContext={assignments.reload}
        now={now}
        groupNames={groupNames}
        teacherPairs={teacherPairs}
      >
        <section id="tabla-grupos" className="space-y-3">
          <h2 className="text-sm font-semibold text-rec-text-primary">
            Asignaciones
          </h2>
          {assignments.error ? (
            <DashboardFailure
              message="No se pudieron consultar tus asignaciones."
              retry={assignments.reload}
              label="Reintentar asignaciones"
            />
          ) : assignments.data === null ? (
            <p role="status" className="text-sm text-rec-text-muted">
              Cargando asignaciones…
            </p>
          ) : assignments.data.length === 0 ? (
            <p className="text-sm text-rec-text-muted">
              Cuando Secretaría te asigne grupos, aparecerán aquí.
            </p>
          ) : (
            <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
              {assignments.data.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-rec-text-primary">
                      {a.subject.nombre}
                    </p>
                    <p className="text-xs text-rec-text-muted">
                      {a.group.nombre} · {a.group.grade?.nombre || "Sin grado"}
                    </p>
                  </div>
                  <div className="flex gap-3 text-sm font-semibold">
                    <Link
                      href={`/docente/gestion-academica?groupId=${a.group.id}&subjectId=${a.subject.id}`}
                      aria-label={`Notas de ${a.subject.nombre} · ${a.group.nombre}`}
                      prefetch={false}
                      className="text-rec-primary"
                    >
                      Notas
                    </Link>
                    <Link
                      href="/docente/materiales"
                      prefetch={false}
                      className="text-rec-text-secondary"
                    >
                      Materiales
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <DashboardRecoverySection
          id="tour-docente-indicadores"
          role="teacher"
          query={recovery}
          now={now}
        />
      </DashboardScheduleSections>
      <nav
        id="tour-docente-acciones"
        className="grid gap-2 sm:grid-cols-2"
        aria-label="Accesos docentes"
      >
        <Link
          href="/docente/materiales/crear"
          prefetch={false}
          className="min-h-11 rounded-lg border border-rec-border-default px-3 py-2 text-sm font-medium text-rec-text-primary"
        >
          Crear material
        </Link>
        <Link
          href="/docente/temarios"
          prefetch={false}
          className="min-h-11 rounded-lg border border-rec-border-default px-3 py-2 text-sm font-medium text-rec-text-primary"
        >
          Temarios
        </Link>
      </nav>
      <DocenteGuideBarPreferenceCard />
    </div>
  );
}
