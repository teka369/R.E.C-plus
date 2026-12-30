"use client";
import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import { usersApi } from "@/lib/usersApi";
import { usePathname } from "next/navigation";
import { readSession, persistSession, clearSession, bindLogin, watchSessionChanges, type LogoutResult } from "@/lib/client-session";

type Role = "SUPER_ADMIN" | "SECRETARIA" | "PROFESOR" | "ESTUDIANTE";
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

/** Usuario tal como viene de `POST /auth/login` (nombres/apellidos, sin `name`). */
export type LoginApiUser = {
  id: string;
  email: string;
  role: Role;
  nombres?: string;
  apellidos?: string;
  mustChangePassword?: boolean;
};

function toAuthUser(u: AuthUser | LoginApiUser): AuthUser {
  const raw = u as AuthUser & LoginApiUser;
  const nameFromParts = [raw.nombres, raw.apellidos].filter(Boolean).join(" ").trim();
  const name = (typeof raw.name === "string" && raw.name.trim() !== "" ? raw.name : nameFromParts) || "";
  return {
    id: String(raw.id),
    email: raw.email ?? "",
    name,
    role: raw.role,
  };
}

type AuthContextType = {
  user: AuthUser | null;
  token: string | null;
  login: (user: AuthUser | LoginApiUser, token: string, refreshToken?: string) => Promise<void>;
  logout: () => void;
  reauthAfterPasswordChange: () => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const pathname = usePathname();
  const protectedPath = ["/secretaria", "/docente", "/estudiante", "/super-admin", "/profile", "/materiales", "/logout"]
    .some(prefix => pathname === prefix || pathname.startsWith(prefix + "/"));
  const loginStarted = useRef(false);
  const revision = useRef<string | null>(null);
  const logoutStarted = useRef(false);
  const logoutInFlight = useRef(false);
  const logoutTarget = useRef("/login");
  const [logoutStatus, setLogoutStatus] = useState<"pending" | LogoutResult | null>(null);

  // Hidratar estado de autenticación desde cookies (httpOnly) en el servidor
  useEffect(() => {
    let mounted = true;
    if (new URLSearchParams(window.location.search).get("reauth") === "1" &&
        ["/login", "/acceso-secretaria"].includes(window.location.pathname)) {
      queueMicrotask(() => { if (mounted) setHydrated(true); });
      return () => { mounted = false; };
    }
    readSession()
      .then((data) => {
        if (!mounted || logoutStarted.current || loginStarted.current) return;
        if (data?.ok && data.revision) {
          revision.current = data.revision ?? null;
          setToken((prev) => prev ?? "cookie");
          if (data?.userId && data?.role) {
            setUser((prev) => {
              if (prev) return prev;
              return {
                id: String(data.userId),
                role: data.role as Role,
                name: "",
                email: "",
              };
            });
          }
        } else {
          setUser(null);
          setToken(null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setHydrated(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => watchSessionChanges(() => {
    if (logoutStarted.current) return;
    logoutStarted.current = true;
    setUser(null);
    setToken(null);
    setLogoutStatus("changed");
  }), []);

  // Completar datos del usuario (name/email) tras hidratar sesión
  useEffect(() => {
    let abort = false;
    (async () => {
      if (!user || !token) return;
      const needsProfile = !user.name || !user.email;
      if (!needsProfile) return;
      try {
        const dto = await usersApi.me();
        if (abort) return;
        const name = [dto.nombres, dto.apellidos].filter(Boolean).join(" ").trim();
        const email = dto.email || user.email || "";
        setUser((prev) => (prev ? { ...prev, name, email } : prev));
      } catch {
        // Ignorar errores de perfil para no romper navegación
      }
    })();
    return () => {
      abort = true;
    };
  }, [user, token]);

  const login = async (u: AuthUser | LoginApiUser, t: string, refreshToken?: string) => {
    // Primero las cookies httpOnly: si setUser/setToken van antes, el effect de perfil
    // puede llamar a /api/rec antes de que exista rec_token → 401 → refresh → redirect.
    loginStarted.current = true;
    const res = await persistSession(t, refreshToken);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { message?: string } | null;
      throw new Error(
        typeof data?.message === "string" ? data.message : "No se pudo establecer la sesión",
      );
    }
    if (logoutStarted.current) return;
    revision.current = res.headers.get("X-Rec-Session-Revision");
    if (!revision.current) throw new Error("No se pudo identificar la nueva sesión");
    bindLogin(revision.current);
    setHydrated(true);
    setUser(toAuthUser(u));
    setToken(t);
  };

  const startLogout = useCallback((passwordChanged: boolean) => {
    if (logoutInFlight.current) return;
    if (!logoutStarted.current) {
      const path = window.location.pathname;
      logoutTarget.current =
        user?.role === "SECRETARIA" || user?.role === "SUPER_ADMIN" ||
        path.startsWith("/secretaria") || path.startsWith("/super-admin")
          ? "/acceso-secretaria" : "/login";
      if (passwordChanged) logoutTarget.current += "?reauth=1&passwordChanged=1";
    }
    logoutStarted.current = true;
    logoutInFlight.current = true;
    setUser(null);
    setToken(null);
    setLogoutStatus("pending");
    // Remove the protected UI immediately, then report the outcome honestly.
    // Do not navigate back to a still-authenticated dashboard on network error.
    clearSession(revision.current).then((result) => {
      if (result === "closed") {
        window.location.replace(logoutTarget.current);
      } else {
        setLogoutStatus(result);
      }
    }).finally(() => {
      logoutInFlight.current = false;
    });
  }, [user?.role]);

  const logout = useCallback(() => startLogout(false), [startLogout]);
  const reauthAfterPasswordChange = useCallback(() => startLogout(true), [startLogout]);
  const value: AuthContextType = { user, token, login, logout, reauthAfterPasswordChange };

  return (
    <AuthContext.Provider value={value}>
      {logoutStatus ? (
        <main className="flex min-h-dvh items-center justify-center bg-rec-bg-base p-4">
          <section aria-labelledby="logout-title" className="w-full max-w-md rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-6 shadow-sm">
            <h1 id="logout-title" className="text-xl font-bold text-rec-text-primary">
              {logoutStatus === "pending" ? "Cerrando sesión…" :
                logoutStatus === "local-only" ? "Sesión cerrada en este navegador" :
                logoutStatus === "changed" ? "La sesión cambió en otra pestaña" : "No se pudo cerrar la sesión"}
            </h1>
            <p className="mt-3 text-sm text-rec-text-secondary" role={logoutStatus === "pending" ? "status" : "alert"}>
              {logoutStatus === "pending" ? "Un momento, estamos cerrando tu sesión de forma segura." :
                logoutStatus === "local-only" ? "El acceso local se eliminó, pero el servidor no confirmó la revocación. Si sospechas que tus credenciales están expuestas, contacta a tu institución." :
                logoutStatus === "changed" ? "No se cerró la nueva sesión. Puedes volver al inicio para comprobar la cuenta activa." :
                "No pudimos confirmar que se eliminaron tus credenciales. Reintenta antes de dejar este dispositivo."}
            </p>
            {logoutStatus !== "pending" && (
              <button type="button" onClick={logoutStatus === "unavailable" ? logout :
                () => window.location.replace(logoutStatus === "changed" ? "/" : logoutTarget.current)}
                className="rec-btn-primary mt-5 min-h-11 w-full rounded-lg px-4 py-2 text-sm font-semibold">
                {logoutStatus === "unavailable" ? "Reintentar cierre de sesión" : "Continuar"}
              </button>
            )}
          </section>
        </main>
      ) : protectedPath && (!hydrated || !token) ? (
        <main className="flex min-h-dvh items-center justify-center bg-rec-bg-base p-4">
          <section className="w-full max-w-md rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-6">
            <h1 className="text-xl font-bold text-rec-text-primary" role="status">
              {hydrated ? "No hay una sesión activa" : "Comprobando tu sesión…"}
            </h1>
            {hydrated && (
              <a className="rec-btn-primary mt-5 inline-flex min-h-11 items-center rounded-lg px-4"
                href={pathname.startsWith("/secretaria") || pathname.startsWith("/super-admin")
                  ? "/acceso-secretaria?reauth=1" : "/login?reauth=1"}>
                Volver a ingresar
              </a>
            )}
          </section>
        </main>
      ) : children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuthContext must be used within AuthProvider");
  return ctx;
}