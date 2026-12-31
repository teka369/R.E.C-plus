import { expect, test } from '@playwright/test';
import { EMPTY_SECTIONS, composeSyllabusContent, hasStructuredSyllabusContent, parseSyllabusContent } from '../lib/syllabus-content';

test('shared syllabus content round-trips accented sections, free text and blank content', () => {
  const sections = { ...EMPTY_SECTIONS, objetivos: 'Comprender conceptos', evaluacion: 'Actividad práctica\n## Subsección propia', notas: 'Nota' };
  const text = composeSyllabusContent(sections);
  expect(text).toContain('## Evaluación');
  expect(hasStructuredSyllabusContent(text)).toBe(true);
  expect(parseSyllabusContent(text)).toEqual(sections);
  expect(hasStructuredSyllabusContent('Un plan sin encabezados')).toBe(false);
  expect(parseSyllabusContent('Un plan sin encabezados')).toEqual({ ...EMPTY_SECTIONS, notas: 'Un plan sin encabezados' });
  expect(composeSyllabusContent(EMPTY_SECTIONS)).toBeUndefined();
  expect(parseSyllabusContent('## Evaluacion\r\nLegado').evaluacion).toBe('Legado');
  expect(hasStructuredSyllabusContent('## __proto__\nTexto')).toBe(false);
  expect(parseSyllabusContent('## constructor\nTexto').notas).toBe('## constructor\nTexto');
});
