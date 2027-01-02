import type { Metadata } from "next";
import Link from "next/link";
import { PRIVACY_NOTICE } from "@/lib/privacyNotice";

export const dynamic = "force-static";
export const metadata: Metadata = {
  title: PRIVACY_NOTICE.label,
  description: "Información provisional sobre datos personales en REC y precauciones antes de compartirlos.",
  robots: { index: false, follow: true },
};

export default function PrivacidadPage() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-8 px-6 py-12 text-rec-text-primary">
      <Link href="/" className="text-sm font-semibold underline underline-offset-4">Volver al inicio</Link>
      <header className="space-y-3">
        <p className="text-sm font-semibold text-rec-text-muted">Información provisional · {PRIVACY_NOTICE.revision}</p>
        <h1 className="text-3xl font-bold sm:text-4xl">{PRIVACY_NOTICE.label}</h1>
        <p className="rounded-xl border border-rec-warning-border bg-rec-warning-bg p-4 text-rec-warning-text">
          La política de tratamiento y el aviso de privacidad definitivos están pendientes de aprobación.
          Esta información no es una autorización de tratamiento ni confirma que un colegio esté habilitado
          para utilizar datos reales de estudiantes.
        </p>
      </header>

      <section className="space-y-3" aria-labelledby="datos">
        <h2 id="datos" className="text-xl font-semibold">¿Para qué se usarían los datos?</h2>
        <p>REC ofrece funciones de gestión académica: acceso institucional, calificaciones, recuperaciones,
          horarios, materiales y comunicaciones. El alcance permitido de cada colegio, las finalidades
          definitivas y el tiempo de conservación deben confirmarse antes del uso con datos reales.</p>
        <p>Si tienes una consulta general, no incluyas contraseñas, documentos de identidad, nombres de menores,
          notas, información de salud ni capturas con datos personales. Para una demostración, usa únicamente datos ficticios.</p>
      </section>

      <section className="space-y-3" aria-labelledby="almacenamiento">
        <h2 id="almacenamiento" className="text-xl font-semibold">Cookies, almacenamiento y servicios externos</h2>
        <p>La web utiliza mecanismos de sesión para el acceso y su seguridad, y almacenamiento del navegador
          para preferencias y coordinación de la sesión. El código también contempla servicios opcionales
          de medición de visitas y diagnóstico. Su activación, destinatarios y conservación deben verificarse.</p>
        <p>Si eliges correo, teléfono o WhatsApp desde Contacto, pasas al servicio externo que uses para comunicarte.</p>
      </section>

      <section className="space-y-3" aria-labelledby="derechos">
        <h2 id="derechos" className="text-xl font-semibold">Tus derechos</h2>
        <p>La Ley 1581 de 2012 contempla el acceso a tus datos, su actualización y rectificación,
          la solicitud de prueba de autorización cuando corresponda, información sobre su uso
          y, en los casos previstos, la revocatoria o supresión. También puedes reclamar ante la autoridad
          competente una vez cumplido el trámite previo aplicable.</p>
        <p>El responsable legal y el canal formal de consultas y reclamos están pendientes de confirmación.
          Si eres estudiante, conversa con tu acudiente y la secretaría de tu colegio antes de compartir información personal.
          Un acceso a REC no reemplaza la autorización aplicable a menores.</p>
        <Link href="/Contacto" className="inline-block font-semibold underline underline-offset-4">
          Contacto general (no es el canal formal de protección de datos)
        </Link>
      </section>
      <p className="border-t border-rec-border-default pt-5 text-sm text-rec-text-muted">
        Revisión informativa: 1 de enero de 2027. Sin fecha de vigencia como política aprobada.
      </p>
    </main>
  );
}
