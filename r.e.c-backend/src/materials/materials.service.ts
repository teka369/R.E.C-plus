import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  AcademicPeriodStatus,
  MaterialType,
  Prisma,
  SyllabusStatus,
  Visibility,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppGatewayService } from '../gateway/app-gateway.service';
import { ListStudyMaterialsDto } from './dto/list-study-materials.dto';
import { CreateStudyMaterialDto } from './dto/create-study-material.dto';
import { UpdateStudyMaterialDto } from './dto/update-study-material.dto';
import { CreateSyllabusDto } from './dto/create-syllabus.dto';
import { UpdateSyllabusDto } from './dto/update-syllabus.dto';
import { UpdateGroupInfoDto } from './dto/update-group-info.dto';
import { UserRole } from '../users/dto/user-role.enum';
import {
  paginateParams,
  buildPaginatedResult,
} from '../common/dto/pagination.dto';

import { Actor } from '../common/tenant';
import {
  currentEnrollment,
  currentGroupRecipients,
} from '../common/current-enrollment';
import { readTeacherCurriculum } from '../common/teacher-curriculum';
import {
  publicationTenantIdentity,
  publicationTenantScope,
} from '../common/publication-tenant-scope';
import {
  lockAcademicStaff,
  uniqueActivePeriod,
} from '../common/academic-offering-write';
import { TenantScopedService } from '../common/tenant-scoped.service';
import { FirebaseAdminService } from '../services/firebase-admin.service';
import { validateMimeByMagic } from '../common/utils/mime-validator';
import {
  isServerIssuedStudyPath,
  signStudyUpload,
  verifyStudyUpload,
} from './upload-token.util';

/** Numeric metrics include zero; preserve nonnumeric historical text. */
function groupInfoMetrics(rows: { etiqueta: string; valor: string }[]) {
  return Object.fromEntries(
    rows.map(({ etiqueta, valor }) => {
      const number = Number(valor);
      return [
        etiqueta,
        valor.trim() !== '' && Number.isFinite(number) ? number : valor,
      ];
    }),
  );
}

const syllabusPeriodInclude = {
  group: {
    select: { id: true, nombre: true, gradeId: true, institutionId: true },
  },
  teacher: { select: { institutionId: true } },
  subject: { select: { nombre: true } },
  academicPeriod: { select: { id: true, nombre: true, institutionId: true } },
  academicOffering: {
    select: {
      groupId: true,
      subjectId: true,
      academicPeriod: {
        select: { id: true, nombre: true, institutionId: true },
      },
    },
  },
} satisfies Prisma.SyllabusInclude;
type SyllabusWithPeriod = Prisma.SyllabusGetPayload<{
  include: typeof syllabusPeriodInclude;
}>;

/** Only report a persisted, coherent period. Older rows can have the offering
 * link alone; never infer the current period for an historical syllabus. */
function syllabusView(row: SyllabusWithPeriod, detail = false) {
  const { academicPeriod, academicOffering, group, subject } = row;
  const direct =
    academicPeriod?.institutionId === group?.institutionId
      ? academicPeriod
      : null;
  const fromOffering =
    academicOffering &&
    academicOffering.groupId === row.groupId &&
    academicOffering.subjectId === row.subjectId &&
    academicOffering.academicPeriod.institutionId === group?.institutionId
      ? academicOffering.academicPeriod
      : null;
  const inconsistent = Boolean(
    (row.academicPeriodId != null && !direct) ||
    (row.academicOfferingId != null && !fromOffering) ||
    (direct && fromOffering && direct.id !== fromOffering.id),
  );
  const resolved = inconsistent ? null : (direct ?? fromOffering);
  return {
    id: row.id,
    subjectId: row.subjectId,
    groupId: row.groupId,
    teacherId: row.teacherId,
    academicOfferingId: row.academicOfferingId,
    academicPeriodId: row.academicPeriodId,
    title: row.title,
    status: row.status,
    duration: row.duration,
    content: row.content,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    period: resolved?.nombre ?? null,
    groupName: group?.nombre ?? null,
    subjectName: subject?.nombre ?? null,
    ...(detail ? { group } : {}),
  };
}

@Injectable()
export class MaterialsService extends TenantScopedService {
  private readonly logger = new Logger(MaterialsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly appGatewayService: AppGatewayService,
    private readonly firebaseAdmin: FirebaseAdminService,
  ) {
    super();
  }

  private readonly uploadsRoot = path.join(process.cwd(), 'uploads');

  private async notify(
    userId: number,
    title: string,
    body: string,
    type:
      | 'GENERAL'
      | 'MATERIAL'
      | 'PERFORMANCE'
      | 'SCHEDULE'
      | 'MESSAGE'
      | 'FEEDBACK',
  ) {
    try {
      const n = await this.prisma.notification.create({
        data: { userId, title, body, type },
      });
      void this.appGatewayService.emitToUser(userId, 'notification:new', n);
      const tokens = await this.prisma.pushToken.findMany({
        where: { userId },
        select: { token: true },
      });
      if (tokens.length > 0) {
        await this.firebaseAdmin.sendToTokens(
          tokens.map((t) => t.token),
          title,
          body,
          { type },
        );
      }
    } catch {
      /* best-effort */
    }
  }

