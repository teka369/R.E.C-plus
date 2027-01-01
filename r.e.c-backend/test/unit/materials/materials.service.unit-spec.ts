import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { MaterialsService } from '../../../src/materials/materials.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';
import { Actor } from '../../../src/common/tenant';

// Mock only the promises API to avoid breaking Prisma client init
jest.mock('node:fs', () => {
  const actual = jest.requireActual('node:fs');
  return {
    ...actual,
    promises: {
      mkdir: jest.fn().mockResolvedValue(undefined),
      writeFile: jest.fn().mockResolvedValue(undefined),
      unlink: jest.fn().mockResolvedValue(undefined),
      readdir: jest.fn().mockResolvedValue([]),
      rmdir: jest.fn().mockResolvedValue(undefined),
      readFile: jest.fn().mockResolvedValue(Buffer.from('test')),
    },
  };
});

jest.mock('../../../src/common/utils/mime-validator', () => ({
  validateMimeByMagic: jest.fn(() => true),
}));

jest.mock('node:crypto', () => {
  const actual = jest.requireActual('node:crypto');
  return { ...actual, randomUUID: () => 'test-uuid' };
});

describe('MaterialsService (unit)', () => {
  const prisma = {
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    studentGroup: { findFirst: jest.fn() },
    group: { findFirst: jest.fn(), findMany: jest.fn() },
    studyMaterial: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    academicPeriod: { findMany: jest.fn() },
    academicOffering: { findUnique: jest.fn() },
    syllabus: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    groupInfo: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    groupInfoHighlight: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    groupInfoMetric: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    groupInfoLink: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  let service: MaterialsService;

  const profesor: Actor = {
    userId: 5,
    role: UserRole.PROFESOR,
    institutionId: 1,
  };
  const secretaria: Actor = {
    userId: 10,
    role: UserRole.SECRETARIA,
    institutionId: 1,
  };
  const superAdmin: Actor = { userId: 1, role: UserRole.SUPER_ADMIN };
  const estudiante: Actor = {
    userId: 20,
    role: UserRole.ESTUDIANTE,
    institutionId: 1,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.studyMaterial.findFirst.mockReset().mockResolvedValue(null);
    prisma.studyMaterial.findUnique.mockReset().mockResolvedValue(null);
    prisma.$queryRaw.mockReset().mockResolvedValue([]);
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
    );
    service = new MaterialsService(prisma as never);
  });

  // ======================================================
  // ensureTeacherAssignment (via uploadStudyFile, createStudyMaterial)
  // ======================================================
  describe('uploadStudyFile', () => {
    it('rechaza si no es profesor', async () => {
      await expect(
        service.uploadStudyFile(secretaria, 1, 1, {
          originalname: 'test.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.alloc(100),
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('sube archivo válido', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);

      const result = await service.uploadStudyFile(profesor, 5, 3, {
        originalname: 'material.pdf',
        mimetype: 'application/pdf',
        buffer: Buffer.alloc(1024),
      });

      expect(result.filePath).toContain('study-materials');
      expect(result.mimeType).toBe('application/pdf');
    });

    it('rechaza archivo demasiado grande', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);

      await expect(
        service.uploadStudyFile(profesor, 5, 3, {
          originalname: 'big.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.alloc(26 * 1024 * 1024),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza tipo MIME no permitido', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);

      await expect(
        service.uploadStudyFile(profesor, 5, 3, {
          originalname: 'script.exe',
          mimetype: 'application/x-executable',
          buffer: Buffer.alloc(100),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza archivo inválido (sin buffer)', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);

      await expect(
        service.uploadStudyFile(profesor, 5, 3, {
          originalname: '',
          mimetype: '',
          buffer: null as never,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza si no está asignado al grupo/materia', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      await expect(
        service.uploadStudyFile(profesor, 5, 3, {
          originalname: 'test.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.alloc(100),
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('integridad de creación académica', () => {
    const material = {
      groupId: 5,
      subjectId: 3,
      title: 'Prueba',
      type: 'LINK',
      visibility: 'GROUP',
    } as never;
    const syllabus = { groupId: 5, subjectId: 3, title: 'Prueba' };
    const assignment = [
      { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
    ];
    const periods = [{ id: 10 }, { id: 11 }];

    beforeEach(() => {
      prisma.$queryRaw.mockImplementation((parts: TemplateStringsArray) => {
        const sql = parts.join('');
        if (sql.includes('FROM "Institution"') && sql.includes('"maxUsers"')) {
          return [{ id: 1, activa: true, deletedAt: null, authVersion: 0 }];
        }
        if (sql.includes('FROM "User"') && sql.includes('FOR NO KEY UPDATE')) {
          return [
            {
              id: 5,
              institutionId: 1,
              role: 'PROFESOR',
              deletedAt: null,
              authVersion: 0,
            },
          ];
        }
        return assignment;
      });
      prisma.academicPeriod.findMany.mockResolvedValue(periods);
      prisma.academicOffering.findUnique.mockResolvedValue({ id: 20 });
      prisma.studyMaterial.create.mockResolvedValue({ id: 1 });
      prisma.studyMaterial.update.mockResolvedValue({
        id: 1,
        academicOfferingId: 20,
      });
      prisma.syllabus.create.mockResolvedValue({ id: 2, title: 'Prueba' });
    });

    it('no crea material si dos períodos están activos', async () => {
      await expect(
        service.createStudyMaterial(profesor, material),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.studyMaterial.create).not.toHaveBeenCalled();
    });

    it('no crea temario si dos períodos están activos', async () => {
      // The real lock helper reads principal and school under transaction.
      mockSyllabusWriter();
      await expect(
        service.createSyllabus(profesor, syllabus),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.syllabus.create).not.toHaveBeenCalled();
    });

    it('no publica material si falla la consulta de procedencia', async () => {
      mockSyllabusWriter();
      prisma.academicPeriod.findMany.mockResolvedValue([periods[0]]);
      prisma.academicOffering.findUnique.mockRejectedValue(
        new Error('Fallo de base de datos'),
      );
      await expect(
        service.createStudyMaterial(profesor, material),
      ).rejects.toThrow('Fallo de base de datos');
      expect(prisma.studyMaterial.create).not.toHaveBeenCalled();
    });

    it('autoriza en transacción y escribe el enlace de material una sola vez', async () => {
      // Return a different transaction client; the base client may not write.
      const tx = {
        ...prisma,
        $queryRaw: jest
          .fn()
          .mockResolvedValueOnce([
            {
              id: 5,
              institutionId: 1,
              role: 'PROFESOR',
              deletedAt: null,
              authVersion: 0,
            },
          ])
          .mockResolvedValueOnce([
            { id: 1, activa: true, deletedAt: null, authVersion: 0 },
          ])
          .mockResolvedValue(assignment),
        academicPeriod: { findMany: jest.fn().mockResolvedValue([periods[0]]) },
        academicOffering: {
          findUnique: jest.fn().mockResolvedValue({ id: 20 }),
        },
        studyMaterial: {
          create: jest
            .fn()
            .mockResolvedValue({ id: 1, academicOfferingId: 20 }),
        },
      };
      prisma.$transaction.mockImplementationOnce(
        (work: (db: typeof tx) => unknown) => work(tx),
      );
      await expect(
        service.createStudyMaterial(profesor, material),
      ).resolves.toMatchObject({ academicOfferingId: 20 });
      expect(tx.academicPeriod.findMany).toHaveBeenCalledWith({
        where: { estado: 'ACTIVE', institutionId: 1 },
        orderBy: { id: 'asc' },
        take: 2,
        select: { id: true },
      });
      expect(tx.studyMaterial.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ academicOfferingId: 20 }),
      });
      expect(tx.academicOffering.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ isActive: true, deletedAt: null }),
        }),
      );
      expect(prisma.studyMaterial.create).not.toHaveBeenCalled();
      expect(prisma.studyMaterial.update).not.toHaveBeenCalled();
    });
  });

  // ======================================================
  // Study Materials CRUD
  // ======================================================
  describe('createStudyMaterial', () => {
    beforeEach(mockSyllabusWriter);
    it('crea material de estudio', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.studyMaterial.create.mockResolvedValue({
        id: 1,
        title: 'Guía Cap 1',
      });
      prisma.academicPeriod.findMany.mockResolvedValue([]);

      const result = await service.createStudyMaterial(profesor, {
        groupId: 5,
        subjectId: 3,
        title: 'Guía Cap 1',
        type: 'DOCUMENT',
        visibility: 'GROUP',
      } as never);

      expect(result.title).toBe('Guía Cap 1');
    });

    it('enlaza a offering si hay período activo', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.studyMaterial.create.mockResolvedValue({
        id: 1,
        academicOfferingId: 20,
      });
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 10 }]);
      prisma.academicOffering.findUnique.mockResolvedValue({ id: 20 });

      const result = await service.createStudyMaterial(profesor, {
        groupId: 5,
        subjectId: 3,
        title: 'X',
        type: 'DOCUMENT',
        visibility: 'GROUP',
      } as never);

      expect(result.academicOfferingId).toBe(20);
      expect(prisma.studyMaterial.update).not.toHaveBeenCalled();
    });

    it('rechaza filePath enviado por el cliente sin token de upload', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([]);
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);

      await expect(
        service.createStudyMaterial(profesor, {
          groupId: 5,
          subjectId: 3,
          title: 'Robo',
          type: 'PDF',
          visibility: 'GROUP',
          filePath: 'study-materials/teacher-12/2026-03/otro.pdf',
        } as never),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.studyMaterial.create).not.toHaveBeenCalled();
    });
  });

  describe('updateStudyMaterial', () => {
    it('actualiza material propio', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        teacherId: profesor.userId,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.studyMaterial.update.mockResolvedValue({
        id: 1,
        title: 'Editado',
      });

      const result = await service.updateStudyMaterial(profesor, 1, {
        title: 'Editado',
      });

      expect(result.title).toBe('Editado');
    });

    it('rechaza si no es el autor', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        teacherId: 999,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });

      await expect(
        service.updateStudyMaterial(profesor, 1, { title: 'X' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('lanza NotFoundException si no existe', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue(null);

      await expect(
        service.updateStudyMaterial(profesor, 999, { title: 'X' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteStudyMaterial', () => {
    it('elimina material propio', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        teacherId: profesor.userId,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
        filePath: null,
      });
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.studyMaterial.delete.mockResolvedValue({});

      const result = await service.deleteStudyMaterial(profesor, 1);

      expect(result).toEqual({ deleted: true });
    });

    it('elimina archivo físico si existe', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        teacherId: profesor.userId,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
        filePath: 'study-materials/teacher-5/2026-01/file.pdf',
      });
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.studyMaterial.delete.mockResolvedValue({});

      const result = await service.deleteStudyMaterial(profesor, 1);

      expect(result).toEqual({ deleted: true });
    });

    it('lanza NotFoundException si no existe', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue(null);

      await expect(service.deleteStudyMaterial(profesor, 999)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rechaza si no es el autor', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        teacherId: 999,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });

      await expect(service.deleteStudyMaterial(profesor, 1)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('coherencia institucional de materiales', () => {
    const coherence = {
      group: { institutionId: 1, grade: { institutionId: 1 } },
      subject: { institutionId: 1, deletedAt: null },
      teacher: { institutionId: 1 },
    };
    const material = {
      id: 11,
      groupId: 5,
      subjectId: 3,
      teacherId: 99,
      group: { institutionId: 1, gradeId: 2 },
      filePath: 'study-materials/teacher-99/2026-01/file.pdf',
    };
    beforeEach(() => {
      // A simple FK to the teacher does not guarantee same institution.
      // Simulate the database rejecting the scoped query but finding the ID.
      prisma.studyMaterial.findUnique.mockResolvedValue(material);
      prisma.studyMaterial.findFirst.mockResolvedValue(null);
      prisma.studyMaterial.update.mockResolvedValue({
        id: 11,
        views: 1,
        downloads: 1,
      });
    });

    it('verifica todas las relaciones en el detalle antes de leer contenido', async () => {
      await expect(
        service.getStudyMaterial(secretaria, 11),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.studyMaterial.findFirst).toHaveBeenCalledWith({
        where: { id: 11, ...coherence, deletedAt: null },
        include: { group: true },
      });
      expect(prisma.studyMaterial.findUnique).toHaveBeenCalledWith({
        where: { id: 11 },
        select: { id: true },
      });
    });

    it('impide descargar el archivo de un registro incoherente', async () => {
      await expect(service.getStudyFile(secretaria, 11)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it.each(['view', 'download'])(
      'impide incrementar %s de un registro incoherente',
      async (metric) => {
        const operation =
          metric === 'view'
            ? service.incrementStudyViews(secretaria, 11)
            : service.incrementStudyDownloads(secretaria, 11);
        await expect(operation).rejects.toBeInstanceOf(ForbiddenException);
        expect(prisma.studyMaterial.update).not.toHaveBeenCalled();
      },
    );

    it('aplica el mismo filtro institucional a filas y total de la lista', async () => {
      prisma.studyMaterial.findMany.mockResolvedValue([]);
      prisma.studyMaterial.count.mockResolvedValue(0);
      await service.listStudyMaterials(secretaria);
      expect(prisma.studyMaterial.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ ...coherence, deletedAt: null }),
        }),
      );
      expect(prisma.studyMaterial.count).toHaveBeenCalledWith({
        where: expect.objectContaining({ ...coherence, deletedAt: null }),
      });
    });
  });

  describe('listStudyMaterials', () => {
    it('denies platform material listing before querying', async () => {
      await expect(service.listStudyMaterials(superAdmin)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.studyMaterial.findMany).not.toHaveBeenCalled();
    });

    it('retorna materiales del profesor por asignaciones', async () => {
      prisma.$queryRaw.mockResolvedValue([{ groupId: 5, subjectId: 3 }]);
      prisma.studyMaterial.findMany.mockResolvedValue([]);
      prisma.studyMaterial.count.mockResolvedValue(0);

      const result = await service.listStudyMaterials(profesor);

      expect(result.data).toEqual([]);
    });

    it('retorna materiales visibles para estudiante', async () => {
      prisma.studentGroup.findFirst.mockResolvedValue({
        group: {
          id: 5,
          gradeId: 2,
          nombre: 'A',
          grade: { nombre: 'Quinto' },
          subjects: [],
        },
      });
      prisma.studyMaterial.findMany.mockResolvedValue([]);
      prisma.studyMaterial.count.mockResolvedValue(0);

      const result = await service.listStudyMaterials(estudiante);

      expect(result.data).toEqual([]);
    });
  });

  describe('getStudyMaterial', () => {
    it('denies platform material detail before querying', async () => {
      await expect(service.getStudyMaterial(superAdmin, 1)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.studyMaterial.findFirst).not.toHaveBeenCalled();
      expect(prisma.studyMaterial.findUnique).not.toHaveBeenCalled();
    });

    it('lanza NotFoundException si no existe', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue(null);

      await expect(service.getStudyMaterial(profesor, 999)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rechaza si está fuera de la institución', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue(null);
      prisma.studyMaterial.findUnique.mockResolvedValue({ id: 1 });

      await expect(service.getStudyMaterial(profesor, 1)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('permite acceso a secretaria de misma institución', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });

      const result = await service.getStudyMaterial(secretaria, 1);

      expect(result.id).toBe(1);
    });

    it('permite acceso a profesor asignado', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);

      const result = await service.getStudyMaterial(profesor, 1);

      expect(result.id).toBe(1);
    });

    it('rechaza profesor no asignado', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });
      prisma.$queryRaw.mockResolvedValue([]);

      await expect(service.getStudyMaterial(profesor, 1)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('getStudyFile', () => {
    it('retorna contenido del archivo', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
        filePath: 'study-materials/teacher-5/file.pdf',
      });

      const result = await service.getStudyFile(secretaria, 1);

      expect(result.originalName).toBe('file.pdf');
      expect(result.mimeType).toBe('application/pdf');
    });

    it('lanza si material no tiene filePath', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
        filePath: null,
      });

      await expect(service.getStudyFile(secretaria, 1)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('incrementStudyViews', () => {
    it('incrementa views', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });
      prisma.studyMaterial.update.mockResolvedValue({
        id: 1,
        views: 5,
        downloads: 0,
      });

      const result = await service.incrementStudyViews(secretaria, 1);

      expect(result.views).toBe(5);
    });
  });

  describe('incrementStudyDownloads', () => {
    it('incrementa downloads', async () => {
      prisma.studyMaterial.findFirst.mockResolvedValue({
        id: 1,
        group: { institutionId: 1 },
        groupId: 5,
        subjectId: 3,
      });
      prisma.studyMaterial.update.mockResolvedValue({
        id: 1,
        views: 0,
        downloads: 3,
      });

      const result = await service.incrementStudyDownloads(secretaria, 1);

      expect(result.downloads).toBe(3);
    });
  });

  // ======================================================
  // Syllabus
  // ======================================================
  function mockSyllabusWriter() {
    // Real lock result shapes: principal/auth version, then school state.
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          id: profesor.userId,
          institutionId: profesor.institutionId,
          role: profesor.role,
          deletedAt: null,
          authVersion: 0,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: profesor.institutionId,
          activa: true,
          authVersion: 0,
          deletedAt: null,
        },
      ]);
  }

  describe('createSyllabus', () => {
    beforeEach(mockSyllabusWriter);
    it('crea temario', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.syllabus.create.mockResolvedValue({
        id: 1,
        title: 'Temario Mat',
      });
      prisma.academicPeriod.findMany.mockResolvedValue([]);

      const result = await service.createSyllabus(profesor, {
        groupId: 5,
        subjectId: 3,
        title: 'Temario Mat',
      });

      expect(result.title).toBe('Temario Mat');
    });

    it('rechaza si no es profesor', async () => {
      await expect(
        service.createSyllabus(secretaria, {
          groupId: 5,
          subjectId: 3,
          title: 'X',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateSyllabus', () => {
    beforeEach(mockSyllabusWriter);
    it('actualiza temario propio', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        groupId: 5,
        subjectId: 3,
        teacherId: profesor.userId,
        group: { institutionId: profesor.institutionId },
      });
      prisma.syllabus.update.mockResolvedValue({ id: 1, title: 'Editado' });

      const result = await service.updateSyllabus(profesor, 1, {
        title: 'Editado',
      });

      expect(result.title).toBe('Editado');
    });

    it('lanza NotFoundException si no existe', async () => {
      prisma.syllabus.findUnique.mockResolvedValue(null);

      await expect(service.updateSyllabus(profesor, 999, {})).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rechaza si no es el autor', async () => {
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        teacherId: 999,
        group: { institutionId: profesor.institutionId },
      });

      await expect(service.updateSyllabus(profesor, 1, {})).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rechaza temario de otra institucion (cross-tenant)', async () => {
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        teacherId: profesor.userId,
        group: { institutionId: 999 },
      });

      await expect(
        service.updateSyllabus(profesor, 1, { title: 'x' }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.syllabus.update).not.toHaveBeenCalled();
    });

    it('falla de forma segura si falta la relacion group', async () => {
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        teacherId: profesor.userId,
        group: null,
      });

      await expect(
        service.updateSyllabus(profesor, 1, { title: 'x' }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.syllabus.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteSyllabus', () => {
    beforeEach(mockSyllabusWriter);
    it('archiva temario propio sin borrar el registro', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        groupId: 5,
        subjectId: 3,
        teacherId: profesor.userId,
        group: { institutionId: profesor.institutionId },
      });
      prisma.syllabus.update.mockResolvedValue({ id: 1, status: 'ARCHIVADO' });

      const result = await service.deleteSyllabus(profesor, 1);

      expect(result).toEqual({ deleted: true, archived: true });
      expect(prisma.syllabus.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'ARCHIVADO' }),
        }),
      );
      expect(prisma.syllabus.delete).not.toHaveBeenCalled();
    });

    it('lanza NotFoundException si no existe', async () => {
      prisma.syllabus.findUnique.mockResolvedValue(null);

      await expect(service.deleteSyllabus(profesor, 999)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rechaza temario de otra institucion (cross-tenant)', async () => {
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        teacherId: profesor.userId,
        group: { institutionId: 999 },
      });

      await expect(service.deleteSyllabus(profesor, 1)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.syllabus.delete).not.toHaveBeenCalled();
    });

    it('falla de forma segura si falta la relacion group', async () => {
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        teacherId: profesor.userId,
        group: null,
      });

      await expect(service.deleteSyllabus(profesor, 1)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.syllabus.delete).not.toHaveBeenCalled();
    });
  });

  describe('listSyllabi', () => {
    it('scopes secretary history to coherent school references without hiding retired subjects', async () => {
      prisma.syllabus.findMany.mockResolvedValue([]);
      await service.listSyllabi(secretaria);
      expect(prisma.syllabus.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            group: { institutionId: 1, grade: { institutionId: 1 } },
            subject: { institutionId: 1 },
            teacher: { institutionId: 1 },
          },
        }),
      );
    });

    it('retorna todos los temarios para secretaria', async () => {
      prisma.syllabus.findMany.mockResolvedValue([{ id: 1 }]);

      const result = await service.listSyllabi(secretaria);

      expect(result).toHaveLength(1);
    });

    it('retorna temarios del profesor por asignaciones', async () => {
      prisma.$queryRaw.mockResolvedValue([{ groupId: 5, subjectId: 3 }]);
      prisma.syllabus.findMany.mockResolvedValue([]);

      const result = await service.listSyllabi(profesor);

      expect(result).toEqual([]);
    });

    it('retorna temarios visibles para estudiante', async () => {
      prisma.studentGroup.findFirst.mockResolvedValue({
        group: {
          id: 5,
          gradeId: 2,
          nombre: 'A',
          grade: { nombre: 'Quinto' },
          subjects: [{ subject: { id: 3, nombre: 'Matemáticas' } }],
        },
      });
      prisma.syllabus.findMany.mockResolvedValue([]);

      const result = await service.listSyllabi(estudiante);

      expect(result).toEqual([]);
      expect(prisma.syllabus.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            groupId: 5,
            subjectId: { in: [3] },
            status: 'ACTIVO',
          }),
        }),
      );
    });
  });

  describe('getSyllabus', () => {
    it('rejects incoherent secretary detail without loading unscoped content', async () => {
      prisma.syllabus.findFirst.mockResolvedValue(null);
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 7,
        group: { institutionId: 1 },
        title: 'Incoherent foreign subject',
      });
      await expect(service.getSyllabus(secretaria, 7)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.syllabus.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 7,
            group: { institutionId: 1, grade: { institutionId: 1 } },
            subject: { institutionId: 1 },
            teacher: { institutionId: 1 },
          },
        }),
      );
      expect(prisma.syllabus.findUnique).toHaveBeenCalledWith({
        where: { id: 7 },
        select: { id: true },
      });
    });

    it('reads only syllabus identity before checking the teacher curriculum and scoped detail', async () => {
      const row = {
        id: 7,
        groupId: 5,
        subjectId: 3,
        teacherId: profesor.userId,
        group: { institutionId: 1 },
        teacher: { institutionId: 1 },
        status: 'ARCHIVADO',
        title: 'Own archived syllabus',
      };
      prisma.syllabus.findUnique.mockResolvedValue(row);
      prisma.syllabus.findFirst.mockResolvedValue(row);
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      expect(await service.getSyllabus(profesor, 7)).toMatchObject({
        id: 7,
        status: 'ARCHIVADO',
      });
      expect(prisma.syllabus.findUnique).toHaveBeenCalledWith({
        where: { id: 7 },
        select: {
          groupId: true,
          subjectId: true,
          group: { select: { institutionId: true } },
        },
      });
      expect(prisma.syllabus.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 7,
            group: { institutionId: 1, grade: { institutionId: 1 } },
            subject: { institutionId: 1, deletedAt: null },
            teacher: { institutionId: 1 },
            OR: [{ teacherId: profesor.userId }, { status: 'ACTIVO' }],
          },
        }),
      );
    });

    it('denies platform syllabus detail before querying', async () => {
      await expect(service.getSyllabus(superAdmin, 1)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.syllabus.findUnique).not.toHaveBeenCalled();
    });

    it('lanza NotFoundException si no existe', async () => {
      prisma.syllabus.findUnique.mockResolvedValue(null);

      await expect(service.getSyllabus(profesor, 999)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rechaza si fuera de institución', async () => {
      prisma.syllabus.findUnique.mockResolvedValue({
        id: 1,
        group: { institutionId: 99 },
      });

      await expect(service.getSyllabus(profesor, 1)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  // ======================================================
  // Group Info (Leagues)
  // ======================================================
  describe('getGroupInfo', () => {
    it('acota el detalle del alumno a su matrícula vigente, con grado e institución coherentes', async () => {
      prisma.group.findFirst.mockResolvedValue(null);
      await expect(service.getGroupInfo(estudiante, 7)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.group.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: 7,
            institutionId: 1,
            grade: { institutionId: 1 },
            students: {
              some: expect.objectContaining({
                studentId: estudiante.userId,
                deletedAt: null,
                status: 'ACTIVE',
                endedAt: null,
                academicPeriod: { institutionId: 1, estado: 'ACTIVE' },
              }),
            },
          }),
        }),
      );
      expect(prisma.groupInfo.findUnique).not.toHaveBeenCalled();
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'RepeatableRead',
      });
    });

    it('acota al profesor por dirección o currículo vigente, sin confiar en punteros legados', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { groupId: 5, subjectId: 2, curriculumActive: true },
      ]);
      prisma.group.findFirst.mockResolvedValue({ id: 5 });
      prisma.groupInfo.findUnique.mockResolvedValue(null);
      await service.getGroupInfo(profesor, 5);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(prisma.group.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: 5,
            institutionId: 1,
            grade: { institutionId: 1 },
            OR: [{ directorId: profesor.userId }, { id: { in: [5] } }],
          }),
        }),
      );
    });

    it('retorna info del grupo', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 5 });
      prisma.groupInfo.findUnique.mockResolvedValue({
        groupId: 5,
        summary: 'Resumen',
        infoHighlights: [{ texto: 'H1', orden: 0 }],
        infoMetrics: [
          { etiqueta: 'prom', valor: '4.5', orden: 0 },
          { etiqueta: 'asistencia', valor: '0', orden: 1 },
          { etiqueta: 'legacy', valor: 'N/A', orden: 2 },
          { etiqueta: 'empty', valor: '', orden: 3 },
          { etiqueta: 'nonfinite', valor: 'Infinity', orden: 4 },
        ],
        infoLinks: [{ url: 'https://example.com', orden: 0 }],
      });

      const result = await service.getGroupInfo(secretaria, 5);

      expect(result.summary).toBe('Resumen');
      expect(result.highlights).toEqual(['H1']);
      expect(result.metrics).toEqual({
        prom: 4.5,
        asistencia: 0,
        legacy: 'N/A',
        empty: '',
        nonfinite: 'Infinity',
      });
      expect(result.links).toEqual(['https://example.com']);
    });

    it('retorna valores por defecto si no hay info', async () => {
      prisma.group.findFirst.mockResolvedValue({ id: 5 });
      prisma.groupInfo.findUnique.mockResolvedValue(null);

      const result = await service.getGroupInfo(secretaria, 5);

      expect(result.summary).toBeNull();
      expect(result.highlights).toEqual([]);
    });

    it('lanza NotFoundException si grupo no existe', async () => {
      prisma.group.findFirst.mockResolvedValue(null);

      await expect(service.getGroupInfo(secretaria, 999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateGroupInfo', () => {
    function lockDirector(directorId: number | null) {
      mockSyllabusWriter();
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 5, directorId }]);
    }

    it('actualiza info como director del grupo', async () => {
      lockDirector(profesor.userId);
      prisma.groupInfo.upsert.mockResolvedValue({});
      // Mock getGroupInfo result after update
      prisma.groupInfo.findUnique.mockResolvedValue({
        groupId: 5,
        summary: 'Nuevo',
        infoHighlights: [],
        infoMetrics: [],
        infoLinks: [],
      });

      const result = await service.updateGroupInfo(profesor, 5, {
        summary: 'Nuevo',
      });

      expect(result.summary).toBe('Nuevo');
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
      expect(prisma.groupInfo.upsert).toHaveBeenCalledWith({
        where: { groupId: 5 },
        update: { summary: 'Nuevo' },
        create: { groupId: 5, summary: 'Nuevo' },
      });
    });

    it('rechaza si no es director', async () => {
      lockDirector(999);

      await expect(
        service.updateGroupInfo(profesor, 5, { summary: 'X' }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.groupInfo.upsert).not.toHaveBeenCalled();
    });

    it('rechaza cuenta revocada antes de escribir', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([
        {
          id: profesor.userId,
          institutionId: profesor.institutionId,
          role: profesor.role,
          deletedAt: null,
          authVersion: 1,
        },
      ]);
      await expect(
        service.updateGroupInfo(profesor, 5, { summary: 'X' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.groupInfo.upsert).not.toHaveBeenCalled();
    });

    it('rechaza un grupo ajeno o eliminado tras bloquear el colegio', async () => {
      mockSyllabusWriter();
      prisma.$queryRaw.mockResolvedValueOnce([]);
      await expect(
        service.updateGroupInfo(profesor, 5, { summary: 'X' }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.groupInfo.upsert).not.toHaveBeenCalled();
    });

    it('propaga el fallo de un hijo en la transacción sin devolver un resultado parcial', async () => {
      lockDirector(profesor.userId);
      prisma.groupInfo.upsert.mockResolvedValue({});
      prisma.groupInfoLink.deleteMany.mockResolvedValue({});
      prisma.groupInfoLink.createMany.mockRejectedValueOnce(
        new Error('fixture failure'),
      );
      await expect(
        service.updateGroupInfo(profesor, 5, {
          summary: 'X',
          links: ['https://fixture.invalid'],
        }),
      ).rejects.toThrow('fixture failure');
      expect(prisma.groupInfo.findUnique).not.toHaveBeenCalled();
    });

    it('sincroniza highlights', async () => {
      lockDirector(profesor.userId);
      prisma.groupInfo.upsert.mockResolvedValue({});
      prisma.groupInfoHighlight.deleteMany.mockResolvedValue({});
      prisma.groupInfoHighlight.createMany.mockResolvedValue({});
      prisma.groupInfo.findUnique.mockResolvedValue({
        groupId: 5,
        summary: null,
        infoHighlights: [{ texto: 'H1', orden: 0 }],
        infoMetrics: [],
        infoLinks: [],
      });

      const result = await service.updateGroupInfo(profesor, 5, {
        highlights: ['H1'],
      });

      expect(result.highlights).toEqual(['H1']);
    });
  });

  describe('listGradeLeagues', () => {
    it('usa el mismo permiso para el listado de grado y no carga textos de otros grupos', async () => {
      prisma.group.findMany.mockResolvedValue([]);
      prisma.$queryRaw.mockResolvedValue([
        { groupId: 5, subjectId: 2, curriculumActive: true },
        { groupId: 5, subjectId: 3, curriculumActive: true },
      ]);
      await expect(service.listGradeLeagues(profesor, 9)).resolves.toEqual([]);
      expect(prisma.group.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            gradeId: 9,
            institutionId: 1,
            grade: { institutionId: 1 },
            OR: [{ directorId: profesor.userId }, { id: { in: [5] } }],
          }),
        }),
      );
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'RepeatableRead',
      });
    });

    it('la matrícula vigente también acota el listado del alumno', async () => {
      prisma.group.findMany.mockResolvedValue([]);
      await service.listGradeLeagues(estudiante, 9);
      expect(prisma.group.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            gradeId: 9,
            institutionId: 1,
            grade: { institutionId: 1 },
            students: {
              some: expect.objectContaining({
                studentId: estudiante.userId,
                status: 'ACTIVE',
              }),
            },
          }),
        }),
      );
    });

    it('retorna ligas del grado', async () => {
      prisma.group.findMany.mockResolvedValue([
        {
          id: 5,
          nombre: '1A',
          info: {
            summary: 'S',
            infoHighlights: [],
            infoMetrics: [{ etiqueta: 'asistencia', valor: '0', orden: 0 }],
            infoLinks: [],
          },
        },
        {
          id: 6,
          nombre: '1B',
          info: null,
        },
      ]);

      const result = await service.listGradeLeagues(secretaria, 1);

      expect(result).toHaveLength(2);
      expect(result[0].info.summary).toBe('S');
      expect(result[0].info.metrics).toEqual({ asistencia: 0 });
      expect(result[1].info.summary).toBeNull();
    });
  });
});
