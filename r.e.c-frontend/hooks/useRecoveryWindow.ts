"use client";

import { useEffect, useState } from "react";
import { recoverySettingsApi, type RecoveryConfig } from "@/lib/recoverySettingsApi";

/** UI guidance only: server remains authoritative for every write. */
export function useRecoveryWindow() {
  const [result, setResult] = useState<{ attempt: number; config: RecoveryConfig | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const abort = new AbortController();
    recoverySettingsApi.getConfig(abort.signal).then(config => {
      if (!abort.signal.aborted) setResult({ attempt, config });
    }).catch(() => {
      if (!abort.signal.aborted) setResult({ attempt, config: null });
    });
    return () => abort.abort();
  }, [attempt]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const periodLoading = result?.attempt !== attempt;
  const config = !periodLoading ? result?.config ?? null : null;
  const periodError = !periodLoading && !config;
  const periodStartAt = config?.startAt ?? null;
  const periodEndAt = config?.endAt ?? null;
  const periodActive = !!(periodStartAt && periodEndAt &&
    nowMs >= Date.parse(periodStartAt) && nowMs <= Date.parse(periodEndAt));

  return { config, periodLoading, periodError, periodActive, periodEndAt, nowMs, retryPeriod: () => setAttempt(n => n + 1) };
}
