"use client";
import React, { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Button from "@/components/ui/Button";
import { usersApi, type UserDTO } from "@/lib/usersApi";
import { getErrorMessage } from "@/lib/errors";

export default function DeleteUsuarioPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  // Never display/confirm the previous account if navigation changes the ID
  // while the profile request is still pending.
  const [loaded, setLoaded] = useState<{ id: string; user: UserDTO | null; error?: string } | null>(null);
  const [action, setAction] = useState<{ id: string; pending: boolean; error?: string } | null>(null);
  const user = loaded?.id === id ? loaded.user : null;
  const loading = loaded?.id !== id;
  const submitting = action?.id === id && action.pending;
  const error = (action?.id === id ? action.error : undefined) ?? (loaded?.id === id ? loaded.error : undefined);
  const target = user?.role === "ESTUDIANTE" ? "/secretaria/estudiantes" : user?.role === "PROFESOR" ? "/secretaria/docentes" : "/secretaria/usuarios";

  useEffect(() => {
    const abort = new AbortController();
    usersApi.get(id, abort.signal).then((account) => {
      if (!abort.signal.aborted) setLoaded({ id, user: account.publicId === id ? account : null });
    }).catch((err: unknown) => {
      if (!abort.signal.aborted) setLoaded({ id, user: null, error: getErrorMessage(err, "Error al cargar usuario") });
    });
    return () => abort.abort();
  }, [id]);

  const onDelete = async () => {
    if (submitting || !user || user.publicId !== id) return;
    setAction({ id, pending: true });
    try {
      await usersApi.remove(user.publicId);
      router.push(target);
    } catch (err: unknown) {
      setAction({ id, pending: false, error: getErrorMessage(err, "No se pudo dar de baja la cuenta") });
    }
  };

  return (
    <section className="sec-page space-y-5">
      <header className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
        <h1 className="sec-title mt-1">{user ? `Dar de baja a ${user.nombres} ${user.apellidos}` : "Dar de baja cuenta"}</h1>
        <p className="sec-subtitle max-w-2xl">Se revocará el acceso de la cuenta y se conservarán sus registros académicos. No se restaura desde esta pantalla.</p>
      </header>
      {loading && <p className="text-sm text-rec-text-muted">Cargando usuario...</p>}
      {error && <p role="alert" className="text-sm text-rec-danger-text">{error}</p>}
      {!loading && !error && !user ? (
        <p className="sec-muted">Usuario no encontrado.</p>
      ) : !loading && user ? (
        <div className="sec-card p-4 space-y-3 max-w-xl">
          <p className="text-sm text-rec-text-secondary">
            ¿Confirmas la baja de <span className="font-medium">{user.nombres} {user.apellidos}</span> ({user.email})?
          </p>
          <div className="flex flex-wrap gap-2">
            {user.role === "PROFESOR" && <p className="text-sm text-rec-text-muted">Si tiene grupos o materias a cargo, reasígnalos antes de continuar.</p>}
            <Button variant="danger" disabled={submitting} onClick={onDelete}>{submitting ? "Procesando…" : "Confirmar baja"}</Button>
            <Button
              variant="secondary" disabled={submitting}
              onClick={() => router.push(target)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}