import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/layouts/Navbar";
import Footer from "@/components/layouts/Footer";
import { FaWhatsapp } from "react-icons/fa";
import ContactMessage from "@/components/public/ContactMessage";
import PrivacyNoticeLink from "@/components/public/PrivacyNoticeLink";
import {
  REC_CONTACT_EMAIL,
  REC_CONTACT_MAILTO,
  REC_CONTACT_PHONE_DISPLAY,
  REC_CONTACT_TEL_HREF,
  REC_WHATSAPP_URL,
} from "@/lib/siteContact";

export const dynamic = "force-static";
export const revalidate = false;

export const metadata: Metadata = {
  title: "Contacto y Soporte Técnico",
  description:
    "Contacta al equipo de Recedu para soporte técnico, demostraciones y consultas sobre la plataforma de gestión académica para colegios en Colombia.",
  alternates: { canonical: "/Contacto" },
  openGraph: {
    title: "Contacto y Soporte | Recedu",
    description:
      "Canales de atención, soporte técnico y consultas sobre Recedu, la plataforma de gestión académica para instituciones educativas.",
    url: "/Contacto",
  },
};

const contactChannels = [
  {
    icon: "🏫",
    title: "Secretaría Académica",
    desc: "Canal principal para soporte de acceso, gestión de cuentas y matrículas. Es el primer punto de contacto para cualquier incidencia.",
    action: null,
    actionLabel: null,
  },
  {
    icon: "💻",
    title: "Soporte Técnico",
    desc: "Para errores técnicos, problemas de plataforma o solicitudes de mejora, contacta directamente al equipo de desarrollo.",
    action: "/portafolio",
    actionLabel: "Ver equipo de desarrollo",
  },
  {
    icon: "📄",
    title: "Documentación",
    desc: "Consulta el tutorial completo de uso y las preguntas frecuentes antes de abrir un ticket de soporte.",
    action: "/tutorial",
    actionLabel: "Ver tutorial",
  },
];

const infoItems = [
  { label: "Canal recomendado", value: "Secretaría académica de tu institución" },
  { label: "Horario de atención", value: "Definido por cada institución educativa" },
  { label: "Tiempo de respuesta", value: "No hay un plazo publicado" },
  { label: "Detalle requerido", value: "Nombre completo, rol y descripción del problema" },
];

