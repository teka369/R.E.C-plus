# Dirección visual

## Logo — Bitácora, identidad REC Education

La identidad seleccionada por el propietario el 1 ene 2027 a las 00:28 COT **reemplaza por completo la antigua manzana**. Un emblema académico contiene un cuaderno abierto (aprendizaje continuo y acompañamiento), lápiz escribiendo (esfuerzo y progreso) y amanecer dorado (nuevas oportunidades). No hay iconos humanos, símbolos de manzana ni efectos plásticos. Proporciones simétricas del escudo y su margen interior, lápiz con mina, madera, caras, férula y goma, continuidad de capas de papel y sombra discreta en el lomo; el sol relleno mejora reconocimiento, revisado frente a su variante de contorno.

- Símbolo vectorial universal `r.e.c-frontend/public/brand/rec-mark.svg`, con filete dorado visible en claro y oscuro; no invertir ni recolorear. Microemblema `rec-favicon.svg` para 16–32px; conserva escudo, amanecer, cuaderno y lápiz, reduce reglas y detalles de papel. Icono apple touch 180×180 derivado del maestro, no es una manzana.
- Firma completa R·E·C / EDUCATION: Fraunces Bold y Manrope Bold (subsets WOFF sólo los glifos requeridos, licencias SIL OFL 1.1 incluidas en `public/brand/fonts`, sin CDN). `RecWordmark` conserva texto real y nombre accesible R.E.C Education. Portada en composición apilada, navbar/drawer y footer horizontales; marca decorativa con alt vacío junto a un nombre o enlace accesible. Sidebar usa microemblema junto a Inicio, no palabra minúscula ilegible.
- Color de marca: bosque `#214F46`, dorado `#DFBE77`, crema papel `#FFF3D5`, salvia `#82B29E`, coral separador `#C86750`. Wordmark verde bosque en superficies claras y crema `#FFF2D5` sobre oscuro; footer conserva su token de contraste. El propietario confirmó la identidad y los colores como predeterminados el 1 ene 00:36 COT: primitivas exactas de marca y tokens semánticos claros/oscuros derivados de Bitácora. Superficies crema/salvia suaves, fondo bosque oscuro, grises de lectura de alto contraste; acentos de error/aviso/info siguen semánticos, no se cambian flujos. Contraste de texto sobre primario y CTA se elige por tema, no se fuerza blanco sobre salvia oscura.
- Exportación vectorial completa autónoma `public/brand/rec-education.svg` y `rec-education-dark.svg`, fondo transparente con wordmark de curvas, sin fuentes externas. Dejar aire en los márgenes, no deformar ni añadir textura/glow o sombras de fantasía. Favicon micro y social estático `app/opengraph-image.png` 1200×630 con el emblema y nombre, compartido por OpenGraph y Twitter. La escena de recorrido académico reutiliza el mismo símbolo decorativo, sin antigua manzana, con movimiento progresivo y reduced-motion.
- Criterio investigado: [Adobe: diseño de logos](https://www.adobe.com/express/learn/blog/how-to-design-a-logo) (proporción, balance, tamaño y vector), [ZEISS: lenguaje visual](https://brand.zeiss.com/en/brand-design-elements/iconography/visual-language) (coherencia de formas y grosor, contraste óptico), [Apple: iconos de aplicación](https://developer.apple.com/design/human-interface-guidelines/app-icons/) (reconocimiento a distintas escalas, consistencia de apariencia). Referencias de identidad educativa [Aula](https://www.aula.education/blog/a-new-look-for-aula), [Khan Academy](https://blog.khanacademy.org/have-you-seen-our-new-look/) y [Renaissance](https://www.pentagram.com/work/renaissance) orientan calidez, madurez y comunidad; no se copió ningún logo. Los WebP de manzana históricos quedan sólo como referencia recuperable y no se cargan en UI.
- El diseño final fue aprobado expresamente por el propietario a las 00:36 COT y se integra al borrador; corte técnico únicamente con CI exacta completa, sin publicación de producción.


## Decisión

Perfeccionar la paleta existente y quitar decoración que no ayuda a leer notas, horarios o recuperaciones.

- Fondo de trabajo: `--rec-bg-base` plano.
- Superficie: blanco `--rec-bg-elevated`.
- Acento de acción institucional: verde de hoja.
- Acción destructiva o llamada fuerte: rojo semántico existente, no un rojo genérico nuevo.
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
