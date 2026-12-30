export default function NotificacionesPage() {
  return (
    <section className="sec-page space-y-6">
      <header className="border-b border-rec-border-default pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Secretaría</p>
        <h1 className="sec-title mt-1">Notificaciones</h1>
        <p className="sec-subtitle max-w-2xl">
          Esta pantalla todavía no envía avisos. No hay canales, plantillas ni historial conectados.
        </p>
      </header>
      <p className="text-sm text-rec-text-muted">
        Cuando el módulo tenga envío real, las acciones aparecerán aquí. Mientras tanto, los avisos operativos siguen en recuperaciones y en el panel.
      </p>
    </section>
  );
}
