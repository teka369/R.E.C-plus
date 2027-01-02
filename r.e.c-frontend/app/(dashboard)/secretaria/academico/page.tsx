"use client";
import Link from "next/link";
import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";
import { academicApi, type Grade, type Group, type Subject } from "@/lib/academicApi";
import { usersApi, type UserDTO } from "@/lib/usersApi";
import { useAuth } from "@/hooks/useAuth";
import { getErrorMessage } from "@/lib/errors";
import GradingPolicyConfig from "@/components/secretaria/GradingPolicyConfig";

type GroupSubjectsState = {
  loaded: boolean;
  loading: boolean;
  items: { id: number; subject: Subject }[];
  error?: string;
};

type BulkOperationStatus = {
  loading: boolean;
  message?: string;
  tone?: "ok" | "error";
};
type AcademicoTab = "estructura" | "asignaciones" | "resumen";
type CatalogRemoval = { kind: "grado" | "grupo"; id: number; label: string };

function AcademicoContent() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const canConfigureGrading =
    user?.role === "SECRETARIA" || user?.role === "SUPER_ADMIN";

  const [grades, setGrades] = useState<Grade[]>([]);
  const [groups, setGroups] = useState<(Group & { grade?: Grade })[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<UserDTO[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<"loading" | "ready" | "error">("loading");
  const [catalogAttempt, setCatalogAttempt] = useState(0);

  const [gradeName, setGradeName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupGradeId, setGroupGradeId] = useState<string>("");
  const [subjectName, setSubjectName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");

  const [assignDirectorGroupId, setAssignDirectorGroupId] = useState<string>("");
  const [assignDirectorId, setAssignDirectorId] = useState<string>("");

  const [assignGroupId, setAssignGroupId] = useState<string>("");
  const [assignSubjectId, setAssignSubjectId] = useState<string>("");
  const [singleAssignmentStatus,setSingleAssignmentStatus]=useState<BulkOperationStatus>({loading:false});
  const [removingSubjectId,setRemovingSubjectId]=useState<number|null>(null);
  const [subjectRemovalError,setSubjectRemovalError]=useState<{groupId:number;message:string}|null>(null);

  const [pendingRemoval, setPendingRemoval] = useState<CatalogRemoval | null>(null);
  const [removalStatus, setRemovalStatus] = useState<BulkOperationStatus>({loading:false});
  const [removalNotice, setRemovalNotice] = useState("");
  const removalNoticeRef = useRef<HTMLParagraphElement>(null);
  const removalTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (pendingRemoval) return;
    // React unmounts the dialog before the browser can reliably restore the
    // original focus. On cancel, return to its trigger; on success that row
    // is gone, so focus the announcement instead.
    const trigger = removalTrigger.current;
    removalTrigger.current = null;
    if (removalNotice) removalNoticeRef.current?.focus();
    else trigger?.focus();
  }, [pendingRemoval, removalNotice]);

  // Estado de edición/eliminación en Resumen
  const [editingGradeId, setEditingGradeId] = useState<number | null>(null);
  const [editingGradeName, setEditingGradeName] = useState<string>("");
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [editingGroupName, setEditingGroupName] = useState<string>("");
  const [editingSubjectId, setEditingSubjectId] = useState<number | null>(null);
  const [editingSubjectName, setEditingSubjectName] = useState<string>("");
  const [editingSubjectCode, setEditingSubjectCode] = useState<string>("");
  const [groupSubjectsByGroup, setGroupSubjectsByGroup] = useState<Record<number, GroupSubjectsState>>({});
  const [groupsQuery, setGroupsQuery] = useState("");
  const [editingDirectorGroupId, setEditingDirectorGroupId] = useState<number | null>(null);
  const [editingDirectorId, setEditingDirectorId] = useState<string>("");

  // Asignación masiva de materias a grupos
  const [selectedGroupIds, setSelectedGroupIds] = useState<Record<number, boolean>>({});
  const [bulkMateriasSubjectId, setBulkMateriasSubjectId] = useState<string>("");
  const [bulkMateriasStatus, setBulkMateriasStatus] = useState<BulkOperationStatus>({ loading: false });

  // Asignación masiva de directores a grupos
  const [selectedGroupIdsDirector, setSelectedGroupIdsDirector] = useState<Record<number, boolean>>({});
  const [bulkDirectorId, setBulkDirectorId] = useState<string>("");
  const [bulkDirectorStatus, setBulkDirectorStatus] = useState<BulkOperationStatus>({ loading: false });

  const activeTab = useMemo<AcademicoTab>(() => {
    const tab = searchParams.get("tab");
    return tab === "estructura" || tab === "asignaciones" || tab === "resumen" ? tab : "estructura";
  }, [searchParams]);

  function handleTabChange(tab: AcademicoTab): void {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      academicApi.listGrades(signal),
      academicApi.listGroups(signal),
      academicApi.listSubjects(signal),
      usersApi.list("PROFESOR", signal),
    ]).then(([loadedGrades, loadedGroups, loadedSubjects, loadedTeachers]) => {
      if (signal.aborted) return;
      setGrades(loadedGrades.map((g) => ({ id: g.id, nombre: g.nombre })));
      setGroups(loadedGroups);
      setSubjects(loadedSubjects);
      setTeachers(loadedTeachers);
      setCatalogStatus("ready");
    }).catch(() => {
      if (signal.aborted) return;
      controller.abort();
      setCatalogStatus("error");
    });
    return () => controller.abort();
  }, [catalogAttempt]);

  function requestRemoval(target: CatalogRemoval, trigger: HTMLButtonElement) {
    removalTrigger.current = trigger;
    setRemovalNotice("");
    setRemovalStatus({ loading: false });
    setPendingRemoval(target);
  }

  async function confirmRemoval() {
    if (!pendingRemoval || removalStatus.loading) return;
    const target = pendingRemoval;
    setRemovalStatus({ loading: true });
    try {
      if (target.kind === "grado") {
        await academicApi.deleteGrade(target.id);
        setGrades((prev) => prev.filter((grade) => grade.id !== target.id));
        setGroupGradeId((prev) => prev === String(target.id) ? "" : prev);
      } else {
        await academicApi.deleteGroup(target.id);
        setGroups((prev) => prev.filter((group) => group.id !== target.id));
        setGroupSubjectsByGroup((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
        setSelectedGroupIds((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
        setSelectedGroupIdsDirector((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
        setAssignGroupId((prev) => prev === String(target.id) ? "" : prev);
        setAssignDirectorGroupId((prev) => prev === String(target.id) ? "" : prev);
      }
      setPendingRemoval(null);
      setRemovalStatus({ loading: false });
      setRemovalNotice(`Se eliminó ${target.kind === "grado" ? "el grado" : "el grupo"} ${target.label}.`);
    } catch (error) {
      setRemovalStatus({
        loading: false,
        tone: "error",
        message: getErrorMessage(error, "No se pudo completar la eliminación. El registro sigue en la lista."),
      });
    }
  }

  async function loadGroupSubjects(groupId: number): Promise<void> {
    const cached = groupSubjectsByGroup[groupId];
    if (cached?.loaded || cached?.loading) return;

    setGroupSubjectsByGroup((prev) => ({
      ...prev,
      [groupId]: { loaded: false, loading: true, items: prev[groupId]?.items ?? [] },
    }));

    try {
      const items = await academicApi.listGroupSubjects(groupId);
      setGroupSubjectsByGroup((prev) => ({
        ...prev,
        [groupId]: { loaded: true, loading: false, items },
      }));
    } catch (cause) {
      setGroupSubjectsByGroup((prev) => ({
        ...prev,
        [groupId]: { loaded: false, loading: false, items: prev[groupId]?.items ?? [],error:getErrorMessage(cause,"No se pudieron consultar las materias del grupo.") },
      }));
    }
  }

  async function runBulkAssignSubjectsToGroups(): Promise<void> {
    const subjectId = Number(bulkMateriasSubjectId);
    const selectedIds = Object.entries(selectedGroupIds)
      .filter(([, checked]) => checked)
      .map(([id]) => Number(id));

    if (!subjectId || selectedIds.length === 0) return;

    let assigned = 0;
    let skipped = 0;
    let failed = 0;

    setBulkMateriasStatus({ loading: true });

    for (const groupId of selectedIds) {
      try {
        const existing = groupSubjectsByGroup[groupId]?.items ?? [];
        const alreadyAssigned = existing.some((item) => item.subject.id === subjectId);

        if (alreadyAssigned) {
          skipped += 1;
          continue;
        }

        const newItem = await academicApi.assignSubjectToGroup(groupId, subjectId);
        assigned += 1;

        setGroupSubjectsByGroup((prev) => {
          const current = prev[groupId] || { loaded: false, loading: false, items: [] };
          return {
            ...prev,
            [groupId]: {
              ...current,
              items: [...current.items, { id: newItem.id, subject: { id: subjectId, nombre: subjects.find((s) => s.id === subjectId)?.nombre ?? "" } }],
            },
          };
        });
      } catch {
        failed += 1;
      }
    }

    setSelectedGroupIds({});
    setBulkMateriasSubjectId("");
    setBulkMateriasStatus({
      loading: false,
      tone: failed > 0 ? "error" : "ok",
      message: `Asignados: ${assigned}. Omitidos: ${skipped}. Fallidos: ${failed}.`,
    });
  }

  async function runBulkAssignDirectors(): Promise<void> {
    const directorId = Number(bulkDirectorId);
    const selectedIds = Object.entries(selectedGroupIdsDirector)
      .filter(([, checked]) => checked)
      .map(([id]) => Number(id));

    if (!directorId || selectedIds.length === 0) return;

    let assigned = 0;
    let failed = 0;

    setBulkDirectorStatus({ loading: true });

    for (const groupId of selectedIds) {
      try {
        const updated = await academicApi.assignGroupDirector(groupId, directorId);
        assigned += 1;
        setGroups((prev) => prev.map((g) => (g.id === updated.id ? { ...g, directorId: updated.directorId } : g)));
      } catch {
        failed += 1;
      }
    }

    setSelectedGroupIdsDirector({});
    setBulkDirectorId("");
    setBulkDirectorStatus({
      loading: false,
      tone: failed > 0 ? "error" : "ok",
      message: `Asignados: ${assigned}. Fallidos: ${failed}.`,
    });
  }

  const gradeOptions = useMemo(() => grades.map((g) => ({ label: g.nombre, value: String(g.id) })), [grades]);
  const groupOptions = useMemo(() => groups.map((g) => {
    const gradeLabel = g.grade?.nombre ?? grades.find((x) => x.id === g.gradeId)?.nombre ?? String(g.gradeId);
    return { label: `${gradeLabel}-${g.nombre}`, value: String(g.id) };
  }), [groups, grades]);
  const subjectOptions = useMemo(() => subjects.map((s) => ({ label: s.nombre, value: String(s.id) })), [subjects]);
  const teacherOptions = useMemo(() => teachers.map((t) => ({ label: `${t.nombres} ${t.apellidos}`, value: String(t.id) })), [teachers]);

  const groupsByGradeCount = useMemo(() => {
    const map: Record<number, number> = {};
    for (const gr of groups) {
      const gid = gr.grade?.id ?? gr.gradeId;
      map[gid] = (map[gid] ?? 0) + 1;
    }
    return map;
  }, [groups]);

  const visibleGroups = useMemo(() => {
    const q = groupsQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((gr) => {
      const gradeLabel = gr.grade?.nombre ?? String(gr.gradeId);
      return `${gradeLabel}-${gr.nombre}`.toLowerCase().includes(q);
    });
  }, [groups, groupsQuery]);

  async function onCreateGrade(e: React.FormEvent) {
    e.preventDefault();
    if (!gradeName.trim()) return;
    const created = await academicApi.createGrade(gradeName.trim());
    setGrades((prev) => [...prev, created]);
    setGradeName("");
  }

  async function onCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    const gid = Number(groupGradeId);
    if (!groupName.trim() || !gid) return;
    const created = await academicApi.createGroup(groupName.trim(), gid);
    const gradeObj = grades.find((x) => x.id === gid);
    setGroups((prev) => [...prev, gradeObj ? { ...created, grade: gradeObj } : created]);
    setGroupName("");
    setGroupGradeId("");
  }

  async function onCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectName.trim()) return;
    const created = await academicApi.createSubject(subjectName.trim(), subjectCode.trim() || undefined);
    setSubjects((prev) => [...prev, created]);
    setSubjectName("");
    setSubjectCode("");
  }

  async function onAssignDirector(e: React.FormEvent) {
    e.preventDefault();
    const gid = Number(assignDirectorGroupId);
    const tid = Number(assignDirectorId);
    if (!gid || !tid) return;
    const updated = await academicApi.assignGroupDirector(gid, tid);
    setGroups((prev) => prev.map((g) => (g.id === updated.id ? { ...g, directorId: updated.directorId } : g)));
    setAssignDirectorGroupId("");
    setAssignDirectorId("");
  }

  async function onAssignSubjectToGroup(e: React.FormEvent) {
    e.preventDefault();
    const gid = Number(assignGroupId);
    const sid = Number(assignSubjectId);
    if (!gid || !sid || singleAssignmentStatus.loading) return;
    setSingleAssignmentStatus({loading:true});
    try{
      const saved=await academicApi.assignSubjectToGroup(gid,sid);
      const subject=subjects.find(s=>s.id===sid);
      if(subject)setGroupSubjectsByGroup(prev=>{
        const state=prev[gid];
        if(!state?.loaded)return prev;
        return {...prev,[gid]:{...state,items:[...state.items.filter(item=>item.subject.id!==sid),{id:saved.id,subject}]}};
      });
      setAssignGroupId("");
      setAssignSubjectId("");
      setSingleAssignmentStatus({loading:false,tone:"ok",message:"Materia asignada correctamente."});
    }catch(cause){
      setSingleAssignmentStatus({loading:false,tone:"error",message:getErrorMessage(cause,"No se pudo asignar la materia.")});
    }
  }

  async function removeGroupSubject(groupId:number,linkId:number,subjectName:string){
    if(removingSubjectId!==null)return;
    if(!window.confirm(`¿Retirar ${subjectName} del grupo? Se retirarán también sus asignaciones docentes y se desactivará su oferta actual. Las notas y el historial se conservan.`))return;
    setRemovingSubjectId(linkId);
    setSubjectRemovalError(null);
    try{
      await academicApi.deleteGroupSubject(linkId);
      setGroupSubjectsByGroup(prev=>({...prev,[groupId]:{...prev[groupId],items:prev[groupId].items.filter(item=>item.id!==linkId)}}));
    }catch(cause){
      setSubjectRemovalError({groupId,message:getErrorMessage(cause,"No se pudo retirar la materia. No se modificó la lista.")});
    }finally{setRemovingSubjectId(null);}
  }

  if (catalogStatus !== "ready") {
    return (
      <section className="sec-page space-y-4" aria-busy={catalogStatus === "loading"}>
        <h1 className="sec-title">Grupos y estructura</h1>
        {catalogStatus === "loading" ? (
          <p role="status" className="sec-muted">Cargando la estructura académica…</p>
        ) : (
          <div role="alert" className="sec-card p-4 space-y-3">
            <p className="text-sm text-rec-text-primary">No pudimos cargar la estructura completa. Inténtalo de nuevo.</p>
            <Button onClick={() => {
              setCatalogStatus("loading");
              setCatalogAttempt((attempt) => attempt + 1);
            }}>Reintentar</Button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="sec-page space-y-6">
      <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
          <h1 className="sec-title mt-1">Grupos y estructura</h1>
          <p className="sec-subtitle max-w-2xl">
            {grades.length} {grades.length === 1 ? "grado" : "grados"} · {groups.length} {groups.length === 1 ? "grupo" : "grupos"} · {subjects.length} {subjects.length === 1 ? "materia" : "materias"}. Crea el grupo en Estructura y consúltalo en Resumen.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user?.role === "SECRETARIA" && <Link href="/secretaria/academico/historial" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-rec-border-default bg-rec-bg-elevated px-4 text-sm font-semibold">Historial de calificaciones</Link>}
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rec-primary px-4 text-sm font-semibold text-rec-text-on-primary"
            onClick={() => handleTabChange("estructura")}
          >
            Crear grupo
          </button>
        </div>
      </header>

      <div className="sec-toolbar">
        <div className="sec-flow-nav">
          <button
            type="button"
            className="sec-flow-link"
            aria-pressed={activeTab === "estructura"}
            onClick={() => handleTabChange("estructura")}
          >
            Estructura
          </button>
          <button
            type="button"
            className="sec-flow-link"
            aria-pressed={activeTab === "asignaciones"}
            onClick={() => handleTabChange("asignaciones")}
          >
            Asignaciones
          </button>
          <button
            type="button"
            className="sec-flow-link"
            aria-pressed={activeTab === "resumen"}
            onClick={() => handleTabChange("resumen")}
          >
            Resumen
          </button>
        </div>
        <span className="sec-muted">Navega por bloques para reducir fricción y mantener foco por tarea.</span>
      </div>

      {canConfigureGrading && activeTab === "estructura" ? (
        <section id="sec-modelo-calificacion" className="space-y-3">
          <GradingPolicyConfig />
        </section>
      ) : null}

      {activeTab === "estructura" && (
      <div id="sec-creacion" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={onCreateGrade} className="sec-card p-4 space-y-3">
          <h3 className="font-medium">Crear Grado</h3>
          <Input label="Nombre del grado" value={gradeName} onChange={(e) => setGradeName(e.target.value)} />
          <Button type="submit">Crear</Button>
        </form>

        <form onSubmit={onCreateGroup} className="sec-card p-4 space-y-3">
          <h3 className="font-medium">Crear Grupo</h3>
          <Input label="Nombre del grupo" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
          <Select label="Grado" options={[{ label: "Seleccione grado", value: "" }, ...gradeOptions]} value={groupGradeId} onChange={(e) => setGroupGradeId(e.target.value)} />
          <Button type="submit">Crear</Button>
        </form>

        <form onSubmit={onCreateSubject} className="sec-card p-4 space-y-3">
          <h3 className="font-medium">Crear Materia</h3>
          <Input label="Nombre de la materia" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} />
          <Input label="Código (opcional)" value={subjectCode} onChange={(e) => setSubjectCode(e.target.value)} />
          <Button type="submit">Crear</Button>
        </form>

        <form onSubmit={onAssignDirector} className="sec-card p-4 space-y-3">
          <h3 className="font-medium">Asignar Director de Grupo</h3>
          <Select label="Grupo" options={[{ label: "Seleccione grupo", value: "" }, ...groupOptions]} value={assignDirectorGroupId} onChange={(e) => setAssignDirectorGroupId(e.target.value)} />
          <Select label="Docente" options={[{ label: "Seleccione docente", value: "" }, ...teacherOptions]} value={assignDirectorId} onChange={(e) => setAssignDirectorId(e.target.value)} />
          <Button type="submit" disabled={!assignDirectorGroupId || !assignDirectorId}>Asignar</Button>
        </form>

      <div className="sec-card p-4 space-y-3">
        <h3 className="font-medium">Asignación masiva de directores</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Select label="Docente" options={[{ label: "Seleccione docente", value: "" }, ...teacherOptions]} value={bulkDirectorId} onChange={(e) => setBulkDirectorId(e.target.value)} disabled={bulkDirectorStatus.loading} />
          </div>
          <div className="sec-action-cluster">
            <Button variant="secondary" size="sm" onClick={() => { setSelectedGroupIdsDirector((prev) => { const next = { ...prev }; for (const g of groups) next[g.id] = true; return next; }); }} disabled={groups.length === 0 || bulkDirectorStatus.loading}>Seleccionar todos</Button>
            <Button variant="secondary" size="sm" onClick={() => setSelectedGroupIdsDirector({})} disabled={Object.values(selectedGroupIdsDirector).every((v) => !v) || bulkDirectorStatus.loading}>Limpiar</Button>
            <Button size="sm" onClick={runBulkAssignDirectors} disabled={!bulkDirectorId || Object.values(selectedGroupIdsDirector).every((v) => !v) || bulkDirectorStatus.loading}>{bulkDirectorStatus.loading ? "Asignando..." : "Asignar directores"}</Button>
          </div>
        </div>
        {bulkDirectorStatus.message && <p className={`text-xs ${bulkDirectorStatus.tone === "error" ? "text-rec-danger-text" : "text-rec-success-text"}`}>{bulkDirectorStatus.message}</p>}
        <div className="text-xs text-rec-text-muted max-h-40 overflow-y-auto border rounded p-2">
          <p className="font-medium mb-2">{Object.values(selectedGroupIdsDirector).filter(Boolean).length} grupos seleccionados:</p>
          {groups.filter((g) => selectedGroupIdsDirector[g.id]).map((g) => (
            <div key={g.id} className="flex items-center gap-2 py-1">
              <input type="checkbox" checked={Boolean(selectedGroupIdsDirector[g.id])} onChange={(e) => setSelectedGroupIdsDirector((prev) => ({ ...prev, [g.id]: e.target.checked }))} />
              <span>{g.grade?.nombre ?? g.gradeId}-{g.nombre}</span>
            </div>
          ))}
        </div>
      </div>
      </div>
      )}

    {activeTab === "asignaciones" && (
    <>
    <form id="sec-asignacion" onSubmit={onAssignSubjectToGroup} className="sec-card p-4 space-y-3">
      <h3 className="font-medium">Asignar Materia a Grupo (individual)</h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Select label="Grupo" options={[{ label: "Seleccione grupo", value: "" }, ...groupOptions]} value={assignGroupId} onChange={(e) => setAssignGroupId(e.target.value)} />
        <Select label="Materia" options={[{ label: "Seleccione materia", value: "" }, ...subjectOptions]} value={assignSubjectId} onChange={(e) => setAssignSubjectId(e.target.value)} />
        <div className="flex items-end"><Button type="submit" disabled={!assignGroupId || !assignSubjectId || singleAssignmentStatus.loading}>{singleAssignmentStatus.loading?"Asignando…":"Asignar"}</Button></div>
      </div>
      {singleAssignmentStatus.message&&<p role={singleAssignmentStatus.tone==="error"?"alert":"status"} className={singleAssignmentStatus.tone==="error"?"text-rec-danger-text text-sm":"text-rec-success-text text-sm"}>{singleAssignmentStatus.message}</p>}
    </form>

    <div className="sec-card p-4 space-y-3">
      <h3 className="font-medium">Asignación masiva de materias</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <Select label="Materia" options={[{ label: "Seleccione materia", value: "" }, ...subjectOptions]} value={bulkMateriasSubjectId} onChange={(e) => setBulkMateriasSubjectId(e.target.value)} disabled={bulkMateriasStatus.loading} />
        </div>
        <div className="sec-action-cluster">
          <Button variant="secondary" size="sm" onClick={() => { setSelectedGroupIds((prev) => { const next = { ...prev }; for (const g of visibleGroups) next[g.id] = true; return next; }); }} disabled={visibleGroups.length === 0 || bulkMateriasStatus.loading}>Seleccionar visibles</Button>
          <Button variant="secondary" size="sm" onClick={() => setSelectedGroupIds({})} disabled={Object.values(selectedGroupIds).every((v) => !v) || bulkMateriasStatus.loading}>Limpiar</Button>
          <Button size="sm" onClick={runBulkAssignSubjectsToGroups} disabled={!bulkMateriasSubjectId || Object.values(selectedGroupIds).every((v) => !v) || bulkMateriasStatus.loading}>{bulkMateriasStatus.loading ? "Asignando..." : "Asignar materia"}</Button>
        </div>
      </div>
      {bulkMateriasStatus.message && <p className={`text-xs ${bulkMateriasStatus.tone === "error" ? "text-rec-danger-text" : "text-rec-success-text"}`}>{bulkMateriasStatus.message}</p>}
      <div className="text-xs text-rec-text-muted max-h-40 overflow-y-auto border rounded p-2">
        <p className="font-medium mb-2">{Object.values(selectedGroupIds).filter(Boolean).length} de {visibleGroups.length} grupos seleccionados:</p>
        {visibleGroups.map((g) => (
          <div key={g.id} className="flex items-center gap-2 py-1">
            <input type="checkbox" checked={Boolean(selectedGroupIds[g.id])} onChange={(e) => setSelectedGroupIds((prev) => ({ ...prev, [g.id]: e.target.checked }))} />
            <span>{g.grade?.nombre ?? g.gradeId}-{g.nombre}</span>
          </div>
        ))}
      </div>
    </div>
    </>
    )}

      {activeTab === "resumen" && (
      <div id="sec-resumen" className="space-y-2">
      {grades.length === 0 && groups.length === 0 && subjects.length === 0 && (
        <div className="sec-card p-4">
          <p className="text-sm font-semibold text-rec-text-primary">Aún no hay estructura académica registrada.</p>
          <p className="sec-muted mt-1">Empieza en la pestaña &quot;Estructura&quot; creando al menos un grado, un grupo y una materia.</p>
        </div>
      )}
      <h3 className="font-medium">Resumen</h3>
      <p className="text-sm text-rec-text-muted">Solo se pueden eliminar grados sin grupos y grupos sin registros vinculados. REC protege el historial, incluso si los datos ya están archivados.</p>
      {removalNotice && <p ref={removalNoticeRef} role="status" tabIndex={-1} className="sec-card p-3 text-sm text-rec-text-primary">{removalNotice}</p>}
      <div className="sec-grid-cards">
        <div className="sec-stat">
          <p className="text-xs text-rec-text-muted">Grados</p>
          <p className="value">{grades.length}</p>
        </div>
        <div className="sec-stat">
          <p className="text-xs text-rec-text-muted">Grupos</p>
          <p className="value">{groups.length}</p>
        </div>
        <div className="sec-stat">
          <p className="text-xs text-rec-text-muted">Materias</p>
          <p className="value">{subjects.length}</p>
        </div>
      </div>

      {/* Tabla de Grados */}
      <div className="sec-card p-4 mt-3">
          <h4 className="font-medium mb-2">Grados</h4>
          <div className="overflow-x-auto sec-table">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="py-2">Nombre</th>
                <th className="py-2"># Grupos</th>
                <th className="py-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => (
                <tr key={g.id} className="border-b">
                  <td className="py-2">
                    {editingGradeId === g.id ? (
                      <input className="border rounded px-2 py-1 w-full" value={editingGradeName} onChange={(e) => setEditingGradeName(e.target.value)} />
                    ) : (
                      g.nombre
                    )}
                  </td>
                  <td className="py-2">{groupsByGradeCount[g.id] ?? 0}</td>
                  <td className="py-2 space-x-2">
                    {editingGradeId === g.id ? (
                      <>
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary"
                          onClick={async () => {
                            if (!editingGradeName.trim()) return;
                            const updated = await academicApi.updateGrade(g.id, editingGradeName.trim());
                            setGrades((prev) => prev.map((x) => (x.id === g.id ? updated : x)));
                            setEditingGradeId(null);
                            setEditingGradeName("");
                          }}
                        >Guardar</button>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingGradeId(null); setEditingGradeName(""); }}>Cancelar</button>
                      </>
                    ) : (
                      <>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingGradeId(g.id); setEditingGradeName(g.nombre); }}>Editar</button>
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary text-rec-danger-text hover:bg-rec-danger-bg"
                          type="button"
                          aria-label={`Eliminar grado ${g.nombre}`}
                          onClick={(event) => requestRemoval({kind: "grado", id: g.id, label: g.nombre}, event.currentTarget)}
                        >Eliminar</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {grades.length === 0 && (
                <tr>
                  <td className="py-3 text-center text-rec-text-muted" colSpan={3}>
                    Sin grados registrados. Crea el primero desde la pestaña &quot;Estructura&quot;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Tabla de Grupos */}
        <div className="mt-8" id="sec-grupos">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-rec-text-primary">Grupos</h2>
              <p className="text-xs text-rec-text-muted">Busca por grado o nombre. En móvil la fila se lee de arriba abajo; en escritorio sigue siendo tabla.</p>
            </div>
            <button type="button" className="text-sm font-semibold text-rec-primary" onClick={() => handleTabChange("estructura")}>
              Nuevo grupo
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <Input label="Buscar grupo" placeholder="Ej: 10-1-A" value={groupsQuery} onChange={(e) => setGroupsQuery(e.target.value)} />
          </div>
          <div className="overflow-x-auto sec-table">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="py-2">Sel.</th>
                <th className="py-2">Grupo</th>
                <th className="py-2">Director</th>
                <th className="py-2">Materias</th>
                <th className="py-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {visibleGroups.map((gr) => (
                <tr key={gr.id} className="border-b align-top">
                  <td className="py-2">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedGroupIds[gr.id])}
                      onChange={(e) => setSelectedGroupIds((prev) => ({ ...prev, [gr.id]: e.target.checked }))}
                    />
                  </td>
                  <td className="py-2">
                    {editingGroupId === gr.id ? (
                      <input className="border rounded px-2 py-1 w-full" value={editingGroupName} onChange={(e) => setEditingGroupName(e.target.value)} />
                    ) : (
                      `${gr.grade?.nombre ?? gr.gradeId}-${gr.nombre}`
                    )}
                  </td>
                  <td className="py-2">
                    {editingDirectorGroupId === gr.id ? (
                      <div className="flex items-center gap-2">
                        <Select label="" options={[{ label: "Seleccione docente", value: "" }, ...teacherOptions]} value={editingDirectorId} onChange={(e) => setEditingDirectorId(e.target.value)} />
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary"
                          onClick={async () => {
                            const tid = Number(editingDirectorId);
                            if (!tid) return;
                            const updated = await academicApi.assignGroupDirector(gr.id, tid);
                            setGroups((prev) => prev.map((g) => (g.id === updated.id ? { ...g, directorId: updated.directorId } : g)));
                            setEditingDirectorGroupId(null);
                            setEditingDirectorId("");
                          }}
                        >Guardar</button>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingDirectorGroupId(null); setEditingDirectorId(""); }}>Cancelar</button>
                      </div>
                    ) : (
                      teachers.find((t) => t.id === gr.directorId) ? `${teachers.find((t) => t.id === gr.directorId)?.nombres} ${teachers.find((t) => t.id === gr.directorId)?.apellidos}` : "—"
                    )}
                  </td>
                  <td className="py-2">{groupSubjectsByGroup[gr.id]?.items?.length ?? 0}</td>
                  <td className="py-2 space-x-2">
                    {editingGroupId === gr.id ? (
                      <>
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary"
                          onClick={async () => {
                            if (!editingGroupName.trim()) return;
                            const updated = await academicApi.updateGroup(gr.id, { nombre: editingGroupName.trim() });
                            setGroups((prev) => prev.map((x) => (x.id === gr.id ? { ...x, nombre: updated.nombre } : x)));
                            setEditingGroupId(null);
                            setEditingGroupName("");
                          }}
                        >Guardar</button>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingGroupId(null); setEditingGroupName(""); }}>Cancelar</button>
                      </>
                    ) : (
                      <>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingGroupId(gr.id); setEditingGroupName(gr.nombre); }}>Editar</button>
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary text-rec-danger-text hover:bg-rec-danger-bg"
                          type="button"
                          aria-label={`Eliminar grupo ${gr.grade?.nombre ?? gr.gradeId}-${gr.nombre}`}
                          onClick={(event) => requestRemoval({kind: "grupo", id: gr.id, label: `${gr.grade?.nombre ?? gr.gradeId}-${gr.nombre}`}, event.currentTarget)}
                        >Eliminar</button>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingDirectorGroupId(gr.id); setEditingDirectorId(""); }}>Cambiar director</button>
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary"
                          onClick={async () => {
                            const state = groupSubjectsByGroup[gr.id];
                            if (state?.loaded) {
                              setGroupSubjectsByGroup((prev) => ({ ...prev, [gr.id]: { ...prev[gr.id], loaded: !prev[gr.id].loaded } }));
                              return;
                            }
                            await loadGroupSubjects(gr.id);
                          }}
                        >{groupSubjectsByGroup[gr.id]?.loaded ? "Ocultar materias" : "Ver materias"}</button>
                      </>
                    )}

                    {/* Materias del grupo (expandible) */}
                    {groupSubjectsByGroup[gr.id]?.loading&&<p role="status" className="text-sm text-rec-text-muted">Cargando materias…</p>}
                    {groupSubjectsByGroup[gr.id]?.error&&<p role="alert" className="text-sm text-rec-danger-text">{groupSubjectsByGroup[gr.id].error} Vuelve a pulsar Ver materias.</p>}
                    {subjectRemovalError?.groupId===gr.id&&<p role="alert" className="text-sm text-rec-danger-text">{subjectRemovalError.message}</p>}
                    {groupSubjectsByGroup[gr.id]?.loaded && (
                      <div className="mt-3">
                        <ul className="list-disc pl-4">
                          {groupSubjectsByGroup[gr.id].items.map((gs) => (
                            <li key={gs.id} className="flex items-center justify-between">
                              <span>{gs.subject.nombre}</span>
                              <button
                                type="button"
                                aria-label={`Quitar ${gs.subject.nombre} del grupo`}
                                disabled={removingSubjectId!==null}
                                className="px-2 py-1 rounded text-xs rec-btn-secondary text-rec-danger-text hover:bg-rec-danger-bg disabled:opacity-50"
                                onClick={()=>void removeGroupSubject(gr.id,gs.id,gs.subject.nombre)}
                              >{removingSubjectId===gs.id?"Retirando…":"Quitar"}</button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {visibleGroups.length === 0 && (
                <tr>
                  <td className="py-3 text-center text-rec-text-muted" colSpan={5}>
                    No hay grupos para la búsqueda actual.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Tabla de Materias */}
        <div className="sec-card p-4 mt-6">
          <h4 className="font-medium mb-2">Materias</h4>
          <div className="overflow-x-auto sec-table">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="py-2">Nombre</th>
                <th className="py-2">Código</th>
                <th className="py-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => (
                <tr key={s.id} className="border-b">
                  <td className="py-2">
                    {editingSubjectId === s.id ? (
                      <input className="border rounded px-2 py-1 w-full" value={editingSubjectName} onChange={(e) => setEditingSubjectName(e.target.value)} />
                    ) : (
                      s.nombre
                    )}
                  </td>
                  <td className="py-2">
                    {editingSubjectId === s.id ? (
                      <input className="border rounded px-2 py-1 w-full" value={editingSubjectCode} onChange={(e) => setEditingSubjectCode(e.target.value)} />
                    ) : (
                      s.codigo ?? "—"
                    )}
                  </td>
                  <td className="py-2 space-x-2">
                    {editingSubjectId === s.id ? (
                      <>
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary"
                          onClick={async () => {
                            const updated = await academicApi.updateSubject(s.id, { nombre: editingSubjectName.trim() || undefined, codigo: editingSubjectCode || undefined });
                            setSubjects((prev) => prev.map((x) => (x.id === s.id ? updated : x)));
                            setEditingSubjectId(null);
                            setEditingSubjectName("");
                            setEditingSubjectCode("");
                          }}
                        >Guardar</button>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingSubjectId(null); setEditingSubjectName(""); setEditingSubjectCode(""); }}>Cancelar</button>
                      </>
                    ) : (
                      <>
                        <button className="px-2 py-1 rounded text-xs rec-btn-secondary" onClick={() => { setEditingSubjectId(s.id); setEditingSubjectName(s.nombre); setEditingSubjectCode(s.codigo ?? ""); }}>Editar</button>
                        <button
                          className="px-2 py-1 rounded text-xs rec-btn-secondary text-rec-danger-text hover:bg-rec-danger-bg"
                          onClick={async () => {
                            await academicApi.deleteSubject(s.id);
                            setSubjects((prev) => prev.filter((x) => x.id !== s.id));
                          }}
                        >Eliminar</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {subjects.length === 0 && (
                <tr>
                  <td className="py-3 text-center text-rec-text-muted" colSpan={3}>
                    Sin materias registradas. Crea materias para habilitar asignaciones.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      </div>
      )}
      {pendingRemoval && <CatalogRemovalDialog
        target={pendingRemoval}
        status={removalStatus}
        onCancel={() => {
          if (!removalStatus.loading) {
            setPendingRemoval(null);
            setRemovalStatus({ loading: false });
          }
        }}
        onConfirm={() => void confirmRemoval()}
      />}
    </section>
  );
}

function CatalogRemovalDialog({target, status, onCancel, onConfirm}: {
  target: CatalogRemoval;
  status: BulkOperationStatus;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog
    ref={ref}
    aria-labelledby="catalog-removal-title"
    aria-describedby="catalog-removal-description"
    onCancel={(event) => { event.preventDefault(); onCancel(); }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-5 text-rec-text-primary shadow-2xl backdrop:bg-rec-ink/50"
  >
    <h2 id="catalog-removal-title" className="text-lg font-bold">¿Eliminar {target.kind}?</h2>
    <p className="mt-3 break-words rounded-xl border border-rec-border-default bg-rec-bg-base p-3 text-sm font-semibold">{target.label}</p>
    <p id="catalog-removal-description" className="mt-3 text-sm text-rec-text-muted">
      {target.kind === "grado"
        ? "Solo se puede eliminar un grado que no tenga ningún grupo. No se borrarán grupos ni historiales vinculados."
        : "Solo se puede eliminar un grupo si no tiene matrículas, materias, notas, horarios ni otros registros (incluidos los archivados)."}
      {" "}La eliminación de un registro sin uso es definitiva.
    </p>
    {status.message && <p role="alert" className="mt-3 text-sm text-rec-danger-text">{status.message}</p>}
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      <button type="button" autoFocus disabled={status.loading} onClick={onCancel} className="min-h-11 rounded-xl border border-rec-border-strong px-4 text-sm">Cancelar</button>
      <button type="button" disabled={status.loading} onClick={onConfirm} className="min-h-11 rounded-xl bg-rec-danger-solid px-4 text-sm font-semibold text-rec-text-on-media disabled:opacity-50">{status.loading ? "Comprobando…" : "Sí, eliminar"}</button>
    </div>
  </dialog>;
}

export default function AcademicoPage() {
  return (
    <Suspense fallback={<div className="sec-card p-4">Cargando...</div>}>
      <AcademicoContent />
    </Suspense>
  );
}