import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateMinorImportBatch as assess } from './t042-minor-import-readiness.mjs';

const at = '2027-01-02T00:00:00.000Z';
const school = 'SYNTHETIC-SCHOOL-A';
const batchRef = 'SYNTHETIC-BATCH-1';
const reviewerRef = 'SYNTHETIC-REVIEWER';
const requirements = { schoolRef: school, policyVersion: 'fixture-policy-1', agreementVersion: 'fixture-annex-1', providerMapVersion: 'fixture-map-1', purposes: ['account', 'academic'] };
const expected = { schoolRef: school, batchRef, purpose: 'account', reviewers: [reviewerRef] };
function row(n = 1) {
  return { schoolRef: school, batchRef, subjectRef: 'SYNTHETIC-STUDENT-' + n, purpose: 'account', evidenceRef: 'SYNTHETIC-PROOF-' + n };
}
function evidence(r = row()) {
  return {
    ...r, policyVersion: requirements.policyVersion, agreementVersion: requirements.agreementVersion,
    privateCustodyRef: 'SYNTHETIC-CUSTODY', reviewerRef, status: 'approved', revoked: false,
    recordedAt: '2027-01-01T10:00:00.000Z', reviewedAt: '2027-01-01T11:00:00.000Z',
    effectiveAt: '2027-01-01T12:00:00.000Z', expiresAt: '2027-03-01T00:00:00.000Z',
    basis: 'representative-authorization', representativeRef: 'SYNTHETIC-REPRESENTATIVE',
    authorityReview: 'approved', exceptionRef: null, exceptionReview: 'not-applicable',
    interestReview: 'approved', rightsReview: 'approved', listeningReview: 'approved',
  };
}
function input(rows = [row()]) {
  return {
    at, requirements: structuredClone(requirements), expected: structuredClone(expected),
    batch: { environment: 'synthetic', schoolRef: school, batchRef, purpose: 'account', policyVersion: requirements.policyVersion, agreementVersion: requirements.agreementVersion, rows },
    evidenceRegistry: rows.map(evidence),
    institution: {
      environment: 'synthetic', schoolRef: school,
      policy: { status: 'approved', version: requirements.policyVersion },
      agreement: { status: 'approved', version: requirements.agreementVersion, revoked: false, effectiveAt: '2027-01-01T00:00:00.000Z', expiresAt: '2027-02-01T00:00:00.000Z' },
      evidence: { contractRef: 'SYNTHETIC-CONTRACT', annexRef: 'SYNTHETIC-ANNEX', legalReviewRef: 'SYNTHETIC-LEGAL', privateCustodyRef: 'SYNTHETIC-CUSTODY' },
      roles: { controllerRef: school, processorRef: 'SYNTHETIC-SERVICE' }, purposes: ['academic', 'account'],
      providers: { reviewed: true, version: requirements.providerMapVersion }, minorAuthorityReview: 'approved',
    },
  };
}
function safe(result) { assert.equal(result.allowRealData, false); assert.equal(result.demoOnly, true); }
function rejected(f, reason, index = 0) {
  const r = assess(f); safe(r);
  assert(!r.accepted.some((row) => row.index === index));
  assert(r.rejected.find((row) => row.index === index)?.reasons.includes(reason), JSON.stringify(r));
}
function blocked(f, reason) {
  const r = assess(f); safe(r); assert.deepEqual(r.accepted, []); assert(r.blockers.includes(reason), JSON.stringify(r));
}

