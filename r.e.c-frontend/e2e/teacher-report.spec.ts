import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import type { ClosedGroupAcademicOverview, GroupAcademicOverview, StudentAcademicRecord } from "../lib/performanceApi";
import { activeAssignments, buildClosedReport, buildReport, needsCategories } from "../lib/teacherReport";
import { reportWorkbook } from "../lib/teacherReportExcel";
import { displayName, loadE2eFixture } from "./fixtures/load-fixture";
import { dismissWelcomeIfPresent } from "./fixtures/dismiss-welcome";

const group = { id: 91, nombre: "B", grade: { id: 9, nombre: "Noveno" } };
const subject = { id: 14, nombre: "Ciencias" };
const assignment = { id: 1, group, subject };
const second = { id: 2, group: { ...group, id: 92, nombre: "A" }, subject: { id: 15, nombre: "Artes" } };
const assignmentPath = "**/api/rec/academic/teachers/*/assignments";
const groupPath = "**/api/rec/performance/groups/*/students-academic?*";

function record(pairs: [number, number | null][], final: number | null = null): StudentAcademicRecord {
  return {
    id: "interno", subject, subjectId: subject.id, updatedAt: "2026-11-01",
    evaluaciones: pairs.map(([nota, porcentaje], i) => ({
      evaluationId: 31 + i, orden: i + 1, termSlot: 2, titulo: "Actividad", tipo: "PARCIAL", nota, porcentaje,
    })),
    notaFinal: final, promedioMateria: null, progresoMateria: null, finalOverride: final,
    finalSource: final === null ? "NONE" : "OVERRIDE", observaciones: "Privada",
    inasistenciasJustificadas: 1, inasistenciasInjustificadas: 0,
  };
}

function overview(): GroupAcademicOverview {
  const grades = [record([[2, 80], [4, 20]]), record([[0, null]]), record([]), record([[2.8, null]], 3), null];
  return {
    group, subjects: [subject], academicPeriod: { id: 7, nombre: "Año escolar 2026", estado: "ACTIVE", codigo: null },
    gradingMode: "SIMPLE",
    stats: { totalStudents: 5, passingThreshold: 3, approvedCount: 4, groupAverage: 4, approvalRate: 80, coverageCount: 5 },
    students: grades.map((grade, i) => ({
      student: {
        id: i + 1, nombres: ["Laura", "Juan", "María", "Iván", "Clara"][i],
        apellidos: ["Acosta", "Bernal", "Castro", "Díaz", "=SUM(1,1)"][i], email: "oculto@example.test",
      },
      promedioGeneral: 4,
      records: grade ? [grade, { ...record([], 5), subjectId: 20 }] : [],
      legacyRecords: grade ? [] : [record([], 3.5)],
    })),
  };
}

test("Modelo de reporte separa el corte, el ajuste y los registros históricos", () => {
  const data = overview();
  const report = buildReport(data, assignment, "2");
  expect(report).toMatchObject({ total: 5, graded: 3, average: 1.73, counts: { meets: 0, risk: 3, missing: 2 } });
  expect(report.distribution.map(bucket => bucket.score)).toEqual([0, 2.4, 2.8]);
  expect(report.rows.find(r => r.studentId === 4)).toMatchObject({ score: 2.8, manual: true, final: 3 });
  expect(report.rows.find(r => r.studentId === 5)).toMatchObject({ score: null, final: null, justified: null });
  expect(buildReport(data, assignment, "all").counts.meets).toBe(1);
  expect(buildReport(data, assignment, "1").average).toBeNull();
  expect(activeAssignments([assignment, assignment, { ...second, teacherId: 2 }, { ...second, curriculumActive: false }], 1)).toEqual([assignment]);
  expect(() => buildReport(data, second, "2")).toThrow(/asignación/);
  data.students.pop();
  expect(() => buildReport(data, assignment, "2")).toThrow(/incompletos/);
  data.students.push(data.students[0]);
  expect(() => buildReport(data, assignment, "2")).toThrow(/repetidos/);
});

