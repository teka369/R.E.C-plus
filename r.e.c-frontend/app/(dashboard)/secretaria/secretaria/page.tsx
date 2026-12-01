"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Input from "@/components/ui/Input";
import { usersApi, type UserDTO } from "@/lib/usersApi";
import { getErrorMessage } from "@/lib/errors";

export default function SecretariaPersonalPage() {
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    usersApi.list("SECRETARIA")
      .then((list) => {
        if (!cancelled) {
          setUsers(list);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(getErrorMessage(err, "No se pudo cargar el personal de secretaría"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => !q || `${u.nombres} ${u.apellidos} ${u.email} ${u.codigo}`.toLowerCase().includes(q));
  }, [users, query]);

  return (
    <section className="sec-page space-y-8">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Personal de secretaría</h1>
          <p className="sec-subtitle max-w-2xl">
            {loading ? "Cargando el equipo…" : `${users.length} ${users.length === 1 ? "cuenta" : "cuentas"} con acceso administrativo.`}
          </p>
        </div>
        <Link
          href="/secretaria/usuarios/create?role=SECRETARIA"
          prefetch={false}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary"
        >
          Registrar secretaría
        </Link>
      </header>

      {error ? <p className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">{error}</p> : null}
      <Input label="Buscar" placeholder="Nombre, correo o código" value={query} onChange={(e) => setQuery(e.target.value)} />

      {loading ? <p className="text-sm text-rec-text-muted">Cargando personal…</p> : null}
      {!loading && !error && visible.length === 0 ? (
        <p className="text-sm text-rec-text-muted">{users.length === 0 ? "No hay más cuentas de secretaría." : "Nadie coincide con la búsqueda."}</p>
      ) : null}

      {!loading && visible.length > 0 ? (
        <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
          {visible.map((user) => (
            <li key={user.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-rec-text-primary">{user.nombres} {user.apellidos}</p>
                <p className="truncate text-xs text-rec-text-muted">{user.email}</p>
                <p className="break-all text-xs text-rec-text-secondary">Código {user.codigo}</p>
              </div>
              <div className="flex gap-3 text-sm font-semibold">
                <Link href={`/secretaria/usuarios/edit/${user.publicId}`} prefetch={false} className="text-rec-primary">Editar</Link>
                <Link href={`/secretaria/usuarios/delete/${user.publicId}`} prefetch={false} className="text-rec-danger-text">Eliminar</Link>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