  private async notifyGroup(
    groupId: number,
    title: string,
    body: string,
    type:
      | 'GENERAL'
      | 'MATERIAL'
      | 'PERFORMANCE'
      | 'SCHEDULE'
      | 'MESSAGE'
      | 'FEEDBACK',
  ) {
    try {
      const students = await currentGroupRecipients(this.prisma, groupId);
      for (let i = 0; i < students.length; i += 20) {
        await Promise.all(
          students
            .slice(i, i + 20)
            .map((studentId) => this.notify(studentId, title, body, type)),
        );
      }
    } catch {
      /* best-effort */
    }
  }

  private toJsonValue(value: unknown): Prisma.InputJsonValue {
    return value as Prisma.InputJsonValue;
  }

  // Utilidades
  private async ensureTeacherAssignment(
    actor: Actor,
    groupId: number,
    subjectId: number,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    if (actor.role !== UserRole.PROFESOR) {
      throw new ForbiddenException('Solo profesores');
    }

    const [assign] = await readTeacherCurriculum(
      db,
      this.getActorInstitutionId(actor),
      actor.userId,
      { groupId, subjectId },
    );
    if (!assign)
      throw new ForbiddenException(
        'No asignado al currículo vigente de ese grupo/materia',
      );
    return assign;
  }

  private async getActorContext(
    actor: Actor,
    db: Prisma.TransactionClient = this.prisma,
    allowMissing = false,
  ) {
    if (actor.role !== UserRole.ESTUDIANTE) return null;
    const school = this.getActorInstitutionId(actor);
    const sg = await db.studentGroup.findFirst({
      where: {
        studentId: actor.userId,
        ...currentEnrollment(school),
        group: { institutionId: school, grade: { institutionId: school } },
      },
      orderBy: { id: 'desc' },
      select: {
        group: {
          select: {
            id: true,
            gradeId: true,
            nombre: true,
            grade: { select: { nombre: true } },
            subjects: {
              where: {
                isActive: true,
                subject: { institutionId: school, deletedAt: null },
              },
              select: { subject: { select: { id: true, nombre: true } } },
            },
          },
        },
      },
    });
    if (!sg) {
      if (allowMissing) return null;
      throw new ForbiddenException('Estudiante sin grupo asignado');
    }
    const group = sg.group;
    return {
      groupId: group.id,
      gradeId: group.gradeId,
      groupName: group.nombre,
      gradeName: group.grade.nombre,
      label: `${group.grade.nombre}-${group.nombre}`,
      subjects: group.subjects.map(({ subject }) => subject),
    };
  }

  // Maintain exact assignment pairs; independent IN lists form a Cartesian
  // product and expose materials from unassigned combinations of classes.
  private async assignedPairs(
    actor: Actor,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const assignments = await readTeacherCurriculum(
      db,
      this.getActorInstitutionId(actor),
      actor.userId,
    );
    const subjectsByGroup = new Map<number, number[]>();
    for (const assignment of assignments) {
      const subjects = subjectsByGroup.get(assignment.groupId) ?? [];
      subjects.push(assignment.subjectId);
      subjectsByGroup.set(assignment.groupId, subjects);
    }
    return Array.from(subjectsByGroup, ([groupId, subjectIds]) => ({
      groupId,
      subjectId: { in: subjectIds },
    }));
  }

  private studentStudyVisibility(
    ctx: NonNullable<Awaited<ReturnType<MaterialsService['getActorContext']>>>,
  ): Prisma.StudyMaterialWhereInput {
    return {
      OR: [
        { groupId: ctx.groupId },
        { visibility: Visibility.GRADE, group: { gradeId: ctx.gradeId } },
      ],
    };
  }

  /** Exact audience, shared by list/detail/dashboard. A syllabus has no
   * grade-wide visibility setting, unlike explicitly shared study materials. */
  private studentSyllabusVisibility(
    ctx: NonNullable<Awaited<ReturnType<MaterialsService['getActorContext']>>>,
    school: number,
  ): Prisma.SyllabusWhereInput {
    return {
      groupId: ctx.groupId,
      status: SyllabusStatus.ACTIVO,
      subjectId: { in: ctx.subjects.map((subject) => subject.id) },
      ...publicationTenantScope(school),
    };
  }

  private teacherSyllabusVisibility(
    actor: Actor,
    school: number,
  ): Prisma.SyllabusWhereInput {
    return {
      ...publicationTenantScope(school),
      OR: [{ teacherId: actor.userId }, { status: SyllabusStatus.ACTIVO }],
    };
  }

