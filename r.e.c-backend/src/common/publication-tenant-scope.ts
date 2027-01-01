/** Simple foreign keys do not prove that a publication belongs to one
 * school. Share the dashboard boundary with other readers and aggregates.
 * An archived author is still valid history if they belong to that school. */
export function publicationTenantScope(school: number) {
  return {
    group: { institutionId: school, grade: { institutionId: school } },
    subject: { institutionId: school, deletedAt: null },
    teacher: { institutionId: school },
  };
}
