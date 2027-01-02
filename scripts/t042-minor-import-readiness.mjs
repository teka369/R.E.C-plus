// Synthetic, offline preflight only. No DB, API, file read, PII or activation.
import { simulateTreatmentReadiness } from './t041-treatment-readiness.mjs';

const CORE_PURPOSES = new Set(['account', 'academic']);
const LIMIT = 200;
const fixture = (value) => typeof value === 'string' && /^SYNTHETIC-[A-Z0-9-]{1,64}$/.test(value);
const timestamp = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const exactKeys = (value, keys) => record(value) &&
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const rowKeys = ['schoolRef', 'batchRef', 'subjectRef', 'purpose', 'evidenceRef'];
const evidenceKeys = [
  ...rowKeys, 'policyVersion', 'agreementVersion', 'privateCustodyRef', 'reviewerRef',
  'recordedAt', 'reviewedAt', 'effectiveAt', 'expiresAt', 'revoked', 'status',
  'basis', 'representativeRef', 'authorityReview', 'exceptionRef', 'exceptionReview',
  'interestReview', 'rightsReview', 'listeningReview',
];
const batchKeys = ['environment', 'schoolRef', 'batchRef', 'purpose', 'policyVersion', 'agreementVersion', 'rows'];

function safeRow(row) {
  return exactKeys(row, rowKeys) && [row.schoolRef, row.batchRef, row.subjectRef, row.evidenceRef].every(fixture) &&
    typeof row.purpose === 'string';
}
function addCount(map, key) { map.set(key, (map.get(key) ?? 0) + 1); }
function reviewEvidence(evidence, row, requirements, expected, at) {
  const reasons = [];
  if (!exactKeys(evidence, evidenceKeys)) return ['EVIDENCE_SCHEMA_INVALID'];
  if (rowKeys.some((key) => evidence[key] !== row[key])) reasons.push('EVIDENCE_SCOPE_MISMATCH');
  if (evidence.policyVersion !== requirements.policyVersion ||
      evidence.agreementVersion !== requirements.agreementVersion) reasons.push('EVIDENCE_VERSION_MISMATCH');
  if (!fixture(evidence.privateCustodyRef)) reasons.push('CUSTODY_REFERENCE_REQUIRED');
  if (!fixture(evidence.reviewerRef) || !expected.reviewers.includes(evidence.reviewerRef)) reasons.push('REVIEWER_UNVERIFIED');
  if (evidence.status !== 'approved' || evidence.revoked !== false) reasons.push('EVIDENCE_PENDING_OR_REVOKED');
  if (![evidence.recordedAt, evidence.reviewedAt, evidence.effectiveAt, evidence.expiresAt, at].every(timestamp) ||
      Date.parse(evidence.recordedAt) > Date.parse(evidence.reviewedAt) ||
      Date.parse(evidence.reviewedAt) > Date.parse(at) ||
      Date.parse(evidence.effectiveAt) > Date.parse(at) ||
      Date.parse(evidence.expiresAt) <= Date.parse(at) ||
      Date.parse(evidence.expiresAt) <= Date.parse(evidence.effectiveAt)) reasons.push('EVIDENCE_OUTSIDE_VALIDITY');
  // Separate authority paths; a reviewed fictional exception is NOT a legal
  // conclusion or a substitute for the rights and best-interest review.
  if (evidence.authorityReview !== 'approved') reasons.push('AUTHORITY_UNVERIFIED');
  if (evidence.basis === 'representative-authorization') {
    if (!fixture(evidence.representativeRef) || evidence.exceptionRef !== null ||
        evidence.exceptionReview !== 'not-applicable') reasons.push('REPRESENTATIVE_EVIDENCE_REQUIRED');
  } else if (evidence.basis === 'reviewed-exception') {
    if (evidence.representativeRef !== null || !fixture(evidence.exceptionRef) ||
        evidence.exceptionReview !== 'approved') reasons.push('EXCEPTION_REVIEW_REQUIRED');
  } else reasons.push('LEGAL_BASIS_UNVERIFIED');
  if (evidence.interestReview !== 'approved' || evidence.rightsReview !== 'approved' ||
      evidence.listeningReview !== 'approved') reasons.push('MINOR_RIGHTS_REVIEW_REQUIRED');
  return reasons;
}

/**
 * Model a current, school-scoped trusted review context and privately
 * resolved fictional evidence catalogue. Never use client-provided booleans
 * as an authority in a real API. No actual row data or documents are accepted.
 */