  /** Dashboard uses scoped DB aggregates instead of downloading material
   * and syllabus content. Student counts match current subjects and the
   * actual grade-visible material list; temarios are of their own group. */
  async dashboardSummary(actor: Actor) {
    if (actor.role !== UserRole.PROFESOR && actor.role !== UserRole.ESTUDIANTE)
      throw new ForbiddenException('Solo docentes y estudiantes');
    const school = this.getActorInstitutionId(actor);
    const empty = {
      materialsTotal: 0,
      syllabiTotal: 0,
      bySubject: [],
      studentGroup: null,
    };
    return this.prisma.$transaction(
      async (tx) => {
        const coherent = publicationTenantScope(school);
        let study: Prisma.StudyMaterialWhereInput;
        let syllabus: Prisma.SyllabusWhereInput;
        let studentGroup: Awaited<
          ReturnType<MaterialsService['getActorContext']>
        > = null;
        if (actor.role === UserRole.PROFESOR) {
          const pairs = await this.assignedPairs(actor, tx);
          if (!pairs.length) return empty;
          const own = { ...coherent, teacherId: actor.userId, OR: pairs };
          study = { ...own, deletedAt: null };
          syllabus = own;
        } else {
          const ctx = await this.getActorContext(actor, tx, true);
          studentGroup = ctx;
          if (!ctx || !ctx.subjects.length) return { ...empty, studentGroup };
          const subjectId = { in: ctx.subjects.map((subject) => subject.id) };
          study = {
            ...coherent,
            subjectId,
            deletedAt: null,
            AND: [this.studentStudyVisibility(ctx)],
          };
          syllabus = this.studentSyllabusVisibility(ctx, school);
        }
        const materials = await tx.studyMaterial.groupBy({
          by: ['subjectId'],
          where: study,
          _count: { _all: true },
        });
        const syllabi = await tx.syllabus.groupBy({
          by: ['subjectId'],
          where: syllabus,
          _count: { _all: true },
        });
        const counts = new Map<
          number,
          { subjectId: number; materials: number; syllabi: number }
        >();
        for (const row of materials)
          counts.set(row.subjectId, {
            subjectId: row.subjectId,
            materials: row._count._all,
            syllabi: 0,
          });
        for (const row of syllabi) {
          const count = counts.get(row.subjectId) ?? {
            subjectId: row.subjectId,
            materials: 0,
            syllabi: 0,
          };
          count.syllabi = row._count._all;
          counts.set(row.subjectId, count);
        }
        return {
          materialsTotal: materials.reduce(
            (total, row) => total + row._count._all,
            0,
          ),
          syllabiTotal: syllabi.reduce(
            (total, row) => total + row._count._all,
            0,
          ),
          bySubject: [...counts.values()].sort(
            (a, b) => a.subjectId - b.subjectId,
          ),
          studentGroup,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  // Study Materials
  async uploadStudyFile(
    actor: Actor,
    groupId: number,
    subjectId: number,
    file: { originalname: string; mimetype: string; buffer: Buffer },
  ) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('Solo profesores');
    await this.ensureTeacherAssignment(actor, groupId, subjectId);
    if (!file?.buffer || !file.originalname || !file.mimetype) {
      throw new BadRequestException('Archivo inválido');
    }
    if (file.buffer.length > 25 * 1024 * 1024) {
      throw new BadRequestException('El archivo supera el límite de 25MB');
    }

    const ALLOWED_MIME = new Set([
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.oasis.opendocument.text',
      'application/vnd.oasis.opendocument.spreadsheet',
      'text/plain',
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'video/mp4',
      'video/webm',
      'audio/mpeg',
      'audio/ogg',
      'audio/wav',
    ]);
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException(
        `Tipo de archivo no permitido: ${file.mimetype}`,
      );
    }

    if (!validateMimeByMagic(new Uint8Array(file.buffer), file.mimetype)) {
      throw new BadRequestException(
        'El contenido del archivo no coincide con el tipo declarado',
      );
    }

    const safeBaseName =
      path
        .basename(file.originalname)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 100) || 'archivo';

    // Estructura: study-materials/teacher-{id}/{yyyy-mm}/ para escalabilidad
    const now = new Date();
    const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const storedName = `${Date.now()}-${randomUUID()}-${safeBaseName}`;
    const relativePath = path.join(
      'study-materials',
      `teacher-${actor.userId}`,
      yearMonth,
      storedName,
    );
    const absolutePath = path.join(this.uploadsRoot, relativePath);

    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, file.buffer);

    const storedPath = relativePath.replace(/\\/g, '/');
    return {
      filePath: storedPath,
      uploadToken: signStudyUpload(actor.userId, storedPath),
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.buffer.length,
    };
  }

  private acceptedStudyFilePath(
    actor: Actor,
    filePath: string | undefined,
    uploadToken: string | undefined,
  ): string | undefined {
    if (!filePath) return undefined;
    if (
      !isServerIssuedStudyPath(actor.userId, filePath) ||
      !verifyStudyUpload(actor.userId, filePath, uploadToken)
    ) {
      throw new BadRequestException(
        'filePath solo se acepta si lo emitió el upload de este profesor',
      );
    }
    return filePath;
  }

