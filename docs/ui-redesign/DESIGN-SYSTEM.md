# Dirección visual

## Logo

La identidad R.E.C Education conserva la manzana roja, las dos hojas verdes y la órbita tierra del logo original. La dirección editorial del ciclo 54 se revisó tras dos rondas de feedback del propietario: manzana/libro abierto de dos páginas simétricas con rojo y carmín, par de hojas verdes y órbita tierra que atraviesa las páginas como trayectoria de avance. Usar colores sólidos, espacios negativos reales, geometría deliberada y sin degradados, sombras, reflejos ni efecto plástico. La firma completa vuelve a incluir **R·E·C / EDUCATION**; no sustituirla por sólo R.E.C.

- Maestro vectorial del símbolo: `r.e.c-frontend/public/brand/rec-mark.svg`. No aplicar inversión, hue-rotate ni filtros de tema. Favicon y apple touch se derivan de este mismo símbolo.
- `components/brand/RecMark.tsx` + `RecWordmark.tsx`: firma de texto real con proporción y espaciado coherentes. En la portada el nombre queda debajo de la manzana; en navbar, drawer y footer, composición horizontal y nombre en dos líneas. Usar los tokens `--rec-title` y `--rec-footer-fg` para contraste. El texto accesible es R.E.C Education; la imagen es decorativa junto al nombre o enlace Inicio.
- Archivos completos autónomos en `public/brand/rec-education.svg` (fondos claros) y `rec-education-dark.svg` (fondos oscuros), fondo transparente y wordmark convertido a curvas de Inter Bold, sin dependencia de fuentes. Son exportaciones derivadas del maestro y deben actualizarse conjuntamente si éste cambia; no se descargan en las vistas normales.
- Tamaños del símbolo: 24 px en sidebar colapsado, 32 px expandido (función Inicio), 44–48 px en navbar, 128–144 px en la firma pública. En iconos utilitarios pequeños, no comprimir el texto hasta hacerlo ilegible. Los originales WebP permanecen como referencia.
- Validación visual del propietario pendiente antes de integrar esta identidad; no confundir QA técnico con aprobación de marca.

## Decisión

Perfeccionar la paleta existente y quitar decoración que no ayuda a leer notas, horarios o recuperaciones.

- Fondo de trabajo: `--rec-bg-base` plano.
- Superficie: blanco `--rec-bg-elevated`.
- Acento de acción institucional: verde de hoja.
- Acción destructiva o llamada fuerte: rojo de la manzana, no un rojo genérico nuevo.
- Texto: `--rec-ink` `#18241b`.

## Tokens añadidos

En `styles/tokens.css`:

- `--rec-radius-sm/md/lg`
- `--rec-space-page`
- `--rec-shadow-sm/md`
- `--rec-focus-ring`
- `--rec-motion`

## Interacción

- Foco visible con el verde de marca (`:focus-visible`).
- `prefers-reduced-motion` anula animaciones largas.
- Objetivo táctil mínimo 44 px en navegación móvil y botones `md`.

## Navegación

- Escritorio: columna fija, colapsable, 16.5 rem o 4.5 rem.
- Móvil y tablet estrecha (`<1024`): barra compacta y panel fijo sobre el contenido. Escape, scrim y cambio de ruta lo cierran.
- Los `id` de los tours no cambian.

## Responsive

El contenido autenticado no debe estirarse sin límite ni comprimir una tabla de escritorio. `DataTable` pasa a fichas bajo `md`. Las tablas `.sec-table` pueden partir línea en móvil.

## Pendiente de la fundación

- Encabezado de página único.
- Formularios con error visible y asociado al campo.
- Confirmaciones destructivas con el mismo diálogo.
- Marketing (`Navbar`, home) alineado al mismo ritmo, sin copiar el shell autenticado.
