import Link from "next/link";
import type { ReactNode } from "react";
import ReloadButton from "./ReloadButton";

type CtaLink = { href: string; label: string };

type Props = {
  code: string;
  title: string;
  description: string;
  icon: ReactNode;
  iconTone?: "primary" | "accent";
  primaryCta: CtaLink;
  secondaryCtas?: CtaLink[];
  showReload?: boolean;
};

export default function HttpErrorPage({
  code,
  title,
  description,
  icon,
  iconTone = "primary",
  primaryCta,
  secondaryCtas,
  showReload,
}: Props) {
  return (
    <main className="rec-auth-shell flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-8 text-center">
        <div
          className={[
            "mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full",
            iconTone === "accent" ? "bg-[color:var(--rec-accent-10)]" : "bg-[color:var(--rec-primary-12)]",
          ].join(" ")}
        >
          {icon}
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">REC</p>
        <p className="mt-2 text-5xl font-semibold text-rec-primary">{code}</p>
        <h1 className="mt-4 text-xl font-semibold text-rec-text-primary">{title}</h1>
        <p className="mt-2 text-sm text-rec-text-muted">{description}</p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={primaryCta.href}
            className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary"
          >
            {primaryCta.label}
          </Link>

          {showReload && (
            <ReloadButton className="rounded-xl border border-rec-border-strong px-6 py-3 text-sm font-semibold text-rec-text-secondary transition hover:bg-rec-bg-base">
              Reintentar
            </ReloadButton>
          )}

          {secondaryCtas?.map((cta) => (
            <Link
              key={`${cta.href}-${cta.label}`}
              href={cta.href}
              className="rounded-xl border border-rec-border-strong px-6 py-3 text-sm font-semibold text-rec-text-secondary transition hover:bg-rec-bg-base"
            >
              {cta.label}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}

