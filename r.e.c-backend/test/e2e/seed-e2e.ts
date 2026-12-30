import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { createPgAdapter } from '../../src/prisma/pg-adapter';
import { assertPrismaDisposableConnection } from '../helpers/assert-prisma-disposable-connection';
import { verifyDisposableConnections } from '../helpers/verify-disposable-connection';
import * as bcrypt from 'bcryptjs';
import { assertE2eDatabase } from './assert-e2e-database';

const SLUG = 'e2e-recedu';
const CATALOG_SLUG = 'e2e-recedu-catalog';
const ROLLOVER_SLUG = 'e2e-recedu-rollover';
const PASSWORD = 'E2e-Password-1';
const FIXTURE_PATH = resolve(__dirname, '.generated/fixture.json');

export type E2eFixture = {
  password: string;
  grade: string;
  group: string;
  groupOptionLabel: string;
  teacherGroupLabel: string;
  subject: string;
  spareSubject: string;
  catalog: {
    email: string;
    grade: string;
    group: string;
    subject: string;
    total: number;
  };
  rollover: {
    institution: string;
    secretaryEmail: string;
    grade: string;
    group: string;
    subject: string;
    oldPeriod: string;
  };
  report: {
    notaFinal: number;
    notaFinalText: string;
    observaciones: string;
  };
  users: {
    superAdmin: { email: string; nombres: string; apellidos: string };
    secretaria: { email: string; nombres: string; apellidos: string };
    profesor: { email: string; nombres: string; apellidos: string };
    profesorLibre: { email: string; nombres: string; apellidos: string };
    estudiante: { email: string; nombres: string; apellidos: string };
    nota: { email: string; nombres: string; apellidos: string };
    asistencia: { email: string; nombres: string; apellidos: string };
  };
};

const fixture: E2eFixture = {
  password: PASSWORD,
  grade: 'E2E Grado',
  group: 'E2E Grupo A',
  groupOptionLabel: 'E2E Grado-E2E Grupo A',
  teacherGroupLabel: 'E2E Grado – E2E Grupo A',
  subject: 'E2E Matematicas',
  spareSubject: 'E2E Libre',
  catalog: {
    email: 'e2e.catalogo@e2e.test',
    grade: 'Catálogo Grado',
    group: 'Catálogo Grupo 105',
    subject: 'Catálogo Materia 105',
    total: 105,
  },
  rollover: {
    institution: 'E2E Cambio de período',
    secretaryEmail: 'e2e.rollover@e2e.test',
    grade: 'Rollover Grado',
    group: 'Rollover Grupo',
    subject: 'Rollover Materia',
    oldPeriod: 'Rollover anterior',
  },
  report: {
    notaFinal: 3.7,
    notaFinalText: '3.70',
    observaciones: 'E2E-REPORTE-370',
  },
  users: {
    superAdmin: {
      email: 'e2e.superadmin@e2e.test',
      nombres: 'Admin',
      apellidos: 'E2E',
    },
    secretaria: {
      email: 'e2e.secretaria@e2e.test',
      nombres: 'Secre',
      apellidos: 'E2E',
    },
    profesor: {
      email: 'e2e.profesor@e2e.test',
      nombres: 'Profe',
      apellidos: 'E2E',
    },
    profesorLibre: {
      email: 'e2e.profesor2@e2e.test',
      nombres: 'Libre',
      apellidos: 'Docente',
    },
    estudiante: {
      email: 'e2e.estudiante@e2e.test',
      nombres: 'Reporte',
      apellidos: 'Alumno',
    },
    nota: {
      email: 'e2e.nota@e2e.test',
      nombres: 'Nota',
      apellidos: 'Alumno',
    },
    asistencia: {
      email: 'e2e.asistencia@e2e.test',
      nombres: 'Asiste',
      apellidos: 'Alumno',
    },
  },
};

