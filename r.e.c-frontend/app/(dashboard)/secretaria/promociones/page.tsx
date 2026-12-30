"use client";
import React, { useEffect, useMemo, useState } from "react";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import { getErrorMessage } from "@/lib/errors";
import {
  academicApi,
  type Grade,
  type GroupStudentDTO,
  type PromoteGradePayload,
  type PromotionSummary,
} from "@/lib/academicApi";

type GroupMap = {
  students: GroupStudentDTO[];
  repeaters: Record<number, boolean>;
  targetGroupId: string;
  loaded: boolean;
};

type PromotionResult = { summary: PromotionSummary[]; period: {id:number;nombre:string}; mode: "preview" | "applied"; fingerprint: string };

export default function SecretariaPromocionesPage() {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [sourceGradeId, setSourceGradeId] = useState("");
  const [targetGradeId, setTargetGradeId] = useState("");
  const [groupMap, setGroupMap] = useState<Record<number, GroupMap>>({});
  const [submitting, setSubmitting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [result, setResult] = useState<PromotionResult | null>(null);
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<number>>(new Set());
  const [catalogError,setCatalogError] = useState<string|null>(null);
  const [catalogReady,setCatalogReady] = useState(false);
  const [catalogAttempt,setCatalogAttempt] = useState(0);
  const [rosterAttempt,setRosterAttempt] = useState(0);
  const [error,setError] = useState<string|null>(null);
  const busy = submitting || previewing;

  useEffect(() => {
    const controller=new AbortController();
    academicApi.listGrades(controller.signal).then(gs=>{
      if(controller.signal.aborted)return;
      setGrades(gs);setCatalogError(null);setCatalogReady(true);
    }).catch(err=>{
      if(!controller.signal.aborted){setCatalogError(getErrorMessage(err,"No se pudieron cargar los grados."));setCatalogReady(false);}
    });
    return ()=>controller.abort();
  },[catalogAttempt]);

  const sourceGroups = useMemo(()=>grades.find(g=>String(g.id)===sourceGradeId)?.groups??[],[grades,sourceGradeId]);
  const targetGroups = useMemo(()=>grades.find(g=>String(g.id)===targetGradeId)?.groups??[],[grades,targetGradeId]);

  useEffect(()=>{
    if(!sourceGroups.length)return;
    const controller=new AbortController();
    (async()=>{
      const map:Record<number,GroupMap>={};
      for(const group of sourceGroups){
        if(controller.signal.aborted)return;
        try{
          const students=await academicApi.listGroupStudents(group.id,controller.signal);
          map[group.id]={students,repeaters:{},targetGroupId:"",loaded:true};
        }catch{
          map[group.id]={students:[],repeaters:{},targetGroupId:"",loaded:false};
        }
      }
      if(!controller.signal.aborted)setGroupMap(map);
    })();
    return ()=>controller.abort();
  },[sourceGroups,rosterAttempt]);

  const gradeOptions=useMemo(()=>grades.map(g=>({label:g.nombre,value:String(g.id)})),[grades]);
  const targetGroupOptions=useMemo(()=>targetGroups.map(g=>({label:g.nombre,value:String(g.id)})),[targetGroups]);
  const payload=useMemo<PromoteGradePayload>(()=>({
    sourceGradeId:Number(sourceGradeId),targetGradeId:Number(targetGradeId),
    mappings:sourceGroups.filter(g=>selectedGroupIds.has(g.id)).map(g=>{
      const gm=groupMap[g.id];
      return {sourceGroupId:g.id,targetGroupId:Number(gm?.targetGroupId),repeatStudentIds:gm?.students.filter(s=>gm.repeaters[s.id]).map(s=>s.id)??[],expectedStudentIds:gm?.students.map(s=>s.id)??[]};
    }),
  }),[sourceGradeId,targetGradeId,sourceGroups,selectedGroupIds,groupMap]);
  const fingerprint=JSON.stringify(payload);
  const canSubmit=catalogReady && !busy && Number(sourceGradeId)>0 && Number(targetGradeId)>0 && sourceGradeId!==targetGradeId &&
    selectedGroupIds.size>0 && Array.from(selectedGroupIds).every(gid=>groupMap[gid]?.loaded && targetGroups.some(g=>String(g.id)===groupMap[gid].targetGroupId)) &&
    payload.mappings.some(m=>(m.expectedStudentIds?.length??0)>m.repeatStudentIds.length);
  const validPreview=result?.mode==="preview" && result.fingerprint===fingerprint;
  const applied=result?.mode==="applied";

  function resetRoster(){
    setGroupMap({});setSelectedGroupIds(new Set());setResult(null);setError(null);setRosterAttempt(n=>n+1);
  }
  function invalidatePreview(){setResult(null);setError(null);}

  async function onPreview(){
    if(!canSubmit||applied)return;
    setPreviewing(true);setError(null);setResult(null);
    try{
      const res=await academicApi.promoteGradePreview(payload);
      setResult({...res,mode:"preview",fingerprint});
    }catch(err){setError(getErrorMessage(err,"No se pudo simular la promoción. Actualiza la matrícula e inténtalo de nuevo."));}
    finally{setPreviewing(false);}
  }
  async function onSubmit(e:React.FormEvent){
    e.preventDefault();
    if(!canSubmit||!validPreview||!result)return;
    const count=result.summary.reduce((n,row)=>n+row.promotedCount,0);
    if(!window.confirm(`¿Confirmar la promoción de ${count} estudiantes en el período ${result.period.nombre}? Se conserva el historial y esta acción no se deshace desde aquí.`))return;
    setSubmitting(true);setError(null);
    try{
      const res=await academicApi.promoteGrade({...payload,expectedPeriodId:result.period.id});
      setResult({...res,mode:"applied",fingerprint});
    }catch(err){
      setResult(null);setError(getErrorMessage(err,"No se pudo confirmar. Actualiza la matrícula y simula de nuevo."));
    }finally{setSubmitting(false);}
  }

  return (
    <section className="sec-page space-y-6">
      <header className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
        <h1 className="sec-title mt-1">Promoción académica</h1>
        <p className="sec-subtitle max-w-2xl">Elige el grado de origen y el de destino, marca quién repite y simula antes de confirmar. Confirmar mueve estudiantes de grado.</p>
      </header>

      {catalogError ? <div role="alert" className="flex flex-wrap items-center gap-2 text-rec-danger-text text-sm">{catalogError}<Button variant="secondary" onClick={()=>setCatalogAttempt(n=>n+1)}>Reintentar grados</Button></div> : !catalogReady ? <p role="status" className="text-sm text-rec-text-muted">Cargando grados…</p> : null}
      {error && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-rec-danger-border bg-rec-danger-bg p-3 text-sm text-rec-danger-text">{error}<Button variant="secondary" onClick={resetRoster} disabled={busy}>Actualizar matrícula</Button></div>}
      <form onSubmit={onSubmit} className="space-y-6">
        <div className="sec-card p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Select label="Grado origen" options={[{ label: "Seleccione", value: "" }, ...gradeOptions]} value={sourceGradeId} disabled={busy||!catalogReady} onChange={(e) => {setSourceGradeId(e.target.value);resetRoster();}} />
          <Select label="Grado destino" options={[{ label: "Seleccione", value: "" }, ...gradeOptions]} value={targetGradeId} disabled={busy||!catalogReady} onChange={(e) => {setTargetGradeId(e.target.value);if(applied){resetRoster();return;}setGroupMap(m=>Object.fromEntries(Object.entries(m).map(([id,row])=>[id,{...row,targetGroupId:""}])));invalidatePreview();}} />
        </div>

        {sourceGradeId && sourceGradeId===targetGradeId && <p role="status" className="text-sm text-rec-warning-text">Selecciona un grado de destino diferente al de origen.</p>}
        {sourceGradeId && sourceGroups.length===0 && <p className="text-sm text-rec-text-muted">El grado de origen todavía no tiene grupos.</p>}
        {sourceGroups.length > 0 && (
          <div className="sec-card p-4 space-y-4">
            <div className="sec-toolbar">
              <h3 className="font-medium">Mapeo de grupos y selección de repetidores</h3>
              <div className="sec-toolbar-group">
                <Button variant="secondary" size="sm" type="button" onClick={() => {setSelectedGroupIds(new Set(sourceGroups.filter(g=>groupMap[g.id]?.loaded).map(g=>g.id)));invalidatePreview();}} disabled={busy||applied||!sourceGroups.some(g=>groupMap[g.id]?.loaded&&!selectedGroupIds.has(g.id))}>Seleccionar todos</Button>
                <Button variant="secondary" size="sm" type="button" onClick={() => {setSelectedGroupIds(new Set());invalidatePreview();}} disabled={busy||applied||selectedGroupIds.size === 0}>Limpiar selección</Button>
                <Button type="button" variant="secondary" size="sm" onClick={resetRoster} disabled={busy}>Actualizar matrícula</Button>
                {selectedGroupIds.size > 0 && <span className="text-xs text-rec-text-muted">Seleccionados: {selectedGroupIds.size}/{sourceGroups.length}</span>}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="rec-stack-wide min-w-full text-sm">
                <thead className="bg-rec-bg-muted">
                  <tr>
                    <th className="p-2 text-left" style={{ width: "32px" }}>Sel.</th>
                    <th className="p-2 text-left">Grupo origen</th>
                    <th className="p-2 text-left">Grupo destino</th>
                    <th className="p-2 text-left">Estudiantes (marca los que repiten)</th>
                  </tr>
                </thead>
                <tbody>
                  {sourceGroups.map((g) => {
                    const gm = groupMap[g.id];
                    const isSelected = selectedGroupIds.has(g.id);
                    return (
                      <tr key={g.id} className={`border-t border-rec-border-default align-top ${isSelected ? "bg-rec-success-bg" : ""}`}>
                        <td className="p-2" data-label="Sel.">
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar grupo ${g.nombre}`}
                            checked={isSelected}
                            disabled={busy||applied||!gm?.loaded}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              invalidatePreview();
                              setSelectedGroupIds((prev) => {
                                const next = new Set(prev);
                                if (checked) {
                                  next.add(g.id);
                                } else {
                                  next.delete(g.id);
                                }
                                return next;
                              });
                            }}
                          />
                        </td>
                        <td className="p-2" data-label="Origen">{g.nombre}</td>
                        <td className="p-2" data-label="Destino">
                          <Select
                            label={`Destino para ${g.nombre}`}
                            disabled={busy||applied||!gm?.loaded}
                            options={[{ label: "Seleccione", value: "" }, ...targetGroupOptions]}
                            value={gm?.targetGroupId || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              invalidatePreview();
                              setGroupMap((m) => ({ ...m, [g.id]: { ...(m[g.id] || { students: [], repeaters: {}, loaded: false }), targetGroupId: val } }));
                            }}
                          />
                        </td>
                        <td className="p-2" data-label="Estudiantes">
                          <div className="space-y-1 text-left">
                            {(gm?.students || []).map((s) => (
                              <label key={s.id} className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={!!gm?.repeaters[s.id]}
                                  disabled={busy||applied}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    invalidatePreview();
                                    setGroupMap((m) => ({
                                      ...m,
                                      [g.id]: {
                                        ...(m[g.id] || { students: [], repeaters: {}, targetGroupId: "", loaded: false }),
                                        repeaters: { ...(m[g.id]?.repeaters || {}), [s.id]: checked },
                                      },
                                    }));
                                  }}
                                />
                                <span>{s.nombres} {s.apellidos} — {s.codigo}</span>
                              </label>
                            ))}
                            {!gm ? <p role="status" className="text-xs text-rec-text-muted">Cargando matrícula…</p> : !gm.loaded ? <p role="alert" className="text-xs text-rec-danger-text">No se pudo consultar este grupo. Actualiza la matrícula.</p> : gm.students.length === 0 ? <p className="text-xs text-rec-text-muted">Sin matrícula actual</p> : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="sec-toolbar">
          {busy && <p role="status" className="text-sm text-rec-text-muted">{submitting?"Guardando la promoción de forma segura…":"Validando la matrícula actual…"}</p>}
          <div className="sec-toolbar-group">
            <Button type="button" disabled={!canSubmit || applied} onClick={onPreview}>{previewing ? "Simulando..." : "Simular"}</Button>
            <Button type="submit" disabled={!canSubmit || !validPreview}>{submitting ? `Promocionando (${selectedGroupIds.size})...` : `Confirmar y Promocionar (${selectedGroupIds.size})`}</Button>
          </div>
        </div>

        {result && (validPreview || applied) && (
          <div className="sec-card p-3 space-y-3">
            <h4 className="font-medium">{applied?"Promoción confirmada":"Resumen de simulación"}</h4>
            <p className="text-sm text-rec-text-secondary">Período: {result.period.nombre}. {applied?"Actualiza la matrícula antes de otra operación.":"Revisa los nombres y el destino antes de confirmar."}</p>
            {(() => {
              const totalPromoted = result.summary.reduce((acc, s) => acc + s.promotedCount, 0);
              const totalRepeat = result.summary.reduce((acc, s) => acc + s.repeatCount, 0);
              const totalStudents = totalPromoted + totalRepeat;
              const pct = totalStudents > 0 ? Math.round((totalPromoted / totalStudents) * 100) : 0;
              const nameById: Record<number, string> = {};
              sourceGroups.forEach((g) => (nameById[g.id] = g.nombre));
              targetGroups.forEach((g) => (nameById[g.id] = g.nombre));
              return (
                <>
                  <div className="text-sm text-rec-text-secondary">
                    <span className="mr-4">{applied?"Total promovidos":"A promover"}: {totalPromoted}</span>
                    <span className="mr-4">Total repiten: {totalRepeat}</span>
                    <span className="mr-4">Total estudiantes: {totalStudents}</span>
                    <span className="">% promoción: {pct}%</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="rec-stack-wide min-w-full text-sm">
                      <thead className="bg-rec-bg-muted">
                        <tr>
                          <th className="p-2 text-left">Origen</th>
                          <th className="p-2 text-left">Destino</th>
                          <th className="p-2 text-left">{applied?"Promovidos":"A promover"}</th>
                          <th className="p-2 text-left">Repiten</th>
                          <th className="p-2 text-left">Antes</th>
                          <th className="p-2 text-left">Después</th>
                          <th className="p-2 text-left">% Promoción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.summary.map((r, idx) => {
                          const groupTotal = r.promotedCount + r.repeatCount;
                          const groupPct = groupTotal > 0 ? Math.round((r.promotedCount / groupTotal) * 100) : 0;
                          return (
                            <tr key={idx} className="border-t border-rec-border-default">
                              <td className="p-2" data-label="Origen">{r.sourceGroupName || nameById[r.sourceGroupId] || `Grupo ${r.sourceGroupId}`}</td>
                              <td className="p-2" data-label="Destino">{r.targetGroupName || nameById[r.targetGroupId] || `Grupo ${r.targetGroupId}`}</td>
                              <td className="p-2" data-label="Promovidos">{r.promotedCount}</td>
                              <td className="p-2" data-label="Repiten">{r.repeatCount}</td>
                              <td className="p-2" data-label="Antes">{r.beforeCount ?? '-'}</td>
                              <td className="p-2" data-label="Después">{r.afterCount ?? '-'}</td>
                              <td className="p-2" data-label="%">{groupPct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="text-sm text-rec-text-secondary mt-2">
                    {result.summary.map((r, idx) => {
                      const gm = groupMap[r.sourceGroupId];
                      const nameByStudentId = new Map<number, string>((gm?.students || []).map((s) => [s.id, `${s.nombres} ${s.apellidos}`]));
                      const promotedList = r.promotedStudentIds || [];
                      const repeatList = r.repeatStudentIds || [];
                      return (
                        <div key={`detail-${idx}`} className="border-t border-rec-border-default pt-2 mt-2">
                          <div className="font-medium">Detalle {(r.sourceGroupName || nameById[r.sourceGroupId])} → {(r.targetGroupName || nameById[r.targetGroupId])}</div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <div>
                              <div className="text-rec-text-muted">{applied?"Promovidos":"A promover"} ({promotedList.length})</div>
                              <ul className="list-disc pl-5">
                                {promotedList.length === 0 ? <li className="text-rec-text-subtle">Ninguno</li> : promotedList.map((id) => <li key={id}>{nameByStudentId.get(id) || `ID ${id}`}</li>)}
                              </ul>
                            </div>
                            <div>
                              <div className="text-rec-text-muted">Repiten ({repeatList.length})</div>
                              <ul className="list-disc pl-5">
                                {repeatList.length === 0 ? <li className="text-rec-text-subtle">Ninguno</li> : repeatList.map((id) => <li key={id}>{nameByStudentId.get(id) || `ID ${id}`}</li>)}
                              </ul>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </form>
    </section>
  );
}