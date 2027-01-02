import api from "@/lib/axios";
import { collectCatalogPages, type CatalogPage } from "@/lib/catalog-pagination";

export type ReportPeriod = { id: number; nombre: string; codigo?: string | null; estado: string; fechaCierre?: string | null };

export type Grade = { id: number; nombre: string; groups?: Group[] };
export type Group = { id: number; nombre: string; gradeId: number; directorId?: number };
export type Subject = { id: number; nombre: string; codigo?: string | null };
export type GroupStudentDTO = {
  id: number;
  nombres: string;
  apellidos: string;
  email: string;
  codigo: string;
  role: string;
};

export type TeacherAssignment = {
  id: number;
  teacherId?: number;
  groupId?: number;
  subjectId?: number;
  curriculumActive?: boolean;
  group: { id: number; nombre: string; gradeId?: number; grade?: { id: number; nombre: string } | null };
  subject: { id: number; nombre: string; codigo?: string | null };
};

export type StudentGroup = {
  id: number;
  studentId: number;
  group: { id: number; nombre: string; grade: { id: number; nombre: string } };
};

export type GroupSubject = { id: number; subject: { id: number; nombre: string; codigo?: string | null } };

export type PromoteGradeMapping = {
  sourceGroupId: number;
  targetGroupId: number;
  repeatStudentIds: number[];
  expectedStudentIds?: number[];
};

export type PromoteGradePayload = {
  sourceGradeId: number;
  targetGradeId: number;
  expectedPeriodId?: number;
  mappings: PromoteGradeMapping[];
};

/** Campos extra en GET /academic/offerings/:offeringId (política institucional). */
export type OfferingGradingPolicyFields = {
  gradingMode: string;
  competencyWeights: Record<string, number>;
};

export type GradingPolicyResponse = {
  gradingMode: string;
  /** May be malformed historical JSON; the editor must validate it before editing. */
  competencyWeights: unknown;
};

export type AcademicEvaluationApi = {
  id: number;
  titulo: string;
  tipo: string;
  orden: number;
  porcentaje: number | null;
  termSlot: number | null;
  competencyCategory: string | null;
};

export type GroupOfferingRow = {
  id: number;
  groupId: number;
  subjectId: number;
  gradingMode?: string;
  competencyWeights?: Record<string, number>;
  subject: { id: number; nombre: string; codigo?: string | null };
  academicEvaluations: AcademicEvaluationApi[];
};

export type CreateEvaluationPayload = {
  titulo: string;
  tipo?: string;
  porcentaje?: number;
  orden?: number;
  competencyCategory?: string;
  termSlot?: number | null;
};

export type PromotionSummary = {
  sourceGroupId: number;
  targetGroupId: number;
  promotedCount: number;
  repeatCount: number;
  beforeCount?: number;
  afterCount?: number;
  sourceGroupName?: string;
  targetGroupName?: string;
  promotedStudentIds?: number[];
  repeatStudentIds?: number[];
};

export type TeacherLoadSummary = {
  teacherId: number;
  teacherName: string;
  assignmentCount: number;
};

async function listCatalog<T extends { id: number }>(path: string, signal?: AbortSignal): Promise<T[]> {
  return collectCatalogPages<T>(async (page, limit) => {
    const response = await api.get<CatalogPage<T>>(path, { params: { page, limit }, signal });
    return response.data;
  }, signal);
}

