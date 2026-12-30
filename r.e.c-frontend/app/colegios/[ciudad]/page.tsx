import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/layouts/Navbar";
import Footer from "@/components/layouts/Footer";

/* ── Datos por ciudad ────────────────────────────────────────────────── */

interface CityData {
  name: string;
  slug: string;
  deptName: string;
  heroSub: string;
  contextParagraph: string;
  localNote: string;
}

const CITIES: Record<string, CityData> = {
  medellin: {
    name: "Medellín",
    slug: "medellin",
    deptName: "Antioquia",
    heroSub:
      "Un colegio de Medellín o del Valle de Aburrá usa el mismo REC: secretaría arma la estructura, el docente gestiona su día y el estudiante consulta lo suyo.",
    contextParagraph:
      "No publicamos un censo de colegios de Medellín ni una lista de clientes en Antioquia. Esta página existe para que una rectoría de la ciudad encuentre el producto, no para simular presencia local.",
    localNote: "No hay oficina publicada en Medellín. El contacto es el mismo correo, teléfono y WhatsApp del equipo.",
  },
  bogota: {
    name: "Bogotá",
    slug: "bogota",
    deptName: "Cundinamarca",
    heroSub:
      "En Bogotá el producto no cambia de reglas: cada institución tiene sus usuarios, sus grupos y su secretaría. REC no promete varias sedes si el colegio no las cargó.",
    contextParagraph:
      "No contamos colegios de Bogotá ni de Cundinamarca. La capital aparece aquí como lugar de búsqueda, no como un mercado que ya atendemos.",
    localNote: "No hay sede publicada en Bogotá. Una demostración, si se acuerda, sale del contacto y no de un calendario automático.",
  },
  cali: {
    name: "Cali",
    slug: "cali",
    deptName: "Valle del Cauca",
    heroSub:
      "Un colegio de Cali entra por el navegador. Notas, recuperaciones, horarios y materiales dependen de lo que secretaría y docentes hayan cargado.",
    contextParagraph:
      "No afirmamos cuántos colegios hay en Cali ni cuántos siguen en Excel. Esta página no duplica Medellín ni Bogotá: nombra el Valle y deja claro que no hay clientes publicados allí.",
    localNote: "No hay oficina publicada en Cali. El precio y el plazo de arranque no se anuncian en esta ciudad.",
  },
};

const CITY_SLUGS = Object.keys(CITIES);

/* ── Static generation ───────────────────────────────────────────────── */

export function generateStaticParams() {
  return CITY_SLUGS.map((ciudad) => ({ ciudad }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ ciudad: string }>;
}): Promise<Metadata> {
  const { ciudad } = await params;
  const city = CITIES[ciudad];
  if (!city) {
    return { title: "Ciudad no encontrada" };
  }

  return {
    title: `Software de Gestión Académica para Colegios en ${city.name}`,
    description: `Recedu es la plataforma de gestión académica para colegios en ${city.name}, ${city.deptName}. Notas, recuperaciones, horarios y comunicación docente-estudiante en un solo sistema digital.`,
    alternates: { canonical: `/colegios/${city.slug}` },
    openGraph: {
      title: `Gestión Académica para Colegios en ${city.name} | Recedu`,
      description: `Digitaliza la gestión escolar de tu colegio en ${city.name}. Notas, recuperaciones, materiales y reportes en una sola plataforma.`,
      url: `/colegios/${city.slug}`,
    },
  };
}

/* ── Módulos ─────────────────────────────────────────────────────────── */

