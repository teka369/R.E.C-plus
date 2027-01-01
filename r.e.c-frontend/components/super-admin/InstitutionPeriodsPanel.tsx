"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import api from "@/lib/axios";
import { getErrorMessage } from "@/lib/errors";

type AcademicPeriod = {
  id: number;
  nombre: string;
  codigo: string;
  estado: "DRAFT" | "ACTIVE" | "CLOSED";
  fechaInicio: string;
  fechaFin: string;
};

type PeriodForm = Pick<AcademicPeriod, "nombre" | "codigo" | "fechaInicio" | "fechaFin">;
const emptyForm: PeriodForm = { nombre: "", codigo: "", fechaInicio: "", fechaFin: "" };
const actionClass = "min-h-11 rounded-lg border border-rec-border-strong px-3 py-2 text-sm font-medium text-rec-text-primary hover:bg-rec-bg-muted disabled:opacity-50";
const primaryClass = "min-h-11 rounded-lg bg-rec-primary-strong px-4 py-2 text-sm font-semibold text-rec-text-on-primary disabled:opacity-50";
const inputClass = "min-h-11 min-w-0 w-full rounded-lg border border-rec-border-strong bg-rec-bg-base px-3 py-2 text-sm text-rec-text-primary";
const statusLabel = { ACTIVE: "Activo", CLOSED: "Cerrado", DRAFT: "Borrador" };
const statusClass = {
  ACTIVE: "bg-rec-success-bg-muted text-rec-success-text",
  CLOSED: "bg-rec-bg-subtle text-rec-text-muted",
  DRAFT: "bg-rec-warning-bg text-rec-warning-text",
};

function formatDay(value: string) {
  return new Date(value).toLocaleDateString("es-CO", { timeZone: "UTC" });
}

function periodFormError(form: PeriodForm) {
  if (!form.nombre.trim() || !form.codigo.trim()) return "Completa el nombre y el código.";
  if ([...form.nombre.trim()].length > 120 || [...form.codigo.trim()].length > 60) return "El nombre admite hasta 120 caracteres y el código hasta 60.";
  if (!form.fechaInicio || !form.fechaFin) return "Selecciona las fechas de inicio y fin.";
  if (form.fechaInicio > form.fechaFin) return "La fecha de fin no puede ser anterior a la fecha de inicio.";
  return null;
}

function invalidRange(period: AcademicPeriod) {
  return new Date(period.fechaInicio).getTime() > new Date(period.fechaFin).getTime();
}

function PeriodFields({ form, onChange, disabled }: {
  form: PeriodForm;
  onChange: (form: PeriodForm) => void;
  disabled: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1 text-sm font-medium text-rec-text-secondary">
        Nombre del período
        <input className={inputClass} required maxLength={120} value={form.nombre} placeholder="Ej. Primer período" onChange={e => onChange({ ...form, nombre: e.target.value })} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium text-rec-text-secondary">
        Código
        <input className={inputClass} required maxLength={60} value={form.codigo} placeholder="Ej. 2027-1" onChange={e => onChange({ ...form, codigo: e.target.value })} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium text-rec-text-secondary">
        Fecha de inicio
        <input className={inputClass} required type="date" value={form.fechaInicio} onChange={e => onChange({ ...form, fechaInicio: e.target.value })} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium text-rec-text-secondary">
        Fecha de fin
        <input className={inputClass} required type="date" min={form.fechaInicio || undefined} value={form.fechaFin} onChange={e => onChange({ ...form, fechaFin: e.target.value })} />
      </label>
    </fieldset>
  );
}

