"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getErrorMessage } from "@/lib/errors";
import { materialsApi, type StudyListPage, type StudyMaterial } from "@/lib/materialsApi";

type Filters = {
  query: string;
  typeFilter: StudyMaterial["type"] | "ALL";
  visibilityFilter: StudyMaterial["visibility"] | "ALL";
  subjectFilter: number | "ALL";
  selectedGroupId: number | "";
  page: number;
  pageSize: number;
};
const defaults: Filters = {
  query: "", typeFilter: "ALL", visibilityFilter: "ALL",
  subjectFilter: "ALL", selectedGroupId: "", page: 1, pageSize: 12,
};
const types = ["ALL", "PDF", "VIDEO", "LINK", "DOC", "OTHER"] as const;
const visibilities = ["ALL", "GROUP", "GRADE"] as const;
function positive(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n <= 2_147_483_647 ? n : undefined;
}
function parseFilters(params: URLSearchParams, storageKey: string, mine: boolean): Filters {
  let raw: Record<string, unknown> = {};
  if (params.size) raw = Object.fromEntries(params);
  else {
    try { raw = JSON.parse(localStorage.getItem(storageKey) ?? "{}") ?? {}; } catch { /* unavailable */ }
  }
  return {
    query: typeof raw.q === "string" ? raw.q.slice(0, 120) : "",
    typeFilter: types.includes(raw.type as Filters["typeFilter"]) ? raw.type as Filters["typeFilter"] : "ALL",
    visibilityFilter: visibilities.includes(raw.vis as Filters["visibilityFilter"]) ? raw.vis as Filters["visibilityFilter"] : "ALL",
    subjectFilter: positive(raw.subject ?? raw.materia) ?? "ALL",
    selectedGroupId: mine ? positive(raw.group) ?? "" : "",
    page: Math.min(100_000, positive(raw.page) ?? 1),
    pageSize: [6, 12, 24].includes(Number(raw.psize)) ? Number(raw.psize) : 12,
  };
}
function toParams(f: Filters) {
  const p = new URLSearchParams();
  if (f.query.trim()) p.set("q", f.query.trim());
  if (f.typeFilter !== "ALL") p.set("type", f.typeFilter);
  if (f.visibilityFilter !== "ALL") p.set("vis", f.visibilityFilter);
  if (f.subjectFilter !== "ALL") p.set("subject", String(f.subjectFilter));
  if (f.selectedGroupId !== "") p.set("group", String(f.selectedGroupId));
  if (f.page > 1) p.set("page", String(f.page));
  if (f.pageSize !== 12) p.set("psize", String(f.pageSize));
  return p;
}
type Result = { key: string; page?: StudyListPage; error?: string; noGroup?: boolean };

export function useStudyMaterialListing(mine: boolean, userId: string) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // Protected pages mount only after authentication. Do not retain filters
  // (especially search text) from a different user in a shared browser.
  const storageKey = `rec-materials-${mine ? "teacher" : "student"}-${userId}`;
  const [filters, setFilters] = useState(() => parseFilters(new URLSearchParams(params.toString()), storageKey, mine));
  const [generation, setGeneration] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${toParams(filters)}:${generation}`;
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    const next = toParams(filters);
    try { localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(next))); } catch { /* unavailable */ }
    if (next.toString() !== params.toString()) {
      router.replace(`${pathname}${next.size ? "?" + next.toString() : ""}`, { scroll: false });
    }
  }, [filters, params, pathname, router, storageKey]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await materialsApi.listStudyPage({
          page: filters.page, limit: filters.pageSize,
          ...(mine ? { mine: true } : {}),
          ...(filters.query.trim() ? { q: filters.query.trim() } : {}),
          ...(filters.typeFilter !== "ALL" ? { type: filters.typeFilter } : {}),
          ...(filters.visibilityFilter !== "ALL" ? { visibility: filters.visibilityFilter } : {}),
          ...(filters.subjectFilter !== "ALL" ? { subjectId: filters.subjectFilter } : {}),
          ...(filters.selectedGroupId !== "" ? { groupId: filters.selectedGroupId } : {}),
        }, controller.signal);
        if (controller.signal.aborted) return;
        // Deleting the last row on a page (or a stale shared URL) should open
        // the last real page, not imply the catalog is empty.
        const last = Math.max(1, data.meta.totalPages);
        if (filters.page > last) {
          setFilters(prev => ({ ...prev, page: last }));
          return;
        }
        setResult({ key, page: data });
      } catch (cause) {
        if (controller.signal.aborted) return;
        const error = getErrorMessage(cause, "No se pudieron cargar los materiales.");
        setResult({ key, error, noGroup: !mine && /sin grupo asignado/i.test(error) });
      }
    }, filters.query.trim() ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, key, mine]);

  const update = <K extends keyof Filters>(field: K, value: Filters[K]) => {
    setFilters(prev => ({ ...prev, [field]: value, ...(field !== "page" ? { page: 1 } : {}) }));
  };
  const activeFiltersCount = Number(!!filters.query.trim()) + Number(filters.typeFilter !== "ALL") +
    Number(filters.visibilityFilter !== "ALL") + Number(filters.subjectFilter !== "ALL") +
    Number(filters.selectedGroupId !== "") + Number(filters.pageSize !== 12);
  return {
    ...filters, rows: current?.page?.data ?? [], studentGroup: result?.page?.studentGroup ?? null,
    loading: !current, error: current?.error, noGroup: current?.noGroup,
    totalFiltered: current?.page?.meta.total ?? 0,
    totalPages: Math.max(1, current?.page?.meta.totalPages ?? 0),
    activeFiltersCount, hasActiveFilters: activeFiltersCount > 0,
    setQuery: (v: string) => update("query", v.slice(0, 120)),
    setTypeFilter: (v: Filters["typeFilter"]) => update("typeFilter", v),
    setVisibilityFilter: (v: Filters["visibilityFilter"]) => update("visibilityFilter", v),
    setSubjectFilter: (v: Filters["subjectFilter"]) => update("subjectFilter", v),
    setSelectedGroupId: (v: Filters["selectedGroupId"]) => update("selectedGroupId", v),
    setPageSize: (v: number) => update("pageSize", v),
    setPage: (fn: number | ((prev: number) => number)) => setFilters(prev => ({
      ...prev, page: typeof fn === "function" ? fn(prev.page) : fn,
    })),
    handleResetFilters: () => setFilters(defaults),
    reload: () => setGeneration(g => g + 1),
  };
}
