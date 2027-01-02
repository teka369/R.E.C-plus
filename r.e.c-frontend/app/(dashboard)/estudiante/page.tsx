"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import EstudianteGuideBarPreferenceCard from "@/components/estudiante/EstudianteGuideBarPreferenceCard";
import { useAuth } from "@/hooks/useAuth";
import { performanceApi } from "@/lib/performanceApi";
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

export default function EstudiantePanel() {
  const { user } = useAuth();
  const userId = Number(user?.id) || null;
  const { materials, recovery } = useDashboardSummaries("student", userId);
  const loadAcademic = useCallback(
    (signal: AbortSignal) => performanceApi.getStudentAcademic(userId!, signal),
    [userId],
  );
  const academic = useKeyedQuery(userId ? String(userId) : null, loadAcademic);
  const group = materials.data?.studentGroup;
  const groupLabel = materials.data
    ? group
      ? group.gradeName + " · " + group.groupName
      : "Sin grupo asignado"
    : materials.error
      ? "Grupo no disponible"
      : "Consultando tu grupo…";
  const schedule = useDashboardSchedule(
    userId,
    materials.data === null ? null : group ? [group.groupId] : [],
  );
  const now = useDashboardClock();
  const countsBySubject = useMemo(
    () =>
      new Map(
        (materials.data?.bySubject ?? []).map((item) => [item.subjectId, item]),
      ),
    [materials.data],
  );
  const records = useMemo(
    () =>
      new Map(
        (academic.data?.records ?? []).map((record) => [
          record.subjectId,
          record,
        ]),
      ),
    [academic.data],
  );
  const average = academic.data?.summary?.promedioGeneral;
  const absences = academic.data?.summary?.totalInasistencias;
  return (
    <div className="space-y-6">
      <section
        id="tour-est-hero"
        className="flex flex-col gap-3 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            Mi aprendizaje
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary sm:text-3xl">
            Hola, {user?.name || "Estudiante"}
          </h1>
          <p className="mt-2 text-sm text-rec-text-secondary">{groupLabel}</p>
        </div>
        <div id="tour-est-metricas" className="text-sm text-rec-text-secondary">
          <p>
            Promedio{" "}
            <span className="font-semibold text-rec-text-primary">
              {academic.error
                ? "no disponible"
                : academic.data === null
                  ? "consultando…"
                  : academic.data.gradingPolicyStatus === "UNVERIFIED"
                    ? "pendiente de revisión"
                    : average == null
                      ? "sin registro"
                      : average.toFixed(1)}
            </span>
          </p>
          <p className="mt-1">
            {materials.data
              ? `${group?.subjects.length ?? 0} materias`
              : materials.error
                ? "Materias no disponibles"
                : "Consultando materias…"}{" "}
            · {dashboardPendingText("student", recovery)} ·{" "}
            {academic.data
              ? absences == null
                ? "inasistencias sin registro"
                : `${absences} inasistencias`
              : academic.error
                ? "Inasistencias no disponibles"
                : "Consultando asistencia…"}
          </p>
          {academic.error && (
            <div className="mt-2">
              <DashboardFailure
                message="No se pudo consultar tu registro académico."
                retry={academic.reload}
                label="Reintentar notas y asistencia"
              />
            </div>
          )}
        </div>
      </section>
      <DashboardScheduleSections
        todayId="tour-est-actividad-semanal"
        eventsId="tour-est-agenda"
        href="/estudiante/horario"
        query={schedule}
        contextReady={materials.data !== null}
        contextError={materials.error}
        retryContext={materials.reload}
        now={now}
      >
        <section id="tour-est-progreso-materias" className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-sm font-semibold text-rec-text-primary">
              Materiales y temarios
            </h2>
            <span className="text-xs text-rec-text-muted">
              {group?.groupName || ""}
            </span>
          </div>
          {materials.error ? (
            <DashboardFailure
              message="No se pudieron consultar tu grupo y materiales."
              retry={materials.reload}
              label="Reintentar materias"
            />
          ) : materials.data === null ? (
            <p role="status" className="text-sm text-rec-text-muted">
              Cargando tus materias…
            </p>
          ) : !group?.subjects.length ? (
            <p className="text-sm text-rec-text-muted">
              Cuando tengas materias asignadas, podrás abrir materiales y
              temarios desde aquí.
            </p>
          ) : (
            <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
              {group.subjects.map((subject) => {
                const count = countsBySubject.get(subject.id);
                const academicRecord = records.get(subject.id);
                const promedio = academicRecord?.notaFinal ?? academicRecord?.promedioMateria ?? null;
                return (
                  <li
                    key={subject.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium text-rec-text-primary">
                        {subject.nombre}
                      </p>
                      <p className="text-xs text-rec-text-muted">
                        {count?.materials ?? 0} materiales ·{" "}
                        {count?.syllabi ?? 0} temarios de tu grupo
                        {promedio !== null
                          ? " · " + (academicRecord?.notaFinal != null ? "definitiva " : "promedio ") + promedio.toFixed(2)
                          : ""}
                      </p>
                    </div>
                    <div className="flex gap-3 text-sm font-semibold">
                      <Link
                        href={`/estudiante/materiales?materia=${subject.id}`}
                        prefetch={false}
                        className="text-rec-primary"
                      >
                        Materiales
                      </Link>
                      <Link
                        href={`/estudiante/temarios?materia=${subject.id}`}
                        prefetch={false}
                        className="text-rec-text-secondary"
                      >
                        Temarios
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <DashboardRecoverySection
          id="tour-est-radar"
          role="student"
          query={recovery}
          now={now}
        />
      </DashboardScheduleSections>
      <nav
        id="tour-est-acciones"
        className="grid gap-2 sm:grid-cols-2"
        aria-label="Accesos de estudiante"
      >
        <Link
          href="/estudiante/gestion-academica"
          prefetch={false}
          className="min-h-11 rounded-lg bg-rec-primary px-3 py-2 text-sm font-medium text-rec-text-on-primary"
        >
          Ver mis notas
        </Link>
        <Link
          href="/estudiante/materiales"
          prefetch={false}
          className="min-h-11 rounded-lg border border-rec-border-default px-3 py-2 text-sm font-medium text-rec-text-primary"
        >
          Todos los materiales
        </Link>
      </nav>
      <EstudianteGuideBarPreferenceCard />
    </div>
  );
}
