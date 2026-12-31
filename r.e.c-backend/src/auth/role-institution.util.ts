import { UserRole } from '../users/dto/user-role.enum';

/** Platform identities are global; every institutional role needs a school. */
export function hasValidRoleInstitution(
  role: string,
  institutionId: number | null,
): boolean {
  if (role === String(UserRole.SUPER_ADMIN)) return institutionId === null;
  return (
    Object.values(UserRole).some((candidate) => String(candidate) === role) &&
    typeof institutionId === 'number' &&
    Number.isSafeInteger(institutionId) &&
    institutionId > 0
  );
}
