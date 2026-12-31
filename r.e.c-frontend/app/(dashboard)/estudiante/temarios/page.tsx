"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import { useAuth } from "@/hooks/useAuth";
import { materialsApi, type Syllabus } from "@/lib/materialsApi";
import { FiTarget, FiBookOpen, FiClipboard, FiCheckSquare, FiLink, FiFileText } from "react-icons/fi";
import type { IconType } from "react-icons";

import { EMPTY_SECTIONS, SECTION_TITLES, parseSyllabusContent, hasStructuredSyllabusContent, type SyllabusSections } from "@/lib/syllabus-content";

const SECTION_ICONS: Record<keyof SyllabusSections, IconType> = {
  objetivos: FiTarget,
  contenidos: FiBookOpen,
  actividades: FiClipboard,
  evaluacion: FiCheckSquare,
  recursos: FiLink,
  notas: FiFileText,
};

export default function EstudianteTemariosPage() {
  const { user } = useAuth();
  const studentId = Number(user?.id) || 0;
  return <Suspense fallback={<p role="status">Cargando temarios…</p>}>
    <StudentSyllabi key={studentId} studentId={studentId} />
  </Suspense>;
}

const EMPTY_SYLLABI: Syllabus[] = [];
const EMPTY_SUBJECTS: { id: number; nombre: string }[] = [];

