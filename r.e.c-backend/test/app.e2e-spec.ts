import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { AppModule } from './../src/app.module';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../src/prisma/prisma.service';
import { UserRole } from '../src/users/dto/user-role.enum';
import { removeSyntheticGroupRows } from './e2e/disposable-catalog-cleanup';
import { assertE2eDatabase } from './e2e/assert-e2e-database';
import { assertPrismaDisposableConnection } from './helpers/assert-prisma-disposable-connection';
import { verifyDisposableConnections } from './helpers/verify-disposable-connection';

type PerformanceResponseBody = {
  groupId: number;
  promedioGeneral: number | null;
  leagueScore: number;
};

type RecoveryConfigResponseBody = {
  startAt: string;
  endAt: string;
};

function asPerformanceResponseBody(value: unknown): PerformanceResponseBody {
  if (
    typeof value === 'object' &&
    value !== null &&
    'groupId' in value &&
    'promedioGeneral' in value &&
    'leagueScore' in value
  ) {
    const candidate = value;
    if (
      typeof candidate.groupId === 'number' &&
      (typeof candidate.promedioGeneral === 'number' ||
        candidate.promedioGeneral === null) &&
      typeof candidate.leagueScore === 'number'
    ) {
      return {
        groupId: candidate.groupId,
        promedioGeneral: candidate.promedioGeneral,
        leagueScore: candidate.leagueScore,
      };
    }
  }

  throw new Error('Respuesta de performance inválida');
}

