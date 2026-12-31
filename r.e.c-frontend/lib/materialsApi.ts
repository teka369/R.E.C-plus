import api from "@/lib/axios";
import { API_BASE_URL } from "@/lib/constants";

export type StudyMaterial = {
  id: number;
  subjectId: number;
  groupId: number;
  teacherId: number;
  title: string;
  description?: string | null;
  type: "PDF" | "VIDEO" | "LINK" | "DOC" | "OTHER";
  resourceUrl?: string | null;
  imageUrl?: string | null;
  filePath?: string | null;
  visibility: "GROUP" | "GRADE";
  views?: number;
  downloads?: number;
  createdAt?: string;
  updatedAt?: string;
  subject?: { id: number; nombre: string };
  group?: { id: number; nombre: string; grade: { id: number; nombre: string } };
};

export type StudyListQuery = {
  page?: number;
  limit?: number;
  q?: string;
  mine?: true;
  type?: StudyMaterial["type"];
  visibility?: StudyMaterial["visibility"];
  subjectId?: number;
  groupId?: number;
};

export type StudyListPage = {
  data: StudyMaterial[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  studentGroup?: { groupId: number; gradeId: number; label: string; subjects: { id: number; nombre: string }[] };
};

export type UploadStudyFileResult = {
  filePath: string;
  uploadToken: string;
  originalName: string;
  mimeType: string;
  size: number;
};

export type CreateStudyMaterialInput = {
  subjectId: number;
  groupId: number;
  title: string;
  description?: string;
  type: StudyMaterial["type"];
  resourceUrl?: string;
  imageUrl?: string;
  filePath?: string;
  uploadToken?: string;
  visibility: StudyMaterial["visibility"];
};

export type UpdateStudyMaterialInput = {
  title?: string;
  description?: string;
  type?: StudyMaterial["type"];
  resourceUrl?: string;
  imageUrl?: string;
  filePath?: string;
  uploadToken?: string;
  visibility?: StudyMaterial["visibility"];
};

export type Syllabus = {
  id: number;
  subjectId: number;
  groupId: number;
  teacherId: number;
  title: string;
  period?: string | null;
  subjectName?: string | null;
  groupName?: string | null;
  academicPeriodId?: number | null;
  academicOfferingId?: number | null;
  status?: "BORRADOR" | "ACTIVO" | "ARCHIVADO";
  duration?: string | null;
  content?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateSyllabusInput = {
  subjectId: number;
  groupId: number;
  title: string;
  status?: "BORRADOR" | "ACTIVO" | "ARCHIVADO";
  duration?: string;
  content?: string;
};

export type UpdateSyllabusInput = Partial<CreateSyllabusInput> & {
  title?: string;
  status?: "BORRADOR" | "ACTIVO" | "ARCHIVADO";
  duration?: string;
  content?: string;
};

export type GroupInfo = {
  groupId: number;
  summary: string | null;
  highlights: string[];
  metrics: Record<string, number | string>;
  links: string[];
};

export type UpdateGroupInfoInput = Partial<Omit<GroupInfo, "groupId">>;

export type LeagueGroup = { groupId: number; nombre: string; info: GroupInfo };

export type MaterialsDashboardSummary = {
  materialsTotal: number;
  syllabiTotal: number;
  bySubject: { subjectId: number; materials: number; syllabi: number }[];
  studentGroup: { groupId: number; gradeId: number; groupName: string; gradeName: string; label: string; subjects: { id: number; nombre: string }[] } | null;
};

export const materialsApi = {
  async dashboardSummary(signal?: AbortSignal): Promise<MaterialsDashboardSummary> {
    return (await api.get<MaterialsDashboardSummary>("/materials/dashboard-summary", {signal})).data;
  },
  getStudyFileUrl(id: number): string {
    return `${API_BASE_URL}/materials/study/${id}/file`;
  },

  async uploadStudyFile(file: File, groupId: number, subjectId: number): Promise<UploadStudyFileResult> {
    const formData = new FormData();
    formData.append("archivo", file);
    formData.append("groupId", String(groupId));
    formData.append("subjectId", String(subjectId));
    const res = await api.post<UploadStudyFileResult>("/materials/study/upload", formData);
    return res.data;
  },

  async listStudyPage(params: StudyListQuery, signal?: AbortSignal): Promise<StudyListPage> {
    const res = await api.get<StudyListPage>("/materials/study", { params, signal });
    return res.data;
  },
  // Legacy dashboard callers; migrate their counts to a scoped summary separately.
  async listStudy(): Promise<StudyMaterial[]> {
    return (await materialsApi.listStudyPage({})).data;
  },
  async getStudy(id: number): Promise<StudyMaterial> {
    const res = await api.get<StudyMaterial>(`/materials/study/${id}`);
    return res.data;
  },
  async trackStudyView(id: number): Promise<{ id: number; views: number; downloads: number }> {
    const res = await api.post<{ id: number; views: number; downloads: number }>(`/materials/study/${id}/view`);
    return res.data;
  },
  async trackStudyDownload(id: number): Promise<{ id: number; views: number; downloads: number }> {
    const res = await api.post<{ id: number; views: number; downloads: number }>(`/materials/study/${id}/download`);
    return res.data;
  },
  async createStudy(payload: CreateStudyMaterialInput): Promise<StudyMaterial> {
    const res = await api.post<StudyMaterial>("/materials/study", payload);
    return res.data;
  },
  async updateStudy(id: number, payload: UpdateStudyMaterialInput): Promise<StudyMaterial> {
    const res = await api.put<StudyMaterial>(`/materials/study/${id}`, payload);
    return res.data;
  },
  async deleteStudy(id: number): Promise<{ deleted: true }> {
    const res = await api.delete<{ deleted: true }>(`/materials/study/${id}`);
    return res.data;
  },

  async listSyllabi(signal?: AbortSignal): Promise<Syllabus[]> {
    const res = await api.get<Syllabus[]>("/materials/syllabi", { signal });
    return res.data;
  },
  async studentSyllabiOverview(signal?: AbortSignal): Promise<{ studentGroup: MaterialsDashboardSummary["studentGroup"]; syllabi: Syllabus[] }> {
    const res = await api.get<{ studentGroup: MaterialsDashboardSummary["studentGroup"]; syllabi: Syllabus[] }>("/materials/syllabi/student-overview", { signal });
    return res.data;
  },
  async getSyllabus(id: number, signal?: AbortSignal): Promise<Syllabus> {
    const res = await api.get<Syllabus>(`/materials/syllabi/${id}`, { signal });
    return res.data;
  },
  async createSyllabus(payload: CreateSyllabusInput): Promise<Syllabus> {
    const res = await api.post<Syllabus>("/materials/syllabi", payload);
    return res.data;
  },
  async updateSyllabus(id: number, payload: UpdateSyllabusInput): Promise<Syllabus> {
    const res = await api.put<Syllabus>(`/materials/syllabi/${id}`, payload);
    return res.data;
  },
  async deleteSyllabus(id: number): Promise<{ deleted: true; archived: true }> {
    const res = await api.delete<{ deleted: true; archived: true }>(`/materials/syllabi/${id}`);
    return res.data;
  },

  async getGroupInfo(groupId: number): Promise<GroupInfo> {
    const res = await api.get<GroupInfo>(`/materials/groups/${groupId}/info`);
    return res.data;
  },
  async updateGroupInfo(groupId: number, payload: UpdateGroupInfoInput): Promise<GroupInfo> {
    const res = await api.put<GroupInfo>(`/materials/groups/${groupId}/info`, payload);
    return res.data;
  },
  async listLeaguesByGrade(gradeId: number): Promise<LeagueGroup[]> {
    const res = await api.get<LeagueGroup[]>(`/materials/grades/${gradeId}/leagues`);
    return res.data;
  },
};
