// Shared parser/serializer for teacher editing and both reading views.
export type SyllabusSections = {
  objetivos: string;
  contenidos: string;
  actividades: string;
  evaluacion: string;
  recursos: string;
  notas: string;
};

export const EMPTY_SECTIONS: SyllabusSections = {
  objetivos: "",
  contenidos: "",
  actividades: "",
  evaluacion: "",
  recursos: "",
  notas: "",
};

export const SECTION_TITLES: Record<keyof SyllabusSections, string> = {
  objetivos: "Objetivos",
  contenidos: "Contenidos",
  actividades: "Actividades",
  evaluacion: "Evaluación",
  recursos: "Recursos",
  notas: "Notas",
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

function sectionForHeader(header: string): keyof SyllabusSections | undefined {
  const key = normalizeHeader(header);
  return Object.hasOwn(HEADER_TO_KEY, key) ? HEADER_TO_KEY[key] : undefined;
}

export const parseSyllabusContent = (content?: string | null): SyllabusSections => {
  if (!content?.trim()) return { ...EMPTY_SECTIONS };
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const sections: SyllabusSections = { ...EMPTY_SECTIONS };
  let current: keyof SyllabusSections | null = null;
  let foundHeaders = false;

  for (const line of lines) {
    const headerMatch = line.match(/^##\s+(.+)$/);
    if (headerMatch) {
      const mapped = sectionForHeader(headerMatch[1]);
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

  if (!foundHeaders) {
    return { ...EMPTY_SECTIONS, notas: content.trim() };
  }

  (Object.keys(sections) as Array<keyof SyllabusSections>).forEach((key) => {
    sections[key] = sections[key].trim();
  });
  return sections;
};

export const hasStructuredSyllabusContent = (content?: string | null): boolean => {
  if (!content?.trim()) return false;
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  return lines.some((line) => {
    const headerMatch = line.match(/^##\s+(.+)$/);
    if (!headerMatch) return false;
    return Boolean(sectionForHeader(headerMatch[1]));
  });
};

export const composeSyllabusContent = (sections: SyllabusSections): string | undefined => {
  const orderedKeys: Array<keyof SyllabusSections> = ["objetivos", "contenidos", "actividades", "evaluacion", "recursos", "notas"];
  const blocks = orderedKeys
    .map((key) => ({ key, value: sections[key].trim() }))
    .filter((entry) => entry.value)
    .map((entry) => `## ${SECTION_TITLES[entry.key]}\n${entry.value}`);
  const content = blocks.join("\n\n").trim();
  return content || undefined;
};
