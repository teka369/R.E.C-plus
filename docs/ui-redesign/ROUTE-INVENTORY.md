# Inventario de rutas

Fuente: `page.tsx` del frontend. Una fila «vista» significa que se abrió en Chrome en el ancho indicado. No significa que todas sus operaciones se ejecutaron.

| Ruta | Estado real al 2026-12-01 |
| --- | --- |
| `/` | Vista sin sesión en 1440, 768, 390 y 320. Falta 1024. |
| `/login`, `/acceso-secretaria` | Vistas. El formulario va primero en móvil. Falta medir 1024. |
| `/forgot-password`, `/reset-password` | Vistas en 768. No se envió un correo ni se cambió una clave. |
| `/vs/q10`, `/colegios/bogota`, `/blog`, `/Informacion`, `/Contacto`, `/portafolio`, `/funcionalidades/gestion-notas` | Vistas sin sesión en 768. Contacto, portada, login y comparación también en 320. |
| `/colegios/medellin`, `/colegios/cali` | Abiertas en pasadas anteriores. El parámetro de Next 16 ya se lee. |
| `/tutorial` | Vista en 768. |
| `/no-existe-rec`, `/500` | Vistas en 768. El 404 ya no cae al login. |
| `/super-admin` | Vista con el administrador en 1440, 1024, 768, 390 y 320. 2 instituciones reales. No se creó ninguna. |
| `/profile` | Vista en 768 y 320. Campos subidos a 44 px después de medir 38. |
| `/secretaria` y subrutas de lista y alta | Vistas con Ana en 768. El panel también en 320, con menú abierto. |
| `/docente`, `/estudiante` con Ana | El proxy las devuelve a `/secretaria`. Correcto. |
| `/docente` con Luis | Visto en 768 en sus páginas, y en 320 el panel, horario, gestión y materiales. Secretaría y estudiante lo devuelven a su panel. Sin desborde. Sigue sin grupos. |
| `/estudiante` con Sofia | Visto en 768. Secretaría y docente la devuelven a su panel. Ligas se caía sin grupo (`group.nombre`); ya muestra vacío. No hay ranking real. |
| Detalles con id, edición y borrado | No ejercidos con filas reales. No hay materiales ni temarios de prueba. |

Hay 72 páginas. Este inventario no las marca todas como verificadas.
