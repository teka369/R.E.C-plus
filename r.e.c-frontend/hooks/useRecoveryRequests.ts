"use client";

import { useCallback, useState } from "react";
import {
  recoveryApi,
  type RecoveryRequestStatus,
  type RecoveryRequestPage,
  type RecoveryActivity,
  type RecoveryMessage,
} from "@/lib/recoveryApi";

import { useKeyedQuery as useRecoveryQuery } from "./useKeyedQuery";
export { useKeyedQuery as useRecoveryQuery } from "./useKeyedQuery";

const EMPTY_REQUESTS: RecoveryRequestPage["data"] = [];
const EMPTY_ACTIVITIES: RecoveryActivity[] = [];
const EMPTY_MESSAGES: RecoveryMessage[] = [];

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
