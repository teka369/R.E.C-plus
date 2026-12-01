# Informe de auditoría — en curso

Fecha: 2026-12-01. Rama: `ui/premium-redesign`. Esto no es un cierre.

## Rutas

Hay 72 `page.tsx` en el frontend, más `not-found` y `error`. No todas se abrieron en esta pasada. Una ruta implementada no es una ruta verificada.

## Visto en Chrome, en esta pasada

- Super admin, con la cuenta de administración y 2 instituciones reales: 1440, 1024, 768, 390 y 320. Bajo 1024, fichas. Desde 1024, tabla. Sin desborde horizontal.
- Portada sin sesión: 768 y 320, después de corregir el salto al login. El botón principal va a contacto.
- También sin sesión, en 768: login, acceso secretaría, olvidé contraseña, nueva contraseña, comparación, Bogotá, blog, información, contacto, portafolio, notas, 404 y 500. En 320: portada, login, contacto y comparación. Sin desborde.
- Secretaría de Ana Manzana: panel, estudiantes, docentes, usuarios, alta, académico, recuperaciones y notificaciones, en 768. Panel también en 320, con el menú abierto. Docente, estudiante y super admin la devuelven a `/secretaria`.

## Visto en pasadas anteriores, no repetido hoy en todos los anchos

- Docente Luis y estudiante Sofia, sobre todo en 1440 y 390, con vacío real. No hay grupos, materiales ni temarios para validar grillas ni detalles.

## Corregido en esta pasada

- Un aviso global de recuperaciones pedía `/recovery/config` en páginas públicas. El 401 borraba la sesión y mandaba al login. Ahora solo consulta en paneles de secretaría, docente y estudiante. El cliente ya no redirige al login desde una página pública.
- Si el censo de instituciones falla, ya no dice «0 instituciones».
- La portada ya no dice «institución conectada» ni «tiempo real».
- Los campos de perfil suben a 44 px. En 320 medían 38.
- Ligas de estudiante se caía si no había grupo. Sofia ya ve el vacío, no el error.

## Cobertura responsive de esta noche

- Luis, 1024: panel, materiales, crear, horario, temarios, recuperaciones, ligas, observaciones, perfil, contraseña y gestión. Sin crash ni desborde. Secretaría y estudiante lo devuelven a su panel.
- Luis, 320: temarios, recuperaciones, ligas, observaciones, perfil, contraseña y crear material. Los otros ya se habían visto. Sin desborde.
- Sofia, 1024 y 320: panel, materiales, temarios, horario, recuperaciones, ligas, observaciones, notas y contraseña. Perfil también en 320. Sin crash. Secretaría y docente la devuelven a su panel.

## Lint, clasificado

Los 41 errores son de reglas nuevas de `react-hooks` que llegaron con la actualización de ESLint. No son lógica nueva del rediseño.

- 37 `set-state-in-effect`: cargas que ya pedían datos dentro de un efecto.
- 3 `purity`: `Date.now` al calcular el día o una cuenta regresiva.
- 1 `preserve-manual-memoization`: un memo de materias del docente.

No las reescribí. Cambiar esos efectos cambiaría la forma de cargar. Los 55 avisos son, sobre todo, variables que quedaron sin uso al quitar tarjetas. Se documentan; no se hizo una limpieza masiva.

## Pruebas técnicas, ejecutadas

- `pnpm --filter r.e.c-frontend run build`: compiló y generó 73 páginas. TypeScript del build pasó.
- `pnpm --filter r.e.c-frontend run lint`: no está verde. 41 errores y 60 avisos. La mayoría es `react-hooks/set-state-in-effect` en cargas que ya existían. No las reescribí: cambiarían la forma de pedir datos. Quité iconos y estilos que el rediseño dejó sin uso.
- `pnpm --filter r.e.c-backend run test:unit`: 592 de 592 cuando el proceso tiene `DATABASE_DIRECT_URL` hacia `127.0.0.1` y la base desechable `recedu_e2e`. Sin esa variable, 3 pruebas fallan antes de mirar la URL. No se cambió código ni credenciales de producción.
- Playwright, contra `next start` en el puerto 3100: 20 pasaron. 4 no arrancan porque falta `r.e.c-backend/test/e2e/.generated/fixture.json`. No se sembró esa base.

## No comprobado

- Grillas de horario con clases reales.
- Crear, editar y eliminar con filas reales en esta pasada.
- Contraste formal, teclado completo y `prefers-reduced-motion` medido.
- La suite Playwright que depende del fixture E2E.
- El formulario de contacto no se envió. Abre el correo del equipo. No hay buzón interno.
- `/docente/materiales/editar/999999` en 320 muestra «Material no encontrado», sin desborde. No había un material real para editar.

## Git

Sin commit y sin push. El usuario lo pidió así. El árbol sigue mezclando el rediseño con la modernización de dependencias. Backend, Prisma y permisos no se modificaron. El proceso del backend se había caído y se volvió a arrancar.
