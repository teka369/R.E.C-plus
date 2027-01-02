"use client";

import Link from "next/link";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useRecoveryChat } from "@/hooks/useRecoveryChat";
import { academicApi, type TeacherAssignment } from "@/lib/academicApi";
import {
  recoveryApi,
  type RecoveryActivity,
  type RecoveryActivityStatus,
  type RecoveryActivityType,
  type RecoveryRequestStatus,
} from "@/lib/recoveryApi";
import { useRecoveryWindow } from "@/hooks/useRecoveryWindow";
import {useRecoveryDetail,useRecoveryQuery,useRecoveryRequests} from "@/hooks/useRecoveryRequests";
import {RecoveryPagination} from "@/components/recovery/RecoveryPagination";

// Constants

const STATUS_OPTION_LABELS: Record<RecoveryRequestStatus, string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobada (en proceso)",
  REJECTED: "Rechazada",
  COMPLETED: "Completada",
};

const STATUS_COLORS: Record<RecoveryRequestStatus, string> = {
  PENDING: "bg-rec-warning-bg text-rec-warning-text border-rec-warning-border",
  APPROVED: "bg-[color:var(--rec-soft)] text-[color:var(--rec-primary-strong)] border-[color:var(--rec-soft)]",
  REJECTED: "bg-rec-danger-bg-strong text-rec-danger-text border-rec-danger-border",
  COMPLETED: "bg-[color:var(--rec-soft)] text-[color:var(--rec-primary-strong)] border-[color:var(--rec-soft)]",
};

const STATUS_RING: Record<RecoveryRequestStatus, string> = {
  PENDING: "border-rec-warning-border bg-rec-warning-bg",
  APPROVED: "border-[color:var(--rec-primary)] bg-[color:var(--rec-soft)]",
  REJECTED: "border-rec-danger-border bg-rec-danger-bg",
  COMPLETED: "border-[color:var(--rec-primary)] bg-[color:var(--rec-soft)]",
};

const ACTIVITY_TYPE_LABELS: Record<RecoveryActivityType, string> = {
  HOMEWORK: "Tarea",
  EXAM: "Examen",
  PROJECT: "Proyecto",
  PRACTICE: "Práctica",
};

const ACTIVITY_STATUS_LABELS: Record<RecoveryActivityStatus, string> = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En progreso",
  SUBMITTED: "Entregada",
  EVALUATED: "Evaluada",
};

const ACTIVITY_STATUS_COLORS: Record<RecoveryActivityStatus, string> = {
  PENDING: "bg-rec-bg-muted text-rec-text-secondary",
  IN_PROGRESS: "bg-[color:var(--rec-soft)] text-[color:var(--rec-primary-strong)]",
  SUBMITTED: "bg-rec-warning-bg text-rec-warning-text",
  EVALUATED: "bg-[color:var(--rec-soft)] text-[color:var(--rec-primary-strong)]",
};

const requestStatusOptions: RecoveryRequestStatus[] = ["PENDING", "APPROVED", "REJECTED", "COMPLETED"];
const activityTypeOptions: RecoveryActivityType[] = ["HOMEWORK", "EXAM", "PROJECT", "PRACTICE"];

type DetailTab = "info" | "activities" | "messages";

// Helpers

function getErrorMessage(error: unknown, fallback: string) {
  if (typeof error === "object" && error !== null) {
    const response = (error as { response?: { data?: { message?: string | string[] } } }).response;
    const message = response?.data?.message;
    if (Array.isArray(message)) return message.join(", ");
    if (typeof message === "string") return message;
    const maybeMessage = (error as { message?: string }).message;
    if (typeof maybeMessage === "string") return maybeMessage;
  }
  return fallback;
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "--";
  return new Date(iso).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "--";
  return new Date(iso).toLocaleString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusLabel(status: RecoveryRequestStatus, respondedAt?: string | null) {
  if (status === "PENDING") return respondedAt ? "Pendiente (cierre)" : "Pendiente de revisión";
  if (status === "APPROVED") return "Aceptada";
  if (status === "REJECTED") return "Rechazada";
  return "Completada";
}

// Sub-components

function StatusBadge({ status, respondedAt }: { status: RecoveryRequestStatus; respondedAt?: string | null }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLORS[status]}`}>
      {getStatusLabel(status, respondedAt)}
    </span>
  );
}

function ActivityBadge({ status }: { status: RecoveryActivityStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${ACTIVITY_STATUS_COLORS[status]}`}>
      {ACTIVITY_STATUS_LABELS[status]}
    </span>
  );
}

// Main Component

