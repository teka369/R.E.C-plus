"use client";
import axios from "axios";
import type { AxiosError, InternalAxiosRequestConfig } from "axios";
import { API_BASE_URL } from "./constants";
import { getBoundRevision, markSessionChanged, renewAfterUnauthorized } from "./client-session";
import { sameSessionRevision, SESSION_CHANGED_MESSAGE, SESSION_REVISION_HEADER } from "./session-revision";

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

// ── Interceptor de respuesta: refresh silencioso en 401 ──────────────


/**
 * Rutas del BFF proxy que no deben disparar un refresh al recibir 401
 * (son rutas de auth que manejan su propio flujo).
 */
const PUBLIC_API_PATHS = new Set([
  "auth/login", "auth/refresh", "auth/logout",
  "auth/forgot-password", "auth/reset-password", "auth/recover-by-code",
]);

/** Rutas donde no hay sesión esperada: no intentar refresh ni redirigir (evita bucle en /login). */
const PUBLIC_AUTH_PATH_PREFIXES = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/logout",
  "/acceso-secretaria",
] as const;

function isPublicAuthPath(): boolean {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname;
  return PUBLIC_AUTH_PATH_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

function shouldSkipRefresh(config: InternalAxiosRequestConfig | undefined): boolean {
  if (!config?.url) return false;
  return PUBLIC_API_PATHS.has(config.url.replace(/^\/+/, "").split(/[?#]/)[0]);
}

function isNetworkError(error: AxiosError): boolean {
  // Sin respuesta del servidor (timeout, offline, DNS, etc.)
  return !error.response;
}

function postLogoutRedirectPath(): string {
  if (typeof window === "undefined") return "/login";
  const p = window.location.pathname;
  if (
    p.startsWith("/secretaria") ||
    p.startsWith("/super-admin") ||
    p.startsWith("/acceso-secretaria")
  ) {
    return "/acceso-secretaria";
  }
  return "/login";
}

function isProtectedClientPath(): boolean {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname;
  return (
    p.startsWith("/secretaria") ||
    p.startsWith("/docente") ||
    p.startsWith("/estudiante") ||
    p.startsWith("/super-admin") ||
    p.startsWith("/profile") || p.startsWith("/materiales/")
  );
}

function redirectToLogin() {
  // Una página pública no debe ir al login porque un aviso global recibió 401.
  if (!isProtectedClientPath()) return;
  // Do not DELETE cookies on a failed refresh: a different tab may have
  // received a new session. A reauthentication page is explicitly public.
  const target = new URL(postLogoutRedirectPath(), window.location.origin);
  target.searchParams.set("reauth", "1");
  if (window.location.pathname !== target.pathname) {
    // Full navigation is intentional: discard stale protected page state.
    window.location.assign(target.href);
  }
}

// Capture synchronously when the API call is created, not after the cookie
// jar may have changed. The original header survives Axios retry/config merge.
api.interceptors.request.use(config => {
  if (shouldSkipRefresh(config)) return config;
  const expected = config.headers.get(SESSION_REVISION_HEADER);
  const current = getBoundRevision();
  if (!current || (expected !== undefined && expected !== null &&
      !sameSessionRevision(String(expected), current))) {
    throw new axios.CanceledError(SESSION_CHANGED_MESSAGE);
  }
  if (!expected) config.headers.set(SESSION_REVISION_HEADER, current);
  return config;
}, error => { throw error; }, { synchronous: true });

function requestRevision(config?: InternalAxiosRequestConfig): string | null {
  const value = config?.headers.get(SESSION_REVISION_HEADER);
  return typeof value === "string" ? value : null;
}

api.interceptors.response.use(
  (response) => {
    const expected = requestRevision(response.config);
    if (expected && !sameSessionRevision(expected, getBoundRevision())) {
      throw new axios.CanceledError(SESSION_CHANGED_MESSAGE);
    }
    return response;
  },

  async (error: AxiosError) => {
    // Errores de red (timeout, offline): propagar directamente, no intentar refresh
    if (isNetworkError(error)) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retried?: boolean;
    };

    const expected = requestRevision(originalRequest);
    if (expected && error.response?.status === 409 &&
        error.response.data && typeof error.response.data === "object" &&
        "code" in error.response.data && error.response.data.code === "REC_SESSION_CHANGED") {
      markSessionChanged(expected);
      return Promise.reject(error);
    }
    if (expected && !sameSessionRevision(expected, getBoundRevision())) {
      return Promise.reject(new axios.CanceledError(SESSION_CHANGED_MESSAGE));
    }

    // Solo interceptar 401 — cualquier otro código pasa tal cual
    if (error.response?.status !== 401) {
      return Promise.reject(error);
    }

    // Páginas de acceso público: no refresh (fallaría o redirigiría al mismo sitio → bucle)
    if (isPublicAuthPath()) {
      return Promise.reject(error);
    }

    // Evitar loops: no reintentar si la request ya fue reintentada o es una ruta de auth
    if (!originalRequest || !expected || originalRequest._retried || shouldSkipRefresh(originalRequest)) {
      return Promise.reject(error);
    }

    originalRequest._retried = true;

    const renewal = await renewAfterUnauthorized({ ok: false, revision: expected });
    if (renewal !== "ready") {
      if (renewal === "changed") markSessionChanged(expected);
      if (renewal === "expired" && sameSessionRevision(expected, getBoundRevision())) redirectToLogin();
      return Promise.reject(error);
    }

    // El refresh actualizó las cookies httpOnly — el proxy BFF usará el nuevo token
    // automáticamente en la siguiente request, así que simplemente reintentamos.
    return api(originalRequest);
  },
);

export default api;
