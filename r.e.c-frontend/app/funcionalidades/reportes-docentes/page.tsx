import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/layouts/Navbar";
import Footer from "@/components/layouts/Footer";

export const dynamic = "force-static";
export const revalidate = false;

export const metadata: Metadata = {
  title: "Reportes para Docentes — Análisis de Rendimiento Académico",
  description:
    "Consulta notas, cobertura e inasistencias por grupo y materia del período activo. Revisa cada corte y descarga el reporte docente en Excel.",
  alternates: { canonical: "/funcionalidades/reportes-docentes" },
  openGraph: {
    title: "Reportes para Docentes | Recedu",
    description:
      "Filtra por grupo, materia y corte del período activo. Descarga en Excel el detalle por estudiante y el resumen del grupo.",
    url: "/funcionalidades/reportes-docentes",
  },
};

const benefits = [
  {
    icon: "📉",
    title: "Seguimiento del grupo",
    text: "Distingue a quienes están por debajo del mínimo de quienes aún no tienen una calificación.",
  },
  {
    icon: "⏱️",
    title: "Notas y definitivas",
    text: "Consulta el resultado de un corte junto a la definitiva del período y reconoce los ajustes manuales.",
  },
  {
    icon: "📤",
    title: "Descarga en Excel",
    text: "El archivo de uso interno reúne el detalle por estudiante y el resumen del grupo en dos hojas.",
  },
];

const reportTypes = [
  {
    title: "Rendimiento por grupo",
    desc: "El promedio de la materia incluye solo a estudiantes con nota. La cobertura indica cuántos tienen una calificación.",
    icon: "📊",
  },
  {
    title: "Seguimiento individual",
    desc: "Busca por nombre o apellido para localizar a un estudiante en el grupo.",
    icon: "👤",
  },
  {
    title: "Notas por corte",
    desc: "Elige un corte dentro del período activo. Una calificación de cero cuenta en el promedio y se distingue de una nota pendiente.",
    icon: "📈",
  },
  {
    title: "Estudiantes en riesgo",
    desc: "Filtra las notas inferiores al mínimo del colegio para decidir quién necesita acompañamiento.",
    icon: "⚠️",
  },
  {
    title: "Faltas acumuladas",
    desc: "Revisa por separado las faltas justificadas e injustificadas de la materia, acumuladas durante el período.",
    icon: "🔄",
  },
  {
    title: "Resumen de la materia",
    desc: "Consulta el promedio y qué proporción del grupo alcanza el mínimo. El cálculo de aprobación toma como base la matrícula completa.",
    icon: "🏫",
  },
];

const steps = [
  {
    n: "01",
    title: "Selección de parámetros",
    desc: "Abre Reportes en el menú docente. Elige uno de tus grupos y una materia asignada.",
  },
  {
    n: "02",
    title: "Selección del corte",
    desc: "Consulta el período activo completo o selecciona el corte que deseas revisar.",
  },
  {
    n: "03",
    title: "Análisis y acción",
    desc: "Revisa los indicadores, identifica los casos que requieren atención y toma decisiones informadas.",
  },
  {
    n: "04",
    title: "Exportación",
    desc: "Descarga el Excel del grupo completo. Los filtros de búsqueda solo afectan la vista previa.",
  },
];

