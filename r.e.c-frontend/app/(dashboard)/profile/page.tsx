"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { getErrorMessage } from "@/lib/errors";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";

type UserProfile = {
  id: number;
  nombres: string;
  apellidos: string;
  email: string;
  codigo: string;
  role: string;
  institutionId?: number | null;
};

type UpdateFormData = {
  nombres: string;
  apellidos: string;
};

export default function ProfilePage() {
  const router = useRouter();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form states
  const [updateForm, setUpdateForm] = useState<UpdateFormData>({
    nombres: "",
    apellidos: "",
  });

  const [updating, setUpdating] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);

  // Fetch profile on mount
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        setLoading(true);
        const res = await api.get<UserProfile>("/users/me");
        setProfile(res.data);
        setUpdateForm({
          nombres: res.data.nombres,
          apellidos: res.data.apellidos,
        });
      } catch (err: unknown) {
        const errorMsg = getErrorMessage(err, "No se pudo cargar tu perfil");
        setError(errorMsg);
        // Simple check for 401
        if (errorMsg.includes("401") || errorMsg.includes("Unauthorized")) {
          router.push("/");
        }
      } finally {
        setLoading(false);
      }
    };

    void fetchProfile();
  }, [router]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdating(true);
    setSuccess(null);
    setError(null);

    try {
      const updated = await api.patch<UserProfile>("/users/me", updateForm);
      setProfile(updated.data);
      setSuccess("Perfil actualizado correctamente.");
      setUpdateForm({
        nombres: updated.data.nombres,
        apellidos: updated.data.apellidos,
      });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo actualizar el perfil"));
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-rec-bg-base p-6 md:p-8">
        <div className="mx-auto max-w-2xl">
          <p className="text-sm text-rec-text-subtle">Cargando perfil...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-rec-bg-base p-6 md:p-8">
      <section className="mx-auto max-w-2xl space-y-6">
        <header className="rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-6 shadow-sm">
          <h1 className="text-3xl font-black text-rec-text-primary">Mi Perfil</h1>
          <p className="mt-2 text-sm text-rec-text-muted">
            Actualiza tu información personal y contraseña
          </p>
        </header>

        {error && (
          <div className="rounded-lg border border-rec-danger-border bg-rec-danger-bg p-4 text-sm text-rec-danger-text">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-rec-success-border bg-rec-success-bg p-4 text-sm text-rec-success-text">
            {success}
          </div>
        )}

        {/* Update Profile Form */}
        <form onSubmit={handleUpdateProfile} className="rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-6 shadow-sm">
          <h2 className="text-xl font-bold text-rec-text-primary">Información Personal</h2>
          <p className="mt-1 text-sm text-rec-text-subtle">Actualiza tus datos</p>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="profile-nombres" className="block text-sm font-medium text-rec-text-secondary">Nombres</label>
              <input
                type="text"
                id="profile-nombres"
                value={updateForm.nombres}
                onChange={(e) => setUpdateForm((p) => ({ ...p, nombres: e.target.value }))}
                className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-strong px-3 text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="profile-apellidos" className="block text-sm font-medium text-rec-text-secondary">Apellidos</label>
              <input
                type="text"
                id="profile-apellidos"
                value={updateForm.apellidos}
                onChange={(e) => setUpdateForm((p) => ({ ...p, apellidos: e.target.value }))}
                className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-strong px-3 text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="profile-email" className="block text-sm font-medium text-rec-text-secondary">Correo</label>
              <input
                type="email"
                id="profile-email"
                value={profile?.email ?? ""}
                readOnly
                aria-describedby="profile-email-help"
                className="mt-1 min-h-11 w-full rounded-lg border border-rec-border-strong bg-rec-bg-muted px-3 text-sm"
              />
              <p id="profile-email-help" className="mt-1 text-xs text-rec-text-secondary">El correo de acceso lo administra la institución. Solicita un cambio si es necesario.</p>
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            <button
              type="submit"
              disabled={updating}
              className="rounded-lg bg-rec-primary px-6 py-2 text-sm font-semibold text-rec-text-on-primary hover:bg-rec-primary-strong disabled:opacity-60"
            >
              {updating ? "Guardando..." : "Guardar Cambios"}
            </button>
          </div>
        </form>

        {/* Change Password Form */}
        <div className="rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-6 shadow-sm">
          <h2 className="text-xl font-bold text-rec-text-primary">Seguridad</h2>
          <p className="mt-1 text-sm text-rec-text-subtle">Cambia tu contraseña</p>

          {!showPasswordForm ? (
            <button
              onClick={() => setShowPasswordForm(true)}
              className="mt-6 rounded-lg border border-rec-border-strong px-4 py-2 text-sm font-semibold text-rec-text-secondary hover:bg-rec-bg-base"
            >
              Cambiar Contraseña
            </button>
          ) : (
            <div className="mt-5 space-y-3">
              <ChangePasswordForm />
              <button type="button" onClick={() => setShowPasswordForm(false)} className="min-h-11 rounded-lg border border-rec-border-strong px-4 text-sm font-semibold text-rec-text-secondary">Cancelar</button>
            </div>
          )}
        </div>

        {/* Profile Info Display */}
        {profile && (
          <div className="rounded-2xl border border-rec-border-default bg-rec-info-bg p-6 shadow-sm">
            <h3 className="font-semibold text-rec-text-primary">Información de tu Cuenta</h3>
            <div className="mt-4 space-y-2 text-sm">
              <p>
                <span className="font-medium text-rec-text-secondary">Rol:</span>{" "}
                <span className="text-rec-text-muted uppercase font-semibold">{profile.role}</span>
              </p>
              <p>
                <span className="font-medium text-rec-text-secondary">ID Usuario:</span>{" "}
                <span className="text-rec-text-muted">{profile.id}</span>
              </p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
