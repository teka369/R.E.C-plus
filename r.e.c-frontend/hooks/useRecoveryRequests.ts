"use client";

import { useCallback, useEffect, useState } from "react";
import {
  recoveryApi,
  type RecoveryRequestStatus,
  type RecoveryRequestPage,
  type RecoveryActivity,
  type RecoveryMessage,
} from "@/lib/recoveryApi";

type Result<T> =
  | { key: string; data: T; error: false }
  | { key: string; data: null; error: true };
const EMPTY_REQUESTS: RecoveryRequestPage["data"] = [];
const EMPTY_ACTIVITIES: RecoveryActivity[] = [];
const EMPTY_MESSAGES: RecoveryMessage[] = [];

/** Key every asynchronous result to its identity/filter/page. Old responses
 * cannot become the contents of a different student's or group's panel. */
export function useRecoveryQuery<T>(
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

export function useRecoveryRequests(
  role: "student" | "teacher",
  userId: number | null,
  groupId: number | null = null,
) {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatus] = useState<RecoveryRequestStatus | "ALL">(
    "ALL",
  );
  const status = statusFilter === "ALL" ? undefined : statusFilter;
  const scope = userId ? `${role}:${userId}:${groupId ?? "all"}` : null;
  const loadPage = useCallback(
    (signal: AbortSignal) => {
      const options = { page, limit: 20, status, signal };
      return role === "student"
        ? recoveryApi.listMyRequestPage(options)
        : groupId
          ? recoveryApi.listGroupRequestPage(groupId, options)
          : recoveryApi.listAssignedRequestPage(options);
    },
    [role, groupId, page, status],
  );
  const list = useRecoveryQuery(
    scope ? `${scope}:${page}:${statusFilter}` : null,
    loadPage,
  );
  const loadStats = useCallback(
    async (signal: AbortSignal) => {
      if (role === "student")
        return recoveryApi.statsByStudent(userId!, signal);
      return groupId
        ? recoveryApi.statsByGroup(groupId, signal)
        : recoveryApi.statsAssigned(signal);
    },
    [role, userId, groupId],
  );
  const overview = useRecoveryQuery(scope, loadStats);
  const { reload: reloadList } = list;
  const { reload: reloadOverview } = overview;
  const reload = useCallback(() => {
    reloadList();
    reloadOverview();
  }, [reloadList, reloadOverview]);
  const setStatusFilter = useCallback((next: RecoveryRequestStatus | "ALL") => {
    setPage(1);
    setStatus(next);
  }, []);
  return {
    requests: list.data?.data ?? EMPTY_REQUESTS,
    meta: list.data?.meta ?? null,
    page,
    setPage,
    statusFilter,
    setStatusFilter,
    loading: list.loading,
    error: list.error,
    reload,
    stats: overview.data,
    statsError: overview.error,
  };
}

export function useRecoveryDetail(requestId: number | null) {
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [activities, messages] = await Promise.all([
        recoveryApi.listActivities(requestId!, signal),
        recoveryApi.listMessages(requestId!, signal),
      ]);
      return { activities, messages };
    },
    [requestId],
  );
  const result = useRecoveryQuery(requestId ? String(requestId) : null, load);
  return {
    activities: result.data?.activities ?? EMPTY_ACTIVITIES,
    initialMessages: result.data?.messages ?? EMPTY_MESSAGES,
    detailLoading: result.loading,
    detailError: result.error,
    reloadDetail: result.reload,
  };
}
