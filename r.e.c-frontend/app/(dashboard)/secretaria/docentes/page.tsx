"use client";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { type UserDTO, type PaginatedResult } from "@/lib/usersApi";
import { useApi } from "@/hooks/useApi";
import Select from "@/components/ui/Select";
import { academicApi } from "@/lib/academicApi";
import { getErrorMessage } from "@/lib/errors";

type AssignStatus = "idle" | "loading" | "ok" | "error";

type TeacherAssignmentItem = {
  id: number;
  groupId: number;
  subjectId: number;
  groupLabel: string;
  subjectName: string;
  curriculumActive: boolean;
};

type TeacherAssignmentsState = {
  loaded: boolean;
  loading: boolean;
  expanded: boolean;
  items: TeacherAssignmentItem[];
  error?:string;
};

type GroupSubjectsState = {
  loading: boolean;
  loaded: boolean;
  options: { id: number; nombre: string }[];
  error?:string;
};

export default function SecretariaDocentesPage() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [groups, setGroups] = useState<{ id: number; label: string }[]>([]);
  const [assignments, setAssignments] = useState<Record<number, { groupId?: string; subjectId?: string }>>({});
  const [assignStatus, setAssignStatus] = useState<Record<number, AssignStatus>>({});
  const [assignmentError,setAssignmentError]=useState<Record<number,string>>({});
  const [removingAssignmentId,setRemovingAssignmentId]=useState<number|null>(null);
  const [teacherAssignmentsMap, setTeacherAssignmentsMap] = useState<Record<number, TeacherAssignmentsState>>({});
  const [groupSubjectsMap, setGroupSubjectsMap] = useState<Record<number, GroupSubjectsState>>({});
  const [selectedTeachers, setSelectedTeachers] = useState<Record<number, boolean>>({});
  const [bulkAssignment, setBulkAssignment] = useState<{ groupId: string; subjectId: string }>({ groupId: "", subjectId: "" });
  const [bulkStatus, setBulkStatus] = useState<{ loading: boolean; message?: string; tone?: "ok" | "error" }>({ loading: false });
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsAttempt, setGroupsAttempt] = useState(0);
  const groupRequests = useRef(new Set<number>());
  const assignmentRequests = useRef(new Set<number>());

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
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setGroupsError(getErrorMessage(cause,"No se pudieron cargar los grupos."));
    }).finally(() => {
      if (!controller.signal.aborted) setGroupsLoading(false);
    });
    return () => controller.abort();
  }, [groupsAttempt]);
  const params = new URLSearchParams({ role:"PROFESOR", page:String(page), limit:"20" });
  if (search) params.set("q",search);
  const ready = search === query.trim();
  const {data:directory, isLoading, isValidating, error, mutate} = useApi<PaginatedResult<UserDTO>>(
    ready ? `/users?${params}` : null, {shouldRetryOnError:false,keepPreviousData:false},
  );
  const loading = !ready || isLoading;
  const visible = ready && !error ? directory?.data ?? [] : [];
  const meta = ready && !error ? directory?.meta : undefined;
  const selectedVisibleTeacherIds = visible.filter(u=>selectedTeachers[u.id]).map(u=>u.id);
  const mutating = bulkStatus.loading || removingAssignmentId !== null || Object.values(assignStatus).some(status=>status==="loading");
  const unavailable = loading || isValidating || Boolean(error) || !meta || groupsLoading || Boolean(groupsError);
  const bulkGroupId = Number(bulkAssignment.groupId || 0);
  const bulkSubjectOptions = bulkGroupId ? (groupSubjectsMap[bulkGroupId]?.options ?? []) : [];
  const census = loading ? "Cargando el directorio…" : error || !meta ? "No se pudo consultar el directorio"
    : `${meta.total} ${search ? (meta.total===1?"docente encontrado":"docentes encontrados") : (meta.total===1?"docente":"docentes")}${groupsLoading||groupsError?"":` · ${groups.length} ${groups.length===1?"grupo disponible":"grupos disponibles"}`}`;

  function changePage(next: number) {
    setPage(next);
    setSelectedTeachers({});
    setBulkStatus({loading:false});
  }
  function mergeAssignment(teacherId:number,item:TeacherAssignmentItem) {
    setTeacherAssignmentsMap(prev=>{
      const current=prev[teacherId];
      if(!current?.loaded)return prev;
      return {...prev,[teacherId]:{...current,items:[...current.items.filter(a=>a.groupId!==item.groupId||a.subjectId!==item.subjectId),item]}};
    });
  }

  async function ensureGroupSubjects(groupId: number) {
    if (!groupId) return;
    const cached = groupSubjectsMap[groupId];
    if (cached?.loaded || groupRequests.current.has(groupId)) return;
    groupRequests.current.add(groupId);

    setGroupSubjectsMap((prev) => ({
      ...prev,
      [groupId]: { loading: true, loaded: false, options: prev[groupId]?.options ?? [] },
    }));

    try {
      const list = await academicApi.listGroupSubjects(groupId);
      const options = list.map((item) => ({ id: item.subject.id, nombre: item.subject.nombre }));
      setGroupSubjectsMap((prev) => ({
        ...prev,
        [groupId]: { loading: false, loaded: true, options },
      }));
    } catch(cause) {
      setGroupSubjectsMap((prev) => ({
        ...prev,
        [groupId]: { loading: false, loaded: false, options: prev[groupId]?.options ?? [],error:getErrorMessage(cause,"No se pudieron cargar las materias.") },
      }));
    } finally { groupRequests.current.delete(groupId); }
  }

  async function loadTeacherAssignments(teacherId: number, expandAfterLoad = false): Promise<TeacherAssignmentItem[]> {
    if (assignmentRequests.current.has(teacherId)) return [];
    assignmentRequests.current.add(teacherId);
    setTeacherAssignmentsMap((prev) => ({
      ...prev,
      [teacherId]: {
        loaded: prev[teacherId]?.loaded ?? false,
        loading: true,
        expanded: expandAfterLoad ? true : (prev[teacherId]?.expanded ?? false),
        items: prev[teacherId]?.items ?? [],
      },
    }));

    try {
      const list = await academicApi.listTeacherAssignments(teacherId);
      const items = list.map((a) => ({
        id: a.id,
        groupId: a.group.id,
        subjectId: a.subject.id,
        groupLabel: `${a.group.grade?.nombre}-${a.group.nombre}`,
        subjectName: a.subject.nombre,
        curriculumActive: a.curriculumActive !== false,
      }));

      setTeacherAssignmentsMap((prev) => ({
        ...prev,
        [teacherId]: {
          loaded: true,
          loading: false,
          expanded: expandAfterLoad ? true : (prev[teacherId]?.expanded ?? false),
          items,
        },
      }));

      return items;
    } catch(cause) {
      setTeacherAssignmentsMap((prev) => ({
        ...prev,
        [teacherId]: {
          loaded:false,
          loading: false,
          expanded: expandAfterLoad || (prev[teacherId]?.expanded ?? false),
          items: prev[teacherId]?.items ?? [],
          error:getErrorMessage(cause,"No se pudieron consultar las asignaciones."),
        },
      }));
      return [];
    } finally { assignmentRequests.current.delete(teacherId); }
  }

  async function runBulkTeacherAssignment() {
    const groupId = Number(bulkAssignment.groupId);
    const subjectId = Number(bulkAssignment.subjectId);
    if (!groupId || !subjectId || selectedVisibleTeacherIds.length===0 || unavailable || mutating || !bulkSubjectOptions.some(s=>s.id===subjectId)) return;
    const groupLabel = groups.find(g=>g.id===groupId)?.label ?? String(groupId);
    const subjectName = bulkSubjectOptions.find(s=>s.id===subjectId)?.nombre ?? String(subjectId);
    const ids = [...selectedVisibleTeacherIds];
    if (!window.confirm(`¿Confirmar la materia ${subjectName} en ${groupLabel} para ${ids.length} docentes de esta página? Las asignaciones existentes se conservan.`)) return;
    let assigned=0;
    let failed=0;
    const retry:Record<number,boolean>={};
    setBulkStatus({loading:true});
    setAssignStatus(prev=>({...prev,...Object.fromEntries(ids.map(id=>[id,"loading" as const]))}));
    // The API serializes curriculum writes for the same school. Avoid
    // flooding its single lock with 20 simultaneous transactions.
    for(const teacherId of ids) {
      try {
        const created=await academicApi.assignTeacher(teacherId,groupId,subjectId);
        mergeAssignment(teacherId,{id:created.id,groupId,subjectId,groupLabel,subjectName,curriculumActive:true});
        setAssignStatus(prev=>({...prev,[teacherId]:"ok"}));
        setAssignmentError(prev=>({...prev,[teacherId]:""}));
        assigned++;
      } catch(cause) {
        failed++;retry[teacherId]=true;
        setAssignStatus(prev=>({...prev,[teacherId]:"error"}));
        setAssignmentError(prev=>({...prev,[teacherId]:getErrorMessage(cause,"No se pudo asignar la materia.")}));
      }
    }
    setSelectedTeachers(retry);
    setBulkStatus({loading:false,tone:failed?"error":"ok",message:`Asignaciones confirmadas: ${assigned}. Fallidas: ${failed}.`});
  }

  async function toggleAssignments(teacher: UserDTO) {
    const state = teacherAssignmentsMap[teacher.id];
    if (state?.expanded) {
      setTeacherAssignmentsMap((m) => ({
        ...m,
        [teacher.id]: { ...(m[teacher.id] || { loaded: false, loading: false, expanded: false, items: [] }), expanded: false },
      }));
      return;
    }
    // Reopen against the server: another secretary could have changed the
    // assignment while this row was collapsed.
    await loadTeacherAssignments(Number(teacher.id), true);
  }

  async function assignOne(teacher: UserDTO) {
    const gid = Number(assignments[teacher.id]?.groupId);
    const sid = Number(assignments[teacher.id]?.subjectId);
    if (!gid || !sid || unavailable || mutating || !subjectOptions(gid).some(s=>s.id===sid)) return;
    try {
      setAssignStatus(s=>({...s,[teacher.id]:"loading"}));
      setAssignmentError(s=>({...s,[teacher.id]:""}));
      // The API is idempotent. Don't reject a stale cached duplicate or
      // invent a partial teacher roster as if it were the entire list.
      const created=await academicApi.assignTeacher(Number(teacher.id),gid,sid);
      const groupLabel=groups.find(g=>g.id===gid)?.label??String(gid);
      const subjectName=(groupSubjectsMap[gid]?.options??[]).find(s=>s.id===sid)?.nombre??String(sid);
      if(teacherAssignmentsMap[teacher.id]?.loaded){
        setTeacherAssignmentsMap(m=>{
          const current=m[teacher.id];
          const newItem={id:created.id,groupId:gid,subjectId:sid,groupLabel,subjectName,curriculumActive:true};
          return {...m,[teacher.id]:{...current,items:[...current.items.filter(item=>item.groupId!==gid||item.subjectId!==sid),newItem],expanded:true}};
        });
      }else{
        await loadTeacherAssignments(Number(teacher.id),true);
      }
      setAssignments(prev=>({...prev,[teacher.id]:{groupId:"",subjectId:""}}));
      setAssignStatus(s=>({...s,[teacher.id]:"ok"}));
    }catch(cause){
      setAssignmentError(s=>({...s,[teacher.id]:getErrorMessage(cause,"No se pudo asignar la materia.")}));
      setAssignStatus(s=>({...s,[teacher.id]:"error"}));
      // A removed subject may have been cached while another secretary changed it.
      try{
        const list=await academicApi.listGroupSubjects(gid);
        setGroupSubjectsMap(prev=>({...prev,[gid]:{loaded:true,loading:false,options:list.map(item=>({id:item.subject.id,nombre:item.subject.nombre}))}}));
      }catch{/* Preserve the write error, not a fake empty catalog. */}
    }
  }

  async function removeAssignment(teacher: UserDTO, item: TeacherAssignmentItem) {
    if(unavailable||mutating)return;
    if (!window.confirm(`¿Quitar ${item.subjectName} de ${teacher.nombres} ${teacher.apellidos} en ${item.groupLabel}? Se retira su asignación actual; las notas anteriores se conservan.`)) return;
    setRemovingAssignmentId(item.id);
    setAssignmentError(s=>({...s,[teacher.id]:""}));
    try{
      await academicApi.deleteTeacherAssignment(item.id);
      setTeacherAssignmentsMap(m=>({...m,[teacher.id]:{...m[teacher.id]!,items:m[teacher.id]!.items.filter(x=>x.id!==item.id)}}));
      setAssignStatus(s=>({...s,[teacher.id]:"idle"}));
    }catch(cause){
      setAssignmentError(s=>({...s,[teacher.id]:getErrorMessage(cause,"No se pudo retirar la asignación.")}));
    }finally{setRemovingAssignmentId(null);}
  }

  function subjectOptions(groupId: number) {
    return groupSubjectsMap[groupId]?.options ?? [];
  }

  function assignForm(teacher: UserDTO) {
    const selectedGroupId = Number(assignments[teacher.id]?.groupId || 0);
    const options = selectedGroupId ? subjectOptions(selectedGroupId) : [];
    const loadingSubjects = selectedGroupId ? Boolean(groupSubjectsMap[selectedGroupId]?.loading) : false;
    return (
      <div className="space-y-2">
        <div className="grid gap-2 md:grid-cols-2">
          <Select
            label="Grupo"
            options={[{ label: groups.length ? "Seleccione grupo" : "No hay grupos", value: "" }, ...groups.map((g) => ({ label: g.label, value: String(g.id) }))]}
            value={assignments[teacher.id]?.groupId || ""}
            onChange={(e) => {
              const nextGroupId = e.target.value;
              setAssignments((prev) => ({ ...prev, [teacher.id]: { groupId: nextGroupId, subjectId: "" } }));
              if (nextGroupId) void ensureGroupSubjects(Number(nextGroupId));
            }}
            disabled={unavailable || mutating || groups.length === 0}
          />
          <Select
            label="Materia"
            options={[
              { label: selectedGroupId ? "Seleccione materia" : "Seleccione un grupo primero", value: "" },
              ...options.map((s) => ({ label: s.nombre, value: String(s.id) })),
            ]}
            value={assignments[teacher.id]?.subjectId || ""}
            onChange={(e) => setAssignments((prev) => ({ ...prev, [teacher.id]: { ...(prev[teacher.id] || {}), subjectId: e.target.value } }))}
            disabled={unavailable || mutating || !selectedGroupId || loadingSubjects || Boolean(groupSubjectsMap[selectedGroupId]?.error)}
          />
        </div>
        {selectedGroupId&&groupSubjectsMap[selectedGroupId]?.error ? <div role="alert" className="text-xs text-rec-danger-text">
          {groupSubjectsMap[selectedGroupId].error}{" "}
          <button type="button" className="font-semibold underline" onClick={()=>void ensureGroupSubjects(selectedGroupId)}>Reintentar materias</button>
        </div>:null}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={unavailable || mutating || !assignments[teacher.id]?.groupId || !assignments[teacher.id]?.subjectId || !options.some(s=>s.id===Number(assignments[teacher.id]?.subjectId))}
            onClick={() => void assignOne(teacher)}
          >
            Asignar materia
          </Button>
          {assignStatus[teacher.id] === "ok" ? <span className="text-xs font-medium text-rec-success-text">Asignado correctamente</span> : null}
          {assignmentError[teacher.id] ? <span role="alert" className="text-xs font-medium text-rec-danger-text">{assignmentError[teacher.id]}</span> : assignStatus[teacher.id] === "error" ? <span className="text-xs font-medium text-rec-danger-text">Revisa grupo/materia</span> : null}
        </div>
      </div>
    );
  }

  function assignmentList(teacher: UserDTO) {
    const state = teacherAssignmentsMap[teacher.id];
    if (!state?.expanded) return null;
    return (
      <div className="mt-3 space-y-2 border-t border-rec-border-default pt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-rec-text-muted">Asignaciones</p>
        {state.loading ? <p className="text-sm text-rec-text-muted">Cargando asignaciones…</p> : null}
        {state.error ? <div role="alert" className="text-sm text-rec-danger-text">
          <p>{state.error}{state.items.length>0?" Se muestran datos de la última consulta.":""}</p>
          <button type="button" className="mt-1 font-semibold underline" onClick={()=>void loadTeacherAssignments(Number(teacher.id),true)}>Reintentar asignaciones</button>
        </div> : null}
        {!state.loading && !state.error && state.items.length === 0 ? <p className="text-sm text-rec-text-muted">Sin asignaciones</p> : null}
        <ul aria-label="Asignaciones" className="space-y-2">
          {state.items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 text-rec-text-primary">{item.subjectName} · {item.groupLabel}{!item.curriculumActive && <span className="block text-xs text-rec-warning-text">Vínculo sin materia vigente. No otorga acceso.</span>}</span>
              <button type="button" aria-label={`Quitar ${item.subjectName} de ${item.groupLabel}`} disabled={unavailable||mutating||state.loading||Boolean(state.error)} className="shrink-0 text-xs font-semibold text-rec-danger-text disabled:opacity-50" onClick={() => void removeAssignment(teacher, item)}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  function actionMenu(teacher: UserDTO) {
    const expanded = Boolean(teacherAssignmentsMap[teacher.id]?.expanded);
    return (
      <details className="relative">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-lg border border-rec-border-default px-3 text-sm font-medium text-rec-text-primary">
          Acciones
        </summary>
        <div className="absolute right-0 z-10 mt-1 min-w-48 rounded-lg border border-rec-border-default bg-rec-bg-elevated p-1 shadow-sm">
          <button type="button" aria-expanded={expanded} disabled={mutating||Boolean(teacherAssignmentsMap[teacher.id]?.loading)} className="block w-full rounded-md px-3 py-2 text-left text-sm text-rec-text-primary hover:bg-rec-bg-muted" onClick={() => void toggleAssignments(teacher)}>
            {expanded ? "Ocultar asignaciones" : "Ver asignaciones"}
          </button>
          <Link href={`/secretaria/usuarios/edit/${teacher.publicId}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm text-rec-text-primary hover:bg-rec-bg-muted">Editar</Link>
          <Link href={`/secretaria/usuarios/delete/${teacher.publicId}`} prefetch={false} className="block rounded-md px-3 py-2 text-sm text-rec-danger-text hover:bg-rec-bg-muted">Dar de baja</Link>
        </div>
      </details>
    );
  }

  return (
    <section className="sec-page space-y-8">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Docentes</h1>
          <p className="sec-subtitle max-w-2xl">{census}. Asigna grupo y materia sin salir de esta lista.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href="/secretaria/registro-masivo" prefetch={false} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-rec-border-default px-4 text-sm font-medium text-rec-text-primary">
            Registro masivo
          </Link>
          <Link href="/secretaria/usuarios/create?role=PROFESOR" prefetch={false} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary">
            Registrar docente
          </Link>
        </div>
      </header>

      {!loading && error ? <div className="flex flex-wrap items-center gap-3 rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text" role="alert">
        {getErrorMessage(error,"No se pudo cargar el directorio de docentes.")}
        <Button variant="secondary" onClick={()=>void mutate()}>Reintentar directorio</Button>
      </div> : null}
      {groupsError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-rec-danger-text">{groupsError}
        <Button variant="secondary" onClick={()=>{setGroupsLoading(true);setGroupsAttempt(n=>n+1);}}>Reintentar grupos</Button>
      </div>:null}

      <Input label="Buscar" placeholder="Nombre, correo o código" value={query} maxLength={120} disabled={mutating} onChange={e=>{setQuery(e.target.value);changePage(1);}} />
      {meta && <p className="text-sm text-rec-text-secondary" role="status">{meta.total} {meta.total===1?"docente":"docentes"} {search?(meta.total===1?"encontrado":"encontrados"):"en el colegio"} · Página {meta.page} de {Math.max(1,meta.totalPages)} · {visible.length} {visible.length===1?"visible":"visibles"}.</p>}

      <section aria-labelledby="teacher-bulk-title" className="space-y-3 border-y border-rec-border-default py-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="teacher-bulk-title" className="text-sm font-semibold text-rec-text-primary">Asignación masiva</h2>
          <p className="text-xs text-rec-text-muted">{selectedVisibleTeacherIds.length} seleccionados en esta vista</p>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Select
            label="Grupo"
            options={[{ label: groups.length ? "Seleccione grupo" : "No hay grupos", value: "" }, ...groups.map((g) => ({ label: g.label, value: String(g.id) }))]}
            value={bulkAssignment.groupId}
            onChange={(e) => {
              const nextGroupId = e.target.value;
              setBulkAssignment({ groupId: nextGroupId, subjectId: "" });
              if (nextGroupId) void ensureGroupSubjects(Number(nextGroupId));
            }}
            disabled={unavailable || mutating || groups.length === 0}
          />
          <Select
            label="Materia"
            options={[
              { label: bulkAssignment.groupId ? "Seleccione materia" : "Seleccione un grupo primero", value: "" },
              ...bulkSubjectOptions.map((s) => ({ label: s.nombre, value: String(s.id) })),
            ]}
            value={bulkAssignment.subjectId}
            onChange={(e) => setBulkAssignment((prev) => ({ ...prev, subjectId: e.target.value }))}
            disabled={unavailable || mutating || !bulkAssignment.groupId || Boolean(groupSubjectsMap[bulkGroupId]?.loading) || Boolean(groupSubjectsMap[bulkGroupId]?.error)}
          />
        </div>
        {bulkGroupId && groupSubjectsMap[bulkGroupId]?.error ? <div role="alert" className="text-sm text-rec-danger-text">{groupSubjectsMap[bulkGroupId].error} <button type="button" className="underline font-semibold" onClick={()=>void ensureGroupSubjects(bulkGroupId)}>Reintentar materias</button></div>:null}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedTeachers((prev) => {
                const next = { ...prev };
                for (const u of visible) next[u.id] = true;
                return next;
              });
            }}
            disabled={visible.length === 0 || unavailable || mutating}
          >
            Seleccionar visibles
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setSelectedTeachers({})} disabled={selectedVisibleTeacherIds.length === 0 || mutating}>
            Limpiar selección
          </Button>
          <Button
            size="sm"
            disabled={unavailable || mutating || !bulkAssignment.groupId || !bulkAssignment.subjectId || selectedVisibleTeacherIds.length === 0 || !bulkSubjectOptions.some(s=>s.id===Number(bulkAssignment.subjectId))}
            onClick={() => void runBulkTeacherAssignment()}
          >
            {bulkStatus.loading ? "Asignando…" : "Asignar materia"}
          </Button>
        </div>
        {bulkStatus.message ? (
          <p className={`text-sm ${bulkStatus.tone === "error" ? "text-rec-danger-text" : "text-rec-success-text"}`} role="status">{bulkStatus.message}</p>
        ) : null}
      </section>

      {loading ? <p className="text-sm text-rec-text-muted">Cargando docentes…</p> : null}
      {!loading && !error && visible.length === 0 ? (
        <p className="text-sm text-rec-text-muted">
          {search ? "Ningún docente coincide con la búsqueda." : meta?.total===0 ? "Todavía no hay docentes. El registro individual está arriba." : "No hay docentes en esta página."}
        </p>
      ) : null}

      {!loading && visible.length > 0 ? (
        <>
          <ul className="divide-y divide-rec-border-default border-y border-rec-border-default xl:hidden">
            {visible.map((teacher) => (
              <li key={teacher.id} className="space-y-3 py-4">
                <div className="flex items-start justify-between gap-3">
                  <label className="flex min-w-0 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 size-4"
                      aria-label={`Seleccionar a ${teacher.nombres} ${teacher.apellidos}`}
                      checked={Boolean(selectedTeachers[teacher.id])}
                      disabled={unavailable||mutating}
                      onChange={(e) => setSelectedTeachers((prev) => ({ ...prev, [teacher.id]: e.target.checked }))}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-rec-text-primary">{teacher.nombres} {teacher.apellidos}</span>
                      <span className="block truncate text-xs text-rec-text-muted">{teacher.email}</span>
                    </span>
                  </label>
                  {actionMenu(teacher)}
                </div>
                <p className="break-all text-xs text-rec-text-secondary">Código {teacher.codigo}</p>
                {assignForm(teacher)}
                {assignmentList(teacher)}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-rec-border-default text-left text-xs text-rec-text-muted">
                  <th className="py-2 pr-3 font-medium">Sel.</th>
                  <th className="py-2 pr-3 font-medium">Docente</th>
                  <th className="py-2 pr-3 font-medium">Código</th>
                  <th className="py-2 pr-3 font-medium">Asignación</th>
                  <th className="py-2 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((teacher) => (
                  <tr key={teacher.id} className="border-b border-rec-border-default align-top">
                    <td className="py-3 pr-3">
                      <input
                        type="checkbox"
                        className="size-4"
                        aria-label={`Seleccionar a ${teacher.nombres} ${teacher.apellidos}`}
                        checked={Boolean(selectedTeachers[teacher.id])}
                      disabled={unavailable||mutating}
                        onChange={(e) => setSelectedTeachers((prev) => ({ ...prev, [teacher.id]: e.target.checked }))}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-rec-text-primary">{teacher.nombres} {teacher.apellidos}</p>
                      <p className="text-xs text-rec-text-muted">{teacher.email}</p>
                    </td>
                    <td className="max-w-40 break-all py-3 pr-3 text-xs text-rec-text-secondary">{teacher.codigo}</td>
                    <td className="min-w-80 py-3 pr-3">
                      {assignForm(teacher)}
                      {assignmentList(teacher)}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-col items-start gap-1">
                        <button type="button" aria-expanded={Boolean(teacherAssignmentsMap[teacher.id]?.expanded)} disabled={mutating||Boolean(teacherAssignmentsMap[teacher.id]?.loading)} className="text-sm font-semibold text-rec-text-primary" onClick={() => void toggleAssignments(teacher)}>
                          {teacherAssignmentsMap[teacher.id]?.expanded ? "Ocultar asignaciones" : "Ver asignaciones"}
                        </button>
                        <Link href={`/secretaria/usuarios/edit/${teacher.publicId}`} prefetch={false} className="text-sm font-semibold text-rec-primary">Editar</Link>
                        <Link href={`/secretaria/usuarios/delete/${teacher.publicId}`} prefetch={false} className="text-sm font-semibold text-rec-danger-text">Dar de baja</Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      {meta && meta.totalPages>1 ? <nav aria-label="Paginación de docentes" className="flex flex-wrap items-center justify-between gap-3 border-t border-rec-border-default pt-3">
        <Button variant="secondary" disabled={page<=1||mutating||isValidating} onClick={()=>changePage(page-1)}>Anterior</Button>
        <span className="text-sm text-rec-text-secondary">Página {meta.page} de {meta.totalPages}</span>
        <Button variant="secondary" disabled={page>=meta.totalPages||mutating||isValidating} onClick={()=>changePage(page+1)}>Siguiente</Button>
      </nav>:null}
    </section>
  );
}
