import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/layouts/Navbar";
import Footer from "@/components/layouts/Footer";

export const dynamic = "force-static";
export const revalidate = false;

export const metadata: Metadata = {
  title: "REC y Q10 — Lo que se puede afirmar",
  description:
    "Qué hace REC hoy en notas, recuperaciones, horarios y roles. Esta página no califica a Q10 ni publica precios, plazos o ventajas que no estén en el producto.",
  alternates: { canonical: "/vs/q10" },
  openGraph: {
    title: "REC y Q10 — Lo que se puede afirmar",
    description:
      "Capacidades verificables de REC. Q10 no se puntúa aquí.",
    url: "/vs/q10",
  },
};

/* ── Datos de comparación ────────────────────────────────────────────── */

interface ComparisonRow {
  feature: string;
  recedu: string;
  q10: string;
  advantage: "recedu" | "q10" | "tie";
}

const comparisonTable: ComparisonRow[] = [
  {
    feature: "Recuperaciones",
    recedu: "Hay un módulo para secretaría, docentes y estudiantes.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
  {
    feature: "Notas",
    recedu: "Registro y consulta por periodo, con la vista de cada rol.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
  {
    feature: "Horarios, materiales y temarios",
    recedu: "Están en los paneles. Si no hay grupo, la pantalla lo dice.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
  {
    feature: "Observaciones",
    recedu: "Canal entre docente y estudiante, con estado.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
  {
    feature: "Roles",
    recedu: "Secretaría, docente, estudiante y administración global.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
  {
    feature: "Boletines y certificados",
    recedu: "No están publicados como función activa.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
  {
    feature: "Precio y plazo de arranque",
    recedu: "No se publican precio, demo de 15 minutos ni puesta en marcha en 24 horas.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
  {
    feature: "Contacto",
    recedu: "Correo, teléfono y WhatsApp publicados en Contacto.",
    q10: "No lo verificamos en esta página.",
    advantage: "tie",
  },
];

const receduStrengths = [
  {
    icon: "",
    title: "Recuperaciones",
    text: "El flujo existe para secretaría, docentes y estudiantes. No se describe aquí como automático ni como superior al de otro proveedor.",
  },
  {
    icon: "",
    title: "Notas por rol",
    text: "Docente, estudiante y secretaría entran a paneles distintos. Cada quien ve lo que su permiso permite.",
  },
  {
    icon: "",
    title: "Jornada del día",
    text: "Horario, materiales y temarios están en el producto. Un estudiante sin grupo ve el vacío, no una lista inventada.",
  },
  {
    icon: "",
    title: "Observaciones",
    text: "Hay registro y seguimiento entre docente y estudiante. No es una red social ni un chat abierto.",
  },
  {
    icon: "",
    title: "Un colegio, sus datos",
    text: "La administración global crea la institución y al menos una secretaría. El aislamiento entre colegios no cambia.",
  },
  {
    icon: "",
    title: "Lo que no está",
    text: "Boletines, certificados, juegos y un marcador contra Q10 no se venden como funciones activas.",
  },
];

function AdvantageIcon({
  advantage,
}: {
  advantage: ComparisonRow["advantage"];
}) {
  if (advantage === "recedu") {
    return (
      <span
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-rec-text-on-media text-xs font-bold shrink-0"
        style={{ background: "var(--rec-primary)" }}
      >
        ✓
      </span>
    );
  }
  if (advantage === "q10") {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold shrink-0 bg-rec-bg-muted text-rec-text-muted">
        ✓
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold shrink-0 bg-rec-bg-muted text-rec-text-subtle">
      =
    </span>
  );
}

export default function VsQ10Page() {
  return (
    <div className="min-h-screen">
      <Navbar />

      <header className="border-b border-rec-border-default bg-rec-bg-base py-16">
        <div className="mx-auto max-w-3xl px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            Comparación
          </p>
          <h1 className="mt-2 text-4xl font-semibold text-rec-text-primary md:text-5xl">
            Qué hace REC. Q10 no se califica aquí.
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-rec-text-muted">
            Esta página lista capacidades que existen en REC. No puntúa a Q10,
            no publica su precio y no afirma ventajas que no estén en el producto.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/Contacto"
              className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary"
            >
              Hablar con el equipo
            </Link>
            <Link
              href="#comparativa"
              className="inline-flex min-h-11 items-center rounded-lg border border-rec-border-default px-5 text-sm font-semibold text-rec-text-primary"
            >
              Ver lo que sí está
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Veredicto rápido */}
        <section className="border-b border-rec-border-default py-8">
          <div className="mx-auto max-w-3xl px-6">
            <p className="text-sm text-rec-text-muted">
              No hay marcador. Un rector que quiera comparar precios, boletines o trayectoria de Q10 debe pedirlo a ese proveedor. Aquí solo se afirma lo que REC muestra en sus paneles.
            </p>
          </div>
        </section>

        {/* Tabla comparativa */}
        <section
          id="comparativa"
          className="mx-auto max-w-5xl px-6 py-20 scroll-mt-20"
        >
          <div className="text-center mb-12">
            <h2 className="mb-2 text-3xl font-semibold text-rec-text-primary">
              Lo que sí está en REC
            </h2>
            <p className="mx-auto max-w-2xl text-rec-text-muted">
              Ocho criterios. La columna de Q10 no otorga ni resta puntos.
            </p>
          </div>

          {/* Desktop */}
          <div
            className="hidden md:block rounded-2xl border overflow-hidden"
            style={{ borderColor: "var(--rec-border-default)" }}
          >
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "var(--rec-soft)" }}>
                  <th
                    className="text-left px-6 py-4 font-bold"
                    style={{ color: "var(--rec-title)" }}
                  >
                    Criterio
                  </th>
                  <th
                    className="text-left px-6 py-4 font-bold"
                    style={{ color: "var(--rec-primary)" }}
                  >
                    Recedu
                  </th>
                  <th
                    className="text-left px-6 py-4 font-bold"
                    style={{ color: "var(--rec-title)" }}
                  >
                    Q10
                  </th>
                  <th className="px-4 py-4 w-16" />
                </tr>
              </thead>
              <tbody>
                {comparisonTable.map((row, i) => (
                  <tr
                    key={row.feature}
                    style={{
                      background:
                        i % 2 === 0
                          ? "var(--rec-bg-elevated)"
                          : "var(--rec-bg-base)",
                    }}
                  >
                    <td
                      className="px-6 py-4 font-semibold"
                      style={{ color: "var(--rec-title)" }}
                    >
                      {row.feature}
                    </td>
                    <td className="px-6 py-4 text-rec-text-secondary">
                      {row.recedu}
                    </td>
                    <td className="px-6 py-4 text-rec-text-muted">
                      {row.q10}
                    </td>
                    <td className="px-4 py-4 text-center">
                      <AdvantageIcon advantage={row.advantage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile */}
          <div className="md:hidden space-y-4">
            {comparisonTable.map((row) => (
              <div
                key={row.feature}
                className="rounded-2xl border p-5"
                style={{
                  borderColor: "var(--rec-border-default)",
                  background: "var(--rec-bg-elevated)",
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <h3
                    className="font-bold"
                    style={{ color: "var(--rec-title)" }}
                  >
                    {row.feature}
                  </h3>
                  <AdvantageIcon advantage={row.advantage} />
                </div>
                <div className="space-y-2 text-sm">
                  <div>
                    <span
                      className="font-semibold"
                      style={{ color: "var(--rec-primary)" }}
                    >
                      Recedu:{" "}
                    </span>
                    <span className="text-rec-text-secondary">
                      {row.recedu}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-rec-text-muted">
                      Q10:{" "}
                    </span>
                    <span className="text-rec-text-muted">{row.q10}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* CTA mid-page */}
        <section className="py-10">
          <div className="mx-auto max-w-2xl px-6">
            <div className="rounded-2xl border border-rec-border-default p-8 text-center">
              <p className="mb-2 text-2xl font-semibold text-rec-text-primary">
                ¿Quieres ver el producto?
              </p>
              <p className="mb-6 text-sm text-rec-text-muted">
                El contacto abre correo, teléfono o WhatsApp. No hay una demo de 15 minutos prometida en esta página.
              </p>
              <Link
                href="/Contacto"
                className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary"
              >
                Ir a contacto
              </Link>
            </div>
          </div>
        </section>

        {/* Fortalezas */}
        <section className="py-20" style={{ background: "var(--rec-soft)" }}>
          <div className="mx-auto max-w-6xl px-6">
            <div className="text-center mb-14">
              <span
                className="inline-block mb-3 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider bg-rec-bg-elevated"
                style={{ color: "var(--rec-primary-strong)" }}
              >
                En el producto
              </span>
              <h2 className="text-3xl font-semibold text-rec-text-primary">
                Lo que un colegio puede abrir hoy
              </h2>
              <div
                className="h-1 w-14 mx-auto mt-3 rounded-full"
                style={{
                  background:
                    "linear-gradient(90deg, var(--rec-primary), var(--rec-leaf))",
                }}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {receduStrengths.map((s) => (
                <article
                  key={s.title}
                  className="rec-glass rounded-2xl p-7 hover:shadow-md transition"
                >
                  <h3
                    className="font-bold text-lg mb-2"
                    style={{ color: "var(--rec-title)" }}
                  >
                    {s.title}
                  </h3>
                  <p className="text-sm text-rec-text-muted leading-relaxed">
                    {s.text}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-6 py-16">
          <h2 className="text-2xl font-semibold text-rec-text-primary">Q10 queda fuera del marcador</h2>
          <p className="mt-3 text-sm leading-relaxed text-rec-text-muted">
            No publicamos años de mercado, clientes, precios ni módulos de Q10. Eso lo dice su propio sitio. REC tampoco se presenta como gratuita, ni como reemplazo, ni como un arranque en 24 horas.
          </p>
        </section>

        {/* Cross-links */}
        <section className="mx-auto max-w-4xl px-6 py-16 text-center">
          <h2 className="text-2xl font-semibold text-rec-text-primary">
            Páginas del producto
          </h2>
          <ul className="mt-4 divide-y divide-rec-border-default border-y border-rec-border-default text-left">
            {[
              { href: "/funcionalidades/recuperaciones-academicas", label: "Recuperaciones", desc: "El flujo que ya existe." },
              { href: "/funcionalidades/gestion-notas", label: "Notas", desc: "Calificaciones por rol." },
              { href: "/funcionalidades/reportes-docentes", label: "Reportes", desc: "Lectura con los datos cargados." },
            ].map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block text-sm font-medium text-rec-text-primary">{link.label}</span>
                    <span className="block text-xs text-rec-text-muted">{link.desc}</span>
                  </span>
                  <span className="text-sm font-semibold text-rec-primary">Ver</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-t border-rec-border-default py-16">
          <div className="mx-auto max-w-xl px-6 text-center">
            <h2 className="text-2xl font-semibold text-rec-text-primary">
              Si el colegio quiere verlo, el camino es contacto.
            </h2>
            <p className="mb-8 mt-3 text-sm text-rec-text-muted">
              No hay demo cronometrada ni promesa de gratuidad en esta página.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/Contacto"
                className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary"
              >
                Hablar con el equipo
              </Link>
              <Link
                href="/Informacion"
                className="inline-flex min-h-11 items-center rounded-lg border border-rec-border-default px-5 text-sm font-semibold text-rec-text-primary"
              >
                Qué es REC
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
