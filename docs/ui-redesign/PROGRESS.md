# Progreso del rediseño

## Fase actual

Secretaría operativa en Chrome con la cuenta Colegio Manzana Demo. Docente y estudiante tienen paneles y encabezados de módulo rehechos en código; falta recorrido autenticado de esos módulos.

## Hecho en esta continuación

- `pnpm dev` vuelto a levantar. Chrome local sí abre `localhost:3000`.
- Panel de secretaría rehecho: trabajo de hoy, operaciones, tablas, actividad. Sin rejilla de seis tarjetas.
- Menú de secretaría agrupado para no repetir secciones.
- Hero y métricas de docente y estudiante sustituidos por encabezado de trabajo. Ids de tour conservados.
- Super admin: conteo en una frase, no en tres tarjetas.
- ChatGPT revisó el criterio de secretaría. Ver `EXTERNAL-REVIEW.md`.
- Capturas: `docs/ui-redesign/evidence/secretaria-1440.png` y `secretaria-390.png`.

## Hecho después de la orden de ChatGPT

- Estudiantes, docentes, registro masivo, usuarios y promociones rehechos y abiertos en Chrome con Ana Manzana.
- Personal de secretaría, notificaciones (sin cifras falsas), recuperaciones, horario, configuración y altas/edición/baja de usuarios alineados al mismo escritorio.
- Encabezados de módulos de docente y estudiante dejan la franja roja. Ids de tour conservados.
- El filtro de rol en usuarios ahora sí consulta `/users?role=`.
- Promocionar pide confirmación.

## No hecho

- Recorrido autenticado de docente, estudiante y super admin.
- Cuerpo interno de materiales, horarios, notas, ligas y feedback: el encabezado cambió, las tablas y filtros grandes no.
- Web pública, login visual y páginas de error.
- Lint, typecheck y build de esta fase.
- Commit. Sigue mezclado con la modernización de dependencias.

## Dirección de ChatGPT

El chat del usuario es `Prompt para rediseñar REC` (`chatgpt.com/c/6b0f1e69-28b8-83e8-96dd-d2c6155d2ee1`). Ahí se le dejó el estado real. Ordenó no saltar de perfil: bloque 3 es gestión de grupos de secretaría, en `/secretaria/academico`.

## Corte docente, visto con Luis

- `/docente/materiales`: cuerpo rehecho. Búsqueda arriba, filtros reales, acciones en menú, vacío honesto. Captura 1440 y 390.
- Crear material avisa que no hay grupo asignado. Editar tiene encabezado de trabajo; no hay material para abrirlo.
- `/docente/horarios`: título «Mi horario», censo en una línea, agenda por día bajo 1024 px. Luis no tiene grupos, así que la grilla semanal no se pudo ver con datos.

## Temarios

- Listado «Mis temarios» visto con Luis en 1440 y 390. Cero temarios, vacío honesto.
- Detalle con id inexistente muestra el 404. No hay temario real para validar secciones.
- Filtros, orden y acciones de editar/eliminar siguen en el código. No se ejercieron porque no hay registros.

## Bloque grande de docente

Visto con Luis, sin inventar datos: gestión académica, recuperaciones, ligas, observaciones, perfil y cambio de contraseña. Las rejillas de conteo de notas, recuperaciones y ligas pasaron a una línea. Perfil ya no abre con el cuadrado rojo.

## Bloque estudiante, en curso

Sofia sí entra. El panel se caía si no tenía grupo (`group.grade.nombre`). Eso quedó protegido. Horario, notas y temarios ya no abren con tarjetas de conteo.

## Super admin

Abierto con el administrador. En 390 las instituciones son fichas, no una tabla aplastada. No se creó ningún colegio.

## Web pública

Vista sin sesión en la portada, a 1440 y 390. El botón principal va a contacto. No aparece el rol de administración.

Comparación con Q10 sin marcador ni precio. Ciudades sin censo inventado. Blog: un artículo publicado y tres en redacción. Contacto abre el correo, no un buzón falso. El manual, la información, el portafolio y el 404 quedaron en el mismo tono. Las rutas de ciudad y de artículo ya leen el parámetro de Next 16.

El administrador, en la web pública, ya no ve enlaces de estudiante. Su panel va a `/super-admin`.

## Auditoría, en curso

No está cerrada. En esta pasada se vio:

- Super admin con 2 instituciones reales, en 1440, 1024, 768, 390 y 320. Bajo 1024 son fichas. Si el API falla, el censo ya no dice «0 instituciones».
- Portada sin sesión en 768 y 320, después de corregir un salto al login. El botón principal sigue yendo a contacto.
- Secretaría de Ana en 768 y 320. El menú se abre. Docente, estudiante y super admin la devuelven a su panel.
- El backend se había caído. Se volvió a arrancar el proceso existente. No se cambió su código.

## Siguiente paso

Seguir la auditoría: docente y estudiante en 768, 1024 y 320; lint, typecheck y build. No hay commit: el usuario lo prohibió.
