"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import api from "@/lib/axios";
import { getErrorMessage } from "@/lib/errors";

type Secretary = {
  publicId: string;
  nombres: string;
  apellidos: string;
  email: string;
  deletedAt: string | null;
  mustChangePassword: boolean;
};
type Page = { data: Secretary[]; meta: { page: number; total: number; totalPages: number } };
const actionClass = "min-h-11 rounded-lg border border-rec-border-strong px-3 py-2 text-sm font-medium text-rec-text-primary hover:bg-rec-bg-muted disabled:opacity-50";
const primaryClass = "min-h-11 rounded-lg bg-rec-primary-strong px-4 py-2 text-sm font-semibold text-rec-text-on-media disabled:opacity-50";
const inputClass = "min-h-11 min-w-0 w-full rounded-lg border border-rec-border-strong bg-rec-bg-base px-3 py-2 text-sm text-rec-text-primary";

export default function InstitutionSecretariesPanel({ institutionId, institutionName, active, onClose }: {
  institutionId: string;
  institutionName: string;
  active: boolean;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const readController = useRef<AbortController | null>(null);
  const writePending = useRef(false);
  const mounted = useRef(true);

  const load = useCallback(() => {
    readController.current?.abort();
    const controller = new AbortController();
    readController.current = controller;
    return api.get<Page>(`/institutions/${institutionId}/secretarias`, {
      params: { page, limit: 20 },
      signal: controller.signal,
    }).then(res => {
      if (!controller.signal.aborted) {
        setResult(res.data);
        setReadError(null);
      }
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setReadError(getErrorMessage(err, "No se pudieron consultar las cuentas"));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
  }, [institutionId, page]);

  useEffect(() => {
    mounted.current = true;
    heading.current?.focus();
    return () => { mounted.current = false; readController.current?.abort(); };
  }, []);
  useEffect(() => {
    void load();
    return () => readController.current?.abort();
  }, [load]);

  function clearPassword() {
    setPassword("");
    setConfirmation("");
  }
  function chooseReset(id: string | null) {
    clearPassword();
    setResetTarget(id);
    setActionError(null);
    setSuccess(null);
  }

  async function mutate(operation: () => Promise<unknown>, message: string, after?: () => void) {
    if (writePending.current || loading || readError) return;
    writePending.current = true;
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await operation();
      if (!mounted.current) return;
      setSuccess(message);
      after?.();
      setLoading(true);
      await load();
    } catch (err: unknown) {
      if (mounted.current) {
        setActionError(getErrorMessage(err, "No se confirmó la operación. Actualiza la lista antes de reintentar."));
        clearPassword();
      }
    } finally {
      writePending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function restore(account: Secretary) {
    if (!active || !account.deletedAt) return;
    if (!window.confirm(`¿Restaurar la cuenta de ${account.nombres} ${account.apellidos}? Las contraseñas y sesiones anteriores no se recuperan. Después deberás asignarle una contraseña temporal.`)) return;
    void mutate(() => api.patch(`/admin/restore/secretaries/${account.publicId}`), "Cuenta restaurada. Asigna una contraseña temporal para que pueda acceder.", () => {
      clearPassword();
      setResetTarget(account.publicId);
    });
  }
  function reset(e: FormEvent<HTMLFormElement>, account: Secretary) {
    e.preventDefault();
    if ([...password].length < 8 || new TextEncoder().encode(password).length > 72 || password !== confirmation || password !== password.trim() || [...password].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) {
      setActionError("Usa al menos 8 caracteres, máximo 72 bytes, sin espacios al inicio o al final ni caracteres de control. Confirma la misma contraseña.");
      return;
    }
    if (!window.confirm(`¿Restablecer la contraseña de ${account.nombres} ${account.apellidos}? Se cerrarán sus sesiones y deberá cambiarla al ingresar.`)) return;
    const temporaryPassword = password;
    clearPassword();
    void mutate(() => api.patch(`/users/${account.publicId}/password`, { newPassword: temporaryPassword }), "Contraseña temporal asignada. Compártela por un canal seguro; deberá cambiarla al ingresar.", () => setResetTarget(null));
  }

  return (
    <section id={`secretaries-${institutionId}`} aria-labelledby={`secretaries-heading-${institutionId}`} className="mt-5 min-w-0 rounded-xl border border-rec-border-default bg-rec-bg-base p-3 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 ref={heading} tabIndex={-1} id={`secretaries-heading-${institutionId}`} className="break-words text-lg font-semibold text-rec-text-primary">Cuentas de Secretaría · {institutionName}</h3>
          <p className="mt-1 text-sm text-rec-text-muted">Consulta las cuentas administrativas de este colegio, recupera las archivadas y restablece su acceso. Los datos de docentes y estudiantes pertenecen a Secretaría.</p>
        </div>
        <button type="button" className={actionClass} onClick={onClose} disabled={busy}>Cerrar panel</button>
      </div>
      {!active && <p className="mt-3 rounded-lg border border-rec-border-default p-3 text-sm text-rec-text-secondary">Colegio suspendido. Puedes consultar sus cuentas, pero debes reactivarlo antes de restaurar una cuenta archivada.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={actionClass} disabled={loading || busy} onClick={() => { setLoading(true); void load(); }}>Actualizar cuentas</button>
        {result && <span className="text-sm text-rec-text-muted">{result.meta.total} cuentas</span>}
      </div>
      {loading && <p role="status" className="mt-3 text-sm text-rec-text-muted">Consultando cuentas…</p>}
      {readError && <p role="alert" className="mt-3 text-sm text-rec-danger-text">{readError}. Actualiza la lista antes de actuar.</p>}
      {actionError && <p role="alert" className="mt-3 text-sm text-rec-danger-text">{actionError}</p>}
      {success && <p role="status" className="mt-3 text-sm text-rec-success-text">{success}</p>}
      {!loading && !readError && result?.data.length === 0 && <p className="mt-3 text-sm text-rec-text-muted">No hay cuentas de Secretaría en esta página.</p>}
      {!loading && !readError && result && (
        <ul className="mt-4 space-y-3">
          {result.data.map(account => (
            <li key={account.publicId} className="min-w-0 rounded-lg border border-rec-border-default p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-rec-text-primary">{account.nombres} {account.apellidos}</p>
                  <p className="break-all text-xs text-rec-text-muted">{account.email}</p>
                </div>
                <span className="text-xs font-medium text-rec-text-secondary">{account.deletedAt ? "Archivada" : account.mustChangePassword ? "Cambio de contraseña pendiente" : "Activa"}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {account.deletedAt ? (
                  <button type="button" className={actionClass} disabled={busy || !active} onClick={() => restore(account)} aria-label={`Restaurar cuenta de ${account.nombres} ${account.apellidos}`}>Restaurar cuenta</button>
                ) : (
                  <button type="button" className={actionClass} disabled={busy} onClick={() => chooseReset(resetTarget === account.publicId ? null : account.publicId)} aria-expanded={resetTarget === account.publicId} aria-label={`Restablecer contraseña de ${account.nombres} ${account.apellidos}`}>{resetTarget === account.publicId ? "Cancelar restablecimiento" : "Restablecer contraseña"}</button>
                )}
              </div>
              {!account.deletedAt && resetTarget === account.publicId && (
                <form className="mt-3 grid min-w-0 gap-3 rounded-lg border border-rec-border-default bg-rec-bg-elevated p-3" onSubmit={e => reset(e, account)}>
                  <p className="text-sm text-rec-text-secondary">La contraseña será temporal. La cuenta deberá cambiarla al ingresar y sus sesiones anteriores se cerrarán.</p>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Contraseña temporal
                    <input type="password" autoComplete="new-password" className={inputClass} required minLength={8} maxLength={72} value={password} disabled={busy} onChange={e => setPassword(e.target.value)} />
                  </label>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Confirmar contraseña temporal
                    <input type="password" autoComplete="new-password" className={inputClass} required minLength={8} maxLength={72} value={confirmation} disabled={busy} onChange={e => setConfirmation(e.target.value)} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className={primaryClass} disabled={busy || password !== confirmation || !password}>Asignar contraseña temporal</button>
                    <button type="button" className={actionClass} disabled={busy} onClick={() => chooseReset(null)}>Cancelar</button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {result && result.meta.totalPages > 1 && <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className={actionClass} disabled={busy || loading || page <= 1} onClick={() => { chooseReset(null); setLoading(true); setPage(p => p - 1); }}>Anterior</button>
        <span className="text-sm text-rec-text-muted">Página {page} de {result.meta.totalPages}</span>
        <button type="button" className={actionClass} disabled={busy || loading || page >= result.meta.totalPages} onClick={() => { chooseReset(null); setLoading(true); setPage(p => p + 1); }}>Siguiente</button>
      </div>}
    </section>
  );
}
