/** A missing claim is valid only at epoch zero (legacy issued JWT).
 * No timestamp comparisons or coercion.
 */
export function matchesAuthVersion(current: number, claim: unknown): boolean {
  return current === (claim === undefined ? 0 : claim);
}
export const matchesInstitutionAuthVersion = matchesAuthVersion;