test('mixed batch retains only approved fictional row with opaque proof and reviewer, rejects pending/revoked/missing', () => {
  const f = input([row(1), row(2), row(3), row(4)]);
  f.evidenceRegistry[1].status = 'pending'; f.evidenceRegistry[2].revoked = true; f.evidenceRegistry.pop();
  const r = assess(f); safe(r);
  assert.deepEqual(r.accepted, [{ index: 0, schoolRef: school, batchRef, subjectRef: row(1).subjectRef, purpose: 'account', evidenceRef: row(1).evidenceRef, reviewerRef, reviewedAt: '2027-01-01T11:00:00.000Z' }]);
  assert.deepEqual(r.rejected, [
    { index: 1, reasons: ['EVIDENCE_PENDING_OR_REVOKED'] },
    { index: 2, reasons: ['EVIDENCE_PENDING_OR_REVOKED'] },
    { index: 3, reasons: ['EVIDENCE_MISSING_OR_AMBIGUOUS'] },
  ]);
});
test('institutional evidence is recomputed, provisional T001 or revoked T041 blocks all', () => {
  const f = input(); f.institution.policy.status = 'pending'; blocked(f, 'INSTITUTIONAL_REVIEW_PENDING');
  const g = input(); g.institution.agreement.revoked = true; blocked(g, 'INSTITUTIONAL_REVIEW_PENDING');
});
test('second school cannot reuse first school evidence or approval', () => {
  const f = input(); f.expected.schoolRef = 'SYNTHETIC-SCHOOL-B'; blocked(f, 'REVIEW_CONTEXT_INVALID');
  const g = input(); g.evidenceRegistry[0].schoolRef = 'SYNTHETIC-SCHOOL-B'; rejected(g, 'EVIDENCE_SCOPE_MISMATCH');
  const h = input(); h.batch.rows[0].schoolRef = 'SYNTHETIC-SCHOOL-B'; rejected(h, 'ROW_SCOPE_MISMATCH');
});
test('second school can review only its own fictional evidence', () => {
  const f = input();
  const other = 'SYNTHETIC-SCHOOL-B';
  const oldProof = structuredClone(f.evidenceRegistry[0]);
  f.requirements.schoolRef = f.expected.schoolRef = f.batch.schoolRef = f.institution.schoolRef = other;
  f.institution.roles.controllerRef = other;
  f.batch.rows[0].schoolRef = other;
  f.evidenceRegistry[0].schoolRef = other;
  const r = assess(f); safe(r); assert.equal(r.accepted.length, 1);
  assert.equal(r.accepted[0].schoolRef, other);
  f.evidenceRegistry[0] = oldProof;
  rejected(f, 'EVIDENCE_SCOPE_MISMATCH');
});
test('approved first batch proof cannot be replayed against another batch or subject', () => {
  const f = input(); f.evidenceRegistry[0].batchRef = 'SYNTHETIC-BATCH-2'; rejected(f, 'EVIDENCE_SCOPE_MISMATCH');
  const g = input(); g.evidenceRegistry[0].subjectRef = 'SYNTHETIC-STUDENT-2'; rejected(g, 'EVIDENCE_SCOPE_MISMATCH');
  const h = input(); h.batch.batchRef = 'SYNTHETIC-BATCH-2'; blocked(h, 'BATCH_SCOPE_MISMATCH');
});
test('substituted policy or agreement versions do not inherit approval', () => {
  const f = input(); f.batch.agreementVersion = 'fixture-old'; blocked(f, 'BATCH_VERSION_MISMATCH');
  const g = input(); g.evidenceRegistry[0].policyVersion = 'fixture-old'; rejected(g, 'EVIDENCE_VERSION_MISMATCH');
});
test('duplicate identities or references reject every conflicting row, not first-wins', () => {
  const f = input([row(1), row(1)]);
  rejected(f, 'DUPLICATE_ROW_OR_REFERENCE', 0); rejected(f, 'DUPLICATE_ROW_OR_REFERENCE', 1);
  const g = input([row(1), { ...row(2), evidenceRef: row(1).evidenceRef }]);
  rejected(g, 'DUPLICATE_ROW_OR_REFERENCE', 0); rejected(g, 'DUPLICATE_ROW_OR_REFERENCE', 1);
  const h = input(); h.evidenceRegistry.push(evidence()); rejected(h, 'EVIDENCE_MISSING_OR_AMBIGUOUS');
  const j = input([row(1), { ...row(1), unexpected: 'no-retener' }]);
  rejected(j, 'DUPLICATE_ROW_OR_REFERENCE', 0); rejected(j, 'ROW_SCHEMA_INVALID', 1);
});
test('core permission does not imply optional purpose or permission for a different core purpose', () => {
  const f = input(); f.batch.rows[0].purpose = 'academic'; rejected(f, 'ROW_SCOPE_MISMATCH');
  const g = input(); g.batch.purpose = g.expected.purpose = 'league'; blocked(g, 'PURPOSE_NOT_ENABLED');
  const h = input(); h.batch.rows[0].purpose = 'freeMessaging'; rejected(h, 'PURPOSE_NOT_ENABLED');
  const j = input(); j.evidenceRegistry[0].purpose = 'academic'; rejected(j, 'EVIDENCE_SCOPE_MISMATCH');
});
test('unverified representative, rights, listening, legal basis or exception cannot pass', () => {
  for (const field of ['interestReview', 'rightsReview', 'listeningReview']) {
    const f = input(); f.evidenceRegistry[0][field] = 'pending'; rejected(f, 'MINOR_RIGHTS_REVIEW_REQUIRED');
  }
  const g = input(); g.evidenceRegistry[0].representativeRef = null; rejected(g, 'REPRESENTATIVE_EVIDENCE_REQUIRED');
  const h = input(); h.evidenceRegistry[0].authorityReview = 'pending'; rejected(h, 'AUTHORITY_UNVERIFIED');
  const k = input(); k.evidenceRegistry[0].basis = 'unknown'; rejected(k, 'LEGAL_BASIS_UNVERIFIED');
  const j = input(); Object.assign(j.evidenceRegistry[0], { basis: 'reviewed-exception', representativeRef: null, exceptionRef: 'SYNTHETIC-EXCEPTION', exceptionReview: 'pending' }); rejected(j, 'EXCEPTION_REVIEW_REQUIRED');
  j.evidenceRegistry[0].exceptionReview = 'approved';
  const r = assess(j); safe(r); assert.equal(r.accepted.length, 1); // fictional review only
});
test('reviewer and proof custody must be verified by the trusted review context', () => {
  const f = input(); f.evidenceRegistry[0].reviewerRef = 'SYNTHETIC-OTHER'; rejected(f, 'REVIEWER_UNVERIFIED');
  const g = input(); g.evidenceRegistry[0].privateCustodyRef = null; rejected(g, 'CUSTODY_REFERENCE_REQUIRED');
});
test('future review, missing revocation, expiration, invalid or inverted dates block', () => {
  for (const values of [
    { reviewedAt: '2027-01-03T00:00:00.000Z' }, { expiresAt: at },
    { effectiveAt: '2027-01-03T00:00:00.000Z' }, { recordedAt: 'not-a-date' },
    { recordedAt: '2027-01-01T11:30:00.000Z' },
  ]) {
    const f = input(); Object.assign(f.evidenceRegistry[0], values); rejected(f, 'EVIDENCE_OUTSIDE_VALIDITY');
  }
  const g = input(); g.evidenceRegistry[0].revoked = null; rejected(g, 'EVIDENCE_PENDING_OR_REVOKED');
});
test('unknown fields or non-synthetic identifiers are not retained or echoed', () => {
  const f = input(); f.batch.rows[0].unexpected = 'SHOULD-NOT-ECHO';
  const r = assess(f); safe(r); assert.deepEqual(r.accepted, []); assert(!JSON.stringify(r).includes('SHOULD-NOT-ECHO'));
  const g = input(); g.batch.rows[0].subjectRef = 'NON-FIXTURE'; rejected(g, 'ROW_SCHEMA_INVALID');
  const h = input(); h.evidenceRegistry[0].unexpected = 'SHOULD-NOT-ECHO'; rejected(h, 'EVIDENCE_SCHEMA_INVALID');
  const j = input(); j.batch.environment = 'real'; blocked(j, 'SYNTHETIC_BATCH_REQUIRED');
});
test('bounded and invalid envelope/registry are rejected without iteration or output of input', () => {
  const f = input(Array.from({ length: 201 }, (_, i) => row(i + 1))); blocked(f, 'SYNTHETIC_BATCH_REQUIRED');
  const g = input(); g.evidenceRegistry = null; blocked(g, 'EVIDENCE_REGISTRY_INVALID');
  const h = input(); h.at = 'invalid'; blocked(h, 'REVIEW_TIME_INVALID');
  const j = input([]); blocked(j, 'SYNTHETIC_BATCH_REQUIRED');
  const k = input(); k.expected.reviewers = []; blocked(k, 'REVIEW_CONTEXT_INVALID');
});
