# Rec · Identidad principal

![Rec, Refuerzo Educativo Complementario](Rec-Identidad.png)

**Dot, Juan David pidió sustituir la identidad Bitácora por esta versión en el trabajo de marca que ya tienes en cola.** Usa estos originales sin redibujarlos. El nombre es **Rec** y el desarrollo en español es **Refuerzo Educativo Complementario**. «Colibrí» identifica el dibujo en este paquete. El producto sigue llamándose Rec. La frase «Seguimos donde quedaste» es opcional en comunicación, se mantiene fuera del logo.

[Manual visual de 11 páginas](Rec-Manual.pdf) · [Decisión y referentes](guia/investigacion.md) · [Vectores](vectores/) · [PNG](png/) · [Publicación digital](digital/) · [Colores de interfaz](web/rec-colores.css) · [Contrastes](web/contraste.csv)

## Qué pieza elegir

|Aplicación|Archivo|Regla|
|---|---|---|
|Barra, menú y acceso|[Horizontal](vectores/rec-principal.svg) o [inversa](vectores/rec-inverso.svg)|Desde 88 px de ancho y un contenedor táctil adecuado al control. En fondo oscuro aunque el tema sea claro, usar inversa.|
|Presentación, web institucional, documentos|[Firma](vectores/rec-firma-principal.svg) o [inversa](vectores/rec-firma-inverso.svg)|Desde 300 px de ancho. Si no cabe, usar la horizontal y poner el nombre completo como texto aparte.|
|Composición alta|[Vertical](vectores/rec-vertical-principal.svg) o [inversa](vectores/rec-vertical-inverso.svg)|Desde 96 px. No repetir el nombre.|
|Símbolo sin letras|[Principal](vectores/colibri-principal.svg) o [inverso](vectores/colibri-inverso.svg)|Para superficies con nombre visible en otro lugar. Por encima de 32 px.|
|Menú lateral|[Micro](vectores/colibri-micro-principal.svg) o [micro inverso](vectores/colibri-micro-inverso.svg)|24 y 32 px. Pico y cuerpo del mismo color, ojo ampliado.|
|Pestaña de navegador|[Favicon SVG](digital/rec-favicon.svg)|Fondo petróleo estable en ambos temas. PNG de 16, 32 y 48 px incluidos.|
|Impresión monocroma|[Negro](vectores/rec-negro.svg) o [blanco](vectores/rec-blanco.svg)|Usar la separación propia entre ala y pecho. Evitar convertir a gris la versión de color.|
|Redes, iOS y Android|[Directorio digital](digital/)|Incluye vista previa social, Apple Touch, base de la app, capas adaptables y arranque. Probar empaquetado antes de distribuir.|

Los PNG de la carpeta png son transparentes. Los vectores contienen trazados, así que funcionan sin fuentes externas. El texto de la firma se trazó a partir de Inter Bold. [Licencia de Inter](guia/Inter-OFL.txt). Para la interfaz conserva Inter. El manual usa DM Sans en títulos editoriales. No agregues esa fuente a la web por esta guía.

## Encargo a Dot · Media-alta

