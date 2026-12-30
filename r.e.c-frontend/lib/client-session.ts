"use client";

import { sameSessionRevision, sessionRevision, SESSION_REVISION_HEADER } from "./session-revision";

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
let inFlight: { revision: string | null; promise: Promise<Renewal> } | null = null;
let boundRevision: string | null | undefined;
let initialRead: Promise<SessionState> | null = null;
const changeListeners = new Set<() => void>();
const CHANNEL = "rec-login-changed";
const SIGNAL_KEY = "rec-login-change-signal";

export function getBoundRevision() { return boundRevision ?? null; }

export function markSessionChanged(expected: string | null) {
  // A response from a previous login in this tab must not close its successor.
  if (!sameSessionRevision(expected, boundRevision)) return;
  boundRevision = null;
  for (const listener of changeListeners) listener();
}

export function watchSessionChanges(listener: () => void) {
  changeListeners.add(listener);
  const receive = (value: unknown) => {
    if (typeof value !== "string" || !boundRevision) return;
    if (value.startsWith("closed:")) {
      if (sameSessionRevision(value.slice(7), boundRevision)) markSessionChanged(boundRevision);
    } else if (sessionRevision(value) && !sameSessionRevision(value, boundRevision)) {
      markSessionChanged(boundRevision);
    }
  };
  // localStorage carries only a non-authenticating revision (not a JWT);
  // storage events provide a fallback in browsers without BroadcastChannel.
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = event => receive(event.data);
  } catch { /* storage fallback */ }
  const storage = (event: StorageEvent) => {
    if (event.key === SIGNAL_KEY) receive(event.newValue);
  };
  window.addEventListener("storage", storage);
  return () => {
    channel?.close();
    window.removeEventListener("storage", storage);
    changeListeners.delete(listener);
  };
}

function announceSession(message: string) {
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch { /* storage fallback */ }
  try {
    localStorage.setItem(SIGNAL_KEY, message);
    localStorage.removeItem(SIGNAL_KEY);
  } catch { /* private browsing */ }
}

export function bindLogin(revision: string | null) {
  boundRevision = sessionRevision(revision);
  if (boundRevision) announceSession(boundRevision);
}

function updateRevision(revision: string | null | undefined) {
  if (revision && sameSessionRevision(revision, boundRevision)) boundRevision = revision;
}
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
    const revision = expectedRevision === undefined ? (await inspect()).revision : expectedRevision;
    if (!revision) return "changed";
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
      if (result?.localCleared === true) {
        if (sameSessionRevision(revision, boundRevision)) boundRevision = null;
        announceSession(`closed:${revision}`);
        return response.ok ? "closed" : "local-only";
      }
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
  if ((previous.revision || current.revision) &&
      !sameSessionRevision(previous.revision, current.revision)) return false;
  if (previous.userId && current.userId && previous.userId !== current.userId) return false;
  return true;
}

async function renew(initial: SessionState, force: boolean): Promise<Renewal> {
  return withSessionLock(async () => {
    const current = await inspect();
    if (!sameLogin(initial, current)) return "changed";
    if (current.ok && (!force || current.revision !== initial.revision)) {
      updateRevision(current.revision);
      return "ready";
    }
    if (!current.canRefresh) return "expired";

    const response = await withTimeout(signal => fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: current.revision ? { [SESSION_REVISION_HEADER]: current.revision } : {},
      signal,
    }), 12_000);
    if (response.ok) {
      updateRevision(response.headers.get(SESSION_REVISION_HEADER));
      return "ready";
    }
    if (response.status === 409) return "changed";
    // Do not turn rate limiting/backend outage into an involuntary logout.
    if (response.status !== 401) return "unavailable";

    // A non-cooperating or legacy tab could have won the rotation. Its
    // cookies may reach this browser shortly after the rejected response.
    const attempts = hasWebLocks() ? 1 : 4;
    for (let i = 0; i < attempts; i++) {
      if (i) await new Promise(resolve => setTimeout(resolve, 150));
      const latest = await inspect();
      if (!sameLogin(current, latest)) return "changed";
      if (latest.ok && latest.revision !== current.revision) {
        updateRevision(latest.revision);
        return "ready";
      }
    }
    return "expired";
  });
}

function requestRenewal(initial: SessionState, force: boolean): Promise<Renewal> {
  const revision = initial.revision ?? null;
  if (inFlight) {
    if (revision === inFlight.revision || sameSessionRevision(revision, inFlight.revision)) {
      return inFlight.promise;
    }
    return Promise.resolve("changed");
  }
  const promise = renew(initial, force).catch(() => "unavailable" as const).finally(() => {
    inFlight = null;
  });
  inFlight = { revision, promise };
  return promise;
}

/** The rejected request must provide its original browser login reference. */
export function renewAfterUnauthorized(initial: SessionState): Promise<Renewal> {
  if (!sameSessionRevision(initial.revision, boundRevision)) return Promise.resolve("changed");
  return requestRenewal(initial, true);
}

async function readUnbound(socket = false, expected?: string): Promise<SessionState> {
  const initial = await inspect(socket);
  if (expected && !sameSessionRevision(expected, initial.revision)) {
    markSessionChanged(expected);
    return { ok: false };
  }
  if (initial.ok || !initial.needsRefresh) return initial;
  const result = await requestRenewal(initial, false);
  if (result === "unavailable") throw new Error("No se pudo renovar la sesión");
  if (result === "expired" || result === "changed") return { ok: false };
  const latest = await inspect(socket);
  if (initial.revision && !sameLogin(initial, latest)) return { ok: false };
  return latest;
}

/** One shared hydration for provider and early API requests. No per-request GET. */
export function initializeSession(): Promise<SessionState> {
  if (!initialRead) {
    initialRead = readUnbound().then(data => {
      if (boundRevision === undefined) boundRevision = data.ok ? sessionRevision(data.revision) : null;
      if (data.ok && !sameSessionRevision(data.revision, boundRevision)) return { ok: false };
      return data;
    }).catch(error => {
      initialRead = null;
      throw error;
    });
  }
  return initialRead;
}

export async function revisionForRequest(): Promise<string | null> {
  if (boundRevision === undefined) await initializeSession();
  return getBoundRevision();
}

/** A socket must not attach to a different login even on its first connection. */
export async function readSession(socket = false): Promise<SessionState> {
  if (!socket) return initializeSession();
  const expected = await revisionForRequest();
  if (!expected) return { ok: false };
  const data = await readUnbound(true, expected);
  if (data.ok && !sameSessionRevision(expected, data.revision)) {
    markSessionChanged(expected);
    return { ok: false };
  }
  return data;
}
