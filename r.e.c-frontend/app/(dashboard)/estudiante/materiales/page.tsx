"use client";
/* eslint-disable @next/next/no-img-element */
import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { materialsApi, type StudyMaterial } from "@/lib/materialsApi";
import { useStudyMaterialListing } from "@/hooks/useStudyMaterialListing";

const TYPE_LABELS: Record<StudyMaterial["type"], string> = {
  PDF: "PDF", VIDEO: "Video", LINK: "Enlace", DOC: "Documento", OTHER: "Otro",
};

function thumbnail(m: StudyMaterial) {
  // A video, link or PDF URL is not an image. Don't download it as a thumbnail.
  if (m.imageUrl && /^(https?:\/\/|data:image\/)/i.test(m.imageUrl)) return m.imageUrl;
  if (m.resourceUrl && /\.(png|jpe?g|webp|avif|gif)(?:[?#]|$)/i.test(m.resourceUrl)) return m.resourceUrl;
  return null;
}

function EstudianteMaterialesContent() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
    try { return localStorage.getItem("student-materials-view-mode") === "grid" ? "grid" : "list"; }
    catch { return "list"; }
  });
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const {
    rows: paginatedMaterials, studentGroup, query, setQuery, typeFilter, setTypeFilter,
    visibilityFilter, setVisibilityFilter, subjectFilter, setSubjectFilter,
    page, setPage, pageSize, setPageSize, loading, error, noGroup,
    totalFiltered, totalPages, activeFiltersCount, hasActiveFilters, handleResetFilters, reload,
  } = useStudyMaterialListing(false, user?.id ?? "");
  const studentSubjects = studentGroup?.subjects ?? [];

  useEffect(() => {
    try { localStorage.setItem("student-materials-view-mode", viewMode); } catch { /* unavailable */ }
  }, [viewMode]);

  return (
    <section className="space-y-4">
      <header id="tour-est-mat-header" className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi aprendizaje</p>
        <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Materiales</h1>
        <p className="mt-1 text-sm text-rec-text-muted">
          {studentGroup ? `Grupo ${studentGroup.label}.` : "Materiales de tu curso."}
          {!loading && !error ? (totalFiltered === 1 ? " 1 material encontrado." : ` ${totalFiltered} materiales encontrados.`) : ""}
        </p>
      </header>

      {/* Filtros */}
      <>
        <label className="block text-sm text-rec-text-secondary">
          Buscar
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Título o descripción" maxLength={120}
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
                className="inline-flex min-h-11 items-center gap-1 border border-rec-border-strong rounded-lg px-2.5 py-1.5 text-sm text-rec-text-secondary hover:bg-rec-bg-muted"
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
                className="min-h-11 px-3 py-1.5 text-sm border border-rec-border-strong rounded hover:bg-rec-bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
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
                  className="min-h-11 w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
                >
                  <option value="ALL">Todos</option>
                  <option value="PDF">PDF</option>
                  <option value="VIDEO">Video</option>
                  <option value="LINK">Enlace</option>
                  <option value="DOC">Documento</option>
                  <option value="OTHER">Otro</option>
                </select>
              </label>

              <label className="text-xs text-rec-text-secondary space-y-1">
                <span className="block">Visibilidad</span>
                <select
                  value={visibilityFilter}
                  onChange={(e) => setVisibilityFilter(e.target.value as StudyMaterial["visibility"] | "ALL")}
                  className="min-h-11 w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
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
                  className="min-h-11 w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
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
                  className="min-h-11 w-full border border-rec-border-strong rounded px-2 py-2 text-sm focus:outline-none focus:border-rec-primary focus:ring-2 focus:ring-rec-success-border"
                >
                  <option value={6}>6</option>
                  <option value={12}>12</option>
                  <option value={24}>24</option>
                </select>
              </label>
            </div>
          )}

          <div className="w-full sm:w-auto sm:ml-auto flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-rec-border-strong bg-rec-bg-elevated p-1">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className={`min-h-11 px-3 text-xs rounded ${viewMode === "list" ? "bg-rec-primary text-rec-text-on-primary" : "text-rec-text-secondary hover:bg-rec-bg-muted"}`}
              >
                Lista
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                className={`min-h-11 px-3 text-xs rounded ${viewMode === "grid" ? "bg-rec-primary text-rec-text-on-primary" : "text-rec-text-secondary hover:bg-rec-bg-muted"}`}
              >
                Tarjetas
              </button>
            </div>
            {!loading && !error && totalFiltered > 0 && (
              <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] rounded bg-rec-bg-muted text-rec-text-secondary border border-rec-border-default">
                Resultados: {totalFiltered}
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

      {loading && <p role="status" className="text-sm text-rec-text-muted">Cargando materiales…</p>}
      {error && <div role="alert" className="rounded-lg border border-rec-danger-border bg-rec-danger-bg p-3 text-sm text-rec-danger-text">
        {noGroup ? "No tienes un grupo asignado. Comunícate con secretaría para revisar tu matrícula." : error}
        <button type="button" className="ml-2 min-h-11 underline" onClick={reload}>Reintentar</button>
      </div>}
      {!loading && !error && (
        <div id="tour-est-mat-list" className="space-y-3">
          {totalFiltered === 0 && (
            <p className="text-sm text-rec-text-muted">
              {hasActiveFilters ? "No hay materiales que coincidan con tu búsqueda y filtros." : "Todavía no hay materiales de tu grupo ni de tu grado."}
            </p>
          )}
          {/* Controles de paginación */}
          {totalFiltered > 0 && (
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-rec-text-secondary">
                Mostrando {Math.min((page - 1) * pageSize + 1, totalFiltered)}–{Math.min(page * pageSize, totalFiltered)} de {totalFiltered}
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-11 px-2 py-1 text-sm border border-rec-border-strong rounded disabled:opacity-50"
                >Anterior</button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-11 px-2 py-1 text-sm border border-rec-border-strong rounded disabled:opacity-50"
                >Siguiente</button>
              </div>
            </div>
          )}
          <ul className={viewMode === "grid" ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" : "divide-y divide-rec-border-default border-y border-rec-border-default"}>
            {paginatedMaterials.map(m => {
              const href = m.resourceUrl || (m.filePath ? materialsApi.getStudyFileUrl(m.id) : null);
              const thumb = thumbnail(m);
              return (
                <li key={m.id} className={viewMode === "grid" ? "min-w-0 overflow-hidden rounded-xl border border-rec-border-default bg-rec-bg-elevated" : "min-w-0 py-3"}>
                  {viewMode === "grid" && thumb && <img src={thumb} alt="" loading="lazy" decoding="async" className="aspect-video w-full object-cover bg-rec-bg-muted" />}
                  <div className={viewMode === "grid" ? "flex min-w-0 flex-col gap-3 p-4" : "flex min-w-0 flex-wrap items-start justify-between gap-3"}>
                    <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                      <p className="text-xs text-rec-text-muted">{m.subject?.nombre ?? `Materia #${m.subjectId}`} · {TYPE_LABELS[m.type]}</p>
                      <h2 className="mt-1 break-words text-sm font-semibold text-rec-text-primary">{m.title}</h2>
                      {m.description && <p className="mt-1 line-clamp-2 break-words text-sm text-rec-text-secondary">{m.description}</p>}
                      <span className="mt-2 inline-flex rounded-full border border-rec-border-default bg-rec-bg-muted px-2 py-1 text-xs text-rec-text-secondary">{m.visibility === "GRADE" ? "Para tu grado" : "Para tu grupo"}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/materiales/${m.id}`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border border-rec-border-default px-3 text-sm font-medium">Ver detalles</Link>
                      {href && <a href={href} target="_blank" rel="noreferrer" onClick={() => { void materialsApi.trackStudyDownload(m.id).catch(() => undefined); }} className="rec-btn-primary inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold">Abrir recurso</a>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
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
