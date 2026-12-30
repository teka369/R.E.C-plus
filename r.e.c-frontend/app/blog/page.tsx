import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/layouts/Navbar";
import Footer from "@/components/layouts/Footer";

export const dynamic = "force-static";
export const revalidate = false;

export const metadata: Metadata = {
  title: "Blog — Educación, Normativa y Gestión Escolar en Colombia",
  description:
    "Artículos sobre gestión académica, normativa educativa colombiana, tecnología para colegios y buenas prácticas docentes. Blog de Recedu.",
  alternates: { canonical: "/blog" },
  openGraph: {
    title: "Blog | Recedu",
    description:
      "Artículos sobre gestión académica, normativa educativa colombiana y tecnología para colegios.",
    url: "/blog",
  },
};

/* ── Mock posts (se reemplazarán por CMS / MDX en el futuro) ─────── */

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  date: string;
  readTime: string;
}

const posts: BlogPost[] = [
  {
    slug: "decreto-1290-colombia-evaluacion-promocion",
    title:
      "Decreto 1290 de 2009: Guía Completa sobre Evaluación y Promoción para Colegios en 2026",
    excerpt:
      "Todo lo que tu colegio necesita saber sobre el Decreto 1290: Sistema Institucional de Evaluación (SIEE), escala de valoración nacional, criterios de promoción y el rol de las recuperaciones académicas.",
    category: "Normativa",
    date: "2026-04-15",
    readTime: "12 min",
  },
  {
    slug: "como-digitalizar-gestion-academica-colegio",
    title: "Cómo digitalizar la gestión académica de tu colegio en 2026",
    excerpt:
      "Guía práctica para pasar de planillas en Excel a una plataforma digital. Pasos, errores comunes y cómo elegir la herramienta correcta para tu institución.",
    category: "Tecnología",
    date: "2026-03-01",
    readTime: "6 min",
  },
  {
    slug: "recuperaciones-academicas-estrategias-efectivas",
    title:
      "Recuperaciones académicas: 5 estrategias efectivas para mejorar los resultados",
    excerpt:
      "Las recuperaciones no tienen por qué ser un trámite. Descubre estrategias pedagógicas respaldadas por la evidencia para que tus estudiantes realmente aprendan.",
    category: "Pedagogía",
    date: "2026-02-20",
    readTime: "7 min",
  },
  {
    slug: "reportes-academicos-toma-decisiones",
    title:
      "Cómo usar reportes académicos para la toma de decisiones en tu colegio",
    excerpt:
      "Los datos solo sirven si se usan. Aprende a leer reportes de rendimiento, identificar patrones y tomar acciones concretas para mejorar los resultados de tu institución.",
    category: "Gestión",
    date: "2026-02-10",
    readTime: "5 min",
  },
];

const categories = [...new Set(posts.map((p) => p.category))];

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-CO", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function BlogPage() {
  const featured = posts[0];
  const rest = posts.slice(1);

  return (
    <div className="min-h-screen">
      <Navbar />

      <header className="border-b border-rec-border-default bg-rec-bg-base py-16">
        <div className="mx-auto max-w-3xl px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            Blog
          </p>
          <h1 className="mt-2 text-4xl font-semibold text-rec-text-primary md:text-5xl">
            Notas sobre normativa y gestión escolar
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-rec-text-muted">
            Solo se presenta como publicado lo que ya tiene texto. El resto sigue en redacción y se dice así.
          </p>
        </div>
      </header>

      <main>
        {/* Categorías */}
        <section className="py-6" style={{ background: "var(--rec-soft)" }}>
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-wrap gap-2 justify-center">
              {categories.map((cat) => (
                <span
                  key={cat}
                  className="rounded-full px-4 py-1.5 text-xs font-semibold bg-rec-bg-elevated"
                  style={{ color: "var(--rec-primary-strong)" }}
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Post destacado */}
        <section className="mx-auto max-w-5xl px-6 py-16">
          <Link
            href={`/blog/${featured.slug}`}
            className="group block rounded-2xl border overflow-hidden hover:shadow-lg transition"
            style={{
              borderColor: "var(--rec-border-default)",
              background: "var(--rec-bg-elevated)",
            }}
          >
            <div className="p-8 md:p-10">
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <span
                  className="rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    background: "var(--rec-soft)",
                    color: "var(--rec-primary-strong)",
                  }}
                >
                  {featured.category}
                </span>
                <span className="text-xs text-rec-text-subtle">
                  {formatDate(featured.date)}
                </span>
                <span className="text-xs text-rec-text-subtle">
                  · {featured.readTime} lectura
                </span>
              </div>
              <h2
                className="text-2xl md:text-3xl font-extrabold mb-3 group-hover:underline decoration-2 underline-offset-4"
                style={{ color: "var(--rec-title)" }}
              >
                {featured.title}
              </h2>
              <p className="text-rec-text-muted leading-relaxed max-w-3xl">
                {featured.excerpt}
              </p>
              <p
                className="mt-6 text-sm font-semibold uppercase tracking-wider"
                style={{ color: "var(--rec-primary)" }}
              >
                Leer artículo →
              </p>
            </div>
          </Link>
        </section>

        {/* Grid de posts */}
        <section className="py-16" style={{ background: "var(--rec-soft)" }}>
          <div className="mx-auto max-w-6xl px-6">
            <h2
              className="text-2xl font-extrabold mb-8"
              style={{ color: "var(--rec-title)" }}
            >
              Más artículos
            </h2>
            <ul className="divide-y divide-rec-border-default border-y border-rec-border-default">
              {rest.map((post) => (
                <li key={post.slug}>
                  <Link href={`/blog/${post.slug}`} className="block py-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-rec-earth">
                      {post.category} · En redacción
                    </p>
                    <h3 className="mt-1 text-lg font-medium text-rec-text-primary">
                      {post.title}
                    </h3>
                    <p className="mt-1 max-w-3xl text-sm text-rec-text-muted">
                      {post.excerpt}
                    </p>
                    <p className="mt-2 text-xs text-rec-text-subtle">
                      {formatDate(post.date)} · {post.readTime}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-rec-border-default py-16 text-center">
          <div className="mx-auto max-w-xl px-6">
            <h2 className="mb-3 text-2xl font-semibold text-rec-text-primary">
              El producto no está en el blog.
            </h2>
            <p className="mb-8 text-rec-text-muted">
              Para ver paneles, el camino es contacto o el acceso de cada rol.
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
