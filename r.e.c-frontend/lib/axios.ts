"use client";
import axios from "axios";
import type { AxiosError, InternalAxiosRequestConfig } from "axios";
import { API_BASE_URL } from "./constants";
import { renewAfterUnauthorized } from "./client-session";

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

// ── Interceptor de respuesta: refresh silencioso en 401 ──────────────


/**
 * Rutas del BFF proxy que no deben disparar un refresh al recibir 401
 * (son rutas de auth que manejan su propio flujo).
 */
const SKIP_REFRESH_PATHS = ["auth/login", "auth/refresh", "auth/logout"];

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
  return SKIP_REFRESH_PATHS.some((p) => config.url!.includes(p));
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
    p.startsWith("/profile")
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

api.interceptors.response.use(
  // Respuestas exitosas pasan sin cambios
  (response) => response,

  async (error: AxiosError) => {
    // Errores de red (timeout, offline): propagar directamente, no intentar refresh
    if (isNetworkError(error)) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retried?: boolean;
    };

    // Solo interceptar 401 — cualquier otro código pasa tal cual
    if (error.response?.status !== 401) {
      return Promise.reject(error);
    }

    // Páginas de acceso público: no refresh (fallaría o redirigiría al mismo sitio → bucle)
    if (isPublicAuthPath()) {
      return Promise.reject(error);
    }

    // Evitar loops: no reintentar si la request ya fue reintentada o es una ruta de auth
    if (originalRequest._retried || shouldSkipRefresh(originalRequest)) {
      return Promise.reject(error);
    }

    originalRequest._retried = true;

    const renewal = await renewAfterUnauthorized();
    if (renewal !== "ready") {
      if (renewal === "expired") redirectToLogin();
      return Promise.reject(error);
    }

    // El refresh actualizó las cookies httpOnly — el proxy BFF usará el nuevo token
    // automáticamente en la siguiente request, así que simplemente reintentamos.
    return api(originalRequest);
  },
);

export default api;
