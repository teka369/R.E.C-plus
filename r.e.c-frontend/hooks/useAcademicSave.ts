"use client";

import { useRef, useState } from "react";
import { getErrorMessage } from "@/lib/errors";
import { performanceApi, type GroupAcademicOverview, type UpsertStudentAcademicInput } from "@/lib/performanceApi";

type Target = {
  groupId: number;
  studentId: number;
  subjectId: number;
  periodId: number;
  previousVersion?: string;
};

type Receipt = { id: string; updatedAt: string };
type Pending = {
  target: Target;
  receipt?: Receipt;
  phase: "writing" | "reading" | "retry" | "unknown";
};

type Events = {
  onError: (message: string) => void;
  onRead: (data: GroupAcademicOverview, target: Target, confirmed: boolean) => void;
};

export function academicWriteRejected(cause: unknown) {
  const status = (cause as { response?: { status?: number } } | null)?.response?.status;
  return status != null && status >= 400 && status < 500 && status !== 408;
}

// A successful POST returns a receipt, but the overview also supplies evaluation
// IDs and shared template versions needed by the next write. Never replay a save
// to recover those IDs. Keep a synchronous lock even before React re-renders.
export function useAcademicSave({ onRead, onError }: Events) {
  const lock = useRef<Pending | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  function transition(next: Pending | null) {
    lock.current = next;
    setPending(next);
  }

  async function read(target: Target, receipt?: Receipt) {
    transition({ target, receipt, phase: "reading" });
    let data: GroupAcademicOverview;
    try {
      data = await performanceApi.getGroupAcademicOverview(target.groupId);
      if (data.group.id !== target.groupId) throw new Error("Grupo inesperado");
      const entry = data.students.find(row => row.student.id === target.studentId);
      const record = entry?.records.find(row => row.subjectId === target.subjectId);
      const sameContext = data.academicPeriod?.id === target.periodId &&
        entry && data.subjects.some(subject => subject.id === target.subjectId);
      if (receipt && sameContext && (!record || record.id !== receipt.id ||
          Date.parse(record.updatedAt) < Date.parse(receipt.updatedAt))) {
        throw new Error("La lectura todavía no refleja el registro guardado");
      }
    } catch {
      transition({ target, receipt, phase: receipt ? "retry" : "unknown" });
      return;
    }
    transition(null);
    onRead(data, target, !!receipt);
  }

  async function save(target: Target, payload: UpsertStudentAcademicInput) {
    if (lock.current) return;
    transition({ target, phase: "writing" });
    let receipt: Receipt;
    try {
      const record = await performanceApi.upsertStudentAcademic(
        target.groupId, target.studentId, target.subjectId, payload,
      );
      receipt = { id: record.id, updatedAt: record.updatedAt };
    } catch (cause) {
      if (academicWriteRejected(cause)) {
        transition(null);
        onError(getErrorMessage(cause, "Revisa los datos antes de volver a guardar."));
      } else {
        // A lost response is not evidence that the server rolled back.
        transition({ target, phase: "unknown" });
      }
      return;
    }
    await read(target, receipt);
  }

  function retryRead() {
    const active = lock.current;
    if (active?.phase === "retry" || active?.phase === "unknown") {
      void read(active.target, active.receipt);
    }
  }

  return { pending, save, retryRead };
}
