"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { io, type Socket } from "socket.io-client";
import { useAuth } from "@/hooks/useAuth";
import { readSession, renewAfterUnauthorized, type SessionState } from "@/lib/client-session";

type SocketContextValue = {
  socket: Socket | null;
  isConnected: boolean;
  joinRecovery: (requestId: number) => void;
  leaveRecovery: (requestId: number) => void;
};

const SocketContext = createContext<SocketContextValue | undefined>(undefined);

/**
 * URL base HTTP(S) para socket.io (mismo host que la API). No usar ws:// ni wss:// aquí.
 * NEXT_PUBLIC_* se inyecta en build; el fallback a window solo aplica en el navegador.
 */
function resolveSocketBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ?? "";
  if (raw.length > 0 && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, "");
  }
  // En Vercel el origen de la página no sirve Socket.IO. Solo el fallback local.
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    return window.location.origin;
  }
  return "";
}

function sameSocketLogin(initial: SessionState, current: SessionState) {
  return initial.userId === current.userId &&
    (initial.revision?.split(".")[0] ?? null) === (current.revision?.split(".")[0] ?? null);
}

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    let cancelled = false;
    let socket: Socket | null = null;

    const socketBaseUrl = resolveSocketBaseUrl();
    if (!token || !socketBaseUrl) return;

    let initialSession: SessionState | undefined;
    let lastSession: SessionState | undefined;
    let attemptedRecovery = false;

    const s = io(`${socketBaseUrl}/app`, {
      autoConnect: false,
      transports: ["websocket", "polling"],
      withCredentials: true,
      // Read current browser cookies at every connection, never send JWT in
      // the URL, and never reconnect this provider under another login.
      auth: (callback) => {
        void readSession(true).then(current => {
          if (cancelled || !current.ok || !current.accessToken ||
              (initialSession && !sameSocketLogin(initialSession, current))) {
            callback({});
            return;
          }
          initialSession ??= current;
          lastSession = current;
          callback({ token: current.accessToken });
        }).catch(() => callback({}));
      },
    });

    socket = s;
    socketRef.current = s;
    s.on("connect", () => {
      attemptedRecovery = false;
      setIsConnected(true);
    });
    s.on("disconnect", reason => {
      setIsConnected(false);
      if (!cancelled && reason === "io server disconnect") {
        // Socket.IO does not reconnect a server-disconnected namespace.
        // Re-read the cookie (which may already have been renewed).
        s.connect();
      }
    });
    s.on("connect_error", error => {
      setIsConnected(false);
      if (cancelled || attemptedRecovery ||
          error.message !== "REC_AUTH_REJECTED" || !lastSession) return;
      attemptedRecovery = true;
      const rejected = lastSession;
      void renewAfterUnauthorized(rejected).then(result => {
        if (!cancelled && result === "ready") s.connect();
      });
    });
    // Keep mounting state outside the synchronous effect body.
    queueMicrotask(() => {
      if (cancelled) return;
      setSocket(s);
      s.connect();
    });

    return () => {
      cancelled = true;
      if (socket) {
        socket.removeAllListeners();
        socket.disconnect();
      }
      socketRef.current = null;
      setSocket(null);
      setIsConnected(false);
    };
  }, [token]);

  const joinRecovery = useCallback((requestId: number) => {
    if (!requestId || !socketRef.current?.connected) return;
    socketRef.current.emit("joinRecovery", { requestId });
  }, []);

  const leaveRecovery = useCallback((requestId: number) => {
    if (!requestId || !socketRef.current?.connected) return;
    socketRef.current.emit("leaveRecovery", { requestId });
  }, []);

  const value: SocketContextValue = {
    socket,
    isConnected,
    joinRecovery,
    leaveRecovery,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocketContext() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocketContext must be used within SocketProvider");
  return ctx;
}
