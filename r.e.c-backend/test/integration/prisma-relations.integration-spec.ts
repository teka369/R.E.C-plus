import { prismaTestClient as prisma } from '../helpers/prisma-test-client';

describe('Prisma Integration - relations, constraints, cascades, transactions', () => {
  async function seedAcademicContext() {
    const institution = await prisma.institution.create({
      data: {
        nombre: 'Colegio Test',
        slug: `colegio-test-${Date.now()}`,
        codigo: `CT-${Date.now()}`,
      },
    });

    const period = await prisma.academicPeriod.create({
      data: {
        institutionId: institution.id,
        nombre: '2026-1',
        codigo: '2026-1',
        tipo: 'TERM',
        estado: 'ACTIVE',
        fechaInicio: new Date('2026-01-10T00:00:00.000Z'),
        fechaFin: new Date('2026-06-30T23:59:59.000Z'),
      },
    });

    const grade = await prisma.grade.create({
      data: { institutionId: institution.id, nombre: '10' },
    });

    const group = await prisma.group.create({
      data: {
        institutionId: institution.id,
        nombre: '10-A',
        gradeId: grade.id,
      },
    });

    const subject = await prisma.subject.create({
      data: {
        institutionId: institution.id,
        nombre: 'Matematicas',
        codigo: 'MAT-10',
      },
    });

    const student = await prisma.user.create({
      data: {
        institutionId: institution.id,
        nombres: 'Laura',
        apellidos: 'Mora',
        email: `laura.${Date.now()}@test.edu`,
        password: '$2a$10$abcdefghijklmnopqrstuv',
        role: 'ESTUDIANTE',
      },
    });

    return { institution, period, grade, group, subject, student };
  }

  it('enforce unique constraint en StudentAcademicRecord', async () => {
    const ctx = await seedAcademicContext();

    await prisma.studentAcademicRecord.create({
      data: {
        studentId: ctx.student.id,
        groupId: ctx.group.id,
        subjectId: ctx.subject.id,
        notaFinal: 4.2,
      },
    });

    await expect(
      prisma.studentAcademicRecord.create({
        data: {
          studentId: ctx.student.id,
          groupId: ctx.group.id,
          subjectId: ctx.subject.id,
          notaFinal: 4.7,
        },
      }),
    ).rejects.toHaveProperty('code', 'P2002');
  });

  it('preserva ofertas de dos períodos, unicidad e integridad de grupo/materia', async () => {
    const ctx = await seedAcademicContext();
    const closed = await prisma.academicPeriod.create({
      data: {
        institutionId: ctx.institution.id,
        nombre: 'Anterior',
        codigo: 'anterior',
        estado: 'CLOSED',
        fechaInicio: new Date('2025-01-01'),
        fechaFin: new Date('2025-12-31'),
      },
    });
    const createOffering = (academicPeriodId: number) =>
      prisma.academicOffering.create({
        data: {
          academicPeriodId,
          groupId: ctx.group.id,
          subjectId: ctx.subject.id,
        },
      });
    const previous = await createOffering(closed.id);
    const current = await createOffering(ctx.period.id);
    const context = {
      studentId: ctx.student.id,
      groupId: ctx.group.id,
      subjectId: ctx.subject.id,
    };
    const old = await prisma.studentAcademicRecord.create({
      data: { ...context, academicOfferingId: previous.id, notaFinal: 3 },
    });
    const legacy = await prisma.studentAcademicRecord.create({
      data: { ...context, notaFinal: 1 },
    });
    await prisma.studentAcademicRecord.create({
      data: { ...context, academicOfferingId: current.id, notaFinal: 4 },
    });
    await expect(
      prisma.studentAcademicRecord.create({
        data: { ...context, academicOfferingId: current.id, notaFinal: 5 },
      }),
    ).rejects.toHaveProperty('code', 'P2002');
    await expect(
      prisma.studentAcademicRecord.create({
        data: { ...context, notaFinal: 5 },
      }),
    ).rejects.toHaveProperty('code', 'P2002');
    const wrongSubject = await prisma.subject.create({
      data: { institutionId: ctx.institution.id, nombre: 'Otra materia' },
    });
    await expect(
      prisma.studentAcademicRecord.update({
        where: { id: old.id },
        data: { subjectId: wrongSubject.id },
      }),
    ).rejects.toHaveProperty('code', 'P2003');
    await expect(
      prisma.academicOffering.delete({ where: { id: previous.id } }),
    ).rejects.toHaveProperty('code', 'P2003');
    expect(
      await prisma.studentAcademicRecord.findUnique({ where: { id: old.id } }),
    ).toEqual(old);
    expect(
      await prisma.studentAcademicRecord.findUnique({
        where: { id: legacy.id },
      }),
    ).toEqual(legacy);
    expect(await prisma.studentAcademicRecord.count({ where: context })).toBe(
      3,
    );
  });

  it('impide la cascada al eliminar Group con matrícula', async () => {
    const ctx = await seedAcademicContext();

    await prisma.studentGroup.create({
      data: {
        studentId: ctx.student.id,
        groupId: ctx.group.id,
        academicPeriodId: ctx.period.id,
      },
    });

    const before = await prisma.studentGroup.count({
      where: { groupId: ctx.group.id },
    });
    expect(before).toBe(1);

    await expect(
      prisma.group.delete({ where: { id: ctx.group.id } }),
    ).rejects.toHaveProperty('code', 'P2003');
    expect(
      await prisma.group.findUnique({ where: { id: ctx.group.id } }),
    ).not.toBeNull();

    const after = await prisma.studentGroup.count({
      where: { groupId: ctx.group.id },
    });
    expect(after).toBe(1);
  });

  it('rejects duplicate enrollment, curriculum and teaching relations in PostgreSQL', async () => {
    const ctx = await seedAcademicContext();
    const teacher = await prisma.user.create({
      data: {
        institutionId: ctx.institution.id,
        nombres: 'Docente',
        apellidos: 'Sintético',
        email: 'unique-teacher@test.edu',
        password: '$2a$10$abcdefghijklmnopqrstuv',
        role: 'PROFESOR',
      },
    });
    const enrollment = {
      studentId: ctx.student.id,
      groupId: ctx.group.id,
      academicPeriodId: ctx.period.id,
    };
    const curriculum = {
      groupId: ctx.group.id,
      subjectId: ctx.subject.id,
      academicPeriodId: ctx.period.id,
    };
    const assignment = {
      teacherId: teacher.id,
      groupId: ctx.group.id,
      subjectId: ctx.subject.id,
    };
    await prisma.studentGroup.create({ data: enrollment });
    await prisma.groupSubject.create({ data: curriculum });
    await prisma.teacherAssignment.create({ data: assignment });
    const offering = await prisma.academicOffering.create({
      data: curriculum,
    });
    const canonical = {
      teacherId: teacher.id,
      academicOfferingId: offering.id,
    };
    await prisma.teacherOfferingAssignment.create({ data: canonical });
    await expect(
      prisma.studentGroup.create({ data: enrollment }),
    ).rejects.toHaveProperty('code', 'P2002');
    await expect(
      prisma.groupSubject.create({ data: curriculum }),
    ).rejects.toHaveProperty('code', 'P2002');
    await expect(
      prisma.teacherAssignment.create({ data: assignment }),
    ).rejects.toHaveProperty('code', 'P2002');
    await expect(
      prisma.teacherOfferingAssignment.create({ data: canonical }),
    ).rejects.toHaveProperty('code', 'P2002');
    expect(await prisma.studentGroup.count({ where: enrollment })).toBe(1);
    expect(await prisma.groupSubject.count({ where: curriculum })).toBe(1);
    expect(await prisma.teacherAssignment.count({ where: assignment })).toBe(1);
    expect(
      await prisma.teacherOfferingAssignment.count({ where: canonical }),
    ).toBe(1);
  });

  it('hace rollback completo en transaccion fallida', async () => {
    const institution = await prisma.institution.create({
      data: {
        nombre: 'Colegio Rollback',
        slug: `rollback-${Date.now()}`,
      },
    });

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.grade.create({
          data: { institutionId: institution.id, nombre: '11' },
        });
        await tx.grade.create({
          data: { institutionId: institution.id, nombre: '11' },
        });
      }),
    ).rejects.toBeDefined();

    const grades = await prisma.grade.count({
      where: { institutionId: institution.id, nombre: '11' },
    });

    expect(grades).toBe(0);
  });
});