export default function DocenteRecuperacionesPage() {
  const { user } = useAuth();

  // ���� State ����������������������������������������������������������������������������������������������������������������������������������������

  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [preferredRequestId, setSelectedRequestId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("info");

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const successTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(successTimer.current)clearTimeout(successTimer.current);},[]);
  const { periodActive, periodLoading, periodEndAt, periodError, nowMs, retryPeriod } = useRecoveryWindow();

  // Request status form
  const [status, setStatus] = useState<RecoveryRequestStatus>("PENDING");
  const [teacherComment, setTeacherComment] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [finalScore, setFinalScore] = useState("");

  // Activity form
  const [activityTitle, setActivityTitle] = useState("");
  const [activityDescription, setActivityDescription] = useState("");
  const [activityType, setActivityType] = useState<RecoveryActivityType>("HOMEWORK");
  const [activityStartAt, setActivityStartAt] = useState("");
  const [activityDueAt, setActivityDueAt] = useState("");
  const [activityFile, setActivityFile] = useState<File | null>(null);
  const [activityFormOpen, setActivityFormOpen] = useState(false);
  const [activitySaving,setActivitySaving]=useState(false);
  const activitySubmitLock=useRef(false);
  const uploadLocks=useRef(new Set<number>());
  const [uploadingIds,setUploadingIds]=useState<number[]>([]);
  const [pendingAttachments,setPendingAttachments]=useState<Record<number,File>>({});

  const {requests,meta,page,setPage,statusFilter,setStatusFilter,loading,error:pageError,reload,stats,statsError}=useRecoveryRequests('teacher',Number(user?.id)||null,selectedGroupId);
  const selectedRequest=requests.find(item=>item.id===preferredRequestId)??requests[0]??null;
  const selectedRequestId=selectedRequest?.id??null;
  const {activities,initialMessages,detailLoading,detailError,reloadDetail}=useRecoveryDetail(selectedRequestId);
  const [messageDrafts,setMessageDrafts]=useState<Record<number,string>>({});
  const messageBody=selectedRequestId?messageDrafts[selectedRequestId]??'':'';
  const setMessageBody=(value:string)=>{if(selectedRequestId)setMessageDrafts(prev=>({...prev,[selectedRequestId]:value}));};
  const {messages,sendMessage,isConnected,sending,freeMessagingEnabled}=useRecoveryChat(selectedRequestId,initialMessages);
  const filteredRequests=requests;
  const disabled=periodLoading||!periodActive||selectedRequest?.currentAssignment!==true;


  const teacherId=Number(user?.id)||null;
  const loadAssignments=useCallback((signal:AbortSignal)=>academicApi.listTeacherAssignments(teacherId!,signal),[teacherId]);
  const assignmentQuery=useRecoveryQuery(teacherId?String(teacherId):null,loadAssignments);
  const {loading:assignmentLoading,error:assignmentError,reload:retryAssignments}=assignmentQuery;

  // Derived
  const groups = useMemo(() => {
    const map = new Map<number, { id: number; label: string }>();
    (assignmentQuery.data??[]).forEach((item:TeacherAssignment) => {
      if (!item.group?.id) return;
      map.set(item.group.id, {
        id: item.group.id,
        label: `${item.group.grade?.nombre ?? item.group.gradeId ?? "Grado"} - ${item.group.nombre}`,
      });
    });
    return Array.from(map.values());
  }, [assignmentQuery.data]);

  // Reset the edit form only when selecting another record or after a
  // successful refresh, not on each keystroke or incoming chat message.
  const formKey=selectedRequest?JSON.stringify([selectedRequest.id,selectedRequest.status,selectedRequest.teacherComment,selectedRequest.dueDate,selectedRequest.finalScore]):'none';
  const [seenForm,setSeenForm]=useState(formKey);
  if(formKey!==seenForm){
    setSeenForm(formKey);
    setStatus(selectedRequest?.status??'PENDING');
    setTeacherComment(selectedRequest?.teacherComment??'');
    setDueDate(selectedRequest?.dueDate?new Date(selectedRequest.dueDate).toISOString().slice(0,16):'');
    setFinalScore(selectedRequest?.finalScore!=null?String(selectedRequest.finalScore):'');
    setActivityFormOpen(false);
    setActivityTitle('');
    setActivityDescription('');
    setActivityStartAt('');
    setActivityDueAt('');
    setActivityFile(null);
  }

  const showSuccess = (msg: string) => {
    if(successTimer.current)clearTimeout(successTimer.current);
    setSuccess(msg);
    successTimer.current=setTimeout(() => {setSuccess(null);successTimer.current=null;},3500);
  };

  // Actions
  const onUpdateRequestStatus = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedRequestId) return;
    if (disabled) { setError("Esta solicitud es de solo consulta o el periodo está inactivo."); return; }
    if (status === "COMPLETED" && !finalScore) {
      setError("Para marcar como 'Completada' debes registrar una nota final.");
      return;
    }
    try {
      await recoveryApi.updateRequestStatus(selectedRequestId, {
        status,
        teacherComment: teacherComment.trim() || undefined,
        dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
        finalScore: finalScore ? Number(finalScore) : undefined,
      });
      showSuccess("Estado actualizado correctamente.");
      reload();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo actualizar la solicitud"));
    }
  };

  const clearPendingAttachment=(id:number)=>{
    setPendingAttachments(prev=>{
      if(!(id in prev))return prev;
      const next={...prev};delete next[id];return next;
    });
  };

  const onUploadActivityAttachment = async (activityId: number, file: File, refresh=true):Promise<boolean> => {
    if (disabled) { setError("Esta solicitud es de solo consulta o el periodo está inactivo."); return false; }
    if(file.size===0||file.size>10*1024*1024){setError("El archivo debe tener contenido y pesar máximo 10 MB.");return false;}
    if(uploadLocks.current.has(activityId))return false;
    uploadLocks.current.add(activityId);
    setUploadingIds(prev=>[...prev,activityId]);
    setError(null);
    setSuccess(null);
    try {
      await recoveryApi.uploadActivityAttachment(activityId, file);
      clearPendingAttachment(activityId);
      if(refresh)reloadDetail();
      showSuccess("Adjunto publicado correctamente.");
      return true;
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo cargar el adjunto"));
      return false;
    } finally {
      uploadLocks.current.delete(activityId);
      setUploadingIds(prev=>prev.filter(id=>id!==activityId));
    }
  };

  const onCreateActivity = async (event: FormEvent) => {
    event.preventDefault();
    if (activitySubmitLock.current || !selectedRequestId || !activityTitle.trim() || !activityDescription.trim() || !activityDueAt) return;
    if (disabled) { setError("Esta solicitud es de solo consulta o el periodo está inactivo."); return; }
    if(activityFile&&(activityFile.size===0||activityFile.size>10*1024*1024)){
      setError("El adjunto debe tener contenido y pesar máximo 10 MB.");return;
    }
    activitySubmitLock.current=true;
    setActivitySaving(true);
    setError(null);
    try {
      const created = await recoveryApi.createActivity(selectedRequestId, {
        title: activityTitle.trim(),
        description: activityDescription.trim(),
        activityType,
        startAt: activityStartAt ? new Date(activityStartAt).toISOString() : undefined,
        dueAt: new Date(activityDueAt).toISOString(),
      });
      // The activity is already committed. Never repeat its POST just because
      // the independent file upload failed. Keep the selected file by ID.
      setActivityTitle(""); setActivityDescription(""); setActivityStartAt(""); setActivityDueAt(""); setActivityFile(null);
      setActivityFormOpen(false);
      showSuccess("Actividad creada correctamente.");
      if(activityFile){
        setPendingAttachments(prev=>({...prev,[created.id]:activityFile}));
        const uploaded=await onUploadActivityAttachment(created.id,activityFile,false);
        if(!uploaded)setError("La actividad se creó, pero el adjunto no se publicó. Reintenta el adjunto en esa actividad; no necesitas volver a crearla.");
      }
      reloadDetail();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo crear la actividad"));
    } finally {
      activitySubmitLock.current=false;
      setActivitySaving(false);
    }
  };

  const onUpdateActivityQuick = async (activityId: number, nextStatus: RecoveryActivityStatus, scoreText: string) => {
    if (disabled) { setError("Esta solicitud es de solo consulta o el periodo está inactivo."); return; }
    try {
      await recoveryApi.updateActivity(activityId, { status: nextStatus, score: scoreText ? Number(scoreText) : undefined });
      reloadDetail();
      showSuccess("Actividad actualizada.");
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo actualizar la actividad"));
    }
  };

  const onDeleteRequest = async () => {
    if (!selectedRequestId) return;
    if (disabled) { setError("Esta solicitud es de solo consulta o el periodo está inactivo."); return; }
    if (!window.confirm("¿Eliminar esta solicitud y todo su historial de actividades y mensajes?")) return;
    try {
      await recoveryApi.deleteRequest(selectedRequestId);
      setPage(1);
      reload();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo eliminar la solicitud"));
    }
  };

  const onDeleteActivity = async (activityId: number) => {
    if (disabled) { setError("Esta solicitud es de solo consulta o el periodo está inactivo."); return; }
    if (!window.confirm("¿Eliminar esta actividad?")) return;
    try {
      await recoveryApi.deleteActivity(activityId);
      clearPendingAttachment(activityId);
      reloadDetail();
      showSuccess("Actividad eliminada.");
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo eliminar la actividad"));
    }
  };

  const onSendMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedRequestId || !messageBody.trim()) return;
    if (disabled) { setError("Esta solicitud es de solo consulta o el periodo está inactivo."); return; }
    try {
      await sendMessage(messageBody);
      setMessageBody("");
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo enviar el mensaje"));
    }
  };

  const periodRemainingMs = periodEndAt ? Math.max(0, new Date(periodEndAt).getTime() - nowMs) : 0;
  const periodDays = Math.floor(periodRemainingMs / 86400000);
  const periodHours = Math.floor((periodRemainingMs % 86400000) / 3600000);
  const periodMinutes = Math.floor((periodRemainingMs % 3600000) / 60000);
  const periodSeconds = Math.floor((periodRemainingMs % 60000) / 1000);
  const periodCountdown = periodActive && periodRemainingMs > 0
    ? `${periodDays}d ${String(periodHours).padStart(2, "0")}:${String(periodMinutes).padStart(2, "0")}:${String(periodSeconds).padStart(2, "0")}`
    : null;

  // Render
  return (
    <div className="space-y-5">
      {/* Header */}
      <header id="tour-rec-header" className="flex flex-col gap-3 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi jornada</p>
          <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Recuperaciones</h1>
          <p className="mt-1 text-sm text-rec-text-muted">Solicitudes, actividades y mensajes con estudiantes.</p>
        </div>
        {!periodLoading ? (
          <p className="text-sm text-rec-text-secondary">
            Periodo {periodError ? "sin verificar" : periodActive ? "activo" : "inactivo"}
            {periodCountdown ? ` · cierra en ${periodCountdown}` : ""}
          </p>
        ) : null}
      </header>

      {/* Notifications */}
      <div
        id="tour-rec-periodo"
        className="rounded-xl border bg-rec-bg-elevated p-3 space-y-2"
        style={{ borderColor: "var(--rec-soft)" }}
      >
        <p className="px-1 text-xs font-semibold uppercase tracking-wide text-rec-text-subtle">Estado del periodo y alertas</p>
        {error && (
          <div role="alert" className="flex items-center justify-between rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text">
            <span>{error}</span>
            <button type="button" aria-label="Cerrar alerta" onClick={() => setError(null)} className="ml-3 text-base font-bold leading-none hover:text-rec-danger-text">x</button>
          </div>
        )}
        {success && (
          <div role="status" className="rounded-lg px-4 py-3 text-sm" style={{ border: "1px solid var(--rec-soft)", background: "var(--rec-soft)", color: "var(--rec-primary-strong)" }}>{success}</div>
        )}
        {periodError && (
          <div role="alert" className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text">
            No se pudo verificar el periodo. Puedes consultar tus datos, pero las acciones están deshabilitadas.
            <button type="button" className="ml-2 min-h-11 underline font-semibold" onClick={retryPeriod}>Reintentar periodo</button>
          </div>
        )}
        {!periodLoading && !periodError && !periodActive && (
          <div className="rounded-lg border border-rec-warning-border bg-rec-warning-bg px-4 py-3 text-sm text-rec-warning-text">
            El periodo de recuperación está inactivo. Solo puedes consultar la información.
          </div>
        )}
        {!periodLoading && periodActive && periodRemainingMs > 0 && periodRemainingMs <= 86400000 && (
          <div className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-3 text-sm text-rec-danger-text">
            El periodo de recuperacion cierra en menos de 24 horas.
          </div>
        )}
        {!periodLoading && periodActive && periodRemainingMs > 86400000 && periodRemainingMs <= 259200000 && (
          <div className="rounded-lg border border-rec-warning-border bg-rec-warning-bg px-4 py-3 text-sm text-rec-warning-text">
            El periodo de recuperacion termina en menos de 3 dias.
          </div>
        )}
      </div>

      <div id="tour-rec-seguimiento" className="flex flex-col gap-2 rounded-lg border border-rec-border-default bg-rec-bg-elevated p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 text-rec-text-muted">El acompañamiento académico puede continuar fuera de la ventana formal. Registra una observación individual con orientaciones para el estudiante.</p>
        <Link href="/docente/feedback" prefetch={false} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-rec-border-default px-3 text-center font-semibold text-rec-text-primary">Registrar seguimiento en Observaciones</Link>
      </div>

      {/* Group selector + KPIs */}
      <div id="tour-rec-panel" className="rounded-xl border bg-rec-bg-elevated p-4" style={{ borderColor: "var(--rec-soft)" }}>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-rec-text-subtle">Panel operativo</p>
        <div className="flex flex-wrap items-center gap-4">
          {assignmentLoading && <span className="text-sm text-rec-text-subtle">Cargando grupos…</span>}
          {assignmentError && <p role="alert" className="text-sm text-rec-danger-text">No se pudieron cargar los grupos. <button type="button" className="min-h-11 underline" onClick={retryAssignments}>Reintentar grupos</button></p>}
          <select
            aria-label="Grupo de recuperación"
            className="min-h-11 max-w-full rounded-lg border border-rec-border-default bg-rec-bg-base px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-rec-primary"
            value={selectedGroupId??""}
            onChange={e=>{setSelectedGroupId(Number(e.target.value)||null);setSelectedRequestId(null);setStatusFilter("ALL");setPage(1);setActiveTab("info");}}
          >
            <option value="">Todas mis solicitudes (incluye historial)</option>
            {groups.map(g=><option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
          {!assignmentLoading&&!assignmentError&&groups.length===0&&<p className="text-sm text-rec-text-muted">Sin grupos vigentes. Puedes consultar solicitudes anteriores.</p>}
          {stats&&<p className="text-sm text-rec-text-secondary">
            {stats.total} solicitudes · {stats.statusBreakdown.PENDING??0} pendientes · {stats.statusBreakdown.APPROVED??0} en proceso · {stats.statusBreakdown.COMPLETED??0} completadas
            {(stats.statusBreakdown.REJECTED??0)>0?` · ${stats.statusBreakdown.REJECTED} rechazadas`:""}
          </p>}
          {statsError&&<p role="status" className="text-sm text-rec-text-muted">Resumen no disponible. Puedes reintentar desde el listado.</p>}
        </div>
      </div>

      {/* Main two-column layout */}
      <div id="tour-rec-layout" className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_1fr]">
        {/* Left: Request list */}
        <section aria-label="Solicitudes de recuperación" className="min-w-0 rounded-xl border border-rec-border-default bg-rec-bg-elevated">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rec-border-default px-4 py-3">
            <h2 className="font-semibold text-rec-text-primary">Solicitudes</h2>
            <select
              className="rounded-md border px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-[color:var(--rec-primary)]"
              style={{ borderColor: "var(--rec-soft)", background: "var(--rec-soft)" }}
              aria-label="Estado de solicitud"
              value={statusFilter}
              onChange={(e) => {setStatusFilter(e.target.value as RecoveryRequestStatus | "ALL");setSelectedRequestId(null);setActiveTab("info");}}
            >
              <option value="ALL">Todos los estados</option>
              {requestStatusOptions.map((s) => (
                <option key={s} value={s}>
                  {STATUS_OPTION_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="max-h-[calc(100vh-300px)] min-h-48 overflow-y-auto p-2 space-y-1.5">
            {!loading && !pageError && filteredRequests.length === 0 && (
              <div className="py-8 text-center text-rec-text-subtle">
                <p className="text-sm font-semibold">Sin datos</p>
                <p className="text-sm">
                  {statusFilter==="ALL" ? "Sin solicitudes para este grupo o historial." : "Sin solicitudes con este filtro."}
                </p>
              </div>
            )}
            {filteredRequests.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedRequestId(item.id);
                  setActiveTab("info");
                }}
                className={`w-full rounded-lg border px-3 py-3 text-left text-sm transition-all ${
                  selectedRequestId === item.id
                    ? `${STATUS_RING[item.status]} border-2`
                    : "border-rec-border-subtle hover:border-rec-border-default hover:bg-rec-bg-base"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-rec-text-primary">
                      {item.student
                        ? `${item.student.nombres} ${item.student.apellidos}`
                        : `Estudiante ${item.studentId}`}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-rec-text-subtle">
                      {item.subject?.nombre ?? `Materia ${item.subjectId}`} · {item.group?.nombre??"Grupo"}
                    </p>
                  </div>
                  <StatusBadge status={item.status} respondedAt={item.respondedAt} />
                </div>
                {item.currentAssignment===false&&<p className="mt-1 text-xs font-medium text-rec-warning-text">Historial · solo consulta</p>}
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="rounded bg-rec-bg-muted px-1.5 py-0.5 text-xs text-rec-text-muted">
                    {item.type === "RECOVERY" ? "Recuperación" : "Refuerzo"}
                  </span>
                  <span className="text-xs text-rec-text-subtle">{fmtDate(item.requestedAt)}</span>
                </div>
              </button>
            ))}
          </div>
          <RecoveryPagination meta={meta} page={page} onPage={next=>{setPage(next);setSelectedRequestId(null);setActiveTab("info");}} loading={loading} error={pageError} retry={reload}/>
        </section>

        {/* Right: Detail panel */}
        <div id="tour-rec-detalle" className="rounded-xl border border-rec-border-default bg-rec-bg-elevated">
          {!selectedRequest ? (
            <div className="flex h-64 items-center justify-center text-rec-text-subtle">
              <div className="text-center">
                <p className="text-sm font-semibold">Sin solicitud seleccionada</p>
                <p className="text-sm">Selecciona una solicitud para ver el detalle</p>
              </div>
            </div>
          ) : (
            <>
              {/* Detail header */}
              <div className="border-b border-rec-border-default px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-rec-text-primary">
                      {selectedRequest.student
                        ? `${selectedRequest.student.nombres} ${selectedRequest.student.apellidos}`
                        : `Estudiante ${selectedRequest.studentId}`}
                    </h3>
                    <p className="text-sm text-rec-text-subtle">
                      {selectedRequest.subject?.nombre ?? `Materia ${selectedRequest.subjectId}`}
                    </p>
                  </div>
                  <StatusBadge status={selectedRequest.status} respondedAt={selectedRequest.respondedAt} />
                </div>
                {selectedRequest.currentAssignment===false&&<p className="mt-3 rounded-lg border border-rec-warning-border bg-rec-warning-bg p-3 text-sm text-rec-warning-text">Esta solicitud pertenece a una matrícula o asignación que ya no está vigente. Puedes consultar el historial; Secretaría puede orientar su continuidad.</p>}
                {detailError&&<p role="alert" className="mt-3 text-sm text-rec-danger-text">No se pudo cargar el detalle. <button type="button" className="min-h-11 underline" onClick={reloadDetail}>Reintentar detalle</button></p>}
                {/* Tabs */}
                <div className="mt-3 flex gap-1 flex-wrap">
                  {(["info", "activities", "messages"] as DetailTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                        activeTab === tab
                          ? "text-rec-text-on-media shadow-sm"
                          : "border border-rec-border-default text-rec-text-muted hover:bg-rec-bg-base"
                      }`}
                      style={activeTab === tab ? { background: "linear-gradient(135deg, var(--rec-primary-strong), var(--rec-primary))" } : undefined}
                    >
                      {tab === "info"
                        ? "Detalle"
                        : tab === "activities"
                          ? `Actividades${activities.length ? ` (${activities.length})` : ""}`
                          : `Mensajes${messages.length ? ` (${messages.length})` : ""}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tab content */}
              <div className="p-5">
                {/* INFO TAB */}
                {activeTab === "info" && (
                  <div className="space-y-5">
                    <div className="rounded-lg bg-rec-bg-base p-4 text-sm space-y-3">
                      <div className="flex gap-4 flex-wrap">
                        <div>
                          <p className="text-xs text-rec-text-subtle">Tipo</p>
                          <p className="font-medium text-rec-text-primary">
                            {selectedRequest.type === "RECOVERY" ? "Recuperación" : "Refuerzo"}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-rec-text-subtle">Solicitado</p>
                          <p className="font-medium text-rec-text-primary">{fmtDate(selectedRequest.requestedAt)}</p>
                        </div>
                        {selectedRequest.dueDate && (
                          <div>
                            <p className="text-xs text-rec-text-subtle">Fecha límite</p>
                            <p className="font-semibold text-rec-warning-text">{fmtDateTime(selectedRequest.dueDate)}</p>
                          </div>
                        )}
                        {selectedRequest.finalScore != null && (
                          <div className="rounded-lg border border-rec-success-border bg-rec-success-bg px-3 py-2">
                            <p className="text-xs text-rec-success-text">Nota final</p>
                            <p className="text-2xl font-bold text-rec-success-text">{selectedRequest.finalScore}</p>
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-xs text-rec-text-subtle">Motivo del estudiante</p>
                        <p className="mt-0.5 text-rec-text-secondary whitespace-pre-wrap">{selectedRequest.reason}</p>
                      </div>
                      {selectedRequest.teacherComment && (
                        <div className="rounded-lg border-l-4 px-3 py-2" style={{ borderLeftColor: "var(--rec-primary)", background: "var(--rec-soft)" }}>
                          <p className="text-xs font-semibold" style={{ color: "var(--rec-primary-strong)" }}>Tu comentario actual</p>
                          <p className="mt-0.5 text-rec-text-secondary whitespace-pre-wrap">{selectedRequest.teacherComment}</p>
                        </div>
                      )}
                    </div>

                    <form onSubmit={onUpdateRequestStatus} className="space-y-3">
                      <h4 className="font-medium text-rec-text-primary">Actualizar estado</h4>
                      <div className="rounded-lg px-3 py-2 text-xs" style={{ border: "1px solid var(--rec-soft)", background: "var(--rec-soft)", color: "var(--rec-primary-strong)" }}>
                        Flujo recomendado: primero usa <strong>Aceptada</strong> o <strong>Rechazada</strong> al responder la solicitud.
                        Al finalizar, registra la nota y marca <strong>Completada</strong>. La nota determina el resultado según las reglas del colegio.
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => setStatus("APPROVED")} className="rounded-lg px-3 py-1.5 text-xs font-semibold hover:opacity-90" style={{ border: "1px solid var(--rec-soft)", background: "var(--rec-soft)", color: "var(--rec-primary-strong)" }}>Aceptar</button>
                        <button type="button" onClick={() => setStatus("REJECTED")} className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-3 py-1.5 text-xs font-semibold text-rec-danger-text hover:bg-rec-danger-bg-strong">Rechazar</button>
                        <button type="button" onClick={() => setStatus("PENDING")} className="rounded-lg border border-rec-warning-border bg-rec-warning-bg px-3 py-1.5 text-xs font-semibold text-rec-warning-text hover:bg-[var(--rec-bg-subtle)]">Pendiente cierre</button>
                        <button type="button" onClick={() => setStatus("COMPLETED")} className="rounded-lg px-3 py-1.5 text-xs font-semibold hover:opacity-90" style={{ border: "1px solid var(--rec-soft)", background: "var(--rec-soft)", color: "var(--rec-primary-strong)" }}>Completada</button>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-rec-text-muted">Estado</label>
                          <select
                            className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                            style={{ borderColor: "var(--rec-soft)" }}
                            value={status}
                            onChange={(e) => setStatus(e.target.value as RecoveryRequestStatus)}
                          >
                            {requestStatusOptions.map((v) => (
                              <option key={v} value={v}>
                                {STATUS_OPTION_LABELS[v]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-rec-text-muted">Fecha límite</label>
                          <input
                            type="datetime-local"
                            className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                            style={{ borderColor: "var(--rec-soft)" }}
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-rec-text-muted">
                            Nota final{status === "COMPLETED" ? " (requerida)" : " (opcional)"}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10"
                            placeholder="0.0 - 10.0"
                            className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                            style={{ borderColor: "var(--rec-soft)" }}
                            value={finalScore}
                            onChange={(e) => setFinalScore(e.target.value)}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-rec-text-muted">Comentario para el estudiante</label>
                        <textarea
                          className="min-h-20 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                          style={{ borderColor: "var(--rec-soft)" }}
                          placeholder="Escribe un comentario visible para el estudiante"
                          value={teacherComment}
                          onChange={(e) => setTeacherComment(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={disabled}
                          className="rounded-lg px-4 py-2 text-sm font-semibold text-rec-text-on-media shadow-sm hover:opacity-90 disabled:opacity-50"
                          style={{ background: "linear-gradient(135deg, var(--rec-primary-strong), var(--rec-primary))" }}
                        >
                          Guardar cambios
                        </button>
                        <button
                          type="button"
                          onClick={onDeleteRequest}
                          disabled={disabled}
                          className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-4 py-2 text-sm font-semibold text-rec-danger-text hover:bg-rec-danger-bg-strong disabled:opacity-50"
                        >
                          Eliminar solicitud
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* ACTIVITIES TAB */}
                {activeTab === "activities" && (
                  <div className="space-y-4">
                    {detailLoading && <p className="text-sm text-rec-text-subtle">Cargando...</p>}
                    {!detailLoading && !detailError && activities.length === 0 && (
                      <div className="rounded-lg border-2 border-dashed border-rec-border-default p-6 text-center text-rec-text-subtle">
                        <p className="text-sm">Sin actividades asignadas.</p>
                        <p className="text-xs mt-1">Crea la primera actividad para este estudiante.</p>
                      </div>
                    )}
                    <div className="space-y-3">
                      {activities.map((item) => (
                        <ActivityItem
                          key={`${item.id}-${item.status}-${item.score ?? "na"}-${item.hasAttachment ? "1" : "0"}`}
                          item={item}
                          onSave={onUpdateActivityQuick}
                          onUpload={onUploadActivityAttachment}
                          onDelete={onDeleteActivity}
                          pendingFile={pendingAttachments[item.id]}
                          uploading={uploadingIds.includes(item.id)}
                          disabledActions={disabled}
                        />
                      ))}
                    </div>

                    {/* Create activity */}
                    <div className="rounded-lg border border-rec-border-default">
                      <button
                        type="button"
                        onClick={() => setActivityFormOpen((prev) => !prev)}
                        disabled={
                          disabled || activitySaving ||
                          selectedRequest.status === "REJECTED" ||
                          selectedRequest.status === "COMPLETED"
                        }
                        className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-rec-text-secondary hover:bg-rec-bg-base disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span>+ Nueva actividad</span>
                        <span className="text-rec-text-subtle">{activityFormOpen ? "Ocultar" : "Mostrar"}</span>
                      </button>
                      {activityFormOpen && (
                        <form onSubmit={onCreateActivity} className="border-t border-rec-border-default p-4 space-y-3">
                          <fieldset disabled={activitySaving||disabled} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                              <label htmlFor="recovery-activity-title" className="mb-1 block text-xs font-medium text-rec-text-muted">Título *</label>
                              <input
                                className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                                style={{ borderColor: "var(--rec-soft)" }}
                                id="recovery-activity-title"
                                placeholder="Ej: Examen de recuperación Unidad 3"
                                value={activityTitle}
                                onChange={(e) => setActivityTitle(e.target.value)}
                                required
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label htmlFor="recovery-activity-description" className="mb-1 block text-xs font-medium text-rec-text-muted">Descripción *</label>
                              <textarea
                                className="min-h-16 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                                style={{ borderColor: "var(--rec-soft)" }}
                                id="recovery-activity-description"
                                placeholder="Instrucciones detalladas"
                                value={activityDescription}
                                onChange={(e) => setActivityDescription(e.target.value)}
                                required
                              />
                            </div>
                            <div>
                              <label htmlFor="recovery-activity-type" className="mb-1 block text-xs font-medium text-rec-text-muted">Tipo</label>
                              <select
                                className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                                style={{ borderColor: "var(--rec-soft)" }}
                                id="recovery-activity-type"
                                value={activityType}
                                onChange={(e) => setActivityType(e.target.value as RecoveryActivityType)}
                              >
                                {activityTypeOptions.map((v) => (
                                  <option key={v} value={v}>
                                    {ACTIVITY_TYPE_LABELS[v]}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label htmlFor="recovery-activity-due" className="mb-1 block text-xs font-medium text-rec-text-muted">Fecha límite *</label>
                              <input
                                type="datetime-local"
                                className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                                style={{ borderColor: "var(--rec-soft)" }}
                                id="recovery-activity-due"
                                value={activityDueAt}
                                onChange={(e) => setActivityDueAt(e.target.value)}
                                required
                              />
                            </div>
                            <div>
                              <label htmlFor="recovery-activity-start" className="mb-1 block text-xs font-medium text-rec-text-muted">Fecha inicio (opcional)</label>
                              <input
                                type="datetime-local"
                                className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                                style={{ borderColor: "var(--rec-soft)" }}
                                id="recovery-activity-start"
                                value={activityStartAt}
                                onChange={(e) => setActivityStartAt(e.target.value)}
                              />
                            </div>
                            <div>
                              <label htmlFor="recovery-activity-file" className="mb-1 block text-xs font-medium text-rec-text-muted">Adjunto (opcional, máximo 10 MB)</label>
                              <input
                                type="file" id="recovery-activity-file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip"
                                className="w-full rounded-lg border border-rec-border-strong px-3 py-1.5 text-sm"
                                onChange={(e) => setActivityFile(e.target.files?.[0] ?? null)}
                              />
                            </div>
                          </fieldset>
                          <button
                            type="submit" disabled={activitySaving||disabled}
                            className="min-h-11 rounded-lg px-4 py-2 text-sm font-semibold text-rec-text-on-media shadow-sm hover:opacity-90 disabled:opacity-50"
                            style={{ background: "var(--rec-primary)" }}
                          >
                            {activitySaving?"Guardando actividad…":"Crear actividad"}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                )}

                {/* MESSAGES TAB */}
                {activeTab === "messages" && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs text-rec-text-subtle">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full ${isConnected ? "bg-rec-success-text" : "bg-rec-text-subtle"}`}
                      />
                      <span role="status">{isConnected ? "Conectado en tiempo real" : "Sin conexión en tiempo real"}</span>
                      <button type="button" className="ml-auto min-h-11 underline" onClick={reloadDetail}>Actualizar mensajes</button>
                    </div>
                    {detailLoading && <p className="text-sm text-rec-text-subtle">Cargando mensajes...</p>}
                    <div className="max-h-80 overflow-y-auto space-y-2 rounded-lg border border-rec-border-default bg-rec-bg-base p-3">
                      {messages.length === 0 && !detailLoading && !detailError && (
                        <p className="py-4 text-center text-sm text-rec-text-subtle">No hay mensajes en el historial.</p>
                      )}
                      {messages.map((msg) => {
                        const isMe = msg.authorId === Number(user?.id);
                        return (
                          <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                            <div
                              className={`max-w-full sm:max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                                isMe
                                  ? "rounded-br-none text-rec-text-on-media"
                                  : "rounded-bl-none border border-rec-border-default bg-rec-bg-elevated text-rec-text-primary"
                              }`}
                              style={isMe ? { background: "var(--rec-primary)" } : undefined}
                            >
                              {!isMe && (
                                <p className="mb-0.5 text-xs font-semibold text-rec-text-subtle">
                                  {msg.author
                                    ? `${msg.author.nombres} ${msg.author.apellidos}`
                                    : `Usuario ${msg.authorId}`}
                                </p>
                              )}
                              <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                              <p className={`mt-0.5 text-xs ${isMe ? "text-rec-text-on-media/75" : "text-rec-text-subtle"}`}>
                                {fmtDateTime(msg.createdAt)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {!freeMessagingEnabled && (
                      <p role="status" className="rounded-lg border border-rec-border-default p-3 text-sm text-rec-text-muted">
                        Mensajería libre no disponible. Consulta la ruta de convivencia de tu colegio con Secretaría.
                      </p>
                    )}
                    {freeMessagingEnabled && <form onSubmit={onSendMessage} className="flex gap-2">
                      <input
                        className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--rec-primary)]"
                        style={{ borderColor: "var(--rec-soft)" }}
                        aria-label="Mensaje de recuperación"
                        maxLength={2000}
                        placeholder="Escribe un mensaje..."
                        value={messageBody}
                        onChange={(e) => setMessageBody(e.target.value)}
                        disabled={disabled||sending}
                      />
                      <button
                        type="submit"
                        disabled={disabled || !isConnected || sending || !messageBody.trim()}
                        className="rounded-lg px-4 py-2 text-sm font-semibold text-rec-text-on-media shadow-sm hover:opacity-90 disabled:opacity-50"
                        style={{ background: "linear-gradient(135deg, var(--rec-primary-strong), var(--rec-primary))" }}
                      >
                        {sending?"Enviando…":"Enviar"}
                      </button>
                    </form>}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ���� ActivityItem ����������������������������������������������������������������������������������������������������������������������������

function ActivityItem({
  item,
  onSave,
  onUpload,
  onDelete,
  disabledActions,
  pendingFile,
  uploading,
}: {
  item: RecoveryActivity;
  onSave: (activityId: number, status: RecoveryActivityStatus, scoreText: string) => Promise<void>;
  onUpload: (activityId: number, file: File) => Promise<boolean>;
  onDelete: (activityId: number) => Promise<void>;
  disabledActions: boolean;
  pendingFile?:File;
  uploading:boolean;
}) {
  const [status, setStatus] = useState<RecoveryActivityStatus>(item.status);
  const [score, setScore] = useState(item.score != null ? String(item.score) : "");
  const [file, setFile] = useState<File | null>(null);
  const [expanded, setExpanded] = useState(false);
  const fileInput=useRef<HTMLInputElement>(null);

  return (
    <div className="overflow-hidden rounded-lg border border-rec-border-default bg-rec-bg-elevated">
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-rec-bg-base"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-rec-text-primary">{item.title}</p>
            <ActivityBadge status={item.status} />
            <span className="rounded bg-rec-bg-muted px-1.5 py-0.5 text-xs text-rec-text-muted">
              {ACTIVITY_TYPE_LABELS[item.activityType]}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-rec-text-subtle">
            Entrega: {fmtDateTime(item.dueAt)}
            {item.score != null ? ` · Nota: ${item.score}` : ""}
            {item.hasAttachment ? " · Adjunto" : ""}
          </p>
        </div>
        <span className="mt-1 text-xs text-rec-text-subtle">{expanded ? "Ocultar" : "Ver"}</span>
      </button>

      {pendingFile && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 text-sm">
          <span role="status" className="break-all text-rec-text-secondary">Adjunto pendiente: {pendingFile.name}</span>
          <button type="button" disabled={disabledActions||uploading}
            onClick={()=>void onUpload(item.id,pendingFile)}
            className="min-h-11 rounded-lg border px-3 text-rec-text-primary disabled:opacity-50">
            {uploading?"Publicando…":"Reintentar adjunto"}
          </button>
        </div>
      )}
      {expanded && (
        <div className="border-t border-rec-border-default px-4 py-3 space-y-3">
          <p className="text-sm text-rec-text-secondary">{item.description}</p>
          {item.startAt && <p className="text-xs text-rec-text-subtle">Inicio: {fmtDateTime(item.startAt)}</p>}
          {item.hasAttachment && (
            <a
              href={recoveryApi.getActivityAttachmentUrl(item.id)}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-medium text-rec-info-text underline"
            >
              Ver adjunto actual
            </a>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-rec-text-subtle">Estado</label>
              <select
                className="rounded-lg border px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-[color:var(--rec-primary)]"
                style={{ borderColor: "var(--rec-soft)" }}
                value={status}
                onChange={(e) => setStatus(e.target.value as RecoveryActivityStatus)}
              >
                {(["PENDING", "IN_PROGRESS", "SUBMITTED", "EVALUATED"] as RecoveryActivityStatus[]).map((v) => (
                  <option key={v} value={v}>
                    {ACTIVITY_STATUS_LABELS[v]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-rec-text-subtle">
                Nota{status === "EVALUATED" ? " (requerida)" : " (opcional)"}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="10"
                placeholder="0-10"
                className="w-24 rounded-lg border px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-[color:var(--rec-primary)]"
                style={{ borderColor: "var(--rec-soft)" }}
                value={score}
                onChange={(e) => setScore(e.target.value)}
              />
            </div>
            <button
              type="button"
              disabled={disabledActions}
              onClick={() => onSave(item.id, status, score)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rec-text-on-media shadow-sm hover:opacity-90 disabled:opacity-50"
              style={{ background: "var(--rec-primary)" }}
            >
              Guardar
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file" ref={fileInput} aria-label="Archivo para adjuntar" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip" disabled={disabledActions||uploading}
              className="max-w-full text-xs"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              disabled={disabledActions || uploading || !file}
              onClick={() => {
                if (file) { void onUpload(item.id, file).then(ok=>{if(ok){setFile(null);if(fileInput.current)fileInput.current.value="";}}); }
              }}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium text-rec-text-secondary hover:bg-rec-bg-base disabled:opacity-50"
              style={{ borderColor: "var(--rec-soft)" }}
            >
              {uploading?"Publicando…":"Adjuntar archivo"}
            </button>
            <button
              type="button"
              disabled={disabledActions||uploading}
              onClick={() => onDelete(item.id)}
              className="rounded-lg border border-rec-danger-border bg-rec-danger-bg px-3 py-1.5 text-xs font-medium text-rec-danger-text hover:bg-rec-danger-bg-strong disabled:opacity-50"
            >
              Eliminar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

