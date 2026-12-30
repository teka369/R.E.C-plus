// Browser coordination only: neither the revision nor a matching header
// authenticates a caller. Nest still authorizes every protected operation.
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const REVISION = new RegExp(`^${UUID}\\.${UUID}$`, "i");
export const SESSION_REVISION_HEADER = "X-Rec-Session-Revision";
export const SESSION_CHANGED_MESSAGE = "La sesión cambió. Vuelve a abrir el panel para continuar.";

export function sessionRevision(value?: string | null): string | null {
  return value && REVISION.test(value) ? value : null;
}

export function sameSessionRevision(expected?: string | null, current?: string | null): boolean {
  const a = sessionRevision(expected);
  const b = sessionRevision(current);
  return !!a && !!b && a.split(".")[0] === b.split(".")[0];
}
