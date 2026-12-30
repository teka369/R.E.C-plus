'use client';

import { useId, useState, type FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usersApi } from '@/lib/usersApi';
import { getErrorMessage } from '@/lib/errors';
import { newPasswordError } from '@/lib/new-password';

export default function ChangePasswordForm({ id }: { id?: string }) {
  const { user, reauthAfterPasswordChange } = useAuth();
  const prefix = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user?.id) {
      setError('No se pudo identificar tu sesión. Vuelve a ingresar.');
      return;
    }
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Completa todos los campos.');
      return;
    }
    const policyError = newPasswordError(newPassword);
    if (policyError) {
      setError(policyError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await usersApi.changeMyPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      // The backend has atomically revoked all old sessions; clear local
      // credentials with the same browser-family fence, then reauthenticate.
      reauthAfterPasswordChange();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo cambiar la contraseña.'));
      setSaving(false);
    }
  };

  return (
    <form
      id={id}
      onSubmit={onSubmit}
      className="space-y-4 rounded-xl border border-rec-border-default bg-rec-bg-elevated p-4 sm:p-5"
    >
      <p className="text-sm text-rec-text-secondary">
        Al cambiarla, se cerrarán tus sesiones en todos los dispositivos.
        Volverás a ingresar con tu nueva contraseña.
      </p>
      <label htmlFor={`${prefix}-current`} className="block">
        <span className="mb-1 block text-sm font-medium text-rec-text-primary">
          Contraseña actual
        </span>
        <input
          id={`${prefix}-current`}
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-rec-border-strong bg-rec-bg-base px-3 text-sm"
        />
      </label>
      <label htmlFor={`${prefix}-new`} className="block">
        <span className="mb-1 block text-sm font-medium text-rec-text-primary">
          Nueva contraseña
        </span>
        <input
          id={`${prefix}-new`}
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-rec-border-strong bg-rec-bg-base px-3 text-sm"
        />
      </label>
      <label htmlFor={`${prefix}-confirm`} className="block">
        <span className="mb-1 block text-sm font-medium text-rec-text-primary">
          Confirmar nueva contraseña
        </span>
        <input
          id={`${prefix}-confirm`}
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-rec-border-strong bg-rec-bg-base px-3 text-sm"
        />
      </label>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rec-danger-border bg-rec-danger-bg p-3 text-sm text-rec-danger-text"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving || !user}
        className="rec-btn-primary inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:opacity-60 sm:w-auto"
      >
        {saving ? 'Guardando...' : 'Guardar nueva contraseña'}
      </button>
    </form>
  );
}
