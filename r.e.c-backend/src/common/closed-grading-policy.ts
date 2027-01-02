import { ConflictException } from '@nestjs/common';
import { GradingMode, Prisma } from '@prisma/client';
import {
  DEFAULT_COMPETENCY_WEIGHTS,
  parseCompetencyWeights,
  usableCompetencyWeights,
} from './competency-weights';

export const UNVERIFIED_CLOSED_GRADING_POLICY = {
  version: 1,
  status: 'UNVERIFIED',
} as const;

type CalculationPolicy = {
  gradeScaleMax: number;
  passingThreshold: number;
  gradingMode: GradingMode;
  competencyWeights: unknown;
};

export type ClosedGradingPolicy = {
  version: 1;
  status: 'FROZEN';
  gradeScaleMax: number;
  passingThreshold: number;
  gradingMode: GradingMode;
  competencyWeights: Record<string, number>;
};

function validScale(policy: CalculationPolicy) {
  return (
    Number.isFinite(policy.gradeScaleMax) &&
    policy.gradeScaleMax > 0 &&
    Number.isFinite(policy.passingThreshold) &&
    policy.passingThreshold >= 0 &&
    policy.passingThreshold <= policy.gradeScaleMax
  );
}

/** Capture only calculation rules, not permissions to edit historical grades.
 * Caller holds the same institution lock as policy changes and grade writes. */
export async function captureClosedGradingPolicy(
  tx: Prisma.TransactionClient,
  institutionId: number,
): Promise<ClosedGradingPolicy> {
  const policy = (await tx.institutionGradingPolicy.findUnique({
    where: { institutionId },
    select: {
      gradeScaleMax: true,
      passingThreshold: true,
      gradingMode: true,
      competencyWeights: true,
    },
  })) ?? {
    gradeScaleMax: 5,
    passingThreshold: 3,
    gradingMode: GradingMode.SIMPLE,
    competencyWeights: DEFAULT_COMPETENCY_WEIGHTS,
  };
  if (!validScale(policy))
    throw new ConflictException(
      'No se puede cerrar: Secretaría debe revisar la escala de calificación.',
    );
  return {
    version: 1,
    status: 'FROZEN',
    gradeScaleMax: policy.gradeScaleMax,
    passingThreshold: policy.passingThreshold,
    gradingMode: policy.gradingMode,
    competencyWeights: usableCompetencyWeights(
      policy.competencyWeights,
      policy.gradingMode,
    ),
  };
}

/** Null, unknown versions and corrupted snapshots are not evidence.
 * Never reconstruct them from the mutable policy of the institution. */
export function parseClosedGradingPolicy(
  raw: unknown,
): ClosedGradingPolicy | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Partial<ClosedGradingPolicy>;
  if (
    p.version !== 1 ||
    p.status !== 'FROZEN' ||
    (p.gradingMode !== GradingMode.SIMPLE &&
      p.gradingMode !== GradingMode.COMPETENCY) ||
    typeof p.gradeScaleMax !== 'number' ||
    typeof p.passingThreshold !== 'number' ||
    !validScale(p as CalculationPolicy)
  )
    return null;
  const weights = parseCompetencyWeights(p.competencyWeights);
  // SIMPLE can close with an unused invalid competency map, normalized to {}.
  if (
    !weights &&
    !(
      p.gradingMode === GradingMode.SIMPLE &&
      p.competencyWeights &&
      typeof p.competencyWeights === 'object' &&
      !Array.isArray(p.competencyWeights) &&
      Object.keys(p.competencyWeights).length === 0
    )
  )
    return null;
  return {
    version: 1,
    status: 'FROZEN',
    gradeScaleMax: p.gradeScaleMax,
    passingThreshold: p.passingThreshold,
    gradingMode: p.gradingMode,
    competencyWeights: weights ?? {},
  };
}

/** A reopened period may use its verified calculation rule. A move to a
 * different rule is a separate historical correction, not ordinary activation. */
export function matchesClosedCalculationPolicy(
  frozen: ClosedGradingPolicy,
  candidate: CalculationPolicy,
): boolean {
  if (
    frozen.gradingMode !== candidate.gradingMode ||
    frozen.gradeScaleMax !== candidate.gradeScaleMax ||
    frozen.passingThreshold !== candidate.passingThreshold
  )
    return false;
  if (frozen.gradingMode === GradingMode.SIMPLE) return true;
  const weights = parseCompetencyWeights(candidate.competencyWeights);
  return (
    weights !== null &&
    Object.entries(weights).every(
      ([key, weight]) => frozen.competencyWeights[key] === weight,
    )
  );
}
