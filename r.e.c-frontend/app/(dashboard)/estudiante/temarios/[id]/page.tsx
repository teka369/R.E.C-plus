"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import { materialsApi } from "@/lib/materialsApi";
import { FiTarget, FiBookOpen, FiClipboard, FiCheckSquare, FiLink, FiFileText } from "react-icons/fi";
import type { IconType } from "react-icons";

const formatDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

import { EMPTY_SECTIONS, SECTION_TITLES, parseSyllabusContent, hasStructuredSyllabusContent, type SyllabusSections } from "@/lib/syllabus-content";

const SECTION_ICONS: Record<keyof SyllabusSections, IconType> = {
  objetivos: FiTarget,
  contenidos: FiBookOpen,
  actividades: FiClipboard,
  evaluacion: FiCheckSquare,
  recursos: FiLink,
  notas: FiFileText,
};

export default function EstudianteSyllabusDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);

  const { user } = useAuth();
  const validId = Number.isSafeInteger(id) && id > 0;
  const load = useCallback((signal: AbortSignal) => materialsApi.getSyllabus(id, signal), [id]);
  const query = useKeyedQuery(validId && user?.id ? `student-syllabus:${user.id}:${id}` : null, load);
  const syllabus = query.data;
  const loading = validId && (!user?.id || query.loading);
  const error = !validId ? "El identificador del temario no es válido." :
    query.error ? "No se pudo abrir este temario. Puede estar archivado, sin publicar o fuera de tu grupo." : null;
  const subjectName = syllabus?.subjectName ?? (syllabus ? `Materia #${syllabus.subjectId}` : "");
  const groupName = syllabus?.groupName ?? (syllabus ? `Grupo #${syllabus.groupId}` : "");

  const hasStructuredContent = hasStructuredSyllabusContent(syllabus?.content);
  const sections = hasStructuredContent ? parseSyllabusContent(syllabus?.content) : { ...EMPTY_SECTIONS };
  const singleFieldContent = (syllabus?.content ?? "").trim();

  return (
    <main className="p-4 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <header id="tour-tem-det-header" className="flex flex-col gap-3 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi aprendizaje</p>
            <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">{syllabus?.title || (loading ? "Cargando temario…" : "Temario")}</h1>
            <p className="mt-1 text-sm text-rec-text-muted">{syllabus ? `${subjectName} · ${groupName}` : "Lectura del contenido que publicó tu docente."}</p>
          </div>
          <Link href="/estudiante/temarios" className="inline-flex min-h-11 items-center text-sm font-semibold text-rec-primary">
            Volver al listado
          </Link>
        </header>

        {loading ? (
          <div className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 text-sm text-rec-text-muted">Cargando temario...</div>
        ) : error ? (
          <div role="alert" className="rounded-xl border border-rec-danger-border bg-rec-danger-bg p-4 text-sm text-rec-danger-text">{error}{validId && <button type="button" onClick={query.reload} className="ml-2 underline">Reintentar</button>}</div>
        ) : syllabus ? (
          <article className="rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-5 shadow-sm space-y-4">
            <header>
              <h2 className="text-xl font-semibold text-rec-text-primary">{syllabus.title}</h2>
              <p className="text-sm text-rec-text-muted mt-1">{subjectName} | {groupName}</p>
            </header>

            <div id="tour-tem-det-meta" className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="rounded-lg border border-rec-border-default p-3">
                <p className="text-xs uppercase tracking-wide text-rec-text-subtle">Periodo</p>
                <p className="mt-1 font-medium text-rec-text-primary">{syllabus.period?.trim() || "Sin período vinculado"}</p>
              </div>
              <div className="rounded-lg border border-rec-border-default p-3">
                <p className="text-xs uppercase tracking-wide text-rec-text-subtle">Duración</p>
                <p className="mt-1 font-medium text-rec-text-primary">{syllabus.duration?.trim() || "No especificada"}</p>
              </div>
              <div className="rounded-lg border border-rec-border-default p-3">
                <p className="text-xs uppercase tracking-wide text-rec-text-subtle">Estado</p>
                <p className="mt-1 font-medium text-rec-text-primary">Publicado</p>
              </div>
            </div>

            <div id="tour-tem-det-fechas" className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-rec-border-default p-3">
                <p className="text-xs uppercase tracking-wide text-rec-text-subtle">Creado</p>
                <p className="mt-1 font-medium text-rec-text-primary">{formatDate(syllabus.createdAt) || "-"}</p>
              </div>
              <div className="rounded-lg border border-rec-border-default p-3">
                <p className="text-xs uppercase tracking-wide text-rec-text-subtle">Actualizado</p>
                <p className="mt-1 font-medium text-rec-text-primary">{formatDate(syllabus.updatedAt) || "-"}</p>
              </div>
            </div>

            <section id="tour-tem-det-contenido" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-rec-text-primary uppercase tracking-wide">Contenido del temario</h3>
                <span className="text-xs text-rec-text-subtle">{hasStructuredContent ? "Vista por secciones" : "Vista de campo unico"}</span>
              </div>

              {hasStructuredContent ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {(Object.keys(sections) as Array<keyof SyllabusSections>).map((key) => {
                    const Icon = SECTION_ICONS[key];
                    const wide = key === "recursos" || key === "notas";
                    const fallback = key === "notas" ? "Sin notas adicionales" : "Sin registro";
                    return (
                      <div key={key} className={`rounded-lg border border-rec-border-default bg-rec-bg-base p-3 ${wide ? "md:col-span-2" : ""}`}>
                        <p className="text-xs uppercase text-rec-text-subtle flex items-center gap-1.5">
                          <Icon className="text-rec-text-subtle" />
                          {SECTION_TITLES[key]}
                        </p>
                        <p className="text-sm text-rec-text-primary whitespace-pre-wrap mt-1">{sections[key] || fallback}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-rec-border-default bg-rec-bg-base p-4 text-sm text-rec-text-primary whitespace-pre-wrap max-h-[55vh] overflow-y-auto">
                  {singleFieldContent || "Sin contenido detallado."}
                </div>
              )}
            </section>
          </article>
        ) : (
          <div className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 text-sm text-rec-text-muted">No se encontro el temario.</div>
        )}
      </div>
    </main>
  );
}
