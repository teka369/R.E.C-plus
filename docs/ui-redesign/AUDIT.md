# Auditoría visual y técnica — REC

Fecha: 2026-12-01. Rama: `ui/premium-redesign`.

## Estado inicial

- Frontend Next.js 16.4.6 + React 19, Tailwind 4, tokens en `styles/tokens.css`.
- Ya existe una paleta de manzana (verde `#32a656`, rojo `#de4d3f`, tierra `#5b3a31`) y temas por rol.
- El árbol de Git tenía trabajo local de pnpm, Node 26 y Prisma 7. No se descartó. El rediseño vive en la misma rama, encima de esos cambios.
- El navegador del agente no alcanza `http://localhost:3000` (corre en otra máquina). La auditoría visual de pantallas autenticadas queda pendiente de una sesión con el navegador del usuario.
- No había pestaña de ChatGPT disponible. No se inventó una revisión externa.

## Identidad

- Logos: `public/logo.webp` y `public/logo2.webp`. Manzana roja, hoja verde, anillo marrón, wordmark “R·E·C / EDUCATION”.
- El archivo trae fondo negro. No se puede usar suelto sobre superficies claras sin un soporte oscuro o un recorte.
- La paleta actual sí deriva del logo. No se reemplaza. Se reduce el ruido decorativo (gradientes y puntos de fondo) que competía con el trabajo académico.

## Problemas confirmados en código

1. Navegación móvil de secretaría, docente y estudiante: el menú se expandía en el flujo y empujaba la página. En móvil debe ser un panel, no un acordeón que ocupa la tarea.
2. Fondos de dashboard con dos radiales y una trama de puntos en las tres áreas de rol. Resta calma y no aporta a la tarea.
3. Tablas con `white-space: nowrap` en pantallas menores de 1024 px. Obligan a desplazamiento horizontal.
4. `DataTable` solo ofrecía tabla, incluso en 320–430 px.
5. Botones del kit con altura menor al objetivo táctil de 44 px.
6. `ThemeToggle` hidrataba mal el `aria-label` (corregido antes de esta fase).
7. Páginas de gestión muy grandes (`secretaria/academico`, `docente/gestion-academica`, `super-admin`) mezclan presentación y lógica. No se parten en esta fase para no romper flujos.
8. El logo oficial no aparece en el shell autenticado; solo un icono de casa.

## Lo que no se toca

- Contratos de API, permisos, aislamiento por institución, Prisma y reglas académicas.
- Tours de Driver.js, salvo que un selector deje de existir. Los `id` de navegación se conservan.

## Auditoría del 2026-12-01, noche

El Chrome del usuario sí ve localhost. La auditoría no está cerrada.

Corregido y vuelto a abrir:

- Páginas públicas que el aviso de recuperaciones mandaba al login.
- Censo de super admin en error de red.
- Tarjeta de portada que decía «institución conectada».

Visto: super admin en cinco anchos; secretaría de Ana en 768 y 320; portada pública en 768 y 320.

Pendiente: docente y estudiante en 768, 1024 y 320; lint, typecheck, tests y build; operaciones con filas reales.
