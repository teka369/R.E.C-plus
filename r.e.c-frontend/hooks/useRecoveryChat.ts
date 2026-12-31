"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSocket } from "@/hooks/useSocket";
import type { RecoveryMessage } from "@/lib/recoveryApi";

type SendPayload = { body: string; requestId: number };

export function useRecoveryChat(
  requestId: number | null,
  initialMessages: RecoveryMessage[],
) {
  const { socket, isConnected, joinRecovery, leaveRecovery } = useSocket();
  const [live, setLive] = useState<Record<number, RecoveryMessage[]>>({});
  const pending = useRef(new Set<number>());
  const [sendingIds, setSendingIds] = useState<number[]>([]);
  const receive = useCallback((message: RecoveryMessage) => {
    setLive((prev) => {
      const known = prev[message.requestId] ?? [];
      if (known.some((m) => m.id === message.id)) return prev;
      return { ...prev, [message.requestId]: [...known, message] };
    });
  }, []);

  const messages = useMemo(() => {
    if (!requestId) return [];
    const byId = new Map<number, RecoveryMessage>();
    for (const m of [...initialMessages, ...(live[requestId] ?? [])])
      if (m.requestId === requestId) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => a.id - b.id);
  }, [requestId, initialMessages, live]);

  useEffect(() => {
    if (!requestId || !socket || !isConnected) return;
    const onMessage = (incoming: RecoveryMessage) => {
      if (incoming.requestId === requestId) receive(incoming);
    };
    socket.on("recovery:newMessage", onMessage);
    joinRecovery(requestId);
    return () => {
      socket.off("recovery:newMessage", onMessage);
      leaveRecovery(requestId);
    };
  }, [requestId, socket, isConnected, joinRecovery, leaveRecovery, receive]);

  const sendMessage = useCallback(
    async (body: string) => {
      const trimmed = body.trim();
      if (!requestId || !trimmed) throw new Error("Escribe un mensaje.");
      if (!socket?.connected)
        throw new Error(
          "Sin conexión en tiempo real. Tu mensaje sigue en el campo de texto.",
        );
      if (pending.current.has(requestId))
        throw new Error("Ya hay un mensaje pendiente de confirmación.");
      pending.current.add(requestId);
      setSendingIds((ids) => [...ids, requestId]);
      try {
        let reply: unknown;
        try {
          reply = await socket
            .timeout(8000)
            .emitWithAck("sendRecoveryMessage", {
              body: trimmed,
              requestId,
            } satisfies SendPayload);
        } catch {
          throw new Error(
            "No se confirmó el envío. Actualiza los mensajes antes de reintentar.",
          );
        }
        if (
          reply &&
          typeof reply === "object" &&
          "error" in reply &&
          typeof reply.error === "string"
        )
          throw new Error(reply.error);
        if (
          !reply ||
          typeof reply !== "object" ||
          !("id" in reply) ||
          typeof reply.id !== "number" ||
          !("requestId" in reply) ||
          reply.requestId !== requestId
        )
          throw new Error(
            "No se confirmó el envío. Actualiza los mensajes antes de reintentar.",
          );
        receive(reply as RecoveryMessage);
      } finally {
        pending.current.delete(requestId);
        setSendingIds((ids) => ids.filter((id) => id !== requestId));
      }
    },
    [requestId, socket, receive],
  );

  return {
    messages,
    sendMessage,
    isConnected,
    sending: requestId !== null && sendingIds.includes(requestId),
  };
}
