"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { UserRole } from "@/types/user";
import { type PaginatedResult, type UserDTO } from "@/lib/usersApi";
import { useApi } from "@/hooks/useApi";
import { getErrorMessage } from "@/lib/errors";

function roleLabel(role: string) {
  if (role === "ESTUDIANTE") return "Estudiante";
  if (role === "PROFESOR") return "Docente";
  if (role === "SECRETARIA") return "Secretaría";
  if (role === "SUPER_ADMIN") return "Super admin";
  return role;
}

export default function UsuariosPage() {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<UserRole | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (role !== "ALL") params.set("role", role);
  if (search) params.set("q", search);
  const ready = query.trim() === search;
  const key = ready ? `/users?${params}` : null;
  const { data: result, isLoading, error, mutate } = useApi<PaginatedResult<UserDTO>>(key, { shouldRetryOnError: false });
  const meta = ready && !error ? result?.meta : undefined;
  const visible = ready && !error ? result?.data ?? [] : [];
  const busy = !ready || isLoading;
  const census = busy ? "Cargando cuentas…" : error ? "No se pudieron consultar las cuentas"
    : `${meta?.total ?? 0} ${search || role !== "ALL" ? (meta?.total === 1 ? "cuenta encontrada" : "cuentas encontradas") : (meta?.total === 1 ? "cuenta en la institución" : "cuentas en la institución")}`;

  return (
    <section className="sec-page space-y-8">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Usuarios y accesos</h1>
          <p className="sec-subtitle max-w-2xl">{census}. Aquí se administran las cuentas que ya existen; el alta de un rol también está en su directorio.</p>
        </div>
        <Link
          href="/secretaria/usuarios/create"
          prefetch={false}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary"
        >
          Crear usuario
        </Link>
      </header>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Input
          label="Buscar"
          placeholder="Nombre, correo o código"
          value={query}
          maxLength={120}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
        />
        <Select
          label="Rol"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as UserRole | "ALL");
            setPage(1);
          }}
          options={[
            { label: "Todos", value: "ALL" },
            { label: "Estudiante", value: "ESTUDIANTE" },
            { label: "Docente", value: "PROFESOR" },
            { label: "Secretaría", value: "SECRETARIA" },
          ]}
        />
      </div>

      {busy ? <p role="status" className="text-sm text-rec-text-muted">Cargando usuarios…</p> : null}
      {!busy && error ? <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-rec-danger-border bg-rec-danger-bg p-3 text-sm text-rec-danger-text">
        {getErrorMessage(error, "No se pudieron cargar las cuentas.")}
        <Button variant="secondary" onClick={() => void mutate()}>Reintentar</Button>
      </div> : null}
      {!busy && !error && visible.length === 0 ? (
        <p className="text-sm text-rec-text-muted">No hay cuentas para esta búsqueda o este rol.</p>
      ) : null}

      {!busy && !error && visible.length > 0 ? (
        <>
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default lg:hidden">
            {visible.map((user) => (
              <li key={user.publicId} className="space-y-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-rec-text-primary">{user.nombres} {user.apellidos}</p>
                    <p className="truncate text-xs text-rec-text-muted">{user.email}</p>
                  </div>
                  <details className="relative">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg border border-rec-border-default px-3 text-sm font-medium">Acciones</summary>
                    <div className="absolute right-0 z-10 mt-1 min-w-36 rounded-lg border border-rec-border-default bg-rec-bg-elevated p-1 shadow-sm">
                      <Link href={`/secretaria/usuarios/edit/${user.publicId}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm">Editar</Link>
                      <Link href={`/secretaria/usuarios/delete/${user.publicId}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm text-rec-danger-text">Dar de baja</Link>
                    </div>
                  </details>
                </div>
                <p className="text-sm text-rec-earth">{roleLabel(user.role)}</p>
                <p className="break-all text-xs text-rec-text-secondary">Código {user.codigo}</p>
                {user.mustChangePassword ? <p className="text-xs text-rec-warning-text">Debe cambiar la contraseña</p> : null}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-rec-border-default text-left text-xs text-rec-text-muted">
                  <th className="py-2 pr-3 font-medium">Cuenta</th>
                  <th className="py-2 pr-3 font-medium">Rol</th>
                  <th className="py-2 pr-3 font-medium">Código</th>
                  <th className="py-2 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((user) => (
                  <tr key={user.publicId} className="border-b border-rec-border-default">
                    <td className="py-3 pr-3">
                      <p className="font-medium text-rec-text-primary">{user.nombres} {user.apellidos}</p>
                      <p className="text-xs text-rec-text-muted">{user.email}</p>
                      {user.mustChangePassword ? <p className="text-xs text-rec-warning-text">Debe cambiar la contraseña</p> : null}
                    </td>
                    <td className="py-3 pr-3 text-rec-earth">{roleLabel(user.role)}</td>
                    <td className="max-w-48 break-all py-3 pr-3 text-xs text-rec-text-secondary">{user.codigo}</td>
                    <td className="py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Link href={`/secretaria/usuarios/edit/${user.publicId}`} prefetch={false} className="text-sm font-semibold text-rec-primary">Editar</Link>
                        <Link href={`/secretaria/usuarios/delete/${user.publicId}`} prefetch={false} className="text-sm font-semibold text-rec-danger-text">Dar de baja</Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {meta && (meta.totalPages > 1 || page > 1) ? (
        <div className="flex items-center justify-center gap-2">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
          <span className="text-sm text-rec-text-muted">Página {meta.page} de {meta.totalPages}</span>
          <Button variant="secondary" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
        </div>
      ) : null}
    </section>
  );
}
