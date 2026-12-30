"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { academicApi, type TeacherAssignment } from "@/lib/academicApi";
import { materialsApi, type StudyMaterial } from "@/lib/materialsApi";

import { getErrorMessage } from "@/lib/errors";
import { useStudyMaterialListing } from "@/hooks/useStudyMaterialListing";

function DocenteMaterialesContent() {
  const { user } = useAuth();
  const isProfessor = user?.role === "PROFESOR";
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
    try { return localStorage.getItem("teacher-materials-view-mode") === "grid" ? "grid" : "list"; }
    catch { return "list"; }
  });
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const {
    rows: paginatedItems, selectedGroupId, setSelectedGroupId, query, setQuery,
    typeFilter, setTypeFilter, visibilityFilter, setVisibilityFilter, subjectFilter, setSubjectFilter,
    page, setPage, pageSize, setPageSize, loading, error, totalFiltered, totalPages,
    activeFiltersCount, hasActiveFilters, handleResetFilters, reload,
  } = useStudyMaterialListing(true, user?.id ?? "");

  useEffect(() => {
    let abort = false;
    if (!user?.id) return;
    academicApi.listTeacherAssignments(Number(user.id)).then(data => {
      if (!abort) { setAssignments(data); setOptionsError(null); }
    }).catch(() => {
      if (!abort) setOptionsError("No se pudieron cargar tus asignaciones.");
    });
    return () => { abort = true; };
  }, [user?.id, optionsRetry]);

  const groupOptions = useMemo(() => {
    const seen = new Map<number, string>();
    for (const a of assignments) {
      seen.set(a.group.id, `${a.group.grade?.nombre ?? a.group.grade?.id}-${a.group.nombre}`);
    }
    return Array.from(seen.entries()).map(([id, label]) => ({ id, label }));
  }, [assignments]);
  const subjects = useMemo(() => {
    const byId = new Map(assignments.map(a => [a.subject.id, a.subject]));
    return Array.from(byId.values());
  }, [assignments]);

  const handleDeleteConfirm = async () => {
    if (!isProfessor || pendingDeleteId == null || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await materialsApi.deleteStudy(pendingDeleteId);
      setPendingDeleteId(null);
      reload();
    } catch (cause: unknown) {
      setDeleteError(getErrorMessage(cause, "Error al eliminar material"));
    } finally { setDeleting(false); }
  };

  useEffect(() => {
    try { localStorage.setItem("teacher-materials-view-mode", viewMode); } catch { /* unavailable */ }
  }, [viewMode]);

  return (
    <section className="space-y-4">
      <header id="tour-mat-header" className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi jornada</p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Mis materiales</h1>
          <p className="mt-1 text-sm text-rec-text-muted">Recursos que publicaste. Se organizan por materia, grupo, tipo y visibilidad.</p>
          {!loading && !error ? (
            <p className="mt-1 text-xs text-rec-text-muted">
              {totalFiltered === 1 ? "1 material encontrado" : `${totalFiltered} materiales encontrados`} · página {page} de {totalPages}
            </p>
          ) : null}
        </div>
        <Link
          id="tour-mat-crear"
          href="/docente/materiales/crear"
          prefetch={false}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary sm:w-auto"
        >
          Crear material
        </Link>
      </header>

      <div id="tour-mat-filtros" className="space-y-3">
        <label className="block text-sm text-rec-text-secondary">
          Buscar
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Título o descripción" maxLength={120}
            className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-3 text-sm text-rec-text-primary"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setFiltersExpanded((prev) => !prev)}
            className="min-h-11 text-sm font-semibold text-rec-primary"
            aria-expanded={filtersExpanded}
          >
            {filtersExpanded ? "Ocultar filtros" : "Mostrar filtros"}{activeFiltersCount ? ` · ${activeFiltersCount}` : ""}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleResetFilters} disabled={!hasActiveFilters} className="min-h-11 text-sm text-rec-text-secondary disabled:opacity-40">
              Limpiar
            </button>
            <div className="inline-flex rounded-lg border border-rec-border-default p-1">
              <button type="button" onClick={() => setViewMode("list")} aria-pressed={viewMode === "list"} className={`min-h-11 rounded px-3 text-xs ${viewMode === "list" ? "bg-rec-primary text-rec-text-on-primary" : "text-rec-text-secondary"}`}>Lista</button>
              <button type="button" onClick={() => setViewMode("grid")} aria-pressed={viewMode === "grid"} className={`min-h-11 rounded px-3 text-xs ${viewMode === "grid" ? "bg-rec-primary text-rec-text-on-primary" : "text-rec-text-secondary"}`}>Tarjetas</button>
            </div>
          </div>
        </div>
        {filtersExpanded ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <label className="text-xs text-rec-text-muted">
              Grupo
              <select className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-2 text-sm" value={String(selectedGroupId)} onChange={(e) => setSelectedGroupId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Todos</option>
                {groupOptions.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
            </label>
            <label className="text-xs text-rec-text-muted">
              Tipo
              <select className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-2 text-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as StudyMaterial["type"] | "ALL")}>
                <option value="ALL">Todos</option>
                <option value="PDF">PDF</option>
                <option value="VIDEO">Video</option>
                <option value="LINK">Enlace</option>
                <option value="DOC">Documento</option>
                <option value="OTHER">Otro</option>
              </select>
            </label>
            <label className="text-xs text-rec-text-muted">
              Visibilidad
              <select className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-2 text-sm" value={visibilityFilter} onChange={(e) => setVisibilityFilter(e.target.value as StudyMaterial["visibility"] | "ALL")}>
                <option value="ALL">Todas</option>
                <option value="GROUP">Grupo</option>
                <option value="GRADE">Grado</option>
              </select>
            </label>
            <label className="text-xs text-rec-text-muted">
              Materia
              <select className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-2 text-sm" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value === "ALL" ? "ALL" : Number(e.target.value))}>
                <option value="ALL">Todas</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </label>
            <label className="text-xs text-rec-text-muted">
              Por página
              <select className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-2 text-sm" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
                <option value={6}>6</option>
                <option value={12}>12</option>
                <option value={24}>24</option>
              </select>
            </label>
          </div>
        ) : null}
      </div>

      {optionsError && <div role="alert" className="rounded-lg border border-rec-warning-border bg-rec-warning-bg p-3 text-sm">{optionsError} <button type="button" className="min-h-11 underline" onClick={() => setOptionsRetry(n => n + 1)}>Reintentar filtros</button></div>}
      {loading && <p role="status" className="text-sm text-rec-text-muted">Cargando materiales…</p>}
      {error && <div className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">{error} <button type="button" className="min-h-11 underline" onClick={reload}>Reintentar</button></div>}
      {deleteError && <p role="alert" className="text-sm text-rec-danger-text">{deleteError}</p>}

      {!loading && !error ? (
        <div id="tour-mat-list" className="space-y-3">
          {totalFiltered === 0 && !hasActiveFilters ? (
            <p className="text-sm text-rec-text-muted">Todavía no has publicado materiales. Crear material está arriba.</p>
          ) : null}
          {totalFiltered === 0 && hasActiveFilters ? (
            <p className="text-sm text-rec-text-muted">Ningún material coincide con la búsqueda o los filtros.</p>
          ) : null}
          {totalFiltered > 0 ? (
            <div className="flex items-center justify-between gap-2 text-xs text-rec-text-secondary">
              <span>{Math.min((page - 1) * pageSize + 1, totalFiltered)}–{Math.min(page * pageSize, totalFiltered)} de {totalFiltered}</span>
              <span className="flex gap-3">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="min-h-11 font-semibold text-rec-primary disabled:opacity-40">Anterior</button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="min-h-11 font-semibold text-rec-primary disabled:opacity-40">Siguiente</button>
              </span>
            </div>
          ) : null}

          <ul className={viewMode === "grid" ? "grid gap-3 lg:grid-cols-2 xl:grid-cols-3" : "divide-y divide-rec-border-default border-y border-rec-border-default"}>
            {paginatedItems.map((m) => {
              const resourceHref = m.resourceUrl || (m.filePath ? materialsApi.getStudyFileUrl(m.id) : null);
              const typeLabel = m.type === "VIDEO" ? "Video" : m.type === "LINK" ? "Enlace" : m.type === "DOC" ? "Documento" : m.type === "OTHER" ? "Otro" : "PDF";
              return (
                <li key={m.id} className={viewMode === "grid" ? "space-y-2 rounded-lg border border-rec-border-default p-3" : "space-y-2 py-3"}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-rec-text-primary">{m.title}</p>
                      <p className="text-xs text-rec-text-muted">
                        {m.subject?.nombre ?? `Materia #${m.subjectId}`} · {m.group ? `${m.group.grade.nombre}-${m.group.nombre}` : `Grupo #${m.groupId}`} · {typeLabel} · {m.visibility === "GROUP" ? "Grupo" : "Grado"}
                        {typeof m.views === "number" ? ` · ${m.views} vistas` : ""}
                      </p>
                      {m.description ? <p className="mt-1 line-clamp-2 break-words text-sm text-rec-text-secondary">{m.description}</p> : null}
                    </div>
                    <details className="relative shrink-0">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg border border-rec-border-default px-3 text-sm font-medium">Acciones</summary>
                      <div className="absolute right-0 z-10 mt-1 min-w-40 rounded-lg border border-rec-border-default bg-rec-bg-elevated p-1 shadow-sm">
                        <Link href={`/materiales/${m.id}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm">Ver</Link>
                        {isProfessor ? <Link href={`/docente/materiales/editar/${m.id}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm">Editar</Link> : null}
                        {resourceHref ? (
                          <a href={resourceHref} target="_blank" rel="noreferrer" className="block rounded-md px-3 py-2 text-sm text-rec-primary" onClick={() => { void materialsApi.trackStudyDownload(m.id).catch(() => undefined); }}>Abrir recurso</a>
                        ) : null}
                        {isProfessor ? <button type="button" className="block w-full rounded-md px-3 py-2 text-left text-sm text-rec-danger-text" onClick={() => setPendingDeleteId(m.id)}>Eliminar</button> : null}
                      </div>
                    </details>
                  </div>
                  {isProfessor && pendingDeleteId === m.id ? (
                    <p className="flex flex-wrap items-center gap-3 text-sm">
                      <span>¿Eliminar «{m.title}»? No se deshace desde aquí.</span>
                      <button type="button" className="font-semibold text-rec-danger-text" onClick={handleDeleteConfirm} disabled={deleting}>{deleting ? "Eliminando…" : "Sí, eliminar"}</button>
                      <button type="button" className="text-rec-text-secondary" onClick={() => setPendingDeleteId(null)} disabled={deleting}>Cancelar</button>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

    </section>
  );
}

export default function DocenteMaterialesPage() {
  return (
    <Suspense fallback={<section className="p-4"><h2 className="text-lg font-semibold">Cargando…</h2></section>}>
      <DocenteMaterialesContent />
    </Suspense>
  );
}