export default function ReportesDocentesPage() {
  return (
    <div className="min-h-screen">
      <Navbar />

      <header className="border-b border-rec-border-default bg-rec-bg-base py-16 text-rec-text-primary">
        <div className="mx-auto max-w-3xl px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            Reportes
          </p>
          <h1 className="mb-4 mt-2 text-4xl font-semibold text-rec-text-primary md:text-5xl">
            Del grupo a la nota de cada estudiante
          </h1>
          <p className="max-w-xl text-lg text-rec-text-muted">
            Revisa el rendimiento de cada materia del período activo y descarga un Excel de uso interno con las calificaciones y faltas registradas.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/Contacto"
              className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary"
            >
              Hablar con el equipo
            </Link>
            <Link
              href="/vs/q10"
              className="rounded-full border border-rec-border-default px-7 py-3 text-sm font-bold text-rec-text-primary"
            >
              Comparar con Q10
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Beneficios */}
        <section className="py-20" style={{ background: "var(--rec-soft)" }}>
          <div className="mx-auto max-w-6xl px-6">
            <div className="text-center mb-14">
              <span
                className="inline-block mb-3 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider bg-rec-bg-elevated"
                style={{ color: "var(--rec-primary-strong)" }}
              >
                Beneficios
              </span>
              <h2
                className="text-3xl font-extrabold"
                style={{ color: "var(--rec-title)" }}
              >
                Qué puedes ver en el reporte
              </h2>
              <div
                className="h-1 w-14 mx-auto mt-3 rounded-full"
                style={{
                  background:
                    "linear-gradient(90deg, var(--rec-primary), var(--rec-leaf))",
                }}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {benefits.map((b) => (
                <article
                  key={b.title}
                  className="rec-glass rounded-2xl p-7 hover:shadow-md transition"
                >
                  <div className="text-4xl mb-4">{b.icon}</div>
                  <h3
                    className="font-bold text-lg mb-2"
                    style={{ color: "var(--rec-title)" }}
                  >
                    {b.title}
                  </h3>
                  <p className="text-sm text-rec-text-muted leading-relaxed">
                    {b.text}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Tipos de reportes */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <div className="text-center mb-12">
            <h2
              className="text-3xl font-extrabold mb-2"
              style={{ color: "var(--rec-title)" }}
            >
              Indicadores y detalle por estudiante
            </h2>
            <p className="text-rec-text-muted max-w-2xl mx-auto">
              Cada docente consulta los grupos y materias que tiene asignados.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {reportTypes.map((r) => (
              <article
                key={r.title}
                className="rounded-2xl border p-6 hover:shadow-md transition"
                style={{
                  borderColor: "var(--rec-border-default)",
                  background: "var(--rec-bg-elevated)",
                }}
              >
                <div className="text-3xl mb-3">{r.icon}</div>
                <h3
                  className="font-bold mb-2"
                  style={{ color: "var(--rec-title)" }}
                >
                  {r.title}
                </h3>
                <p className="text-sm text-rec-text-muted leading-relaxed">
                  {r.desc}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Cómo funciona */}
        <section className="py-20" style={{ background: "var(--rec-soft)" }}>
          <div className="mx-auto max-w-4xl px-6">
            <div className="text-center mb-12">
              <span
                className="inline-block mb-3 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider bg-rec-bg-elevated"
                style={{ color: "var(--rec-primary-strong)" }}
              >
                Proceso
              </span>
              <h2
                className="text-3xl font-extrabold"
                style={{ color: "var(--rec-title)" }}
              >
                De los datos a la acción en 4 pasos
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {steps.map((s) => (
                <div
                  key={s.n}
                  className="rec-glass rounded-2xl p-6 hover:shadow-md transition"
                >
                  <p
                    className="text-xs font-semibold tracking-widest mb-1"
                    style={{ color: "var(--rec-primary)" }}
                  >
                    Paso {s.n}
                  </p>
                  <h3
                    className="font-bold text-lg mb-2"
                    style={{ color: "var(--rec-title)" }}
                  >
                    {s.title}
                  </h3>
                  <p className="text-sm text-rec-text-muted leading-relaxed">
                    {s.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Cross-links */}
        <section className="mx-auto max-w-4xl px-6 py-16 text-center">
          <h2
            className="text-2xl font-extrabold mb-6"
            style={{ color: "var(--rec-title)" }}
          >
            Explora más funcionalidades
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                href: "/funcionalidades/gestion-notas",
                label: "Gestión de notas",
                desc: "Calificaciones y promedios automatizados",
              },
              {
                href: "/funcionalidades/recuperaciones-academicas",
                label: "Recuperaciones",
                desc: "Seguimiento del ciclo de refuerzo",
              },
              {
                href: "/vs/q10",
                label: "Recedu vs Q10",
                desc: "Compara y decide con datos",
              },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rec-glass rounded-2xl p-5 hover:shadow-md transition text-left"
              >
                <p
                  className="font-bold text-sm mb-1"
                  style={{ color: "var(--rec-primary)" }}
                >
                  {link.label}
                </p>
                <p className="text-xs text-rec-text-muted">{link.desc}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-rec-border-default py-16 text-center">
          <div className="mx-auto max-w-xl px-6">
            <h2 className="mb-3 text-2xl font-semibold text-rec-text-primary">
              Un informe para el seguimiento interno
            </h2>
            <p className="mb-8 text-rec-text-muted">
              El archivo contiene información de todo el grupo. Resérvalo para el personal autorizado del colegio.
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
                Conocer la plataforma
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
