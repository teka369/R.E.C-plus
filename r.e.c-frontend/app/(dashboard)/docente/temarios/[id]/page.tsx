"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import { materialsApi } from "@/lib/materialsApi";
const formatDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const STATUS_OPTIONS = [
  { value: "BORRADOR", label: "Borrador" },
  { value: "ACTIVO", label: "Publicado" },
  { value: "ARCHIVADO", label: "Archivado" },
] as const;

import { EMPTY_SECTIONS, SECTION_TITLES, parseSyllabusContent, hasStructuredSyllabusContent, type SyllabusSections } from "@/lib/syllabus-content";

export default function DocenteSyllabusDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);

  const { user } = useAuth();
  const validId = Number.isSafeInteger(id) && id > 0;
  const load = useCallback((signal: AbortSignal) => materialsApi.getSyllabus(id, signal), [id]);
  const query = useKeyedQuery(validId && user?.id ? `teacher-syllabus:${user.id}:${id}` : null, load);
  const syllabus = query.data;
  const loading = validId && (!user?.id || query.loading);
  const error = !validId ? "El identificador del temario no es válido." :
    query.error ? "No se pudo abrir este temario. Puede estar archivado, sin publicar o fuera de tu grupo." : null;
  const subjectName = syllabus?.subjectName ?? (syllabus ? `Materia #${syllabus.subjectId}` : "");
  const groupName = syllabus?.groupName ?? (syllabus ? `Grupo #${syllabus.groupId}` : "");

  const hasStructuredContent = hasStructuredSyllabusContent(syllabus?.content);
  const sections = hasStructuredContent ? parseSyllabusContent(syllabus?.content) : { ...EMPTY_SECTIONS };
  const singleFieldContent = (syllabus?.content ?? "").trim();

  const statusLabel = STATUS_OPTIONS.find((s) => s.value === (syllabus?.status ?? "BORRADOR"))?.label ?? "Borrador";

  return (
    <section className="space-y-6">
      <header id="tour-tem-det-header" className="flex flex-col gap-3 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mis temarios</p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">{syllabus?.title || (loading ? "Cargando temario…" : "Temario")}</h1>
          <p className="mt-1 text-sm text-rec-text-muted">
            {syllabus ? `${subjectName} · ${groupName} · ${statusLabel}` : "Consulta del contenido guardado."}
          </p>
        </div>
        <Link href="/docente/temarios" className="inline-flex min-h-11 items-center text-sm font-semibold text-rec-primary">
          Volver al listado
        </Link>
      </header>

      {loading ? (
        <p className="text-sm text-rec-text-muted">Cargando temario…</p>
      ) : error ? (
        <p className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">{error}{validId && <button type="button" onClick={query.reload} className="ml-2 underline">Reintentar</button>}</p>
      ) : syllabus ? (
        <article className="space-y-6">
          <p id="tour-tem-det-meta" className="text-sm text-rec-text-secondary">
            Periodo {syllabus.period?.trim() || "sin período vinculado"} · duración {syllabus.duration?.trim() || "no especificada"} · {statusLabel}
          </p>
          <p id="tour-tem-det-fechas" className="text-xs text-rec-text-muted">
            Creado {formatDate(syllabus.createdAt) || "sin fecha"} · actualizado {formatDate(syllabus.updatedAt) || "sin fecha"}
          </p>

          <section id="tour-tem-det-contenido" className="space-y-4">
            <h2 className="text-sm font-semibold text-rec-text-primary">Contenido</h2>

            {hasStructuredContent ? (
              (Object.keys(sections) as Array<keyof SyllabusSections>)
                .filter((key) => sections[key].trim().length > 0)
                .map((key) => (
                  <section key={key}>
                    <h3 className="text-sm font-semibold text-rec-text-primary">{SECTION_TITLES[key]}</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-rec-text-secondary">{sections[key]}</p>
                  </section>
                ))
            ) : (
              <p className="whitespace-pre-wrap text-sm text-rec-text-secondary">{singleFieldContent || "Sin contenido detallado."}</p>
            )}
          </section>
        </article>
      ) : (
        <p className="text-sm text-rec-text-muted">No se encontró el temario.</p>
      )}
    </section>
  );
}
