"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { usersApi, type UserDTO } from "@/lib/usersApi";
import Select from "@/components/ui/Select";
import { academicApi } from "@/lib/academicApi";
import { getErrorMessage } from "@/lib/errors";

type AssignStatus = "idle" | "loading" | "ok" | "error";
type CurrentGroupInfo = { id: number; label: string } | null;

export default function SecretariaEstudiantesPage() {
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<{ id: number; label: string }[]>([]);
  const [assignments, setAssignments] = useState<Record<number, string>>({});
  const [assignStatus, setAssignStatus] = useState<Record<number, AssignStatus>>({});
  const [currentGroup, setCurrentGroup] = useState<Record<number, CurrentGroupInfo>>({});
  const [selectedStudents, setSelectedStudents] = useState<Record<number, boolean>>({});
  const [bulkGroupId, setBulkGroupId] = useState("");
  const [bulkStatus, setBulkStatus] = useState<{ loading: boolean; message?: string; tone?: "ok" | "error" }>({ loading: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([usersApi.list("ESTUDIANTE"), academicApi.listGroups()])
      .then(([students, groupList]) => {
        if (cancelled) return;
        setUsers(students);
        setGroups(groupList.map((g) => ({ id: g.id, label: `${g.grade?.nombre ?? g.gradeId}-${g.nombre}` })));
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(getErrorMessage(err, "No se pudo cargar el directorio de estudiantes"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (users.length === 0 || groups.length === 0) return;
    let cancelled = false;
    (async () => {
      const map: Record<number, CurrentGroupInfo> = {};
      const groupResults = await Promise.allSettled(
        groups.map(async (g) => {
          const students = await academicApi.listGroupStudents(g.id);
          return { group: g, students };
        }),
      );

      for (const result of groupResults) {
        if (result.status !== "fulfilled") continue;
        for (const student of result.value.students) {
          map[student.id] = { id: result.value.group.id, label: result.value.group.label };
        }
      }

      for (const u of users) {
        if (!(u.id in map)) map[u.id] = null;
      }

      if (!cancelled) setCurrentGroup(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [users, groups]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const groupLabel = currentGroup[u.id]?.label ?? "";
      const matchesQuery = !q || `${u.nombres} ${u.apellidos} ${u.email} ${u.codigo} ${groupLabel}`.toLowerCase().includes(q);
      return matchesQuery;
    });
  }, [users, query, currentGroup]);

  const selectedVisibleIds = useMemo(
    () => visible.filter((u) => selectedStudents[u.id]).map((u) => u.id),
    [visible, selectedStudents],
  );

  const groupedCount = users.filter((u) => currentGroup[u.id]?.id).length;
  const census = loading
    ? "Cargando el directorio…"
    : `${users.length} ${users.length === 1 ? "estudiante" : "estudiantes"} · ${groupedCount} con grupo · ${Math.max(users.length - groupedCount, 0)} sin grupo`;

  async function assignOrChangeStudentGroup(studentId: number, groupId: number) {
    const current = currentGroup[studentId];
    if (current?.id) {
      await academicApi.deleteStudentGroup(studentId);
    }
    await academicApi.assignStudentToGroup(studentId, groupId);
  }

  async function runBulkStudentAssignment() {
    const groupId = Number(bulkGroupId);
    if (!groupId || selectedVisibleIds.length === 0) return;

    const groupLabel = groups.find((g) => g.id === groupId)?.label ?? String(groupId);
    let assigned = 0;
    let skipped = 0;
    let failed = 0;
    const groupUpdates: Record<number, CurrentGroupInfo> = {};

    setBulkStatus({ loading: true });
    setAssignStatus((prev) => {
      const next = { ...prev };
      for (const id of selectedVisibleIds) next[id] = "loading";
      return next;
    });

    for (const id of selectedVisibleIds) {
      const current = currentGroup[id];
      if (current?.id === groupId) {
        skipped += 1;
        setAssignStatus((prev) => ({ ...prev, [id]: "ok" }));
        continue;
      }

      try {
        await assignOrChangeStudentGroup(id, groupId);
        assigned += 1;
        groupUpdates[id] = { id: groupId, label: groupLabel };
        setAssignStatus((prev) => ({ ...prev, [id]: "ok" }));
      } catch {
        failed += 1;
        setAssignStatus((prev) => ({ ...prev, [id]: "error" }));
      }
    }

    setCurrentGroup((prev) => ({ ...prev, ...groupUpdates }));
    setAssignments((prev) => {
      const next = { ...prev };
      for (const id of selectedVisibleIds) next[id] = "";
      return next;
    });
    setSelectedStudents({});
    setBulkStatus({
      loading: false,
      tone: failed > 0 ? "error" : "ok",
      message: `Asignados: ${assigned}. Omitidos: ${skipped}. Fallidos: ${failed}.`,
    });
  }

  async function assignOne(student: UserDTO) {
    const gid = Number(assignments[student.id]);
    if (!gid) return;
    try {
      setAssignStatus((s) => ({ ...s, [student.id]: "loading" }));
      await assignOrChangeStudentGroup(Number(student.id), gid);
      setAssignStatus((s) => ({ ...s, [student.id]: "ok" }));
      const grpLabel = groups.find((g) => g.id === gid)?.label || "";
      setCurrentGroup((m) => ({ ...m, [student.id]: { id: gid, label: grpLabel } }));
      setAssignments((prev) => ({ ...prev, [student.id]: "" }));
    } catch {
      setAssignStatus((s) => ({ ...s, [student.id]: "error" }));
    }
  }

  async function removeAssignment(student: UserDTO) {
    const label = currentGroup[student.id]?.label;
    if (!label) return;
    if (!window.confirm(`¿Quitar a ${student.nombres} ${student.apellidos} del grupo ${label}?`)) return;
    try {
      setAssignStatus((s) => ({ ...s, [student.id]: "loading" }));
      await academicApi.deleteStudentGroup(Number(student.id));
      setCurrentGroup((m) => ({ ...m, [student.id]: null }));
      setAssignStatus((s) => ({ ...s, [student.id]: "ok" }));
    } catch {
      setAssignStatus((s) => ({ ...s, [student.id]: "error" }));
    }
  }

  function statusNote(studentId: number) {
    if (assignStatus[studentId] === "ok") return <span className="text-xs text-rec-success-text">Asignado</span>;
    if (assignStatus[studentId] === "error") return <span className="text-xs text-rec-danger-text">Error</span>;
    if (currentGroup[studentId]?.id === Number(assignments[studentId]) && assignments[studentId]) {
      return <span className="text-xs text-rec-warning-text">Ya está en ese grupo</span>;
    }
    return null;
  }

  function assignControls(student: UserDTO) {
    return (
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Select
              label="Grupo"
              options={[{ label: groups.length ? "Seleccione grupo" : "No hay grupos", value: "" }, ...groups.map((g) => ({ label: g.label, value: String(g.id) }))]}
              value={assignments[student.id] || ""}
              onChange={(e) => setAssignments((prev) => ({ ...prev, [student.id]: e.target.value }))}
              disabled={assignStatus[student.id] === "loading" || groups.length === 0}
            />
          </div>
          <Button
            size="sm"
            disabled={
              !assignments[student.id]
              || assignStatus[student.id] === "loading"
              || currentGroup[student.id]?.id === Number(assignments[student.id])
            }
            onClick={() => void assignOne(student)}
          >
            {currentGroup[student.id] ? "Cambiar" : "Asignar"}
          </Button>
        </div>
        {statusNote(student.id)}
      </div>
    );
  }

  function actionMenu(student: UserDTO) {
    return (
      <details className="relative">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-lg border border-rec-border-default px-3 text-sm font-medium text-rec-text-primary">
          Acciones
        </summary>
        <div className="absolute right-0 z-10 mt-1 min-w-44 rounded-lg border border-rec-border-default bg-rec-bg-elevated p-1 shadow-sm">
          <Link href={`/secretaria/usuarios/edit/${student.publicId}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm text-rec-text-primary hover:bg-rec-bg-muted">
            Editar
          </Link>
          {currentGroup[student.id] ? (
            <button type="button" className="block w-full rounded-md px-3 py-2 text-left text-sm text-rec-text-primary hover:bg-rec-bg-muted" onClick={() => void removeAssignment(student)}>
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

      {error ? (
        <p className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">{error}</p>
      ) : null}

      <Input
        label="Buscar"
        placeholder="Nombre, correo, código o grupo"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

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
            disabled={bulkStatus.loading || groups.length === 0}
          />
          <div className="flex flex-wrap items-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedStudents((prev) => {
                  const next = { ...prev };
                  for (const u of visible) next[u.id] = true;
                  return next;
                });
              }}
              disabled={visible.length === 0 || bulkStatus.loading}
            >
              Seleccionar visibles
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedStudents({})}
              disabled={selectedVisibleIds.length === 0 || bulkStatus.loading}
            >
              Limpiar selección
            </Button>
            <Button
              size="sm"
              disabled={!bulkGroupId || selectedVisibleIds.length === 0 || bulkStatus.loading}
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
          {users.length === 0 ? "Todavía no hay estudiantes. El registro individual está arriba." : "Ningún estudiante coincide con la búsqueda."}
        </p>
      ) : null}

      {!loading && visible.length > 0 ? (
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
                  {currentGroup[student.id]?.label ? `Grupo ${currentGroup[student.id]?.label}` : "Sin grupo"}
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
                        onChange={(e) => setSelectedStudents((prev) => ({ ...prev, [student.id]: e.target.checked }))}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-rec-text-primary">{student.nombres} {student.apellidos}</p>
                      <p className="text-xs text-rec-text-muted">{student.email}</p>
                    </td>
                    <td className="py-3 pr-3 text-rec-text-secondary">{student.codigo}</td>
                    <td className="py-3 pr-3">
                      <p className="text-rec-text-secondary">{currentGroup[student.id]?.label ?? "Sin grupo"}</p>
                      {currentGroup[student.id] ? (
                        <button type="button" className="mt-1 text-xs font-semibold text-rec-primary" onClick={() => void removeAssignment(student)}>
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
    </section>
  );
}
