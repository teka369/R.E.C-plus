import { expect, test } from '@playwright/test';
import type { GroupStudentEntry, StudentAcademicRecord } from '../lib/performanceApi';
import { displayAverage, gradeLabel, gradeSummary, parseWeight, simulateGrades, summarizeTeachingGroup } from '../lib/academicGrades';

test('La vista previa y la simulación respetan los mismos pesos que la definitiva', () => {
  const scenarios = [
    [50, 50, 3], [80, 20, 2.4], [20, 80, 3.6], [null, null, 3],
    [80, null, 2], [null, 20, 4], [100, 0, 2], [0, 0, 3],
  ] as const;
  for (const [a, b, expected] of scenarios) {
    const rows = [{ grade: 2, weight: a }, { grade: 4, weight: b }];
    expect(gradeSummary(rows).average).toBe(expected);
    expect(simulateGrades(rows, 3, 5).average).toBe(expected);
  }
  expect(gradeSummary([{ grade: 0, weight: 20 }, { grade: null, weight: 80 }]).average).toBe(0);
  expect(gradeSummary([]).average).toBeNull();
  expect(gradeLabel(3.2, 3.5)).toBe('En riesgo');
  expect(gradeLabel(3.5, 3.5)).toBe('Suficiente');
  expect(parseWeight('')).toBeNull();
  expect(parseWeight('12,5')).toBe(12.5);
  expect(parseWeight('101')).toBeNaN();
});

test('La proyección requiere pendientes explícitos y refleja la escala y el redondeo', () => {
  const known = { grade: 2, weight: 80 };
  const next = { grade: null, weight: 20 };
  expect(simulateGrades([known], 3, 5).kind).toBe('current');
  expect(simulateGrades([known, next], 3, 5)).toMatchObject({ kind: 'impossible', maximum: 2.6 });
  expect(simulateGrades([known, { ...next, weight: null }], 3, 5).kind).toBe('mixed');
  expect(simulateGrades([{ ...known, grade: 6 }], 3, 5).kind).toBe('invalid');
  expect(simulateGrades([{ grade: 2, weight: 40 }, { grade: null, weight: 60 }], 3, 5))
    .toMatchObject({ kind: 'needed', needed: 3.67, count: 1 });
  expect(simulateGrades([{ grade: 2, weight: null }, { grade: null, weight: null }], 3, 5))
    .toMatchObject({ kind: 'needed', needed: 4, count: 1 });
});

test('La definitiva ajustada solo corresponde al resumen, el orden no rellena un corte vacío', () => {
  const record: StudentAcademicRecord = {
    id: 'demo', subjectId: 2, subject: { id: 2, nombre: 'Ciencias' },
    notaFinal: 3.7, promedioMateria: 2.4, finalSource: 'OVERRIDE', finalOverride: 3.7,
    progresoMateria: null, observaciones: null, updatedAt: '2026-12-31',
    inasistenciasJustificadas: 3, inasistenciasInjustificadas: 0,
    evaluaciones: [
      { titulo: 'Taller', tipo: 'PARCIAL', orden: 1, termSlot: 1, nota: 2, porcentaje: 80 },
      { titulo: 'Laboratorio', tipo: 'PARCIAL', orden: 2, termSlot: 1, nota: 4, porcentaje: 20 },
      { titulo: 'Sin asignar', tipo: 'PARCIAL', orden: 3, termSlot: null, nota: 4, porcentaje: null },
      { title: 'Cero', orden: 4, termSlot: 4, grade: 0, weight: 0 },
    ],
  };
  expect(['all', '1', '2', '3', '4'].map(slot => displayAverage(record, slot)))
    .toEqual([3.7, 2.4, null, null, 0]);
});

test('Competencias usa pesos de categorías y no transforma la definitiva en una nota por corte', () => {
  const record: StudentAcademicRecord = {
    id: 'competency-demo', subjectId: 2, subject: { id: 2, nombre: 'Ciencias' },
    notaFinal: null, promedioMateria: null,
    progresoMateria: null, observaciones: null, updatedAt: '2026-12-31',
    inasistenciasJustificadas: 0, inasistenciasInjustificadas: 0,
    evaluaciones: [
      { title: 'Cognitivo', orden: 1, termSlot: 1, grade: 2, weight: 80, competencyCategory: 'COGNITIVE' },
      { title: 'Procedimental', orden: 2, termSlot: 1, grade: 5, weight: 20, competencyCategory: 'PROCEDURAL' },
      { title: 'Sin categoría', orden: 3, termSlot: 2, grade: 5, weight: 100, competencyCategory: null },
    ],
  };
  const policy = { gradingMode: 'COMPETENCY', competencyWeights: { COGNITIVE: 20, PROCEDURAL: 80 } };
  expect(displayAverage(record, 'all', undefined, policy)).toBe(4.4);
  expect(displayAverage(record, '1', undefined, policy)).toBe(4.4);
  expect(displayAverage(record, '2', undefined, policy)).toBeNull();
  const override = { ...record, notaFinal: 0, finalSource: 'OVERRIDE', finalOverride: 0 };
  expect(displayAverage(override, 'all', undefined, policy)).toBe(0);
  expect(displayAverage(override, '1', undefined, policy)).toBe(4.4);
  expect(displayAverage(override, '4', undefined, policy)).toBeNull();
});

