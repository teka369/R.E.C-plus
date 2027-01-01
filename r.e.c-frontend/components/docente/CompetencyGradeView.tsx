"use client";

import React, { useMemo, useRef, useState } from "react";
import { FiCheck, FiLoader, FiPlus, FiXCircle } from "react-icons/fi";
import { getErrorMessage } from "@/lib/errors";
import { academicWriteRejected } from "@/hooks/useAcademicSave";
import { academicApi } from "@/lib/academicApi";
import { performanceApi, type UpsertStudentAcademicInput } from "@/lib/performanceApi";
import type { GroupAcademicOverview, StudentAcademicRecord } from "@/lib/performanceApi";
import {
  COMPETENCY_LABELS,
  COMPETENCY_ORDER,
  computeCompetencyFinal,
} from "@/lib/competencyConfig";

function gradeFromEval(ev: unknown): number | undefined {
  if (!ev || typeof ev !== "object") return undefined;
  if ("grade" in ev && typeof (ev as { grade: unknown }).grade === "number") {
    return (ev as { grade: number }).grade;
  }
  if ("nota" in ev && typeof (ev as { nota: unknown }).nota === "number") {
    return (ev as { nota: number }).nota;
  }
  return undefined;
}

function evaluationIdFromEval(ev: unknown): number | undefined {
  if (!ev || typeof ev !== "object") return undefined;
  const o = ev as { evaluationId?: unknown; id?: unknown };
  if (typeof o.evaluationId === "number") return o.evaluationId;
  if (typeof o.id === "number") return o.id;
  return undefined;
}

const parseGrade = (s: string, max = Number.POSITIVE_INFINITY): number | null => {
    const t=s.trim();
    if(t==="")return null;
    const n=Number(t);
    return Number.isFinite(n)&&n>=0&&n<=max?n:null;
  };

export interface CompetencyGradeViewProps {
  offeringId: number;
  groupId: number;
  subjectId: number;
  subjectName: string;
  students: Array<{ id: number; name: string }>;
  competencyWeights: Record<string, number>;
  gradeInputMax: number;
  termSlotFilter: string;
  existingEvaluations: Array<{
    id: number;
    titulo: string;
    competencyCategory: string | null;
    porcentaje: number | null;
    orden: number;
    termSlot: number | null;
  }>;
  /** Notas iniciales por estudiante y evaluación (desde overview). */
  initialGradesByStudent?: Record<number, Record<number, number>>;
  /** Evaluaciones por estudiante (para hidratar sin pasar mapa plano). */
  studentRecords?: Array<{
    studentId: number;
    record?: StudentAcademicRecord;
  }>;
  /** Deshabilita edición (sin asignación o período cerrado). */
  disabled?: boolean;
  onSaved?: (refreshTemplates?:boolean) => Promise<GroupAcademicOverview | undefined>;
}

type UncertainCell = { evaluationId: number; key: string; title: string; raw: string };
type UncertainRow = { cells: UncertainCell[]; server?: (number | null)[] };