test("Modelo por competencias usa la definitiva y los pesos de las categorías para cada corte", () => {
  const data = overview();
  data.gradingMode = "COMPETENCY";
  data.competencyWeights = { COGNITIVE: 20, PROCEDURAL: 80 };
  expect(needsCategories(data, subject.id, "all")).toBe(true);
  expect(() => buildReport(data, assignment, "2")).toThrow(/categorías/);
  const report = buildReport(data, assignment, "2", [{
    id: 1, groupId: group.id, subjectId: subject.id, subject,
    academicEvaluations: ["PROCEDURAL", "COGNITIVE"].map((category, i) => ({
      id: 32 - i, titulo: "Actividad", tipo: "PARCIAL", orden: i, porcentaje: null, termSlot: 2, competencyCategory: category,
    })),
  }]);
  expect(report.rows.find(r => r.studentId === 1)?.score).toBe(3.6);
  for (const entry of data.students) {
    for (const e of entry.records[0]?.evaluaciones ?? []) {
      e.competencyCategory = e.evaluationId === 31 ? "COGNITIVE" : "PROCEDURAL";
    }
  }
  expect(needsCategories(data, subject.id, "2")).toBe(false);
  expect(buildReport(data, assignment, "2")).toEqual(report);
  expect(buildReport(data, assignment, "all").average).toBe(2.2);
  data.competencyWeights = { COGNITIVE: 100 };
  expect(buildReport(data, assignment, "2").rows.find(r => r.studentId === 1)?.score).toBe(2);
  // Explicit unassigned templates remain part of the whole period only,
  // even when the historical display order looks like a cut.
  const first = data.students[0].records[0].evaluaciones![0];
  first.termSlot = null;
  expect(buildReport(data, assignment, "1").rows.find(r => r.studentId === 1)?.score).toBeNull();
  expect(buildReport(data, assignment, "2").rows.find(r => r.studentId === 1)?.score).toBeNull();
  expect(buildReport(data, assignment, "all").rows.find(r => r.studentId === 1)?.score).toBe(2);
  data.competencyWeights = { COGNITIVE: -10, PROCEDURAL: 110 };
  expect(() => buildReport(data, assignment, "2")).toThrow(/pesos/);
});

async function prepare(page: Page) {
  const data = overview();
  const state = { data, assignments: [assignment, second] };
  await page.route(assignmentPath, r => r.fulfill({ json: state.assignments }));
  await page.route(groupPath, r => r.fulfill({ json: state.data }));
  await page.goto("/docente/reportes");
  await dismissWelcomeIfPresent(page);
  await page.getByRole("combobox", { name: "Corte", exact: true }).selectOption("2");
  await expect(page.getByText("1,73", { exact: true })).toBeVisible({ timeout: 15_000 });
  return state;
}

async function downloadBook(page: Page) {
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar Excel" }).click();
  const file = await event;
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(await file.path());
  return book;
}

test("Informe por corte descarga un Excel íntegro incluso al buscar un solo estudiante", async ({ page }) => {
  test.setTimeout(90_000);
  await prepare(page);
  await expect(page.getByText("60 %", { exact: true })).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  }
  await page.getByLabel("Filtrar por estado").selectOption("missing");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.getByLabel("Filtrar por estado").selectOption("all");
  await page.getByLabel("Buscar estudiante").fill("diaz");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const book = await downloadBook(page);
  expect(book.worksheets.map(s => s.name)).toEqual(["Estudiantes", "Resumen"]);
  const detail = book.worksheets[0];
  expect(detail.actualRowCount).toBe(9);
  const names = detail.getColumn(1).values;
  const row = (name: string) => detail.getRow(names.indexOf(name));
  expect(row("Bernal, Juan").getCell(2).value).toBe(0);
  expect(row("Castro, María").getCell(2).value).toBeNull();
  expect(row("Díaz, Iván").getCell(4).value).toBe(3);
  expect(row("Díaz, Iván").getCell(5).value).toBe("Manual");
  expect(row("=SUM(1,1), Clara").getCell(1).type).toBe(ExcelJS.ValueType.String);
  expect(row("=SUM(1,1), Clara").getCell(4).value).toBeNull();
  expect(JSON.stringify(detail.getSheetValues())).not.toMatch(/oculto@|Privada|interno"|3\.5/);
  expect(book.worksheets[1].getCell("B7").value).toBe(1.73);
  expect(book.worksheets[1].getCell("B11").value).toBe(0.6);
  expect(book.worksheets[1].getCell("A19").value).toBe(0);
});

test("Exportación se cancela ante cambios, fallos y retiro de la materia", async ({ page }) => {
  test.setTimeout(75_000);
  let downloads = 0;
  page.on("download", () => { downloads++; });
  const state = await prepare(page);
  const button = page.getByRole("button", { name: "Descargar Excel" });
  state.data.students[0].records[0] = record([[5, null]]);
  await button.click();
  await expect(page.getByText(/Los datos cambiaron/)).toBeVisible({ timeout: 20_000 });
  await page.route(groupPath, r => r.fulfill({ status: 503, json: {} }), { times: 1 });
  await button.click();
  await expect(page.getByText(/Descarga cancelada/)).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(0);
  await page.getByRole("button", { name: "Reintentar consulta" }).click();
  await expect(button).toBeEnabled();
  state.assignments = [second];
  await button.click();
  await expect(page.getByText(/asignación ya no está disponible/)).toBeVisible();
  await expect(button).toHaveCount(0);
  expect(downloads).toBe(0);
});

