# Dirección visual

## Logo

Manzana roja (`#de4d3f`), dos hojas verdes (`#32a656`) y anillo tierra (`#5b3a31`). Se conserva la órbita original y el carácter R.E.C. Desde el ciclo 54, el archivo maestro es `r.e.c-frontend/public/brand/rec-mark.svg`: un símbolo vectorial sin texto incrustado, con contraste de contorno cálido. La firma R.E.C se compone con texto real y el token `--rec-title` (tierra en claro, claro cálido en oscuro); en el footer se utiliza `--rec-footer-fg`.

- Usar `components/brand/RecMark.tsx` en barras, firma y enlaces de inicio con nombre accesible. El símbolo es decorativo (`alt=""`, `aria-hidden`) porque el texto o enlace ya expresa la identidad. No aplicar inversión, hue-rotate ni filtros de tema.
- Tamaños de uso: 24 px en sidebar colapsado, 32 px expandido, 44–48 px en navbar, 96–112 px en firma pública. No agregar wordmark raster dentro del símbolo.
- Favicon: el mismo SVG. Apple touch icon: PNG opaco 180×180, derivado del SVG (marca de 150×150 centrada, margen 15 px, fondo `#fff5e9`). Si el vector cambia, regenerar este derivado; no retocar sus colores separadamente.
- Se conservan los WebP originales como referencia histórica, no se usan en las vistas actuales. La escena conceptual de la portada no reemplaza el logo; el OG social mantiene su composición propia y puede alinearse en otra fase.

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