  private resolveUpdatedFilePath(
    actor: Actor,
    currentPath: string | null,
    dto: { filePath?: string | null; uploadToken?: string },
  ): string | null | undefined {
    if (dto.filePath === undefined) return undefined;
    if (dto.filePath === null || dto.filePath === '') return null;
    if (currentPath && dto.filePath === currentPath) return undefined;
    return (
      this.acceptedStudyFilePath(actor, dto.filePath, dto.uploadToken) ?? null
    );
  }

  /** Resolve optional publication provenance under the academic staff lock.
   * Missing period/offering remains supported for legacy workflows; ambiguity
   * and read failures must never be converted into an unlinked publication. */
  private async publicationProvenance(
    tx: Prisma.TransactionClient,
    school: number,
    groupId: number,
    subjectId: number,
  ) {
    const periods = await tx.academicPeriod.findMany({
      where: { estado: AcademicPeriodStatus.ACTIVE, institutionId: school },
      orderBy: { id: 'asc' },
      take: 2,
      select: { id: true },
    });
    const period = uniqueActivePeriod(periods);
    const offering = period
      ? await tx.academicOffering.findUnique({
          where: {
            groupId_subjectId_academicPeriodId: {
              groupId,
              subjectId,
              academicPeriodId: period.id,
            },
            isActive: true,
            deletedAt: null,
          },
          select: { id: true },
        })
      : null;
    return {
      academicPeriodId: period?.id ?? null,
      academicOfferingId: offering?.id ?? null,
    };
  }

  async createStudyMaterial(actor: Actor, dto: CreateStudyMaterialDto) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('Solo profesores');
    const result = await this.prisma.$transaction(
      async (tx) => {
        const { school } = await lockAcademicStaff(tx, actor);
        await this.ensureTeacherAssignment(
          actor,
          dto.groupId,
          dto.subjectId,
          tx,
        );
        const { academicOfferingId } = await this.publicationProvenance(
          tx,
          school,
          dto.groupId,
          dto.subjectId,
        );
        return tx.studyMaterial.create({
          data: {
            subjectId: dto.subjectId,
            groupId: dto.groupId,
            teacherId: actor.userId,
            academicOfferingId,
            title: dto.title,
            description: dto.description,
            type: dto.type,
            resourceUrl: dto.resourceUrl,
            imageUrl: dto.imageUrl,
            filePath: this.acceptedStudyFilePath(
              actor,
              dto.filePath,
              dto.uploadToken,
            ),
            visibility: dto.visibility,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    await this.notifyGroup(
      dto.groupId,
      '📚 Nuevo material disponible',
      `Tu profesor publicó "${dto.title}" en ${result.type === 'PDF' ? 'PDF' : result.type === 'VIDEO' ? 'video' : 'enlace'}.`,
      'MATERIAL',
    );

    return result;
  }

  async updateStudyMaterial(
    actor: Actor,
    id: number,
    dto: UpdateStudyMaterialDto,
  ) {
    // Author ownership alone survives a school transfer. Apply the same
    // tenant and exact assignment checks as reading, before any side effects.
    const material = await this.getStudyMaterial(actor, id);
    if (
      actor.role !== UserRole.PROFESOR ||
      material.teacherId !== actor.userId
    ) {
      throw new ForbiddenException('Solo el autor puede editar');
    }
    const updated = await this.prisma.studyMaterial.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        type: (dto.type as MaterialType | undefined) ?? undefined,
        resourceUrl: dto.resourceUrl,
        imageUrl: dto.imageUrl,
        filePath: this.resolveUpdatedFilePath(actor, material.filePath, dto),
        visibility: (dto.visibility as Visibility | undefined) ?? undefined,
      },
    });
    await this.notifyGroup(
      material.groupId,
      '📚 Material actualizado',
      `El material "${material.title}" fue actualizado por tu profesor.`,
      'MATERIAL',
    );
    return updated;
  }

  private async cleanupEmptyDirs(dirPath: string): Promise<void> {
    try {
      const uploadsResolved = path.resolve(this.uploadsRoot);
      const dirResolved = path.resolve(dirPath);

      // Seguridad: solo limpiar dentro de uploadsRoot
      if (!dirResolved.startsWith(uploadsResolved)) return;

      // Subir recursivamente limpiando directorios vacíos
      let currentDir = dirPath;
      while (
        currentDir.startsWith(uploadsResolved) &&
        currentDir !== uploadsResolved
      ) {
        try {
          const files = await fs.readdir(currentDir);
          if (files.length === 0) {
            await fs.rmdir(currentDir);
            currentDir = path.dirname(currentDir);
          } else {
            break; // Directorio no vacío, parar
          }
        } catch {
          break;
        }
      }
    } catch {
      // Ignorar errores de limpieza, no es crítico
    }
  }

  async deleteStudyMaterial(actor: Actor, id: number) {
    // Author ownership alone survives a school transfer. Apply the same
    // tenant and exact assignment checks as reading, before any side effects.
    const material = await this.getStudyMaterial(actor, id);
    if (
      actor.role !== UserRole.PROFESOR ||
      material.teacherId !== actor.userId
    ) {
      throw new ForbiddenException('Solo el autor puede eliminar');
    }

    // Eliminar archivo si existe
    if (material.filePath) {
      const normalized = path
        .normalize(material.filePath)
        .replace(/^([.][./\\])+/, '');
      const absolutePath = path.resolve(this.uploadsRoot, normalized);
      const uploadsResolved = path.resolve(this.uploadsRoot);

      // Validar que la ruta esté dentro de uploadsRoot
      if (absolutePath.startsWith(uploadsResolved)) {
        try {
          await fs.unlink(absolutePath);
          // Limpiar directorios vacíos
          await this.cleanupEmptyDirs(path.dirname(absolutePath));
        } catch (e) {
          // Log pero no fallar
          this.logger.warn(`No se pudo eliminar archivo: ${absolutePath}`, e);
        }
      }
    }

    await this.notifyGroup(
      material.groupId,
      '🗑️ Material eliminado',
      `El material "${material.title}" fue eliminado.`,
      'MATERIAL',
    );

    await this.prisma.studyMaterial.delete({ where: { id } });
    return { deleted: true };
  }

  async listStudyMaterials(actor: Actor, query: ListStudyMaterialsDto = {}) {
    const { skip, take, page, limit } = paginateParams(query);
    if (query.mine === 'true' && actor.role !== UserRole.PROFESOR) {
      throw new ForbiddenException(
        'Solo profesores pueden consultar sus publicaciones',
      );
    }
    const school = this.getActorInstitutionId(actor);
    const where: Prisma.StudyMaterialWhereInput = {
      ...publicationTenantScope(school),
      deletedAt: null,
      ...(query.mine === 'true' ? { teacherId: actor.userId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.visibility ? { visibility: query.visibility } : {}),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.groupId ? { groupId: query.groupId } : {}),
    };
    const conditions: Prisma.StudyMaterialWhereInput[] = [];
    let studentGroup: Awaited<ReturnType<MaterialsService['getActorContext']>> =
      null;
    if (actor.role === UserRole.PROFESOR) {
      const pairs = await this.assignedPairs(actor);
      // Prisma can elide an empty nested OR inside AND. Return an explicit
      // empty page rather than risk an unrestricted tenant-wide query.
      if (!pairs.length) return buildPaginatedResult([], 0, page, limit);
      conditions.push({ OR: pairs });
    } else if (actor.role === UserRole.ESTUDIANTE) {
      studentGroup = await this.getActorContext(actor);
      conditions.push(this.studentStudyVisibility(studentGroup!));
    } else if (!this.isAdminActor(actor)) {
      throw new ForbiddenException('No autorizado');
    }
    if (query.q?.trim()) {
      // Literal search: Prisma maps contains to LIKE/ILIKE. Escape wildcards.
      const q = query.q.trim().replace(/[\\%_]/g, '\\$&');
      conditions.push({
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ],
      });
    }
    where.AND = conditions;
    const [data, total] = await Promise.all([
      this.prisma.studyMaterial.findMany({
        where,
        skip,
        take,
        orderBy: { id: 'desc' },
        include: {
          subject: { select: { id: true, nombre: true } },
          group: {
            select: {
              id: true,
              nombre: true,
              grade: { select: { id: true, nombre: true } },
            },
          },
        },
      }),
      this.prisma.studyMaterial.count({ where }),
    ]);
    return {
      ...buildPaginatedResult(data, total, page, limit),
      ...(studentGroup ? { studentGroup } : {}),
    };
  }

