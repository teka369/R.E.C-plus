import { expect, test, type Page } from "@playwright/test";
import type { ClosedGroupAcademicOverview, ClosedFinalRectificationInput } from "../lib/performanceApi";
import { buildRectification, rectificationTarget, sameRectificationTarget, verifySecretaryHistory } from "../lib/closedHistory";
import { dismissWelcomeIfPresent } from "./fixtures/dismiss-welcome";

const group = { id: 91, nombre: "B", gradeId: 9, grade: { id: 9, nombre: "Noveno" } };
const subject = { id: 14, nombre: "Ciencias" };
const groupPath = "**/api/rec/academic/groups?*";
const periodsPath = "**/api/rec/academic/periods?*";
const historyPath = "**/api/rec/performance/groups/*/closed-periods/*/students-academic";
const rectifyPath = "**/api/rec/performance/groups/*/closed-periods/*/students/*/subjects/*/rectify-final";
const recordId = "00000000-0000-4000-8000-000000000001";

function overview(): ClosedGroupAcademicOverview {
  return {
    readOnly: true, scope: "RETAINED_GROUP", gradingPolicyStatus: "FROZEN",
    academicPeriod: { id: 8, nombre: "Histórico 2025", codigo: "H25", estado: "CLOSED", fechaCierre: "2025-12-15T12:00:00.000Z" },
    gradeScaleMax: 5, gradingMode: "COMPETENCY", group, subjects: [subject],
    rectification: { status: "AVAILABLE", maxGrade: 5 },
    stats: { totalStudents: 2, passingThreshold: 3, approvedCount: 1, approvalRate: 50, groupAverage: 3, coverageCount: 1 },
    students: [
      { student: { id: 1, nombres: "Laura", apellidos: "Acosta" }, promedioGeneral: 3,
        records: [{ id: recordId, subjectId: subject.id, subject, updatedAt: "2025-12-14T12:00:00.000Z",
          notaFinal: 3, promedioMateria: 3, finalSource: "COMPUTED", finalOverride: null,
          progresoMateria: null, observaciones: "No se muestra en esta tabla",
          inasistenciasJustificadas: 0, inasistenciasInjustificadas: 0, rectificationEligible: true,
          evaluaciones: [{ evaluationId: 1, titulo: "Parcial", orden: 1, tipo: "PARCIAL", nota: 3, porcentaje: 100 }],
        }] },
      { student: { id: 2, nombres: "Juan", apellidos: "Bernal" }, promedioGeneral: null, records: [] },
    ],
  };
}

test("Modelo Secretaría: rectificación exige contexto, regla, elegibilidad y versión; cero es válido", () => {
  const data = verifySecretaryHistory(overview(), 91, 8);
  const target = rectificationTarget(data, 1, 14)!;
  expect(target).toMatchObject({ previous: 3, studentId: 1, subjectId: 14, maxGrade: 5 });
  expect(buildRectification(target, "0", "Rectificación de prueba", "ACTA-DEMO-01")).toEqual({
    expectedRecordId: recordId, expectedUpdatedAt: "2025-12-14T12:00:00.000Z",
    expectedNotaFinal: 3, nuevaDefinitiva: 0, motivo: "Rectificación de prueba", referenciaAutorizacion: "ACTA-DEMO-01",
  });
  expect(buildRectification(target, "4,25", "Rectificación de prueba", "ACTA-DEMO-01").nuevaDefinitiva).toBe(4.25);
  for (const raw of ["", "3", "-1", "6", "1e0", "NaN"]) expect(() => buildRectification(target, raw, "Rectificación de prueba", "ACTA-01")).toThrow();
  expect(() => buildRectification(target, "4", "........", "ACTA-DEMO-01")).toThrow();
  expect(() => buildRectification(target, "4", "Motivo correcto", " ")).toThrow();
  expect(rectificationTarget(data, 2, 14)).toBeNull();
  expect(rectificationTarget({ ...data, rectification: undefined }, 1, 14)).toBeNull();
  expect(rectificationTarget({ ...data, rectification: { status: "SCHOOL_DISABLED", maxGrade: null } }, 1, 14)).toBeNull();
  expect(rectificationTarget({ ...data, gradingPolicyStatus: "UNVERIFIED" }, 1, 14)).toBeNull();
  expect(rectificationTarget({ ...data, scope: "ASSIGNED_SUBJECTS" }, 1, 14)).toBeNull();
  expect(() => verifySecretaryHistory(data, 91, 9)).toThrow();
  expect(() => verifySecretaryHistory({ ...data, students: [data.students[0], data.students[0]] }, 91, 8)).toThrow();
  const changed = overview();
  changed.students[0].records[0].updatedAt = "2025-12-15T12:00:00.000Z";
  expect(sameRectificationTarget(target, rectificationTarget(changed, 1, 14))).toBe(false);
  expect(sameRectificationTarget(target, rectificationTarget(overview(), 1, 14))).toBe(true);
});

