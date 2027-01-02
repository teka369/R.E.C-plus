# Encargo vigente de identidad Rec · Media-alta

**Estado: pendiente de ejecución.** Renovación de la tarea existente, no una tarea adicional ni una implementación. Aprobación de identidad 1 ene 2027, actualización registrada C76. Esta referencia sustituye completamente cualquier tarea anterior de manzana, escudo Bitácora o diseño/paleta en desuso. El historial conserva lo que se trabajó, pero no son opciones de diseño vigentes.

- Seguimiento único: [issue #23](https://github.com/teka369/R.E.C-plus/issues/23).
- Original aprobado: rama `docs/marca-rec-colibri-v1`, revisión fija [d7b3b3f1d8d282a8881b7eab9fc699192a327a0b](https://github.com/teka369/R.E.C-plus/tree/d7b3b3f1d8d282a8881b7eab9fc699192a327a0b/auditoria-rec/marca). 46 archivos; [README](https://github.com/teka369/R.E.C-plus/blob/d7b3b3f1d8d282a8881b7eab9fc699192a327a0b/auditoria-rec/marca/README.md), [manual](https://github.com/teka369/R.E.C-plus/blob/d7b3b3f1d8d282a8881b7eab9fc699192a327a0b/auditoria-rec/marca/Rec-Manual.pdf) y vectores oficiales. No generar otro logo.
- Nombre visible: **Rec**. Firma: **Refuerzo Educativo Complementario**. Símbolo: colibrí, con variantes principal, inversa, micro y monocromas. Conserva dominio recedu.co e identificadores técnicos, contratos, enlaces, nombres de paquete y tienda.
- Colores principales: petróleo `#073E42`, jade `#02B59F`, mango `#FFA429`, marfil `#FFFBF1`. Acciones claras `#006D62` con blanco; oscuro: base `#082629`, acción `#61E4CB`, texto de acción `#062D30`. Usar asignación funcional de `web/rec-colores.css` y 68 pares de `web/contraste.csv`; no tratar el jade vivo como fondo de texto blanco. Mantener estados semánticos, foco accesible y contraste por rol.
- **Orden:** máxima → alta → media-alta → media-baja. Sólo iniciar cuando corresponda en media-alta. Renovar la tarea ahora no autoriza alterar la web, Expo, una marca en producción, ni publicar binarios.

## Alcance cuando llegue su turno

1. Navegación, menú, portada y AcademicJourney, pie, acceso y paneles: importar únicamente originales pertinentes; `RecMark.tsx`, `RecWordmark.tsx`, `Navbar.tsx`, `Footer.tsx`, `Sidebar.tsx`, `AcademicJourney.module.css`. Favicon, Apple Touch, Open Graph y metadatos; texto alternativo y nombres accesibles sin duplicación. Retirar escudo sólo cuando no haya consumidores; conservar historial. Preservar navegación/tours y UX.
2. Sistema de diseño: conciliar tokens en `styles/tokens.css`, `app/globals.css` y casos de uso; variables de rol y estados no se sustituyen indiscriminadamente. Actualizar DESIGN-SYSTEM.md, no incorporar fuentes externas no previstas; Inter se conserva.
3. QA: actualizar `e2e/brand-mark.spec.ts`, `e2e/public-hero.spec.ts` manteniendo la cobertura, probar 320/390/768/1440, ambos temas, zoom 200 %, teclado, foco, movimiento reducido, roles, recortes y carga del recurso. Medir contraste real, revalidar T-057 (sin cerrar dos veces), capturas y checks de build/lint/typecheck/E2E en entorno ficticio. Verificar que no se descarga el recurso antiguo.
4. Móvil cuando corresponda: icono, capas adaptativas fondo/foreground/monocromo, splash claro y oscuro del paquete original. Verificar máscaras, instalación/actualización y arranque nativo en ambos temas. Separar PR; sin publicar ni cambiar identificadores.

**Aceptación:** SHA y PR verificables, lista de recursos oficiales consumidos, capturas y pruebas de cada plataforma; la aprobación de identidad no equivale a integración. No cerrar ni duplicar issue #23 mientras esté pendiente. El resto de tareas mantiene prioridad y alcance.