export function simulateMinorImportBatch({ institution, requirements, batch, expected, evidenceRegistry, at } = {}) {
  const blockers = [];
  const result = { demoOnly: true, allowRealData: false, accepted: [], rejected: [], blockers };
  const validContext = record(requirements) && exactKeys(expected, ['schoolRef', 'batchRef', 'purpose', 'reviewers']) &&
    fixture(expected.schoolRef) && fixture(expected.batchRef) && requirements.schoolRef === expected.schoolRef &&
    Array.isArray(expected.reviewers) && expected.reviewers.length > 0 &&
    expected.reviewers.every(fixture) && new Set(expected.reviewers).size === expected.reviewers.length;
  if (!validContext) blockers.push('REVIEW_CONTEXT_INVALID');
  const validBatch = exactKeys(batch, batchKeys) && batch.environment === 'synthetic' &&
    fixture(batch.schoolRef) && fixture(batch.batchRef) && Array.isArray(batch.rows) &&
    batch.rows.length > 0 && batch.rows.length <= LIMIT;
  if (!validBatch) blockers.push('SYNTHETIC_BATCH_REQUIRED');
  if (!Array.isArray(evidenceRegistry) || evidenceRegistry.length > LIMIT) blockers.push('EVIDENCE_REGISTRY_INVALID');
  if (!timestamp(at)) blockers.push('REVIEW_TIME_INVALID');
  if (blockers.length) return result;

  // Recompute T041 instead of trusting an arbitrary "approved" result.
  if (!simulateTreatmentReadiness(institution, requirements, at).eligibleForSimulatedReview)
    blockers.push('INSTITUTIONAL_REVIEW_PENDING');
  if (batch.schoolRef !== expected.schoolRef || batch.batchRef !== expected.batchRef ||
      batch.purpose !== expected.purpose) blockers.push('BATCH_SCOPE_MISMATCH');
  if (batch.policyVersion !== requirements.policyVersion || batch.agreementVersion !== requirements.agreementVersion)
    blockers.push('BATCH_VERSION_MISMATCH');
  if (!CORE_PURPOSES.has(batch.purpose) || !Array.isArray(requirements.purposes) ||
      !requirements.purposes.includes(batch.purpose)) blockers.push('PURPOSE_NOT_ENABLED');
  if (blockers.length) return result;

  const subjects = new Map(), refs = new Map(), evidenceByRef = new Map();
  for (const row of batch.rows) {
    // Malformed rows still make an otherwise valid matching reference
    // ambiguous. Never allow a valid-looking twin to win by ordering.
    if (!record(row)) continue;
    if (fixture(row.subjectRef)) addCount(subjects, row.subjectRef);
    if (fixture(row.evidenceRef)) addCount(refs, row.evidenceRef);
  }
  for (const evidence of evidenceRegistry) {
    if (!record(evidence) || !fixture(evidence.evidenceRef)) continue;
    if (!evidenceByRef.has(evidence.evidenceRef)) evidenceByRef.set(evidence.evidenceRef, []);
    evidenceByRef.get(evidence.evidenceRef).push(evidence);
  }
  for (const [index, row] of batch.rows.entries()) {
    const reasons = [];
    if (!safeRow(row)) {
      result.rejected.push({ index, reasons: ['ROW_SCHEMA_INVALID'] });
      continue;
    }
    if (row.schoolRef !== batch.schoolRef || row.batchRef !== batch.batchRef ||
        row.purpose !== batch.purpose) reasons.push('ROW_SCOPE_MISMATCH');
    if (!CORE_PURPOSES.has(row.purpose)) reasons.push('PURPOSE_NOT_ENABLED');
    if (subjects.get(row.subjectRef) !== 1 || refs.get(row.evidenceRef) !== 1) reasons.push('DUPLICATE_ROW_OR_REFERENCE');
    const matches = evidenceByRef.get(row.evidenceRef) ?? [];
    if (matches.length !== 1) reasons.push('EVIDENCE_MISSING_OR_AMBIGUOUS');
    else reasons.push(...reviewEvidence(matches[0], row, requirements, expected, at));
    if (reasons.length) result.rejected.push({ index, reasons });
    else result.accepted.push({
      index, schoolRef: row.schoolRef, batchRef: row.batchRef, subjectRef: row.subjectRef, purpose: row.purpose, evidenceRef: row.evidenceRef,
      reviewerRef: matches[0].reviewerRef, reviewedAt: matches[0].reviewedAt,
    });
  }
  return result;
}
