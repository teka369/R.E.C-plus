// Offline synthetic review model. Not a production gate, not an approval.
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const fixture = (value) => typeof value === 'string' && /^SYNTHETIC-[A-Z0-9-]+$/.test(value);
const timestamp = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const exactList = (actual, expected) => Array.isArray(actual) && Array.isArray(expected) &&
  expected.length > 0 && actual.length === expected.length &&
  actual.every(text) && expected.every(text) &&
  new Set(actual).size === actual.length && new Set(expected).size === expected.length &&
  expected.every((item) => actual.includes(item));

export function simulateTreatmentReadiness(input, expected, at) {
  const blocked = [];
  const facts = input ?? {};
  const req = expected ?? {};
  const evidence = facts.evidence ?? {};
  const isSynthetic = facts.environment === 'synthetic' && fixture(facts.schoolRef) &&
    fixture(req.schoolRef) && fixture(evidence.contractRef) && fixture(evidence.annexRef) &&
    fixture(evidence.legalReviewRef) && fixture(evidence.privateCustodyRef);
  if (!isSynthetic) blocked.push('SYNTHETIC_EVIDENCE_ONLY');
  if (facts.schoolRef !== req.schoolRef) blocked.push('INSTITUTION_MISMATCH');
  if (facts.policy?.status !== 'approved' || !text(req.policyVersion) ||
    facts.policy?.version !== req.policyVersion) blocked.push('POLICY_NOT_APPROVED_OR_CURRENT');
  if (!text(req.agreementVersion) || facts.agreement?.version !== req.agreementVersion ||
    facts.agreement?.status !== 'approved') blocked.push('AGREEMENT_NOT_APPROVED_OR_CURRENT');
  if (!timestamp(at) || !timestamp(facts.agreement?.effectiveAt) ||
    !timestamp(facts.agreement?.expiresAt) ||
    Date.parse(facts.agreement?.effectiveAt) > Date.parse(at) ||
    Date.parse(facts.agreement?.expiresAt) <= Date.parse(at) ||
    Date.parse(facts.agreement?.expiresAt) <= Date.parse(facts.agreement?.effectiveAt)) blocked.push('AGREEMENT_OUTSIDE_VALIDITY');
  if (facts.agreement?.revoked !== false) blocked.push('AGREEMENT_REVOKED_OR_UNKNOWN');
  if (!fixture(facts.roles?.controllerRef) || !fixture(facts.roles?.processorRef) ||
    facts.roles.controllerRef === facts.roles.processorRef) blocked.push('ROLES_UNVERIFIED');
  if (!exactList(facts.purposes, req.purposes)) blocked.push('PURPOSE_SCOPE_MISMATCH');
  if (!text(req.providerMapVersion) || facts.providers?.version !== req.providerMapVersion ||
    facts.providers?.reviewed !== true) blocked.push('PROVIDER_REVIEW_MISSING');
  if (facts.minorAuthorityReview !== 'approved') blocked.push('MINOR_AUTHORITY_REVIEW_MISSING');
  return {
    demoOnly: true,
    eligibleForSimulatedReview: blocked.length === 0,
    // Deliberately never authorizes real intake. A future authenticated
    // server-side workflow must verify private signed evidence, not this model.
    allowRealData: false,
    blocked,
  };
}
