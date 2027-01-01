import { ConflictException } from '@nestjs/common';
import { CompetencyCategory, GradingMode } from '@prisma/client';

export const COMPETENCY_CATEGORIES = Object.values(CompetencyCategory);
export type CompetencyWeights = Record<CompetencyCategory, number>;
export const DEFAULT_COMPETENCY_WEIGHTS: CompetencyWeights = {
  COGNITIVE: 30,
  PROCEDURAL: 30,
  ATTITUDINAL: 30,
  SELF_EVAL: 5,
  CO_EVAL: 5,
};

/** Fractional percentages are supported; only floating-point noise is tolerated.
 * Missing known categories have always had weight zero in the calculation. */
export function parseCompetencyWeights(raw: unknown): CompetencyWeights | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const weights = Object.fromEntries(
    COMPETENCY_CATEGORIES.map((category) => [category, 0]),
  ) as CompetencyWeights;
  for (const [key, value] of Object.entries(raw)) {
    if (
      !COMPETENCY_CATEGORIES.includes(key as CompetencyCategory) ||
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 100
    )
      return null;
    weights[key as CompetencyCategory] = value;
  }
  const total = COMPETENCY_CATEGORIES.reduce(
    (sum, key) => sum + weights[key],
    0,
  );
  return Math.abs(total - 100) <= 1e-8 ? weights : null;
}

/** A missing policy row may use the documented defaults (at the caller).
 * A stored malformed active policy is not a missing row: do not invent grades.
 * SIMPLE does not consume competency weights, so a dormant malformed map
 * does not break its grade calculation. The repair endpoint can still read it. */
export function usableCompetencyWeights(
  raw: unknown,
  mode: GradingMode,
): Record<string, number> {
  const weights = parseCompetencyWeights(raw);
  if (weights) return weights;
  if (mode === GradingMode.COMPETENCY)
    throw new ConflictException(
      'La política de competencias no es válida. Secretaría debe corregir los pesos de las categorías.',
    );
  return {};
}

export function equalCompetencyWeights(
  left: CompetencyWeights,
  right: CompetencyWeights,
) {
  return COMPETENCY_CATEGORIES.every((key) => left[key] === right[key]);
}
