import type { CreateUserDto } from "./usersApi";

export const IMPORT_LIMIT = 200;
export const IMPORT_BYTE_LIMIT = 2 * 1024 * 1024;
export const IMPORT_ROLES = ["ESTUDIANTE", "PROFESOR", "SECRETARIA"] as const;
type ImportRole = (typeof IMPORT_ROLES)[number];
export type ImportRow = Omit<CreateUserDto, "role"> & { role: string; row: number };

export function parseImportRole(value: string): ImportRole | undefined {
  return IMPORT_ROLES.find((role) => role === value.trim().toUpperCase());
}

const stringify = (value: unknown) => typeof value === "string" ? value : "";
function normalizeRow(data: Record<string, unknown>, row: number): ImportRow {
  return {
    nombres: stringify(data.nombres).trim(),
    apellidos: stringify(data.apellidos).trim(),
    email: stringify(data.email).trim().toLowerCase(),
    role: stringify(data.role).trim().toUpperCase(),
    // Preserve intentional spaces; do not alter credentials.
    password: stringify(data.password) || undefined,
    row,
  };
}

function enforceLimit<T>(rows: T[]): T[] {
  if (rows.length > IMPORT_LIMIT) throw new Error(`El archivo supera ${IMPORT_LIMIT} usuarios. Divídelo en archivos más pequeños.`);
  if (!rows.length) throw new Error("El archivo no contiene usuarios.");
  return rows;
}

/** RFC-style quoted fields, embedded newlines, escaped quotes and common
 * Colombian Excel semicolon CSV. Reject malformed rows instead of shifting fields. */
function csvRecords(text: string): { cells: string[]; row: number }[] {
  const input = text.replace(/^\uFEFF/, "");
  const delimiter = input.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
  const records: { cells: string[]; row: number }[] = [];
  let row = 1, rowStart = 1, cells: string[] = [], cell = "", quoted = false, closedQuote = false;
  const finishCell = () => { cells.push(cell); cell = ""; closedQuote = false; };
  const finishRecord = () => {
    finishCell();
    if (cells.some((v) => v.trim())) {
      records.push({ cells, row: rowStart });
      if (records.length > IMPORT_LIMIT + 1) throw new Error(`Máximo ${IMPORT_LIMIT} usuarios por archivo.`);
    }
    cells = [];
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; closedQuote = true; }
      } else { cell += ch; if (ch === "\n") row++; }
    } else if (ch === delimiter) finishCell();
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      finishRecord(); row++; rowStart = row;
    } else if (closedQuote) {
      if (ch !== " " && ch !== "\t") throw new Error(`CSV inválido en fila ${row}: texto después de comillas.`);
    } else if (ch === '"') {
      if (cell.trim()) throw new Error(`CSV inválido en fila ${row}: comillas inesperadas.`);
      cell = ""; quoted = true;
    } else cell += ch;
  }
  if (quoted) throw new Error(`CSV inválido en fila ${rowStart}: comillas sin cerrar.`);
  if (cell || cells.length || closedQuote) finishRecord();
  return records;
}

function columns(headers: string[]) {
  const keys = headers.map((h) => h.trim().toLowerCase());
  const required = ["nombres", "apellidos", "email", "role"];
  if (required.some((key) => keys.filter((h) => h === key).length !== 1) ||
      keys.filter((h) => h === "password").length > 1) {
    throw new Error("Usa la plantilla: encabezados únicos nombres, apellidos, email y role; password es opcional.");
  }
  return keys;
}

function rowFromCells(keys: string[], cells: string[], row: number) {
  const fields: Record<string, string> = {};
  for (const key of ["nombres", "apellidos", "email", "role", "password"]) {
    fields[key] = cells[keys.indexOf(key)] ?? "";
  }
  return normalizeRow(fields, row);
}

export function parseImportCsv(text: string): ImportRow[] {
  const records = csvRecords(text);
  if (!records.length) throw new Error("CSV vacío.");
  const keys = columns(records[0].cells);
  return enforceLimit(records.slice(1).map(({ cells, row }) => {
    if (cells.length !== keys.length) throw new Error(`La fila ${row} no coincide con las columnas de la plantilla.`);
    return rowFromCells(keys, cells, row);
  }));
}

export function parseImportJson(text: string): ImportRow[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error("El JSON debe ser un arreglo de usuarios.");
  return enforceLimit(data.map((value, idx) => normalizeRow(
    value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}, idx + 1,
  )));
}

export async function parseImportFile(file: File): Promise<ImportRow[]> {
  if (file.size > IMPORT_BYTE_LIMIT) throw new Error("El archivo pesa más de 2 MB. Usa una plantilla sin imágenes ni formatos innecesarios.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) return parseImportCsv(await file.text());
  if (name.endsWith(".json")) return parseImportJson(await file.text());
  if (!name.endsWith(".xlsx")) throw new Error("Formato no soportado. Usa CSV, Excel (.xlsx) o JSON.");
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("Excel vacío.");
  const header = sheet.getRow(1);
  if (header.cellCount > 100 || sheet.rowCount > 10_000) throw new Error("La hoja tiene demasiadas celdas. Usa la plantilla de REC.");
  const keys = columns(Array.from({ length: header.cellCount }, (_, i) => header.getCell(i + 1).text));
  const rows: ImportRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const cells = keys.map((_, i) => row.getCell(i + 1).text);
    if (!cells.some((c) => c.trim())) return;
    rows.push(rowFromCells(keys, cells, rowNumber));
    if (rows.length > IMPORT_LIMIT) throw new Error(`Máximo ${IMPORT_LIMIT} usuarios por archivo.`);
  });
  return enforceLimit(rows);
}

export const validImportEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export function validateImport(rows: ImportRow[], existing: ReadonlySet<string>, succeeded: ReadonlySet<number>) {
  const counts = new Map<string, number>();
  for (const row of rows) if (row.email) counts.set(row.email, (counts.get(row.email) ?? 0) + 1);
  return rows.map((row) => {
    if (succeeded.has(row.row)) return [];
    const errors: string[] = [];
    if (!row.nombres || [...row.nombres].length > 50) errors.push("Nombres: entre 1 y 50 caracteres.");
    if (!row.apellidos || [...row.apellidos].length > 50) errors.push("Apellidos: entre 1 y 50 caracteres.");
    if (!validImportEmail(row.email)) errors.push("Correo inválido.");
    if (!parseImportRole(row.role)) errors.push("Selecciona un rol válido.");
    if (row.password && ([...row.password].length < 8 || new TextEncoder().encode(row.password).length > 72)) {
      errors.push("Contraseña: mínimo 8 caracteres, máximo 72 bytes.");
    }
    if ((counts.get(row.email) ?? 0) > 1) errors.push("Correo duplicado en el archivo.");
    if (existing.has(row.email)) errors.push("Correo ya reservado en tu institución.");
    return errors;
  });
}
