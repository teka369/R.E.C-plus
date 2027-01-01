/** Simple foreign keys do not prove that a publication belongs to one
 * school. Administrative history may include a retired same-school subject
 * or archived author, but never a reference to another institution. */
export function publicationTenantIdentity(school: number) {
  return {
    group: { institutionId: school, grade: { institutionId: school } },
    subject: { institutionId: school },
    teacher: { institutionId: school },
  };
}

/** Operational readers and aggregates additionally require a live subject. */
export function publicationTenantScope(school: number) {
  const identity = publicationTenantIdentity(school);
  return {
    ...identity,
    subject: { ...identity.subject, deletedAt: null },
  };
}
