"use client";

import { useCallback, useEffect, useState } from "react";

type Result<T> =
  | { key: string; data: T; error: false }
  | { key: string; data: null; error: true };
/** Key every asynchronous result to its identity/filter/page. Old responses
 * cannot become the contents of a different student's or group's panel. */
export function useKeyedQuery<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const queryKey = key === null ? null : `${key}:${revision}`;
  useEffect(() => {
    if (queryKey === null) return;
    const controller = new AbortController();
    void load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setResult({ key: queryKey, data, error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult({ key: queryKey, data: null, error: true });
      });
    return () => controller.abort();
  }, [queryKey, load]);
  const current = queryKey !== null && result?.key === queryKey ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? false,
    loading: queryKey !== null && !current,
    reload: useCallback(() => setRevision((n) => n + 1), []),
  };
}
