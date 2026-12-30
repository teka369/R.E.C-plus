'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const getSnapshot = () =>
  new URLSearchParams(window.location.search).get('passwordChanged') === '1';
const getServerSnapshot = () => false;

export default function PasswordChangedNotice() {
  const changed = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  if (!changed) return null;
  return (
    <p
      role="status"
      className="mt-4 rounded-xl border border-rec-success-border bg-rec-success-bg p-3 text-sm text-rec-text-primary"
    >
      Contraseña actualizada. Por seguridad cerramos las sesiones anteriores.
      Ingresa con tu nueva contraseña.
    </p>
  );
}
