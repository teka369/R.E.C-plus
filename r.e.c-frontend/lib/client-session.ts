"use client";

type Role = "SUPER_ADMIN" | "SECRETARIA" | "PROFESOR" | "ESTUDIANTE";

export type SessionState = {
  ok: boolean;
  needsRefresh?: boolean;
  canRefresh?: boolean;
  revision?: string | null;
  role?: Role | null;
  userId?: number | null;
  accessToken?: string;
};

type Renewal = "ready" | "expired" | "unavailable" | "changed";

const SESSION_LOCK = "rec-session-cookie-mutation";
let inFlight: Promise<Renewal> | null = null;
let localQueue: Promise<unknown> = Promise.resolve();

function hasWebLocks() {
  return typeof navigator !== "undefined" && typeof navigator.locks?.request === "function";
}

async function withTimeout<T>(operation: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await operation(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

// The browser cookie jar is shared by same-origin tabs, unlike module state.
// No token is written to browser storage, sent via BroadcastChannel or shared
// between server requests. Legacy browsers still serialize within a tab.
function withSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  if (hasWebLocks()) {
    return withTimeout(signal => navigator.locks.request(SESSION_LOCK, { signal }, operation), 20_000);
  }
  const next = localQueue.then(operation, operation);
  localQueue = next.catch(() => undefined);
  return next;
}

export function persistSession(token: string, refreshToken?: string) {
  return withSessionLock(() => withTimeout(signal => fetch("/api/auth/session", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, refreshToken }),
    signal,
  }), 12_000));
}

export type LogoutResult = "closed" | "local-only" | "changed" | "unavailable";

export async function clearSession(expectedRevision?: string | null): Promise<LogoutResult> {
  try {
    // Capture the displayed login before waiting for a concurrent refresh or
    // login. The BFF compares the stable family, not the rotated version.
    const revision = expectedRevision ?? (await inspect()).revision;
    return await withSessionLock(async () => {
      const response = await withTimeout(signal => fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "same-origin",
        cache: "no-store",
        headers: revision ? { "X-Rec-Session-Revision": revision } : {},
        signal,
      }), 12_000);
      const result = await response.json().catch(() => null);
      if (response.status === 409 && result?.changed) return "changed";
      if (result?.localCleared === true) return response.ok ? "closed" : "local-only";
      return "unavailable";
    });
  } catch {
    return "unavailable";
  }
}

async function inspect(socket = false): Promise<SessionState> {
  const response = await withTimeout(signal => fetch(`/api/auth/session${socket ? "?socket=1" : ""}`, {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  }), 12_000);
  if (!response.ok) throw new Error("No se pudo consultar la sesión");
  return response.json() as Promise<SessionState>;
}

// Revision is a random, non-authenticating cookie; the stable prefix changes
// on login, not refresh. Never replay a request after a different login.
function sameLogin(previous: SessionState, current: SessionState) {
  if (previous.revision && current.revision &&
      previous.revision.split(".")[0] !== current.revision.split(".")[0]) return false;
  if (previous.userId && current.userId && previous.userId !== current.userId) return false;
  return true;
}

async function renew(initial: SessionState, force: boolean): Promise<Renewal> {
  return withSessionLock(async () => {
    const current = await inspect();
    if (!sameLogin(initial, current)) return "changed";
    if (current.ok && (!force || current.revision !== initial.revision)) return "ready";
    if (!current.canRefresh) return "expired";

    const response = await withTimeout(signal => fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal,
    }), 12_000);
    if (response.ok) return "ready";
    // Do not turn rate limiting/backend outage into an involuntary logout.
    if (response.status !== 401) return "unavailable";

    // A non-cooperating or legacy tab could have won the rotation. Its
    // cookies may reach this browser shortly after the rejected response.
    const attempts = hasWebLocks() ? 1 : 4;
    for (let i = 0; i < attempts; i++) {
      if (i) await new Promise(resolve => setTimeout(resolve, 150));
      const latest = await inspect();
      if (!sameLogin(current, latest)) return "changed";
      if (latest.ok && latest.revision !== current.revision) return "ready";
    }
    return "expired";
  });
}

function requestRenewal(initial: SessionState | undefined, force: boolean): Promise<Renewal> {
  if (!inFlight) {
    inFlight = (async () => renew(initial ?? await inspect(), force))().catch(() => "unavailable" as const).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/** Called only after the API rejects an authenticated request. */
export function renewAfterUnauthorized(initial?: SessionState): Promise<Renewal> {
  return requestRenewal(initial, true);
}

/** A read is non-mutating at the BFF; coordinate any necessary login renewal. */
export async function readSession(socket = false): Promise<SessionState> {
  const initial = await inspect(socket);
  if (initial.ok || !initial.needsRefresh) return initial;
  const result = await requestRenewal(initial, false);
  if (result === "unavailable") throw new Error("No se pudo renovar la sesión");
  if (result === "expired") return { ok: false };
  return inspect(socket);
}