export default function CompetencyGradeView({
  offeringId,
  groupId,
  subjectId,
  subjectName,
  students,
  competencyWeights,
  gradeInputMax,
  termSlotFilter,
  existingEvaluations,
  initialGradesByStudent,
  studentRecords,
  disabled = false,
  onSaved,
}: CompetencyGradeViewProps) {
  const [activeCat, setActiveCat] = useState<string>(COMPETENCY_ORDER[0]);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftSlot, setDraftSlot] = useState<string | null>(null);
  const selectedSlot = draftSlot ?? (termSlotFilter === "all" ? "" : termSlotFilter);
  const [adding, setAdding] = useState(false);
  const [refreshNeeded, setRefreshNeeded] = useState<"grades" | "templates" | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [evaluationError,setEvaluationError] = useState<string|null>(null);
  const [localEvaluations,setLocalEvaluations]=useState<typeof existingEvaluations>([]);
  const evals=useMemo(()=>[...existingEvaluations,...localEvaluations.filter(ev=>!existingEvaluations.some(server=>server.id===ev.id))],[existingEvaluations,localEvaluations]);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const draftRef=useRef<Record<string,string>>({});
  const dirtyRef=useRef(new Set<string>());
  const savingRows=useRef(new Set<number>());
  const uncertainRef = useRef<Record<number, UncertainRow>>({});
  const [uncertainRows, setUncertainRows] = useState<Record<number, UncertainRow>>({});
  function setUncertain(studentId: number, value: UncertainRow | null) {
    const next = { ...uncertainRef.current };
    if (value) next[studentId] = value;
    else delete next[studentId];
    uncertainRef.current = next;
    setUncertainRows(next);
  }
  const [rowStatus, setRowStatus] = useState<
    Record<number, "idle" | "saving" | "ok" | "error">
  >({});

  // Server snapshots never discard a local unsaved cell. Only changed cells
  // are sent, so another teacher's grades and absences are not replayed.
  const serverGrades=useMemo(()=>{
    const byStudent=initialGradesByStudent??Object.fromEntries((studentRecords??[]).map(row=>[
      row.studentId,Object.fromEntries((row.record?.evaluaciones??[]).flatMap(ev=>{
        const id=evaluationIdFromEval(ev),grade=gradeFromEval(ev);
        return id!=null&&grade!=null?[[id,grade]]:[];
      }))
    ]));
    const next:Record<string,string>={};
    for(const student of students){
      for(const ev of existingEvaluations){
        const grade=byStudent[student.id]?.[ev.id];
        if(grade!=null) next[`${student.id}:${ev.id}`]=String(grade);
      }
    }
    return next;
  },[initialGradesByStudent,studentRecords,students,existingEvaluations]);
  const grades=useMemo(()=>({...serverGrades,...drafts}),[serverGrades,drafts]);

  const evalsByCat = useMemo(() => {
    const m: Record<string, typeof evals> = {};
    for (const c of COMPETENCY_ORDER) m[c] = [];
    for (const e of evals) {
      const cat = e.competencyCategory;
      if (cat && m[cat]) m[cat].push(e);
    }
    return m;
  }, [evals]);

  const getCell = (studentId: number, evalId: number) =>
    grades[`${studentId}:${evalId}`] ?? "";

  const setCell = (studentId: number, evalId: number, raw: string) => {
    const k = `${studentId}:${evalId}`;
    dirtyRef.current.add(k);
    draftRef.current={...draftRef.current,[k]:raw};
    setDrafts(draftRef.current);
  };

  const saveStudentRow = async (studentId: number) => {
    if (disabled || retrying || savingRows.current.has(studentId) || uncertainRef.current[studentId]) return;
    const prefix=`${studentId}:`;
    const cells=evals.flatMap(ev=>{
      const key=prefix+ev.id;
      return dirtyRef.current.has(key)?[{ev,key,raw:draftRef.current[key]??""}]:[];
    });
    if(!cells.length) return;
    if(cells.some(cell=>cell.raw.trim()!==""&&parseGrade(cell.raw,gradeInputMax)==null)){
      setEvaluationError(`Ingresa una nota válida entre 0 y ${gradeInputMax}.`);
      setRowStatus(s=>({...s,[studentId]:"error"}));
      return;
    }
    savingRows.current.add(studentId);
    setRowStatus(s=>({...s,[studentId]:"saving"}));
    setEvaluationError(null);
    const payload:UpsertStudentAcademicInput={
      expectedOfferingId:offeringId,
      evaluations:cells.map(({ev,raw})=>({
        evaluationId:ev.id,title:ev.titulo,updateMetadata:false,grade:parseGrade(raw,gradeInputMax),
      })),
    };
    try {
      await performanceApi.upsertStudentAcademic(groupId,studentId,subjectId,payload);
    } catch(cause) {
      if (academicWriteRejected(cause)) {
        setEvaluationError(getErrorMessage(cause,"No se pudieron guardar las notas. Revisa los datos y vuelve a intentar."));
      } else {
        setUncertain(studentId, { cells: cells.map(({ ev, key, raw }) => ({
          evaluationId: ev.id, key, title: ev.titulo, raw,
        })) });
      }
      setRowStatus(s=>({...s,[studentId]:"error"}));
      savingRows.current.delete(studentId);
      return;
    }
    // The write succeeded. Never re-send it merely because reloading failed.
    for(const {key,raw} of cells){
      if(draftRef.current[key]===raw) dirtyRef.current.delete(key);
    }
    try{
      if(onSaved) {
        await onSaved(false);
        const next={...draftRef.current};
        for(const {key} of cells) if(!dirtyRef.current.has(key)) delete next[key];
        draftRef.current=next;
        setDrafts(next);
      }
    }catch{
      setRefreshNeeded(current => current ?? "grades");
    }finally{
      savingRows.current.delete(studentId);
      setRowStatus(s=>({...s,[studentId]:"ok"}));
      setTimeout(()=>setRowStatus(s=>s[studentId]==="ok"?{...s,[studentId]:"idle"}:s),2000);
    }
  };

  function discardUncertain(studentId: number) {
    const row = uncertainRef.current[studentId];
    if (!row?.server || savingRows.current.has(studentId)) return;
    const next = { ...draftRef.current };
    for (const cell of row.cells) {
      if (next[cell.key] === cell.raw) {
        delete next[cell.key];
        dirtyRef.current.delete(cell.key);
      }
    }
    draftRef.current = next;
    setDrafts(next);
    setUncertain(studentId, null);
    setRowStatus(status => ({ ...status, [studentId]: "idle" }));
  }

  async function verifyUncertain(studentId: number) {
    const row = uncertainRef.current[studentId];
    if (!row || !onSaved || savingRows.current.has(studentId) || retrying) return;
    savingRows.current.add(studentId);
    setEvaluationError(null);
    setRowStatus(status => ({ ...status, [studentId]: "saving" }));
    try {
      const data = await onSaved(false);
      const student = data?.students.find(entry => entry.student.id === studentId);
      if (!data || data.group.id !== groupId || !student || !data.subjects.some(subject => subject.id === subjectId)) {
        throw new Error("Cambió el grupo o la asignación");
      }
      const record = student.records.find(entry => entry.subjectId === subjectId);
      const server = row.cells.map(cell => gradeFromEval(record?.evaluaciones?.find(
        ev => evaluationIdFromEval(ev) === cell.evaluationId,
      )) ?? null);
      setUncertain(studentId, { ...row, server });
    } catch {
      setEvaluationError("No se pudo comprobar el registro. Conservamos las notas sin reenviarlas.");
    } finally {
      savingRows.current.delete(studentId);
      setRowStatus(status => ({ ...status, [studentId]: "error" }));
    }
  }

  async function retryRefresh() {
    if (!onSaved || !refreshNeeded || retrying || adding || savingRows.current.size) return;
    setRetrying(true);
    try {
      await onSaved(refreshNeeded === "templates");
      // Keep unsent cells even if a different student was updated.
      const next = Object.fromEntries(Object.entries(draftRef.current)
        .filter(([key]) => dirtyRef.current.has(key)));
      draftRef.current = next;
      setDrafts(next);
      setRefreshNeeded(null);
    } catch {
      // The original writes were confirmed. Leave just the read available.
    } finally {
      setRetrying(false);
    }
  }

  const studentCategoryAverages = useMemo(() => {
    const out: Record<number, Record<string, number | null>> = {};
    for (const s of students) {
      const byCat: Record<string, number[]> = {};
      for (const c of COMPETENCY_ORDER) byCat[c] = [];
      for (const ev of evals) {
        const cat = ev.competencyCategory;
        if (!cat) continue;
        const g = parseGrade(grades[`${s.id}:${ev.id}`] ?? "");
        if (g != null) {
          if (!byCat[cat]) byCat[cat] = [];
          byCat[cat].push(g);
        }
      }
      const av: Record<string, number | null> = {};
      for (const c of COMPETENCY_ORDER) {
        const arr = byCat[c] ?? [];
        av[c] = arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null;
      }
      out[s.id] = av;
    }
    return out;
  }, [students, evals, grades]);

  const studentFinals = useMemo(() => {
    const out: Record<number, number | null> = {};
    for (const s of students) {
      const parts: Array<{ nota: number; competencyCategory: string | null }> = [];
      for (const ev of evals) {
        const g = parseGrade(grades[`${s.id}:${ev.id}`] ?? "");
        if (g != null) parts.push({ nota: g, competencyCategory: ev.competencyCategory });
      }
      out[s.id] = computeCompetencyFinal(parts, competencyWeights);
    }
    return out;
  }, [students, evals, grades, competencyWeights]);

  const groupCategoryAvgs = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const c of COMPETENCY_ORDER) {
      const vals: number[] = [];
      for (const s of students) {
        const v = studentCategoryAverages[s.id]?.[c];
        if (v != null) vals.push(v);
      }
      out[c] = vals.length
        ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
        : null;
    }
    return out;
  }, [students, studentCategoryAverages]);

  const addEvaluation = async (category: string) => {
    if (disabled) return;
    const title = draftTitle.trim();
    if (!title) return;
    setAdding(true);
    setEvaluationError(null);
    try {
      const created = await academicApi.createEvaluation(offeringId, {
        titulo: title,
        tipo: "PARCIAL",
        competencyCategory: category,
        termSlot: selectedSlot === "" ? null : Number(selectedSlot),
      });
      setLocalEvaluations((prev) => [
        ...prev,
        {
          id: created.id,
          titulo: created.titulo,
          competencyCategory: created.competencyCategory ?? category,
          porcentaje: created.porcentaje,
          orden: created.orden,
          termSlot: created.termSlot ?? null,
        },
      ]);
      setDraftTitle("");
      setDraftSlot(null);
      try{
        if(onSaved){
          await onSaved(true);
          setLocalEvaluations(prev=>prev.filter(ev=>ev.id!==created.id));
        }
      }catch{
        setRefreshNeeded("templates");
      }
    } catch(cause) {
      setEvaluationError(getErrorMessage(cause,"No se pudo crear la evaluación."));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6 rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-4 shadow-sm">
      <div>
        <h3 className="text-lg font-semibold text-rec-text-primary">{subjectName}</h3>
        <p className="text-xs text-rec-text-muted">Modo competencias · oferta #{offeringId}</p>
        <p className="mt-2 text-sm text-rec-text-secondary">La tabla y sus promedios incluyen todos los cortes. El filtro superior cambia el resumen general, no las celdas de edición.</p>
      </div>

      {/* SECCIÓN A */}
      <div>
        <p className="text-sm font-medium text-rec-text-primary mb-2">Evaluaciones por categoría</p>
        <div className="flex flex-wrap gap-2 mb-3">
          {COMPETENCY_ORDER.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setActiveCat(c)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                activeCat === c
                  ? "border-[color:var(--rec-primary)] text-rec-text-primary bg-rec-bg-base"
                  : "border-rec-border-default text-rec-text-muted hover:bg-rec-bg-base"
              }`}
              style={
                activeCat === c
                  ? { boxShadow: `inset 0 0 0 1px ${COMPETENCY_LABELS[c]?.color ?? "transparent"}` }
                  : undefined
              }
            >
              <span style={{ color: COMPETENCY_LABELS[c]?.color }} className="mr-1">
                ●
              </span>
              {COMPETENCY_LABELS[c]?.label ?? c}
              <span className="ml-1 text-rec-text-subtle">
                ({competencyWeights[c] ?? 0}%)
              </span>
            </button>
          ))}
        </div>

        <div
          className="rounded-xl border border-rec-border-default p-4 bg-rec-bg-base"
          style={{ borderLeftWidth: 4, borderLeftColor: COMPETENCY_LABELS[activeCat]?.color }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 className="text-sm font-semibold text-rec-text-primary">
              {COMPETENCY_LABELS[activeCat]?.label ?? activeCat}
              <span className="ml-2 text-xs font-normal text-rec-text-muted">
                Peso institucional: {competencyWeights[activeCat] ?? 0}%
              </span>
            </h4>
          </div>
          {(evalsByCat[activeCat] ?? []).length === 0 ? (
            <p className="text-sm text-rec-text-muted py-2">Sin evaluaciones en esta categoría</p>
          ) : (
            <ul className="space-y-2 mb-4">
              {(evalsByCat[activeCat] ?? [])
                .slice()
                .sort((a, b) => a.orden - b.orden)
                .map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between gap-2 text-sm text-rec-text-secondary border-b border-rec-border-subtle pb-2 last:border-0"
                  >
                    <span>{ev.titulo}</span>
                    <span className="text-xs text-rec-text-muted">{ev.termSlot == null ? "Sin corte" : `Corte ${ev.termSlot}`}</span>
                  </li>
                ))}
            </ul>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[180px]">
              <span className="text-xs text-rec-text-muted block mb-1">Nueva evaluación</span>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Título"
                disabled={disabled}
                className="w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-3 py-2 text-sm text-rec-text-primary disabled:opacity-60"
              />
            </label>
            <label className="min-w-[120px]">
              <span className="text-xs text-rec-text-muted block mb-1">Corte de la evaluación</span>
              <select
                value={selectedSlot}
                onChange={(e) => setDraftSlot(e.target.value)}
                disabled={disabled || adding}
                className="w-full rounded-lg border border-rec-border-default bg-rec-bg-elevated px-3 py-2 text-sm text-rec-text-primary disabled:opacity-60"
              >
                <option value="">Sin corte</option>
                {[1, 2, 3, 4].map(slot => <option value={String(slot)} key={slot}>Corte {slot}</option>)}
              </select>
            </label>
            <button
              type="button"
              disabled={disabled || retrying || adding || !draftTitle.trim()}
              onClick={() => void addEvaluation(activeCat)}
              className="inline-flex items-center gap-1 rounded-lg bg-[color:var(--rec-primary)] px-3 py-2 text-sm font-medium text-rec-text-on-primary disabled:opacity-50"
            >
              <FiPlus className="h-4 w-4" />
              Agregar evaluación
            </button>
          </div>
        </div>
      </div>

      {Object.entries(uncertainRows).map(([id, row]) => {
        const studentId = Number(id);
        const name = students.find(student => student.id === studentId)?.name ?? "Estudiante";
        const matches = row.server?.every((value, index) => value === parseGrade(row.cells[index].raw));
        return (
          <div key={id} role="alert" className="rounded-xl border border-rec-warning-border bg-rec-warning-bg p-4 text-sm text-rec-warning-text space-y-2">
            <p className="font-semibold">No se recibió confirmación de las notas de {name}.</p>
            {row.server ? (
              <>
                <p>{matches ? "Los valores consultados coinciden con tu borrador." : "Los valores del servidor son distintos. Revisa antes de decidir."}</p>
                {row.cells.map((cell, index) => (
                  <p key={cell.key}>{cell.title}: borrador {cell.raw || "sin nota"} · servidor {row.server?.[index] ?? "sin nota"}</p>
                ))}
                <button type="button" className="min-h-11 underline font-semibold" onClick={() => discardUncertain(studentId)}>Usar valores del servidor</button>
                {!matches && (
                  <button type="button" className="min-h-11 underline font-semibold ml-3" disabled={disabled || retrying} onClick={() => {
                    setUncertain(studentId, null);
                    void saveStudentRow(studentId);
                  }}>Reenviar notas revisadas</button>
                )}
              </>
            ) : (
              <button type="button" className="min-h-11 underline font-semibold" disabled={rowStatus[studentId] === "saving" || retrying} onClick={() => void verifyUncertain(studentId)}>Comprobar notas</button>
            )}
          </div>
        );
      })}
      {refreshNeeded && (
        <div role="alert" className="rounded-xl border border-rec-warning-border bg-rec-warning-bg px-4 py-3 text-sm text-rec-warning-text">
          <p>Cambios guardados. No se pudo actualizar la vista.</p>
          <button type="button" className="min-h-11 font-semibold underline"
            disabled={retrying || adding || Object.values(rowStatus).includes("saving")}
            onClick={() => void retryRefresh()}>
            {retrying ? "Consultando…" : "Reintentar actualización"}
          </button>
        </div>
      )}
      {evaluationError && <p role="alert" className="text-sm text-rec-danger-text">{evaluationError}</p>}
      {/* SECCIÓN C */}
      <div>
        <p className="text-sm font-medium text-rec-text-primary mb-2">Resumen por categoría (grupo)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {COMPETENCY_ORDER.map((c) => {
            const avg = groupCategoryAvgs[c];
            const pct = avg != null ? (avg / 5) * 100 : 0;
            return (
              <div key={c} className="rounded-xl border border-rec-border-default p-3 bg-rec-bg-base">
                <p className="text-xs font-medium text-rec-text-secondary mb-1">
                  {COMPETENCY_LABELS[c]?.label} ({competencyWeights[c] ?? 0}%)
                </p>
                <p className="text-sm font-bold text-rec-text-primary mb-2">
                  {avg != null ? `${avg.toFixed(1)} promedio grupo` : "—"}
                </p>
                <div className="h-2 rounded-full bg-rec-bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: COMPETENCY_LABELS[c]?.color ?? "var(--rec-primary)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECCIÓN B */}
      <div>
        <p className="text-sm font-medium text-rec-text-primary mb-2">Notas por estudiante</p>
        <div className="overflow-x-auto rounded-xl border border-rec-border-default">
          <table className="w-full min-w-[720px] text-sm border-collapse">
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className="sticky left-0 z-10 bg-rec-bg-elevated border-b border-r border-rec-border-default px-3 py-2 text-left text-xs font-semibold text-rec-text-muted"
                >
                  Estudiante
                </th>
                {COMPETENCY_ORDER.map((c) => {
                  const catEvals = (evalsByCat[c] ?? []).slice().sort((a, b) => a.orden - b.orden);
                  if (catEvals.length === 0) {
                    return (
                      <th
                        key={c}
                        colSpan={1}
                        className="border-b border-rec-border-default px-2 py-2 text-center text-xs font-semibold text-rec-text-muted"
                        style={{ backgroundColor: `${COMPETENCY_LABELS[c]?.color}18` }}
                      >
                        {COMPETENCY_LABELS[c]?.label}
                      </th>
                    );
                  }
                  return (
                    <th
                      key={c}
                      colSpan={catEvals.length + 1}
                      className="border-b border-rec-border-default px-1 py-2 text-center text-xs font-semibold text-rec-text-primary"
                      style={{ backgroundColor: `${COMPETENCY_LABELS[c]?.color}22` }}
                    >
                      {COMPETENCY_LABELS[c]?.label}
                    </th>
                  );
                })}
                <th
                  rowSpan={2}
                  className="border-b border-rec-border-default px-2 py-2 text-center text-xs font-semibold text-rec-text-primary bg-rec-bg-base"
                >
                  Nota final
                </th>
              </tr>
              <tr>
                {COMPETENCY_ORDER.map((c) => {
                  const catEvals = (evalsByCat[c] ?? []).slice().sort((a, b) => a.orden - b.orden);
                  if (catEvals.length === 0) {
                    return (
                      <th
                        key={`${c}-empty`}
                        className="border-b border-rec-border-default px-1 py-1 text-[10px] text-rec-text-muted"
                      >
                        —
                      </th>
                    );
                  }
                  return (
                    <React.Fragment key={`${c}-sub`}>
                      {catEvals.map((ev) => (
                        <th
                          key={ev.id}
                          className="border-b border-rec-border-default px-1 py-1 text-[10px] font-medium text-rec-text-secondary max-w-[100px]"
                          style={{ backgroundColor: `${COMPETENCY_LABELS[c]?.color}12` }}
                        >
                          <span className="line-clamp-2">{ev.titulo}</span>
                          <span className="block text-rec-text-muted">{ev.termSlot == null ? "Sin corte" : `Corte ${ev.termSlot}`}</span>
                        </th>
                      ))}
                      <th
                        className="border-b border-rec-border-default px-1 py-1 text-[10px] font-semibold text-rec-text-primary"
                        style={{ backgroundColor: `${COMPETENCY_LABELS[c]?.color}30` }}
                      >
                        Prom. {COMPETENCY_LABELS[c]?.label?.slice(0, 4)}.
                      </th>
                    </React.Fragment>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="border-b border-rec-border-subtle hover:bg-rec-bg-base/80">
                  <td className="sticky left-0 z-10 bg-rec-bg-elevated border-r border-rec-border-default px-3 py-2 font-medium text-rec-text-primary whitespace-nowrap">
                    {s.name}
                  </td>
                  {COMPETENCY_ORDER.map((c) => {
                    const catEvals = (evalsByCat[c] ?? []).slice().sort((a, b) => a.orden - b.orden);
                    if (catEvals.length === 0) {
                      return (
                        <td key={`${s.id}-${c}-empty`} className="px-1 py-1 text-center text-rec-text-muted">
                          —
                        </td>
                      );
                    }
                    return (
                      <React.Fragment key={`${s.id}-${c}-cells`}>
                        {catEvals.map((ev) => (
                          <td key={ev.id} className="px-1 py-1 align-middle text-center">
                            <input
                              type="number"
                              min={0}
                              max={gradeInputMax}
                              step={0.1}
                              value={getCell(s.id, ev.id)}
                              onChange={(e) => setCell(s.id, ev.id, e.target.value)}
                              onBlur={() => void saveStudentRow(s.id)}
                              disabled={disabled || retrying || !!uncertainRows[s.id] || rowStatus[s.id]==="saving"}
                              aria-label={`Nota de ${s.name} · ${ev.titulo}`}
                              className="w-16 rounded border border-rec-border-default bg-rec-bg-elevated px-1 py-1 text-center text-sm text-rec-text-primary disabled:opacity-60"
                            />
                          </td>
                        ))}
                        <td className="px-1 py-1 text-center text-xs font-semibold text-rec-text-primary tabular-nums">
                          {studentCategoryAverages[s.id]?.[c] != null
                            ? studentCategoryAverages[s.id][c]!.toFixed(1)
                            : "—"}
                        </td>
                      </React.Fragment>
                    );
                  })}
                  <td className="px-2 py-2 text-center">
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="font-bold text-rec-text-primary tabular-nums">
                        {studentFinals[s.id] != null ? studentFinals[s.id]!.toFixed(2) : "—"}
                      </span>
                      <span className="inline-flex h-4 items-center justify-center" aria-live="polite">
                        <span className="sr-only">{rowStatus[s.id]==="saving"?"Guardando":rowStatus[s.id]==="ok"?"Guardado":rowStatus[s.id]==="error"?"Error al guardar":""}</span>
                        {rowStatus[s.id] === "saving" && (
                          <FiLoader className="h-3.5 w-3.5 animate-spin text-rec-text-muted" />
                        )}
                        {rowStatus[s.id] === "ok" && (
                          <FiCheck className="h-3.5 w-3.5 text-rec-success-text" />
                        )}
                        {rowStatus[s.id] === "error" && (
                          <FiXCircle className="h-3.5 w-3.5 text-rec-danger-text" />
                        )}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-rec-text-muted mt-2">
          Captura de 0–{gradeInputMax}. Solo se guardan las celdas que modificas al salir de ellas.
        </p>
      </div>
    </div>
  );
}
