"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { materialsApi, type Syllabus } from "@/lib/materialsApi";
import { academicApi, type Subject, type Group, type Grade } from "@/lib/academicApi";
import { getErrorMessage } from "@/lib/errors";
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
  { value: "ACTIVO", label: "Activo" },
  { value: "ARCHIVADO", label: "Archivado" },
] as const;

type SyllabusSections = {
  objetivos: string;
  contenidos: string;
  actividades: string;
  evaluacion: string;
  recursos: string;
  notas: string;
};

const EMPTY_SECTIONS: SyllabusSections = {
  objetivos: "",
  contenidos: "",
  actividades: "",
  evaluacion: "",
  recursos: "",
  notas: "",
};

const normalizeHeader = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const HEADER_TO_KEY: Record<string, keyof SyllabusSections> = {
  objetivos: "objetivos",
  contenidos: "contenidos",
  actividades: "actividades",
  evaluacion: "evaluacion",
  recursos: "recursos",
  notas: "notas",
};

const SECTION_TITLES: Record<keyof SyllabusSections, string> = {
  objetivos: "Objetivos",
  contenidos: "Contenidos",
  actividades: "Actividades",
  evaluacion: "Evaluacion",
  recursos: "Recursos",
  notas: "Notas",
};

const parseSyllabusContent = (content?: string | null): SyllabusSections => {
  if (!content?.trim()) return { ...EMPTY_SECTIONS };
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const sections: SyllabusSections = { ...EMPTY_SECTIONS };
  let current: keyof SyllabusSections | null = null;
  let foundHeaders = false;

  for (const line of lines) {
    const headerMatch = line.match(/^##\s+(.+)$/);
    if (headerMatch) {
      const mapped = HEADER_TO_KEY[normalizeHeader(headerMatch[1])];
      if (mapped) {
        current = mapped;
        foundHeaders = true;
        continue;
      }
    }

    if (current) {
      sections[current] = sections[current] ? `${sections[current]}\n${line}` : line;
    } else {
      sections.notas = sections.notas ? `${sections.notas}\n${line}` : line;
    }
  }

  if (!foundHeaders) return { ...EMPTY_SECTIONS, notas: content.trim() };
  (Object.keys(sections) as Array<keyof SyllabusSections>).forEach((key) => {
    sections[key] = sections[key].trim();
  });
  return sections;
};

const hasStructuredSyllabusContent = (content?: string | null): boolean => {
  if (!content?.trim()) return false;
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  return lines.some((line) => {
    const headerMatch = line.match(/^##\s+(.+)$/);
    if (!headerMatch) return false;
    return Boolean(HEADER_TO_KEY[normalizeHeader(headerMatch[1])]);
  });
};

export default function DocenteSyllabusDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);

  const [syllabus, setSyllabus] = useState<Syllabus | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [groups, setGroups] = useState<Array<Group & { grade?: Grade }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!Number.isFinite(id) || id <= 0) {
        setError("El identificador del temario no es válido.");
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setError(null);
        const [syllabusData, subjectsData, groupsData] = await Promise.all([
          materialsApi.getSyllabus(id),
          academicApi.listSubjects(),
          academicApi.listGroups(),
        ]);
        setSyllabus(syllabusData);
        setSubjects(subjectsData);
        setGroups(groupsData);
      } catch (err) {
        const status = typeof err === "object" && err !== null && "response" in err
          ? (err as { response?: { status?: number } }).response?.status
          : undefined;
        setError(status === 404 ? "No se encontró el temario." : getErrorMessage(err, "No se pudo cargar el temario"));
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [id]);

  const subjectName = syllabus
    ? subjects.find((subject) => subject.id === syllabus.subjectId)?.nombre ?? `Materia #${syllabus.subjectId}`
    : "";

  const groupName = syllabus
    ? groups.find((group) => group.id === syllabus.groupId)?.nombre ?? `Grupo #${syllabus.groupId}`
    : "";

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
        <p className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">{error}</p>
      ) : syllabus ? (
        <article className="space-y-6">
          <p id="tour-tem-det-meta" className="text-sm text-rec-text-secondary">
            Periodo {syllabus.period?.trim() || "no definido"} · duración {syllabus.duration?.trim() || "no especificada"} · {statusLabel}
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
