# Yachay · Atlas del sistema

Guía visual de la **v1.2.5** para Windows. Los diagramas describen el código publicado. Los planes de simplificación y de módulos desactivables se consultan aparte en la [hoja de ruta](../ROADMAP.md).

[Flujos técnicos](FLUJOS.md) · [Mantenimiento](MANTENIMIENTO.md) · [Manual de uso](../GUIA.md) · [Referencia técnica](REFERENCIA.md) · [Versión sin conexión](atlas.html) · [PDF](Yachay.pdf)

Para empezar, sigue los capítulos 01, 02, 03 y 11. Para proteger tus libros, lee del 11 al 15. Si vas a desarrollar, empieza por el 17 y consulta la referencia.

- [01 · De la estantería a la página](#tema-1)
- [02 · Lo visible y lo disponible](#tema-2)
- [03 · Importar archivos y carpetas](#tema-3)
- [04 · Fichas, favoritos y colecciones](#tema-4)
- [05 · EPUB por capítulos](#tema-5)
- [06 · PDF y páginas escaneadas](#tema-6)
- [07 · Página, tiempo y cierre](#tema-7)
- [08 · Manga y audiolibros](#tema-8)
- [09 · Del subrayado al cuaderno](#tema-9)
- [10 · Buscar y estudiar](#tema-10)
- [11 · Dónde vive cada dato](#tema-11)
- [12 · Original, copia y recuperación](#tema-12)
- [13 · Copias y restauración](#tema-13)
- [14 · Dos equipos y un NAS](#tema-14)
- [15 · Descubre y la cola](#tema-15)
- [16 · Conexiones y privacidad](#tema-16)
- [17 · Capas del sistema](#tema-17)
- [18 · Arranque de la aplicación](#tema-18)
- [19 · Relaciones de la biblioteca](#tema-19)
- [20 · Rendimiento y segundo plano](#tema-20)
- [21 · Del código al ejecutable](#tema-21)
- [22 · Diagnosticar sin perder datos](#tema-22)

<a id="tema-1"></a>

## 01 · De la estantería a la página

**Uso diario** · ¿Qué ocurre cuando abro un libro y vuelvo mañana?

```mermaid
flowchart LR
  A["Biblioteca<br/>Elige una ficha"]
  B["Abrir<br/>Identifica el formato"]
  C["Leer<br/>Página o capítulo"]
  D["Reanudar<br/>Recupera el punto"]
  E["Volver<br/>Vuelve a la vista"]
  F["Avanzar<br/>Guarda el progreso"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

Prueba con un EPUB corto. Usa + en Biblioteca, elige el archivo, abre la portada y avanza un capítulo. Vuelve con Esc y abre el mismo libro desde Inicio. Si estaba en curso, lo encontrarás en Continuar leyendo.

La ficha identifica el libro. El archivo contiene la obra. La posición y las notas pertenecen al perfil. Esta separación explica por qué un libro puede seguir apareciendo aunque el NAS esté desconectado.

> Si la ficha aparece pero falla al abrirla, comprueba primero el archivo o la copia sin conexión. Conserva la ficha hasta recuperar la ruta.

Código · [Bookshelf.svelte](../src/Bookshelf.svelte) · [App.svelte](../src/App.svelte) · [main.rs](../src-tauri/src/main.rs)

<a id="tema-2"></a>

## 02 · Lo visible y lo disponible

**Uso diario** · ¿Cómo dejo únicamente las funciones que utilizo?

```mermaid
flowchart LR
  A["Barra lateral<br/>Accesos visibles"]
  B["Más módulos<br/>Todas las secciones"]
  C["Sección elegida<br/>Abre la herramienta"]
  D["Editor de barra<br/>Orden y visibilidad"]
  E["Inicio<br/>Tarjetas visibles"]
  F["Editor de Inicio<br/>Orden y selección"]
  D --> A
  A --> B
  B --> C
  F --> E
```

Para un inicio sencillo elige Minimalista en Inicio → Personalizar. Después haz clic derecho sobre la barra, entra en Personalizar barra lateral y elige Lector. Los ajustes se guardan por separado. Inicio y Biblioteca permanecen en la barra.

Para recuperar Cuaderno, pulsa Ctrl + K y escribe su nombre. También puedes abrirlo desde Más módulos sin anclarlo. Si ocultaste toda la barra, pulsa F6 o acerca el puntero al borde izquierdo.

> Ocultar un acceso cambia la navegación. En la v1.2.5 no existe un interruptor general que desactive todos los procesos de un módulo. Ese gestor pertenece al plan futuro.

Código · [sidebar.ts](../src/sidebar.ts) · [homeLayout.ts](../src/homeLayout.ts) · [ModuleOrder.svelte](../src/ModuleOrder.svelte) · [Bookshelf.svelte](../src/Bookshelf.svelte) · [Home.svelte](../src/Home.svelte)

<a id="tema-3"></a>

## 03 · Importar archivos y carpetas

**Uso diario** · ¿Qué cambia en el disco cuando añado una carpeta?

```mermaid
flowchart LR
  A["Botón +<br/>Libros o carpeta"]
  B["Selector de Windows<br/>Elige las rutas"]
  C["Exploración<br/>Filtra candidatos"]
  D["Biblioteca<br/>Recarga las fichas"]
  E["Confirmación<br/>Transacción SQLite"]
  F["Informe<br/>Altas y omisiones"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

ImportButton inicia la acción. El comando import_books abre el selector y envía progreso por un canal de Tauri. Un trabajo fuera de la interfaz explora las rutas. La escritura de los títulos aceptados se agrupa en una transacción.

Al importar un libro local, el catálogo conserva la ruta del original. Para llevarte un libro del NAS, guarda una copia sin conexión desde su ficha. Para que los archivos nuevos aparezcan en revisiones posteriores, configura la carpeta supervisada.

> Cancelar el selector devuelve una selección vacía. Si faltan títulos, revisa el formato y las omisiones del informe antes de repetir la importación.

Código · [ImportButton.svelte](../src/ImportButton.svelte) · [Bookshelf.svelte](../src/Bookshelf.svelte) · [organize.rs](../src-tauri/src/organize.rs) · [exchange.rs](../src-tauri/src/exchange.rs)

<a id="tema-4"></a>

## 04 · Fichas, favoritos y colecciones

**Uso diario** · ¿Cómo organizo un libro sin duplicar su archivo?

```mermaid
flowchart LR
  A["Un libro<br/>Una identidad local"]
  B["Ficha<br/>Datos y portada"]
  C["Colección manual<br/>Nombre en la ficha"]
  D["Favorito<br/>Indicador en books"]
  E["Regla automática<br/>Criterios de selección"]
  F["Vista inteligente<br/>Resultados calculados"]
  A --> B
  A --> D
  B --> C
  B --> E
  E --> F
```

Una ficha puede pertenecer a varias colecciones. Marcar el corazón cambia el indicador fav. Editar autor, saga, valoración o colecciones modifica los datos de la ficha. Las reglas inteligentes evalúan criterios sobre el catálogo.

Ejemplo. Añade una novela a Pendientes y Viajes. Al eliminar Viajes desde su menú contextual se retira esa asociación. La novela sigue en Pendientes y el archivo permanece en su lugar.

> Quitar un libro de la biblioteca es otra operación. El comando forget retira la copia sin conexión y borra la fila del libro con sus datos dependientes. Haz una copia antes de eliminar fichas con notas.

Código · [BookSheet.svelte](../src/BookSheet.svelte) · [SmartLibrary.svelte](../src/SmartLibrary.svelte) · [smart.ts](../src/smart.ts) · [organize.rs](../src-tauri/src/organize.rs) · [main.rs](../src-tauri/src/main.rs)

<a id="tema-5"></a>

## 05 · EPUB por capítulos

**Lectores** · ¿Por qué cambia la paginación cuando ajusto la fuente?

```mermaid
flowchart LR
  A["Abrir EPUB<br/>Tamaño y versión"]
  B["Archivo ZIP<br/>Entradas por rangos"]
  C["Estructura<br/>Orden de capítulos"]
  D["Posición<br/>Capítulo y fracción"]
  E["Composición<br/>Una, dos o continua"]
  F["Contenido<br/>Texto e imágenes"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

El lector consulta book_range y abre el contenedor con zip.js. Interpreta el índice de lectura del EPUB y solicita las entradas necesarias. La interfaz calcula la distribución según el espacio, la tipografía y los márgenes.

Un mismo párrafo puede ocupar distintas páginas en dos pantallas. Yachay combina el capítulo con una referencia de posición interna. El punto proporcional compartido entre equipos es aproximado.

> Si un archivo se reemplaza durante la lectura, vuelve a abrirlo. El lector comprueba la versión de los bloques. También impone límites al número de entradas y al tamaño descomprimido.

Código · [epubArchive.ts](../src/epubArchive.ts) · [epub.ts](../src/epub.ts) · [App.svelte](../src/App.svelte) · [nas.rs](../src-tauri/src/nas.rs) · [sync.rs](../src-tauri/src/sync.rs)

<a id="tema-6"></a>

## 06 · PDF y páginas escaneadas

**Lectores** · ¿Por qué dos archivos de tamaño parecido se sienten distintos?

```mermaid
flowchart LR
  A["Abrir PDF<br/>Consulta longitud"]
  B["Hasta 256 KiB<br/>Una transferencia"]
  C["PDF.js<br/>Interpreta el PDF"]
  D["Más de 256 KiB<br/>Rangos de datos"]
  E["Transporte<br/>Entrega los bloques"]
  F["Página visible<br/>Lienzo y texto"]
  A --> B
  B --> C
  A --> D
  D --> E
  E --> C
  C --> F
```

Para archivos pequeños, read_book devuelve los bytes completos. En los grandes, PDFDataRangeTransport solicita bloques mediante book_range. Ambas rutas utilizan PDF.js. Si el documento cambia durante la lectura, vuelve a abrirlo para iniciar una sesión con la versión actual.

La página se dibuja en un lienzo. Si el documento incluye texto, la capa de texto permite seleccionar y buscar. Una página escaneada puede ser solo una imagen. El reconocimiento óptico permite obtener texto según la herramienta utilizada.

> La resolución de los mapas de bits aumenta con el zoom. Si un escaneo va lento, reduce el zoom, prueba una sola página y compara el mismo archivo desde una copia local.

Código · [pdfRuntime.ts](../src/pdfRuntime.ts) · [App.svelte](../src/App.svelte) · [reading.ts](../src/reading.ts) · [performance.ts](../src/performance.ts) · [nas.rs](../src-tauri/src/nas.rs)

<a id="tema-7"></a>

## 07 · Página, tiempo y cierre

**Lectores** · ¿Dónde se guarda cada parte del progreso?

```mermaid
flowchart LR
  A["Avance<br/>display y update"]
  B["Libro<br/>pos y total"]
  C["Reapertura<br/>Posición guardada"]
  D["Sesión activa<br/>reading_time"]
  E["Tiempo<br/>reading y activity"]
  F["Historial<br/>Duración por día"]
  A --> B
  B --> C
  D --> E
  E --> F
```

El comando update escribe posición, total y favorito. La tabla positions registra cuándo cambia el progreso. El desplazamiento local se guarda en WebView2. Con el perfil ampliado, epub_spot añade una fracción dentro del capítulo EPUB. El historial se calcula con registros de tiempo separados.

Al cerrar, el lector recuerda la posición, contabiliza el tiempo y libera los recursos de lectura. Cuando hay un estado de retorno, recupera la vista de biblioteca, la selección y el desplazamiento.

> La página y el tiempo responden a preguntas distintas. Cambiar de página no equivale a leer durante un minuto. Para probar una restauración, verifica los dos datos.

Código · [App.svelte](../src/App.svelte) · [History.svelte](../src/History.svelte) · [Stats.svelte](../src/Stats.svelte) · [main.rs](../src-tauri/src/main.rs) · [sync.rs](../src-tauri/src/sync.rs)

<a id="tema-8"></a>

## 08 · Manga y audiolibros

**Lectores** · ¿Qué recorrido usa cada formato especializado?

```mermaid
flowchart LR
  A["Cómic<br/>CBZ, CBR, CB7, CBT"]
  B["manga_read<br/>Imágenes por página"]
  C["MangaReader<br/>Orden y avance"]
  D["Archivo de audio<br/>add_audio"]
  E["folioaudio<br/>Entrega de audio"]
  F["AudioShelf<br/>Posición y duración"]
  A --> B
  B --> C
  D --> E
  E --> F
```

La rama superior usa el lector de imágenes. MangaShelf organiza el acceso. MangaReader pide páginas a Rust y permite cambiar el sentido de lectura y la disposición. También hay una acción para importar una carpeta de imágenes.

En la rama inferior, audio_list recupera las pistas. El protocolo interno folioaudio sirve contenido al reproductor. audio_save registra el punto de escucha. Los audiolibros tienen su propia tabla.

> Leer en voz alta usa el comando speech y las voces disponibles en Windows. Esa función sintetiza texto y es independiente de la reproducción de un archivo grabado.

Código · [MangaReader.svelte](../src/MangaReader.svelte) · [AudioShelf.svelte](../src/AudioShelf.svelte) · [manga.rs](../src-tauri/src/manga.rs) · [audio.rs](../src-tauri/src/audio.rs) · [voice.rs](../src-tauri/src/voice.rs)

<a id="tema-9"></a>

## 09 · Del subrayado al cuaderno

**Lectores** · ¿Cómo regreso a un fragmento o lo llevo a Obsidian?

```mermaid
flowchart LR
  A["Selección<br/>Pasaje del lector"]
  B["Anotación<br/>Comando mark"]
  C["Almacenamiento<br/>Libro y uid"]
  D["Exportar<br/>Markdown y notas"]
  E["Cuaderno<br/>Buscar y relacionar"]
  F["Recuperar<br/>marks o notebook"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

El lector guarda la anotación con una identidad dentro del libro. La tabla marks combina book_id y uid. El cuerpo conserva los datos de la marca. El Cuaderno reúne los registros de varias obras y permite localizar o vincular pasajes.

Selecciona una anotación para volver al libro. Al abrir el pasaje, App recupera el documento y busca la posición indicada. El gráfico representa relaciones entre registros disponibles.

> Una exportación crea archivos para consultar fuera de Yachay. Editar esos archivos en Obsidian no actualiza automáticamente la base de Yachay. Conserva una copia de la biblioteca para poder restaurarla.

Código · [App.svelte](../src/App.svelte) · [Notebook.svelte](../src/Notebook.svelte) · [Graph.svelte](../src/Graph.svelte) · [knowledge.ts](../src/knowledge.ts) · [main.rs](../src-tauri/src/main.rs)

<a id="tema-10"></a>

## 10 · Buscar y estudiar

**Lectores** · ¿Qué funciones necesitan preparar un índice o un modelo?

```mermaid
flowchart LR
  A["Búsqueda normal<br/>Títulos o texto"]
  B["Resultados<br/>Coincidencias"]
  C["Abrir<br/>Libro o pasaje"]
  D["Índice opcional<br/>Texto y vectores"]
  E["Similitud<br/>Fragmentos cercanos"]
  F["Estudio<br/>Referencias y consulta"]
  A --> B
  B --> C
  D --> E
  E --> F
  E --> B
```

Para buscar un título o una sección basta el buscador lateral. La búsqueda dentro del libro recorre el contenido del documento. La ruta semántica calcula representaciones numéricas de fragmentos y recupera los que se parecen a una consulta.

El índice opcional se guarda en Folio-Indices dentro del destino elegido. index_scan revisa el estado e index_store guarda fragmentos por libro. El traductor y los vectores usan un trabajador separado. El motor de conversación local se invoca con local_ai.

> Puedes leer sin instalar modelos. Si falta una referencia comprueba el texto disponible, el estado del índice y el modelo necesario. Contrasta cualquier resumen con el pasaje original.

Código · [fulltext.ts](../src/fulltext.ts) · [intelligence.ts](../src/intelligence.ts) · [inference.worker.ts](../src/inference.worker.ts) · [fulltext.rs](../src-tauri/src/fulltext.rs) · [intelligence.rs](../src-tauri/src/intelligence.rs)

<a id="tema-11"></a>

## 11 · Dónde vive cada dato

**Datos y red** · ¿Qué archivos debo conservar al cambiar de equipo?

```mermaid
flowchart LR
  A["Equipo<br/>Directorio de datos"]
  B["Perfil activo<br/>Base SQLite"]
  C["Catálogo<br/>Libros y notas"]
  D["WebView2<br/>Preferencias visuales"]
  E["Rutas de libros<br/>Disco o NAS"]
  F["Originales<br/>EPUB, PDF y cómics"]
  A --> B
  B --> C
  A --> D
  B --> E
  E --> F
```

En la instalación normal, la raíz del perfil está en %LOCALAPPDATA%\app.gian.folio. Si junto al ejecutable existe portable.flag, Yachay utiliza la carpeta Datos de esa instalación. Principal usa biblioteca.sqlite. Los demás perfiles usan perfiles/p-Nombre.sqlite.

preferencias.sqlite guarda opciones por perfil. WebView2 conserva, entre otros, el tema y los diseños de Inicio y barra. El directorio de WebView2 es específico para perfiles secundarios y para el modo portátil. Las rutas pueden apuntar a otra unidad.

> Antes de cambiar de equipo, crea una copia desde Mi perfil y conserva los originales. Si usas el portátil, conserva la carpeta completa. Comprueba también si los libros residen fuera de esa carpeta.

Código · [profiles.rs](../src-tauri/src/profiles.rs) · [main.rs](../src-tauri/src/main.rs) · [workspace.ts](../src/workspace.ts) · [sidebar.ts](../src/sidebar.ts) · [homeLayout.ts](../src/homeLayout.ts)

<a id="tema-12"></a>

## 12 · Original, copia y recuperación

**Datos y red** · ¿Puedo leer un libro si desconecto el NAS?

```mermaid
flowchart LR
  A["Ficha<br/>Identificador local"]
  B["¿Hay copia?<br/>Comprueba .offline"]
  C["Sí<br/>Usa la copia"]
  D["Si falla<br/>Revisar o vincular"]
  E["Sin copia<br/>Abrir el original"]
  F["Con acceso<br/>Leer desde la ruta"]
  A --> B
  B --> C
  B --> E
  E --> D
  E --> F
```

Al abrir un libro, Yachay busca primero la copia sin conexión del perfil. Para Principal, la ruta se deriva como biblioteca.offline/ID.book. Si Yachay no puede abrir la copia, intenta acceder al original por la ruta de la ficha. Una copia existente requiere actualización explícita.

Antes de viajar, ejecuta Yachay desde el disco local, guarda el libro sin conexión y pruébalo sin acceso al NAS. Si ejecutas el portátil desde el NAS, los datos portátiles también pueden depender de la red.

> Si moviste el original, usa Revisar biblioteca o vuelve a vincularlo. Una huella conocida y una coincidencia única permiten reconocer un archivo reubicado. Evita borrar la ficha para resolver un cambio de ruta.

Código · [nas.rs](../src-tauri/src/nas.rs) · [Storage.svelte](../src/Storage.svelte) · [exchange.rs](../src-tauri/src/exchange.rs) · [cache.ts](../src/cache.ts)

<a id="tema-13"></a>

## 13 · Copias y restauración

**Datos y red** · ¿Cómo compruebo que mi copia sirve?

```mermaid
flowchart LR
  A["Perfil de origen<br/>Mi perfil"]
  B["Crear copia<br/>Base de biblioteca"]
  C["Archivo guardado<br/>Conservar aparte"]
  D["Comprobación<br/>Abrir libros y notas"]
  E["Perfil nuevo<br/>Importar las tablas"]
  F["Restaurar<br/>Validar la copia"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

Usa Crear copia de seguridad y anota qué perfil y fecha contiene. Guárdala junto a una copia independiente de tus originales. Para restaurar, selecciona una copia de confianza y da un nombre nuevo al perfil.

La restauración abre la copia en modo de lectura, comprueba su integridad y transfiere estas tablas si están presentes. Son books, details, marks, shelves, reading, activity y positions. Verifica una nota conocida, un favorito y el avance de un libro.

> Una copia de SQLite no incluye los archivos de los libros, los modelos, los ajustes locales de WebView2 ni las copias sin conexión. Conserva el perfil anterior hasta validar la restauración.

Código · [profiles.rs](../src-tauri/src/profiles.rs) · [main.rs](../src-tauri/src/main.rs) · [Dashboard.svelte](../src/Dashboard.svelte) · [Workspace.svelte](../src/Workspace.svelte)

<a id="tema-14"></a>

## 14 · Dos equipos y un NAS

**Datos y red** · ¿Cómo pasa mi avance del equipo A al B?

```mermaid
flowchart LR
  A["Equipo A<br/>Perfil y originales"]
  B["Intercambio básico<br/>.folio-v1"]
  C["Equipo B<br/>Recibe el progreso"]
  D["Datos ampliados<br/>Notas y preferencias"]
  E["Intercambio extra<br/>.folio-v2"]
  F["Combinación<br/>Por elemento"]
  A --> B
  B --> C
  A --> D
  D --> E
  E --> F
  F --> C
```

Importa los mismos archivos en ambos equipos con el mismo nombre de perfil. Elige la misma carpeta privada del NAS. El modo básico intercambia el avance por página o capítulo. Actualiza en A y espera a que termine antes de actualizar en B.

La opción ampliada añade documentos JSON por dispositivo y perfil. Combina notas independientes, valoraciones, colecciones y preferencias compatibles. En la primera conexión prevalecen los datos compartidos. Después cuenta la detección más reciente, con desempate por dispositivo.

> Los originales y portadas se gestionan aparte. Los JSON no están cifrados. Las eliminaciones también pueden propagarse. Conserva respaldos y comprueba los relojes de los equipos.

Código · [workspace.ts](../src/workspace.ts) · [sync.ts](../src/sync.ts) · [exchange.rs](../src-tauri/src/exchange.rs) · [sync.rs](../src-tauri/src/sync.rs)

<a id="tema-15"></a>

## 15 · Descubre y la cola

**Datos y red** · ¿Qué pasa entre elegir un título y verlo en Biblioteca?

```mermaid
flowchart LR
  A["Catálogo o enlace<br/>Seleccionar recurso"]
  B["Cola<br/>Espera o pausa"]
  C["Transferencia<br/>Progreso por canal"]
  D["Biblioteca<br/>Ficha y destino"]
  E["Validación<br/>Formato y archivo"]
  F["Recuperación<br/>Parcial o reintento"]
  A --> B
  B --> C
  C --> E
  C --> F
  E --> D
```

Descubre consulta una fuente o recibe un enlace HTTPS. El gestor mantiene la cola y el historial en WebView2. Los comandos web_catalog y web_import separan la consulta de catálogo de la transferencia. Una descarga válida se registra en la biblioteca.

El destino predeterminado se deriva de la base del perfil, por ejemplo biblioteca.descargas. Puedes elegir una carpeta local o del NAS y organizarla por autor y saga. Cambiar el destino afecta a descargas nuevas.

> Pausar la cola deja terminar el archivo activo. Los fallos temporales admiten hasta dos reintentos automáticos. La reanudación depende del servidor y de los datos guardados. No borres parciales que quieras recuperar.

Código · [Discover.svelte](../src/Discover.svelte) · [downloads.svelte.ts](../src/downloads.svelte.ts) · [download.rs](../src-tauri/src/download.rs) · [resume.rs](../src-tauri/src/resume.rs) · [download_storage.rs](../src-tauri/src/download_storage.rs)

<a id="tema-16"></a>

## 16 · Conexiones y privacidad

**Datos y red** · ¿Cuándo necesita Yachay salir del equipo?

```mermaid
flowchart LR
  A["Ficha elegida<br/>Buscar metadatos"]
  B["Open Library<br/>ISBN o título y autor"]
  C["Respuesta<br/>Ficha y portada"]
  D["Descubre<br/>Consulta o URL"]
  E["Fuente elegida<br/>Catálogo o archivo"]
  F["Descarga<br/>Destino configurado"]
  A --> B
  B --> C
  D --> E
  E --> F
```

El lector puede abrir archivos locales sin consultar catálogos. Buscar metadatos en Open Library realiza una petición con el ISBN o con título y autor. Obtener la imagen implica consultar el servicio de portadas por identificador.

Las búsquedas de Descubre se envían a las fuentes consultadas. Una búsqueda conjunta puede contactar varias. Otras conexiones independientes son la consulta de etiquetas de GitHub y la descarga de recursos de modelos desde los destinos declarados.

> Si quieres probar el funcionamiento local, usa un original guardado en el equipo y desactiva las consultas automáticas de actualizaciones. Revisa también las carpetas supervisadas y la sincronización de red.

Código · [OpenLibrary.svelte](../src/OpenLibrary.svelte) · [online.rs](../src-tauri/src/online.rs) · [download.rs](../src-tauri/src/download.rs) · [updates.rs](../src-tauri/src/updates.rs) · [modules.rs](../src-tauri/src/modules.rs)

<a id="tema-17"></a>

## 17 · Capas del sistema

**Arquitectura** · ¿Qué responsabilidad tiene cada tecnología?

```mermaid
flowchart LR
  A["Persona<br/>Teclado y ratón"]
  B["WebView2<br/>Svelte y TypeScript"]
  C["Puente Tauri<br/>invoke y canales"]
  D["SQLite<br/>Datos del perfil"]
  E["Rust<br/>Comandos nativos"]
  F["Sistema<br/>Archivos y red"]
  A --> B
  B --> C
  C --> E
  E --> D
  E --> F
```

Yachay es una aplicación de escritorio para Windows. La interfaz de Svelte vive en WebView2. TypeScript coordina la presentación, los lectores y el estado temporal. Algunos trabajos, como PDF.js o la inferencia, se ejecutan en trabajadores.

Tauri conecta la interfaz con funciones registradas en Rust. Una invocación devuelve un resultado o un error. En tareas largas, un canal también puede enviar avances. El proceso nativo gestiona las rutas, SQLite y los servicios del sistema.

> Para seguir una acción, localiza primero el controlador de la pantalla y el nombre enviado a invoke. El catálogo técnico de este atlas identifica el archivo y la función Rust que lo atienden.

Código · [main.ts](../src/main.ts) · [App.svelte](../src/App.svelte) · [Bookshelf.svelte](../src/Bookshelf.svelte) · [main.rs](../src-tauri/src/main.rs)

<a id="tema-18"></a>

## 18 · Arranque de la aplicación

**Arquitectura** · ¿Qué se inicializa antes de ver la biblioteca?

```mermaid
flowchart LR
  A["Proceso nativo<br/>main.rs"]
  B["Perfil y conexión<br/>Home e initialize"]
  C["Ventana<br/>WebView2"]
  D["Biblioteca<br/>Inicio o sección"]
  E["Estado inicial<br/>App y workspace"]
  F["Interfaz<br/>main.ts monta App"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

Tauri configura el protocolo de audio, resuelve el directorio del perfil y abre SQLite. initialize prepara el esquema. El proceso mantiene la conexión detrás de un Mutex, un mecanismo que regula el acceso compartido. Después crea la ventana.

main.ts prepara las actualizaciones y monta App. La interfaz solicita preferencias y catálogo. Bookshelf selecciona la sección inicial, construye la barra y permite volver a la vista anterior después de leer.

> Si falla el inicio, distingue un problema de ventana o WebView2 de un error al cargar la biblioteca. Conserva el mensaje y prueba Reintentar antes de intervenir en los archivos del perfil.

Código · [main.rs](../src-tauri/src/main.rs) · [profiles.rs](../src-tauri/src/profiles.rs) · [main.ts](../src/main.ts) · [App.svelte](../src/App.svelte) · [workspace.ts](../src/workspace.ts)

<a id="tema-19"></a>

## 19 · Relaciones de la biblioteca

**Arquitectura** · ¿Cómo se conectan las tablas principales?

```mermaid
flowchart LR
  A["details<br/>0 o 1 ficha"]
  B["books<br/>1 libro, clave id"]
  C["marks<br/>0 a muchas notas"]
  D["summaries<br/>Resumen de ficha"]
  E["reading<br/>0 o 1 acumulado"]
  F["activity<br/>0 a muchos días"]
  B --> A
  B --> C
  A --> D
  B --> E
  B --> F
```

Las flechas van desde el registro principal a sus dependientes. books.id enlaza con book_id. Una marca se identifica por libro y uid. Una fila de actividad se distingue por libro y día. En reading se acumulan segundos por título.

details.data contiene la ficha como JSON. La vista light_details sustituye una portada incluida por una referencia local. summaries guarda la forma ligera. load_cover permite consultar la portada por separado.

> El nombre de una colección vive en shelves. La pertenencia se guarda dentro de la ficha. No hay una tabla intermedia de pertenencias. Consulta el anexo para el resto del esquema y las claves.

Código · [main.rs](../src-tauri/src/main.rs) · [organize.rs](../src-tauri/src/organize.rs) · [profiles.rs](../src-tauri/src/profiles.rs) · [sync.rs](../src-tauri/src/sync.rs)

<a id="tema-20"></a>

## 20 · Rendimiento y segundo plano

**Arquitectura** · ¿Por qué minimizar no detiene todas las tareas?

```mermaid
flowchart LR
  A["Windows<br/>Minimizar"]
  B["Host nativo<br/>Oculta el compositor"]
  C["Evento<br/>Visibilidad"]
  D["Restaurar<br/>Recupera la vista"]
  E["Recursos<br/>Reduce trabajo"]
  F["Interfaz<br/>Segundo plano"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

La ventana nativa detecta la minimización y comunica el cambio a WebView2. visibility.ts combina los eventos del host con document.hidden. Cuando el entorno lo permite, el host solicita un objetivo de memoria más bajo.

Los presupuestos de memoria condicionan cachés, tareas simultáneas y precarga. El reproductor de audio y las transferencias pueden seguir activos. Para comparar consumos, mantén constantes el documento, el zoom y el tamaño de ventana.

> Usa Diagnóstico y compara reposo, lectura y minimización. Incluye los procesos WebView2. Los datos históricos de docs/lectura-1.2.2.csv pertenecen a otra versión y no son una medición de la v1.2.5.

Código · [visibility.ts](../src/visibility.ts) · [performance.ts](../src/performance.ts) · [Diagnostics.svelte](../src/Diagnostics.svelte) · [performance.rs](../src-tauri/src/performance.rs) · [main.rs](../src-tauri/src/main.rs)

<a id="tema-21"></a>

## 21 · Del código al ejecutable

**Arquitectura** · ¿Cómo compruebo un cambio antes de distribuirlo?

```mermaid
flowchart LR
  A["Fuentes<br/>Svelte y Rust"]
  B["Validación<br/>npm run check"]
  C["Interfaz<br/>npm run build"]
  D["Distribución<br/>ZIP opcional"]
  E["Producción<br/>cargo build --release"]
  F["Pruebas<br/>Edge y cargo test"]
  A --> B
  B --> C
  C --> F
  F --> E
  E --> D
```

En Windows, Compilar.ps1 prepara las dependencias si faltan, comprueba la interfaz, genera dist, ejecuta smoke.mjs y las pruebas Rust y crea el ejecutable de producción. El script valida su versión y copia WebView2Loader.dll.

Empaquetar.ps1 -SoloPortable crea el ZIP portable. GitHub conserva el código por etiquetas. El comprobador consulta versiones estables. Abrir una etiqueta o actualizar el código fuente no sustituye el ejecutable en uso.

> Genera dist antes de compilar Rust. Tauri incorpora esos archivos. Si se reconstruyen al mismo tiempo, la compilación puede fallar o incluir recursos anteriores. Comprueba siempre el binario resultante.

Código · [main.ts](../src/main.ts) · [main.rs](../src-tauri/src/main.rs) · [updates.ts](../src/updates.ts) · [updates.rs](../src-tauri/src/updates.rs)

<a id="tema-22"></a>

## 22 · Diagnosticar sin perder datos

**Arquitectura** · ¿Por dónde empiezo si algo falla?

```mermaid
flowchart LR
  A["Síntoma<br/>Anota acción y error"]
  B["Alcance<br/>Un libro o todos"]
  C["Solo un título<br/>Archivo y ruta"]
  D["Interfaz<br/>Perfil y ajustes"]
  E["Todos<br/>Entorno y datos"]
  F["Comparación<br/>Copia local"]
  A --> B
  B --> C
  C --> F
  B --> E
  E --> D
```

Para un solo libro, prueba el mismo archivo en local. Si abre, revisa conectividad y permisos del NAS. Si falla también en local, compara con otro documento del mismo formato. En un PDF escaneado, comprueba si existe una capa de texto.

Si afecta a todos, registra la versión y el perfil. Comprueba espacio libre, permisos de la carpeta y WebView2. Si faltan accesos prueba Más módulos o F6. Si la cola está detenida comprueba destino, pausa y mensaje del gestor.

> Antes de restaurar, crea una copia. Documenta los pasos, el resultado esperado y el observado. Usa archivos de prueba y oculta rutas privadas si compartes una captura.

Código · [recovery.ts](../src/recovery.ts) · [Storage.svelte](../src/Storage.svelte) · [Diagnostics.svelte](../src/Diagnostics.svelte) · [nas.rs](../src-tauri/src/nas.rs)
