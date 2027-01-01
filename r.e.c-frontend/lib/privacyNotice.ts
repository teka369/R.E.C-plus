/** Revisión informativa, no una política aprobada ni evidencia de consentimiento.
 * Las futuras versiones aprobadas requieren revisión y un documento inmutable.
 * No reutilizar esta revisión como identificador de una autorización.
 */
export const PRIVACY_NOTICE = {
  href: "/privacidad",
  label: "Privacidad y tratamiento de datos",
  revision: "informativa-2027-01-01.1",
  status: "pending-approval",
} as const;
