import type { StudentAcademicRecord } from "@/lib/performanceApi";

/** Unattributed records remain visible, but must never seed the current grade editor. */
export function LegacyAcademicRecords({ records = [] }: { records?: StudentAcademicRecord[] }) {
  if (!records.length) return null;
  return (
    <details className="min-w-0 rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 text-sm">
      <summary className="cursor-pointer break-words font-semibold text-rec-text-primary">
        Registros anteriores sin período confirmado ({records.length})
      </summary>
      <p className="mt-2 text-rec-text-muted">
        Se conservan para consulta. No forman parte de las notas, inasistencias ni promedios del período mostrado.
      </p>
      <ul className="mt-3 space-y-3">
        {records.map((record) => (
          <li key={record.id} className="break-words border-t border-rec-border-default pt-3">
            <p className="font-medium text-rec-text-primary">{record.subject.nombre}</p>
            <p className="text-rec-text-secondary">
              Nota final: {record.notaFinal?.toFixed(2) ?? "Sin nota"} · Inasistencias: {record.inasistenciasJustificadas + record.inasistenciasInjustificadas}
            </p>
            {record.observaciones && <p className="mt-1 text-rec-text-muted">{record.observaciones}</p>}
          </li>
        ))}
      </ul>
    </details>
  );
}
