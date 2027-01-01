"use client";

import React, { useCallback, useMemo, useState } from "react";
import { FiList, FiPieChart } from "react-icons/fi";
import Button from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { useKeyedQuery } from "@/hooks/useKeyedQuery";
import { academicApi } from "@/lib/academicApi";

import { COMPETENCY_ORDER as CAT_KEYS, DEFAULT_COMPETENCY_WEIGHTS as DEFAULT_WEIGHTS, parseCompetencyWeights, type CompetencyWeights } from "@/lib/competencyConfig";

const CAT_LABELS: Record<(typeof CAT_KEYS)[number], string> = {
  COGNITIVE: "Cognitivo",
  PROCEDURAL: "Procedimental",
  ATTITUDINAL: "Actitudinal",
  SELF_EVAL: "Autoevaluación",
  CO_EVAL: "Coevaluación",
};

export default function GradingPolicyConfig() {
  const { user } = useAuth();
  const load = useCallback((signal: AbortSignal) => academicApi.getGradingPolicy(signal), []);
  const policy = useKeyedQuery(user?.id ? String(user.id) : null, load);
  return (
    <div className="sec-card border border-rec-border-default bg-rec-bg-elevated p-5 space-y-5">
      <div>
        <h3 className="text-lg font-semibold text-rec-text-primary">Modelo de Calificación</h3>
        <p className="mt-1 text-sm text-rec-text-muted">
          Define si el colegio usa notas por evaluaciones con pesos libres o por competencias.
        </p>
      </div>
      {policy.error ? (
        <div role="alert" className="space-y-3">
          <p className="text-sm text-rec-danger-text">No se pudo cargar la política de calificación. No puedes editarla hasta recuperar la configuración actual.</p>
          <Button type="button" onClick={policy.reload}>Reintentar política</Button>
        </div>
      ) : policy.data ? (
        <GradingPolicyEditor key={String(user?.id)} policy={policy.data} />
      ) : <p role="status" className="text-sm text-rec-text-muted">Cargando…</p>}
    </div>
  );
}

