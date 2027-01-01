import Link from "next/link";
import { PRIVACY_NOTICE } from "@/lib/privacyNotice";

export default function PrivacyNoticeLink() {
  return (
    <p className="mt-3 text-sm leading-relaxed text-rec-text-muted">
      Antes de ingresar tus datos, consulta{" "}
      <Link
        href={PRIVACY_NOTICE.href}
        className="font-semibold text-rec-text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        {PRIVACY_NOTICE.label}
      </Link>
      .
    </p>
  );
}