async function prepare(page: Page, data = overview(), fromCatalog = false) {
  const state = { data, reads: 0, posts: 0, status: 201, payload: null as ClosedFinalRectificationInput | null };
  await page.route(groupPath, r => r.fulfill({ json: { data: [group], meta: { total: 1, page: 1, limit: 100, totalPages: 1 } } }));
  await page.route(periodsPath, r => r.fulfill({ json: { data: [
    data.academicPeriod, { id: 9, nombre: "Anterior 2024", codigo: "H24", estado: "CLOSED" }, { id: 10, nombre: "Activo", estado: "ACTIVE" },
  ], meta: { total: 3, page: 1, limit: 100, totalPages: 1 } } }));
  await page.route(historyPath, r => {
    state.reads++;
    return r.fulfill({ json: state.data });
  });
  await page.route(rectifyPath, r => {
    state.posts++;
    state.payload = r.request().postDataJSON();
    if (state.status !== 201) return r.fulfill({ status: state.status, json: { message: "No autorizado" } });
    const record = state.data.students[0].records[0];
    record.notaFinal = state.payload!.nuevaDefinitiva;
    record.finalOverride = record.notaFinal; record.finalSource = "OVERRIDE"; record.updatedAt = "2025-12-16T12:00:00.000Z";
    return r.fulfill({ status: 201, json: {
      recordId: record.id, periodId: state.data.academicPeriod.id, notaFinal: record.notaFinal, finalOverride: record.notaFinal,
      finalSource: "OVERRIDE", auditId: 42, updatedAt: record.updatedAt, fecha: record.updatedAt,
    } });
  });
  await page.goto(fromCatalog ? "/secretaria/academico" : "/secretaria/academico/historial");
  await dismissWelcomeIfPresent(page);
  if (fromCatalog) {
    await page.getByRole("link", { name: "Historial de calificaciones", exact: true }).click();
    await expect(page).toHaveURL(/\/secretaria\/academico\/historial$/);
  }
  await expect(page.getByRole("heading", { name: "Historial de calificaciones" })).toBeVisible();
  expect(state.reads).toBe(0);
  await page.getByRole("combobox", { name: "Período cerrado" }).selectOption("8");
  await expect(page.getByRole("combobox", { name: "Período cerrado" }).locator('option[value="10"]')).toHaveCount(0);
  await page.getByRole("combobox", { name: "Grupo", exact: true }).selectOption("91");
  await expect(page.getByRole("heading", { name: "Acosta Laura" })).toBeVisible();
  return state;
}

async function fillReview(page: Page) {
  await page.getByRole("button", { name: "Rectificar definitiva de Acosta Laura" }).click();
  await page.getByLabel("Nueva definitiva").fill("0");
  await page.getByLabel("Motivo de la rectificación").fill("Rectificación de prueba");
  await page.getByLabel("Referencia de autorización escolar").fill("ACTA-DEMO-01");
  await page.getByRole("button", { name: "Revisar rectificación" }).click();
  await expect(page.getByText("Confirma el cambio de 3 a 0.")).toBeVisible();
}

test("Secretaría: historial deshabilitado por defecto, UNVERIFIED conserva notas sin promedios", async ({ page }) => {
  const data = overview();
  data.rectification = { status: "SCHOOL_DISABLED", maxGrade: null };
  const state = await prepare(page, data, true);
  await expect(page.getByText(/Rectificaciones deshabilitadas/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Rectificar definitiva/ })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 850 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  state.data = { ...overview(), gradingPolicyStatus: "UNVERIFIED", academicPeriod: { ...overview().academicPeriod, id: 9 } };
  await page.getByRole("combobox", { name: "Período cerrado" }).selectOption("9");
  await expect(page.getByText(/Requiere conciliación/)).toBeVisible();
  await expect(page.getByText(/Promedio calculado/)).toHaveCount(0);
  await expect(page.getByText(/Definitiva registrada:/).first()).toContainText("3");
  await expect(page.getByRole("button", { name: /Rectificar definitiva/ })).toHaveCount(0);
  expect(state.posts).toBe(0);
});

test("Secretaría: rectifica sólo tras revisión, revalida y conserva auditoría y cero", async ({ page }) => {
  const state = await prepare(page);
  await page.setViewportSize({ width: 320, height: 850 });
  await fillReview(page);
  expect(state.posts).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  const reads = state.reads;
  await page.getByRole("button", { name: "Confirmar rectificación" }).click();
  await expect(page.getByText(/Auditoría #42/)).toBeVisible();
  expect(state.posts).toBe(1);
  expect(state.reads).toBeGreaterThanOrEqual(reads + 2);
  expect(state.payload).toMatchObject({ expectedRecordId: recordId, expectedNotaFinal: 3, nuevaDefinitiva: 0, referenciaAutorizacion: "ACTA-DEMO-01" });
  await expect(page.getByText(/Definitiva registrada:/).first()).toContainText("0");
  await expect(page.getByRole("heading", { name: "Rectificación auditada" })).toHaveCount(0);
});

test("Secretaría: versión obsoleta no envía POST y revocación posterior no reintenta", async ({ page }) => {
  const state = await prepare(page);
  await fillReview(page);
  state.data.students[0].records[0].updatedAt = "2025-12-15T12:00:00.000Z";
  await page.getByRole("button", { name: "Confirmar rectificación" }).click();
  await expect(page.getByText(/El registro o los permisos cambiaron/)).toBeVisible();
  expect(state.posts).toBe(0);
  await fillReview(page);
  state.status = 403;
  await page.getByRole("button", { name: "Confirmar rectificación" }).click();
  await expect(page.getByText(/No se pudo confirmar la rectificación/)).toBeVisible();
  expect(state.posts).toBe(1);
  await expect(page.getByRole("heading", { name: "Acosta Laura" })).toHaveCount(0);
  state.data.rectification = { status: "SCHOOL_DISABLED", maxGrade: null };
  await page.getByRole("button", { name: "Reintentar consulta" }).click();
  await expect(page.getByText(/Rectificaciones deshabilitadas/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Rectificar definitiva/ })).toHaveCount(0);
  expect(state.posts).toBe(1);
});
