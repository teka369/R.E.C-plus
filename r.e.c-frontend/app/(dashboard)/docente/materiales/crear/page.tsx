"use client";
/* eslint-disable @next/next/no-img-element */
import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import { useAuth } from "@/hooks/useAuth";
import { academicApi, type TeacherAssignment } from "@/lib/academicApi";
import { materialsApi, type CreateStudyMaterialInput } from "@/lib/materialsApi";
import { getErrorMessage } from "@/lib/errors";
import { useDocenteTour } from "@/components/docente/DocenteTourProvider";
import { MATERIALES_CREAR_STEPS } from "@/lib/docenteTour/subpageTourSteps";

export default function CrearMaterialPage() {
  const { user } = useAuth();
  const { runHelpTour } = useDocenteTour();
  const teacherId = Number(user?.id) || 0;
  const loadAssignments = useCallback((signal: AbortSignal) => academicApi.listTeacherAssignments(teacherId, signal), [teacherId]);
  const query = useKeyedQuery(teacherId ? String(teacherId) : null, loadAssignments);
  const assignments = useMemo<TeacherAssignment[]>(() => query.data ?? [], [query.data]);
  const loadingAssignments = !teacherId || query.loading;
  const [form, setForm] = useState<Partial<CreateStudyMaterialInput>>({
    type: "LINK",
    visibility: "GROUP",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [localImageDataUrl, setLocalImageDataUrl] = useState<string | null>(null);
  const [localImageName, setLocalImageName] = useState<string | null>(null);
  const [showHeavyImageModal, setShowHeavyImageModal] = useState(false);
  const [pendingThumbnailFile, setPendingThumbnailFile] = useState<File | null>(null);
  const [localResourceFile, setLocalResourceFile] = useState<File | null>(null);
  const [localResourceName, setLocalResourceName] = useState<string | null>(null);
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);
  const isImageUrl = (url?: string | null) => {
    if (!url) return false;
    const value = url.trim();
    if (!value) return false;
    if (/^data:image\//i.test(value)) return true;
    if (/^https?:\/\//i.test(value)) return true;
    return /(\.png|\.jpe?g|\.gif|\.webp|\.bmp)(\?.*)?(#.*)?$/i.test(value);
  };

  const groupOptions = useMemo(() => {
    const seen = new Map<number, string>();
    for (const a of assignments) {
      if (!seen.has(a.group.id)) seen.set(a.group.id, `${a.group.grade?.nombre ?? a.group.grade?.id}-${a.group.nombre}`);
    }
    return Array.from(seen.entries()).map(([id, label]) => ({ id, label }));
  }, [assignments]);

  const subjectOptions = useMemo(() => {
    const seen = new Map<number, string>();
    for (const a of assignments) {
      if (a.group.id === Number(form.groupId) && !seen.has(a.subject.id)) seen.set(a.subject.id, a.subject.nombre);
    }
    return Array.from(seen.entries()).map(([id, nombre]) => ({ id, nombre }));
  }, [assignments, form.groupId]);

  const canSubmit = !query.error && !loadingAssignments && !!form.title?.trim() &&
    assignments.some((a) => a.group.id === Number(form.groupId) && a.subject.id === Number(form.subjectId)) &&
    !!form.type && !!form.visibility;
  const inputClass = "mt-1 w-full border rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]";
  const selectedGroupLabel = groupOptions.find((g) => g.id === Number(form.groupId))?.label;
  const selectedSubjectLabel = subjectOptions.find((s) => s.id === Number(form.subjectId))?.nombre;
  const previewImage = localImageDataUrl || (isImageUrl(form.imageUrl) ? form.imageUrl : null);

  const readThumbnailFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : null;
      setError(null);
      setLocalImageDataUrl(result);
      setLocalImageName(file.name);
    };
    reader.onerror = () => {
      setError("No se pudo leer la imagen seleccionada");
      setLocalImageDataUrl(null);
      setLocalImageName(null);
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    setOk(null);
    try {
      let uploadedFilePath: string | undefined;
      let uploadToken: string | undefined;
      if (localResourceFile) {
        const uploadResult = await materialsApi.uploadStudyFile(
          localResourceFile,
          Number(form.groupId),
          Number(form.subjectId),
        );
        uploadedFilePath = uploadResult.filePath;
        uploadToken = uploadResult.uploadToken;
      }

      await materialsApi.createStudy({
        subjectId: Number(form.subjectId),
        groupId: Number(form.groupId),
        title: String(form.title),
        description: form.description || undefined,
        type: form.type!,
        resourceUrl: localResourceFile ? undefined : (form.resourceUrl || undefined),
        imageUrl: localImageDataUrl || form.imageUrl || undefined,
        filePath: uploadedFilePath,
        uploadToken,
        visibility: form.visibility!,
      });
      setOk("Material creado correctamente");
      setLocalImageDataUrl(null);
      setLocalImageName(null);
      setLocalResourceFile(null);
      setLocalResourceName(null);
      setForm({
        type: form.type ?? "LINK",
        visibility: form.visibility ?? "GROUP",
      });
    } catch (error: unknown) {
      setError(getErrorMessage(error, "Error al crear material"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4">
      <header id="tour-mat-cr-header" className="flex flex-col gap-3 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mis materiales</p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Crear material</h1>
          <p className="mt-1 text-sm text-rec-text-muted">Publica un recurso para el grupo y la materia que ya tienes asignados.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runHelpTour(MATERIALES_CREAR_STEPS)}
            className="rounded-lg border border-rec-border-default bg-rec-bg-base px-2.5 py-1.5 text-xs font-semibold text-rec-primary hover:bg-rec-bg-muted"
          >
            Guía del formulario
          </button>
          <Link href="/docente/materiales" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-rec-primary">Volver</Link>
        </div>
      </header>

      <div id="tour-mat-cr-resumen" className="rounded-xl border px-3 py-2 text-xs flex flex-wrap gap-2" style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)", color: "var(--rec-primary-strong)" }}>
        <span className="font-medium">Resumen:</span>
        <span>{selectedGroupLabel ?? "Sin grupo"}</span>
        <span>•</span>
        <span>{selectedSubjectLabel ?? "Sin materia"}</span>
        <span>•</span>
        <span>Tipo {form.type ?? "LINK"}</span>
        <span>•</span>
        <span>{form.visibility === "GRADE" ? "Visible por grado" : "Visible por grupo"}</span>
      </div>

      {error && <p className="text-sm text-rec-danger-text border border-rec-danger-border bg-rec-danger-bg rounded-lg px-3 py-2">{error}</p>}
      {ok && <p className="text-sm rounded-lg px-3 py-2" style={{ color: "var(--rec-primary-strong)", border: "1px solid var(--rec-soft)", background: "var(--rec-soft)" }}>{ok}</p>}

      {!query.error && !loadingAssignments && groupOptions.length === 0 ? (
        <p className="text-sm text-rec-text-muted">Secretaría todavía no te asignó un grupo y una materia. Sin eso no se puede publicar un material.</p>
      ) : null}

      {query.error ? (
        <div role="alert" className="space-y-2 rounded-lg border border-rec-danger-border p-4">
          <p>No se pudieron cargar tus asignaciones. Vuelve a intentar antes de publicar.</p>
          <button type="button" onClick={query.reload} className="min-h-11 rounded-lg border px-4">Reintentar asignaciones</button>
        </div>
      ) : loadingAssignments ? (
        <div className="space-y-4 animate-pulse" aria-label="Cargando formulario">
          <div className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 space-y-3">
            <div className="h-4 w-44 rounded bg-rec-bg-subtle" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="h-10 rounded-lg bg-rec-bg-muted border border-rec-border-default" />
              <div className="h-10 rounded-lg bg-rec-bg-muted border border-rec-border-default" />
            </div>
          </div>
          <div className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 space-y-3">
            <div className="h-4 w-40 rounded bg-rec-bg-subtle" />
            <div className="h-10 rounded-lg bg-rec-bg-muted border border-rec-border-default" />
            <div className="h-10 rounded-lg bg-rec-bg-muted border border-rec-border-default" />
            <div className="h-24 rounded-lg bg-rec-bg-muted border border-rec-border-default" />
          </div>
          <div className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 space-y-3">
            <div className="h-4 w-36 rounded bg-rec-bg-subtle" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="h-24 rounded-lg bg-rec-bg-muted border border-rec-border-default" />
              <div className="h-24 rounded-lg bg-rec-bg-muted border border-rec-border-default" />
            </div>
          </div>
        </div>
      ) : (
      <form className="space-y-4" onSubmit={onSubmit}>
        <div id="tour-mat-cr-asig" className="rounded-xl border bg-rec-bg-elevated p-4 space-y-3" style={{ borderColor: "var(--rec-soft)" }}>
          <h3 className="text-sm font-semibold text-rec-text-primary">Asignacion academica</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="material-group" className="block text-xs text-rec-text-muted">Grupo</label>
            <select
              className={inputClass}
              id="material-group"
              value={String(form.groupId || "")}
              onChange={(e) => setForm((prev) => ({ ...prev, groupId: Number(e.target.value) || undefined, subjectId: undefined }))}
            >
              <option value="">Seleccione grupo</option>
              {groupOptions.map((g) => (
                <option key={g.id} value={g.id}>{g.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="material-subject" className="block text-xs text-rec-text-muted">Materia</label>
            <select
              className={inputClass}
              id="material-subject"
              disabled={!form.groupId}
              value={String(form.subjectId || "")}
              onChange={(e) => setForm((prev) => ({ ...prev, subjectId: Number(e.target.value) || undefined }))}
            >
              <option value="">Seleccione materia</option>
              {subjectOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        </div>
        </div>

        <div id="tour-mat-cr-contenido" className="rounded-xl border bg-rec-bg-elevated p-4 space-y-3" style={{ borderColor: "var(--rec-soft)" }}>
          <h3 className="text-sm font-semibold text-rec-text-primary">Contenido del material</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="material-title" className="block text-xs text-rec-text-muted">Título</label>
            <input id="material-title" className={inputClass} value={form.title ?? ""} onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs text-rec-text-muted">Tipo</label>
            <select
              className={inputClass}
              value={form.type ?? "LINK"}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  type: e.target.value as CreateStudyMaterialInput["type"],
                }))
              }
            >
              {(["PDF", "VIDEO", "LINK", "DOC", "OTHER"] as const).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs text-rec-text-muted">Descripción</label>
          <textarea className={inputClass} rows={3} value={form.description ?? ""} onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="material-resource" className="block text-xs text-rec-text-muted">URL del recurso</label>
            <input id="material-resource" className={inputClass} value={form.resourceUrl ?? ""} onChange={(e) => setForm((prev) => ({ ...prev, resourceUrl: e.target.value }))} />
            <p className="mt-1 text-[11px] text-rec-text-subtle">Puedes pegar enlace o subir archivo local justo abajo.</p>
          </div>
          <div>
            <label className="block text-xs text-rec-text-muted">URL de imagen (miniatura)</label>
            <input className={inputClass} value={form.imageUrl ?? ""} onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))} />
          </div>
        </div>

        <div>
          <label className="block text-xs text-rec-text-muted">Archivo local del material (opcional)</label>
          <input
            type="file"
            className={inputClass}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setLocalResourceFile(file);
              setLocalResourceName(file?.name ?? null);
            }}
          />
          {localResourceName ? (
            <div className="mt-2 flex items-center gap-2">
              <p className="text-[11px] text-rec-text-muted">Archivo seleccionado: {localResourceName}</p>
              <button
                type="button"
                className="px-2 py-1 text-xs border border-rec-border-strong rounded hover:bg-rec-bg-muted"
                onClick={() => {
                  setLocalResourceFile(null);
                  setLocalResourceName(null);
                }}
              >
                Quitar
              </button>
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-rec-text-subtle">Formatos permitidos: PDF, DOC, PPT, video y otros archivos hasta 25MB.</p>
          )}
        </div>
        </div>

        <div id="tour-mat-cr-media" className="rounded-xl border bg-rec-bg-elevated p-4 space-y-3" style={{ borderColor: "var(--rec-soft)" }}>
          <h3 className="text-sm font-semibold text-rec-text-primary">Miniatura y visibilidad</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-rec-text-muted">Miniatura local (opcional)</label>
            <input
              type="file"
              accept="image/*"
              ref={thumbnailInputRef}
              className={inputClass}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) {
                  setLocalImageDataUrl(null);
                  setLocalImageName(null);
                  return;
                }
                if (!file.type.startsWith("image/")) {
                  setError("El archivo de miniatura debe ser una imagen válida");
                  e.currentTarget.value = "";
                  setLocalImageDataUrl(null);
                  setLocalImageName(null);
                  return;
                }
                if (file.size > 2 * 1024 * 1024) {
                  setError("La miniatura local supera 2MB. Usa una imagen más liviana.");
                  e.currentTarget.value = "";
                  setLocalImageDataUrl(null);
                  setLocalImageName(null);
                  return;
                }
                if (file.size > 1024 * 1024) {
                  setPendingThumbnailFile(file);
                  setShowHeavyImageModal(true);
                  return;
                }
                readThumbnailFile(file);
              }}
            />
            <p className="mt-1 text-[11px] text-rec-text-subtle">Si eliges imagen local, tendrá prioridad sobre la URL de imagen.</p>
          </div>
          <div>
            <label className="block text-xs text-rec-text-muted">Vista previa de miniatura</label>
            {previewImage ? (
              <div className="mt-1 space-y-2 rounded-lg border border-rec-border-default bg-rec-bg-base p-2">
                <img src={previewImage} alt="Vista previa" className="h-28 w-full object-cover rounded border" />
                {localImageName ? <p className="text-[11px] text-rec-text-muted">Archivo: {localImageName}</p> : null}
                <button
                  type="button"
                  onClick={() => {
                    setLocalImageDataUrl(null);
                    setLocalImageName(null);
                  }}
                  className="px-2 py-1 text-xs border border-rec-border-strong rounded hover:bg-rec-bg-muted"
                >
                  Limpiar miniatura local
                </button>
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-rec-text-subtle rounded-lg border border-dashed border-rec-border-strong p-3">Sin miniatura seleccionada.</p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-rec-text-muted">Visibilidad</label>
            <select
              className={inputClass}
              value={form.visibility ?? "GROUP"}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  visibility:
                    e.target.value as CreateStudyMaterialInput["visibility"],
                }))
              }
            >
              {(["GROUP", "GRADE"] as const).map((v) => (
                <option key={v} value={v}>{v === "GROUP" ? "GROUP (solo grupo)" : "GRADE (todo el grado)"}</option>
              ))}
            </select>
          </div>
        </div>
        </div>

        <div id="tour-mat-cr-actions" className="rounded-xl border bg-rec-bg-elevated p-3 flex justify-end" style={{ borderColor: "var(--rec-soft)" }}>
          <button disabled={!canSubmit || saving} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary disabled:opacity-50 sm:w-auto">
            {saving ? "Guardando..." : "Crear material"}
          </button>
        </div>
      </form>
      )}

      {showHeavyImageModal && pendingThumbnailFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rec-ink/45 px-4">
          <div className="w-full max-w-md rounded-xl border border-rec-warning-border bg-rec-bg-elevated p-4 shadow-xl">
            <h4 className="text-sm font-semibold text-rec-text-primary">Miniatura pesada</h4>
            <p className="mt-2 text-sm text-rec-text-secondary">
              La imagen <span className="font-medium">{pendingThumbnailFile.name}</span> pesa aproximadamente <span className="font-medium">{(pendingThumbnailFile.size / (1024 * 1024)).toFixed(2)} MB</span>.
            </p>
            <p className="mt-1 text-xs text-rec-text-subtle">Podría tardar más en cargar. ¿Deseas usarla de todos modos?</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="px-3 py-1.5 rounded-md text-sm border border-rec-border-strong text-rec-text-secondary hover:bg-rec-bg-muted"
                onClick={() => {
                  setShowHeavyImageModal(false);
                  setPendingThumbnailFile(null);
                  setLocalImageDataUrl(null);
                  setLocalImageName(null);
                  if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
                }}
              >
                Elegir otra
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded-md text-sm text-rec-text-on-media hover:opacity-90"
                style={{ background: "var(--rec-primary)" }}
                onClick={() => {
                  readThumbnailFile(pendingThumbnailFile);
                  setShowHeavyImageModal(false);
                  setPendingThumbnailFile(null);
                }}
              >
                Usar esta imagen
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