const modules = [
  {
    icon: "📊",
    title: "Gestión de notas",
    desc: "Registro de calificaciones por periodo con promedios automáticos y seguimiento de rendimiento.",
    href: "/funcionalidades/gestion-notas",
  },
  {
    icon: "🔄",
    title: "Recuperaciones",
    desc: "Asignación automática, seguimiento y reportes de los planes de refuerzo académico.",
    href: "/funcionalidades/recuperaciones-academicas",
  },
  {
    icon: "📈",
    title: "Reportes docentes",
    desc: "Análisis de rendimiento por grupo, alertas de bajo rendimiento y exportación de datos.",
    href: "/funcionalidades/reportes-docentes",
  },
  {
    icon: "📅",
    title: "Horarios",
    desc: "Consulta de horarios académicos por grupo, materia y docente actualizados en tiempo real.",
  },
  {
    icon: "📚",
    title: "Materiales",
    desc: "Publicación y acceso centralizado a recursos educativos: PDF, guías y presentaciones.",
  },
  {
    icon: "💬",
    title: "Feedback",
    desc: "Canal de comunicación directa entre docentes y estudiantes para retroalimentación personalizada.",
  },
];

/* ── Page ─────────────────────────────────────────────────────────────── */

export default async function ColegiosCiudadPage({
  params,
}: {
  params: Promise<{ ciudad: string }>;
}) {
  const { ciudad } = await params;
  const city = CITIES[ciudad];

  if (!city) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <main className="mx-auto max-w-3xl px-6 py-32 text-center">
          <h1
            className="text-3xl font-extrabold mb-4"
            style={{ color: "var(--rec-title)" }}
          >
            Ciudad no encontrada
          </h1>
          <p className="text-rec-text-muted mb-8">
            No tenemos información para esta ciudad todavía.
          </p>
          <Link
            href="/"
            className="rounded-full px-6 py-3 text-sm font-bold text-rec-text-on-media"
            style={{ background: "var(--rec-primary)" }}
          >
            Volver al inicio
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const otherCities = CITY_SLUGS.filter((s) => s !== city.slug);

  return (
    <div className="min-h-screen">
      <Navbar />

      <header className="border-b border-rec-border-default bg-rec-bg-base py-16">
        <div className="mx-auto max-w-3xl px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            {city.name}, {city.deptName}
          </p>
          <h1 className="mt-2 text-4xl font-semibold text-rec-text-primary md:text-5xl">
            REC para un colegio en {city.name}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-rec-text-muted">
            {city.heroSub}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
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
      </header>

      <main>
        {/* Stats */}
        <section className="border-b border-rec-border-default py-8">
          <div className="mx-auto max-w-3xl px-6">
            <p className="text-sm text-rec-text-muted">{city.localNote}</p>
          </div>
        </section>

        {/* Contexto local */}
        <section className="mx-auto max-w-4xl px-6 py-20">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <span
                className="inline-block mb-3 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider"
                style={{
                  background: "var(--rec-soft)",
                  color: "var(--rec-primary-strong)",
                }}
              >
                Contexto local
              </span>
              <h2
                className="text-3xl font-extrabold mb-4"
                style={{ color: "var(--rec-title)" }}
              >
                La realidad educativa en {city.name}
              </h2>
              <p className="text-rec-text-muted leading-relaxed mb-6">
                {city.contextParagraph}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/Contacto"
                  className="rounded-full px-6 py-2.5 text-sm font-bold text-rec-text-on-media transition hover:opacity-90"
                  style={{ background: "var(--rec-primary)" }}
                >
                  Solicitar información
                </Link>
                <Link
                  href="/vs/q10"
                  className="rounded-full px-6 py-2.5 text-sm font-semibold transition"
                  style={{
                    border: "1.5px solid var(--rec-primary)",
                    color: "var(--rec-primary)",
                  }}
                >
                  Comparar con Q10
                </Link>
              </div>
            </div>
            <div
              className="rounded-2xl overflow-hidden shadow-sm"
              style={{ border: "1px solid var(--rec-soft)" }}
            >
              <div className="p-8" style={{ background: "var(--rec-soft)" }}>
                <h3
                  className="font-bold mb-5 text-sm uppercase tracking-wider"
                  style={{ color: "var(--rec-primary-strong)" }}
                >
                  Qué no cambia en {city.name}
                </h3>
                <ul className="space-y-3">
                  {[
                    "Misma plataforma, en el navegador",
                    "Secretaría, docente y estudiante",
                    "Notas, recuperaciones, horarios y materiales",
                    "Sin censo ni clientes publicados en esta ciudad",
                    "Sin precio ni plazo anunciados aquí",
                    city.localNote,
                  ].map((feat) => (
                    <li
                      key={feat}
                      className="flex items-center gap-3 text-sm"
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-rec-text-on-media text-xs shrink-0"
                        style={{ background: "var(--rec-primary)" }}
                      >
                        ✓
                      </span>
                      <span className="text-rec-text-secondary">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Módulos */}
        <section className="py-20" style={{ background: "var(--rec-soft)" }}>
          <div className="mx-auto max-w-6xl px-6">
            <div className="text-center mb-14">
              <span
                className="inline-block mb-3 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider bg-rec-bg-elevated"
                style={{ color: "var(--rec-primary-strong)" }}
              >
                Funcionalidades
              </span>
              <h2
                className="text-3xl font-extrabold"
                style={{ color: "var(--rec-title)" }}
              >
                Todo lo que tu colegio necesita en {city.name}
              </h2>
              <div
                className="h-1 w-14 mx-auto mt-3 rounded-full"
                style={{
                  background:
                    "linear-gradient(90deg, var(--rec-primary), var(--rec-leaf))",
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {modules.map((mod) => {
                const cardContent = (
                  <>
                    <div className="text-4xl mb-4">{mod.icon}</div>
                    <h3
                      className="font-bold mb-2"
                      style={{ color: "var(--rec-title)" }}
                    >
                      {mod.title}
                    </h3>
                    <p className="text-sm text-rec-text-muted leading-relaxed">
                      {mod.desc}
                    </p>
                    {mod.href && (
                      <p
                        className="mt-3 text-xs font-semibold uppercase tracking-wider"
                        style={{ color: "var(--rec-primary)" }}
                      >
                        Más información →
                      </p>
                    )}
                  </>
                );

                if (mod.href) {
                  return (
                    <Link
                      key={mod.title}
                      href={mod.href}
                      className="rec-glass rounded-2xl p-7 hover:shadow-md transition"
                    >
                      {cardContent}
                    </Link>
                  );
                }

                return (
                  <div
                    key={mod.title}
                    className="rec-glass rounded-2xl p-7 hover:shadow-md transition"
                  >
                    {cardContent}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Otras ciudades */}
        <section className="mx-auto max-w-4xl px-6 py-16 text-center">
          <h2
            className="text-2xl font-extrabold mb-6"
            style={{ color: "var(--rec-title)" }}
          >
            También disponible en otras ciudades
          </h2>
          <div className="flex flex-wrap gap-4 justify-center">
            {otherCities.map((slug) => (
              <Link
                key={slug}
                href={`/colegios/${slug}`}
                className="rec-glass rounded-2xl px-6 py-4 hover:shadow-md transition"
              >
                <p
                  className="font-bold"
                  style={{ color: "var(--rec-primary)" }}
                >
                  {CITIES[slug].name}
                </p>
                <p className="text-xs text-rec-text-muted">
                  {CITIES[slug].deptName}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-rec-border-default py-16 text-center">
          <div className="mx-auto max-w-xl px-6">
            <h2 className="mb-3 text-2xl font-semibold text-rec-text-primary">
              Un colegio en {city.name} escribe al mismo equipo.
            </h2>
            <p className="mb-8 text-rec-text-muted">
              No hay agenda automática ni demostración gratuita prometida en esta página.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/Contacto"
                className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary"
              >
                Hablar con el equipo
              </Link>
              <Link
                href="/tutorial"
                className="inline-flex min-h-11 items-center rounded-lg border border-rec-border-default px-5 text-sm font-semibold text-rec-text-primary"
              >
                Leer el manual
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
