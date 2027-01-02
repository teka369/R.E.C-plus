import type { ClosedFinalRectificationInput, ClosedGroupAcademicOverview } from "./performanceApi";

const safeId = (value: number) => Number.isSafeInteger(value) && value > 0;
const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const utcVersion = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function verifySecretaryHistory(data: ClosedGroupAcademicOverview, groupId: number, periodId: number) {
  if (data?.readOnly !== true || data.scope !== "RETAINED_GROUP" ||
      data.group?.id !== groupId || data.academicPeriod?.id !== periodId ||
      data.academicPeriod.estado !== "CLOSED" ||
      !["FROZEN", "UNVERIFIED"].includes(data.gradingPolicyStatus) ||
      !Array.isArray(data.subjects) || !Array.isArray(data.students)) {
    throw new Error("El historial solicitado no coincide con la respuesta del servidor.");
  }
  if (data.gradingPolicyStatus === "FROZEN" &&
      (typeof data.gradeScaleMax !== "number" || !Number.isFinite(data.gradeScaleMax) || data.gradeScaleMax <= 0 ||
       !["SIMPLE", "COMPETENCY"].includes(data.gradingMode ?? "") ||
       typeof data.stats?.passingThreshold !== "number" || !Number.isFinite(data.stats.passingThreshold) ||
       data.stats.passingThreshold < 0 || data.stats.passingThreshold > data.gradeScaleMax ||
       !data.academicPeriod.fechaCierre || !Number.isFinite(Date.parse(data.academicPeriod.fechaCierre)))) {
    throw new Error("La regla histórica no se pudo verificar.");
  }
  const subjects = new Set<number>();
  const students = new Set<number>();
  for (const subject of data.subjects) {
    if (!safeId(subject?.id) || subjects.has(subject.id)) throw new Error("Materias históricas inconsistentes.");
    subjects.add(subject.id);
  }
  for (const entry of data.students) {
    const id = entry.student?.id;
    if (!safeId(id) || students.has(id) || !Array.isArray(entry.records)) throw new Error("Matrícula histórica inconsistente.");
    students.add(id);
    const seen = new Set<number>();
    for (const record of entry.records) {
      if (!subjects.has(record.subjectId) || record.subject?.id !== record.subjectId || seen.has(record.subjectId))
        throw new Error("Registros históricos inconsistentes.");
      seen.add(record.subjectId);
    }
  }
  return data;
}

export type RectificationTarget = {
  groupId: number; periodId: number; subjectId: number; studentId: number;
  groupName: string; periodName: string; subjectName: string; studentName: string;
  closedAt: string; recordId: string; updatedAt: string; previous: number; maxGrade: number;
};

/** Eligibility is advisory, never the server's permission to write. */
export function rectificationTarget(data: ClosedGroupAcademicOverview, studentId: number, subjectId: number): RectificationTarget | null {
  if (data.readOnly !== true || data.scope !== "RETAINED_GROUP" || data.academicPeriod.estado !== "CLOSED" ||
      data.gradingPolicyStatus !== "FROZEN" || data.rectification?.status !== "AVAILABLE") return null;
  const max = data.rectification.maxGrade;
  if (typeof max !== "number" || !Number.isFinite(max) || max <= 0 || max > 5 ||
      typeof data.gradeScaleMax !== "number" || !Number.isFinite(data.gradeScaleMax) || max > data.gradeScaleMax ||
      !data.academicPeriod.fechaCierre || !Number.isFinite(Date.parse(data.academicPeriod.fechaCierre))) return null;
  const entry = data.students.find(x => x.student.id === studentId);
  const subject = data.subjects.find(x => x.id === subjectId);
  const matching = entry?.records.filter(x => x.subjectId === subjectId);
  const record = matching?.[0];
  if (!subject || !entry || matching?.length !== 1 || !record ||
      record.rectificationEligible !== true || typeof record.notaFinal !== "number" || !Number.isFinite(record.notaFinal) ||
      !validUuid.test(record.id) || !utcVersion.test(record.updatedAt) || !Number.isFinite(Date.parse(record.updatedAt))) return null;
  return {
    groupId: data.group.id, periodId: data.academicPeriod.id, studentId, subjectId,
    groupName: [data.group.grade.nombre, data.group.nombre].join(" · "),
    periodName: data.academicPeriod.nombre, subjectName: subject.nombre,
    studentName: [entry.student.apellidos, entry.student.nombres].filter(Boolean).join(" "),
    closedAt: data.academicPeriod.fechaCierre, recordId: record.id, updatedAt: record.updatedAt,
    previous: record.notaFinal, maxGrade: max,
  };
}

export function buildRectification(target: RectificationTarget, raw: string, reason: string, reference: string): ClosedFinalRectificationInput {
  const text = raw.trim();
  const newGrade = Number(text.replace(",", "."));
  if (!/^\d+(?:[.,]\d+)?$/.test(text) || !Number.isFinite(newGrade) || newGrade < 0 ||
      newGrade > target.maxGrade || newGrade === target.previous)
    throw new Error("Ingresa una definitiva distinta y válida para la escala del cierre.");
  const motivo = reason.trim();
  const referenciaAutorizacion = reference.trim();
  if (motivo.length < 8 || motivo.length > 500 || /\p{C}/u.test(motivo) || !/[\p{L}\p{N}]/u.test(motivo) ||
      referenciaAutorizacion.length < 3 || referenciaAutorizacion.length > 120 ||
      /\p{C}/u.test(referenciaAutorizacion) || !/[\p{L}\p{N}]/u.test(referenciaAutorizacion))
    throw new Error("Completa el motivo (8 a 500 caracteres) y la referencia de autorización (3 a 120).");
  return {
    expectedRecordId: target.recordId, expectedUpdatedAt: target.updatedAt, expectedNotaFinal: target.previous,
    nuevaDefinitiva: newGrade, motivo, referenciaAutorizacion,
  };
}

export function sameRectificationTarget(before: RectificationTarget, after: RectificationTarget | null) {
  return after !== null && JSON.stringify(before) === JSON.stringify(after);
}
