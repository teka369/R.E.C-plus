"use client";
import type { RecoveryRequestPage } from "@/lib/recoveryApi";

export function RecoveryPagination({
  meta,
  page,
  onPage,
  loading,
  error,
  retry,
}: {
  meta: RecoveryRequestPage["meta"] | null;
  page: number;
  onPage: (page: number) => void;
  loading: boolean;
  error: boolean;
  retry: () => void;
}) {
  if (error)
    return (
      <div
        role="alert"
        className="border-t border-rec-border-default p-3 text-sm text-rec-danger-text"
      >
        No se pudieron cargar las solicitudes.{" "}
        <button
          type="button"
          onClick={retry}
          className="min-h-11 font-semibold underline"
        >
          Reintentar solicitudes
        </button>
      </div>
    );
  if (loading)
    return (
      <p
        role="status"
        className="border-t border-rec-border-default p-3 text-sm text-rec-text-muted"
      >
        Cargando solicitudes…
      </p>
    );
  if (!meta) return null;
  const totalPages = Math.max(1, meta.totalPages);
  return (
    <div className="space-y-2 border-t border-rec-border-default p-3 text-sm">
      <p aria-live="polite" className="text-rec-text-muted">
        {meta.total} {meta.total === 1 ? "solicitud" : "solicitudes"} · página{" "}
        {meta.page} de {totalPages}
      </p>
      {totalPages > 1 && (
        <nav aria-label="Páginas de solicitudes" className="flex gap-2">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => onPage(page - 1)}
            className="min-h-11 flex-1 rounded-lg border border-rec-border-default px-2 disabled:opacity-40"
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
            className="min-h-11 flex-1 rounded-lg border border-rec-border-default px-2 disabled:opacity-40"
          >
            Siguiente
          </button>
        </nav>
      )}
    </div>
  );
}
