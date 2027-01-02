import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateTreatmentReadiness as assess } from './t041-treatment-readiness.mjs';

const at = '2027-01-02T00:00:00.000Z';
const expected = {
  schoolRef: 'SYNTHETIC-B', policyVersion: 'fixture-policy-1',
  agreementVersion: 'fixture-annex-1', providerMapVersion: 'fixture-map-1',
  purposes: ['account', 'academic'],
};
function ready() {
  return {
    environment: 'synthetic',
    schoolRef: 'SYNTHETIC-B',
    policy: { status: 'approved', version: 'fixture-policy-1' },
    agreement: {
      status: 'approved', version: 'fixture-annex-1', revoked: false,
      effectiveAt: '2027-01-01T00:00:00.000Z', expiresAt: '2027-02-01T00:00:00.000Z',
    },
    evidence: {
      contractRef: 'SYNTHETIC-CONTRACT', annexRef: 'SYNTHETIC-ANNEX',
      legalReviewRef: 'SYNTHETIC-LEGAL', privateCustodyRef: 'SYNTHETIC-CUSTODY',
    },
    roles: { controllerRef: 'SYNTHETIC-SCHOOL', processorRef: 'SYNTHETIC-SERVICE' },
    purposes: ['academic', 'account'], providers: { reviewed: true, version: 'fixture-map-1' },
    minorAuthorityReview: 'approved',
  };
}
const blocked = (input, reason, req = expected, now = at) => {
  const r = assess(input, req, now);
  assert.equal(r.demoOnly, true); assert.equal(r.eligibleForSimulatedReview, false);
  assert.equal(r.allowRealData, false); assert(r.blocked.includes(reason), r.blocked.join(', '));
};
test('school A without agreement remains demo-only', () => {
  blocked({ environment: 'synthetic', schoolRef: 'SYNTHETIC-A' }, 'AGREEMENT_NOT_APPROVED_OR_CURRENT', { ...expected, schoolRef: 'SYNTHETIC-A' });
});
test('school B with full fictional evidence can enter simulated review, never real data', () => {
  assert.deepEqual(assess(ready(), expected, at), { demoOnly: true, eligibleForSimulatedReview: true, allowRealData: false, blocked: [] });
});
test('provisional or outdated policy blocks', () => {
  const a = ready(); a.policy.status = 'pending'; blocked(a, 'POLICY_NOT_APPROVED_OR_CURRENT');
  const b = ready(); b.policy.version = 'old'; blocked(b, 'POLICY_NOT_APPROVED_OR_CURRENT');
});
test('annex must be correct version and institution', () => {
  const a = ready(); a.agreement.version = 'old'; blocked(a, 'AGREEMENT_NOT_APPROVED_OR_CURRENT');
  const b = ready(); b.schoolRef = 'SYNTHETIC-A'; blocked(b, 'INSTITUTION_MISMATCH');
});
test('expiry, future start, invalid timestamp and revoked or unknown agreement block', () => {
  blocked(ready(), 'AGREEMENT_OUTSIDE_VALIDITY', expected, '2027-02-01T00:00:00.000Z');
  blocked(ready(), 'AGREEMENT_OUTSIDE_VALIDITY', expected, '2026-12-31T00:00:00.000Z');
  blocked(ready(), 'AGREEMENT_OUTSIDE_VALIDITY', expected, 'invalid');
  const a = ready(); a.agreement.revoked = true; blocked(a, 'AGREEMENT_REVOKED_OR_UNKNOWN');
  const b = ready(); delete b.agreement.revoked; blocked(b, 'AGREEMENT_REVOKED_OR_UNKNOWN');
});
test('extra purposes, missing providers, missing minors review and roles block', () => {
  const a = ready(); a.purposes.push('marketing'); blocked(a, 'PURPOSE_SCOPE_MISMATCH');
  const b = ready(); b.providers.reviewed = false; blocked(b, 'PROVIDER_REVIEW_MISSING');
  const c = ready(); c.minorAuthorityReview = 'pending'; blocked(c, 'MINOR_AUTHORITY_REVIEW_MISSING');
  const d = ready(); d.roles.processorRef = d.roles.controllerRef; blocked(d, 'ROLES_UNVERIFIED');
});
test('not synthetic, missing custody or wrong purpose shape cannot authorize', () => {
  const a = ready(); a.environment = 'real'; blocked(a, 'SYNTHETIC_EVIDENCE_ONLY');
  const b = ready(); delete b.evidence.privateCustodyRef; blocked(b, 'SYNTHETIC_EVIDENCE_ONLY');
  const c = ready(); c.purposes = 'academic'; blocked(c, 'PURPOSE_SCOPE_MISMATCH');
});
