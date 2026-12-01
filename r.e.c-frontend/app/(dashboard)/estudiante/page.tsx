"use client";
import React, { useEffect, useState } from "react";
import EstudianteGuideBarPreferenceCard from "@/components/estudiante/EstudianteGuideBarPreferenceCard";
import { useAuth } from "@/hooks/useAuth";
import { academicApi, type GroupSubject, type StudentGroup } from "@/lib/academicApi";
import { materialsApi, type StudyMaterial, type Syllabus } from "@/lib/materialsApi";
import { scheduleApi, type ScheduleEntry, type ScheduleEvent } from "@/lib/scheduleApi";
import { recoveryApi, type RecoveryRequest } from "@/lib/recoveryApi";
import { performanceApi, type StudentAcademicResponse } from "@/lib/performanceApi";
import {
  FiActivity,
  FiAlertTriangle,
  FiAward,
  FiBook,
  FiCalendar,
  FiChevronDown,
  FiClock,
  FiCompass,
  FiFileText,
  FiTarget,
} from "react-icons/fi";
import Link from "next/link";
import { getErrorMessage } from "@/lib/errors";

type SubjectProgress = {
  id: number;
  name: string;
  code?: string | null;
  materials: number;
  syllabi: number;
  progreso: number | null;
  promedio: number | null;
  atRisk: boolean;
};

type WeeklyStudentTrendPoint = {
  label: string;
  actualizaciones: number;
  recuperaciones: number;
  eventos: number;
};

const ESTUDIANTE_WEEKLY_TREND_STORAGE_KEY = "dashboard.estudiante.weeklyTrend.open";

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

