import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { withInstitutionPeriodLock } from '../common/academic-period-activation';
import { activeRecoveryWindow } from '../common/recovery-window';
import { uniqueActivePeriod } from '../common/academic-offering-write';
import { UserRole } from '../users/dto/user-role.enum';
import {
  discardUnpublishedRecoveryFile,
  readRecoveryFile,
  recoveryScheduleDirectory,
  stageRecoveryFile,
  validateRecoveryUpload,
} from '../common/utils/recovery-files';
import { isRecoveryScheduleMimeType } from '../common/utils/recovery-download';
import * as path from 'node:path';

import { isRecoveryWindowActive } from '../recovery/recovery.utils';

type RecoveryPeriodView = {
  academicPeriodId: number | null;
  active: boolean;
  startAt: string | null;
  endAt: string | null;
};

type RecoveryScheduleMeta = {
  id: number;
  originalName: string;
  mimeType: string;
  uploadedAt: string;
};

import { Actor } from '../common/tenant';
import { TenantScopedService } from '../common/tenant-scoped.service';

@Injectable()
export class RecoverySettingsService extends TenantScopedService {
  private readonly logger = new Logger(RecoverySettingsService.name);
  private readonly uploadsRoot = path.join(
    process.cwd(),
    'uploads',
    'recovery',
  );

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  private async getActiveAcademicPeriodId(
    actor: Actor,
    db: Pick<Prisma.TransactionClient, 'academicPeriod'> = this.prisma,
  ) {
    const institutionId = this.getActorInstitutionId(actor);
    const periods = await db.academicPeriod.findMany({
      where: { estado: 'ACTIVE', institutionId },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 2,
    });
    return uniqueActivePeriod(periods)?.id ?? null;
  }

  async getPeriod(actor: Actor): Promise<RecoveryPeriodView> {
    const config = await activeRecoveryWindow(
      this.prisma,
      this.getActorInstitutionId(actor),
    );
    if (!config?.startAt || !config.endAt) {
      return {
        academicPeriodId: config?.id ?? null,
        active: false,
        startAt: null,
        endAt: null,
      };
    }

    const active = isRecoveryWindowActive(config.startAt, config.endAt);
    return {
      academicPeriodId: config.id,
      active,
      startAt: config.startAt.toISOString(),
      endAt: config.endAt.toISOString(),
    };
  }

  async setPeriod(
    actor: Actor,
    startAt: string,
    endAt: string,
    expectedAcademicPeriodId?: number,
  ): Promise<RecoveryPeriodView> {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException(
        'Solo Secretaría configura el periodo de recuperación',
      );
    const school = this.getActorInstitutionId(actor);
    const start = new Date(startAt);
    const end = new Date(endAt);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Fechas inválidas');
    }

    if (end.getTime() <= start.getTime()) {
      throw new BadRequestException(
        'La fecha fin debe ser posterior a la fecha inicio',
      );
    }

    const academicPeriodId = await withInstitutionPeriodLock(
      this.prisma,
      actor,
      school,
      async (tx) => {
        const activePeriodId = await this.getActiveAcademicPeriodId(actor, tx);
        if (!activePeriodId)
          throw new BadRequestException(
            'No existe período académico activo para configurar recuperación',
          );
        if (
          expectedAcademicPeriodId !== undefined &&
          expectedAcademicPeriodId !== activePeriodId
        )
          throw new ConflictException(
            'El período académico cambió. Actualiza la configuración antes de guardar.',
          );
        const data = { startAt: start, endAt: end, updatedById: actor.userId };
        await tx.recoveryConfig.upsert({
          where: { academicPeriodId: activePeriodId },
          create: { ...data, academicPeriodId: activePeriodId },
          update: data,
        });
        return activePeriodId;
      },
    );

