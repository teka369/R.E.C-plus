"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/errors";
import { performanceApi, type GradePerformance, type GradeRankingRow } from "@/lib/performanceApi";

type LeagueResult = {
  key: string;
  stats: GradePerformance | null;
  rows: GradeRankingRow[];
  error: string | null;
};

/** Both requests belong to the same selection. Never render a partial or old
 * selection, even while React is about to clean up a previous effect. */
export function useLeagueReport(actorId: number, groupId: number | null, gradeId: number | null) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<LeagueResult | null>(null);
  const key = actorId && groupId ? `${actorId}:${groupId}:${gradeId ?? ""}:${revision}` : null;

  useEffect(() => {
    if (!key || !groupId) return;
    const controller = new AbortController();
    const { signal } = controller;
    const run = async () => {
      try {
        const [stats, rows] = await Promise.all([
          performanceApi.getByGroup(groupId, signal),
          gradeId ? performanceApi.getGradeRanking(gradeId, signal) : Promise.resolve([]),
        ]);
        if (!signal.aborted) setResult({ key, stats, rows, error: null });
      } catch (cause: unknown) {
        if (signal.aborted) return;
        setResult({ key, stats: null, rows: [], error: getErrorMessage(cause, "No se pudo cargar el reporte de ligas") });
        controller.abort();
      }
    };
    void run();
    return () => controller.abort();
  }, [key, groupId, gradeId]);

  const current = key && result?.key === key ? result : null;
  return {
    stats: current?.stats ?? null,
    ranking: current?.rows.filter(row => row.hasStats) ?? [],
    unrankedCount: current?.rows.filter(row => !row.hasStats).length ?? 0,
    error: current?.error ?? null,
    loading: Boolean(key && !current),
    refresh: () => setRevision(value => value + 1),
  };
}
