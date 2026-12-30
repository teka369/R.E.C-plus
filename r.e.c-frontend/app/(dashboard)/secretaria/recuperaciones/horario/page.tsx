"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Button from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { useRecoveryQuery } from "@/hooks/useRecoveryRequests";
import { recoverySettingsApi } from "@/lib/recoverySettingsApi";

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
function statusCode(error: unknown) {
  return (error as { response?: { status?: number } } | null)?.response?.status;
}
function uploadError(error: unknown) {
  const msg = (
    error as { response?: { data?: { message?: string | string[] } } } | null
  )?.response?.data?.message;
  return Array.isArray(msg)
    ? msg.join(", ")
    : typeof msg === "string"
      ? msg
      : "No se pudo publicar el horario. Conservamos el archivo seleccionado para reintentar.";
}

export default function RecoverySchedulePage() {
  const { user } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async (signal: AbortSignal) => {
    try {
      return await recoverySettingsApi.getScheduleBlob(signal);
    } catch (error) {
      if (statusCode(error) === 404) return null;
      throw error;
    }
  }, []);
  const schedule = useRecoveryQuery(user?.id ? String(user.id) : null, load);
  const blob = schedule.data;
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(
    null,
  );
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setPreview({ blob, url });
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  const scheduleUrl = preview?.blob === blob ? preview.url : null;

  const onUpload = async () => {
    if (!selectedFile || uploading) return;
    if (
      !ALLOWED_TYPES.has(selectedFile.type) ||
      selectedFile.size > 10 * 1024 * 1024
    ) {
      setError("Selecciona un PDF, PNG, JPG o Word de hasta 10 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    setMessage(null);
    try {
      await recoverySettingsApi.uploadSchedule(selectedFile);
      setSelectedFile(null);
      if (input.current) input.current.value = "";
      setMessage("Horario publicado correctamente.");
      schedule.reload();
    } catch (error) {
      setError(uploadError(error));
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="sec-page space-y-5">
      <header className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
          Secretaría
        </p>
        <h1 className="sec-title mt-1">Horario de recuperación</h1>
        <p className="sec-subtitle max-w-2xl">
          Publica o reemplaza el horario oficial del período académico vigente.
          Formatos: PDF, PNG, JPG o Word; máximo 10 MB.
        </p>
      </header>
      {message && (
        <div
          role="status"
          className="rounded border border-rec-success-border bg-rec-success-bg p-3 text-sm text-rec-success-text"
        >
          {message}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded border border-rec-danger-border bg-rec-danger-bg p-3 text-sm text-rec-danger-text"
        >
          {error}
        </div>
      )}
      <div className="sec-card flex max-w-2xl flex-col gap-3 p-4">
        <label
          htmlFor="recovery-schedule-file"
          className="text-sm font-medium text-rec-text-primary"
        >
          Archivo del horario
        </label>
        <input
          ref={input}
          id="recovery-schedule-file"
          type="file"
          onChange={(e) => {
            setSelectedFile(e.target.files?.[0] ?? null);
            setError(null);
          }}
          disabled={uploading}
          className="w-full min-w-0 rounded border border-rec-border-strong px-3 py-2 text-sm"
          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
        />
        {selectedFile && (
          <p className="break-words text-sm text-rec-text-muted">
            {selectedFile.name}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={onUpload} disabled={!selectedFile || uploading}>
            {uploading ? "Subiendo…" : "Publicar horario"}
          </Button>
          {scheduleUrl && (
            <a
              href={scheduleUrl}
              download
              className="inline-flex min-h-11 items-center text-sm text-rec-info-text underline"
            >
              Descargar archivo actual
            </a>
          )}
        </div>
      </div>
      <div className="sec-card min-h-48 overflow-hidden">
        {schedule.loading ? (
          <p role="status" className="p-4 text-sm text-rec-text-muted">
            Cargando archivo…
          </p>
        ) : schedule.error ? (
          <p role="alert" className="p-4 text-sm text-rec-danger-text">
            No se pudo consultar el horario.{" "}
            <button
              type="button"
              onClick={schedule.reload}
              className="min-h-11 font-semibold underline"
            >
              Reintentar horario
            </button>
          </p>
        ) : !blob ? (
          <p className="p-4 text-sm text-rec-text-muted">
            Aún no hay horario publicado para el período vigente.
          </p>
        ) : !scheduleUrl ? (
          <p role="status" className="p-4 text-sm text-rec-text-muted">
            Preparando archivo…
          </p>
        ) : blob.type === "application/pdf" ? (
          <iframe
            title="Horario de recuperación"
            src={scheduleUrl}
            className="min-h-[480px] w-full"
            sandbox="allow-same-origin"
          />
        ) : blob.type === "image/png" || blob.type === "image/jpeg" ? (
          <Image
            src={scheduleUrl}
            alt="Horario oficial de recuperación"
            width={1000}
            height={800}
            unoptimized
            className="h-auto max-h-[80vh] w-full object-contain"
          />
        ) : (
          <p className="p-4 text-sm text-rec-text-muted">
            El horario está publicado. Descarga el archivo para consultarlo en
            tu dispositivo.
          </p>
        )}
      </div>
    </section>
  );
}
