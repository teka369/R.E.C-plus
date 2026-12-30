import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/layouts/Navbar";
import Footer from "@/components/layouts/Footer";

export const dynamic = "force-static";
export const revalidate = false;

export const metadata: Metadata = {
  title: "¿Qué es Recedu? — Plataforma Académica Integral",
  description:
    "Conoce Recedu (R.E.C): plataforma de gestión académica integral para colegios en Colombia. Módulos de horarios, materiales, temarios, recuperaciones, feedback y rendimiento académico.",
  alternates: { canonical: "/Informacion" },
  openGraph: {
    title: "¿Qué es Recedu? — Plataforma Académica Integral",
    description:
      "Descubre los módulos y funcionalidades de Recedu para la gestión académica de colegios e instituciones educativas colombianas.",
    url: "/Informacion",
  },
};

const modules = [
  {
    icon: "📅",
    title: "Horarios",
    desc: "Consulta los horarios académicos completos por grupo, materia y docente. Siempre actualizado en tiempo real.",
  },
  {
    icon: "📚",
    title: "Materiales de estudio",
    desc: "Accede y descarga los recursos educativos publicados por tus docentes: PDF, guías, presentaciones y más.",
  },
  {
    icon: "📝",
    title: "Temarios",
    desc: "Visualiza el contenido programado para cada unidad académica y mantente al día con el plan de estudios.",
  },
  {
    icon: "🔄",
    title: "Recuperaciones",
    desc: "Gestiona y consulta las actividades de refuerzo y recuperación académica según el seguimiento docente.",
  },
  {
    icon: "💬",
    title: "Feedback",
    desc: "Canal directo de comunicación entre docentes y estudiantes para retroalimentación académica personalizada.",
  },
  {
    icon: "📊",
    title: "Rendimiento",
    desc: "Seguimiento del rendimiento académico por grupo con reportes visuales para docentes y secretaría.",
  },
];

export default function InformacionPage() {
  return (
    <div className="min-h-screen">
      <Navbar />

      {/* Hero */}
      <section className="border-b border-rec-border-default bg-rec-bg-base py-16">
        <div className="mx-auto max-w-3xl px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            La institución
          </p>
          <h1 className="mt-2 text-4xl font-semibold text-rec-text-primary md:text-5xl">¿Qué es REC?</h1>
          <p className="mt-4 max-w-2xl text-lg text-rec-text-muted">
            Refuerzo Educativo Complementario. Secretaría, docentes y estudiantes trabajan la jornada del colegio en el mismo producto. Hay también una administración global para crear instituciones.
          </p>
          <p className="mt-3 text-sm text-rec-text-muted">
            Tres roles de jornada, más administración. Horarios, materiales, temarios, recuperaciones, observaciones y notas. No es un censo de clientes.
          </p>
        </div>
      </section>

      {/* Descripción */}
      <section className="mx-auto max-w-4xl px-6 py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-block mb-3 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider" style={{ background: "var(--rec-soft)", color: "var(--rec-primary-strong)" }}>La plataforma</span>
            <h2 className="text-3xl font-extrabold mb-4" style={{ color: "var(--rec-title)" }}>Una solución completa para instituciones educativas</h2>
            <p className="text-rec-text-muted leading-relaxed mb-4">
              R.E.C nace como respuesta a la fragmentación de herramientas académicas en las instituciones educativas
              colombianas. Centraliza en un único sistema digital la comunicación, seguimiento y gestión del proceso
              de enseñanza-aprendizaje.
            </p>
            <p className="text-rec-text-muted leading-relaxed mb-6">
              Diseñada pensando en tres actores clave: <strong style={{ color: "var(--rec-title)" }}>docentes</strong> que
              necesitan gestionar contenidos, <strong style={{ color: "var(--rec-title)" }}>estudiantes</strong> que
              requieren acceso fácil a recursos, y <strong style={{ color: "var(--rec-title)" }}>secretaría</strong> que
              administra la estructura académica completa.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/tutorial"
                className="rounded-full px-6 py-2.5 text-sm font-bold text-rec-text-on-media transition hover:opacity-90"
                style={{ background: "var(--rec-primary)" }}
              >
                Ver tutorial
              </Link>
              <Link
                href="/Contacto"
                className="rounded-full px-6 py-2.5 text-sm font-semibold transition"
                style={{ border: "1.5px solid var(--rec-primary)", color: "var(--rec-primary)" }}
              >
                Contacto
              </Link>
            </div>
          </div>
          <div className="rounded-2xl overflow-hidden shadow-sm" style={{ border: "1px solid var(--rec-soft)" }}>
            <div className="p-8" style={{ background: "var(--rec-soft)" }}>
              <h3 className="font-bold mb-5 text-sm uppercase tracking-wider" style={{ color: "var(--rec-primary-strong)" }}>Características clave</h3>
              <ul className="space-y-3">
                {[
                  "Acceso multi-rol con permisos diferenciados",
                  "Paneles optimizados por tipo de usuario",
                  "Gestión de grupos, grados y asignaciones",
                  "Sistema de recuperaciones y seguimiento",
                  "Comunicación directa docente-estudiante",
                  "Reportes exportables para administración",
                  "Interfaz responsiva para todos los dispositivos",
                ].map((feat) => (
                  <li key={feat} className="flex items-center gap-3 text-sm">
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full text-rec-text-on-media text-xs flex-shrink-0"
                      style={{ background: "var(--rec-primary)" }}
                    >✓</span>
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
            <span className="inline-block mb-3 rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider bg-rec-bg-elevated" style={{ color: "var(--rec-primary-strong)" }}>Funcionalidades</span>
            <h2 className="text-3xl font-extrabold" style={{ color: "var(--rec-title)" }}>Módulos principales</h2>
            <div className="h-1 w-14 mx-auto mt-3 rounded-full" style={{ background: "linear-gradient(90deg, var(--rec-primary), var(--rec-leaf))" }} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {modules.map((mod) => (
              <div
                key={mod.title}
                className="rec-glass rounded-2xl p-7 hover:shadow-md transition"
              >
                <div className="text-4xl mb-4">{mod.icon}</div>
                <h3 className="font-bold mb-2" style={{ color: "var(--rec-title)" }}>{mod.title}</h3>
                <p className="text-sm text-rec-text-muted leading-relaxed">{mod.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-rec-border-default py-16 text-center">
        <div className="mx-auto max-w-xl px-6">
          <h2 className="mb-3 text-2xl font-semibold text-rec-text-primary">Si el colegio quiere conocerlo</h2>
          <p className="mb-8 text-rec-text-muted">El manual se puede leer sin cuenta. El contacto no agenda una demo sola.</p>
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

      <Footer />
    </div>
  );
}