export const academicApi = {
  async listReportPeriods(signal?: AbortSignal): Promise<ReportPeriod[]> {
    const list = await listCatalog<ReportPeriod>("/academic/periods", signal);
    // Do not retain raw policy snapshots or institutions from the period catalog.
    return list.map(({ id, nombre, codigo, estado, fechaCierre }) => ({ id, nombre, codigo, estado, fechaCierre }));
  },

  // Grados
  async listGrades(signal?: AbortSignal): Promise<Grade[]> {
    return listCatalog<Grade>("/academic/grades", signal);
  },
  async createGrade(nombre: string): Promise<Grade> {
    const res = await api.post<Grade>("/academic/grades", { nombre });
    return res.data;
  },
  async updateGrade(id: number, nombre: string): Promise<Grade> {
    const res = await api.put<Grade>(`/academic/grades/${id}`, { nombre });
    return res.data;
  },
  async deleteGrade(id: number): Promise<{ deleted: true } | Grade> {
    const res = await api.delete(`/academic/grades/${id}`);
    return res.data;
  },

  // Grupos
  async listGroups(signal?: AbortSignal): Promise<(Group & { grade?: Grade })[]> {
    return listCatalog<Group & { grade?: Grade }>("/academic/groups", signal);
  },
  async createGroup(nombre: string, gradeId: number): Promise<Group> {
    const res = await api.post<Group>("/academic/groups", { nombre, gradeId });
    return res.data;
  },
  async updateGroup(id: number, dto: { nombre?: string; gradeId?: number }): Promise<Group> {
    const res = await api.put<Group>(`/academic/groups/${id}`, dto);
    return res.data;
  },
  async deleteGroup(id: number): Promise<{ deleted: true } | Group> {
    const res = await api.delete(`/academic/groups/${id}`);
    return res.data;
  },
  async assignGroupDirector(groupId: number, directorId: number): Promise<Group> {
    const res = await api.put<Group>(`/academic/groups/${groupId}/director`, { directorId });
    return res.data;
  },

  // Materias
  async listSubjects(signal?: AbortSignal): Promise<Subject[]> {
    return listCatalog<Subject>("/academic/subjects", signal);
  },
  async createSubject(nombre: string, codigo?: string): Promise<Subject> {
    const res = await api.post<Subject>("/academic/subjects", { nombre, codigo });
    return res.data;
  },
  async updateSubject(id: number, dto: { nombre?: string; codigo?: string }): Promise<Subject> {
    const res = await api.put<Subject>(`/academic/subjects/${id}`, dto);
    return res.data;
  },
  async deleteSubject(id: number): Promise<{ deleted: true } | Subject> {
    const res = await api.delete(`/academic/subjects/${id}`);
    return res.data;
  },

  async listTeacherAssignments(teacherId: number, signal?:AbortSignal): Promise<TeacherAssignment[]> {
    const res = await api.get<TeacherAssignment[]>(`/academic/teachers/${teacherId}/assignments`,{signal});
    return res.data;
  },
  async getTeacherLoadSummary(limit?: number): Promise<TeacherLoadSummary[]> {
    const res = await api.get<TeacherLoadSummary[]>(`/academic/teachers/load-summary`, {params:limit===undefined?undefined:{limit}});
    return res.data;
  },
  async getStudentGroup(studentId: number, signal?: AbortSignal): Promise<StudentGroup | null> {
    const res = await api.get<StudentGroup | null>(`/academic/students/${studentId}/group`, { signal });
    return res.data;
  },
  async assignStudentToGroup(studentId: number, groupId: number, expectedGroupId?: number | null, expectedPeriodId?: number): Promise<StudentGroup> {
    const res = await api.put<StudentGroup>(`/academic/students/${studentId}/group`, { groupId, expectedGroupId, expectedPeriodId });
    return res.data;
  },
  async deleteStudentGroup(studentId: number, expectedGroupId?: number, expectedPeriodId?: number): Promise<{ deleted: number }> {
    const res = await api.delete(`/academic/students/${studentId}/group`, { params: { expectedGroupId, expectedPeriodId } });
    return res.data;
  },
  async listGroupSubjects(groupId: number, signal?: AbortSignal): Promise<GroupSubject[]> {
    const res = await api.get<GroupSubject[]>(`/academic/groups/${groupId}/subjects`, { signal });
    return res.data;
  },
  async listStudentSubjects(studentId: number, signal?: AbortSignal): Promise<GroupSubject[]> {
    const res = await api.get<GroupSubject[]>(`/academic/students/${studentId}/subjects`,{signal});
    return res.data;
  },
  async assignSubjectToGroup(groupId: number, subjectId: number): Promise<GroupSubject> {
    const res = await api.post<GroupSubject>(`/academic/group-subjects`, { groupId, subjectId });
    return res.data;
  },
  async deleteGroupSubject(id: number): Promise<{ deleted: true } | GroupSubject> {
    const res = await api.delete(`/academic/group-subjects/${id}`);
    return res.data;
  },
  async assignTeacher(teacherId: number, groupId: number, subjectId: number): Promise<{ id: number }> {
    const res = await api.post<{ id: number }>(`/academic/teachers/assign`, { teacherId, groupId, subjectId });
    return res.data;
  },
  async deleteTeacherAssignment(id: number): Promise<{ deleted: true } | { id: number }> {
    const res = await api.delete(`/academic/teachers/assignments/${id}`);
    return res.data;
  },
  async listGroupStudents(groupId: number, signal?: AbortSignal): Promise<GroupStudentDTO[]> {
    const res = await api.get<GroupStudentDTO[]>(`/academic/groups/${groupId}/students`, {signal});
    return res.data;
  },
  async promoteGrade(dto: PromoteGradePayload): Promise<{ summary: PromotionSummary[]; period: {id:number;nombre:string} }> {
    const res = await api.post<{ summary: PromotionSummary[]; period: {id:number;nombre:string} }>(`/academic/promotions/grade`, dto);
    return res.data;
  },
  async promoteGradePreview(dto: PromoteGradePayload): Promise<{ summary: PromotionSummary[]; period: {id:number;nombre:string} }> {
    const res = await api.post<{ summary: PromotionSummary[]; period: {id:number;nombre:string} }>(`/academic/promotions/grade/preview`, dto);
    return res.data;
  },

  async getGradingPolicy(signal?: AbortSignal): Promise<GradingPolicyResponse> {
    const res = await api.get<GradingPolicyResponse>("/academic/grading-policy", { signal });
    return res.data;
  },

  async updateGradingPolicy(payload: {
    gradingMode: string;
    competencyWeights?: Record<string, number>;
  }): Promise<void> {
    await api.put("/academic/grading-policy", payload);
  },

  async listGroupOfferings(groupId: number, periodId?: number, signal?:AbortSignal): Promise<GroupOfferingRow[]> {
    const res = await api.get<GroupOfferingRow[]>(`/academic/groups/${groupId}/offerings`, {
      params: periodId != null ? { periodId } : undefined,
      signal,
    });
    return res.data;
  },

  async getOfferingDetail(offeringId: number): Promise<GroupOfferingRow> {
    const res = await api.get<GroupOfferingRow>(`/academic/offerings/${offeringId}`);
    return res.data;
  },

  async createEvaluation(offeringId: number, payload: CreateEvaluationPayload): Promise<AcademicEvaluationApi> {
    const res = await api.post<AcademicEvaluationApi>(
      `/academic/offerings/${offeringId}/evaluations`,
      payload,
    );
    return res.data;
  },
};