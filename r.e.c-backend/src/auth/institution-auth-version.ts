/**
 * A missing claim is valid only at epoch zero, for access tokens issued
 * before the migration. No timestamp comparisons or coercion.
 */
export function matchesInstitutionAuthVersion(
  current: number,
  claim: unknown,
): boolean {
  return current === (claim === undefined ? 0 : claim);
}