test("Aislamiento entre grupos, período cerrado y respuesta tardía", async ({ page }) => {
  const state = await prepare(page);
  const delayed = page.waitForRequest(groupPath);
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route(groupPath, async r => {
    await hold;
    await r.fulfill({ json: overview() });
  }, { times: 1 });
  await page.getByRole("combobox", { name: "Corte", exact: true }).selectOption("1");
  await delayed;
  state.data = { ...overview(), group: second.group, subjects: [second.subject],
    academicPeriod: { id: 8, nombre: "Anterior", codigo: null, estado: "CLOSED" } };
  await page.getByRole("combobox", { name: "Grupo", exact: true }).selectOption("92");
  await expect(page.getByText(/No hay un período activo/)).toBeVisible();
  release();
  await expect(page.getByRole("combobox", { name: "Materia", exact: true })).toHaveValue("15");
  await expect(page.locator("tbody tr")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Descargar Excel" })).toHaveCount(0);
});

test("El profesor abre Reportes desde su menú y descarga la matrícula de prueba", async ({ page }) => {
  test.setTimeout(90_000);
  const fixture = loadE2eFixture();
  await page.goto("/docente");
  await dismissWelcomeIfPresent(page);
  await page.locator('#nav-docente-reportes').click();
  await expect(page).toHaveURL(/\/docente\/reportes$/);
  await page.getByRole("combobox", { name: "Grupo", exact: true }).selectOption({ label: fixture.grade + " · " + fixture.group });
  await page.getByRole("combobox", { name: "Materia", exact: true }).selectOption({ label: fixture.subject });
  const target = displayName(fixture.users.estudiante);
  await expect(page.locator("tbody tr").filter({ hasText: target })).toContainText("3,70");
  const book = await downloadBook(page);
  const names = book.worksheets[0].getColumn(1).values;
  expect(names.filter(n => n === target)).toHaveLength(1);
  expect(book.worksheets[0].getRow(names.indexOf(target)).getCell(4).value).toBe(3.7);
});

const periodsPath = "**/api/rec/academic/periods?*";
const closedPath = "**/api/rec/performance/groups/*/closed-periods/*/students-academic";
const frozenWeights = { COGNITIVE: 30, PROCEDURAL: 30, ATTITUDINAL: 30, SELF_EVAL: 5, CO_EVAL: 5 };

function closedOverview(): ClosedGroupAcademicOverview {
  const current = overview();
  const raw = record([[5,30], [1,30], [3,30], [3,5], [3,5]]);
  const rows = [ { ...raw, promedioMateria: 3 }, { ...raw, notaFinal: 0, finalOverride: 0, promedioMateria: 3 },
    { ...raw, notaFinal: 4, finalOverride: 4, promedioMateria: 3 }, { ...raw, promedioMateria: null }, null ];
  return {
    readOnly: true, scope: "ASSIGNED_SUBJECTS", gradingPolicyStatus: "FROZEN",
    group, subjects: [subject], academicPeriod: {
      id: 8, nombre: "Histórico 2025", codigo: "H25", estado: "CLOSED", fechaCierre: "2025-12-15T12:00:00Z",
    },
    gradingMode: "COMPETENCY", gradeScaleMax: 5, competencyWeights: frozenWeights,
    stats: { totalStudents: 5, passingThreshold: 3, approvedCount: 2, groupAverage: 2.33, approvalRate: 40, coverageCount: 3 },
    students: current.students.map(({ student, ...entry }, i) => ({
      ...entry, student: { id: student.id, nombres: student.nombres, apellidos: student.apellidos },
      records: rows[i] ? [rows[i]!] : [], legacyRecords: [record([], 5)],
    })),
  };
}

test("Histórico usa sólo resultados canónicos de cierre, valida contexto y conserva cero/definitiva", async () => {
  const data = closedOverview();
  for (const mode of ["COMPETENCY", "SIMPLE"]) {
    data.gradingMode = mode;
    const report = buildClosedReport(data, assignment, 8);
    expect(report).toMatchObject({ periodId: 8, slot: "all", history: { scale: 5 }, total: 5, graded: 3, average: 2.33,
      counts: { meets: 2, risk: 1, missing: 2 } });
    expect(report.rows.find(r => r.studentId === 1)?.score).toBe(3);
    expect(report.rows.find(r => r.studentId === 2)?.score).toBe(0);
    expect(report.rows.find(r => r.studentId === 3)?.score).toBe(4);
    expect(report.rows.find(r => r.studentId === 4)?.score).toBeNull();
    expect(report.rows.find(r => r.studentId === 5)?.score).toBeNull();
  }
  data.gradingMode = "COMPETENCY";
  // Even if a weight configuration would produce another number, the export
  // consumes the response's verified canonical result, not the raw marks.
  const different = { ...data, competencyWeights: { COGNITIVE: 60, PROCEDURAL: 10, ATTITUDINAL: 20, SELF_EVAL: 5, CO_EVAL: 5 } };
  expect(buildClosedReport(different, assignment, 8).rows.find(r => r.studentId === 1)?.score).toBe(3);
  expect(buildClosedReport(different, assignment, 8)).not.toEqual(buildClosedReport(data, assignment, 8));
  const otherPeriod = { ...data, academicPeriod: { ...data.academicPeriod, id: 9 }, stats: { ...data.stats, passingThreshold: 4 } };
  expect(buildClosedReport(otherPeriod, assignment, 9).counts.meets).toBe(1);
  expect(() => buildClosedReport(data, assignment, 9)).toThrow(/asignación/);
  expect(() => buildClosedReport(data, second, 8)).toThrow(/asignación/);
  expect(() => buildClosedReport({ ...data, scope: "RETAINED_GROUP" }, assignment, 8)).toThrow(/asignación/);
  expect(() => buildClosedReport({ ...data, academicPeriod: { ...data.academicPeriod, estado: "ACTIVE" } }, assignment, 8)).toThrow(/asignación/);
  expect(() => buildClosedReport({ ...data, gradingPolicyStatus: "UNVERIFIED" }, assignment, 8)).toThrow(/conciliar/);
  expect(() => buildClosedReport({ ...data, stats: { ...data.stats, passingThreshold: null } }, assignment, 8)).toThrow(/incompletos/);
  expect(() => buildClosedReport({ ...data, gradeScaleMax: undefined }, assignment, 8)).toThrow(/incompletos/);
  expect(() => buildClosedReport({ ...data, competencyWeights: { COGNITIVE: 90 } }, assignment, 8)).toThrow(/pesos/);
  expect(() => buildClosedReport({ ...data, academicPeriod: { ...data.academicPeriod, fechaCierre: null } }, assignment, 8)).toThrow(/incompletos/);
  expect(() => buildReport(data as unknown as GroupAcademicOverview, assignment, "all")).toThrow(/período activo/);
  // Exercise the actual XLSX writer in both historical modes independently
  // of browser and network; reopening the bytes must preserve 0 and null.
  for (const mode of ["COMPETENCY", "SIMPLE"]) {
    const bytes = await reportWorkbook(buildClosedReport({ ...data, gradingMode: mode }, assignment, 8), new Date("2027-01-02T08:00:00Z"));
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await bytes.arrayBuffer());
    const detail = book.worksheets[0];
    const names = detail.getColumn(1).values;
    expect(detail.getRow(names.indexOf("Acosta, Laura")).getCell(2).value).toBe(3);
    expect(detail.getRow(names.indexOf("Bernal, Juan")).getCell(2).value).toBe(0);
    expect(detail.getRow(names.indexOf("Castro, María")).getCell(2).value).toBe(4);
    expect(detail.getRow(names.indexOf("Díaz, Iván")).getCell(2).value).toBeNull();
    expect(book.worksheets[1].getCell("B7").value).toBe(2.33);
    expect(book.worksheets[1].getCell("A14").value).toMatch(/regla congelada al cierre/);
  }
});