Sustituye el encargo anterior de logo y colores por esta versión. Conserva el resto de tu cola y la precedencia de Máxima y Alta. Este encargo es adicional a las 59 tareas de la [auditoría](https://github.com/teka369/R.E.C-plus/issues/22). Al tratar T-057 vuelve a medir el distintivo en la interfaz resultante antes de registrar su cierre. Conserva sus criterios propios.

Antes de editar, coteja main, las PR abiertas y borradores, la bitácora del ciclo y el árbol móvil. Importa solo los archivos útiles desde la rama documental a tu rama de trabajo. El corte web consultado fue [dcef21e8](https://github.com/teka369/R.E.C-plus/commit/dcef21e8e88633c79f6172169d922c80a7bf37fd) y el borrador [PR 21](https://github.com/teka369/R.E.C-plus/pull/21) en b497c029. Este paquete no cambia la aplicación ni concede permisos nuevos de merge, publicación, producción o datos. Separa la integración en los siguientes cambios.

### 1. Sustituir los originales web · M

- En r.e.c-frontend/public/brand incorpora las variantes necesarias. En components/brand/RecMark.tsx:17 y RecWordmark.tsx cambia el símbolo y las letras. Para la navegación prefiere el SVG horizontal completo que fija el espaciado. Si compones la firma con elementos separados, coteja las proporciones con el original. Evita escribir «Rec» con una fuente aproximada.
- Integra en components/layouts/Navbar.tsx:92–93 y 380–381, Footer.tsx:57–58, Sidebar.tsx:487 y app/page.tsx:147–148. El héroe necesita su propio cambio en components/public/AcademicJourney.module.css:10–11, 54–56 y 115. Retira la rotación y la sombra del escudo y usa el ave inversa en la superficie oscura.
- Un indicador decorativo conserva alt vacío y aria-hidden. Si la imagen comunica identidad por sí sola, usa «Rec» o el nombre completo. Da un único nombre accesible al enlace de inicio. Mantén los destinos, los selectores de tours y la navegación por teclado. No anuncies dos veces la marca.
- Actualiza app/layout.tsx, app/page.tsx, app/opengraph-image.png, app/opengraph-image.alt.txt y el resto de metadatos visibles. Usa el PNG Apple Touch de 180 × 180 y la tarjeta social de 1200 × 630. Audita usos de «R·E·C», «Education» y «Recedu» en textos. Conserva dominios, identificadores, nombres legales y contratos técnicos.
- Revisa RecWordmark.module.css y dependencias del antiguo Fraunces/Manrope. Retira solo recursos sin consumidores. Actualiza docs/ui-redesign/DESIGN-SYSTEM.md conservando la bitácora histórica.

### 2. Integrar colores por función · M

- En styles/tokens.css y app/globals.css concilia la propuesta web/rec-colores.css con los nombres existentes. No cargues esa muestra como segunda fuente global. Preserva variables de rol, gráficos y estados. Migra primero los consumidores de forest, gold, cream, sage y coral. Evita sustituciones masivas de hexadecimales.
- Petróleo #073E42 para títulos, jade #02B59F para arte, mango #FFA429 para realces con tinta oscura y marfil #FFFBF1 para fondo. Botón de acción #006D62 con blanco. En oscuro, superficie base #082629 y botón #61E4CB con texto #062D30. El jade vivo queda fuera de los botones con texto blanco.
- El realce --rec-highlight es distinto de --rec-accent. Los errores 500, 502, 503 y 504 en app/(errors) consumen el acento para iconos. Mantén su contraste. Revisa también mezclas de --rec-danger-* y no conviertas los errores en manchas mango. Para foco usa contorno visible con separación adecuada, comprobado contra la superficie real.
- Verifica Navbar, pie, acceso, tarjetas, diálogos, estados de formulario, boletín, sidebar expandida y colapsada y roles en ambos temas. Mide el color final compuesto. Los 68 pares de referencia de web/contraste.csv cubren fondos sólidos.

### 3. Actualizar pruebas y comprobar el cambio web · M

- e2e/brand-mark.spec.ts:8, 46–68, 76–87, 105 y 130–143 fija recursos, textos, cinco colores y fuentes de la marca anterior. Sustitúyelos por el nuevo contrato sin perder aserciones de nombre accesible, ausencia de filtros, contraste, recursos cargados, tema, dimensiones y navegación. Si cambia la ruta, ajusta también e2e/public-hero.spec.ts:64.
- Prueba 320, 390, 768 y 1440 px en ambos temas, zoom 200 %, movimiento reducido y teclado. Captura logo, firma, menú abierto, cabecera de sesión, panel de estudiante y acceso. Confirma que no se descarga el escudo anterior y que no hay recortes ni cambios de tamaño durante la carga.
- Ejecuta los scripts vigentes de typecheck, lint, build y Playwright con datos sintéticos y entorno aislado. Devuelve SHA, capturas, pruebas y límites. La aprobación del diseño no basta para declarar la migración terminada.

### 4. Adaptar Expo cuando corresponda al ciclo móvil · M

En el proyecto móvil contrasta app.json con las rutas vigentes. Asigna rec-app.png a icon y las imágenes rec-android-foreground, rec-android-background y rec-android-monochrome a las capas correspondientes. El fondo independiente es marfil #FFFBF1. Si se mantiene backgroundImage, usa la capa marfil y elimina cualquier conflicto con la imagen antigua. Para expo-splash-screen usa rec-splash-claro sobre marfil y rec-splash-oscuro sobre petróleo. Usa el favicon web que corresponda.

Prueba máscara circular, cuadrada redondeada y temática, instalación limpia y actualización, inicio en frío en claro y oscuro. Comprueba que el ala y el pico quedan enteros. No cambies IDs de tienda, nombres de paquete, esquemas de URL ni credenciales. Esta entrega no implica publicar un binario.

## Cierre

Responde al encargo de GitHub indicando ciclo, rama, SHA, activos consumidos, pruebas y próximos pendientes. No mezcles la rama documental con la funcional ni cierres cambios en borrador como integrados.
