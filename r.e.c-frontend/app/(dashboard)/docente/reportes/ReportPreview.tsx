import { useState } from "react";
import { FiSearch } from "react-icons/fi";
import {
  calculationNote, percentage, results, scoreText, slotName, type Result, type TeacherReport,
} from "@/lib/teacherReport";

const labels = ["meets", "risk", "missing"] as const;
const segment = { meets: "bg-[#288255]", risk: "bg-[#d45a44]", missing: "bg-[#a0ada7]" };
const badge = {
  meets: "bg-rec-success-bg text-[color:var(--role-primary-strong)]",
  risk: "bg-rec-danger-bg text-[color:color-mix(in_srgb,var(--rec-danger-text)_80%,var(--rec-ink))]",
  missing: "bg-rec-bg-muted text-rec-text-secondary",
};
const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function Summary({ report: r }: { report: TeacherReport }) {
  const { total, graded, counts } = r;
  const metrics = [
    ["Promedio", scoreText(r.average), "Mínimo " + scoreText(r.threshold)],
    ["Cobertura", percentage(graded, total), graded + " de " + total + " con nota"],
    [r.history ? "Alcanzan el mínimo" : "Aprobación", graded ? percentage(counts.meets, total) : "—", counts.meets + " de " + total + (r.history ? " retenidos" : " matriculados")],
    ["En riesgo", String(counts.risk), "Por debajo del mínimo"],
  ];
  return (
    <div className="rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-4 sm:p-5">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-4">
        {metrics.map(([label, value, detail]) => (
          <div key={label}>
            <dt className="text-sm text-rec-text-secondary">{label}</dt>
            <dd className="my-1 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</dd>
            <dd className="text-xs text-rec-text-secondary">{detail}</dd>
          </div>
        ))}
      </dl>
      <div aria-hidden className="mt-5 flex h-2.5 overflow-hidden rounded-full">
        {labels.map(key => <div key={key} className={segment[key]} style={{ width: (100 * counts[key] / total) + "%" }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {labels.map(key => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden className={"size-2.5 rounded-full " + segment[key]} />
            {results[key]} <b className="tabular-nums">{counts[key]}</b>
          </li>
        ))}
      </ul>
      {r.graded > 0 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer py-2 font-semibold">Distribución de notas</summary>
          <ul className="mt-1 grid gap-2 tabular-nums sm:grid-cols-2 sm:gap-x-8">
            {r.distribution.map(({ score, count }) => (
              <li key={score} className="flex items-center gap-3">
                <span className="min-w-12">{scoreText(score)}</span>
                <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-rec-bg-muted">
                  <span className={"block h-full rounded-full " + (score < r.threshold ? segment.risk : segment.meets)}
                    style={{ width: (count * 100 / r.graded) + "%" }} />
                </span>
                <span>{count === 1 ? "1 estudiante" : count + " estudiantes"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="mt-2 border-t border-rec-border-subtle pt-3 text-sm text-rec-text-secondary">
        {calculationNote(r)} El promedio de esta materia excluye a quienes no tienen nota.
      </p>
    </div>
  );
}

export default function ReportPreview({ report }: { report: TeacherReport }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Result | "all">("all");
  const term = normalize(query);
  const visible = report.rows.filter(r => (filter === "all" || filter === r.result)
    && (!term || normalize(r.name).includes(term)));
  const scope = report.slot === "all" ? "Nota del período" : slotName(report.slot);
  return (
    <>
      <Summary report={report} />
      <section className="space-y-3 pt-1" aria-labelledby="preview-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id="preview-title" className="text-lg font-semibold">Estudiantes</h3>
            <p role="status" className="text-sm text-rec-text-secondary">
              {visible.length} de {report.total} en pantalla · {report.history ? "El Excel incluye todas las matrículas históricas autorizadas." : "El Excel incluye todo el grupo."}
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 text-sm sm:w-auto">
            <label className="relative flex min-h-11 min-w-0 flex-1 items-center rounded-xl border border-rec-border-default bg-rec-bg-elevated focus-within:ring-2 sm:min-w-52">
              <FiSearch aria-hidden className="absolute left-3 text-rec-text-secondary" />
              <input aria-label="Buscar estudiante" type="search" placeholder="Buscar estudiante" value={query}
                onChange={e => setQuery(e.target.value)} className="h-full w-full min-w-0 bg-transparent pl-9 pr-2 outline-none" />
            </label>
            <select value={filter} aria-label="Filtrar por estado" onChange={e => setFilter(e.target.value as Result | "all")}
              className="min-h-11 w-full rounded-xl border border-rec-border-default bg-rec-bg-elevated px-3 sm:w-auto">
              <option value="all">Todos los estados</option>
              {labels.map(key => <option key={key} value={key}>{results[key]}</option>)}
            </select>
          </div>
        </div>
        <p className="text-sm text-rec-text-secondary">
          Las faltas son acumuladas del período. J = justificadas, I = injustificadas. El guion indica que falta el dato.
        </p>
        {!visible.length ? (
          <div className="rounded-xl border border-rec-border-default bg-rec-bg-elevated p-5 text-sm">
            No hay coincidencias. <button type="button" className="min-h-11 font-semibold underline"
              onClick={() => { setFilter("all"); setQuery(""); }}>Limpiar filtros</button>
          </div>
        ) : (
          <div className="@container">
            <table className="block w-full text-sm tabular-nums @min-[700px]:table @min-[700px]:overflow-hidden @min-[700px]:rounded-xl @min-[700px]:bg-rec-bg-elevated">
              <caption className="sr-only">Calificaciones de {report.subject}, {report.group}, {slotName(report.slot)}</caption>
              <thead className="sr-only bg-rec-bg-muted text-left text-rec-text-secondary @min-[700px]:not-sr-only">
                <tr>{["Estudiante", scope, "Estado", "Definitiva", "Faltas J", "Faltas I"].map(title =>
                  <th key={title} scope="col" className="px-3 py-3 font-semibold">{title}</th>)}</tr>
              </thead>
              <tbody className="grid gap-3 @min-[700px]:table-row-group">
                {visible.map(row => (
                  <tr key={row.studentId} className="grid grid-cols-2 gap-3 rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 @min-[700px]:table-row @min-[700px]:border-x-0 @min-[700px]:border-t-0">
                    <th scope="row" className="col-span-2 text-left font-semibold [overflow-wrap:anywhere] @min-[700px]:max-w-72 @min-[700px]:px-3 @min-[700px]:py-4">{row.name}</th>
                    <td className="font-semibold @min-[700px]:px-3">
                      <span aria-hidden className="block text-xs font-normal text-rec-text-secondary @min-[700px]:hidden">{scope}</span>
                      {scoreText(row.score)}
                    </td>
                    <td className="min-w-0 @min-[700px]:px-3">
                      <span className={"inline-block rounded-lg px-2 py-1 text-xs font-semibold " + badge[row.result]}>{results[row.result]}</span>
                    </td>
                    <td className="col-span-2 @min-[700px]:px-3">
                      <span aria-hidden className="text-xs text-rec-text-secondary @min-[700px]:hidden">Definitiva · </span>
                      {row.final === null ? "Pendiente" : scoreText(row.final)}
                      {row.manual && <span className="ml-1 text-xs font-medium text-rec-text-secondary">Manual</span>}
                    </td>
                    {[row.justified, row.unjustified].map((count, i) => (
                      <td key={i} className="@min-[700px]:px-3">
                        <span aria-hidden className="block text-xs text-rec-text-secondary @min-[700px]:hidden">Faltas {i ? "I" : "J"}</span>
                        {count ?? "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="pb-4 text-xs text-rec-text-secondary">Uso interno docente. Este reporte no sustituye el boletín oficial.</p>
      </section>
    </>
  );
}