  async getStudyMaterial(actor: Actor, id: number) {
    const school = this.getActorInstitutionId(actor);
    const material = await this.prisma.studyMaterial.findFirst({
      where: {
        id,
        ...publicationTenantScope(school),
        deletedAt: null,
      },
      include: { group: true },
    });
    if (!material) {
      // Keep existing 403 vs 404 semantics without fetching unscoped
      // titles, URLs, file pointers or associated objects.
      const existing = await this.prisma.studyMaterial.findUnique({
        where: { id },
        select: { id: true },
      });
      if (existing) throw new ForbiddenException('No autorizado');
      throw new NotFoundException('Material no encontrado');
    }

    if (actor.role === UserRole.SECRETARIA) {
      return material;
    }
    if (actor.role === UserRole.PROFESOR) {
      await this.ensureTeacherAssignment(
        actor,
        material.groupId,
        material.subjectId,
      );
      return material;
    }
    const ctx = await this.getActorContext(actor);
    const allowed =
      material.groupId === ctx!.groupId ||
      (material.visibility === Visibility.GRADE &&
        material.group.gradeId === ctx!.gradeId);
    if (!allowed) throw new ForbiddenException('No autorizado');
    return material;
  }

  async getStudyFile(
    actor: Actor,
    id: number,
  ): Promise<{ originalName: string; mimeType: string; fileContent: Buffer }> {
    const material = await this.getStudyMaterial(actor, id);
    if (!material.filePath) {
      throw new NotFoundException('El material no tiene archivo local');
    }

    const normalized = path
      .normalize(material.filePath)
      .replace(/^([.][./\\])+/, '');
    const absolutePath = path.resolve(this.uploadsRoot, normalized);
    const uploadsResolved = path.resolve(this.uploadsRoot);
    if (!absolutePath.startsWith(uploadsResolved)) {
      throw new BadRequestException('Ruta de archivo inválida');
    }

    let fileContent: Buffer;
    try {
      fileContent = await fs.readFile(absolutePath);
    } catch {
      throw new NotFoundException('Archivo local no encontrado');
    }

    const ext = path.extname(material.filePath).toLowerCase();
    const mimeByExt: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.ppt': 'application/vnd.ms-powerpoint',
      '.pptx':
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.txt': 'text/plain',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
    };

