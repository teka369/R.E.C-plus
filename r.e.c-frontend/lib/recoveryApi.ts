import api from "@/lib/axios";
import { API_BASE_URL } from "@/lib/constants";

export type RecoveryRequestType = "RECOVERY" | "REINFORCEMENT";
export type RecoveryRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
export type RecoveryActivityType = "HOMEWORK" | "EXAM" | "PROJECT" | "PRACTICE";
export type RecoveryActivityStatus = "PENDING" | "IN_PROGRESS" | "SUBMITTED" | "EVALUATED";

export type RecoveryRequest = {
  id: number;
  studentId: number;
  teacherId: number;
  groupId: number;
  subjectId: number;
  type: RecoveryRequestType;
  status: RecoveryRequestStatus;
  reason: string;
  teacherComment?: string | null;
  dueDate?: string | null;
  finalScore?: number | null;
  requestedAt: string;
  currentAssignment?: boolean;
  respondedAt?: string | null;
  student?: { id: number; nombres: string; apellidos: string; email?: string };
  teacher?: { id: number; nombres: string; apellidos: string; email?: string };
  subject?: { id: number; nombre: string };
  group?: { id: number; nombre: string };
};

export type RecoveryActivity = {
  id: number;
  requestId: number;
  teacherId: number;
  title: string;
  description: string;
  activityType: RecoveryActivityType;
  status: RecoveryActivityStatus;
  startAt?: string | null;
  dueAt: string;
  score?: number | null;
  attachmentUrl?: string | null;
  hasAttachment?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type RecoveryMessage = {
  id: number;
  requestId: number;
  authorId: number;
  body: string;
  createdAt: string;
  author?: { id: number; nombres: string; apellidos: string; role: "SECRETARIA" | "PROFESOR" | "ESTUDIANTE" };
};

export type CreateRecoveryRequestInput = {
  subjectId: number;
  type: RecoveryRequestType;
  reason: string;
};

export type UpdateRecoveryRequestStatusInput = {
  status: RecoveryRequestStatus;
  teacherComment?: string;
  dueDate?: string;
  finalScore?: number;
};

export type CreateRecoveryActivityInput = {
  title: string;
  description: string;
  activityType: RecoveryActivityType;
  startAt?: string;
  dueAt: string;
  attachmentUrl?: string;
};

export type UpdateRecoveryActivityInput = {
  status?: RecoveryActivityStatus;
  score?: number;
  dueAt?: string;
  attachmentUrl?: string;
};

export type CreateRecoveryMessageInput = {
  body: string;
};

export type RecoveryGroupStats = {
  groupId: number;
  total: number;
  statusBreakdown: Record<string, number>;
  approvalRate: number;
};

export type RecoveryStudentStats = {
  studentId: number;
  total: number;
  statusBreakdown: Record<string, number>;
  avgFinalScore: number | null;
};

export type RecoveryRequestPageOptions = { page: number; limit: number; status?: RecoveryRequestStatus; signal?: AbortSignal };

export type RecoveryRequestPage = {
  data: RecoveryRequest[];
  meta: { total: number; page: number; limit: number; totalPages: number };
};

export type RecoveryDashboardSummary = {
  history: Omit<RecoveryGroupStats, "groupId">;
  currentPending: number;
  historicalPending: number;
  pendingPreview: { id: number; groupName: string; subjectName: string; studentName: string | null; requestedAt: string; dueDate: string | null }[];
  window: { academicPeriodId: number | null; active: boolean; startAt: string | null; endAt: string | null };
};

export type PendingBand = "BEFORE" | "WITHIN" | "AFTER";
export type PendingSearch = {
  page: number;
  limit: number;
  type?: RecoveryRequestType;
  band?: PendingBand;
  q?: string;
};

type PersonName = { nombres: string; apellidos: string };

export type PendingRequest = Pick<RecoveryRequest, "id" | "type" | "requestedAt" | "reason"> & {
  band: PendingBand | "UNKNOWN";
  currentAssignment: boolean;
  student: PersonName;
  teacher: PersonName;
  group: { nombre: string; grade: { nombre: string } };
  subject: { nombre: string };
};

export type PendingInbox = {
  checkedAt: string;
  period: { id: number; nombre: string; fechaInicio: string; fechaFin: string } | null;
  meta: RecoveryRequestPage["meta"];
  data: PendingRequest[];
};

export const recoveryApi = {
  async searchPending(query: PendingSearch, signal?: AbortSignal): Promise<PendingInbox> {
    const res = await api.post<PendingInbox>("/recovery/requests/pending/search", query, { signal });
    return res.data;
  },
  async dashboardSummary(signal?: AbortSignal): Promise<RecoveryDashboardSummary> {
    return (await api.get<RecoveryDashboardSummary>("/recovery/dashboard-summary", {signal})).data;
  },
  async listGroupRequestPage(groupId: number, options: RecoveryRequestPageOptions): Promise<RecoveryRequestPage> {
    const { page, limit, status, signal } = options;
    const res = await api.get<RecoveryRequestPage>(`/recovery/groups/${groupId}/requests`, { params: { page, limit, status }, signal });
    return res.data;
  },
  async listMyRequestPage(options: RecoveryRequestPageOptions): Promise<RecoveryRequestPage> {
    const {page,limit,status,signal}=options;
    return (await api.get<RecoveryRequestPage>('/recovery/requests/my',{params:{page,limit,status},signal})).data;
  },
  async listAssignedRequestPage(options: RecoveryRequestPageOptions): Promise<RecoveryRequestPage> {
    const {page,limit,status,signal}=options;
    return (await api.get<RecoveryRequestPage>('/recovery/requests/assigned',{params:{page,limit,status},signal})).data;
  },
  async statsAssigned(signal?:AbortSignal): Promise<Omit<RecoveryGroupStats,'groupId'>> {
    return (await api.get<Omit<RecoveryGroupStats,'groupId'>>('/recovery/stats/assigned',{signal})).data;
  },
  async createRequest(payload: CreateRecoveryRequestInput): Promise<RecoveryRequest> {
    const res = await api.post<RecoveryRequest>("/recovery/requests", payload);
    return res.data;
  },
  async listMyRequests(): Promise<RecoveryRequest[]> {
    const res = await api.get<{ data: RecoveryRequest[]; meta: unknown }>("/recovery/requests/my");
    return res.data.data;
  },
  async listGroupRequests(groupId: number): Promise<RecoveryRequest[]> {
    const res = await api.get<{ data: RecoveryRequest[]; meta: unknown }>(`/recovery/groups/${groupId}/requests`);
    return res.data.data;
  },
  async updateRequestStatus(id: number, payload: UpdateRecoveryRequestStatusInput): Promise<RecoveryRequest> {
    const res = await api.patch<RecoveryRequest>(`/recovery/requests/${id}/status`, payload);
    return res.data;
  },
  async deleteRequest(id: number): Promise<{ id: number; deleted: boolean }> {
    const res = await api.delete<{ id: number; deleted: boolean }>(`/recovery/requests/${id}`);
    return res.data;
  },
  async listActivities(requestId: number, signal?:AbortSignal): Promise<RecoveryActivity[]> {
    const res = await api.get<RecoveryActivity[]>(`/recovery/requests/${requestId}/activities`,{signal});
    return res.data;
  },
  async createActivity(requestId: number, payload: CreateRecoveryActivityInput): Promise<RecoveryActivity> {
    const res = await api.post<RecoveryActivity>(`/recovery/requests/${requestId}/activities`, payload);
    return res.data;
  },
  async updateActivity(id: number, payload: UpdateRecoveryActivityInput): Promise<RecoveryActivity> {
    const res = await api.patch<RecoveryActivity>(`/recovery/activities/${id}`, payload);
    return res.data;
  },
  async deleteActivity(id: number): Promise<{ id: number; deleted: boolean }> {
    const res = await api.delete<{ id: number; deleted: boolean }>(`/recovery/activities/${id}`);
    return res.data;
  },
  async uploadActivityAttachment(activityId: number, file: File): Promise<{ activityId: number; originalName: string; mimeType: string; uploadedAt: string }> {
    const formData = new FormData();
    formData.append("archivo", file);
    const res = await api.post<{ activityId: number; originalName: string; mimeType: string; uploadedAt: string }>(
      `/recovery/activities/${activityId}/attachment`,
      formData,
    );
    return res.data;
  },
  async getActivityAttachmentBlob(activityId: number): Promise<Blob> {
    const res = await api.get(`/recovery/activities/${activityId}/attachment`, {
      responseType: "blob",
    });
    return res.data as Blob;
  },
  getActivityAttachmentUrl(activityId: number): string {
    return `${API_BASE_URL}/recovery/activities/${activityId}/attachment`;
  },
  async listMessages(requestId: number, signal?:AbortSignal): Promise<RecoveryMessage[]> {
    const res = await api.get<RecoveryMessage[]>(`/recovery/requests/${requestId}/messages`,{signal});
    return res.data;
  },
  async createMessage(requestId: number, payload: CreateRecoveryMessageInput): Promise<RecoveryMessage> {
    const res = await api.post<RecoveryMessage>(`/recovery/requests/${requestId}/messages`, payload);
    return res.data;
  },
  async statsByGroup(groupId: number,signal?:AbortSignal): Promise<RecoveryGroupStats> {
    const res = await api.get<RecoveryGroupStats>(`/recovery/stats/groups/${groupId}`,{signal});
    return res.data;
  },
  async statsByStudent(studentId: number,signal?:AbortSignal): Promise<RecoveryStudentStats> {
    const res = await api.get<RecoveryStudentStats>(`/recovery/stats/students/${studentId}`,{signal});
    return res.data;
  },
  async getPendingCount(signal?: AbortSignal): Promise<{ pending: number }> {
    const res = await api.get<{ pending: number }>("/recovery/pending-count", { signal });
    return res.data;
  },
};