export default function InstitutionPeriodsPanel({ institutionId, institutionName, onClose }: {
  institutionId: string;
  institutionName: string;
  onClose: () => void;
}) {
  const [periods, setPeriods] = useState<AcademicPeriod[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<PeriodForm>(emptyForm);
  const [editing, setEditing] = useState<{ id: number; form: PeriodForm } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const readController = useRef<AbortController | null>(null);
  const writePending = useRef(false);
  const endpoint = `/institutions/${institutionId}/periods`;

  const load = useCallback(() => {
    readController.current?.abort();
    const controller = new AbortController();
    readController.current = controller;
    return api.get<AcademicPeriod[]>(endpoint, { signal: controller.signal })
      .then(res => {
        if (!controller.signal.aborted) {
          setPeriods(res.data);
          setReadError(null);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setReadError(getErrorMessage(err, "No se pudieron consultar los períodos"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }, [endpoint]);

  useEffect(() => {
    heading.current?.focus();
    void load();
    return () => readController.current?.abort();
  }, [load]);

  function reload() {
    setLoading(true);
    setReadError(null);
    return load();
  }

  async function mutate(operation: () => Promise<unknown>, message: string, completed?: () => void) {
    if (writePending.current || loading || readError) return;
    writePending.current = true;
    setBusy(true);
    setActionError(null);
    setSuccess(null);
    try {
      await operation();
      setSuccess(message);
      completed?.();
      // Keep confirmed success separate from a failed list refresh. The user
      // should retry reading rather than unknowingly submit the mutation twice.
      await reload();
    } catch (err) {
      setActionError(getErrorMessage(err, "No se completó la operación"));
    } finally {
      writePending.current = false;
      setBusy(false);
    }
  }

  const locked = busy || loading || Boolean(readError) || !periods;
  const active = periods?.find(period => period.estado === "ACTIVE");
  function activationMessage(nombre: string) {
    return `¿Activar "${nombre}" en ${institutionName}?${active ? ` Se cerrará "${active.nombre}".` : ""} Se prepararán las materias y asignaciones docentes vigentes. No se copiarán matrículas, evaluaciones ni notas.`;
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nombre = form.nombre.trim();
    const codigo = form.codigo.trim();
    const validation = periodFormError(form);
    if (validation) {
      setActionError(validation);
      return;
    }
    if (!window.confirm(activationMessage(nombre))) return;
    void mutate(() => api.post(endpoint, { ...form, nombre, codigo }),
      "Período creado y activado. Se prepararon las materias y los docentes; las matrículas y las notas no se copiaron.",
      () => setForm(emptyForm));
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const updated = { ...editing.form, nombre: editing.form.nombre.trim(), codigo: editing.form.codigo.trim() };
    const validation = periodFormError(updated);
    if (validation) {
      setActionError(validation);
      return;
    }
    void mutate(() => api.patch(`${endpoint}/${editing.id}`, updated), "Período actualizado.", () => setEditing(null));
  }

  return (
    <section id={`periods-${institutionId}`} aria-labelledby={`periods-title-${institutionId}`} className="mt-4 min-w-0 rounded-xl border border-rec-border-default bg-rec-bg-base p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 ref={heading} tabIndex={-1} id={`periods-title-${institutionId}`} className="break-words text-base font-bold text-rec-text-primary">
            Períodos académicos · {institutionName}
          </h3>
          <p className="mt-1 text-sm text-rec-text-secondary">Solo un período puede estar activo por colegio. El historial de notas y matrículas se conserva. Al activar otro, se preparan las materias y asignaciones docentes vigentes, pero no se copian matrículas, evaluaciones ni notas.</p>
        </div>
        <button type="button" className={actionClass} disabled={busy} onClick={onClose}>Cerrar panel</button>
      </div>
      {loading && <p role="status" className="mt-3 text-sm text-rec-text-muted">Consultando períodos…</p>}
      {readError && <div role="alert" className="mt-3 rounded-lg border border-rec-danger-border bg-rec-danger-bg p-3 text-sm text-rec-danger-text">
        {success ? "El cambio se guardó, pero no se pudo actualizar la lista. " : "No se pudo consultar la lista. "}
        {readError}
        {!!periods && <p className="mt-1">La última lista consultada puede estar desactualizada.</p>}
        <button type="button" className={`${actionClass} mt-2 block`} disabled={busy || loading} onClick={() => void reload()}>Reintentar consulta</button>
      </div>}
      {actionError && <p role="alert" className="mt-3 rounded-lg border border-rec-danger-border bg-rec-danger-bg p-3 text-sm text-rec-danger-text">{actionError}</p>}
      {success && <p role="status" className="mt-3 text-sm font-medium text-rec-success-text">{success}</p>}
      {periods?.length === 0 && !readError && !loading && <p className="mt-3 text-sm text-rec-text-muted">Este colegio aún no tiene períodos. Crea uno para empezar su configuración académica.</p>}
      {!!periods?.length && (
        <ul className="mt-4 divide-y divide-rec-border-subtle rounded-lg border border-rec-border-default">
          {periods.map(period => (
            <li key={period.id} className="grid min-w-0 gap-3 p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-words font-semibold text-rec-text-primary">{period.nombre}</span>
                  <span className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClass[period.estado]}`}>{statusLabel[period.estado]}</span>
                </div>
                <p className="break-words text-xs text-rec-text-muted">{period.codigo} · {formatDay(period.fechaInicio)} – {formatDay(period.fechaFin)}</p>
                {invalidRange(period) && <p className="text-xs text-rec-danger-text">Fechas inconsistentes. Edita el período para corregirlas antes de activarlo.</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {period.estado !== "ACTIVE" ? (
                  <button type="button" className={primaryClass} disabled={locked || invalidRange(period)}
                    onClick={() => {
                      if (window.confirm(activationMessage(period.nombre)))
                        void mutate(() => api.patch(`${endpoint}/${period.id}/activate`), "Período activado. Las materias y asignaciones docentes vigentes están disponibles.");
                    }}>Activar</button>
                ) : (
                  <button type="button" className={actionClass} disabled={locked}
                    onClick={() => {
                      if (window.confirm(`¿Cerrar "${period.nombre}"? Se conservará su historial y dejará de ser el período activo.`))
                        void mutate(() => api.patch(`${endpoint}/${period.id}/close`), "Período cerrado. El historial se conserva.");
                    }}>Cerrar período</button>
                )}
                <button type="button" className={actionClass} disabled={locked}
                  onClick={() => { setActionError(null); setEditing({ id: period.id, form: { nombre: period.nombre, codigo: period.codigo, fechaInicio: period.fechaInicio.slice(0, 10), fechaFin: period.fechaFin.slice(0, 10) } }); }}>Editar</button>
                {period.estado === "DRAFT" && <button type="button" className={`${actionClass} text-rec-danger-text`} disabled={locked}
                  onClick={() => {
                    if (window.confirm(`¿Eliminar el borrador "${period.nombre}"? Solo podrás eliminarlo si no tiene datos asociados.`))
                      void mutate(() => api.delete(`${endpoint}/${period.id}`), "Borrador eliminado.");
                  }}>Eliminar borrador</button>}
              </div>
              {editing?.id === period.id && (
                <form onSubmit={saveEdit} className="space-y-3 rounded-lg bg-rec-bg-elevated p-3 md:col-span-2">
                  <h4 className="text-sm font-semibold">Editar {period.nombre}</h4>
                  <PeriodFields form={editing.form} onChange={value => setEditing({ id: period.id, form: value })} disabled={locked} />
                  <div className="flex flex-wrap gap-2">
                    <button className={primaryClass} disabled={locked}>Guardar cambios</button>
                    <button type="button" className={actionClass} disabled={busy} onClick={() => setEditing(null)}>Cancelar</button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={create} className="mt-5 space-y-3 border-t border-rec-border-default pt-4">
        <h4 className="text-sm font-semibold text-rec-text-primary">Nuevo período activo</h4>
        <PeriodFields form={form} onChange={setForm} disabled={locked} />
        <button className={primaryClass} disabled={locked}>{busy ? "Procesando…" : "Crear período activo"}</button>
      </form>
    </section>
  );
}