    return {
      academicPeriodId,
      active: isRecoveryWindowActive(start, end),
      startAt: start.toISOString(),
      endAt: end.toISOString(),
    };
  }

  async getScheduleFile(
    actor: Actor,
  ): Promise<{ originalName: string; mimeType: string; fileContent: Buffer }> {
    const activePeriodId = await this.getActiveAcademicPeriodId(actor);
    if (!activePeriodId) {
      throw new NotFoundException('No hay período académico activo');
    }

    const schedule = await this.prisma.recoverySchedule.findUnique({
      where: { academicPeriodId: activePeriodId },
      select: { originalName: true, mimeType: true, filePath: true },
    });

    if (!schedule) {
      throw new NotFoundException('No hay horario de recuperación cargado');
    }

    try {
      // Flat schedules/<file> is retained for legacy rows. Reject ambiguous
      // shared legacy pointers rather than disclose another period's file.
      const normalized = schedule.filePath.replaceAll('\\', '/');
      if (
        /^schedules\/[^/]+$/.test(normalized) &&
        (await this.prisma.recoverySchedule.findFirst({
          where: {
            academicPeriodId: { not: activePeriodId },
            filePath: { in: [normalized, normalized.replaceAll('/', '\\')] },
          },
          select: { id: true },
        }))
      )
        throw new Error('Ambiguous legacy schedule path');
      // Newly published files have an exact period directory.
      const fileContent = await readRecoveryFile(
        this.uploadsRoot,
        schedule.filePath,
        [recoveryScheduleDirectory(activePeriodId), 'schedules'],
      );
      return {
        originalName: schedule.originalName,
        mimeType: schedule.mimeType,
        fileContent,
      };
    } catch {
      this.logger.warn(
        `Archivo de horario no accesible para período ${activePeriodId}`,
      );
      throw new NotFoundException(
        'El archivo de horario no se encuentra en el servidor',
      );
    }
  }

  async uploadSchedule(
    actor: Actor,
    file: { originalname: string; mimetype: string; buffer: Buffer },
  ): Promise<RecoveryScheduleMeta> {
    if (actor.role !== UserRole.SECRETARIA)
      throw new ForbiddenException(
        'Solo Secretaría carga el horario de recuperación',
      );
    const school = this.getActorInstitutionId(actor);
    const activePeriodId = await this.getActiveAcademicPeriodId(actor);
    if (!activePeriodId) {
      throw new BadRequestException(
        'No existe período académico activo para cargar el horario',
      );
    }

    const input = validateRecoveryUpload(file, isRecoveryScheduleMimeType);
    const staged = await stageRecoveryFile(
      this.uploadsRoot,
      recoveryScheduleDirectory(activePeriodId),
      input,
    );

    // Disk I/O stays outside the database lock. If the period changed while
    // uploading, do not publish the file to a new or closed semester.
    const saved = await withInstitutionPeriodLock(
      this.prisma,
      actor,
      school,
      async (tx) => {
        if (
          (await this.getActiveAcademicPeriodId(actor, tx)) !== activePeriodId
        )
          throw new ConflictException(
            'El período académico cambió. Vuelve a cargar el horario.',
          );
        const data = {
          originalName: input.originalName,
          mimeType: input.mimeType,
          filePath: staged.filePath,
          uploadedById: actor.userId,
        };
        return tx.recoverySchedule.upsert({
          where: { academicPeriodId: activePeriodId },
          create: { ...data, academicPeriodId: activePeriodId },
          update: { ...data, uploadedAt: new Date() },
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            uploadedAt: true,
          },
        });
      },
    ).catch(async (error) => {
      // A failed new file has no published reference; do not remove old
      // files here (another reader may still be downloading them).
      await discardUnpublishedRecoveryFile(staged, async (filePath) =>
        Boolean(
          await this.prisma.recoverySchedule.findFirst({
            where: { filePath },
            select: { id: true },
          }),
        ),
      );
      throw error;
    });

    return {
      id: saved.id,
      originalName: saved.originalName,
      mimeType: saved.mimeType,
      uploadedAt: saved.uploadedAt.toISOString(),
    };
  }
}