export default function ContactoPage() {
  return (
    <div className="min-h-screen">
      <Navbar />

      {/* Hero */}
      <section className="border-b border-rec-border-default bg-rec-bg-base py-16">
        <div className="mx-auto max-w-3xl px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">
            Contacto
          </p>
          <h1 className="mt-2 text-4xl font-semibold text-rec-text-primary md:text-5xl">Hablar con el equipo</h1>
          <p className="mt-4 max-w-2xl text-lg text-rec-text-muted">
            El acceso de una cuenta lo resuelve la secretaría del colegio. Una consulta sobre el producto sale por correo, teléfono o WhatsApp.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 py-12">
        <h2 className="text-2xl font-semibold text-rec-text-primary">Escribir</h2>
        <div className="mt-4">
          <PrivacyNoticeLink />
          <p className="my-3 text-sm text-rec-text-muted">Para una consulta general, evita enviar datos de estudiantes, contraseñas o capturas sin anonimizar.</p>
          <ContactMessage />
        </div>
      </section>

      {/* Canales de contacto */}
      <section className="mx-auto max-w-5xl px-6 py-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-extrabold mb-2" style={{ color: "var(--rec-title)" }}>Canales de atención</h2>
          <div className="h-1 w-14 mx-auto rounded-full" style={{ background: "linear-gradient(90deg, var(--rec-primary), var(--rec-leaf))" }} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {contactChannels.map((ch) => (
            <div
              key={ch.title}
              className="rec-glass rounded-2xl p-7 flex flex-col gap-4 shadow-sm hover:shadow-md transition"
            >
              <div className="text-4xl">{ch.icon}</div>
              <h3 className="font-bold text-lg" style={{ color: "var(--rec-title)" }}>{ch.title}</h3>
              <p className="text-sm text-rec-text-muted flex-1 leading-relaxed">{ch.desc}</p>
              {ch.action && (
                <Link
                  href={ch.action}
                  className="mt-auto inline-flex items-center gap-1 text-sm font-semibold transition hover:opacity-80"
                  style={{ color: "var(--rec-primary)" }}
                >
                  {ch.actionLabel} →
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Información de contacto */}
      <section className="py-16" style={{ background: "var(--rec-soft)" }}>
        <div className="mx-auto max-w-4xl px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-start">
            <div>
              <h2 className="text-2xl font-extrabold mb-2" style={{ color: "var(--rec-title)" }}>Información de soporte</h2>
              <div className="h-1 w-12 rounded-full mb-6" style={{ background: "var(--rec-primary)" }} />
              <ul className="space-y-4">
                {infoItems.map((item) => (
                  <li key={item.label} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full text-rec-text-on-media text-xs flex-shrink-0"
                      style={{ background: "var(--rec-primary)" }}
                    >✓</span>
                    <div>
                      <p className="text-xs font-semibold text-rec-text-subtle uppercase tracking-wide">{item.label}</p>
                      <p className="text-sm font-medium" style={{ color: "var(--rec-title)" }}>{item.value}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rec-glass rounded-2xl p-8">
              <h3 className="font-bold text-lg mb-4" style={{ color: "var(--rec-title)" }}>¿Cómo reportar un problema?</h3>
              <ol className="space-y-4">
                {[
                  "Identifica si es un problema de acceso (contraseña, cuenta) o técnico.",
                  "Para acceso: contacta directamente a secretaría de tu institución.",
                  "Para errores técnicos: incluye capturas de pantalla y describe el paso donde ocurrió el error.",
                  "Indica tu nombre completo, rol (docente/estudiante) e institución.",
                  "No hay un plazo de respuesta publicado. El mensaje sale por el correo o por WhatsApp.",
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-rec-text-on-media flex-shrink-0"
                      style={{ background: "var(--rec-primary)" }}
                    >{i + 1}</span>
                    <span className="text-rec-text-muted leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* Ubicación */}
      <section className="py-16">
        <div className="mx-auto max-w-5xl px-6">
          <h2 className="text-2xl font-extrabold mb-2 text-center" style={{ color: "var(--rec-title)" }}>Ubicación</h2>
          <div className="h-1 w-14 mx-auto rounded-full mb-8" style={{ background: "var(--rec-primary)" }} />
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rec-glass flex items-center gap-3 rounded-xl px-5 py-4">
              <span className="text-2xl" aria-hidden>
                📍
              </span>
              <div>
                <p className="text-xs font-semibold text-rec-text-subtle">Ubicación</p>
                <p className="text-sm font-medium" style={{ color: "var(--rec-title)" }}>
                  Colombia
                </p>
              </div>
            </div>
            <a
              href={REC_CONTACT_MAILTO}
              className="rec-glass flex items-center gap-3 rounded-xl px-5 py-4 transition hover:opacity-90"
            >
              <span className="text-2xl" aria-hidden>
                ✉️
              </span>
              <div>
                <p className="text-xs font-semibold text-rec-text-subtle">Correo</p>
                <p className="text-sm font-medium" style={{ color: "var(--rec-title)" }}>
                  {REC_CONTACT_EMAIL}
                </p>
              </div>
            </a>
            <a
              href={REC_CONTACT_TEL_HREF}
              className="rec-glass flex items-center gap-3 rounded-xl px-5 py-4 transition hover:opacity-90"
            >
              <span className="text-2xl" aria-hidden>
                📞
              </span>
              <div>
                <p className="text-xs font-semibold text-rec-text-subtle">Teléfono</p>
                <p className="text-sm font-medium" style={{ color: "var(--rec-title)" }}>
                  {REC_CONTACT_PHONE_DISPLAY}
                </p>
              </div>
            </a>
            <a
              href={REC_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rec-glass flex items-center gap-3 rounded-xl px-5 py-4 transition hover:opacity-90"
            >
              <FaWhatsapp className="h-8 w-8 shrink-0 text-[#25D366]" aria-hidden />
              <div>
                <p className="text-xs font-semibold text-rec-text-subtle">WhatsApp</p>
                <p className="text-sm font-medium" style={{ color: "var(--rec-title)" }}>
                  Escríbenos por WhatsApp
                </p>
              </div>
            </a>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-rec-border-default py-16 text-center">
        <div className="mx-auto max-w-xl px-6">
          <h2 className="mb-3 text-2xl font-semibold text-rec-text-primary">Si ya tienes cuenta</h2>
          <p className="mb-8 text-rec-text-muted">Estudiante y docente entran por un acceso. Secretaría, por el suyo.</p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary"
            >
              Entrar
            </Link>
            <Link
              href="/acceso-secretaria"
              className="inline-flex min-h-11 items-center rounded-lg border border-rec-border-default px-5 text-sm font-semibold text-rec-text-primary"
            >
              Acceso secretaría
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
