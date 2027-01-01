# Historial de Yachay

[Inicio](README.md) · [Guía](GUIA.md) · [Hoja de ruta](ROADMAP.md)

El proyecto se llamó **Folio** hasta después de la publicación de 1.0.0. Las entradas recientes usan las etiquetas de Git como límites de cada versión. Las versiones anteriores a 0.9.6 se identifican por sus compilaciones o commits, sin crear etiquetas retroactivas.

## Sin publicar

Sin cambios pendientes de publicación. Las propuestas se mantienen en la [hoja de ruta](ROADMAP.md).

## 1.2.5 · Transiciones de tema

[Etiqueta v1.2.5](https://github.com/GianSSource/yachay-reader/tree/v1.2.5) · [Comparar con v1.2.4](https://github.com/GianSSource/yachay-reader/compare/v1.2.4...v1.2.5)

- La captura del tema anterior permanece transparente al finalizar la transición para evitar un destello.
- Oscuro y AMOLED comparten fondo negro puro, con muestras actualizadas en la configuración y el lector.

## 1.2.4 · Inicio personalizable

[Etiqueta v1.2.4](https://github.com/GianSSource/yachay-reader/tree/v1.2.4) · [Comparar con v1.2.3](https://github.com/GianSSource/yachay-reader/compare/v1.2.3...v1.2.4)

- Inicio por perfil con distribuciones Lector, Minimalista y Completo y una tarjeta opcional de Favoritos.
- Controles compartidos con la barra lateral para añadir, ocultar y ordenar módulos con arrastre o flechas.
- Vista previa, cancelación, restauración y distribución adaptable al ancho disponible. Las tarjetas ocultas de actividad y citas dejan de pedir datos al abrir Inicio.

## 1.2.3 · Modular Sidebar

[Etiqueta v1.2.3](https://github.com/GianSSource/yachay-reader/tree/v1.2.3) · [Comparar con v1.2.2](https://github.com/GianSSource/yachay-reader/compare/v1.2.2...v1.2.3)

- Distribución Lector predeterminada y alternativas Minimalista, Estudiante y Completo.
- Editor por perfil con vista previa, orden por arrastre o teclado, grupos, separadores y colecciones ancladas.
- Modos expandido, compacto, automático y oculto. Ajustes de tamaño, movimiento, descargas y pantalla inicial.
- Acceso a secciones ocultas desde Más módulos y Ctrl + K. Carga bajo demanda de Cuaderno, Historial, Audiolibros y Estadísticas.

## 1.2.2 · Rendimiento de lectura

[Etiqueta v1.2.2](https://github.com/GianSSource/yachay-reader/tree/v1.2.2) · [Comparar con v1.2.1](https://github.com/GianSSource/yachay-reader/compare/v1.2.1...v1.2.2)

- EPUB reutiliza los recuentos de capítulos y crea bloques de texto sencillos sin otra conversión a HTML. Al minimizar o cambiar el presupuesto de memoria libera los bloques y recursos del archivo.
- PDF transfiere los bloques individuales sin copia intermedia y reutiliza hasta 8 MiB de escaneos recientes adicionales al retroceder. Libera las páginas vecinas tras cinco segundos de pausa. La vista continua interrumpe renderizados pendientes al ocultarse y vuelve a observar las páginas al restaurarse.
- WebView2 oculta la superficie gráfica al minimizar sin suspender la aplicación. Medir-Lector.mjs permite comparar memoria, CPU y navegación por formato y estado de ventana.

## 1.2.1 · Distribución ligera

[Etiqueta v1.2.1](https://github.com/GianSSource/yachay-reader/tree/v1.2.1) · [Comparar con v1.2.0](https://github.com/GianSSource/yachay-reader/compare/v1.2.0...v1.2.1)

- Compilación de producción con optimización de tamaño, enlace LTO y eliminación de símbolos.
- Paquete base sin modelos y descarga independiente de Opus MT, MiniLM y Qwen desde Configuración.
- Motor ONNX compartido, validación de descargas y generación de ZIP portátil sin instalador.

## 1.2.0 · Yachay Intelligence

[Etiqueta v1.2.0](https://github.com/GianSSource/yachay-reader/tree/v1.2.0) · [Comparar con v1.1.9](https://github.com/GianSSource/yachay-reader/compare/v1.1.9...v1.2.0)

- Conversación en el lector EPUB y PDF con Qwen local y búsqueda limitada al libro abierto.
- Resúmenes por capítulo o intervalo, explicación de texto seleccionado y referencias navegables.
- Tarjetas de completar palabras guardadas por perfil y mapas de términos con pasajes asociados.
- Preparación opcional del motor y los pesos mediante Preparar-IA.ps1. Los modelos quedan fuera de Git.

## 1.1.9 · Reader Optimization

[Etiqueta v1.1.9](https://github.com/GianSSource/yachay-reader/tree/v1.1.9) · [Comparar con v1.1.8](https://github.com/GianSSource/yachay-reader/compare/v1.1.8...v1.1.9)

- El lector, la catalogación y el indexador de EPUB usan el índice ZIP y bloques de 128 KiB. Los tiempos de lectura se ajustan a medida que se visitan los capítulos.
- PDF limita el trabajo simultáneo y adapta la resolución de escaneos grandes. Las páginas sin texto evitan reconstruir una capa de selección vacía.
- La precarga de PDF y EPUB sigue la dirección y el ritmo de los últimos cambios. Se pausa con poca RAM o al minimizar.
- Se añaden pruebas de recuperación del NAS y una sesión reproducible de diez minutos para comparar versiones en Windows.

## 1.1.8 · Performance

[Etiqueta v1.1.8](https://github.com/GianSSource/yachay-reader/tree/v1.1.8) · [Comparar con v1.1.7](https://github.com/GianSSource/yachay-reader/compare/v1.1.7...v1.1.8)

- Nuevo panel de rendimiento con historial local de memoria privada, RAM residente, CPU estimada y estado de la caché. Resumen de sesiones de Windows mediante `Resumen-RAM.ps1`.
- Lectura por rangos de PDF con validación de tamaño, origen y fecha. Extracción selectiva de recursos EPUB.
- WebView2 y las cachés del lector responden a la RAM disponible. Al ocultar la ventana se pausan el diagnóstico, las nuevas cargas de portadas y el recuento de palabras.

## 1.1.7 · Stability

[Etiqueta v1.1.7](https://github.com/GianSSource/yachay-reader/tree/v1.1.7) · [Comparar con v1.1.6](https://github.com/GianSSource/yachay-reader/compare/v1.1.6...v1.1.7)

- Las copias sin conexión calculan SHA-256 mientras escriben bloques de 256 KiB. Un temporal residual de una ejecución anterior ya no impide repetir la copia.
- El escaneo evita consultar cada libro de una carpeta vigilada inaccesible y conserva sus referencias.
- Manga reduce la precarga, permite reintentar páginas y guardados por separado, indica el foco del teclado y respeta el movimiento reducido.
- Se añadieron pruebas de desconexión, recuperación y memoria. Consulta la [revisión de arquitectura](ROADMAP.md).

## 1.1.6 · Downloads

[Etiqueta v1.1.6](https://github.com/GianSSource/yachay-reader/tree/v1.1.6) · [Comparar con v1.1.5](https://github.com/GianSSource/yachay-reader/compare/v1.1.5...v1.1.6)

- Destino local o NAS por perfil, acceso desde el Explorador y organización opcional de nuevas descargas por autor y saga.
- Control de espacio disponible, tamaño de temporales y limpieza confirmada de parciales antiguos con la cola vacía.
- Dos reintentos espaciados ante errores transitorios y renovación limitada de enlaces caducados en fichas compatibles.

## 1.1.5 · Discovery

[Etiqueta v1.1.5](https://github.com/GianSSource/yachay-reader/tree/v1.1.5) · [Comparar con v1.1.4](https://github.com/GianSSource/yachay-reader/compare/v1.1.4...v1.1.5)

- Búsqueda simultánea en un máximo de cuatro fuentes, con cancelación independiente y resultados agrupados.
- Navegación, publicaciones, grupos y enlaces de descarga compatibles en OPDS 2.0 JSON. Se mantiene la lectura de catálogos Atom.
- Fuentes favoritas y lista de deseos por perfil. Sugerencias locales basadas en autores y categorías.
- Comprobación de la versión de Tauri, Cargo y el binario de Windows al compilar o empaquetar.

## 1.1.4 · Reanudación y fuentes OPDS

[Etiqueta v1.1.4](https://github.com/GianSSource/yachay-reader/tree/v1.1.4) · [Comparar con v1.1.3](https://github.com/GianSSource/yachay-reader/compare/v1.1.3...v1.1.4)

- Pausa individual y reanudación mediante rangos HTTP con comprobación de versión y posición.
- Recuperación de la cola por perfil con prioridades y pausas. Los enlaces temporales se identifican en la interfaz.
- Avisos opcionales dentro de la aplicación sobre la cola y el resultado de cada descarga.
- Fuentes públicas OPDS 1.x (Atom), navegación por categorías, selección de formatos y hasta 20 fuentes guardadas.

## 1.1.3 · Descargas en segundo plano

[Etiqueta v1.1.3](https://github.com/GianSSource/yachay-reader/tree/v1.1.3) · [Comparar con v1.1.2](https://github.com/GianSSource/yachay-reader/compare/v1.1.2...v1.1.3)

- Catálogo de Project Gutenberg con búsquedas, libros en español, fichas y formatos disponibles junto a Lectulandia y enlaces HTTPS.
- Consultas independientes de la descarga activa. Cola de hasta 50 archivos con pausa, prioridad y cancelación mientras la aplicación permanece abierta.
- Historial local de los últimos 100 resultados, apertura de libros y reintento durante la sesión.

## 1.1.2 · Descubre

[Etiqueta v1.1.2](https://github.com/GianSSource/yachay-reader/tree/v1.1.2) · [Comparar con v1.1.1](https://github.com/GianSSource/yachay-reader/compare/v1.1.1...v1.1.2)

- Sección independiente en la barra lateral para buscar por título o autor en Lectulandia, explorar géneros y novedades y consultar enlaces HTTPS.
- Tarjetas con portada y autor, fichas con sinopsis y formatos, navegación entre páginas y recuperación de resultados al cambiar de sección.
- Identificación de títulos coincidentes en el catálogo local. La descarga devuelve el identificador del ejemplar nuevo o duplicado para abrirlo con **Leer ahora**.
- Se mantiene el importador rápido de la biblioteca. Ambos accesos comparten la transferencia, la detección de duplicados y la cancelación.

## 1.1.1 · Estabilidad del lector de manga

[Etiqueta v1.1.1](https://github.com/GianSSource/yachay-reader/tree/v1.1.1) · [Comparar con v1.1.0](https://github.com/GianSSource/yachay-reader/compare/v1.1.0...v1.1.1)

- Reanudación local dentro de la imagen vertical por tomo y perfil. Se mantiene la posición relativa al cambiar el ancho de la ventana y al ajustar la altura real de las páginas.
- Corrección de las páginas en blanco después de saltar con el deslizador o el teclado. Las cargas pendientes se descartan si el lector cambia de modo o se cierra.
- Carga prioritaria de la página actual. Al ocultar la ventana se liberan las imágenes de la tira y se suspende la precarga. En modo paginado se pueden descartar también las páginas vecinas si se supera el presupuesto de caché.
- Los tomos largos ya no aparecen como leídos por redondear el porcentaje antes de llegar a la última página.
- Prueba de interfaz con 5.000 páginas simuladas, saltos largos, cambio de ventana, reanudación y ocultación.

## 1.1.0 · Yachay Manga

[Etiqueta v1.1.0](https://github.com/GianSSource/yachay-reader/tree/v1.1.0) · [Comparar con v1.0.0](https://github.com/GianSSource/yachay-reader/compare/v1.0.0...v1.1.0)

### Manga y cómic

- Biblioteca de series con vistas Editorial, Portadas y Series. Identificación de saga y volumen por nombre de archivo y corrección manual de la ficha.
- Importación de CBZ, CBR, CB7 y CBT. Creación de tomos CBT a partir de imágenes locales.
- Lectura de derecha a izquierda o de izquierda a derecha, página individual, doble página y desplazamiento vertical. Las portadas y panorámicas se presentan por separado.
- Recorte de márgenes, ampliación con doble clic, progreso por tomo y paso al siguiente disponible. Carga bajo demanda con caché para páginas próximas.

### Descargas y colecciones

- Búsqueda en Lectulandia y detección de formatos en las fichas. Importación desde páginas o archivos HTTPS con progreso, cancelación y detección de duplicados.
- Corrección del paso por la página intermedia de Lectulandia mediante una sesión temporal del alojamiento para completar las descargas de EPUB y PDF.
- Eliminación de colecciones manuales desde la cabecera o con clic derecho. Se actualizan las fichas y se propaga la eliminación por NAS sin borrar los libros ni las notas.
- Confirmación con nombre, cantidad de libros y foco inicial en Cancelar. Corrección del error de foco al crear colecciones.

### Cambios acumulados desde la etiqueta 1.0.0

- Cambio de Folio a Yachay y adopción del icono Luna dorada Y1 Editorial. El repositorio y el comprobador de actualizaciones usan `GianSSource/yachay-reader`.
- Renovación de Inicio, las cinco vistas de biblioteca, la barra lateral, el lector, el cuaderno, los audiolibros, el perfil, la configuración, las estadísticas y el historial. Cabecera fija del cuaderno y vista previa de reglas.
- Paletas Arrakis, Caladan, Cobre, Azafrán, Venecia y Pandora en claro y oscuro. Transiciones configurables entre secciones, temas y portadas con compatibilidad con movimiento reducido.
- Apertura y cierre desde la portada y recuperación de la posición de la biblioteca. Efectos de paso de página independientes para EPUB y PDF, con intensidad y vista previa navegable con la rueda. Hoja 3D gira una sola hoja en vista doble.
- Carga diferida de los lectores y las voces, liberación de modelos locales tras periodos de inactividad, guardados agrupados y menor actividad en segundo plano.
- Corrección de la versión y carpeta del instalador para 1.1.0. Nueva guía de uso, historial de cambios y hoja de ruta.

## 1.0.0 · Folio

[Comparar con 0.9.9](https://github.com/GianSSource/yachay-reader/compare/v0.9.9...v1.0.0)

- Identidad visual de Folio, icono propio y bienvenida con accesos a Inicio e importación.
- Comprobación de etiquetas estables de GitHub, consulta automática opcional y actualización del código desde Git.

## 0.9.9 · Estabilidad y accesibilidad

[Comparar con 0.9.8](https://github.com/GianSSource/yachay-reader/compare/v0.9.8...v0.9.9)

- Límites de memoria para portadas y páginas PDF, mejoras de consultas y recuperación de cargas fallidas.
- Navegación por teclado, anuncios de posición, contraste forzado y movimiento reducido.

## 0.9.8 · Sincronización por NAS

[Comparar con 0.9.7](https://github.com/GianSSource/yachay-reader/compare/v0.9.7...v0.9.8)

- Sincronización opcional de perfiles entre equipos mediante huellas de archivo. Incluye progreso, anotaciones, valoraciones, colecciones, preferencias y posición de escucha.

## 0.9.7 · Audiolibros y voz

[Comparar con 0.9.6](https://github.com/GianSSource/yachay-reader/compare/v0.9.6...v0.9.7)

- Reproductor local con progreso por perfil, velocidad, saltos y temporizador. Selección y prueba de voces de Windows en el lector.

## 0.9.6 · Inicio y fichas

[Primera etiqueta publicada](https://github.com/GianSSource/yachay-reader/tree/v0.9.6)

- Inicio con tarjetas, sugerencias locales y lecturas recientes. Fichas con valoración personal, menús contextuales, metas diarias, rachas y calendario de actividad.

## 0.9.5 · Biblioteca inteligente

[Commit ed70021](https://github.com/GianSSource/yachay-reader/commit/ed70021)

- Colecciones automáticas, agrupación por saga y autor, detección de duplicados, edición múltiple y vista Cover Flow 3D.

## 0.9.4 · Lectura inmersiva

[Commit 32d9be2](https://github.com/GianSSource/yachay-reader/commit/32d9be2)

- Hoja 3D, texturas de papel, estimación del tiempo restante, perfiles de lectura y progreso minimalista en pantalla completa.

## 0.9.3 · Índice de texto completo

[Primera versión del código en Git](https://github.com/GianSSource/yachay-reader/commit/98922b3)

- Indexación incremental de EPUB y PDF, búsqueda semántica en el contenido, salto a fragmentos y limpieza de la caché por perfil en el NAS.
- Antes de 0.9.4 se incorporaron la cabecera fija, el carrusel de lecturas recientes, las barras del lector activadas desde los bordes, la precarga de PDF y la navegación con rueda en EPUB y PDF.

## Etapa anterior a Git

Este tramo se reconstruyó con las notas de uso de Folio, los registros de compilación y las capturas de desarrollo. La primera compilación numerada que se pudo verificar es 0.2.0. Cuando no hay evidencia para separar cambios por parche se indica el intervalo completo.

| Versión | Cambios documentados |
| --- | --- |
| 0.9.2 | Búsqueda semántica local, extracción de temas, nodos de autores y conceptos y recomendaciones de la biblioteca. |
| 0.9.1 | Gráfico global interactivo, relaciones por etiquetas y sugerencias por similitud de texto. |
| 0.9.0 | Vínculos entre anotaciones y representación gráfica de las relaciones entre libros. |
| 0.8.9 | Cuaderno centralizado con notas, marcadores, subrayados y exportación a Obsidian. |
| 0.8.8 | Lectura avanzada, desplazamiento automático, doble página y fuentes personalizadas. |
| 0.8.7 | Optimización del catálogo y del acceso al NAS, revisión de archivos y copias sin conexión. |
| 0.8.2, 0.8.3, 0.8.4, 0.8.5 y 0.8.6 | Desplegables, tarjetas de configuración y estadísticas, perfil, filtros agrupados, búsqueda lateral y ajustes de los bordes de ventana. |
| 0.8.1 | Búsqueda manual de metadatos y portadas en Open Library. |
| 0.8.0 | Extracción de metadatos locales y renovación de Galería y Estantería. |
| 0.7.0 | Compilación de Folio confirmada. Las notas de esta etapa describen perfiles, restauración de copias y supervisión de carpetas, sin precisar en qué versión apareció cada función. |
| 0.6.5 | Galería y Estantería con portadas y lomos. |
| 0.6.1, 0.6.2, 0.6.3 y 0.6.4 | Barra lateral compacta y expandida, controles de ventana y botón de importación con progreso. |
| 0.6.0 | Configuración, voces de Windows, diccionario local, OCR, historial por día y copias de seguridad SQLite. |
| 0.5.0 | Modos de página y desplazamiento, miniaturas PDF, pantalla completa, atajos, traducción local y exportación Markdown. |
| 0.4.0 | Importación recursiva, colecciones, categorías, cuadrícula, lista, filtros y estadísticas. |
| 0.3.0 | Subrayados, notas, marcadores, búsqueda dentro del libro, temas y reanudación de lectura. |
| 0.2.0 | Fichas con título, autor y miniatura en SQLite. Navegación por el índice EPUB y marcadores internos de PDF. |

El prototipo previo ya abría EPUB y PDF. No se le asigna un número de versión sin un registro que lo confirme.
