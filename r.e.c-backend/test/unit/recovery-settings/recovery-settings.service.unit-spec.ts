import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { RecoverySettingsService } from '../../../src/recovery-settings/recovery-settings.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';
import {
  stageRecoveryFile,
  readRecoveryFile,
  discardUnpublishedRecoveryFile,
} from '../../../src/common/utils/recovery-files';
import { Actor } from '../../../src/common/tenant';

jest.mock('../../../src/common/utils/recovery-files', () => {
  const actual = jest.requireActual<
    typeof import('../../../src/common/utils/recovery-files')
  >('../../../src/common/utils/recovery-files');
  return {
    ...actual,
    stageRecoveryFile: jest.fn().mockResolvedValue({
      filePath: 'schedules/period-1/test.pdf',
      diskPath: '/local/test.pdf',
    }),
    readRecoveryFile: jest.fn().mockResolvedValue(Buffer.from('schedule-data')),
    discardUnpublishedRecoveryFile: jest.fn().mockResolvedValue(undefined),
  };
});

describe('RecoverySettingsService (unit)', () => {
  const prisma = {
    academicPeriod: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    recoveryConfig: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
    recoverySchedule: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
  };

  let service: RecoverySettingsService;

  const secretaria: Actor = {
    userId: 10,
    role: UserRole.SECRETARIA,
    institutionId: 1,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(stageRecoveryFile).mockResolvedValue({
      filePath: 'schedules/period-1/test.pdf',
      diskPath: '/local/test.pdf',
    });
    jest
      .mocked(readRecoveryFile)
      .mockResolvedValue(Buffer.from('schedule-data'));
    jest.mocked(discardUnpublishedRecoveryFile).mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(
      async (work: (tx: typeof prisma) => Promise<unknown>) => {
        prisma.$queryRaw
          .mockResolvedValueOnce([
            {
              id: 10,
              role: 'SECRETARIA',
              institutionId: 1,
              deletedAt: null,
              authVersion: 0,
            },
          ])
          .mockResolvedValueOnce([
            { id: 1, activa: true, deletedAt: null, authVersion: 0 },
          ]);
        return work(prisma);
      },
    );
    service = new RecoverySettingsService(prisma as never);
  });

  describe('ambigüedad de períodos activos', () => {
    const file = {
      originalname: 'horario.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7 horario'),
    };
    const periods = [{ id: 1 }, { id: 2 }];

    beforeEach(() => {
      prisma.academicPeriod.findMany.mockResolvedValue(periods);
      prisma.recoverySchedule.findUnique.mockResolvedValue({
        originalName: 'horario.pdf',
        mimeType: 'application/pdf',
        filePath: 'schedules/period-1/test.pdf',
      });
      prisma.recoverySchedule.upsert.mockResolvedValue({
        id: 1,
        originalName: 'horario.pdf',
        mimeType: 'application/pdf',
        uploadedAt: new Date(),
      });
    });

    it('rechaza una ventana ambigua en una sola consulta', async () => {
      prisma.$queryRaw.mockResolvedValue(
        periods.map((p) => ({ ...p, startAt: null, endAt: null })),
      );
      await expect(service.getPeriod(secretaria)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('no configura aunque el cliente indique uno de los períodos', async () => {
      await expect(
        service.setPeriod(secretaria, '2026-03-01', '2026-04-01', 1),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.recoveryConfig.upsert).not.toHaveBeenCalled();
    });

    it('no descarga un horario elegido arbitrariamente', async () => {
      await expect(service.getScheduleFile(secretaria)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.recoverySchedule.findUnique).not.toHaveBeenCalled();
      expect(readRecoveryFile).not.toHaveBeenCalled();
    });

    it('no prepara ni publica archivos con período ambiguo', async () => {
      await expect(
        service.uploadSchedule(secretaria, file),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(stageRecoveryFile).not.toHaveBeenCalled();
      expect(prisma.recoverySchedule.upsert).not.toHaveBeenCalled();
    });

    it('descarta el archivo preparado si aparece ambigüedad antes de publicar', async () => {
      prisma.academicPeriod.findMany.mockResolvedValueOnce([periods[0]]);
      await expect(
        service.uploadSchedule(secretaria, file),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(stageRecoveryFile).toHaveBeenCalledTimes(1);
      expect(prisma.recoverySchedule.upsert).not.toHaveBeenCalled();
      expect(discardUnpublishedRecoveryFile).toHaveBeenCalledWith(
        {
          filePath: 'schedules/period-1/test.pdf',
          diskPath: '/local/test.pdf',
        },
        expect.any(Function),
      );
    });
  });

  // ======================================================
  // getPeriod
  // ======================================================
  describe('getPeriod', () => {
    it('retorna período de recuperación desde config', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);
      const start = new Date('2026-03-01');
      const end = new Date('2026-04-01');
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, startAt: start, endAt: end },
      ]);

      const result = await service.getPeriod(secretaria);

      expect(result.startAt).toBe(start.toISOString());
      expect(result.endAt).toBe(end.toISOString());
    });

    it('retorna valores por defecto si no hay período académico', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      const result = await service.getPeriod(secretaria);

      expect(result.active).toBe(false);
      expect(result.startAt).toBeNull();
    });

    it('retorna valores por defecto si no hay config', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { id: 1, startAt: null, endAt: null },
      ]);

      const result = await service.getPeriod(secretaria);

      expect(result).toEqual({
        academicPeriodId: 1,
        active: false,
        startAt: null,
        endAt: null,
      });
    });
  });

  // ======================================================
  // setPeriod
  // ======================================================
  describe('setPeriod', () => {
    it('crea config nueva', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.recoveryConfig.findUnique.mockResolvedValue(null);
      prisma.recoveryConfig.findFirst.mockResolvedValue(null);
      prisma.recoveryConfig.create.mockResolvedValue({});

      const result = await service.setPeriod(
        secretaria,
        '2026-03-01T00:00:00Z',
        '2026-04-01T00:00:00Z',
      );

      expect(result.startAt).toContain('2026-03');
    });

    it('actualiza config existente', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.recoveryConfig.findUnique.mockResolvedValue({ id: 10 });
      prisma.recoveryConfig.update.mockResolvedValue({});

      const result = await service.setPeriod(
        secretaria,
        '2026-03-01T00:00:00Z',
        '2026-04-01T00:00:00Z',
      );

      expect(result.startAt).toContain('2026-03');
    });

    it('rechaza si no hay período académico activo', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([]);

      await expect(
        service.setPeriod(secretaria, '2026-03-01', '2026-04-01'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza si fecha fin <= fecha inicio', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);

      await expect(
        service.setPeriod(
          secretaria,
          '2026-04-01T00:00:00Z',
          '2026-03-01T00:00:00Z',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza fechas inválidas', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);

      await expect(
        service.setPeriod(secretaria, 'invalid', 'invalid'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ======================================================
  // getScheduleFile
  // ======================================================
  describe('getScheduleFile', () => {
    it('retorna archivo de horario', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.recoverySchedule.findUnique.mockResolvedValue({
        originalName: 'horario.pdf',
        mimeType: 'application/pdf',
        filePath: 'schedules/test.pdf',
      });

      const result = await service.getScheduleFile(secretaria);

      expect(result.originalName).toBe('horario.pdf');
      expect(result.mimeType).toBe('application/pdf');
    });

    it('lanza si no hay período activo', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([]);

      await expect(service.getScheduleFile(secretaria)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lanza si no hay horario cargado', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.recoverySchedule.findUnique.mockResolvedValue(null);

      await expect(service.getScheduleFile(secretaria)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ======================================================
  // uploadSchedule
  // ======================================================
  describe('uploadSchedule', () => {
    it('sube horario nuevo', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.recoverySchedule.findUnique.mockResolvedValue(null);
      prisma.recoverySchedule.findFirst.mockResolvedValue(null);
      prisma.recoverySchedule.upsert.mockResolvedValue({
        id: 1,
        originalName: 'horario.pdf',
        mimeType: 'application/pdf',
        uploadedAt: new Date('2026-03-01'),
      });

      const result = await service.uploadSchedule(secretaria, {
        originalname: 'horario.pdf',
        mimetype: 'application/pdf',
        buffer: Buffer.from('%PDF-1.7 horario'),
      });

      expect(result.originalName).toBe('horario.pdf');
    });

    it('actualiza horario existente', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);
      prisma.recoverySchedule.findUnique.mockResolvedValue({ id: 5 });
      prisma.recoverySchedule.upsert.mockResolvedValue({
        id: 5,
        originalName: 'nuevo.pdf',
        mimeType: 'application/pdf',
        uploadedAt: new Date('2026-03-02'),
      });

      const result = await service.uploadSchedule(secretaria, {
        originalname: 'nuevo.pdf',
        mimetype: 'application/pdf',
        buffer: Buffer.from('%PDF-1.7 nuevo'),
      });

      expect(result.originalName).toBe('nuevo.pdf');
    });

    it('rechaza si no hay período activo', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([]);

      await expect(
        service.uploadSchedule(secretaria, {
          originalname: 'x.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.alloc(100),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza archivo inválido', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);

      await expect(
        service.uploadSchedule(secretaria, {
          originalname: '',
          mimetype: '',
          buffer: null as never,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza archivo que excede 10MB', async () => {
      prisma.academicPeriod.findMany.mockResolvedValue([{ id: 1 }]);

      await expect(
        service.uploadSchedule(secretaria, {
          originalname: 'big.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.alloc(11 * 1024 * 1024),
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