async function prepareClosed(page: Page) {
  const state = { data: closedOverview(), status: 200, assignments: [assignment, second], reads: 0 };
  await page.route(assignmentPath, r => r.fulfill({ json: state.assignments }));
  await page.route(groupPath, r => r.fulfill({ json: overview() }));
  await page.route(periodsPath, r => r.fulfill({ json: {
    data: [state.data.academicPeriod, { id: 9, nombre: "Anterior", codigo: "H24", estado: "CLOSED" },
      { id: 10, nombre: "Borrador", estado: "DRAFT" }],
    meta: { total: 3, page: 1, limit: 100, totalPages: 1 },
  } }));
  await page.route(closedPath, r => {
    state.reads++;
    return r.fulfill({ status: state.status, json: state.status === 200 ? state.data : {} });
  });
  await page.goto("/docente/reportes");
  await dismissWelcomeIfPresent(page);
  const select = page.getByRole("combobox", { name: "Período", exact: true });
  await expect(select.locator('option[value="8"]')).toHaveCount(1);
  await expect(select.locator('option[value="10"]')).toHaveCount(0);
  await select.selectOption("8");
  await expect(page.getByText(/Cerrado · Regla congelada/)).toBeVisible({ timeout: 15_000 });
  return state;
}

test("Histórico docente explícito: Excel usa notas congeladas y matrícula retenida", async ({ page }) => {
  test.setTimeout(90_000);
  const state = await prepareClosed(page);
  await expect(page.getByRole("combobox", { name: "Corte", exact: true })).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Corte", exact: true })).toHaveValue("all");
  await expect(page.getByText("2,33", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 860 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  await page.getByLabel("Buscar estudiante").fill("Acosta");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const reads = state.reads;
  const book = await downloadBook(page);
  expect(state.reads).toBeGreaterThan(reads);
  const detail = book.worksheets[0];
  expect(detail.actualRowCount).toBe(9);
  expect(detail.getCell("A1").value).toMatch(/histórico/);
  expect(detail.getCell("A2").value).toMatch(/CERRADO · Regla congelada/);
  const names = detail.getColumn(1).values;
  expect(detail.getRow(names.indexOf("Acosta, Laura")).getCell(2).value).toBe(3);
  expect(detail.getRow(names.indexOf("Bernal, Juan")).getCell(2).value).toBe(0);
  expect(detail.getRow(names.indexOf("Castro, María")).getCell(2).value).toBe(4);
  expect(detail.getRow(names.indexOf("Díaz, Iván")).getCell(2).value).toBeNull();
  expect(book.worksheets[1].getCell("B7").value).toBe(2.33);
  expect(book.worksheets[1].getCell("A14").value).toMatch(/regla congelada al cierre/);
  expect(JSON.stringify(detail.getSheetValues())).not.toMatch(/oculto@|Privada|interno"/);
});

test("Histórico cancela Excel ante revocación, regla sin evidencia y cambio de período", async ({ page }) => {
  test.setTimeout(90_000);
  const state = await prepareClosed(page);
  let downloads = 0;
  page.on("download", () => { downloads++; });
  const button = page.getByRole("button", { name: "Descargar Excel" });
  state.data.students[0].records[0].notaFinal = 4;
  await button.click();
  await expect(page.getByText(/Los datos cambiaron/)).toBeVisible({ timeout: 20_000 });
  expect(downloads).toBe(0);
  state.data.gradingPolicyStatus = "UNVERIFIED";
  await button.click();
  await expect(page.getByRole("alert").filter({ hasText: "conciliar" })).toBeVisible();
  await expect(button).toHaveCount(0);
  await expect(page.locator("tbody tr")).toHaveCount(0);
  state.data.gradingPolicyStatus = "FROZEN";
  await page.getByRole("button", { name: "Reintentar consulta" }).click();
  await expect(button).toBeEnabled();
  state.status = 403;
  await button.click();
  await expect(page.getByRole("alert").filter({ hasText: "asignación ya no está disponible" })).toBeVisible();
  await expect(button).toHaveCount(0);
  state.status = 200;
  await page.getByRole("button", { name: "Reintentar consulta" }).click();
  await expect(button).toBeEnabled();
  // An export revalidation may still be in flight when the period changes.
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route(closedPath, async r => {
    await hold;
    await r.fulfill({ json: state.data }).catch(() => { /* aborted on selection change */ });
  }, { times: 1 });
  const late = page.waitForRequest(closedPath);
  await button.click();
  await late;
  await page.getByRole("combobox", { name: "Período", exact: true }).selectOption("active");
  await expect(button).toBeEnabled();
  release();
  await page.getByRole("combobox", { name: "Período", exact: true }).selectOption("9");
  await expect(page.getByRole("alert").filter({ hasText: "asignación ya no está disponible" })).toBeVisible(); // server returned H25 instead of H24
  await expect(page.locator("tbody tr")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Período", exact: true }).selectOption("active");
  await expect(button).toBeEnabled();
  await expect(page.getByRole("combobox", { name: "Corte", exact: true })).toBeEnabled();
  expect(downloads).toBe(0);
});
