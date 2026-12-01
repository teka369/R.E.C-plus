"use client";
import React, { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { academicApi, type TeacherAssignment } from "@/lib/academicApi";
import { materialsApi, type StudyMaterial, type Syllabus } from "@/lib/materialsApi";
import { recoveryApi, type RecoveryRequest } from "@/lib/recoveryApi";
import { scheduleApi, type ScheduleEntry, type ScheduleEvent } from "@/lib/scheduleApi";
import {
  FiActivity,
  FiBook,
  FiChevronDown,
  FiClock,
  FiFileText,
  FiLayers,
  FiMessageSquare,
  FiTrendingUp,
} from "react-icons/fi";
import Link from "next/link";
import { getErrorMessage } from "@/lib/errors";
import DocenteGuideBarPreferenceCard from "@/components/docente/DocenteGuideBarPreferenceCard";

type AssignmentInsight = {
  id: number;
  groupName: string;
  gradeName: string;
  subjectName: string;
  groupId: number;
  subjectId: number;
  materials: number;
  syllabi: number;
  temarioActivo: boolean;
  hasMaterial: boolean;
  coverage: number;
};

type WeeklyTrendPoint = {
  label: string;
  publicaciones: number;
  recuperaciones: number;
};

const DOCENTE_WEEKLY_TREND_STORAGE_KEY = "dashboard.docente.weeklyTrend.open";

function startOfWeek(date: Date): Date {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = (day + 6) % 7;
  copy.setDate(copy.getDate() - diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function buildWeekSlots(weeks: number): Date[] {
  const currentWeek = startOfWeek(new Date());
  return Array.from({ length: weeks }, (_, idx) => {
    const slot = new Date(currentWeek);
    slot.setDate(currentWeek.getDate() - (weeks - 1 - idx) * 7);
    return slot;
  });
}

function weekLabel(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

function pointsPerWeek(isoDates: string[], weekSlots: Date[]): number[] {
  return weekSlots.map((slot) => {
    const end = new Date(slot);
    end.setDate(slot.getDate() + 7);
    return isoDates.filter((iso) => {
      const d = new Date(iso);
      return d >= slot && d < end;
    }).length;
  });
}

export default function DocentePanel() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [syllabi, setSyllabi] = useState<Syllabus[]>([]);
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRequest[]>([]);
  const [showWeeklyTrend, setShowWeeklyTrend] = useState(false);
  const [weeklyTrendReady, setWeeklyTrendReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const persisted = localStorage.getItem(DOCENTE_WEEKLY_TREND_STORAGE_KEY);
      if (persisted !== null) {
        setShowWeeklyTrend(persisted === "1");
      }
    } catch {
      // noop
    } finally {
      setWeeklyTrendReady(true);
    }
  }, []);

  useEffect(() => {
    if (!weeklyTrendReady) return;
    try {
      localStorage.setItem(DOCENTE_WEEKLY_TREND_STORAGE_KEY, showWeeklyTrend ? "1" : "0");
    } catch {
      // noop
    }
  }, [showWeeklyTrend, weeklyTrendReady]);

  useEffect(() => {
    const idNum = Number(user?.id);
    if (!idNum) return;

    const loadAssignments = async () => {
      setLoading(true);
      setError(null);
      try {
        const [teacherAssignments, allMaterials, allSyllabi] = await Promise.all([
          academicApi.listTeacherAssignments(idNum),
          materialsApi.listStudy(),
          materialsApi.listSyllabi(),
        ]);

        setAssignments(teacherAssignments);
        setMaterials(allMaterials.filter((item) => item.teacherId === idNum));
        setSyllabi(allSyllabi.filter((item) => item.teacherId === idNum));

        const groupIds = Array.from(
          new Set(teacherAssignments.map((assignment) => assignment.group.id).filter(Boolean)),
        );

        const groupSnapshots = await Promise.all(
          groupIds.map(async (groupId) => {
            const [groupEntries, groupEvents, groupRecoveries] = await Promise.all([
              scheduleApi.listEntries(groupId).catch(() => []),
              scheduleApi.listEvents(groupId).catch(() => []),
              recoveryApi.listGroupRequests(groupId).catch(() => []),
            ]);
            return { groupEntries, groupEvents, groupRecoveries };
          }),
        );

        setEntries(groupSnapshots.flatMap((snapshot) => snapshot.groupEntries));
        setEvents(groupSnapshots.flatMap((snapshot) => snapshot.groupEvents));
        setRecoveries(
          groupSnapshots
            .flatMap((snapshot) => snapshot.groupRecoveries)
            .filter((request) => request.teacherId === idNum),
        );
      } catch (error: unknown) {
        setError(getErrorMessage(error, "Error al cargar asignaciones"));
      } finally {
        setLoading(false);
      }
    };

    void loadAssignments();
  }, [user?.id]);

  const totalAsignaciones = assignments.length;
  const totalMateriales = materials.length;
  const totalTemarios = syllabi.length;
  const now = Date.now();

  const insightByAssignment: AssignmentInsight[] = assignments.filter((assignment) => assignment.group && assignment.subject).map((assignment) => {
    const groupId = assignment.group.id;
    const subjectId = assignment.subject.id;
    const perAssignmentMaterials = materials.filter(
      (item) => item.groupId === groupId && item.subjectId === subjectId,
    );
    const perAssignmentSyllabi = syllabi.filter(
      (item) => item.groupId === groupId && item.subjectId === subjectId,
    );
    const hasActiveSyllabus = perAssignmentSyllabi.some((item) => item.status === "ACTIVO");
    const hasMaterial = perAssignmentMaterials.length > 0;
    const coverage = (hasMaterial ? 50 : 0) + (hasActiveSyllabus ? 50 : 0);

    return {
      id: assignment.id,
      groupName: assignment.group.nombre,
      gradeName: assignment.group.grade?.nombre || "Sin grado",
      subjectName: assignment.subject.nombre,
      groupId,
      subjectId,
      materials: perAssignmentMaterials.length,
      syllabi: perAssignmentSyllabi.length,
      temarioActivo: hasActiveSyllabus,
      hasMaterial,
      coverage,
    };
  });

  const coveragePromedio =
    insightByAssignment.length > 0
      ? Math.round(
          insightByAssignment.reduce((total, insight) => total + insight.coverage, 0) /
            insightByAssignment.length,
        )
      : 0;

  const solicitudesPendientes = recoveries.filter((item) => item.status === "PENDING").length;
  const solicitudesCerradas = recoveries.filter((item) => item.status === "COMPLETED").length;
  const respondedRecoveries = recoveries.filter((item) => item.status !== "PENDING");
  const tasaRespuesta =
    recoveries.length > 0 ? Math.round((respondedRecoveries.length / recoveries.length) * 100) : 0;

  const eventosProximos = events
    .filter((event) => new Date(event.startAt).getTime() >= now)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 5);

  const bloquesSemanales = entries.length;
  const todayDow = new Date().getDay() === 0 ? 7 : new Date().getDay();
  const dayLabel: Record<number, string> = { 1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes", 6: "Sábado", 7: "Domingo" };
  const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const todayEntries = entries
    .filter((entry) => entry.dayOfWeek === todayDow)
    .sort((a, b) => a.startMinutes - b.startMinutes)
    .slice(0, 4);
  const pendingRecoveries = recoveries.filter((item) => item.status === "PENDING").slice(0, 4);
  const temariosActivos = syllabi.filter((item) => item.status === "ACTIVO").length;

  const weekSlots = buildWeekSlots(6);
  const publicationDates = [
    ...materials.map((item) => item.createdAt).filter((v): v is string => Boolean(v)),
    ...syllabi
      .map((item) => item.updatedAt || item.createdAt)
      .filter((v): v is string => Boolean(v)),
  ];
  const recoveryActionDates = recoveries
    .map((item) => item.respondedAt || item.requestedAt)
    .filter((v): v is string => Boolean(v));

  const publicacionesPorSemana = pointsPerWeek(publicationDates, weekSlots);
  const recuperacionesPorSemana = pointsPerWeek(recoveryActionDates, weekSlots);
  const weeklyTrend: WeeklyTrendPoint[] = weekSlots.map((slot, idx) => ({
    label: weekLabel(slot),
    publicaciones: publicacionesPorSemana[idx],
    recuperaciones: recuperacionesPorSemana[idx],
  }));

  return (
    <div className="space-y-6">
      <section id="tour-docente-hero" className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi jornada</p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary sm:text-3xl">{user?.name || "Docente"}</h1>
          <p id="resumen-periodo" className="mt-2 max-w-2xl text-sm text-rec-text-secondary">
            {totalAsignaciones} asignaciones · {totalMateriales} materiales · {totalTemarios} temarios · {bloquesSemanales} bloques de horario
          </p>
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
          <p id="tour-docente-pulso" className="text-sm text-rec-text-secondary">
            {solicitudesPendientes} solicitudes pendientes
          </p>
        </div>
      </section>

      <section id="tour-actividad-semanal" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-rec-text-primary">Hoy en el horario</h2>
          <Link href="/docente/horarios" prefetch={false} className="text-sm font-semibold text-rec-primary">Ver horario</Link>
        </div>
        {todayEntries.length === 0 ? (
          <p className="text-sm text-rec-text-muted">No hay bloques cargados para {dayLabel[todayDow] || "hoy"}.</p>
        ) : (
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
            {todayEntries.map((entry) => (
              <li key={entry.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                <span className="font-medium text-rec-text-primary">{entry.title || "Bloque"}</span>
                <span className="shrink-0 text-rec-text-muted">{clock(entry.startMinutes)}–{clock(entry.endMinutes)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="tabla-grupos" className="space-y-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">Asignaciones</h2>
        {loading && <p className="text-sm text-rec-text-muted">Cargando asignaciones…</p>}
        {error && <p className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">{error}</p>}
        {!loading && !error && insightByAssignment.length === 0 && (
          <p className="text-sm text-rec-text-muted">Cuando secretaría te asigne grupos, aparecerán aquí.</p>
        )}
        {!loading && !error && insightByAssignment.length > 0 && (
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
            {insightByAssignment.map((insight) => (
              <li key={insight.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-rec-text-primary">{insight.subjectName}</p>
                  <p className="text-xs text-rec-text-muted">{insight.groupName} · {insight.gradeName}</p>
                </div>
                <div className="flex gap-3 text-sm font-semibold">
                  <Link href="/docente/gestion-academica" prefetch={false} className="text-rec-primary">Notas</Link>
                  <Link href="/docente/materiales" prefetch={false} className="text-rec-text-secondary">Materiales</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="tour-docente-indicadores" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-rec-text-primary">Recuperaciones</h2>
          <Link href="/docente/recuperaciones" prefetch={false} className="text-sm font-semibold text-rec-primary">Gestionar</Link>
        </div>
        {pendingRecoveries.length === 0 ? (
          <p className="text-sm text-rec-text-muted">No hay solicitudes pendientes.</p>
        ) : (
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
            {pendingRecoveries.map((item) => (
              <li key={item.id} className="py-3 text-sm">
                <p className="font-medium text-rec-text-primary">{item.subject?.nombre || "Materia"} · {item.group?.nombre || `Grupo ${item.groupId}`}</p>
                <p className="text-xs text-rec-text-muted">{item.status}{item.dueDate ? ` · vence ${new Date(item.dueDate).toLocaleDateString("es-CO")}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="tour-docente-agenda" className="space-y-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">Próximos eventos</h2>
        {eventosProximos.length === 0 ? (
          <p className="text-sm text-rec-text-muted">No hay eventos próximos.</p>
        ) : (
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
            {eventosProximos.map((event) => (
              <li key={event.id} className="py-3 text-sm">
                <p className="font-medium text-rec-text-primary">{event.title}</p>
                <p className="text-xs text-rec-text-muted">{new Date(event.startAt).toLocaleString("es-CO")}{event.location ? ` · ${event.location}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <nav id="tour-docente-acciones" className="grid gap-2 sm:grid-cols-2" aria-label="Accesos docentes">
        <Link href="/docente/materiales/crear" prefetch={false} className="min-h-11 rounded-lg border border-rec-border-default px-3 py-2 text-sm font-medium text-rec-text-primary">Crear material</Link>
        <Link href="/docente/temarios" prefetch={false} className="min-h-11 rounded-lg border border-rec-border-default px-3 py-2 text-sm font-medium text-rec-text-primary">Temarios</Link>
      </nav>


            <DocenteGuideBarPreferenceCard />
    </div>
  );
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
  tone: "emerald" | "cyan" | "amber" | "rose";
}

function MetricCard({ icon, label, value, hint, tone }: MetricCardProps) {
  const colorClasses = {
    emerald: "from-rec-success-bg-muted to-rec-success-bg border-rec-success-border text-rec-success-text",
    cyan: "from-rec-info-bg-strong to-rec-info-bg border-rec-info-border text-rec-info-text",
    amber: "from-rec-warning-bg to-rec-warning-bg border-rec-warning-border text-rec-warning-text",
    rose: "from-rec-danger-bg-strong to-rec-danger-bg border-rec-danger-border text-rec-danger-text",
  };

  return (
    <div className={`rounded-2xl border bg-gradient-to-br p-4 shadow-sm ${colorClasses[tone]}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide opacity-75">{label}</p>
          <p className="mt-2 text-3xl font-black leading-none">{value}</p>
          <p className="mt-2 text-xs opacity-80">{hint}</p>
        </div>
        <div className="rounded-xl bg-rec-bg-elevated/70 p-2">{icon}</div>
      </div>
    </div>
  );
}

function ProgressBar({ value, color }: { value: number; color: "emerald" | "cyan" | "amber" | "rose" }) {
  const trackClass = {
    emerald: "bg-rec-chart-emerald",
    cyan: "bg-rec-chart-cyan",
    amber: "bg-rec-chart-amber",
    rose: "bg-rec-chart-rose",
  };

  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] font-semibold text-rec-text-subtle">
        <span>Cobertura</span>
        <span>{value}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-rec-bg-subtle">
        <div className={`h-full rounded-full transition-all ${trackClass[color]}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function RingMeter({ value, label, tone }: { value: number; label: string; tone: "emerald" | "cyan" | "amber" | "rose" }) {
  const ringColor: Record<typeof tone, string> = {
    emerald: "var(--rec-chart-emerald)",
    cyan: "var(--rec-chart-cyan)",
    amber: "var(--rec-chart-amber)",
    rose: "var(--rec-chart-rose)",
  };

  return (
    <div className="rounded-xl border border-rec-border-default bg-rec-bg-base p-3 text-center">
      <div
        className="mx-auto grid h-16 w-16 place-items-center rounded-full"
        style={{
          background: `conic-gradient(${ringColor[tone]} ${Math.max(0, Math.min(value, 100))}%, var(--rec-chart-track) 0)`,
        }}
      >
        <div className="grid h-12 w-12 place-items-center rounded-full bg-rec-bg-elevated text-sm font-black text-rec-text-secondary">
          {value}%
        </div>
      </div>
      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-rec-text-subtle">{label}</p>
    </div>
  );
}

interface QuickActionProps {
  href: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}

function QuickAction({ href, icon, title, description }: QuickActionProps) {
  return (
    <Link href={href} prefetch={false}>
      <div className="group rounded-xl border border-rec-border-default bg-rec-bg-base p-4 transition hover:border-rec-success-border hover:bg-rec-success-bg/60">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-rec-bg-elevated p-2 text-rec-success-text shadow-sm">{icon}</div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-rec-text-primary">{title}</h3>
            <p className="mt-1 text-xs text-rec-text-muted">{description}</p>
          </div>
          <div className="flex-shrink-0 text-rec-text-subtle transition group-hover:text-rec-success-text">→</div>
        </div>
      </div>
    </Link>
  );
}

function TrendRow({
  label,
  value,
  color,
  maxValue,
}: {
  label: string;
  value: number;
  color: "cyan" | "amber";
  maxValue: number;
}) {
  const barColor = {
    cyan: "bg-rec-chart-cyan",
    amber: "bg-rec-chart-amber",
  };
  const width = Math.round((value / Math.max(1, maxValue)) * 100);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-rec-text-muted">
        <span>{label}</span>
        <span className="font-semibold">{value}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-rec-bg-subtle">
        <div className={`h-full rounded-full ${barColor[color]}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}