async function main() {
  const target = assertE2eDatabase();
  await verifyDisposableConnections(target, [
    process.env.DATABASE_URL!,
    process.env.DATABASE_DIRECT_URL!,
  ]);
  const prisma = new PrismaClient({
    adapter: createPgAdapter(process.env.DATABASE_URL!),
  });
  const password = await bcrypt.hash(PASSWORD, 12);

  try {
    await assertPrismaDisposableConnection(prisma, target);
    const existing = await prisma.institution.findUnique({
      where: { slug: SLUG },
      select: { id: true },
    });
    if (existing) {
      await prisma.user.deleteMany({ where: { institutionId: existing.id } });
      await prisma.institution.delete({ where: { id: existing.id } });
    }

    const institution = await prisma.institution.create({
      data: { nombre: 'E2E Recedu', slug: SLUG },
    });
    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: institution.id,
        nombre: 'E2E Periodo',
        codigo: 'E2E-P',
        tipo: 'TERM',
        estado: 'ACTIVE',
        fechaInicio: new Date(Date.now() - 86_400_000),
        fechaFin: new Date(Date.now() + 120 * 86_400_000),
      },
    });
    const grade = await prisma.grade.create({
      data: { institutionId: institution.id, nombre: fixture.grade },
    });
    const group = await prisma.group.create({
      data: {
        institutionId: institution.id,
        nombre: fixture.group,
        gradeId: grade.id,
      },
    });
    const subject = await prisma.subject.create({
      data: {
        institutionId: institution.id,
        nombre: fixture.subject,
        codigo: 'E2E-MAT',
      },
    });
    const spare = await prisma.subject.create({
      data: {
        institutionId: institution.id,
        nombre: fixture.spareSubject,
        codigo: 'E2E-LIB',
      },
    });
    await prisma.groupSubject.createMany({
      data: [
        {
          groupId: group.id,
          subjectId: subject.id,
          academicPeriodId: period.id,
        },
        {
          groupId: group.id,
          subjectId: spare.id,
          academicPeriodId: period.id,
        },
      ],
    });
    const offering = await prisma.academicOffering.create({
      data: {
        groupId: group.id,
        subjectId: subject.id,
        academicPeriodId: period.id,
        isActive: true,
      },
    });

    const userData = (
      person: { email: string; nombres: string; apellidos: string },
      role: 'SECRETARIA' | 'PROFESOR' | 'ESTUDIANTE',
    ) => ({
      institutionId: institution.id,
      nombres: person.nombres,
      apellidos: person.apellidos,
      email: person.email,
      password,
      role,
      mustChangePassword: false,
    });

    const secretaria = await prisma.user.create({
      data: userData(fixture.users.secretaria, 'SECRETARIA'),
    });
    const profesor = await prisma.user.create({
      data: userData(fixture.users.profesor, 'PROFESOR'),
    });
    await prisma.user.create({
      data: userData(fixture.users.profesorLibre, 'PROFESOR'),
    });
    const estudiante = await prisma.user.create({
      data: userData(fixture.users.estudiante, 'ESTUDIANTE'),
    });
    const nota = await prisma.user.create({
      data: userData(fixture.users.nota, 'ESTUDIANTE'),
    });
    const asistencia = await prisma.user.create({
      data: userData(fixture.users.asistencia, 'ESTUDIANTE'),
    });

    await prisma.teacherAssignment.create({
      data: {
        teacherId: profesor.id,
        groupId: group.id,
        subjectId: subject.id,
        academicOfferingId: offering.id,
      },
    });
    await prisma.teacherOfferingAssignment.create({
      data: { teacherId: profesor.id, academicOfferingId: offering.id },
    });

    for (const student of [estudiante, nota, asistencia]) {
      await prisma.studentGroup.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          academicPeriodId: period.id,
          status: 'ACTIVE',
        },
      });
    }

    await prisma.studentAcademicRecord.create({
      data: {
        studentId: estudiante.id,
        groupId: group.id,
        subjectId: subject.id,
        academicOfferingId: offering.id,
        updatedByTeacherId: profesor.id,
        notaFinal: fixture.report.notaFinal,
        finalSource: 'COMPUTED',
        observaciones: fixture.report.observaciones,
      },
    });

    // Unknown-period records must coexist without affecting current grades.
    for (const student of [estudiante, nota]) {
      await prisma.studentAcademicRecord.create({
        data: {
          studentId: student.id,
          groupId: group.id,
          subjectId: subject.id,
          notaFinal: 1.25,
          inasistenciasInjustificadas: 9,
          observaciones: 'Registro sin período verificable (fixture)',
        },
      });
    }

    // Institución aparte: no altera los datos de las pruebas de otros roles.
    const existingCatalog = await prisma.institution.findUnique({
      where: { slug: CATALOG_SLUG },
      select: { id: true },
    });
    if (existingCatalog) {
      await prisma.user.deleteMany({
        where: { institutionId: existingCatalog.id },
      });
      await prisma.institution.delete({ where: { id: existingCatalog.id } });
    }
    const catalogInstitution = await prisma.institution.create({
      data: { nombre: 'E2E Catálogo grande', slug: CATALOG_SLUG },
    });
    const catalogGrade = await prisma.grade.create({
      data: {
        institutionId: catalogInstitution.id,
        nombre: fixture.catalog.grade,
      },
    });
    await prisma.group.createMany({
      data: Array.from({ length: fixture.catalog.total }, (_, index) => ({
        institutionId: catalogInstitution.id,
        gradeId: catalogGrade.id,
        nombre: `Catálogo Grupo ${index + 1}`,
      })),
    });
    await prisma.subject.createMany({
      data: Array.from({ length: fixture.catalog.total }, (_, index) => ({
        institutionId: catalogInstitution.id,
        nombre: `Catálogo Materia ${index + 1}`,
      })),
    });
    await prisma.user.create({
      data: {
        institutionId: catalogInstitution.id,
        nombres: 'Secretaría',
        apellidos: 'Catálogo E2E',
        email: fixture.catalog.email,
        password,
        role: 'SECRETARIA',
        mustChangePassword: false,
      },
    });

    // Directory pagination fixture: enough teachers to prove server-side
    // search beyond both the default page and a 100-item catalog page.
    await prisma.user.createMany({
      data: Array.from({ length: fixture.catalog.total }, (_, i) => {
        const suffix = String(i + 1).padStart(3, '0');
        return {
          institutionId: catalogInstitution.id,
          nombres: 'Docente Catálogo',
          apellidos: suffix,
          email: `catalog-teacher-${suffix}@e2e.test`,
          password,
          role: 'PROFESOR' as const,
          mustChangePassword: false,
        };
      }),
    });

    // Dedicated school and platform account for period-lifecycle browser QA.
    // This fixture is recreated only after the same disposable-DB guard.
    const previousRollover = await prisma.institution.findUnique({
      where: { slug: ROLLOVER_SLUG },
      select: { id: true },
    });
    if (previousRollover) {
      await prisma.user.deleteMany({
        where: { institutionId: previousRollover.id },
      });
      await prisma.institution.delete({ where: { id: previousRollover.id } });
    }
    await prisma.user.deleteMany({
      where: {
        email: fixture.users.superAdmin.email,
        institutionId: null,
        role: 'SUPER_ADMIN',
      },
    });
    await prisma.user.create({
      data: {
        ...fixture.users.superAdmin,
        password,
        role: 'SUPER_ADMIN',
        mustChangePassword: false,
      },
    });
    const rolloverSchool = await prisma.institution.create({
      data: { nombre: fixture.rollover.institution, slug: ROLLOVER_SLUG },
    });
    const rolloverPeriod = await prisma.academicPeriod.create({
      data: {
        institutionId: rolloverSchool.id,
        nombre: fixture.rollover.oldPeriod,
        codigo: 'ROLL-OLD',
        estado: 'ACTIVE',
        fechaInicio: new Date('2027-01-01'),
        fechaFin: new Date('2027-03-31'),
      },
    });
    const rolloverGrade = await prisma.grade.create({
      data: {
        institutionId: rolloverSchool.id,
        nombre: fixture.rollover.grade,
      },
    });
    const rolloverGroup = await prisma.group.create({
      data: {
        institutionId: rolloverSchool.id,
        gradeId: rolloverGrade.id,
        nombre: fixture.rollover.group,
      },
    });
    const rolloverSubject = await prisma.subject.create({
      data: {
        institutionId: rolloverSchool.id,
        nombre: fixture.rollover.subject,
      },
    });
    const rolloverLink = await prisma.groupSubject.create({
      data: {
        groupId: rolloverGroup.id,
        subjectId: rolloverSubject.id,
        academicPeriodId: rolloverPeriod.id,
      },
    });
    const rolloverOffering = await prisma.academicOffering.create({
      data: {
        groupId: rolloverGroup.id,
        subjectId: rolloverSubject.id,
        academicPeriodId: rolloverPeriod.id,
        groupSubjectId: rolloverLink.id,
      },
    });
    const rolloverTeacher = await prisma.user.create({
      data: {
        institutionId: rolloverSchool.id,
        nombres: 'Docente',
        apellidos: 'Rollover',
        email: 'e2e.rolloverteacher@e2e.test',
        password,
        role: 'PROFESOR',
      },
    });
    await prisma.teacherAssignment.create({
      data: {
        groupId: rolloverGroup.id,
        subjectId: rolloverSubject.id,
        teacherId: rolloverTeacher.id,
        academicOfferingId: rolloverOffering.id,
      },
    });
    await prisma.teacherOfferingAssignment.create({
      data: {
        teacherId: rolloverTeacher.id,
        academicOfferingId: rolloverOffering.id,
      },
    });
    await prisma.user.create({
      data: {
        institutionId: rolloverSchool.id,
        nombres: 'Secretaría',
        apellidos: 'Rollover',
        email: fixture.rollover.secretaryEmail,
        password,
        role: 'SECRETARIA',
      },
    });

    void secretaria;
    mkdirSync(dirname(FIXTURE_PATH), { recursive: true });
    writeFileSync(FIXTURE_PATH, JSON.stringify(fixture, null, 2));
    console.log(`E2E fixture written to ${FIXTURE_PATH}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
