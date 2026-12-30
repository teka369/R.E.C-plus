# Dirección visual

## Logo

Manzana roja (`#de4d3f` aproximado), hoja verde (`#32a656` / `#38ad44`) y anillo tierra (`#5b3a31`). El wordmark es marrón, no negro puro. Esa tríada se conserva.

No se inventa una paleta azul o morada. Los roles solo varían el verde, no el carácter de la marca.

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