test('Valida pesos de competencias sin redondear un total incorrecto ni rellenar categorías con porcentajes inventados', async () => {
  const { parseCompetencyWeights } = await import('../lib/competencyConfig');
  expect(parseCompetencyWeights({ COGNITIVE: 60.1, PROCEDURAL: 39.9 })).toEqual({
    COGNITIVE: 60.1, PROCEDURAL: 39.9, ATTITUDINAL: 0, SELF_EVAL: 0, CO_EVAL: 0,
  });
  for (const invalid of [
    { COGNITIVE: -10, PROCEDURAL: 110 },
    { COGNITIVE: 60, UNKNOWN: 40 },
    { COGNITIVE: 100, PROCEDURAL: false },
    { COGNITIVE: 99.7 },
    { COGNITIVE: '100' },
    null, [],
  ]) expect(parseCompetencyWeights(invalid)).toBeNull();
});


test('Indicadores docentes usan sólo materias visibles y toda la matrícula, en ambos modelos y cortes', () => {
  const record = (subjectId: number, notaFinal: number | null, evaluaciones: StudentAcademicRecord['evaluaciones']): StudentAcademicRecord => ({
    id: String(subjectId), subjectId, subject: { id: subjectId, nombre: 'Materia ' + subjectId },
    notaFinal, promedioMateria: null, progresoMateria: null, observaciones: null,
    updatedAt: '2027-01-01', inasistenciasJustificadas: 0, inasistenciasInjustificadas: 0,
    evaluaciones,
  });
  const assigned = record(11, 2, [
    { title: 'A', orden: 1, termSlot: 1, grade: 2, weight: 80, competencyCategory: 'COGNITIVE' },
    { title: 'B', orden: 2, termSlot: 1, grade: 5, weight: 20, competencyCategory: 'PROCEDURAL' },
  ]);
  const zero = { ...record(11, 0, [{ title: 'C', orden: 1, termSlot: 1, grade: 4, weight: null, competencyCategory: 'COGNITIVE' }]), finalSource: 'OVERRIDE', finalOverride: 0 };
  const other = record(12, 5, [{ title: 'No asignada', orden: 1, termSlot: 1, grade: 5, weight: null }]);
  const roster: GroupStudentEntry[] = [
    { student: { id: 1, nombres: 'A', apellidos: 'Uno', email: '' }, promedioGeneral: 3.5, records: [assigned, other] },
    { student: { id: 2, nombres: 'B', apellidos: 'Dos', email: '' }, promedioGeneral: 2.5, records: [zero, other] },
    { student: { id: 3, nombres: 'C', apellidos: 'Tres', email: '' }, promedioGeneral: 5, records: [other], legacyRecords: [assigned] },
  ];
  const visible = new Set([11]);
  expect(summarizeTeachingGroup(roster, visible, 'all', 3)).toEqual({
    total: 3, aprobados: 0, coverage: 2, promedio: 1, pctAprobados: 0, pctCobertura: 67, enRiesgo: 2,
  });
  expect(summarizeTeachingGroup(roster, visible, '1', 3)).toMatchObject({
    promedio: 3.3, aprobados: 1, coverage: 2, pctAprobados: 33, enRiesgo: 1,
  });
  expect(summarizeTeachingGroup(roster, visible, '2', 3)).toMatchObject({ total: 3, promedio: null, coverage: 0, aprobados: 0 });
  expect(summarizeTeachingGroup(roster, new Set(), 'all', 3)).toMatchObject({ total: 3, promedio: null, coverage: 0, aprobados: 0 });
  const policy = { gradingMode: 'COMPETENCY', competencyWeights: { COGNITIVE: 20, PROCEDURAL: 80 } };
  const pending = roster.map((row, index) => index === 0 ? { ...row, records: [{ ...assigned, notaFinal: null }, other] } : row);
  expect(summarizeTeachingGroup(pending, visible, 'all', 3, policy)).toMatchObject({
    total: 3, promedio: 2.2, aprobados: 1, pctAprobados: 33, coverage: 2, enRiesgo: 1,
  });
  expect(summarizeTeachingGroup(pending, visible, '1', 3, policy)).toMatchObject({
    promedio: 4.2, aprobados: 2, pctAprobados: 67, coverage: 2, enRiesgo: 0,
  });
});
