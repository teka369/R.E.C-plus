"use client";

import { useState, type FormEvent } from "react";
import { REC_CONTACT_EMAIL, REC_CONTACT_MAILTO } from "@/lib/siteContact";

const inputClass =
  "min-h-11 w-full rounded-lg border border-rec-border-default bg-rec-bg-base px-3 text-sm text-rec-text-primary";

export default function ContactMessage() {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [school, setSchool] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setOpened(false);
    if (!name.trim() || !role.trim() || !school.trim() || message.trim().length < 12) {
      setError("Escribe nombre, rol, colegio y un mensaje de al menos 12 caracteres.");
      return;
    }
    setError(null);
    const subject = encodeURIComponent(`Consulta REC — ${school.trim()}`);
    const body = encodeURIComponent(
      `Nombre: ${name.trim()}\nRol: ${role.trim()}\nColegio: ${school.trim()}\n\n${message.trim()}`,
    );
    window.location.href = `${REC_CONTACT_MAILTO}?subject=${subject}&body=${body}`;
    setOpened(true);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <p className="text-sm text-rec-text-muted">
        No hay un buzón dentro de REC. Este formulario abre el correo hacia {REC_CONTACT_EMAIL}. Si el correo no se abre, copia el mensaje y escríbelo tú.
      </p>
      <label className="block text-sm text-rec-text-secondary">
        Nombre
        <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} autoComplete="name" />
      </label>
      <label className="block text-sm text-rec-text-secondary">
        Rol
        <input value={role} onChange={(event) => setRole(event.target.value)} className={inputClass} placeholder="Rectoría, secretaría, docente" />
      </label>
      <label className="block text-sm text-rec-text-secondary">
        Colegio
        <input value={school} onChange={(event) => setSchool(event.target.value)} className={inputClass} />
      </label>
      <label className="block text-sm text-rec-text-secondary">
        Mensaje
        <textarea value={message} onChange={(event) => setMessage(event.target.value)} className={`${inputClass} min-h-28 py-2`} />
      </label>
      {error ? <p className="text-sm text-rec-danger-text">{error}</p> : null}
      {opened ? (
        <p className="text-sm text-rec-text-secondary">
          Se pidió abrir el correo. Si no pasó nada, escribe a {REC_CONTACT_EMAIL}.
        </p>
      ) : null}
      <button type="submit" className="inline-flex min-h-11 items-center rounded-lg bg-rec-primary px-5 text-sm font-semibold text-rec-text-on-primary">
        Abrir correo
      </button>
    </form>
  );
}