    return {
      originalName: path.basename(material.filePath),
      mimeType: mimeByExt[ext] ?? 'application/octet-stream',
      fileContent,
    };
  }

  async incrementStudyViews(actor: Actor, id: number) {
    await this.getStudyMaterial(actor, id);
    const updated = await this.prisma.studyMaterial.update({
      where: { id },
      data: { views: { increment: 1 } },
      select: { id: true, views: true, downloads: true },
    });
    return updated;
  }

  async incrementStudyDownloads(actor: Actor, id: number) {
    await this.getStudyMaterial(actor, id);
    const updated = await this.prisma.studyMaterial.update({
      where: { id },
      data: { downloads: { increment: 1 } },
      select: { id: true, views: true, downloads: true },
    });
    return updated;
  }

  // Syllabus
  async createSyllabus(actor: Actor, dto: CreateSyllabusDto) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('Solo profesores');
    const created = await this.prisma.$transaction(
      async (tx) => {
        const { school } = await lockAcademicStaff(tx, actor);
        // An institutional director alone does not grant the right to publish a subject.
        await this.ensureTeacherAssignment(
          actor,
          dto.groupId,
          dto.subjectId,
          tx,
        );
        const provenance = await this.publicationProvenance(
          tx,
          school,
          dto.groupId,
          dto.subjectId,
        );
        // Save both provenance links in the same write; lack of an offering is
        // not a reason to invent a period or silently backfill historical content.
        return tx.syllabus.create({
          data: {
            subjectId: dto.subjectId,
            groupId: dto.groupId,
            teacherId: actor.userId,
            title: dto.title,
            status: dto.status ?? SyllabusStatus.BORRADOR,
            duration: dto.duration,
            content: dto.content,
            ...provenance,
          },
          include: syllabusPeriodInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    if (created.status === SyllabusStatus.ACTIVO) {
      await this.notifyGroup(
        created.groupId,
        '📋 Nuevo temario publicado',
        `Tu profesor publicó el temario "${created.title}".`,
        'MATERIAL',
      );
    }
    return syllabusView(created);
  }

  async updateSyllabus(actor: Actor, id: number, dto: UpdateSyllabusDto) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('Solo el autor puede editar');
    // The teacher identity lock serializes two publications by the same
    // author; institutional locks coordinate curriculum and period changes.
    const { updated, published, changedPublished } =
      await this.prisma.$transaction(async (tx) => {
        const { school } = await lockAcademicStaff(tx, actor);
        const syl = await tx.syllabus.findUnique({
          where: { id },
          include: { group: { select: { institutionId: true } } },
        });
        if (!syl) throw new NotFoundException('Temario no encontrado');
        if (
          syl.group?.institutionId !== school ||
          syl.teacherId !== actor.userId
        )
          throw new ForbiddenException(
            'Solo el autor de la institución puede editar',
          );
        await this.ensureTeacherAssignment(
          actor,
          syl.groupId,
          syl.subjectId,
          tx,
        );
        const updated = await tx.syllabus.update({
          where: {
            id,
            teacherId: actor.userId,
            group: { institutionId: school },
          },
          data: {
            title: dto.title,
            status: dto.status,
            duration: dto.duration,
            content: dto.content,
          },
          include: syllabusPeriodInclude,
        });
        const published =
          syl.status !== SyllabusStatus.ACTIVO &&
          updated.status === SyllabusStatus.ACTIVO;
        const changedPublished =
          syl.status === SyllabusStatus.ACTIVO &&
          updated.status === SyllabusStatus.ACTIVO &&
          (syl.title !== updated.title ||
            syl.duration !== updated.duration ||
            syl.content !== updated.content);
        return { updated, published, changedPublished };
      });
    if (published || changedPublished) {
      await this.notifyGroup(
        updated.groupId,
        published ? '📋 Nuevo temario publicado' : '📋 Temario actualizado',
        published
          ? `Tu profesor publicó el temario "${updated.title}".`
          : `El temario "${updated.title}" fue actualizado.`,
        'MATERIAL',
      );
    }
    return syllabusView(updated);
  }

  /** Legacy DELETE withdraws the public plan, retaining institutional history.
   * The teacher can review and republish the archived version. */
  async deleteSyllabus(actor: Actor, id: number) {
    await this.updateSyllabus(actor, id, { status: SyllabusStatus.ARCHIVADO });
    return { deleted: true, archived: true };
  }

  async studentSyllabiOverview(actor: Actor) {
    if (actor.role !== UserRole.ESTUDIANTE)
      throw new ForbiddenException('Solo estudiantes');
    return this.prisma.$transaction(
      async (tx) => {
        const ctx = await this.getActorContext(actor, tx, true);
        if (!ctx || !ctx.subjects.length)
          return { studentGroup: ctx, syllabi: [] };
        const rows = await tx.syllabus.findMany({
          where: this.studentSyllabusVisibility(
            ctx,
            this.getActorInstitutionId(actor),
          ),
          include: syllabusPeriodInclude,
          orderBy: { id: 'desc' },
        });
        return {
          studentGroup: ctx,
          syllabi: rows.map((row) => syllabusView(row)),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async listSyllabi(actor: Actor) {
    const school = this.getActorInstitutionId(actor);
    if (actor.role === UserRole.ESTUDIANTE)
      return (await this.studentSyllabiOverview(actor)).syllabi;
    if (actor.role === UserRole.SECRETARIA) {
      const rows = await this.prisma.syllabus.findMany({
        where: publicationTenantIdentity(school),
        include: syllabusPeriodInclude,
        orderBy: { id: 'desc' },
      });
      return rows.map((row) => syllabusView(row));
    }
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('No autorizado');
    return this.prisma.$transaction(
      async (tx) => {
        const pairs = await this.assignedPairs(actor, tx);
        if (!pairs.length) return [];
        const rows = await tx.syllabus.findMany({
          where: {
            ...this.teacherSyllabusVisibility(actor, school),
            AND: [{ OR: pairs }],
          },
          include: syllabusPeriodInclude,
          orderBy: { id: 'desc' },
        });
        return rows.map((row) => syllabusView(row));
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async getSyllabus(actor: Actor, id: number) {
    const school = this.getActorInstitutionId(actor);
    if (actor.role === UserRole.ESTUDIANTE) {
      return this.prisma.$transaction(
        async (tx) => {
          const ctx = await this.getActorContext(actor, tx, true);
          if (!ctx || !ctx.subjects.length)
            throw new NotFoundException('Temario no disponible');
          const syl = await tx.syllabus.findFirst({
            where: {
              id,
              ...this.studentSyllabusVisibility(
                ctx,
                this.getActorInstitutionId(actor),
              ),
            },
            include: syllabusPeriodInclude,
          });
          if (!syl) throw new NotFoundException('Temario no disponible');
          return syllabusView(syl, true);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      );
    }

    if (actor.role !== UserRole.SECRETARIA && actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException('No autorizado');
    return this.prisma.$transaction(
      async (tx) => {
        if (actor.role === UserRole.SECRETARIA) {
          const syl = await tx.syllabus.findFirst({
            where: { id, ...publicationTenantIdentity(school) },
            include: syllabusPeriodInclude,
          });
          if (syl) return syllabusView(syl, true);
          // Preserve the missing/forbidden distinction without reading
          // unscoped title, content, or related catalog labels.
          const existing = await tx.syllabus.findUnique({
            where: { id },
            select: { id: true },
          });
          if (!existing) throw new NotFoundException('Temario no encontrado');
          throw new ForbiddenException('No autorizado');
        }
        // Resolve only the tuple needed for the assignment check, not the
        // syllabus content. Both reads share the same transaction snapshot.
        const identity = await tx.syllabus.findUnique({
          where: { id },
          select: {
            groupId: true,
            subjectId: true,
            group: { select: { institutionId: true } },
          },
        });
        if (!identity) throw new NotFoundException('Temario no encontrado');
        if (identity.group?.institutionId !== school)
          throw new ForbiddenException('No autorizado');
        await this.ensureTeacherAssignment(
          actor,
          identity.groupId,
          identity.subjectId,
          tx,
        );
        const syl = await tx.syllabus.findFirst({
          where: { id, ...this.teacherSyllabusVisibility(actor, school) },
          include: syllabusPeriodInclude,
        });
        if (!syl) throw new NotFoundException('Temario no disponible');
        return syllabusView(syl, true);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  // Legacy manual GroupInfo, not the aggregate grade ranking in PerformanceService.
  // Free-text summaries, highlights and links may contain information about
  // students. A school membership alone is not permission to read every group.
  private async groupInfoReadScope(
    actor: Actor,
    tx: Prisma.TransactionClient,
    target: { groupId?: number; gradeId?: number },
  ): Promise<Prisma.GroupWhereInput> {
    const school = this.getActorInstitutionId(actor);
    const base: Prisma.GroupWhereInput = {
      ...(target.groupId === undefined ? {} : { id: target.groupId }),
      ...(target.gradeId === undefined ? {} : { gradeId: target.gradeId }),
      institutionId: school,
      grade: { institutionId: school },
    };
    if (actor.role === UserRole.SECRETARIA) return base;
    if (actor.role === UserRole.ESTUDIANTE) {
      return {
        ...base,
        students: {
          some: {
            ...currentEnrollment(school),
            studentId: actor.userId,
          },
        },
      };
    }
    if (actor.role === UserRole.PROFESOR) {
      const assignments = await readTeacherCurriculum(
        tx,
        school,
        actor.userId,
        target,
      );
      return {
        ...base,
        OR: [
          { directorId: actor.userId },
          { id: { in: [...new Set(assignments.map((row) => row.groupId))] } },
        ],
      };
    }
    throw new ForbiddenException('No autorizado');
  }

  async getGroupInfo(actor: Actor, groupId: number) {
    return this.prisma.$transaction(
      async (tx) => {
        const group = await tx.group.findFirst({
          where: await this.groupInfoReadScope(actor, tx, { groupId }),
          select: { id: true },
        });
        // Keep missing and non-visible group IDs indistinguishable.
        if (!group) throw new NotFoundException('Grupo no encontrado');
        return this.readGroupInfo(tx, group.id);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async readGroupInfo(
    db: Pick<Prisma.TransactionClient, 'groupInfo'>,
    groupId: number,
  ) {
    const info = await db.groupInfo.findUnique({
      where: { groupId },
      include: {
        infoHighlights: { orderBy: { orden: 'asc' } },
        infoMetrics: { orderBy: { orden: 'asc' } },
        infoLinks: { orderBy: { orden: 'asc' } },
      },
    });
    if (!info)
      return { groupId, summary: null, highlights: [], metrics: {}, links: [] };
    return {
      groupId: info.groupId,
      summary: info.summary,
      highlights: info.infoHighlights.map((h) => h.texto),
      metrics: groupInfoMetrics(info.infoMetrics),
      links: info.infoLinks.map((l) => l.url),
    };
  }

  async updateGroupInfo(
    actor: Actor,
    groupId: number,
    dto: UpdateGroupInfoDto,
  ) {
    if (actor.role !== UserRole.PROFESOR)
      throw new ForbiddenException(
        'Solo el director del grupo puede actualizar',
      );

    return this.prisma.$transaction(
      async (tx) => {
        // Use the standard user -> institution -> group lock order.
        // ReadCommitted sees a director reassignment committed while waiting;
        // the same group row is locked by assignment/removal and group edits.
        const { school } = await lockAcademicStaff(tx, actor);
        const [group] = await tx.$queryRaw<
          { id: number; directorId: number | null }[]
        >`
          SELECT id, "directorId" FROM "Group"
          WHERE id = ${groupId} AND "institutionId" = ${school}
          FOR NO KEY UPDATE`;
        if (!group) throw new NotFoundException('Grupo no encontrado');
        if (group.directorId !== actor.userId)
          throw new ForbiddenException(
            'Solo el director del grupo puede actualizar',
          );

        // Upsert del registro raíz con solo el summary
        await tx.groupInfo.upsert({
          where: { groupId },
          update: { summary: dto.summary ?? undefined },
          create: { groupId, summary: dto.summary ?? null },
        });
        // Sincronizar highlights
        if (dto.highlights !== undefined) {
          await tx.groupInfoHighlight.deleteMany({ where: { groupId } });
          if (dto.highlights.length > 0) {
            await tx.groupInfoHighlight.createMany({
              data: dto.highlights.map((texto, i) => ({
                groupId,
                texto,
                orden: i,
              })),
            });
          }
        }
        // Sincronizar metrics
        if (dto.metrics !== undefined && dto.metrics !== null) {
          await tx.groupInfoMetric.deleteMany({ where: { groupId } });
          const metricRows = Object.entries(dto.metrics)
            .filter(([, v]) => v != null)
            .map(([k, v], i) => ({
              groupId,
              etiqueta: k,
              valor: String(v),
              orden: i,
            }));
          if (metricRows.length > 0) {
            await tx.groupInfoMetric.createMany({ data: metricRows });
          }
        }
        // Sincronizar links
        if (dto.links !== undefined) {
          await tx.groupInfoLink.deleteMany({ where: { groupId } });
          if (dto.links.length > 0) {
            await tx.groupInfoLink.createMany({
              data: dto.links.map((url, i) => ({
                groupId,
                titulo: url,
                url,
                orden: i,
              })),
            });
          }
        }
        // Return the exact committed candidate, not a later writer's state.
        return this.readGroupInfo(tx, groupId);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async listGradeLeagues(actor: Actor, gradeId: number) {
    return this.prisma.$transaction(
      async (tx) => {
        // Same scope as detail: returning all group documents here would
        // bypass getGroupInfo. Aggregate rankings have their own API.
        const groups = await tx.group.findMany({
          where: await this.groupInfoReadScope(actor, tx, { gradeId }),
          include: {
            info: {
              include: {
                infoHighlights: { orderBy: { orden: 'asc' } },
                infoMetrics: { orderBy: { orden: 'asc' } },
                infoLinks: { orderBy: { orden: 'asc' } },
              },
            },
          },
        });
        return groups.map((g) => ({
          groupId: g.id,
          nombre: g.nombre,
          info: g.info
            ? {
                summary: g.info.summary,
                highlights: g.info.infoHighlights.map((h) => h.texto),
                metrics: groupInfoMetrics(g.info.infoMetrics),
                links: g.info.infoLinks.map((l) => l.url),
              }
            : { summary: null, highlights: [], metrics: {}, links: [] },
        }));
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