function GradingPolicyEditor({policy}: {policy: Awaited<ReturnType<typeof academicApi.getGradingPolicy>>}) {
  const initialMode = policy.gradingMode === "COMPETENCY" ? "COMPETENCY" : "SIMPLE";
  const [saving, setSaving] = useState(false);
  const [gradingMode, setGradingMode] = useState<"SIMPLE" | "COMPETENCY">(initialMode);
  const [persistedMode, setPersistedMode] = useState<"SIMPLE" | "COMPETENCY">(initialMode);
  const [storedWeightsInvalid, setStoredWeightsInvalid] = useState(() => !parseCompetencyWeights(policy.competencyWeights));
  const [repairDraft, setRepairDraft] = useState(false);
  const [weights, setWeights] = useState<CompetencyWeights>(() =>
    parseCompetencyWeights(policy.competencyWeights) ??
      Object.fromEntries(CAT_KEYS.map(key => [key, 0])) as CompetencyWeights
  );
  const [flash, setFlash] = useState<{ tone: "ok" | "error"; message: string } | null>(null);

  const total = useMemo(
    () => CAT_KEYS.reduce((s, k) => s + (weights[k] ?? 0), 0),
    [weights],
  );

  const sumOk = parseCompetencyWeights(weights) != null;
  const canEditWeights = !storedWeightsInvalid || repairDraft;

  const setWeight = (key: (typeof CAT_KEYS)[number], raw: number) => {
    setWeights((prev) => {
      const next = { ...prev };
      const othersSum = CAT_KEYS.filter((k) => k !== key).reduce((s, k) => s + prev[k], 0);
      const max = Math.max(0, 100 - othersSum);
      next[key] = Math.max(0, Math.min(Math.round(raw), max));
      return next;
    });
  };

  async function onSave() {
    setSaving(true);
    setFlash(null);
    try {
      if (gradingMode === "COMPETENCY" && (!canEditWeights || !sumOk)) {
        setFlash({ tone: "error", message: "La suma de pesos debe ser exactamente 100%." });
        return;
      }
      await academicApi.updateGradingPolicy({
        gradingMode,
        ...(gradingMode === "COMPETENCY"
          ? {
              competencyWeights: CAT_KEYS.reduce(
                (acc, k) => {
                  acc[k] = weights[k];
                  return acc;
                },
                {} as Record<string, number>,
              ),
            }
          : {}),
      });
      setPersistedMode(gradingMode);
      if (gradingMode === "COMPETENCY") {
        setStoredWeightsInvalid(false);
        setRepairDraft(false);
      }
      setFlash({ tone: "ok", message: "Configuración guardada correctamente." });
    } catch (e: unknown) {
      const msg =
        e && typeof e === "object" && "response" in e
          ? String((e as { response?: { data?: { message?: string } } }).response?.data?.message ?? "")
          : "";
      setFlash({
        tone: "error",
        message: msg || "No se pudo guardar. Intenta de nuevo.",
      });
    } finally {
      setSaving(false);
    }
  }

  const saveDisabled =
    saving || (gradingMode === "COMPETENCY" && (!canEditWeights || !sumOk));

  return (
    <>
      {flash && (
        <p
          role={flash.tone === "ok" ? "status" : "alert"}
          className={`text-sm rounded-lg px-3 py-2 ${
            flash.tone === "ok"
              ? "bg-rec-success-bg text-rec-success-text"
              : "bg-rec-danger-bg text-rec-danger-text"
          }`}
        >
          {flash.message}
        </p>
      )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <button
              type="button"
              aria-pressed={gradingMode === "SIMPLE"}
              disabled={saving}
              onClick={() => setGradingMode("SIMPLE")}
              className={`flex flex-col items-start gap-3 rounded-xl border-2 p-4 text-left transition-colors ${
                gradingMode === "SIMPLE"
                  ? "border-rec-primary bg-rec-bg-base shadow-sm ring-1 ring-rec-primary/30"
                  : "border-rec-border-default bg-rec-bg-base hover:border-rec-border-strong"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-rec-bg-muted text-rec-primary">
                  <FiList className="h-5 w-5" aria-hidden />
                </span>
                {persistedMode === "SIMPLE" && (
                  <span className="rounded-full bg-rec-primary/15 px-2 py-0.5 text-xs font-medium text-rec-primary">
                    Modo actual
                  </span>
                )}
              </div>
              <div>
                <p className="font-medium text-rec-text-primary">Evaluación Simple</p>
                <p className="mt-1 text-sm text-rec-text-secondary">
                  El profesor ingresa evaluaciones libres con pesos individuales. Ideal para colegios con estructura de
                  notas tradicional.
                </p>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={gradingMode === "COMPETENCY"}
              disabled={saving}
              onClick={() => setGradingMode("COMPETENCY")}
              className={`flex flex-col items-start gap-3 rounded-xl border-2 p-4 text-left transition-colors ${
                gradingMode === "COMPETENCY"
                  ? "border-rec-primary bg-rec-bg-base shadow-sm ring-1 ring-rec-primary/30"
                  : "border-rec-border-default bg-rec-bg-base hover:border-rec-border-strong"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-rec-bg-muted text-rec-primary">
                  <FiPieChart className="h-5 w-5" aria-hidden />
                </span>
                {persistedMode === "COMPETENCY" && (
                  <span className="rounded-full bg-rec-primary/15 px-2 py-0.5 text-xs font-medium text-rec-primary">
                    Modo actual
                  </span>
                )}
              </div>
              <div>
                <p className="font-medium text-rec-text-primary">Evaluación por Competencias</p>
                <p className="mt-1 text-sm text-rec-text-secondary">
                  Las notas se organizan por categorías: Cognitivo, Procedimental, Actitudinal, Autoevaluación y
                  Coevaluación.
                </p>
              </div>
            </button>
          </div>

          {gradingMode === "COMPETENCY" && (
            <div className="space-y-4 rounded-xl border border-rec-border-default bg-rec-bg-base p-4">
              <p className="text-sm font-medium text-rec-text-primary">Pesos por competencia (%)</p>
              <p className="text-xs text-rec-text-muted">Ajusta los valores; la suma debe ser 100%.</p>
              {storedWeightsInvalid && (
                <div role="alert" className="rounded-lg bg-rec-warning-bg border border-rec-warning-border p-3 text-sm text-rec-warning-text space-y-2">
                  <p>Los pesos guardados no son válidos. No se usarán para calcular notas por competencias hasta que Secretaría los corrija.</p>
                  {!repairDraft ? (
                    <Button type="button" onClick={() => { setWeights({ ...DEFAULT_WEIGHTS }); setRepairDraft(true); }}>
                      Preparar pesos predeterminados
                    </Button>
                  ) : <p>Estos son pesos de propuesta, no la configuración guardada. Revísalos y guarda para aplicar.</p>}
                </div>
              )}
              {canEditWeights && <>
              <div className="space-y-4">
                {CAT_KEYS.map((key) => (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <label className="text-rec-text-secondary" htmlFor={`w-${key}`}>
                        {CAT_LABELS[key]}
                      </label>
                      <span className="tabular-nums font-medium text-rec-text-primary">{weights[key]}%</span>
                    </div>
                    <input
                      id={`w-${key}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      disabled={saving}
                      value={weights[key]}
                      onChange={(e) => setWeight(key, Number(e.target.value))}
                      className="h-2 w-full cursor-pointer accent-rec-primary"
                    />
                  </div>
                ))}
              </div>
              <p
                className={`text-sm font-semibold tabular-nums ${
                  sumOk ? "text-rec-success-text" : "text-rec-danger-text"
                }`}
              >
                Total: {total}%
                {!sumOk ? " — debe sumar 100%" : ""}
              </p>
              </>}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => void onSave()} disabled={saveDisabled}>
              {saving ? "Guardando…" : "Guardar configuración"}
            </Button>
          </div>
    </>
  );
}
