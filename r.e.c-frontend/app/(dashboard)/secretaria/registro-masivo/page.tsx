"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { usersApi, type CreateUserDto, type BulkCreateResult } from "@/lib/usersApi";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/errors";
import {
  IMPORT_LIMIT, IMPORT_ROLES, parseImportFile, parseImportRole, validImportEmail, validateImport,
  type ImportRow,
} from "@/lib/bulk-import";

const TEMPLATE = [
  ["nombres", "apellidos", "email", "role"],
  ["Ana", "Romero", "ana.romero@colegio.edu.co", "ESTUDIANTE"],
  ["Carlos", "López", "carlos.lopez@colegio.edu.co", "PROFESOR"],
];
const PAGE_SIZE = 20;
const EMPTY_EMAILS = new Set<string>();
type RowResult = BulkCreateResult["results"][number];

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  // The browser needs the URL until it starts the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvBlob(rows: string[][]) {
  // Quoting prevents commas, newlines and spreadsheet field shifts. These
  // exports contain only our fixed example or validation messages, not passwords.
  return new Blob(["\uFEFF", rows.map((row) => row.map((cell) => '"' + cell.replaceAll('"', '""') + '"').join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
}
async function xlsxBlob(rows: string[][], name: string) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  rows.forEach((row) => sheet.addRow(row));
  return new Blob([await workbook.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export default function RegistroMasivoPage() {
  const { user } = useAuth();
  return <BulkRegistration key={user?.id ?? "loading"} userId={user?.id} />;
}

function BulkRegistration({ userId }: { userId?: string }) {
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [reading, setReading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Map<number, RowResult>>(new Map());
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [fileVersion, setFileVersion] = useState(0);
  const fileRevision = useRef(0);
  const inFlight = useRef(false);

  const succeeded = useMemo(() => new Set([...results].filter(([, result]) => Boolean(result.id)).map(([row]) => row)), [results]);
  const emailKey = useMemo(() => JSON.stringify([...new Set(rows.filter((r) => !succeeded.has(r.row) && validImportEmail(r.email)).map((r) => r.email))].sort()), [rows, succeeded]);
  const loadExisting = useCallback(async (signal: AbortSignal) => {
    const emails = JSON.parse(emailKey) as string[];
    const response = await usersApi.bulkPreflight(emails, signal);
    return new Set(response.existingEmails.map((email) => email.toLowerCase()));
  }, [emailKey]);
  const existing = useKeyedQuery(userId && emailKey !== "[]" ? `import:${userId}:${emailKey}` : null, loadExisting);
  const validation = useMemo(() => validateImport(rows, existing.data ?? EMPTY_EMAILS, succeeded), [rows, existing.data, succeeded]);
  const invalid = rows.filter((r, i) => !succeeded.has(r.row) && validation[i].length > 0).length;
  const eligible = rows.filter((r, i) => !succeeded.has(r.row) && validation[i].length === 0);
  const candidates = selected.size ? eligible.filter((r) => selected.has(r.row)) : eligible;
  const shown = rows.map((row, index) => ({ row, index })).filter(({ index }) => !errorsOnly || validation[index].length > 0);
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const visiblePage = Math.min(page, totalPages);
  const displayed = shown.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE);
  const busy = reading || submitting;
  const verifying = existing.loading || existing.error;

  async function onFile(file: File) {
    if (inFlight.current) return;
    const revision = ++fileRevision.current;
    setReading(true);
    setFileVersion(revision);
    setError(null);
    setRows([]);
    setResults(new Map());
    setSelected(new Set());
    setPage(1);
    setErrorsOnly(false);
    try {
      const parsed = await parseImportFile(file);
      if (revision === fileRevision.current) {
        setRows(parsed);
        existing.reload();
      }
    } catch (cause) {
      if (revision === fileRevision.current) setError(getErrorMessage(cause, "No se pudo leer el archivo"));
    } finally {
      if (revision === fileRevision.current) setReading(false);
    }
  }

  function updateRow(index: number, patch: Partial<Omit<ImportRow, "row">>) {
    // row number is the source line, not a position in the current page.
    setRows((prev) => prev.map((row, i) => i === index ? { ...row, ...patch } : row));
  }

  async function onSubmit() {
    if (inFlight.current || busy || verifying || !candidates.length || !userId) return;
    const submitted = candidates;
    const payload: CreateUserDto[] = submitted.map(({ nombres, apellidos, email, role, password }) => ({
      nombres, apellidos, email, role: parseImportRole(role), password,
    }));
    if (payload.some((row) => !row.role)) return; // never let API default an invalid import role
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const response = await usersApi.bulkCreate(payload);
      setResults((previous) => {
        const next = new Map(previous);
        for (const result of response.results) {
          const row = submitted[result.index];
          if (row) next.set(row.row, result);
        }
        return next;
      });
      setSelected(new Set());
    } catch (cause) {
      setError(getErrorMessage(cause, "No se pudo confirmar el registro") + ". Algunos usuarios podrían haberse creado. Comprueba el resultado en Usuarios antes de reintentar; se volverán a verificar los correos.");
    } finally {
      existing.reload();
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  function toggleRow(row: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(row)) next.delete(row);
      else next.add(row);
      return next;
    });
  }

  function selectPage() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const { row, index } of displayed) {
        if (!validation[index].length && !succeeded.has(row.row)) next.add(row.row);
      }
      return next;
    });
  }

  async function exportXlsx(data: string[][], name: string) {
    setExporting(true);
    try { download(await xlsxBlob(data, name), `${name}.xlsx`); }
    catch { setError("No se pudo generar el Excel. También puedes descargar el CSV."); }
    finally { setExporting(false); }
  }

  const errorRows = [["fila", "detalle"], ...rows.flatMap((row, i) => validation[i].map((issue) => [String(row.row), issue]))];
  const inputClass = "min-h-10 w-full rounded-md border border-rec-border-strong bg-rec-bg-elevated px-2 text-xs";
  const finalResults = [...results.entries()].sort(([a], [b]) => a - b);

  return (
    <section className="sec-page space-y-6">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Registro masivo</h1>
          <p className="sec-subtitle max-w-2xl">Crea hasta {IMPORT_LIMIT} cuentas por archivo. Descarga la plantilla, revisa las filas y registra únicamente las válidas.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="secondary" onClick={() => download(csvBlob(TEMPLATE), "plantilla-usuarios.csv")}>Plantilla CSV</Button>
          <Button variant="secondary" disabled={exporting} onClick={() => void exportXlsx(TEMPLATE, "plantilla-usuarios")}>Plantilla Excel</Button>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">1. Archivo</h2>
        <Input label="Archivo de usuarios" type="file" accept=".csv,.json,.xlsx" disabled={busy || !userId} onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onFile(file);
          e.target.value = "";
        }} />
        <p className="text-xs text-rec-text-muted">CSV, Excel (.xlsx) o JSON. Máximo 2 MB. Indica un rol en cada fila; si no hay contraseña se generará una temporal.</p>
        {finalResults.length > 0 && <p className="text-xs text-rec-warning-text">Guarda los códigos y las contraseñas temporales antes de cargar otro archivo.</p>}
        {reading && <p role="status" className="text-sm">Leyendo el archivo…</p>}
        {error && <p role="alert" className="text-sm text-rec-danger-text">{error}</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">2. Revisión ({rows.length} filas)</h2>
        <p className="text-xs text-rec-text-muted">Corrige nombres, apellidos, correo o rol directamente. Se comprueban los correos de tu colegio; el servidor verificará nuevamente al registrar.</p>
        {rows.length === 0 ? <p className="text-xs text-rec-text-muted">Sube un archivo para ver la vista previa.</p> : <>
          {existing.loading && <p role="status" className="text-sm">Comprobando correos…</p>}
          {existing.error && <p role="alert" className="text-sm text-rec-danger-text">No se pudieron comprobar los correos. <button type="button" className="underline" onClick={existing.reload}>Reintentar comprobación</button></p>}
          <div className="sec-toolbar">
            <label className="flex gap-2 items-center text-xs">
              <input type="checkbox" checked={errorsOnly} disabled={busy} onChange={(e) => { setErrorsOnly(e.target.checked); setPage(1); }} />
              Solo errores ({invalid})
            </label>
            <div className="sec-toolbar-group">
              <Button variant="secondary" size="sm" onClick={selectPage} disabled={busy || verifying || !displayed.some(({ row, index }) => !succeeded.has(row.row) && !validation[index].length)}>Seleccionar válidas de esta página</Button>
              <Button variant="secondary" size="sm" onClick={() => setSelected(new Set())} disabled={busy || !selected.size}>Limpiar selección ({selected.size})</Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="rec-stack-wide min-w-full text-xs">
              <thead className="bg-rec-bg-muted"><tr>
                {["Sel.", "Fila", "Nombres", "Apellidos", "Correo", "Rol", "Estado"].map((h) => <th key={h} scope="col" className="p-2 text-left">{h}</th>)}
              </tr></thead>
              <tbody>
                {displayed.map(({ row, index }) => {
                  const done = succeeded.has(row.row);
                  const errors = validation[index];
                  const disabled = busy || done;
                  return <tr key={`${fileVersion}:${row.row}`} className={`border-t border-rec-border-default ${errors.length ? "bg-rec-danger-bg" : "bg-rec-bg-elevated"}`}>
                    <td className="p-2" data-label="Sel."><input type="checkbox" aria-label={`Seleccionar fila ${row.row}`} disabled={disabled || verifying || Boolean(errors.length)} checked={selected.has(row.row)} onChange={() => toggleRow(row.row)} /></td>
                    <td className="p-2" data-label="Fila">{row.row}</td>
                    <td className="p-2" data-label="Nombres"><input className={inputClass} aria-label={`Nombres fila ${row.row}`} disabled={disabled} defaultValue={row.nombres} onBlur={(e) => updateRow(index, { nombres: e.target.value.trim() })} /></td>
                    <td className="p-2" data-label="Apellidos"><input className={inputClass} aria-label={`Apellidos fila ${row.row}`} disabled={disabled} defaultValue={row.apellidos} onBlur={(e) => updateRow(index, { apellidos: e.target.value.trim() })} /></td>
                    <td className="p-2" data-label="Correo"><input className={inputClass} type="email" aria-label={`Correo fila ${row.row}`} disabled={disabled} defaultValue={row.email} onBlur={(e) => updateRow(index, { email: e.target.value.trim().toLowerCase() })} /></td>
                    <td className="p-2" data-label="Rol"><select className={inputClass} aria-label={`Rol fila ${row.row}`} disabled={disabled} value={parseImportRole(row.role) ?? ""} onChange={(e) => updateRow(index, { role: e.target.value })}>
                      <option value="">Selecciona un rol</option>
                      {IMPORT_ROLES.map((role) => <option key={role} value={role}>{role === "PROFESOR" ? "Docente" : role === "SECRETARIA" ? "Secretaría" : "Estudiante"}</option>)}
                    </select></td>
                    <td className="p-2" data-label="Estado">
                      {done ? <span className="text-rec-success-text">Registrado</span> : errors.length ? <ul className="text-rec-danger-text space-y-1">{errors.map((issue) => <li key={issue}>{issue}</li>)}</ul> : <span className="text-rec-success-text">{verifying ? "Pendiente de comprobación" : "Válida"}</span>}
                      {!done && row.password && <button type="button" disabled={busy} className="mt-1 underline text-rec-text-primary" onClick={() => updateRow(index, { password: undefined })}>Generar contraseña temporal</button>}
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <Button variant="secondary" size="sm" disabled={busy || visiblePage <= 1} onClick={() => setPage(visiblePage - 1)}>Anterior</Button>
            <span>Página {visiblePage} de {totalPages} · {shown.length} filas</span>
            <Button variant="secondary" size="sm" disabled={busy || visiblePage >= totalPages} onClick={() => setPage(visiblePage + 1)}>Siguiente</Button>
          </div>
          <p className="text-sm text-rec-text-secondary">Válidas: {eligible.length} · Inválidas: {invalid} · Registradas: {succeeded.size}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!invalid || busy} onClick={() => download(csvBlob(errorRows), "errores-registro-masivo.csv")}>Descargar errores CSV</Button>
            <Button variant="secondary" disabled={!invalid || busy || exporting} onClick={() => void exportXlsx(errorRows, "errores-registro-masivo")}>Descargar errores Excel</Button>
          </div>
          <div className="space-y-1">
            <Button disabled={busy || verifying || !candidates.length} onClick={() => void onSubmit()}>
              {submitting ? "Registrando…" : `Registrar (${candidates.length} ${candidates.length === 1 ? "fila válida" : "filas válidas"})`}
            </Button>
            <p className="text-xs text-rec-text-muted">{selected.size ? "Solo las filas válidas seleccionadas." : "Sin selección: todas las filas válidas del archivo, incluidas otras páginas."}</p>
            {submitting && <p role="status" className="text-sm">El servidor está creando las cuentas. No cierres esta pantalla.</p>}
          </div>
        </>}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-rec-text-primary">3. Resultado</h2>
        {!finalResults.length ? <p className="text-xs text-rec-text-muted">Se mostrará el resumen después de registrar.</p> : <>
          <p role="status" className="text-sm">Creados: {succeeded.size} · Fallidos: {finalResults.length - succeeded.size}</p>
          <div className="overflow-x-auto"><table className="rec-stack-wide min-w-full text-xs">
            <thead className="bg-rec-bg-muted"><tr>{["Fila", "Estado", "Código", "Contraseña temporal", "Detalle"].map((label) => <th key={label} scope="col" className="p-2 text-left">{label}</th>)}</tr></thead>
            <tbody>{finalResults.map(([row, result]) => <tr key={row} className="border-t border-rec-border-default">
              <td className="p-2" data-label="Fila">{row}</td>
              <td className="p-2" data-label="Estado">{result.id ? "OK" : "ERROR"}</td>
              <td className="break-all p-2 font-mono" data-label="Código">{result.codigo ?? "—"}</td>
              <td className="break-all p-2 font-mono" data-label="Contraseña">{result.temporaryPassword ?? "—"}</td>
              <td className="p-2" data-label="Detalle">{result.id ? `ID ${result.id}` : result.error}</td>
            </tr>)}</tbody>
          </table></div>
          {succeeded.size > 0 && <p className="text-xs text-rec-warning-text bg-rec-warning-bg border border-rec-warning-border rounded-lg p-3">
            <strong>Importante:</strong> La contraseña temporal no es el código. Compártela por un canal aparte y solicita cambiarla en el primer acceso. Las filas registradas no se enviarán otra vez.
          </p>}
        </>}
      </section>
    </section>
  );
}
