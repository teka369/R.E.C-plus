"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usersApi } from "@/lib/usersApi";
import { academicApi, type TeacherLoadSummary } from "@/lib/academicApi";
import { communicationApi, type ActivityFeedItem } from "@/lib/communicationApi";
import { recoveryApi } from "@/lib/recoveryApi";
import { getErrorMessage } from "@/lib/errors";

export default function SecretariaDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [studentsCount, setStudentsCount] = useState(0);
  const [teachersCount, setTeachersCount] = useState(0);
  const [gradesCount, setGradesCount] = useState(0);
  const [groupsCount, setGroupsCount] = useState(0);
  const [subjectsCount, setSubjectsCount] = useState(0);
  const [pendingRecoveries, setPendingRecoveries] = useState<number | null>(null);
  const [gradesData, setGradesData] = useState<{ id: number; nombre: string }[]>([]);
  const [groupsData, setGroupsData] = useState<{ id: number; gradeId: number; grade?: { id: number; nombre: string } }[]>([]);
  const [teacherLoadSummary, setTeacherLoadSummary] = useState<TeacherLoadSummary[]>([]);
  const [activityFeed, setActivityFeed] = useState<ActivityFeedItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    recoveryApi.getPendingCount(signal).then(({ pending }) => {
      if (!signal.aborted) setPendingRecoveries(pending);
    }).catch(() => {
      if (!signal.aborted) setPendingRecoveries(null);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    async function loadDashboardData() {
      setLoading(true);
      try {
        const [students, teachers, grades, groups, subjects, teacherLoad, feed] = await Promise.all([
          usersApi.listPaginated(1,1,"ESTUDIANTE"),
          usersApi.listPaginated(1,1,"PROFESOR"),
          academicApi.listGrades(),
          academicApi.listGroups(),
          academicApi.listSubjects(),
          academicApi.getTeacherLoadSummary(8),
          communicationApi.getActivityFeed(10),
        ]);
        setStudentsCount(students.meta.total);
        setTeachersCount(teachers.meta.total);
        setGradesCount(grades.length);
        setGroupsCount(groups.length);
        setSubjectsCount(subjects.length);
        setGradesData(grades);
        setGroupsData(groups);
        setTeacherLoadSummary(teacherLoad);
        setActivityFeed(feed);
        setError(null);
      } catch (err: unknown) {
        setError(getErrorMessage(err, "No se pudo cargar el panel de secretaría"));
      } finally {
        setLoading(false);
      }
    }

    void loadDashboardData();
  }, []);

  const quickActions = [
    { href: "/secretaria/usuarios/create?role=ESTUDIANTE", title: "Nuevo estudiante", note: "Alta individual" },
    { href: "/secretaria/usuarios/create?role=PROFESOR", title: "Nuevo docente", note: "Alta individual" },
    { href: "/secretaria/academico", title: "Asignar materias", note: "Gestión académica" },
    { href: "/secretaria/docentes", title: "Asignación docente", note: "Grupo + materia" },
    { href: "/secretaria/recuperaciones/configuracion", title: "Configurar recuperaciones", note: "Periodo oficial" },
    { href: "/secretaria/registro-masivo", title: "Registro masivo", note: "Carga por archivo" },
  ];

  const groupsByGrade = useMemo(() => {
    const groupsCountByGrade = groupsData.reduce<Record<number, number>>((acc, group) => {
      const gradeId = group.grade?.id ?? group.gradeId;
      acc[gradeId] = (acc[gradeId] ?? 0) + 1;
      return acc;
    }, {});

    return gradesData
      .map((grade) => ({ label: grade.nombre, value: groupsCountByGrade[grade.id] ?? 0 }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [gradesData, groupsData]);

  // The API returns only the requested top eight sorted in PostgreSQL.
  const teacherLoad = teacherLoadSummary.map(item => ({ id:item.teacherId, label:item.teacherName, value:item.assignmentCount }));

  const census = loading
    ? "Actualizando la institución…"
    : error ? "No se pudo consultar el censo" : `${studentsCount} ${studentsCount === 1 ? "estudiante" : "estudiantes"} · ${teachersCount} ${teachersCount === 1 ? "docente" : "docentes"} · ${gradesCount} ${gradesCount === 1 ? "grado" : "grados"} · ${groupsCount} ${groupsCount === 1 ? "grupo" : "grupos"} · ${subjectsCount} ${subjectsCount === 1 ? "materia" : "materias"}`;

  return (
    <section className="sec-page space-y-8">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Trabajo de hoy</h1>
          <p className="sec-subtitle max-w-2xl">{census}</p>
        </div>
        <Link
          href="/secretaria/academico"
          prefetch={false}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary"
        >
          Gestión académica
        </Link>
      </header>

      {error ? (
        <p className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">
          {error}
        </p>
      ) : null}

      {pendingRecoveries !== null && pendingRecoveries > 0 ? (
        <Link
          href="/secretaria/recuperaciones/pendientes"
          prefetch={false}
          className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text"
        >
          <span>
            {pendingRecoveries} solicitud{pendingRecoveries === 1 ? "" : "es"} de recuperación sin responder
          </span>
          <span className="font-semibold">Revisar</span>
        </Link>
      ) : pendingRecoveries === null ? (
        <Link href="/secretaria/recuperaciones/pendientes" prefetch={false}
          className="inline-flex min-h-11 items-center text-sm font-semibold underline">
          Consultar recuperaciones pendientes
        </Link>
      ) : null}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(16rem,0.85fr)]">
        <div className="space-y-8">
          <section>
            <h2 className="text-sm font-semibold text-rec-text-primary">Operaciones frecuentes</h2>
            <ul className="mt-3 divide-y divide-rec-border-default border-y border-rec-border-default">
              {quickActions.map((action) => (
                <li key={action.href}>
                  <Link
                    href={action.href}
                    prefetch={false}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:bg-rec-bg-muted"
                  >
                    <span className="font-medium text-rec-text-primary">{action.title}</span>
                    <span className="shrink-0 text-xs text-rec-text-muted">{action.note}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="overflow-x-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-rec-text-primary">Grupos por grado</h2>
              <Link href="/secretaria/academico?tab=resumen#sec-grupos" prefetch={false} className="text-xs font-semibold text-rec-primary">Abrir grupos</Link>
            </div>
            <p className="mt-1 text-xs text-rec-text-muted">Nombre completo, para no confundir niveles parecidos.</p>
            {groupsByGrade.length === 0 ? (
              <p className="mt-3 text-sm text-rec-text-muted">Todavía no hay grupos con grado asignado.</p>
            ) : (
              <table className="rec-stack-table mt-3 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-rec-text-muted">
                    <th className="py-2 font-medium">Grado</th>
                    <th className="py-2 text-right font-medium">Grupos</th>
                  </tr>
                </thead>
                <tbody>
                  {groupsByGrade.map((item) => (
                    <tr key={item.label} className="border-t border-rec-border-default">
                      <td className="py-2 pr-3 text-rec-text-primary" data-label="Grado">{item.label}</td>
                      <td className="py-2 text-right tabular-nums text-rec-text-secondary" data-label="Grupos">{item.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="overflow-x-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-rec-text-primary">Asignaciones por docente</h2>
              <Link href="/secretaria/docentes" prefetch={false} className="text-xs font-semibold text-rec-primary">
                Asignar
              </Link>
            </div>
            <p className="mt-1 text-xs text-rec-text-muted">Hasta ocho docentes por número de vínculos grupo–materia vigentes; no representa horas de clase.</p>
            {loading ? <p role="status" className="mt-3 text-sm text-rec-text-muted">Consultando asignaciones…</p> : error ? <p className="mt-3 text-sm text-rec-text-muted">No se pudo consultar la carga docente.</p> : teacherLoad.length === 0 ? (
              <p className="mt-3 text-sm text-rec-text-muted">No hay asignaciones activas para comparar.</p>
            ) : (
              <table className="rec-stack-table mt-3 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-rec-text-muted">
                    <th className="py-2 font-medium">Docente</th>
                    <th className="py-2 text-right font-medium">Asignaciones</th>
                  </tr>
                </thead>
                <tbody>
                  {teacherLoad.map((item) => (
                    <tr key={item.id} className="border-t border-rec-border-default">
                      <td className="py-2 pr-3 text-rec-text-primary" data-label="Docente" title={item.label}>
                        {item.label}
                      </td>
                      <td className="py-2 text-right tabular-nums text-rec-text-secondary" data-label="Asignaciones">{item.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <section>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-rec-text-primary">Actividad reciente</h2>
            <Link href="/secretaria/notificaciones" prefetch={false} className="text-sm font-semibold text-rec-primary">
              Ver avisos
            </Link>
          </div>
          {activityFeed.length === 0 ? (
            <p className="mt-3 text-sm text-rec-text-muted">No hay movimientos recientes en el feed.</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {activityFeed.map((item, index) => (
                <li key={`${item.type}-${item.date}-${index}`}>
                  <Link href={item.href} prefetch={false} className="block rounded-lg px-1 py-1 hover:bg-rec-bg-muted">
                    <p className="text-sm text-rec-text-primary">{item.description}</p>
                    <p className="mt-1 text-xs text-rec-text-muted">
                      {item.type} · {new Date(item.date).toLocaleDateString("es-CO")}
                    </p>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </section>
  );
}
