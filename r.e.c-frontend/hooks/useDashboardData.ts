"use client";

import { useCallback, useSyncExternalStore } from "react";
import { materialsApi } from "@/lib/materialsApi";
import { recoveryApi } from "@/lib/recoveryApi";
import {
  scheduleApi,
  type ScheduleEntry,
  type ScheduleEvent,
} from "@/lib/scheduleApi";
import { useKeyedQuery } from "./useKeyedQuery";

export function useDashboardSummaries(
  role: "teacher" | "student",
  userId: number | null,
) {
  const loadMaterials = useCallback(
    (signal: AbortSignal) => materialsApi.dashboardSummary(signal),
    [],
  );
  const loadRecovery = useCallback(
    (signal: AbortSignal) => recoveryApi.dashboardSummary(signal),
    [],
  );
  const key = userId ? role + ":" + userId : null;
  return {
    materials: useKeyedQuery(key, loadMaterials),
    recovery: useKeyedQuery(key, loadRecovery),
  };
}

// The server snapshot is deliberately empty: SSR must not invent a browser
// clock. Minute-level changes are enough for the dashboard's day and agenda.
function snapshotClock() {
  return Math.floor(Date.now() / 60_000) * 60_000;
}
function subscribeClock(callback: () => void) {
  const timer = setInterval(callback, 60_000);
  window.addEventListener("focus", callback);
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", callback);
  };
}
function serverClock() {
  return null;
}
export function useDashboardClock() {
  return useSyncExternalStore<number | null>(
    subscribeClock,
    snapshotClock,
    serverClock,
  );
}

export function useDashboardSchedule(
  userId: number | null,
  groupIds: number[] | null,
) {
  const groups =
    groupIds === null
      ? null
      : Array.from(new Set(groupIds))
          .sort((a, b) => a - b)
          .join(",");
  const load = useCallback(
    async (signal: AbortSignal) => {
      const ids = groups ? groups.split(",").map(Number) : [];
      const entries: ScheduleEntry[] = [],
        events: ScheduleEvent[] = [];
      const now = Date.now();
      const range = {
        startAt: new Date(now - 60_000).toISOString(),
        endAt: new Date(now + 30 * 86_400_000).toISOString(),
      };
      // Existing schedule APIs are per group; bound fan-out and future dates.
      // A failed group invalidates this section instead of hiding its entries.
      for (let i = 0; i < ids.length; i += 4) {
        if (signal.aborted) throw new DOMException("Aborted", "AbortError");
        const batch = await Promise.all(
          ids.slice(i, i + 4).map(async (id) => {
            const [e, v] = await Promise.all([
              scheduleApi.listEntries(id, signal),
              scheduleApi.listEvents(id, range, signal),
            ]);
            return { e, v };
          }),
        );
        for (const result of batch) {
          entries.push(...result.e);
          events.push(...result.v);
        }
      }
      return { entries, events };
    },
    [groups],
  );
  return useKeyedQuery(userId && groups ? userId + ":" + groups : null, load);
}
