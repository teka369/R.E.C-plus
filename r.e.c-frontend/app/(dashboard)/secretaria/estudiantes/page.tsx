"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { type UserDTO, type PaginatedResult } from "@/lib/usersApi";
import { useApi } from "@/hooks/useApi";
import Select from "@/components/ui/Select";
import { academicApi } from "@/lib/academicApi";
import { getErrorMessage } from "@/lib/errors";

type AssignStatus = "idle" | "loading" | "ok" | "error";
type DirectoryStudent = UserDTO & {
  currentGroup: { id: number; nombre: string; grade: { nombre: string } } | null;
  enrollmentConflict: boolean;
};
type Directory = PaginatedResult<DirectoryStudent> & {
  census: { total: number; withGroup: number; withoutGroup: number };
  activePeriod: { id: number; nombre: string } | null;
};
function groupLabel(student: DirectoryStudent) {
  if (student.enrollmentConflict) return "Matrículas en conflicto";
  const group = student.currentGroup;
  return group ? `${group.grade.nombre}-${group.nombre}` : "Sin grupo";
}

export default function SecretariaEstudiantesPage() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [groupFilter, setGroupFilter] = useState("");
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [assignStatus, setAssignStatus] = useState<Record<number, AssignStatus>>({});
  const [assignErrors, setAssignErrors] = useState<Record<number, string>>({});
  const [selectedStudents, setSelectedStudents] = useState<Record<number, boolean>>({});
  const [bulkGroupId, setBulkGroupId] = useState("");
  const [bulkStatus, setBulkStatus] = useState<{ loading: boolean; message?: string; tone?: "ok" | "error" }>({ loading: false });
  const [groups, setGroups] = useState<{ id: number; label: string }[]>([]);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [groupsAttempt, setGroupsAttempt] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    const controller = new AbortController();
    academicApi.listGroups(controller.signal).then(list => {
      if (controller.signal.aborted) return;
      setGroups(list.map(g => ({id:g.id,label:`${g.grade?.nombre ?? g.gradeId}-${g.nombre}`})));
      setGroupsError(null);
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setGroupsError(getErrorMessage(err, "No se pudieron cargar los grupos."));
    });
    return () => controller.abort();
  }, [groupsAttempt]);
  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (search) params.set("q",search);
  if (groupFilter) params.set("groupId",groupFilter);
  const ready = query.trim() === search;
  const { data: directory, isLoading, isValidating, error, mutate } = useApi<Directory>(
    ready ? `/academic/students/directory?${params}` : null, {shouldRetryOnError:false},
  );
  const loading = !ready || isLoading;
  const visible = ready && !error ? directory?.data ?? [] : [];
  const meta = ready && !error ? directory?.meta : undefined;
  const activePeriod = directory?.activePeriod;
  const selectedVisible = visible.filter(u => selectedStudents[u.id] && !u.enrollmentConflict);
  const selectedVisibleIds = selectedVisible.map(u => u.id);
  const mutating = bulkStatus.loading || Object.values(assignStatus).some(s => s === "loading");
  const unavailable = loading || isValidating || Boolean(error) || !activePeriod || Boolean(groupsError);
  const census = loading ? "Cargando el directorio…" : error || !directory
    ? "No se pudo consultar el directorio"
    : `${directory.census.total} estudiantes · ${directory.census.withGroup} con grupo · ${directory.census.withoutGroup} sin grupo`;
  function resetSelection() {
    setSelectedStudents({});
    setAssignments({});
    setAssignStatus({});
    setAssignErrors({});
    setBulkStatus({loading:false});
  }
  async function assignOrChangeStudentGroup(student: DirectoryStudent, groupId: number) {
    if (!activePeriod) throw new Error("No hay período académico activo.");
    await academicApi.assignStudentToGroup(student.id, groupId, student.currentGroup?.id ?? null, activePeriod.id);
  }

  async function runBulkStudentAssignment() {
    const groupId = Number(bulkGroupId);
    if (!groupId || selectedVisibleIds.length === 0 || unavailable || mutating) return;

    let assigned = 0;
    let skipped = 0;
    let failed = 0;
    const failedIds: Record<number, boolean> = {};
    setBulkStatus({ loading: true });
    setAssignStatus(prev => ({...prev, ...Object.fromEntries(selectedVisibleIds.map(id => [id, "loading" as const]))}));
    for (const student of selectedVisible) {
      try {
        // Even apparent no-ops are verified by the server against the
        // group and period snapshot, so a concurrent change is not hidden.
        await assignOrChangeStudentGroup(student, groupId);
        if (student.currentGroup?.id === groupId) skipped += 1;
        else assigned += 1;
        setAssignStatus(prev => ({ ...prev, [student.id]: "ok" }));
      } catch (err) {
        failed += 1;
        failedIds[student.id] = true;
        setAssignErrors(prev => ({...prev, [student.id]: getErrorMessage(err, "No se pudo cambiar el grupo.")}));
        setAssignStatus(prev => ({ ...prev, [student.id]: "error" }));
      }
    }
    setAssignments({});
    setSelectedStudents(failedIds);
    await mutate().catch(() => undefined);
    setBulkStatus({
      loading: false,
      tone: failed > 0 ? "error" : "ok",
      message: `Asignados: ${assigned}. Sin cambios: ${skipped}. Fallidos: ${failed}.`,
    });
  }

  async function assignOne(student: DirectoryStudent) {
    const gid = Number(assignments[student.id]);
    if (!gid || unavailable || mutating || student.enrollmentConflict) return;
    setAssignStatus(s => ({ ...s, [student.id]: "loading" }));
    try {
      await assignOrChangeStudentGroup(student, gid);
      setAssignments(prev => ({ ...prev, [student.id]: "" }));
      await mutate().catch(() => undefined);
      setAssignStatus(s => ({ ...s, [student.id]: "ok" }));
    } catch (err) {
      setAssignErrors(prev => ({...prev, [student.id]: getErrorMessage(err, "No se pudo cambiar el grupo.")}));
      await mutate().catch(() => undefined);
      setAssignStatus(s => ({ ...s, [student.id]: "error" }));
    }
  }

  async function removeAssignment(student: DirectoryStudent) {
    if (!student.currentGroup || !activePeriod || unavailable || mutating) return;
    if (!window.confirm(`¿Quitar a ${student.nombres} ${student.apellidos} del grupo ${groupLabel(student)}? Se conservará su historial.`)) return;
    setAssignStatus(s => ({ ...s, [student.id]: "loading" }));
    try {
      await academicApi.deleteStudentGroup(student.id, student.currentGroup.id, activePeriod.id);
      await mutate().catch(() => undefined);
      setAssignStatus(s => ({ ...s, [student.id]: "idle" }));
    } catch (err) {
      setAssignErrors(prev => ({...prev, [student.id]: getErrorMessage(err, "No se pudo retirar la matrícula.")}));
      await mutate().catch(() => undefined);
      setAssignStatus(s => ({ ...s, [student.id]: "error" }));
    }
  }

  function statusNote(student: DirectoryStudent) {
    const studentId = student.id;
    if (assignStatus[studentId] === "ok") return <span className="text-xs text-rec-success-text">Actualizado</span>;
    if (assignStatus[studentId] === "error") return <span className="text-xs text-rec-danger-text" role="alert">{assignErrors[studentId] ?? "No se pudo actualizar."}</span>;
    if (student.currentGroup?.id === Number(assignments[studentId]) && assignments[studentId]) {
      return <span className="text-xs text-rec-warning-text">Ya está en ese grupo</span>;
    }
    return null;
  }

  function assignControls(student: DirectoryStudent) {
    if (student.enrollmentConflict) return <p className="text-sm text-rec-danger-text">Matrículas inconsistentes. Contacta soporte antes de cambiar el grupo.</p>;
    return (
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Select
              label="Grupo"
              options={[{ label: groups.length ? "Seleccione grupo" : "No hay grupos", value: "" }, ...groups.map((g) => ({ label: g.label, value: String(g.id) }))]}
              value={assignments[student.id] || ""}
              onChange={(e) => setAssignments((prev) => ({ ...prev, [student.id]: e.target.value }))}
              disabled={unavailable || mutating || groups.length === 0}
            />
          </div>
          <Button
            size="sm"
            disabled={
              !assignments[student.id]
              || unavailable || mutating
              || student.currentGroup?.id === Number(assignments[student.id])
            }
            onClick={() => void assignOne(student)}
          >
            {student.currentGroup ? "Cambiar" : "Asignar"}
          </Button>
        </div>
        {statusNote(student)}
      </div>
    );
  }

  function actionMenu(student: DirectoryStudent) {
    return (
      <details className="relative">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-lg border border-rec-border-default px-3 text-sm font-medium text-rec-text-primary">
          Acciones
        </summary>
        <div className="absolute right-0 z-10 mt-1 min-w-44 rounded-lg border border-rec-border-default bg-rec-bg-elevated p-1 shadow-sm">
          <Link href={`/secretaria/usuarios/edit/${student.publicId}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm text-rec-text-primary hover:bg-rec-bg-muted">
            Editar
          </Link>
          {student.currentGroup ? (
            <button type="button" className="block w-full rounded-md px-3 py-2 text-left text-sm text-rec-text-primary hover:bg-rec-bg-muted" disabled={unavailable || mutating} onClick={() => void removeAssignment(student)}>
              Quitar del grupo
            </button>
          ) : null}
          <Link href={`/secretaria/usuarios/delete/${student.publicId}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm text-rec-danger-text hover:bg-rec-bg-muted">
            Dar de baja
          </Link>
        </div>
      </details>
    );
  }

  return (
    <section className="sec-page space-y-8">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Estudiantes</h1>
          <p className="sec-subtitle max-w-2xl">{census}</p>
        </div>
        <Link
          href="/secretaria/usuarios/create?role=ESTUDIANTE"
          prefetch={false}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary"
        >
          Registrar estudiante
        </Link>
      </header>

      {!loading && error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">
          {getErrorMessage(error, "No se pudo cargar el directorio.")}
          <Button variant="secondary" onClick={() => void mutate()}>Reintentar</Button>
        </div>
      ) : null}
      {groupsError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-rec-danger-text">
        {groupsError}<Button variant="secondary" onClick={() => setGroupsAttempt(n=>n+1)}>Reintentar grupos</Button>
      </div> : null}
      {!loading && !error && directory && !activePeriod ? <p role="status" className="rounded-lg border border-rec-border-default p-3 text-sm">No hay un período académico activo. Actívalo antes de asignar grupos.</p> : null}
      {activePeriod && !error ? <p className="text-sm text-rec-text-secondary">Período actual: {activePeriod.nombre}</p> : null}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Input label="Buscar" placeholder="Nombre, correo, código o grupo" value={query} maxLength={120}
          disabled={mutating}
          onChange={e => {setQuery(e.target.value);setPage(1);resetSelection();}} />
        <Select label="Filtrar por grupo" value={groupFilter} disabled={mutating}
          options={[{label:"Todos los grupos",value:""},...groups.map(g=>({label:g.label,value:String(g.id)}))]}
          onChange={e=>{setGroupFilter(e.target.value);setPage(1);resetSelection();}} />
      </div>

      <section className="space-y-3 border-y border-rec-border-default py-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-sm font-semibold text-rec-text-primary">Asignación masiva</h2>
          <p className="text-xs text-rec-text-muted">{selectedVisibleIds.length} seleccionados en esta vista</p>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(12rem,1fr)_auto]">
          <Select
            label="Grupo destino"
            options={[{ label: groups.length ? "Seleccione grupo" : "No hay grupos", value: "" }, ...groups.map((g) => ({ label: g.label, value: String(g.id) }))]}
            value={bulkGroupId}
            onChange={(e) => setBulkGroupId(e.target.value)}
            disabled={unavailable || mutating || groups.length === 0}
          />
          <div className="flex flex-wrap items-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedStudents((prev) => {
                  const next = { ...prev };
                  for (const u of visible) if (!u.enrollmentConflict) next[u.id] = true;
                  return next;
                });
              }}
              disabled={visible.length === 0 || unavailable || mutating}
            >
              Seleccionar visibles
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedStudents({})}
              disabled={selectedVisibleIds.length === 0 || mutating}
            >
              Limpiar selección
            </Button>
            <Button
              size="sm"
              disabled={!bulkGroupId || selectedVisibleIds.length === 0 || unavailable || mutating}
              onClick={() => void runBulkStudentAssignment()}
            >
              {bulkStatus.loading ? "Asignando…" : "Asignar grupo"}
            </Button>
          </div>
        </div>
        {bulkStatus.message ? (
          <p className={`text-sm ${bulkStatus.tone === "error" ? "text-rec-danger-text" : "text-rec-success-text"}`} role="status">{bulkStatus.message}</p>
        ) : null}
      </section>

      {loading ? <p className="text-sm text-rec-text-muted">Cargando estudiantes…</p> : null}
      {!loading && !error && visible.length === 0 ? (
        <p className="text-sm text-rec-text-muted">
          {directory?.census.total === 0 ? "Todavía no hay estudiantes. El registro individual está arriba." : "Ningún estudiante coincide con la búsqueda."}
        </p>
      ) : null}

      {!loading && !error && visible.length > 0 ? (
        <>
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default lg:hidden">
            {visible.map((student) => (
              <li key={student.id} className="space-y-3 py-4">
                <div className="flex items-start justify-between gap-3">
                  <label className="flex min-w-0 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 size-4"
                      aria-label={`Seleccionar a ${student.nombres} ${student.apellidos}`}
                      checked={Boolean(selectedStudents[student.id])}
                      disabled={unavailable || mutating || student.enrollmentConflict}
                      onChange={(e) => setSelectedStudents((prev) => ({ ...prev, [student.id]: e.target.checked }))}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-rec-text-primary">{student.nombres} {student.apellidos}</span>
                      <span className="block truncate text-xs text-rec-text-muted">{student.email}</span>
                    </span>
                  </label>
                  {actionMenu(student)}
                </div>
                <p className="text-xs text-rec-text-secondary">Código {student.codigo}</p>
                <p className="text-sm text-rec-text-secondary">
                  {groupLabel(student)}
                </p>
                {assignControls(student)}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-rec-border-default text-left text-xs text-rec-text-muted">
                  <th className="py-2 pr-3 font-medium">Sel.</th>
                  <th className="py-2 pr-3 font-medium">Estudiante</th>
                  <th className="py-2 pr-3 font-medium">Código</th>
                  <th className="py-2 pr-3 font-medium">Grupo</th>
                  <th className="py-2 pr-3 font-medium">Asignar</th>
                  <th className="py-2 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((student) => (
                  <tr key={student.id} className="border-b border-rec-border-default align-top">
                    <td className="py-3 pr-3">
                      <input
                        type="checkbox"
                        className="size-4"
                        aria-label={`Seleccionar a ${student.nombres} ${student.apellidos}`}
                        checked={Boolean(selectedStudents[student.id])}
                      disabled={unavailable || mutating || student.enrollmentConflict}
                        onChange={(e) => setSelectedStudents((prev) => ({ ...prev, [student.id]: e.target.checked }))}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-rec-text-primary">{student.nombres} {student.apellidos}</p>
                      <p className="text-xs text-rec-text-muted">{student.email}</p>
                    </td>
                    <td className="py-3 pr-3 text-rec-text-secondary">{student.codigo}</td>
                    <td className="py-3 pr-3">
                      <p className="text-rec-text-secondary">{groupLabel(student)}</p>
                      {student.currentGroup ? (
                        <button type="button" className="mt-1 text-xs font-semibold text-rec-primary" disabled={unavailable || mutating} onClick={() => void removeAssignment(student)}>
                          Quitar asignación
                        </button>
                      ) : null}
                    </td>
                    <td className="min-w-64 py-3 pr-3">{assignControls(student)}</td>
                    <td className="py-3">
                      <div className="flex flex-col items-start gap-1">
                        <Link href={`/secretaria/usuarios/edit/${student.publicId}`} prefetch={false} className="text-sm font-semibold text-rec-primary">Editar</Link>
                        <Link href={`/secretaria/usuarios/delete/${student.publicId}`} prefetch={false} className="text-sm font-semibold text-rec-danger-text">Dar de baja</Link>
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
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1 || mutating} onClick={() => {setPage(p=>p-1);resetSelection();}}>Anterior</Button>
          <span className="text-sm text-rec-text-muted">Página {meta.page} de {Math.max(1,meta.totalPages)} · {meta.total} resultados</span>
          <Button size="sm" variant="secondary" disabled={page >= meta.totalPages || mutating} onClick={() => {setPage(p=>p+1);resetSelection();}}>Siguiente</Button>
        </div>
      ) : null}
    </section>
  );
}
