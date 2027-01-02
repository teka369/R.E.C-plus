import type { Worksheet } from "exceljs";
import { calculationNote, results, slotName, type TeacherReport } from "./teacherReport";

const ink = "FF183C30";
const leaf = "FF236B44";
const white = "FFFFFFFF";
const soft = "FFEAF4ED";
const muted = "FF405A51";
const fill = (argb: string) => ({ type: "pattern", pattern: "solid", fgColor: { argb } } as const);

function band(sheet: Worksheet, index: number, end: number, text: string, heading = false) {
  sheet.mergeCells(index, 1, index, end);
  const row = sheet.getRow(index);
  row.height = heading ? 34 : 29;
  const cell = row.getCell(1);
  cell.value = text;
  cell.fill = fill(heading ? ink : soft);
  cell.font = { name: "Calibri", bold: heading, size: heading ? 15 : 11, color: { argb: heading ? white : ink } };
  cell.alignment = { vertical: "middle", wrapText: true, indent: 1 };
}

export async function reportWorkbook(report: TeacherReport, now: Date) {
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  book.creator = "Recedu";
  book.created = now;
  const stamp = new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short",
  }).format(now);
  const context = [report.subject, report.group, report.period, slotName(report.slot),
    ...(report.history ? ["CERRADO · Regla congelada · #" + report.periodId] : [])].join("   /   ");
  const details = book.addWorksheet("Estudiantes", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:4" },
  });
  const summary = book.addWorksheet("Resumen", {
    views: [{ showGridLines: false }], pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  for (const sheet of [details, summary]) {
    sheet.headerFooter.oddFooter = "&LRecedu · Uso interno&R&P / &N";
  }

  [37, 17, 24, 18, 18, 20, 22].forEach((width, i) => { details.getColumn(i + 1).width = width; });
  band(details, 1, 7, report.history ? "Recedu    /    Reporte histórico · sólo lectura" : "Recedu    /    Reporte académico", true);
  band(details, 2, 7, context);
  band(details, 3, 7, "Uso interno docente   ·   Faltas acumuladas del período   ·   Celdas vacías sin dato   ·   " + stamp + " (Bogotá)");
  const header = details.addRow(["Estudiante", report.slot === "all" ? "Nota del período" : slotName(report.slot),
    "Estado", "Definitiva", "Origen", "Faltas justificadas", "Faltas injustificadas"]);
  header.height = 32;
  header.eachCell(cell => {
    cell.font = { bold: true, color: { argb: white } };
    cell.fill = fill(leaf);
    cell.alignment = { vertical: "middle", wrapText: true };
  });

  for (const item of report.rows) {
    // Explicit scalar columns only. A string beginning with '=' stays an XLSX
    // string, never a formula. No email, internal ID, observations or history.
    const row = details.addRow([item.name, item.score, results[item.result], item.final,
      item.final === null ? "Pendiente" : item.manual ? "Manual" : "Calculada",
      item.justified, item.unjustified]);
    row.height = 31;
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.fill = fill(row.number % 2 ? white : "FFF2F7F4");
      cell.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "center", wrapText: true };
      cell.font = { color: { argb: ink } };
      if (col === 2 || col === 4) cell.numFmt = "0.00";
    });
    const state = row.getCell(3);
    state.font = { bold: true, color: { argb: { meets: leaf, missing: muted, risk: "FFA13428" }[item.result] } };
    state.fill = fill({ meets: soft, missing: "FFF0F3F5", risk: "FFFFEDE9" }[item.result]);
  }
  details.autoFilter = { from: "A4", to: "G" + details.rowCount };

  summary.getColumn(1).width = 42;
  summary.getColumn(2).width = 38;
  band(summary, 1, 2, report.history ? "Recedu    /    Resumen histórico de la materia" : "Recedu    /    Resumen del grupo", true);
  band(summary, 2, 2, context);
  if (report.history) summary.getRow(2).height = 44;
  const metrics: [string, number | string | null, string?][] = [
    ["Modalidad", report.competencies ? "Competencias" : "Simple"],
    [report.history ? "Matrículas históricas retenidas" : "Estudiantes matriculados", report.total],
    ["Con nota", report.graded],
    ["Sin nota", report.counts.missing],
    ["Promedio entre quienes tienen nota", report.average, "0.00"],
    [report.history ? "Mínimo al cierre" : "Mínimo del colegio", report.threshold, "0.00"],
    ["Alcanzan el mínimo", report.counts.meets],
    ["En riesgo", report.counts.risk],
    ["Cobertura sobre matrícula", report.total ? report.graded / report.total : null, "0%"],
    [report.history ? "Alcanzan el mínimo / retenidos" : "Aprobación sobre matrícula", report.graded ? report.counts.meets / report.total : null, "0%"],
  ];
  for (const [label, value, format] of metrics) {
    const row = summary.addRow([label, value ?? "Sin dato"]);
    row.height = 24;
    row.eachCell((cell, column) => {
      cell.alignment = { indent: 1, vertical: "middle", horizontal: column === 1 ? "left" : "right" };
      cell.font = { color: { argb: ink }, bold: column === 2 };
      cell.fill = fill(row.number % 2 ? white : soft);
    });
    if (format) row.getCell(2).numFmt = format;
  }
  band(summary, 14, 2, calculationNote(report));
  summary.getRow(14).height = report.history ? 102 : 48;
  const closure = report.history ? " · Cierre: " + new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(report.history.closedAt)) : "";
  band(summary, 15, 2, "Informe interno docente · " + stamp + " (Bogotá)" + closure + " · Sin validez de boletín oficial.");
  if (report.history) summary.getRow(15).height = 44;
  if (report.graded) {
    band(summary, 17, 2, "Distribución de notas", true);
    const titles = summary.addRow(["Nota", "Estudiantes"]);
    titles.font = { bold: true, color: { argb: leaf } };
    for (const { score, count } of report.distribution) {
      const row = summary.addRow([score, count]);
      row.getCell(1).numFmt = "0.00";
      row.height = 20;
      if (row.number % 2) row.eachCell(cell => { cell.fill = fill(soft); });
    }
  }
  return new Blob([await book.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
