"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import type { GroupSubject } from "@/lib/academicApi";
import {
  scheduleApi,
  type CreateEntryInput,
  type CreateEventInput,
  type ScheduleEntry,
  type ScheduleEvent,
  type ScheduleNote,
} from "@/lib/scheduleApi";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import { useDashboardClock } from "@/hooks/useDashboardData";
import { getErrorMessage } from "@/lib/errors";

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const DAY_SHORT: Record<number, string> = { 1: "Lun", 2: "Mar", 3: "Mié", 4: "Jue", 5: "Vie", 6: "Sáb", 7: "Dom" };
const DAY_FULL: Record<number, string> = { 1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes", 6: "Sábado", 7: "Domingo" };

const HOUR_HEIGHT = 42;

type Tab = "horario" | "entrada" | "evento" | "nota";
type ViewMode = "grid" | "list";
type DeleteKind = "entry" | "event" | "note";

const ENTRY_COLORS = [
  "bg-rec-success-bg-muted border-l-rec-chart-emerald text-rec-text-primary",
  "bg-rec-info-bg-strong border-l-rec-chart-cyan text-rec-info-text",
  "bg-rec-info-bg border-l-rec-role-primary text-rec-text-primary",
  "bg-rec-warning-bg border-l-rec-chart-amber text-rec-text-primary",
  "bg-rec-danger-bg border-l-rec-chart-rose text-rec-text-primary",
  "bg-rec-role-surface border-l-rec-role-primary text-rec-text-primary",
  "bg-rec-success-bg border-l-rec-chart-cyan text-rec-text-primary",
  "bg-rec-warning-bg border-l-rec-chart-amber text-rec-text-primary",
];

function entryColorClass(subjectId?: number | null, idx = 0): string {
  const i = subjectId != null ? subjectId % ENTRY_COLORS.length : idx % ENTRY_COLORS.length;
  return ENTRY_COLORS[i];
}

function toTimeText(minutes: number): string {
  return `${Math.floor(minutes / 60)
    .toString()
    .padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}`;
}

function toMinutes(value: string): number {
  if (!/^\d{2}:\d{2}$/.test(value)) return NaN;
  const [h, m] = value.split(":").map(Number);
  if (h > 23 || m > 59) return NaN;
  return h * 60 + m;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es-CO", {
      timeZone: "America/Bogota",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

const schoolClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Bogota", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const weekdayNumbers: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

function isBreakEntry(entry: Pick<ScheduleEntry, "title" | "subjectId">): boolean {
  const normalized = (entry.title ?? "").trim().toLowerCase();
  return entry.subjectId == null && (normalized.includes("descanso") || normalized.includes("recreo") || normalized.includes("break"));
}

function getCalendarRange(entries: ScheduleEntry[]) {
  const minStart = entries.length > 0 ? Math.min(...entries.map((entry) => entry.startMinutes)) : 7 * 60;
  const maxEnd = entries.length > 0 ? Math.max(...entries.map((entry) => entry.endMinutes)) : 14 * 60;
  const startHour = Math.max(0, Math.floor(minStart / 60) - 1);
  const endHour = Math.min(24, Math.ceil(maxEnd / 60) + 1);
  const gridStart = startHour * 60;
  const gridEnd = endHour * 60;
  const totalMinutes = Math.max(60, gridEnd - gridStart);

  return {
    gridStart,
    totalMinutes,
    gridHeight: (totalMinutes / 60) * HOUR_HEIGHT,
    hours: Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i),
  };
}

export default function DocenteHorariosPage() {
  const { user } = useAuth();
  const teacherId = Number(user?.id);

  return <TeacherSchedule key={teacherId} teacherId={teacherId} />;
}

const EMPTY_ENTRIES: ScheduleEntry[] = [];
const EMPTY_EVENTS: ScheduleEvent[] = [];
const EMPTY_NOTES: ScheduleNote[] = [];
const EMPTY_SUBJECTS: GroupSubject[] = [];

function TeacherSchedule({ teacherId }: { teacherId: number }) {
  const [requestedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const loadGroups = useCallback(async (signal: AbortSignal) => {
    return (await scheduleApi.myGroups(signal)).map((group) => ({
      id: group.id, label: `${group.gradeNombre} - ${group.nombre}`, isDirector: group.isDirector,
    }));
  }, []);
  const groupQuery = useKeyedQuery(teacherId ? `schedule-groups:${teacherId}` : null, loadGroups);
  const groups = groupQuery.data ?? [];
  const selectedGroupId = groups.some((g) => g.id === requestedGroupId) ? requestedGroupId : groups[0]?.id ?? null;
  const isDirector = selectedGroupId != null && Boolean(groups.find((group) => group.id === selectedGroupId)?.isDirector);
  const loadSchedule = useCallback(async (signal: AbortSignal) => {
    if (selectedGroupId === null) throw new Error("No group");
    return scheduleApi.overview(selectedGroupId, signal);
  }, [selectedGroupId]);
  const schedule = useKeyedQuery(selectedGroupId === null ? null : `schedule:${teacherId}:${selectedGroupId}`, loadSchedule);
  const entries = schedule.data?.entries ?? EMPTY_ENTRIES;
  const events = schedule.data?.events ?? EMPTY_EVENTS;
  const notes = schedule.data?.notes ?? EMPTY_NOTES;
  const groupSubjects = schedule.data?.subjects ?? EMPTY_SUBJECTS;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<Tab>("horario");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const now = useDashboardClock();
  const timeParts = now === null ? [] : schoolClock.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => timeParts.find((p) => p.type === type)?.value;
  const today = weekdayNumbers[part("weekday") ?? ""] ?? null;
  const nowMinutes = Number(part("hour")) * 60 + Number(part("minute"));

  const [entryDay, setEntryDay] = useState("1");
  const [entryStart, setEntryStart] = useState("07:00");
  const [entryEnd, setEntryEnd] = useState("08:00");
  const [entryTitle, setEntryTitle] = useState("");
  const [entrySubjectId, setEntrySubjectId] = useState("0");
  const [entryLocation, setEntryLocation] = useState("");
  const [entryKind, setEntryKind] = useState<"class" | "break">("class");

  const [eventTitle, setEventTitle] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [eventStartAt, setEventStartAt] = useState("");
  const [eventEndAt, setEventEndAt] = useState("");
  const [eventLocation, setEventLocation] = useState("");

  const [noteContent, setNoteContent] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{
    kind: DeleteKind;
    id: number;
    title: string;
    subtitle?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  function askDelete(item: NonNullable<typeof pendingDelete>) {
    setError(null);
    setOk(null);
    setPendingDelete(item);
  }

  const subjectMap = useMemo(() => {
    const map: Record<number, string> = {};
    groupSubjects.forEach((item) => {
      map[item.subject.id] = item.subject.nombre;
    });
    return map;
  }, [groupSubjects]);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinutes - b.startMinutes),
    [entries],
  );

  const weeklyMinutes = useMemo(
    () => entries.reduce((acc, e) => acc + (e.endMinutes - e.startMinutes), 0),
    [entries],
  );

  const weeklyHours = useMemo(() => (weeklyMinutes / 60).toFixed(1), [weeklyMinutes]);
  const calendarRange = useMemo(() => getCalendarRange(entries), [entries]);
  const visibleDays = useMemo(() => DAYS.filter((day) => day <= 5 || entries.some((entry) => entry.dayOfWeek === day)), [entries]);

  const nextEvent = useMemo(
    () => events.filter((e) => now !== null && new Date(e.endAt).getTime() > now).sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0] ?? null,
    [events, now],
  );

  const onCreateEntry = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedGroupId || !isDirector || !schedule.data || saving || deleting) return;
    setError(null);
    setOk(null);

    const start = toMinutes(entryStart);
    const end = toMinutes(entryEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      setError("La hora de fin debe ser posterior al inicio");
      return;
    }

    const isBreak = entryKind === "break";
    const payload: CreateEntryInput = {
      groupId: selectedGroupId,
      dayOfWeek: Number(entryDay),
      startMinutes: start,
      endMinutes: end,
      title: isBreak ? entryTitle.trim() || "Descanso" : entryTitle.trim() || undefined,
      subjectId: isBreak ? undefined : Number(entrySubjectId) > 0 ? Number(entrySubjectId) : undefined,
      location: entryLocation.trim() || undefined,
    };

    setSaving(true);
    try {
      await scheduleApi.createEntry(payload);
      schedule.reload();
      setEntryTitle("");
      setEntryLocation("");
      setEntrySubjectId("0");
      setEntryKind("class");
      setOk("Entrada creada");
      setActiveTab("horario");
      setViewMode("grid");
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "No se pudo crear la entrada"));
    } finally {
      setSaving(false);
    }
  };



  const onCreateEvent = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedGroupId || !isDirector || !schedule.data || saving || deleting) return;
    setError(null);
    setOk(null);
    if (!eventTitle.trim() || !eventStartAt || !eventEndAt) {
      setError("Completa título, inicio y fin del evento");
      return;
    }
    const start = new Date(`${eventStartAt}-05:00`);
    const end = new Date(`${eventEndAt}-05:00`);
    if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start) {
      setError("El fin debe ser posterior al inicio");
      return;
    }

    const payload: CreateEventInput = {
      groupId: selectedGroupId,
      title: eventTitle.trim(),
      description: eventDescription.trim() || undefined,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      location: eventLocation.trim() || undefined,
    };

    setSaving(true);
    try {
      await scheduleApi.createEvent(payload);
      schedule.reload();
      setEventTitle("");
      setEventDescription("");
      setEventStartAt("");
      setEventEndAt("");
      setEventLocation("");
      setOk("Evento creado");
      setActiveTab("horario");
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "No se pudo crear el evento"));
    } finally {
      setSaving(false);
    }
  };



  const onCreateNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedGroupId || !isDirector || !schedule.data || saving || deleting || !noteContent.trim()) return;
    setError(null);
    setOk(null);
    setSaving(true);
    try {
      await scheduleApi.createNote({ groupId: selectedGroupId, content: noteContent.trim() });
      schedule.reload();
      setNoteContent("");
      setOk("Nota publicada");
      setActiveTab("horario");
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "No se pudo crear la nota"));
    } finally {
      setSaving(false);
    }
  };



  const inputClass =
    "w-full border border-rec-border-strong rounded-xl px-3 py-2.5 text-sm bg-rec-bg-elevated/90 focus:outline-none focus:ring-2 focus:ring-rec-success-border focus:border-rec-primary";

  const onConfirmDelete = async () => {
    if (!pendingDelete || !isDirector || !schedule.data || deleting || saving) return;
    setDeleting(true);
    setError(null);
    setOk(null);
    try {
      if (pendingDelete.kind === "entry") {
        await scheduleApi.deleteEntry(pendingDelete.id);
        setOk("Entrada eliminada");
      } else if (pendingDelete.kind === "event") {
        await scheduleApi.deleteEvent(pendingDelete.id);
        setOk("Evento eliminado");
      } else {
        await scheduleApi.deleteNote(pendingDelete.id);
        setOk("Nota eliminada");
      }
      setPendingDelete(null);
      schedule.reload();
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "No se pudo eliminar. Intenta de nuevo."));
    } finally {
      setDeleting(false);
    }
  };

  if (groupQuery.loading || !teacherId) {
    return (
      <section className="p-4">
        <div className="space-y-3 animate-pulse">
          <div className="h-7 w-56 rounded bg-rec-bg-subtle" />
          <div className="h-4 w-72 rounded bg-rec-bg-muted" />
          <div className="h-[460px] rounded-2xl bg-rec-bg-muted" />
        </div>
      </section>
    );
  }

  const nowInRange = nowMinutes >= calendarRange.gridStart && nowMinutes <= calendarRange.gridStart + calendarRange.totalMinutes;

  return (
    <section className="space-y-4 overflow-x-hidden">
      <header id="tour-hor-header" className="flex flex-col gap-3 border-b border-rec-border-default pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi jornada</p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Mi horario</h1>
          <p className="mt-1 text-sm text-rec-text-muted">Clases, eventos y notas del grupo asignado. En el teléfono se lee por día.</p>
        </div>
        {selectedGroupId ? (
          <p className="text-sm text-rec-text-secondary">{isDirector ? "Puedes editar este horario" : "Solo consulta"}</p>
        ) : null}
      </header>

      {ok && <p className="text-sm text-rec-success-text bg-rec-success-bg border border-rec-success-border rounded-xl px-3 py-2">{ok}</p>}
      {error && !pendingDelete && <p role="alert" className="text-sm text-rec-danger-text bg-rec-danger-bg border border-rec-danger-border rounded-xl px-3 py-2">{error}</p>}

      {groupQuery.error && <div role="alert" className="space-y-2 rounded-xl border border-rec-danger-border p-3 text-sm text-rec-danger-text">
        No se pudieron cargar tus grupos.
        <button type="button" onClick={groupQuery.reload} className="ml-2 underline">Reintentar grupos</button>
      </div>}
      {groups.length > 1 && (
        <div id="tour-hor-grupos" className="flex gap-2 flex-wrap">
          {groups.map((group) => (
            <button
              key={group.id}
              disabled={saving || deleting}
              aria-pressed={group.id === selectedGroupId}
              onClick={() => {
                setSelectedGroupId(group.id);
                setActiveTab("horario");
                setError(null);
                setOk(null);
                setPendingDelete(null);
                setEntrySubjectId("0");
                setEntryTitle("");
                setEntryLocation("");
                setEntryKind("class");
                setEventTitle("");
                setEventDescription("");
                setEventStartAt("");
                setEventEndAt("");
                setEventLocation("");
                setNoteContent("");
              }}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                group.id === selectedGroupId
                  ? "bg-rec-primary text-rec-text-on-primary shadow"
                  : "bg-rec-bg-muted text-rec-text-secondary hover:bg-rec-bg-subtle"
              }`}
            >
              {group.label}
            </button>
          ))}
        </div>
      )}

      {groups.length === 1 && (
        <p
          id="tour-hor-grupos"
          className="text-sm font-medium text-rec-success-text bg-rec-success-bg px-4 py-2 rounded-full w-fit border border-rec-success-border"
        >
          {groups[0].label}
          {isDirector && <span className="ml-2 text-rec-primary text-xs">(Director)</span>}
        </p>
      )}

      {groupQuery.data && groups.length === 0 && (
        <p className="text-sm text-rec-text-subtle bg-rec-bg-base border border-rec-border-default rounded-xl px-3 py-2">
          No tienes grupos asignados. Contacta a Secretaría.
        </p>
      )}

      {schedule.loading && <p role="status" className="text-sm text-rec-text-muted">Cargando horario del grupo…</p>}
      {schedule.error && <div role="alert" className="space-y-2 rounded-xl border border-rec-danger-border p-3 text-sm text-rec-danger-text">
        No se pudo cargar el horario de este grupo.
        <button type="button" onClick={schedule.reload} className="ml-2 underline">Reintentar horario</button>
      </div>}
      {selectedGroupId && schedule.data && (
        <>
          <p id="tour-hor-stats" className="text-sm text-rec-text-secondary">
            {entries.length} bloques · {weeklyHours} h a la semana · {events.length} eventos · {notes.length} notas
          </p>

          <div id="tour-hor-tabs" className="flex flex-col 2xl:flex-row gap-4">
            <div className="flex-1 min-w-0 space-y-4">
              <div className="flex flex-wrap items-center gap-2 border-b border-rec-border-default pb-2">
                {([
                  ["horario", "Horario"],
                  ...(isDirector ? [["entrada", "Entrada"], ["evento", "Evento"], ["nota", "Nota"]] : []),
                ] as [Tab, string][]).map(([tab, label]) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                      activeTab === tab ? "bg-rec-success-bg-muted text-rec-success-text" : "text-rec-text-muted hover:bg-rec-bg-muted"
                    }`}
                  >
                    {label}
                  </button>
                ))}

                {activeTab === "horario" && (
                  <div className="ml-auto hidden rounded-lg border border-rec-border-strong overflow-hidden lg:inline-flex">
                    <button
                      onClick={() => setViewMode("grid")}
                      className={`px-3 py-1.5 text-sm ${viewMode === "grid" ? "bg-rec-ink text-rec-text-on-media" : "bg-rec-bg-elevated text-rec-text-muted"}`}
                    >
                      Grilla
                    </button>
                    <button
                      onClick={() => setViewMode("list")}
                      className={`px-3 py-1.5 text-sm ${viewMode === "list" ? "bg-rec-ink text-rec-text-on-media" : "bg-rec-bg-elevated text-rec-text-muted"}`}
                    >
                      Lista
                    </button>
                  </div>
                )}
              </div>

              {activeTab === "horario" && (
                <div className="space-y-4 lg:hidden">
                  {visibleDays.map((day) => {
                    const dayEntries = entries
                      .filter((entry) => entry.dayOfWeek === day)
                      .sort((a, b) => a.startMinutes - b.startMinutes);
                    return (
                      <section key={day}>
                        <h3 className="text-sm font-semibold text-rec-text-primary">{DAY_FULL[day]}{today === day ? " · hoy" : ""}</h3>
                        {dayEntries.length === 0 ? (
                          <p className="mt-1 text-sm text-rec-text-muted">Sin bloques.</p>
                        ) : (
                          <ul className="mt-1 divide-y divide-rec-border-default border-y border-rec-border-default">
                            {dayEntries.map((entry) => {
                              const isBreak = isBreakEntry(entry);
                              const subjectName = entry.subjectId ? subjectMap[entry.subjectId] : null;
                              return (
                                <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                                  <span className="min-w-0">
                                    <span className="block font-medium text-rec-text-primary">{subjectName ?? entry.title ?? (isBreak ? "Descanso" : "Clase")}</span>
                                    <span className="text-xs text-rec-text-muted">{toTimeText(entry.startMinutes)}–{toTimeText(entry.endMinutes)}{entry.location ? ` · ${entry.location}` : ""}</span>
                                  </span>
                                  {isDirector && <button type="button" className="min-h-10 px-2 text-rec-danger-text" onClick={() => askDelete({
                                    kind: "entry", id: entry.id,
                                    title: subjectName ?? entry.title ?? (isBreak ? "Descanso" : "Clase"),
                                    subtitle: `${DAY_FULL[day]} · ${toTimeText(entry.startMinutes)}–${toTimeText(entry.endMinutes)}`,
                                  })}>Eliminar</button>}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}

              {activeTab === "horario" && viewMode === "grid" && (
                <div className="hidden bg-rec-bg-elevated border border-rec-border-default rounded-2xl shadow-sm overflow-hidden lg:block">
                  <div className="overflow-x-auto">
                    <div style={{ minWidth: visibleDays.length * 126 + 48 }}>
                      <div className="sticky top-0 z-10 flex border-b border-rec-border-default bg-rec-bg-base">
                        <div className="w-12 shrink-0 border-r border-rec-border-default" />
                        {visibleDays.map((day) => (
                          <div
                            key={day}
                            className={`flex-1 text-center py-3 border-r last:border-r-0 border-rec-border-default ${today === day ? "bg-rec-success-bg" : ""}`}
                          >
                            <span className="text-xs font-bold uppercase tracking-wider text-rec-text-secondary">{DAY_SHORT[day]}</span>
                          </div>
                        ))}
                      </div>

                      <div className="relative" style={{ height: `${calendarRange.gridHeight}px` }}>
                        <div className="w-12 h-full absolute left-0 top-0 border-r border-rec-border-default bg-rec-bg-elevated">
                          {calendarRange.hours.slice(0, -1).map((h, i) => (
                            <div
                              key={h}
                              className="absolute w-full flex items-start justify-end pr-2 border-t border-rec-border-subtle"
                              style={{ top: `${i * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                            >
                              <span className="text-[10px] text-rec-text-subtle mt-0.5">{String(h).padStart(2, "0")}:00</span>
                            </div>
                          ))}
                        </div>

                        <div className="ml-12 h-full flex">
                          {visibleDays.map((day) => {
                            const dayEntries = entries.filter((entry) => entry.dayOfWeek === day);
                            return (
                              <div key={day} className={`flex-1 relative border-r last:border-r-0 border-rec-border-default ${today === day ? "bg-rec-success-bg/30" : ""}`}>
                                {calendarRange.hours.slice(0, -1).map((_, i) => (
                                  <div key={i} className="absolute w-full border-t border-rec-border-subtle" style={{ top: `${i * HOUR_HEIGHT}px` }} />
                                ))}
                                {calendarRange.hours.slice(0, -1).map((_, i) => (
                                  <div
                                    key={`half-${i}`}
                                    className="absolute w-full border-t border-rec-bg-muted"
                                    style={{ top: `${i * HOUR_HEIGHT + HOUR_HEIGHT / 2}px` }}
                                  />
                                ))}

                                {today === day && nowInRange && (
                                  <div
                                    className="absolute left-0 right-0 border-t border-rec-danger-border z-10"
                                    style={{ top: `${((nowMinutes - calendarRange.gridStart) / calendarRange.totalMinutes) * calendarRange.gridHeight}px` }}
                                  >
                                    <span className="absolute -top-2 right-1 text-[10px] bg-rec-danger-solid text-rec-text-on-media px-1 rounded">ahora</span>
                                  </div>
                                )}

                                {dayEntries.map((entry, idx) => {
                                  const top = ((entry.startMinutes - calendarRange.gridStart) / calendarRange.totalMinutes) * calendarRange.gridHeight;
                                  const height = Math.max(((entry.endMinutes - entry.startMinutes) / calendarRange.totalMinutes) * calendarRange.gridHeight, 24);
                                  const isBreak = isBreakEntry(entry);
                                  const subjectName = entry.subjectId ? subjectMap[entry.subjectId] : null;
                                  const colorClass = isBreak ? "bg-rec-warning-bg border-l-rec-chart-amber text-rec-text-primary" : entryColorClass(entry.subjectId, idx);
                                  return (
                                    <div
                                      key={entry.id}
                                      className={`absolute left-1 right-1 rounded-lg border-l-[3px] px-2 py-1 overflow-hidden group cursor-default select-none transition-all hover:shadow ${colorClass}`}
                                      style={{ top: `${top}px`, height: `${height}px` }}
                                      title={`${subjectName ?? entry.title ?? (isBreak ? "Descanso" : "Clase")} | ${toTimeText(entry.startMinutes)}-${toTimeText(entry.endMinutes)}${
                                        entry.location ? ` | ${entry.location}` : ""
                                      }`}
                                    >
                                      <p className="text-[10px] font-bold leading-tight truncate">{subjectName ?? entry.title ?? (isBreak ? "Descanso" : "Clase")}</p>
                                      {height > 28 && (
                                        <p className="text-[10px] opacity-75">
                                          {toTimeText(entry.startMinutes)}-{toTimeText(entry.endMinutes)}
                                        </p>
                                      )}
                                      {height > 42 && entry.location && <p className="text-[9px] opacity-60 truncate">{entry.location}</p>}
                                      {isDirector && (
                                        <button
                                          onClick={() =>
                                            askDelete({
                                              kind: "entry",
                                              id: entry.id,
                                              title: subjectName ?? entry.title ?? (isBreak ? "Descanso" : "Clase"),
                                              subtitle: `${toTimeText(entry.startMinutes)}-${toTimeText(entry.endMinutes)}`,
                                            })
                                          }
                                          className="hidden group-hover:flex absolute top-1 right-1 w-5 h-5 items-center justify-center rounded bg-rec-bg-elevated/80 text-[11px] text-rec-danger-text hover:bg-rec-danger-bg-strong"
                                          title="Eliminar"
                                        >
                                          x
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "horario" && viewMode === "list" && (
                <div className="hidden bg-rec-bg-elevated border border-rec-border-default rounded-2xl p-3.5 shadow-sm lg:block">
                  <h3 className="text-sm font-semibold text-rec-text-secondary mb-3">Agenda de clases</h3>
                  {sortedEntries.length === 0 ? (
                    <p className="text-sm text-rec-text-subtle">Sin entradas registradas.</p>
                  ) : (
                    <div className="space-y-2">
                      {sortedEntries.map((entry, idx) => {
                        const isBreak = isBreakEntry(entry);
                        const colorClass = isBreak ? "bg-rec-warning-bg border-l-rec-chart-amber text-rec-text-primary" : entryColorClass(entry.subjectId, idx);
                        const subjectName = entry.subjectId ? subjectMap[entry.subjectId] : null;
                        return (
                          <div
                            key={entry.id}
                            className={`flex items-center justify-between rounded-xl px-3 py-2 border-l-[3px] text-sm ${colorClass}`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span className="font-semibold shrink-0 w-10">{DAY_SHORT[entry.dayOfWeek]}</span>
                              <span className="text-xs opacity-75 shrink-0">{toTimeText(entry.startMinutes)}-{toTimeText(entry.endMinutes)}</span>
                              <span className="truncate font-medium">{subjectName ?? entry.title ?? (isBreak ? "Descanso" : "(Sin titulo)")}</span>
                              {entry.location && <span className="text-xs opacity-60 truncate hidden md:block">{entry.location}</span>}
                            </div>
                            {isDirector && (
                              <button
                                onClick={() =>
                                  askDelete({
                                    kind: "entry",
                                    id: entry.id,
                                    title: subjectName ?? entry.title ?? (isBreak ? "Descanso" : "Clase"),
                                    subtitle: `${toTimeText(entry.startMinutes)}-${toTimeText(entry.endMinutes)}`,
                                  })
                                }
                                className="ml-2 px-2 py-1 rounded text-xs text-rec-danger-text hover:bg-rec-danger-bg-strong"
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "entrada" && (
                <div className="bg-rec-bg-elevated border border-rec-border-default rounded-2xl p-5 shadow-sm">
                  <h3 className="font-semibold text-rec-text-primary mb-1">Nueva entrada semanal</h3>
                  <p className="text-xs text-rec-text-subtle mb-4">Define día, franja horaria y materia para el bloque recurrente.</p>
                  <form onSubmit={onCreateEntry} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="entry-kind" className="block text-xs font-medium text-rec-text-muted mb-1">Tipo de bloque</label>
                      <select id="entry-kind" className={inputClass} value={entryKind} onChange={(event) => setEntryKind(event.target.value as "class" | "break")}>
                        <option value="class">Clase</option>
                        <option value="break">Descanso</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="entry-day" className="block text-xs font-medium text-rec-text-muted mb-1">Día</label>
                      <select id="entry-day" className={inputClass} value={entryDay} onChange={(event) => setEntryDay(event.target.value)}>
                        {DAYS.map((day) => (
                          <option key={day} value={day}>
                            {DAY_FULL[day]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="entry-subject" className="block text-xs font-medium text-rec-text-muted mb-1">Materia</label>
                      <select id="entry-subject" className={inputClass} value={entrySubjectId} onChange={(event) => setEntrySubjectId(event.target.value)} disabled={entryKind === "break"}>
                        <option value="0">Sin materia asignada</option>
                        {groupSubjects.map((item) => (
                          <option key={item.id} value={item.subject.id}>
                            {item.subject.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="entry-start" className="block text-xs font-medium text-rec-text-muted mb-1">Hora inicio</label>
                      <input id="entry-start" required type="time" className={inputClass} value={entryStart} onChange={(event) => setEntryStart(event.target.value)} />
                    </div>
                    <div>
                      <label htmlFor="entry-end" className="block text-xs font-medium text-rec-text-muted mb-1">Hora fin</label>
                      <input id="entry-end" required type="time" className={inputClass} value={entryEnd} onChange={(event) => setEntryEnd(event.target.value)} />
                    </div>
                    <div>
                      <label htmlFor="entry-title" className="block text-xs font-medium text-rec-text-muted mb-1">Título (opcional)</label>
                      <input id="entry-title"
                        className={inputClass}
                        value={entryTitle}
                        onChange={(event) => setEntryTitle(event.target.value)}
                        placeholder={entryKind === "break" ? "Ej. Descanso / Recreo" : "Ej. Algebra"}
                      />
                    </div>
                    <div>
                      <label htmlFor="entry-location" className="block text-xs font-medium text-rec-text-muted mb-1">Lugar (opcional)</label>
                      <input id="entry-location" className={inputClass} value={entryLocation} onChange={(event) => setEntryLocation(event.target.value)} placeholder="Ej. Aula 204" />
                    </div>
                    <div className="sm:col-span-2 flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-5 py-2.5 rounded-xl bg-rec-primary text-rec-text-on-primary text-sm font-medium hover:bg-rec-primary-strong disabled:opacity-50"
                      >
                        {saving ? "Guardando..." : "Guardar entrada"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("horario")}
                        className="px-4 py-2.5 rounded-xl border border-rec-border-strong text-sm text-rec-text-secondary hover:bg-rec-bg-base"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {activeTab === "evento" && (
                <div className="bg-rec-bg-elevated border border-rec-border-default rounded-2xl p-5 shadow-sm">
                  <h3 className="font-semibold text-rec-text-primary mb-1">Nuevo evento</h3>
                  <p className="text-xs text-rec-text-subtle mb-4">Publica novedades puntuales para tu grupo. Las fechas usan la hora de Colombia.</p>
                  <form onSubmit={onCreateEvent} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label htmlFor="event-title" className="block text-xs font-medium text-rec-text-muted mb-1">Título</label>
                      <input id="event-title" required className={inputClass} value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} />
                    </div>
                    <div>
                      <label htmlFor="event-start" className="block text-xs font-medium text-rec-text-muted mb-1">Inicio</label>
                      <input id="event-start" required type="datetime-local" className={inputClass} value={eventStartAt} onChange={(event) => setEventStartAt(event.target.value)} />
                    </div>
                    <div>
                      <label htmlFor="event-end" className="block text-xs font-medium text-rec-text-muted mb-1">Fin</label>
                      <input id="event-end" required type="datetime-local" className={inputClass} value={eventEndAt} onChange={(event) => setEventEndAt(event.target.value)} />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="event-description" className="block text-xs font-medium text-rec-text-muted mb-1">Descripción</label>
                      <textarea id="event-description" className={inputClass} rows={2} value={eventDescription} onChange={(event) => setEventDescription(event.target.value)} />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="event-location" className="block text-xs font-medium text-rec-text-muted mb-1">Lugar</label>
                      <input id="event-location" className={inputClass} value={eventLocation} onChange={(event) => setEventLocation(event.target.value)} />
                    </div>
                    <div className="sm:col-span-2 flex gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-5 py-2.5 rounded-xl bg-rec-primary text-rec-text-on-primary text-sm font-medium hover:bg-rec-primary-strong disabled:opacity-50"
                      >
                        {saving ? "Guardando..." : "Crear evento"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("horario")}
                        className="px-4 py-2.5 rounded-xl border border-rec-border-strong text-sm text-rec-text-secondary hover:bg-rec-bg-base"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {activeTab === "nota" && (
                <div className="bg-rec-bg-elevated border border-rec-border-default rounded-2xl p-5 shadow-sm">
                  <h3 className="font-semibold text-rec-text-primary mb-1">Nueva nota</h3>
                  <p className="text-xs text-rec-text-subtle mb-4">Comparte avisos rápidos para estudiantes.</p>
                  <form onSubmit={onCreateNote} className="space-y-3">
                    <div>
                      <label htmlFor="note-content" className="block text-xs font-medium text-rec-text-muted mb-1">Contenido</label>
                      <textarea id="note-content" className={inputClass} rows={4} value={noteContent} onChange={(event) => setNoteContent(event.target.value)} />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={saving || !noteContent.trim()}
                        className="px-5 py-2.5 rounded-xl bg-rec-primary text-rec-text-on-primary text-sm font-medium hover:bg-rec-primary-strong disabled:opacity-50"
                      >
                        {saving ? "Publicando..." : "Publicar nota"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("horario")}
                        className="px-4 py-2.5 rounded-xl border border-rec-border-strong text-sm text-rec-text-secondary hover:bg-rec-bg-base"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            <div className="2xl:w-72 space-y-4 shrink-0">
              <div className="rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-3.5 shadow-sm">
                <h3 className="text-sm font-semibold text-rec-text-secondary mb-2">Próximo evento</h3>
                {nextEvent ? (
                  <div className="text-xs space-y-1">
                    <p className="text-sm font-semibold text-rec-text-primary">{nextEvent.title}</p>
                    <p className="text-rec-text-muted">{formatDateTime(nextEvent.startAt)} - {formatDateTime(nextEvent.endAt)}</p>
                    {nextEvent.location && <p className="text-rec-text-muted">{nextEvent.location}</p>}
                  </div>
                ) : (
                  <p className="text-xs text-rec-text-subtle">No hay eventos próximos.</p>
                )}
              </div>

              <div className="bg-rec-bg-elevated border border-rec-border-default rounded-2xl p-3.5 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-rec-text-secondary">Eventos ({events.length})</h3>
                  {isDirector && (
                    <button onClick={() => setActiveTab("evento")} className="text-xs text-rec-success-text hover:underline font-medium">
                      + Anadir
                    </button>
                  )}
                </div>
                {events.length === 0 ? (
                  <p className="text-xs text-rec-text-subtle">Sin eventos programados.</p>
                ) : (
                  <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {[...events]
                      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
                      .map((item) => (
                        <li key={item.id} className="border border-rec-border-subtle rounded-xl p-2.5 space-y-0.5 text-xs">
                          <p className="font-semibold text-rec-text-primary text-sm leading-tight">{item.title}</p>
                          <p className="text-rec-text-muted">{formatDateTime(item.startAt)} - {formatDateTime(item.endAt)}</p>
                          {item.description && <p className="text-rec-text-muted">{item.description}</p>}
                          {item.location && <p className="text-rec-text-subtle">{item.location}</p>}
                          {isDirector && (
                            <button
                              onClick={() =>
                                askDelete({
                                  kind: "event",
                                  id: item.id,
                                  title: item.title,
                                  subtitle: `${formatDateTime(item.startAt)} - ${formatDateTime(item.endAt)}`,
                                })
                              }
                              className="text-rec-danger-text hover:text-rec-danger-text"
                            >
                              Eliminar
                            </button>
                          )}
                        </li>
                      ))}
                  </ul>
                )}
              </div>

              <div className="bg-rec-bg-elevated border border-rec-border-default rounded-2xl p-3.5 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-rec-text-secondary">Notas ({notes.length})</h3>
                  {isDirector && (
                    <button onClick={() => setActiveTab("nota")} className="text-xs text-rec-success-text hover:underline font-medium">
                      + Anadir
                    </button>
                  )}
                </div>
                {notes.length === 0 ? (
                  <p className="text-xs text-rec-text-subtle">Sin notas publicadas.</p>
                ) : (
                  <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {notes.map((item) => (
                      <li key={item.id} className="border border-rec-warning-border bg-rec-warning-bg rounded-xl p-2.5">
                        <p className="text-sm text-rec-text-secondary whitespace-pre-wrap">{item.content}</p>
                        {isDirector && (
                          <button
                            onClick={() =>
                              askDelete({
                                kind: "note",
                                id: item.id,
                                title: "Nota importante",
                                subtitle: item.content.slice(0, 80),
                              })
                            }
                            className="text-xs text-rec-danger-text hover:text-rec-danger-text mt-1"
                          >
                            Eliminar
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {Object.keys(subjectMap).length > 0 && (
                <div className="bg-rec-bg-elevated border border-rec-border-default rounded-2xl p-3.5 shadow-sm">
                  <h3 className="text-sm font-semibold text-rec-text-secondary mb-2">Materias activas</h3>
                  <ul className="space-y-1">
                    {Object.entries(subjectMap).map(([id, name]) => (
                      <li key={id} className={`rounded-lg px-2 py-1 text-xs font-medium border-l-[3px] ${entryColorClass(Number(id))}`}>
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!isDirector && selectedGroupId && (
                <div className="text-xs text-rec-text-subtle bg-rec-bg-base border border-rec-border-default rounded-xl px-3 py-2">
                  Solo el director del grupo puede gestionar el horario.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {pendingDelete && <ScheduleDeleteDialog
        title={pendingDelete.title}
        subtitle={pendingDelete.subtitle}
        kind={pendingDelete.kind}
        error={error}
        deleting={deleting}
        onCancel={() => { if (!deleting) { setPendingDelete(null); setError(null); } }}
        onConfirm={() => void onConfirmDelete()}
      />}
    </section>
  );
}

function ScheduleDeleteDialog({ title, subtitle, kind, error, deleting, onCancel, onConfirm }: {
  title: string;
  subtitle?: string;
  kind: DeleteKind;
  error: string | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog
    ref={dialog}
    aria-labelledby="schedule-delete-title"
    onCancel={(event) => { event.preventDefault(); onCancel(); }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-5 text-rec-text-primary shadow-2xl backdrop:bg-rec-ink/50"
  >
    <h2 id="schedule-delete-title" className="text-lg font-bold">Confirmar eliminación</h2>
    <p className="mt-1 text-sm text-rec-text-muted">Vas a eliminar {kind === "entry" ? "este bloque" : kind === "event" ? "este evento" : "esta nota"} del grupo.</p>
    <div className="mt-4 rounded-xl border border-rec-border-default bg-rec-bg-base p-3">
      <p className="text-sm font-semibold">{title}</p>
      {subtitle && <p className="mt-1 text-xs text-rec-text-subtle">{subtitle}</p>}
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-rec-danger-text">{error}</p>}
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      <button type="button" autoFocus disabled={deleting} onClick={onCancel} className="min-h-11 rounded-xl border border-rec-border-strong px-4 text-sm">Cancelar</button>
      <button type="button" disabled={deleting} onClick={onConfirm} className="min-h-11 rounded-xl bg-rec-danger-solid px-4 text-sm font-semibold text-rec-text-on-media disabled:opacity-50">{deleting ? "Eliminando…" : "Sí, eliminar"}</button>
    </div>
  </dialog>;
}
