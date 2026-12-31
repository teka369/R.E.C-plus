import api from "@/lib/axios";

export type RecoveryConfig = {
  academicPeriodId?: number | null;
  active: boolean;
  startAt: string | null;
  endAt: string | null;
};

export type RecoveryScheduleMeta = {
  id: number;
  originalName: string;
  mimeType: string;
  uploadedAt: string;
};

export const recoverySettingsApi = {
  async getConfig(signal?: AbortSignal): Promise<RecoveryConfig> {
    const res = await api.get<RecoveryConfig>("/recovery/config", { signal });
    return res.data;
  },

  async setConfig(payload: { startAt: string; endAt: string; expectedAcademicPeriodId?:number }): Promise<RecoveryConfig> {
    const res = await api.post<RecoveryConfig>("/recovery/config", payload);
    return res.data;
  },

  async getScheduleBlob(signal?:AbortSignal): Promise<Blob> {
    const res = await api.get("/recovery/schedule", { responseType: "blob",signal });
    return res.data as Blob;
  },

  async uploadSchedule(file: File): Promise<RecoveryScheduleMeta> {
    const formData = new FormData();
    formData.append("horario", file);
    const res = await api.post<RecoveryScheduleMeta>("/recovery/schedule", formData);
    return res.data;
  },
};
