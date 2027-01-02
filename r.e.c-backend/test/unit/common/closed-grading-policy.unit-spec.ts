import { GradingMode } from '@prisma/client';
import {
  matchesClosedCalculationPolicy,
  parseClosedGradingPolicy,
} from '../../../src/common/closed-grading-policy';

const captured = {
  version: 1,
  status: 'FROZEN',
  gradingMode: GradingMode.COMPETENCY,
  gradeScaleMax: 5,
  passingThreshold: 3,
  competencyWeights: { COGNITIVE: 100 },
};

describe('closed grading policy', () => {
  it('does not mistake unknown, absent or malformed history for a rule', () => {
    for (const raw of [
      null,
      { status: 'UNVERIFIED', version: 1 },
      { ...captured, version: 2 },
      { ...captured, passingThreshold: 6 },
      { ...captured, competencyWeights: { COGNITIVE: 99 } },
      { ...captured, competencyWeights: { COGNITIVE: '100' } },
    ])
      expect(parseClosedGradingPolicy(raw)).toBeNull();
  });

  it('normalizes real weight maps and rejects different calculation rules', () => {
    const frozen = parseClosedGradingPolicy(captured)!;
    expect(frozen.competencyWeights).toEqual({
      COGNITIVE: 100,
      PROCEDURAL: 0,
      ATTITUDINAL: 0,
      SELF_EVAL: 0,
      CO_EVAL: 0,
    });
    expect(matchesClosedCalculationPolicy(frozen, captured)).toBe(true);
    expect(
      matchesClosedCalculationPolicy(frozen, {
        ...captured,
        competencyWeights: { COGNITIVE: 90, PROCEDURAL: 10 },
      }),
    ).toBe(false);
    expect(
      matchesClosedCalculationPolicy(frozen, {
        ...captured,
        gradingMode: GradingMode.SIMPLE,
      }),
    ).toBe(false);
  });

  it('permits a dormant empty map only in simple mode', () => {
    const simple = parseClosedGradingPolicy({
      ...captured,
      gradingMode: GradingMode.SIMPLE,
      competencyWeights: {},
    })!;
    expect(simple.competencyWeights).toEqual({});
    expect(
      matchesClosedCalculationPolicy(simple, {
        ...simple,
        competencyWeights: { COGNITIVE: 100 },
      }),
    ).toBe(true);
    expect(
      parseClosedGradingPolicy({ ...captured, competencyWeights: {} }),
    ).toBeNull();
  });
});
