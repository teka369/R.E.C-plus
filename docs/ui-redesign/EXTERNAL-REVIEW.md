# Revisión externa

Fecha: 2026-12-01. Hubo una conversación real en ChatGPT (`https://chatgpt.com/`, sesión del navegador del usuario). No se inventó la respuesta.

## Qué se le pidió

Auditar el panel de Secretaría después de quitar la rejilla de seis tarjetas. Identidad de manzana. Sin inventar módulos. Máximo 8 recomendaciones.

## Qué respondió, en resumen

- Quitar las seis tarjetas fue correcto: el panel debe ser un espacio de trabajo, no un dashboard genérico.
- Jerarquía: jornada, acciones frecuentes, información académica, actividad reciente.
- El censo debe seguir compacto. No devolverle protagonismo a los números.
- El sidebar no debe repetir encabezados de sección.
- Actividad reciente no debe competir con las operaciones.
- Distinguir sin datos, cargando y error. Un cero no es un fallo.
- No agregar módulos de auditoría que el producto no tiene.
- En oscuro, separar fondo y superficies sin llenar el vacío por llenar.

## Qué se integró

- El censo sigue en una línea. No volvieron las tarjetas.
- El menú de secretaría agrupa secciones antes de pintar el título, para que no se repitan.
- El panel distingue error de carga y ausencia de registros.
- “Ver avisos” dejó de ser un botón que competía con el título en 390 px.

## Segunda consulta, misma sesión

Se le pidieron 5 cambios para docente y estudiante, solo con rutas reales.

Respondió: quitar series y anillos; docente abre en jornada (horario, notas, materiales, recuperaciones); estudiante abre en aprendizaje (horario, materiales, temarios, recuperaciones, notas); listas accionables; móvil en una columna. Identidad oscura verde-tierra, rojo para acento.

Eso se aplicó en el código de ambos paneles. No hay captura autenticada de esos roles.

## Qué no se integró

- El esquema de ChatGPT volvía a mostrar ceros grandes (estudiantes, grupos, docentes). Eso recrea la rejilla que acabábamos de quitar.
- No se añadió “quién hizo la acción” en el feed: el contrato actual no garantiza ese dato en todos los ítems.