function StudentSyllabi({ studentId }: { studentId: number }) {
  const params = useSearchParams();
  const querySubjectId = Number(params.get("materia")) || 0;
  const load = useCallback((signal: AbortSignal) => materialsApi.studentSyllabiOverview(signal), []);
  const query = useKeyedQuery(studentId ? `student-syllabi:${studentId}` : null, load);
  const syllabi = query.data?.syllabi ?? EMPTY_SYLLABI;
  const subjects = query.data?.studentGroup?.subjects ?? EMPTY_SUBJECTS;
  const groupLabel = query.data?.studentGroup ? `${query.data.studentGroup.gradeName} · ${query.data.studentGroup.groupName}` : "Sin grupo";
  const selectedSubjectId = subjects.some((s) => s.id === querySubjectId) ? querySubjectId : 0;
  const setSelectedSubjectId = (value: number) => {
    // Client-only filter: Next integrates the native history API with
    // useSearchParams. Keep other parameters/hash and avoid a server navigation.
    const next = new URL(window.location.href);
    if (value > 0) next.searchParams.set("materia", String(value));
    else next.searchParams.delete("materia");
    window.history.replaceState(null, "", next);
  };
  const [search, setSearch] = useState("");
  const [filterPeriod, setFilterPeriod] = useState("");
  const [filterHasContent, setFilterHasContent] = useState<"all" | "with" | "without">("all");
  const [filterHasDuration, setFilterHasDuration] = useState<"all" | "with" | "without">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title_asc" | "title_desc" | "updated">("newest");
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const loading = !studentId || query.loading;
  const error = query.error;

  const subjectNameById = useMemo(() => {
    const map = new Map<number, string>();
    subjects.forEach((item) => map.set(item.id, item.nombre));
    return map;
  }, [subjects]);

  const periodOptions = useMemo(() => {
    const values = Array.from(
      new Set(
        syllabi
          .map((item) => item.period?.trim() ?? "")
          .filter((period) => period.length > 0),
      ),
    );
    return values.sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  }, [syllabi]);

  const visibleSyllabi = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = syllabi
      .filter((item) => (selectedSubjectId ? item.subjectId === selectedSubjectId : true))
      .filter((item) => (filterPeriod ? (item.period ?? "").trim() === filterPeriod : true))
      .filter((item) => {
        if (filterHasContent === "all") return true;
        const hasContent = (item.content ?? "").trim().length > 0;
        return filterHasContent === "with" ? hasContent : !hasContent;
      })
      .filter((item) => {
        if (filterHasDuration === "all") return true;
        const hasDuration = (item.duration ?? "").trim().length > 0;
        return filterHasDuration === "with" ? hasDuration : !hasDuration;
      })
      .filter((item) => {
        if (!q) return true;
        const subject = (subjectNameById.get(item.subjectId) ?? "").toLowerCase();
        const period = (item.period ?? "").toLowerCase();
        const duration = (item.duration ?? "").toLowerCase();
        return item.title.toLowerCase().includes(q) || (item.content ?? "").toLowerCase().includes(q) || subject.includes(q) || period.includes(q) || duration.includes(q);
      });

    return filtered.sort((a, b) => {
      if (sortBy === "oldest") return a.id - b.id;
      if (sortBy === "title_asc") return a.title.localeCompare(b.title, "es", { sensitivity: "base" });
      if (sortBy === "title_desc") return b.title.localeCompare(a.title, "es", { sensitivity: "base" });
      if (sortBy === "updated") return new Date(b.updatedAt ?? b.createdAt ?? 0).getTime() - new Date(a.updatedAt ?? a.createdAt ?? 0).getTime();
      return b.id - a.id;
    });
  }, [
    filterHasContent,
    filterHasDuration,
    filterPeriod,
    search,
    selectedSubjectId,
    sortBy,
    subjectNameById,
    syllabi,
  ]);

  const activeFiltersCount = useMemo(() => {
    let total = 0;
    if (selectedSubjectId > 0) total += 1;
    if (filterPeriod) total += 1;
    if (filterHasContent !== "all") total += 1;
    if (filterHasDuration !== "all") total += 1;
    if (sortBy !== "newest") total += 1;
    if (search.trim()) total += 1;
    return total;
  }, [filterHasContent, filterHasDuration, filterPeriod, search, selectedSubjectId, sortBy]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="space-y-4">
      <header id="tour-est-tem-header" className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi aprendizaje</p>
        <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Mis temarios</h1>
        <p className="mt-1 text-sm text-rec-text-muted">Temarios publicados por materia. Puedes filtrar y abrir cada temario.</p>
      </header>

      {loading && (
        <div className="space-y-3 animate-pulse">
          <div className="h-6 w-40 rounded bg-rec-bg-subtle" />
          <div className="h-4 w-72 rounded bg-rec-bg-muted" />
          <div className="h-56 rounded-2xl bg-rec-bg-muted" />
        </div>
      )}

      {error && <div role="alert" className="text-sm text-rec-danger-text bg-rec-danger-bg border border-rec-danger-border rounded-xl px-3 py-2">
        No se pudieron cargar tus temarios. <button type="button" className="underline" onClick={query.reload}>Reintentar temarios</button>
      </div>}

      {!loading && !error && (
        <>
          <label className="block text-sm text-rec-text-secondary">
            Buscar
            <input
              className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-3 text-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Título, materia, periodo o contenido"
            />
          </label>
          <div id="tour-est-tem-filtros" className="space-y-3">
            <p className="text-xs text-rec-text-subtle">Grupo actual: <span className="font-medium text-rec-text-secondary">{groupLabel || "Sin grupo"}</span></p>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rec-border-default bg-rec-bg-base px-3 py-2">
              <p className="text-sm font-medium text-rec-text-primary">Filtros de búsqueda</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersExpanded((prev) => !prev)}
                  className="inline-flex items-center gap-1 border border-rec-border-strong rounded-lg px-2.5 py-1.5 text-sm text-rec-text-secondary hover:bg-rec-bg-muted"
                  aria-expanded={filtersExpanded}
                  aria-label={filtersExpanded ? "Ocultar filtros" : "Mostrar filtros"}
                >
                  <span>{filtersExpanded ? "Ocultar" : "Mostrar"}</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`h-4 w-4 transition-transform ${filtersExpanded ? "rotate-180" : "rotate-0"}`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                <span className="text-xs rounded-full bg-rec-bg-elevated border border-rec-border-default px-2 py-1 text-rec-text-muted">
                  {activeFiltersCount} activo(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId(0);
                    setFilterPeriod("");
                    setFilterHasContent("all");
                    setFilterHasDuration("all");
                    setSortBy("newest");
                    setSearch("");
                  }}
                  disabled={activeFiltersCount === 0}
                  className="border border-rec-border-strong rounded-lg px-3 py-1.5 text-sm text-rec-text-secondary hover:bg-rec-bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Limpiar filtros
                </button>
              </div>
            </div>

            {filtersExpanded && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              <label className="text-xs text-rec-text-muted space-y-1">
                <span className="block">Materia</span>
                <select
                  className="w-full border border-rec-border-strong rounded-lg p-2 text-sm text-rec-text-primary"
                  value={selectedSubjectId}
                  onChange={(event) => setSelectedSubjectId(Number(event.target.value))}
                >
                  <option value={0}>Todas las materias</option>
                  {subjects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs text-rec-text-muted space-y-1">
                <span className="block">Periodo</span>
                <select
                  className="w-full border border-rec-border-strong rounded-lg p-2 text-sm text-rec-text-primary"
                  value={filterPeriod}
                  onChange={(event) => setFilterPeriod(event.target.value)}
                >
                  <option value="">Todos los periodos</option>
                  {periodOptions.map((period) => (
                    <option key={period} value={period}>
                      {period}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs text-rec-text-muted space-y-1">
                <span className="block">Contenido</span>
                <select
                  className="w-full border border-rec-border-strong rounded-lg p-2 text-sm text-rec-text-primary"
                  value={filterHasContent}
                  onChange={(event) => setFilterHasContent(event.target.value as "all" | "with" | "without")}
                >
                  <option value="all">Todos</option>
                  <option value="with">Con contenido</option>
                  <option value="without">Sin contenido</option>
                </select>
              </label>

              <label className="text-xs text-rec-text-muted space-y-1">
                <span className="block">Duración</span>
                <select
                  className="w-full border border-rec-border-strong rounded-lg p-2 text-sm text-rec-text-primary"
                  value={filterHasDuration}
                  onChange={(event) => setFilterHasDuration(event.target.value as "all" | "with" | "without")}
                >
                  <option value="all">Todos</option>
                  <option value="with">Con duración</option>
                  <option value="without">Sin duración</option>
                </select>
              </label>

              <label className="text-xs text-rec-text-muted space-y-1 xl:col-span-1">
                <span className="block">Ordenar por</span>
                <select
                  className="w-full border border-rec-border-strong rounded-lg p-2 text-sm text-rec-text-primary"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as "newest" | "oldest" | "title_asc" | "title_desc" | "updated")}
                >
                  <option value="newest">Más recientes</option>
                  <option value="oldest">Más antiguos</option>
                  <option value="updated">Última edición</option>
                  <option value="title_asc">Título A-Z</option>
                  <option value="title_desc">Título Z-A</option>
                </select>
              </label>


            </div>
            )}

            <div className="flex items-center justify-between text-xs text-rec-text-subtle">
              <p>{visibleSyllabi.length} resultado(s)</p>
              <p>Filtra por materia, estado y periodo para ubicar más rápido.</p>
            </div>
          </div>

          <div id="tour-est-tem-list" className="space-y-3">
            {visibleSyllabi.length === 0 ? (
              <p className="text-sm text-rec-text-muted">
                {syllabi.length === 0 ? "Todavía no hay temarios para tu grupo." : "Ningún temario coincide con la búsqueda o los filtros."}
              </p>
            ) : (
              <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
              {visibleSyllabi.map((item) => {
                const expanded = Boolean(expandedIds[item.id]);
                const content = item.content ?? "";
                const isLong = content.length > 280;
                const displayContent = expanded || !isLong ? content : `${content.slice(0, 280)}...`;
                const hasStructuredContent = hasStructuredSyllabusContent(item.content);
                const parsedSections = hasStructuredContent ? parseSyllabusContent(item.content) : { ...EMPTY_SECTIONS };
                return (
                  <li key={item.id} className="space-y-2 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-rec-text-primary">{item.title}</h3>
                        <p className="text-xs text-rec-text-muted">
                          {subjectNameById.get(item.subjectId) ?? `Materia #${item.subjectId}`} · Publicado
                          {item.period ? ` · ${item.period}` : " · Sin período vinculado"}
                          {item.duration ? ` · ${item.duration}` : ""}
                        </p>
                      </div>
                      <Link href={`/estudiante/temarios/${item.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-rec-primary">
                        Leer
                      </Link>
                    </div>
                    {hasStructuredContent ? (
                      <div className="mt-2 space-y-1.5">
                        {(Object.keys(parsedSections) as Array<keyof SyllabusSections>)
                          .filter((key) => parsedSections[key].trim().length > 0)
                          .map((key) => {
                            const Icon = SECTION_ICONS[key];
                            const text = parsedSections[key].replace(/\s+/g, " ").trim();
                            const shortText = text.length > 110 ? `${text.slice(0, 110)}...` : text;
                            return (
                              <div key={key} className="text-xs text-rec-text-secondary flex items-start gap-1.5">
                                <Icon className="mt-0.5 shrink-0 text-rec-text-subtle" />
                                <p className="leading-4">
                                  <span className="font-semibold text-rec-text-primary">{SECTION_TITLES[key]}: </span>
                                  {shortText}
                                </p>
                              </div>
                            );
                          })}
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-rec-text-secondary whitespace-pre-wrap">
                        {item.content?.trim() ? displayContent : "Sin contenido detallado."}
                      </p>
                    )}
                    {!hasStructuredContent && isLong && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(item.id)}
                        className="mt-2 text-xs text-rec-info-text hover:underline"
                      >
                        {expanded ? "▲ Minimizar" : "▼ Extender"}
                      </button>
                    )}
                  </li>
                );
              })}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
