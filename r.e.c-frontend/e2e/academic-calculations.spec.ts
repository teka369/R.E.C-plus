import { expect, test } from '@playwright/test';
import type { StudentAcademicRecord } from '../lib/performanceApi';
import { displayAverage, gradeLabel, gradeSummary, parseWeight, simulateGrades } from '../lib/academicGrades';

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