function asRecoveryConfigResponseBody(
  value: unknown,
): RecoveryConfigResponseBody {
  if (
    typeof value === 'object' &&
    value !== null &&
    'startAt' in value &&
    'endAt' in value
  ) {
    const candidate = value;
    if (
      typeof candidate.startAt === 'string' &&
      typeof candidate.endAt === 'string'
    ) {
      return {
        startAt: candidate.startAt,
        endAt: candidate.endAt,
      };
    }
  }

  throw new Error('Respuesta de recovery config inválida');
}

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cleanupAllowed = false;
  let jwtService: JwtService;

  const runId = Date.now();
  const names = {
    grade: `E2E_GRADE_${runId}`,
    group: `E2E_GROUP_${runId}`,
    subject: `E2E_SUBJECT_${runId}`,
  };

  let secretariaId = 0;
  let profesorId = 0;
  let estudianteId = 0;
  let groupId = 0;
  let academicPeriodId = 0;
  let institutionId = 0;

  const tokenFor = (userId: number, role: UserRole) =>
    jwtService.sign(
      {
        sub: userId,
        role,
        email: `${role.toLowerCase()}@e2e.test`,
        institutionId,
      },
      {
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
        expiresIn: process.env.JWT_EXPIRES ?? '15m',
      },
    );

  beforeAll(async () => {
    const target = assertE2eDatabase();
    await verifyDisposableConnections(target, [
      process.env.DATABASE_URL!,
      process.env.DATABASE_DIRECT_URL!,
    ]);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ forceCloseConnections: true });
    await app.init();
    await app.listen(0, '127.0.0.1');

    prisma = app.get(PrismaService);
    await assertPrismaDisposableConnection(prisma, target);
    cleanupAllowed = true;
    jwtService = new JwtService({ secret: process.env.JWT_SECRET });

    const institution = await prisma.institution.create({
      data: {
        nombre: `E2E Institution ${runId}`,
        slug: `e2e-inst-${runId}`,
      },
    });
    institutionId = institution.id;

    const academicPeriod = await prisma.academicPeriod.create({
      data: {
        institutionId,
        nombre: `E2E Period ${runId}`,
        codigo: `E2E-P-${runId}`,
        tipo: 'TERM',
        estado: 'ACTIVE',
        fechaInicio: new Date(Date.now() - 86_400_000),
        fechaFin: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    academicPeriodId = academicPeriod.id;

    const password = await bcrypt.hash('E2e-Password-1', 12);
    const secretaria = await prisma.user.create({
      data: {
        institutionId,
        nombres: 'E2E',
        apellidos: 'Secretaria',
        email: `e2e.secretaria.${runId}@test.dev`,
        password,
        role: 'SECRETARIA',
      },
    });
    secretariaId = secretaria.id;

    const profesor = await prisma.user.create({
      data: {
        institutionId,
        nombres: 'E2E',
        apellidos: 'Profesor',
        email: `e2e.profesor.${runId}@test.dev`,
        password,
        role: 'PROFESOR',
      },
    });
    profesorId = profesor.id;

    const estudiante = await prisma.user.create({
      data: {
        institutionId,
        nombres: 'E2E',
        apellidos: 'Estudiante',
        email: `e2e.estudiante.${runId}@test.dev`,
        password,
        role: 'ESTUDIANTE',
      },
    });
    estudianteId = estudiante.id;

    const grade = await prisma.grade.create({
      data: { institutionId, nombre: names.grade },
    });
    const group = await prisma.group.create({
      data: { institutionId, nombre: names.group, gradeId: grade.id },
    });
    groupId = group.id;

    const subject = await prisma.subject.create({
      data: {
        institutionId,
        nombre: names.subject,
        codigo: `E2E-${runId}`,
      },
    });

    await prisma.groupSubject.create({
      data: { groupId, subjectId: subject.id },
    });
    await prisma.teacherAssignment.create({
      data: {
        teacherId: profesorId,
        groupId,
        subjectId: subject.id,
      },
    });
  });

  afterAll(async () => {
    try {
      if (!prisma || !cleanupAllowed) return;
      await assertPrismaDisposableConnection(prisma, assertE2eDatabase());
      await prisma.teacherAssignment.deleteMany({
        where: { teacherId: profesorId, groupId },
      });

      if (academicPeriodId) {
        await prisma.recoveryConfig.deleteMany({
          where: { academicPeriodId },
        });
        await prisma.recoverySchedule.deleteMany({
          where: { academicPeriodId },
        });
      }

      if (institutionId && groupId) {
        await prisma.$transaction((tx) =>
          removeSyntheticGroupRows(tx, institutionId, [groupId]),
        );
      }
      await prisma.subject.deleteMany({ where: { nombre: names.subject } });
      await prisma.grade.deleteMany({ where: { nombre: names.grade } });

      await prisma.user.deleteMany({
        where: {
          id: { in: [secretariaId, profesorId, estudianteId] },
        },
      });

      if (academicPeriodId) {
        await prisma.academicPeriod.deleteMany({
          where: { id: academicPeriodId },
        });
      }

      if (institutionId) {
        await prisma.institutionGradingPolicy.deleteMany({
          where: { institutionId },
        });
        await prisma.institution.deleteMany({
          where: { id: institutionId },
        });
      }
    } finally {
      await app?.close();
    }
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect(
        'R.E.C Backend API is running. Please refer to the documentation for available endpoints.',
      );
  });

  it('POST /recovery/config requires auth', () => {
    return request(app.getHttpServer())
      .post('/recovery/config')
      .send({
        startAt: new Date(Date.now() - 60_000).toISOString(),
        endAt: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(401);
  });

  it('POST /recovery/config rejects ESTUDIANTE and PROFESOR, allows SECRETARIA', async () => {
    const payload = {
      startAt: new Date(Date.now() - 60_000).toISOString(),
      endAt: new Date(Date.now() + 86_400_000).toISOString(),
    };

    await request(app.getHttpServer())
      .post('/recovery/config')
      .set(
        'Authorization',
        `Bearer ${tokenFor(estudianteId, UserRole.ESTUDIANTE)}`,
      )
      .send(payload)
      .expect(403);

    await request(app.getHttpServer())
      .post('/recovery/config')
      .set('Authorization', `Bearer ${tokenFor(profesorId, UserRole.PROFESOR)}`)
      .send(payload)
      .expect(403);

    const res = await request(app.getHttpServer())
      .post('/recovery/config')
      .set(
        'Authorization',
        `Bearer ${tokenFor(secretariaId, UserRole.SECRETARIA)}`,
      )
      .send(payload)
      .expect(201);

    expect(res.body).toMatchObject({ active: true });
    const configBody = asRecoveryConfigResponseBody(res.body);
    expect(typeof configBody.startAt).toBe('string');
    expect(typeof configBody.endAt).toBe('string');
  });

  it('POST /performance/grades/:grade enforces roles correctly', async () => {
    const payload = {
      promedioGeneral: 4.3,
      aprobacion: 89,
      tendenciaGeneral: 'estable',
    };

    await request(app.getHttpServer())
      .post(`/performance/grades/${names.group}`)
      .set(
        'Authorization',
        `Bearer ${tokenFor(estudianteId, UserRole.ESTUDIANTE)}`,
      )
      .send(payload)
      .expect(403);

    const professorRes = await request(app.getHttpServer())
      .post(`/performance/grades/${names.group}`)
      .set('Authorization', `Bearer ${tokenFor(profesorId, UserRole.PROFESOR)}`)
      .send(payload)
      .expect(201);

    const professorBody = asPerformanceResponseBody(professorRes.body);
    expect(professorBody.groupId).toBe(groupId);
    expect(typeof professorBody.leagueScore).toBe('number');

    const secretariaRes = await request(app.getHttpServer())
      .post(`/performance/grades/${names.group}`)
      .set(
        'Authorization',
        `Bearer ${tokenFor(secretariaId, UserRole.SECRETARIA)}`,
      )
      .send({ ...payload, promedioGeneral: 4.5 })
      .expect(201);

    const secretariaBody = asPerformanceResponseBody(secretariaRes.body);
    expect(secretariaBody.groupId).toBe(groupId);
    expect(typeof secretariaBody.leagueScore).toBe('number');
  });
});
