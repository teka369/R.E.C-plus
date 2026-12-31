"use client";

import HelpHubLauncher from "@/components/onboarding/HelpHubLauncher";
import { useAuth } from "@/hooks/useAuth";
import Link from "next/link";
import type { SVGProps } from "react";

export default function HeroActions() {
  const { token, user } = useAuth();

  const dashboardBase =
    user?.role === "SUPER_ADMIN"
      ? "/super-admin"
      : user?.role === "PROFESOR"
      ? "/docente"
      : user?.role === "ESTUDIANTE"
      ? "/estudiante"
      : "/secretaria";

  return (
    <div className="min-w-0" data-testid="hero-actions">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-text-on-media">
        Para rectoría y secretaría
      </p>
      <h1 className="mt-4 max-w-3xl text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.12] tracking-tight text-white">
        La jornada académica del colegio, en un solo lugar.
      </h1>
      <p className="mt-5 max-w-2xl text-base text-[#e5efe9] md:text-lg">
        Organiza notas, recuperaciones, horarios y materiales. Cada persona accede a las tareas que le corresponden, con la información de su colegio.
      </p>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        {!token ? (
          <>
            <Link
              href="/Contacto"
              prefetch={false}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#f4faf5] px-5 text-sm font-semibold text-[#17462c] hover:bg-[#def2e3] focus-visible:outline-white"
            >
              Hablar con el equipo
            </Link>
            <Link
              href="/login"
              prefetch={false}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#a4cbb0] px-5 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline-white"
            >
              Entrar como estudiante o docente
            </Link>
            <Link
              href="/acceso-secretaria"
              prefetch={false}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-white underline decoration-[#a4cbb0] underline-offset-4 focus-visible:outline-white"
            >
              Acceso secretaría
            </Link>
            <HelpHubLauncher className="min-h-11 focus-visible:outline-white" />
          </>
        ) : (
          <>
            <Link
              href={dashboardBase}
              prefetch={false}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#f4faf5] px-5 text-sm font-semibold text-[#17462c] hover:bg-[#def2e3] focus-visible:outline-white"
            >
              <IconSpark className="h-4 w-4" />
              Ir al panel
            </Link>
            <HelpHubLauncher className="min-h-11 focus-visible:outline-white" />
          </>
        )}
      </div>

    </div>
  );
}

function IconSpark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 3l1.5 3L17 7l-3 1.5L12 12l-1.5-3L7 7l3-1.5L12 3z" />
    </svg>
  );
}
