# QA del rediseño de paneles

## Entorno

- Rama `ui/premium-redesign`.
- `pnpm dev` levantó Postgres, backend en 4000 y frontend en 3000.
- Navegador real de Chrome en esta PC, vía la extensión browse. El navegador integrado de OpenCode no ve localhost; este sí.
- Cuenta usada: `secretaria@rec-dev.local`. No hay credencial de docente ni de estudiante en el bootstrap. Esos paneles no se recorrieron autenticados.

## Secretaría

- Login en `/acceso-secretaria` llegó a `/secretaria`.
- Escritorio 1440: encabezado, lista de operaciones y vacíos honestos (0 estudiantes, 0 grupos). Captura en `docs/ui-redesign/evidence/secretaria-1440.png`.
- 390 px: el botón principal ocupa el ancho. El menú cabe en la barra superior. Captura `secretaria-390.png`. En esa captura “Ver avisos” quedaba apretado contra el título; se cambió a enlace de texto. No se volvió a capturar después de ese ajuste.
- El censo en cero es dato real de esa cuenta, no un mock.
- No se ejecutó lint ni build en esta fase.

## Docente y estudiante

- Luis (`docente.manzana@rec-ui.local`) sí inició sesión en Chrome.
- Materiales, crear material, horario y temarios vistos en 1440 y 390. Estados vacíos honestos: no hay grupos, materiales ni temarios.
- Detalle `/docente/temarios/999999` responde 404 de la API. La pantalla lo muestra como error, no como un temario vacío inventado. El texto crudo de Axios se cambió a «No se encontró el temario» después de esa captura.
- La grilla semanal de horario no se vio con clases. No marcarla como validada.
- Estudiante sigue sin recorrido autenticado.

## Super admin

- Visto con el administrador en 1440, 1024, 768, 390 y 320. Hay 2 instituciones reales. Bajo 1024 son fichas.
- Si el API no responde, el encabezado ya no dice «0 instituciones».
- No se provisionó ni se eliminó un colegio.

## Auditoría del 2026-12-01, noche

- El backend no escuchaba en 4000. Se arrancó el proceso existente. No se editó el backend.
- Sin sesión, `/vs/q10`, el blog, las ciudades y las funcionalidades caían en `/login`. Un aviso global pedía recuperaciones, recibía 401 y borraba la sesión. Corregido. Esas rutas volvieron a abrir.
- Ana, en 768, entra a su panel y no entra a docente, estudiante ni super admin.
- Luis quedó visto en 1024 y en el resto de 320. Sofia quedó vista en 1024 y 320. Sin desborde y sin crash.
- Build de frontend: pasó, 73 páginas.
- Lint de frontend: 41 errores y 60 avisos. No está verde.
- Tests unitarios de backend: 592 de 592 con la variable local de la base desechable. Sin ella, fallan 3. No se tocó el backend.
- Playwright en el puerto 3100: 20 pasaron, 4 no arrancan por falta del fixture E2E.

## Consola

- No se archivó un volcado limpio de consola. Había un aviso de desarrollo de Next (“1 Issue”) en la captura móvil; no se confirmó el texto del issue después del reload.