export default function EstudiantePanel() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState<GroupSubject[]>([]);
  const [studentGroup, setStudentGroup] = useState<StudentGroup | null>(null);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [syllabi, setSyllabi] = useState<Syllabus[]>([]);
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRequest[]>([]);
  const [academic, setAcademic] = useState<StudentAcademicResponse | null>(null);
  const [showWeeklyTrend, setShowWeeklyTrend] = useState(false);
  const [weeklyTrendReady, setWeeklyTrendReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const persisted = localStorage.getItem(ESTUDIANTE_WEEKLY_TREND_STORAGE_KEY);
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
      localStorage.setItem(ESTUDIANTE_WEEKLY_TREND_STORAGE_KEY, showWeeklyTrend ? "1" : "0");
    } catch {
      // noop
    }
  }, [showWeeklyTrend, weeklyTrendReady]);

  useEffect(() => {
    const idNum = Number(user?.id);
    if (!idNum) return;

    const loadStudentData = async () => {
      setLoading(true);
      setError(null);
      try {
        const [studentSubjects, groupData, myRecoveries, studentAcademic, allMaterials, allSyllabi] =
          await Promise.all([
            academicApi.listStudentSubjects(idNum),
            academicApi.getStudentGroup(idNum),
            recoveryApi.listMyRequests().catch(() => []),
            performanceApi.getStudentAcademic(idNum).catch(() => null),
            materialsApi.listStudy().catch(() => []),
            materialsApi.listSyllabi().catch(() => []),
          ]);

        setSubjects(studentSubjects);
        setStudentGroup(groupData);
        setRecoveries(myRecoveries);
        setAcademic(studentAcademic);

        const subjectIds = new Set(studentSubjects.map((subject) => subject.subject?.id).filter((id): id is number => typeof id === "number"));
        const scopedMaterials = allMaterials.filter((item) => {
          if (!subjectIds.has(item.subjectId)) return false;
          if (!groupData?.group?.id) return true;
          return item.groupId === groupData.group.id;
        });
        const scopedSyllabi = allSyllabi.filter((item) => {
          if (!subjectIds.has(item.subjectId)) return false;
          if (!groupData?.group?.id) return true;
          return item.groupId === groupData.group.id;
        });

        setMaterials(scopedMaterials);
        setSyllabi(scopedSyllabi);

        if (groupData?.group?.id) {
          const [groupEvents, groupEntries] = await Promise.all([
            scheduleApi.listEvents(groupData.group.id).catch(() => []),
            scheduleApi.listEntries(groupData.group.id).catch(() => []),
          ]);
          setEvents(groupEvents);
          setEntries(groupEntries);
        } else {
          setEvents([]);
          setEntries([]);
        }
      } catch (err: unknown) {
        setError(getErrorMessage(err, "No se pudo cargar tu panel"));
      } finally {
        setLoading(false);
      }
    };

    void loadStudentData();
  }, [user?.id]);

  const totalMaterias = subjects.length;
  const grupoNombre = studentGroup?.group?.nombre || "Sin asignar";
  const gradoNombre = studentGroup?.group?.grade?.nombre || "Sin asignar";
  const academicSummary = academic?.summary;
  const inasistencias = academicSummary?.totalInasistencias || 0;
  const promedioGeneral = academicSummary?.promedioGeneral ?? null;
  const requestsPending = recoveries.filter((item) => item.status === "PENDING").length;
  const requestsApproved = recoveries.filter((item) => item.status === "APPROVED").length;
  const requestsCompleted = recoveries.filter((item) => item.status === "COMPLETED").length;
  const now = Date.now();

  const todayDow = new Date().getDay() === 0 ? 7 : new Date().getDay();
  const dayLabel: Record<number, string> = { 1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes", 6: "Sábado", 7: "Domingo" };
  const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const todayEntries = entries
    .filter((entry) => entry.dayOfWeek === todayDow)
    .sort((a, b) => a.startMinutes - b.startMinutes)
    .slice(0, 4);
  const upcomingEvents = events
    .filter((event) => new Date(event.startAt).getTime() >= now)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 4);

  const progressBySubject: SubjectProgress[] = subjects.flatMap((subject) => {
    if (!subject.subject) return [];
    const subjectId = subject.subject.id;
    const rec = academic?.records?.find((item) => item.subjectId === subjectId);
    const perSubjectMaterials = materials.filter((item) => item.subjectId === subjectId).length;
    const perSubjectSyllabi = syllabi.filter((item) => item.subjectId === subjectId).length;
    const progreso = rec?.progresoMateria ?? null;
    const promedio = rec?.promedioMateria ?? rec?.notaFinal ?? null;
    const atRisk = promedio !== null ? promedio < 7 : false;

    return [{
      id: subject.id,
      name: subject.subject.nombre,
      code: subject.subject.codigo,
      materials: perSubjectMaterials,
      syllabi: perSubjectSyllabi,
      progreso,
      promedio,
      atRisk,
    }];
  });

  const avanceGlobal =
    progressBySubject.filter((subject) => subject.progreso !== null).length > 0
      ? Math.round(
          progressBySubject
            .filter((subject) => subject.progreso !== null)
            .reduce((total, subject) => total + Number(subject.progreso), 0) /
            progressBySubject.filter((subject) => subject.progreso !== null).length,
        )
      : 0;

  const materiasRiesgo = progressBySubject.filter((subject) => subject.atRisk).length;
  const temariosActivos = syllabi.filter((item) => item.status === "ACTIVO").length;
  const coberturaPlan =
    totalMaterias > 0
      ? Math.round(
          (progressBySubject.filter((subject) => subject.materials > 0 || subject.syllabi > 0).length /
            totalMaterias) *
            100,
        )
      : 0;

  const porcentajePendientes =
    recoveries.length > 0 ? Math.round((requestsPending / recoveries.length) * 100) : 0;

  const porcentajeMateriasConRegistro =
    totalMaterias > 0 ? Math.round(((academicSummary?.materiasConRegistro || 0) / totalMaterias) * 100) : 0;

  const weekSlots = buildWeekSlots(6);
  const academicUpdateDates = (academic?.records || [])
    .map((record) => record.updatedAt)
    .filter((v): v is string => Boolean(v));
  const recoveryDates = recoveries
    .map((item) => item.respondedAt || item.requestedAt)
    .filter((v): v is string => Boolean(v));
  const eventDates = events.map((event) => event.startAt).filter((v): v is string => Boolean(v));

  const updatesByWeek = pointsPerWeek(academicUpdateDates, weekSlots);
  const recoveriesByWeek = pointsPerWeek(recoveryDates, weekSlots);
  const eventsByWeek = pointsPerWeek(eventDates, weekSlots);

  const weeklyTrend: WeeklyStudentTrendPoint[] = weekSlots.map((slot, idx) => ({
    label: weekLabel(slot),
    actualizaciones: updatesByWeek[idx],
    recuperaciones: recoveriesByWeek[idx],
    eventos: eventsByWeek[idx],
  }));

  return (
    <div className="space-y-6">
      <section id="tour-est-hero" className="flex flex-col gap-3 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi aprendizaje</p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary sm:text-3xl">Hola, {user?.name || "Estudiante"}</h1>
          <p className="mt-2 text-sm text-rec-text-secondary">
            {gradoNombre} · {grupoNombre}
          </p>
        </div>
        <div id="tour-est-metricas" className="text-sm text-rec-text-secondary">
          <p>
            Promedio{" "}
            <span className="font-semibold text-rec-text-primary">
              {promedioGeneral !== null ? promedioGeneral.toFixed(1) : "sin registro"}
            </span>
          </p>
          <p className="mt-1">
            {totalMaterias} materias · {requestsPending} recuperaciones pendientes · {inasistencias} inasistencias
          </p>
        </div>
      </section>

      <section id="tour-est-actividad-semanal" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-rec-text-primary">Hoy en el horario</h2>
          <Link href="/estudiante/horario" prefetch={false} className="text-sm font-semibold text-rec-primary">Ver horario</Link>
        </div>
        {todayEntries.length === 0 ? (
          <p className="text-sm text-rec-text-muted">No hay bloques cargados para {dayLabel[todayDow] || "hoy"}.</p>
        ) : (
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
            {todayEntries.map((entry) => (
              <li key={entry.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                <span className="font-medium text-rec-text-primary">{entry.title || "Clase"}</span>
                <span className="shrink-0 text-rec-text-muted">{clock(entry.startMinutes)}–{clock(entry.endMinutes)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="tour-est-progreso-materias" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-rec-text-primary">Materiales y temarios</h2>
          <span className="text-xs text-rec-text-muted">{grupoNombre}</span>
        </div>
        {loading && <p className="text-sm text-rec-text-muted">Cargando tus materias…</p>}
        {error && <p className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">{error}</p>}
        {!loading && !error && progressBySubject.length === 0 && (
          <p className="text-sm text-rec-text-muted">Cuando tengas materias asignadas, podrás abrir materiales y temarios desde aquí.</p>
        )}
        {!loading && !error && progressBySubject.length > 0 && (
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
            {progressBySubject.map((subject) => (
              <li key={subject.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-rec-text-primary">{subject.name}</p>
                  <p className="text-xs text-rec-text-muted">
                    {subject.materials} materiales · {subject.syllabi} temarios
                    {subject.promedio !== null ? ` · promedio ${subject.promedio.toFixed(1)}` : ""}
                  </p>
                </div>
                <div className="flex gap-3 text-sm font-semibold">
                  <Link href={`/estudiante/materiales?materia=${subject.id}`} prefetch={false} className="text-rec-primary">Materiales</Link>
                  <Link href={`/estudiante/temarios?materia=${subject.id}`} prefetch={false} className="text-rec-text-secondary">Temarios</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="tour-est-radar" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-rec-text-primary">Recuperaciones</h2>
          <Link href="/estudiante/recuperaciones" prefetch={false} className="text-sm font-semibold text-rec-primary">Ver seguimiento</Link>
        </div>
        <p className="text-sm text-rec-text-secondary">
          {requestsPending} pendientes · {requestsApproved} aprobadas · {requestsCompleted} completadas
        </p>
      </section>

      <section id="tour-est-agenda" className="space-y-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">Próximos eventos</h2>
        {upcomingEvents.length === 0 ? (
          <p className="text-sm text-rec-text-muted">No hay eventos próximos para tu grupo.</p>
        ) : (
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
            {upcomingEvents.map((event) => (
              <li key={event.id} className="py-3 text-sm">
                <p className="font-medium text-rec-text-primary">{event.title}</p>
                <p className="text-xs text-rec-text-muted">{new Date(event.startAt).toLocaleString("es-CO")}{event.location ? ` · ${event.location}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <nav id="tour-est-acciones" className="grid gap-2 sm:grid-cols-2" aria-label="Accesos de estudiante">
        <Link href="/estudiante/gestion-academica" prefetch={false} className="min-h-11 rounded-lg bg-rec-primary px-3 py-2 text-sm font-semibold text-rec-text-on-primary">Ver mis notas</Link>
        <Link href="/estudiante/materiales" prefetch={false} className="min-h-11 rounded-lg border border-rec-border-default px-3 py-2 text-sm font-medium text-rec-text-primary">Todos los materiales</Link>
      </nav>


            <EstudianteGuideBarPreferenceCard />
    </div>
  );
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
  tone: "emerald" | "cyan" | "amber" | "rose";
  suffix?: string;
}

function MetricCard({ icon, label, value, hint, tone, suffix }: MetricCardProps) {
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
          <p className="mt-2 text-3xl font-black leading-none">
            {value}
            {suffix || ""}
          </p>
          <p className="mt-2 text-xs opacity-80">{hint}</p>
        </div>
        <div className="rounded-xl bg-rec-bg-elevated/70 p-2">{icon}</div>
      </div>
    </div>
  );
}

function ProgressBar({ value, color }: { value: number; color: "emerald" | "rose" }) {
  const trackClass = {
    emerald: "bg-rec-chart-emerald",
    rose: "bg-rec-chart-rose",
  };

  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] font-semibold text-rec-text-subtle">
        <span>Avance</span>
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
          {Math.max(0, Math.min(value, 100))}%
        </div>
      </div>
      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-rec-text-subtle">{label}</p>
    </div>
  );
}

function InfoLine({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-rec-text-secondary">
      <p className="flex items-center gap-2 text-xs">
        <span className="text-rec-text-subtle">{icon}</span>
        {label}
      </p>
      <p className="text-xs font-bold">{value}</p>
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
      <div className="group rounded-xl border border-rec-border-default bg-rec-bg-base p-4 transition hover:border-rec-info-border hover:bg-rec-info-bg">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-rec-bg-elevated p-2 text-rec-info-text shadow-sm">{icon}</div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-rec-text-primary">{title}</h3>
            <p className="mt-1 text-xs text-rec-text-muted">{description}</p>
          </div>
          <div className="flex-shrink-0 text-rec-text-subtle transition group-hover:text-rec-info-text">→</div>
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
  color: "cyan" | "amber" | "emerald";
  maxValue: number;
}) {
  const barColor = {
    cyan: "bg-rec-chart-cyan",
    amber: "bg-rec-chart-amber",
    emerald: "bg-rec-chart-emerald",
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