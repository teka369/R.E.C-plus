import ChangePasswordForm from "@/components/auth/ChangePasswordForm";

export default function EstudianteCambiarContrasenaPage() {
  return (
    <section className="max-w-xl space-y-6">
      <header id="tour-est-pw-header" className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Mi aprendizaje</p>
        <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary">Cambiar contraseña</h1>
        <p className="mt-1 text-sm text-rec-text-secondary">La nueva contraseña no puede ser tu código de usuario.</p>
      </header>
      <ChangePasswordForm id="tour-est-pw-form" />
    </section>
  );
}
