"use client";
/* eslint-disable @next/next/no-img-element */
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { academicApi, type Grade, type Group, type Subject } from "@/lib/academicApi";
import { materialsApi, type StudyMaterial } from "@/lib/materialsApi";

function getErrorMessage(error: unknown, fallback: string) {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof (error as { response?: { data?: { message?: unknown } } }).response?.data?.message === "string"
  ) {
    return (error as { response?: { data?: { message?: string } } }).response?.data?.message ?? fallback;
  }
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message?: unknown }).message === "string") {
    return (error as { message?: string }).message ?? fallback;
  }
  return fallback;
}

function isGroupSubject(
  value: unknown,
): value is { subject?: Subject | null } {
  return typeof value === "object" && value !== null;
}

function EstudianteMaterialesContent() {
  const { user } = useAuth();
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [groups, setGroups] = useState<(Group & { grade?: Grade })[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [studentSubjects, setStudentSubjects] = useState<Subject[]>([]);
  const [studentGroup, setStudentGroup] = useState<{ groupId: number; gradeId: number; label: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  // Filtros UI
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | StudyMaterial["type"]>("ALL");
  const [visibilityFilter, setVisibilityFilter] = useState<"ALL" | StudyMaterial["visibility"]>("ALL");
  const [subjectFilter, setSubjectFilter] = useState<number | "ALL">("ALL");
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  // Paginación
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Sincronización con URL
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const initializedFromUrl = useRef(false);
  const initializedFromStorage = useRef(false);
  const storageKey = "student-materials-filters";

  useEffect(() => {
    let abort = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const idNum = Number(user?.id);
        const [mats, allGrades, allGroups, allSubjects, sg] = await Promise.all([
          materialsApi.listStudy().catch((cause: unknown) => {
            const message = getErrorMessage(cause, "");
            if (/sin grupo/i.test(message)) return [];
            throw cause;
          }),
          academicApi.listGrades().catch(() => []),
          academicApi.listGroups().catch(() => []),
          academicApi.listSubjects().catch(() => []),
          idNum ? academicApi.getStudentGroup(idNum).catch(() => null) : Promise.resolve(null),
        ]);
        if (abort) return;
        setMaterials(mats);
        setGrades(allGrades);
        setGroups(allGroups);
        setSubjects(allSubjects);
        
        // Obtener materias asignadas al estudiante
        let assignedSubjects: Subject[] = [];
        if (idNum) {
          try {
            const groupSubjects = await academicApi.listStudentSubjects(idNum);
            assignedSubjects = groupSubjects
              .filter(isGroupSubject)
              .map((groupSubject) => groupSubject.subject)
              .filter((subject): subject is Subject => Boolean(subject));
          } catch (err) {
            console.error("Error cargando materias del estudiante:", err);
          }
        }
        setStudentSubjects(assignedSubjects);
        
        if (sg?.group && sg.group.grade) {
          const label = `${sg.group.grade.nombre}-${sg.group.nombre}`;
          setStudentGroup({ groupId: sg.group.id, gradeId: sg.group.grade.id, label });
        } else {
          setStudentGroup(null);
        }
      } catch (error: unknown) {
        if (!abort) setError(getErrorMessage(error, "Error cargando materiales del estudiante"));
      } finally {
        if (!abort) setLoading(false);
      }
    })();
    return () => { abort = true; };
  }, [user]);

  // El backend ya filtra por rol (grupo/grado del estudiante) en /materials/study.
  // No necesitamos aplicar filtrado adicional en el cliente.

  const visibleMaterials = materials;

  const subjectName = (id: number) => subjects.find((s) => s.id === id)?.nombre ?? `Materia #${id}`;

  const filteredMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleMaterials.filter((m) => {
      if (typeFilter !== "ALL" && m.type !== typeFilter) return false;
      if (visibilityFilter !== "ALL" && m.visibility !== visibilityFilter) return false;
      if (subjectFilter !== "ALL" && m.subjectId !== subjectFilter) return false;
      if (q) {
        const haystack = `${m.title} ${m.description ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [visibleMaterials, typeFilter, visibilityFilter, subjectFilter, query]);

  // Inicializar filtros y paginación desde la URL (solo una vez)
  useEffect(() => {
    if (initializedFromUrl.current) return;
    const sp = new URLSearchParams(searchParams.toString());
    const q = sp.get("q");
    const type = sp.get("type");
    const vis = sp.get("vis");
    const subj = sp.get("subject");
    const p = sp.get("page");
    const ps = sp.get("psize");
    if (q !== null) setQuery(q);
    if (type && ["PDF","VIDEO","LINK","DOC","OTHER"].includes(type)) setTypeFilter(type as StudyMaterial["type"]);
    if (vis && ["GROUP","GRADE"].includes(vis)) setVisibilityFilter(vis as StudyMaterial["visibility"]);
    if (subj && subj !== "ALL") {
      const sid = Number(subj);
      if (!Number.isNaN(sid)) setSubjectFilter(sid);
    } else if (subj === "ALL") {
      setSubjectFilter("ALL");
    }
    if (p) {
      const pn = Math.max(1, Number(p));
      if (!Number.isNaN(pn)) setPage(pn);
    }
    if (ps) {
      const psn = Math.max(1, Number(ps));
      if (!Number.isNaN(psn)) setPageSize(psn);
    }
    initializedFromUrl.current = true;
     
  }, [searchParams]);

  // Inicializar desde localStorage si la URL no tiene parámetros
  useEffect(() => {
    if (initializedFromStorage.current) return;
    const hasParams = searchParams.toString().length > 0;
    if (hasParams) {
      initializedFromStorage.current = true;
      return;
    }
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem(storageKey) : null;
      if (raw) {
        const data = JSON.parse(raw);
        if (typeof data.q === "string") setQuery(data.q);
        if (["PDF","VIDEO","LINK","DOC","OTHER"].includes(data.type)) setTypeFilter(data.type);
        if (["GROUP","GRADE"].includes(data.vis)) setVisibilityFilter(data.vis);
        if (data.subject === "ALL") setSubjectFilter("ALL");
        else if (typeof data.subject === "number") setSubjectFilter(data.subject);
        if (typeof data.page === "number" && data.page > 0) setPage(data.page);
        if (typeof data.psize === "number" && data.psize > 0) setPageSize(data.psize);
      }
    } catch {}
    initializedFromStorage.current = true;
     
  }, [searchParams]);

  // Actualizar la URL cuando cambian filtros o paginación
  useEffect(() => {
    if (!initializedFromUrl.current) return;
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (typeFilter !== "ALL") sp.set("type", typeFilter);
    if (visibilityFilter !== "ALL") sp.set("vis", visibilityFilter);
    if (subjectFilter !== "ALL") sp.set("subject", String(subjectFilter));
    if (page > 1) sp.set("page", String(page));
    if (pageSize !== 12) sp.set("psize", String(pageSize));
    const newSearch = sp.toString();
    const currentSearch = searchParams.toString();
    if (newSearch !== currentSearch) {
      router.replace(`${pathname}${newSearch ? `?${newSearch}` : ""}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, typeFilter, visibilityFilter, subjectFilter, page, pageSize]);

  // Persistir en localStorage
  useEffect(() => {
    try {
      const payload = { q: query.trim(), type: typeFilter, vis: visibilityFilter, subject: subjectFilter, page, psize: pageSize };
      if (typeof window !== "undefined") localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {}
  }, [query, typeFilter, visibilityFilter, subjectFilter, page, pageSize]);

  // Reset de página cuando cambian filtros
  useEffect(() => {
    setPage(1);
  }, [query, typeFilter, visibilityFilter, subjectFilter]);

  const isImageUrl = (url?: string | null) => {
    if (!url) return false;
    const value = url.trim();
    if (!value) return false;
    if (/^data:image\//i.test(value)) return true;
    if (/^https?:\/\//i.test(value)) return true;
    return /(\.png|\.jpe?g|\.gif|\.webp|\.bmp)(\?.*)?(#.*)?$/i.test(value);
  };
  const getThumbnailUrl = (m: StudyMaterial) => {
    if (m.imageUrl && isImageUrl(m.imageUrl)) return m.imageUrl;
    if (m.resourceUrl && isImageUrl(m.resourceUrl)) return m.resourceUrl;
    return null;
  };
  const badgePalette = [
    "bg-[color:var(--rec-soft)] text-[color:var(--rec-primary-strong)] border border-[color:var(--rec-soft)]",
    "bg-[color:var(--rec-soft)] text-[color:var(--rec-primary-strong)] border border-[color:var(--rec-soft)]",
    "bg-rec-warning-bg text-rec-warning-text border border-rec-warning-border",
    "bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default",
    "bg-rec-info-bg text-rec-info-text border border-rec-info-border",
    "bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default",
    "bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default",
    "bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default",
  ];
  const badgeClasses = (key: number) => badgePalette[key % badgePalette.length];
  const cardPalette = [
    "bg-[color:var(--rec-soft)] border border-[color:var(--rec-soft)]",
    "bg-[color:var(--rec-soft)] border border-[color:var(--rec-soft)]",
    "bg-rec-warning-bg border border-rec-warning-border",
    "bg-rec-bg-muted border border-rec-border-default",
    "bg-rec-info-bg border border-rec-info-border",
    "bg-rec-bg-muted border border-rec-border-default",
    "bg-rec-bg-muted border border-rec-border-default",
    "bg-rec-bg-muted border border-rec-border-default",
  ];
  const cardClasses = (key: number) => cardPalette[key % cardPalette.length];
  const groupLabelForId = (id: number) => {
    const g = groups.find((x) => x.id === id);
    if (g) {
      const gradeId = g.grade?.id ?? g.gradeId;
      const gradeName = g.grade?.nombre ?? (grades.find((gr) => gr.id === gradeId)?.nombre ?? gradeId);
      return `${gradeName}-${g.nombre}`;
    }
    for (const gr of grades) {
      const gg = (gr.groups ?? []).find((x) => x.id === id);
      if (gg) return `${gr.nombre}-${gg.nombre}`;
    }
    return `Grupo #${id}`;
  };

  useEffect(() => {
    try {
      const stored = typeof window !== "undefined" ? localStorage.getItem("student-materials-view-mode") : null;
      if (stored === "list" || stored === "grid") setViewMode(stored);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      if (typeof window !== "undefined") localStorage.setItem("student-materials-view-mode", viewMode);
    } catch {}
  }, [viewMode]);

  const computeCounts = (list: StudyMaterial[]) => {
    let group = 0;
    let grade = 0;
    for (const m of list) {
      if (m.visibility === "GROUP") group++;
      else if (m.visibility === "GRADE") grade++;
    }
    return { total: list.length, group, grade };
  };
  const countsAll = useMemo(() => computeCounts(visibleMaterials), [visibleMaterials]);
  const countsFiltered = useMemo(() => computeCounts(filteredMaterials), [filteredMaterials]);
  const activeFiltersCount = useMemo(() => {
    let total = 0;
    if (query.trim()) total += 1;
    if (typeFilter !== "ALL") total += 1;
    if (visibilityFilter !== "ALL") total += 1;
    if (subjectFilter !== "ALL") total += 1;
    if (pageSize !== 12) total += 1;
    return total;
  }, [pageSize, query, subjectFilter, typeFilter, visibilityFilter]);

  const hasActiveFilters = activeFiltersCount > 0;

  // Paginación derivada
  const totalFiltered = filteredMaterials.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalFiltered, pageSize, totalPages]);
  const paginatedMaterials = useMemo(() => {
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    return filteredMaterials.slice(start, end);
  }, [filteredMaterials, page, pageSize]);

  const handleResetFilters = () => {
    setQuery("");
    setTypeFilter("ALL");
    setVisibilityFilter("ALL");
    setSubjectFilter("ALL");
    setPage(1);
    setPageSize(12);
  };

  return (
    <section className="space-y-4">
      <header id="tour-est-mat-header" className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi aprendizaje</p>
        <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Materiales</h1>
        <p className="mt-1 text-sm text-rec-text-muted">
          {studentGroup ? `Grupo ${studentGroup.label}.` : "Materiales de tu curso."}
          {!loading && !error ? ` ${countsFiltered.total} de ${countsAll.total} en esta vista.` : ""}
        </p>
      </header>

      {/* Filtros */}
      {!loading && !error && (
        <>
        <label className="block text-sm text-rec-text-secondary">
          Buscar
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Título o descripción"
            className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-3 text-sm"
          />
        </label>
        <div id="tour-est-mat-filtros" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rec-border-default bg-rec-bg-base px-3 py-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-rec-text-primary">Filtros de materiales</p>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-rec-bg-elevated text-rec-text-secondary border border-rec-border-default">
                {activeFiltersCount} activo(s)
              </span>
            </div>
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
              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!hasActiveFilters}
                className="px-3 py-1.5 text-sm border border-rec-border-strong rounded hover:bg-rec-bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Limpiar filtros
              </button>
            </div>
          </div>

          {filtersExpanded && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              <label className="text-xs text-rec-text-secondary space-y-1">
                <span className="block">Tipo</span>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as StudyMaterial["type"] | "ALL")}
                  className="w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
                >
                  <option value="ALL">Todos</option>
                  <option value="PDF">PDF</option>
                  <option value="VIDEO">Video</option>
                  <option value="LINK">Link</option>
                  <option value="DOC">Doc</option>
                  <option value="OTHER">Otro</option>
                </select>
              </label>

              <label className="text-xs text-rec-text-secondary space-y-1">
                <span className="block">Visibilidad</span>
                <select
                  value={visibilityFilter}
                  onChange={(e) => setVisibilityFilter(e.target.value as StudyMaterial["visibility"] | "ALL")}
                  className="w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
                >
                  <option value="ALL">Todas</option>
                  <option value="GROUP">Grupo</option>
                  <option value="GRADE">Grado</option>
                </select>
              </label>

              <label className="text-xs text-rec-text-secondary space-y-1">
                <span className="block">Materia</span>
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value === "ALL" ? "ALL" : Number(e.target.value))}
                  className="w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
                >
                  <option value="ALL">Todas</option>
                  {studentSubjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                </select>
              </label>

              <label className="text-xs text-rec-text-secondary space-y-1">
                <span className="block">Por página</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
                >
                  <option value={6}>6</option>
                  <option value={12}>12</option>
                  <option value={24}>24</option>
                </select>
              </label>
            </div>
          )}

          <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap items-center gap-2">
            <div className="hidden rounded-lg border border-rec-border-strong bg-rec-bg-elevated/90 p-1 shadow-sm lg:inline-flex">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`mode-button px-3 py-1.5 text-xs rounded ${viewMode === "list" ? "mode-active" : "text-rec-text-secondary hover:bg-rec-bg-muted"}`}
              >
                Lista
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`mode-button px-3 py-1.5 text-xs rounded ${viewMode === "grid" ? "mode-active" : "text-rec-text-secondary hover:bg-rec-bg-muted"}`}
              >
                Cuadro
              </button>
            </div>
            {countsAll.total > 0 && (
              <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] rounded bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default">
                Resultados: {countsFiltered.total}
              </span>
            )}
            {hasActiveFilters && (
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-rec-warning-bg text-rec-warning-text border border-rec-warning-border">
                Filtros activos
              </span>
            )}
          </div>
        </div>
        </>
      )}

      {loading && <p className="text-sm text-rec-text-muted">Cargando…</p>}
      {error && <p className="text-sm text-rec-danger-text">{error}</p>}

      {!loading && !error && (
        <div id="tour-est-mat-list" className="space-y-3">
          {countsAll.total === 0 && (
            <div className="text-sm text-rec-text-muted">
              {studentGroup
                ? "No hay materiales disponibles de tu grupo ni de tu grado."
                : "No tienes grado–grupo asignado. Comunícate con secretaría para tu asignación."}
            </div>
          )}
          {countsAll.total > 0 && countsFiltered.total === 0 && (
            <div className="text-sm text-rec-text-muted">No hay materiales que coincidan con tu búsqueda y filtros.</div>
          )}
          {countsFiltered.total > 0 && (
            <div className="text-xs text-rec-text-muted">
              {countsFiltered.group === 0 && <div>• No hay materiales de tu grupo con los filtros aplicados.</div>}
              {countsFiltered.grade === 0 && <div>• No hay materiales de tu grado con los filtros aplicados.</div>}
            </div>
          )}
          {/* Controles de paginación */}
          {countsFiltered.total > 0 && (
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-rec-text-secondary">
                Mostrando {Math.min((page - 1) * pageSize + 1, totalFiltered)}–{Math.min(page * pageSize, totalFiltered)} de {totalFiltered}
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2 py-1 text-sm border border-rec-border-strong rounded disabled:opacity-50"
                >Anterior</button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2 py-1 text-sm border border-rec-border-strong rounded disabled:opacity-50"
                >Siguiente</button>
              </div>
            </div>
          )}
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default lg:hidden">
            {paginatedMaterials.map((m) => {
              const resourceHref = m.resourceUrl || (m.filePath ? materialsApi.getStudyFileUrl(m.id) : null);
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-rec-text-primary">{m.title}</p>
                    <p className="text-xs text-rec-text-muted">{subjectName(m.subjectId)} · {m.type === "LINK" ? "Enlace" : m.type === "VIDEO" ? "Video" : m.type === "DOC" ? "Documento" : m.type === "OTHER" ? "Otro" : "PDF"}</p>
                  </div>
                  <Link href={resourceHref || `/materiales/${m.id}`} prefetch={false} className="shrink-0 text-sm font-semibold text-rec-primary">Abrir</Link>
                </li>
              );
            })}
          </ul>
          <div key={`view-${viewMode}`} className="view-mode-switch hidden lg:block">
          {viewMode === "list" ? (
            <div className="space-y-4 view-grid">
              {paginatedMaterials.map((m) => {
                const thumb = getThumbnailUrl(m);
                const resourceHref = m.resourceUrl || (m.filePath ? materialsApi.getStudyFileUrl(m.id) : null);
                return (
                  <article key={m.id} className={`material-card rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition ${cardClasses(m.id)}`}>
                    <div className="flex flex-col sm:flex-row">
                      <div className="media-shell sm:w-52 shrink-0 relative bg-rec-bg-muted max-h-[200px] sm:max-h-none overflow-hidden">
                        {thumb ? (
                          <img src={thumb} alt={`Miniatura de ${m.title}`} className="h-full w-full object-cover" />
                        ) : (
                          <div className="h-full min-h-[120px] w-full flex items-center justify-center text-rec-text-subtle text-sm p-4 text-center">Sin miniatura</div>
                        )}
                        <span className={`absolute top-3 left-3 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium backdrop-blur ${badgeClasses(m.groupId)}`}>
                          {groupLabelForId(m.groupId)}
                        </span>
                      </div>

                      <div className="flex-1 p-5 flex flex-col gap-3">
                        <div>
                          <h3 className="text-base font-semibold text-rec-text-primary leading-tight">{m.title}</h3>
                          {m.description ? <p className="mt-1.5 text-sm text-rec-text-muted line-clamp-3">{m.description}</p> : null}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2 border-t border-rec-text-primary/5 pt-3">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Materia</p>
                            <p className="mt-0.5 text-xs font-medium text-rec-text-secondary">{subjectName(m.subjectId)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Tipo</p>
                            <p className="mt-0.5 text-xs font-medium text-rec-text-secondary">{m.type}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Acceso</p>
                            <p className="mt-0.5 text-xs font-medium text-rec-text-secondary">{m.visibility === "GROUP" ? "Tu grupo" : "Tu grado"}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Vistas</p>
                            <p className="mt-0.5 text-xs font-medium text-rec-text-secondary">{m.views ?? 0}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 mt-auto">
                          <Link href={`/materiales/${m.id}`} prefetch={false} className="px-3 py-1.5 rounded-md text-sm border border-rec-border-strong text-rec-text-secondary hover:bg-rec-bg-muted">Ver</Link>
                          {resourceHref ? (
                            <a
                              href={resourceHref}
                              target="_blank"
                              rel="noreferrer"
                              onClick={() => {
                                void materialsApi.trackStudyDownload(m.id).catch(() => undefined);
                              }}
                              className="px-3 py-1.5 rounded-md text-sm bg-rec-primary text-rec-text-on-media hover:bg-rec-primary-strong"
                            >
                              Abrir recurso
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 view-grid">
              {paginatedMaterials.map((m) => {
                const thumb = getThumbnailUrl(m);
                const resourceHref = m.resourceUrl || (m.filePath ? materialsApi.getStudyFileUrl(m.id) : null);
                return (
                  <article key={m.id} className={`material-card rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition ${cardClasses(m.id)}`}>
                    <div className="media-shell h-52 bg-rec-bg-muted relative">
                      {thumb ? (
                        <img src={thumb} alt={`Miniatura de ${m.title}`} className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-rec-text-subtle text-sm p-4 text-center">Sin miniatura</div>
                      )}
                      <span className={`absolute top-3 left-3 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium backdrop-blur ${badgeClasses(m.groupId)}`}>
                        {groupLabelForId(m.groupId)}
                      </span>
                    </div>

                    <div className="p-4 flex flex-col gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-rec-text-primary line-clamp-2">{m.title}</h3>
                        {m.description ? <p className="mt-1.5 text-xs text-rec-text-muted line-clamp-3">{m.description}</p> : null}
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-rec-text-primary/5 pt-3">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Materia</p>
                          <p className="mt-0.5 text-xs font-medium text-rec-text-secondary truncate">{subjectName(m.subjectId)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Tipo</p>
                          <p className="mt-0.5 text-xs font-medium text-rec-text-secondary">{m.type}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Acceso</p>
                          <p className="mt-0.5 text-xs font-medium text-rec-text-secondary">{m.visibility === "GROUP" ? "Tu grupo" : "Tu grado"}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-rec-text-subtle">Vistas</p>
                          <p className="mt-0.5 text-xs font-medium text-rec-text-secondary">{m.views ?? 0}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 mt-auto">
                        <Link href={`/materiales/${m.id}`} prefetch={false} className="px-3 py-1.5 rounded-md text-sm border border-rec-border-strong text-rec-text-secondary hover:bg-rec-bg-muted">Ver</Link>
                        {resourceHref ? (
                          <a
                            href={resourceHref}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => {
                              void materialsApi.trackStudyDownload(m.id).catch(() => undefined);
                            }}
                            className="px-3 py-1.5 rounded-md text-sm bg-rec-primary text-rec-text-on-media hover:bg-rec-primary-strong"
                          >
                            Abrir recurso
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          </div>
          {process.env.NODE_ENV !== "production" && (
            <details className="mt-4">
              <summary className="cursor-pointer text-xs text-rec-text-secondary">Depuración (solo desarrollo)</summary>
              <pre className="mt-2 text-[11px] bg-rec-bg-base p-2 rounded border border-rec-border-default overflow-auto">
{JSON.stringify({
  userId: user?.id,
  studentGroup,
  countsAll,
  countsFiltered,
  filters: { query, typeFilter, visibilityFilter, subjectFilter },
  pagination: { page, pageSize, totalPages },
  sample: filteredMaterials.slice(0, 3).map((x) => ({ id: x.id, visibility: x.visibility, groupId: x.groupId, subjectId: x.subjectId }))
}, null, 2)}
              </pre>
            </details>
          )}
        </div>
      )}
      <style jsx>{`
        .mode-button {
          transition: transform 160ms ease, background-color 160ms ease, color 160ms ease;
        }

        .mode-button:hover {
          transform: translateY(-1px);
        }

        .mode-active {
          background: var(--rec-primary-strong);
          color: var(--rec-text-on-primary);
          box-shadow: 0 6px 14px -10px color-mix(in srgb, var(--rec-primary-strong) 72%, transparent);
        }

        .view-mode-switch {
          animation: viewModeSwitch 220ms ease-out;
          transform-origin: center top;
        }

        .view-grid > * {
          animation: cardReveal 320ms ease-out both;
        }

        .view-grid > *:nth-child(2) { animation-delay: 25ms; }
        .view-grid > *:nth-child(3) { animation-delay: 50ms; }
        .view-grid > *:nth-child(4) { animation-delay: 75ms; }
        .view-grid > *:nth-child(5) { animation-delay: 100ms; }
        .view-grid > *:nth-child(6) { animation-delay: 125ms; }

        .material-card {
          transition: transform 220ms ease, box-shadow 220ms ease;
        }

        .material-card:hover {
          transform: translateY(-3px) scale(1.01);
          box-shadow: 0 14px 30px -24px color-mix(in srgb, var(--rec-ink) 70%, transparent);
        }

        .media-shell {
          overflow: hidden;
        }

        .media-shell img {
          transition: transform 380ms ease;
        }

        .material-card:hover .media-shell img {
          transform: scale(1.06);
        }

        @keyframes viewModeSwitch {
          0% {
            opacity: 0;
            transform: scale(0.96, 1.04);
          }
          60% {
            opacity: 1;
            transform: scale(1.01, 0.99);
          }
          100% {
            opacity: 1;
            transform: scale(1, 1);
          }
        }

        @keyframes cardReveal {
          0% {
            opacity: 0;
            transform: translateY(10px) scale(0.985);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .mode-button,
          .material-card,
          .media-shell img,
          .view-grid > * {
            animation: none;
            transition: none;
          }

          .view-mode-switch {
            animation: none;
          }
        }
      `}</style>
    </section>
  );
}

export default function EstudianteMaterialesPage() {
  return (
    <Suspense fallback={<section className="p-4"><h2 className="text-lg font-semibold">Cargando…</h2></section>}>
      <EstudianteMaterialesContent />
    </Suspense>
  );
}
