# Yachay 1.2.5

Yachay es un lector de escritorio para Windows x64. Reúne libros, manga, audiolibros y notas en una biblioteca local. Puedes guardar los originales en tu equipo o en un NAS y sincronizar el progreso entre equipos.

[Guía de uso](GUIA.md) · [Historial de versiones](CHANGELOG.md) · [Hoja de ruta](ROADMAP.md) · [Código de v1.2.5](https://github.com/GianSSource/yachay-reader/tree/v1.2.5)

![Descubre con el buscador, ocho géneros y cinco autores](docs/descubre.png)

## Entender Yachay

Empieza por el [atlas de 22 diagramas](docs/ARQUITECTURA.md) o abre el [PDF ilustrado](docs/Yachay.pdf). Para buscar por tema sin conexión, descarga [atlas.html](docs/atlas.html) y abre el archivo en tu navegador.

| Si quieres… | Consulta |
|---|---|
| Usar el lector y organizar libros | [Guía de uso](GUIA.md) |
| Entender cómo se comunican los componentes | [Secuencias, estados y modelo de datos](docs/FLUJOS.md) |
| Encontrar un comando o una tabla | [Referencia técnica](docs/REFERENCIA.md) |
| Recuperar datos, compilar o hacer pruebas | [Guía de mantenimiento](docs/MANTENIMIENTO.md) |

## Qué cambia en 1.2.5

**Oscuro** y **AMOLED** usan negro puro como fondo. Se corrigió el destello de la paleta anterior al finalizar el fundido o el barrido.

En **Inicio → Personalizar** puedes elegir qué tarjetas aparecen y en qué orden. La distribución inicial sigue siendo Lector. Elige Minimalista para ver solo la lectura actual y los libros recientes, o añade Favoritos desde los módulos disponibles. [Cómo personalizar Inicio](GUIA.md#personalizar-inicio).

La barra lateral empieza con **Lector**. Haz clic derecho en la barra y elige **Personalizar barra lateral** para ordenar tus accesos, anclar colecciones o seleccionar otra distribución. **Más módulos** permite abrir las demás secciones sin añadirlas. [Guía de personalización](GUIA.md#barra-lateral).

El lector reutiliza los recuentos de capítulos EPUB, evita copias de bloques PDF y libera páginas vecinas al dejar de navegar. Al minimizar, WebView2 oculta la superficie de dibujo y el lector descarta cachés recuperables. [Comparar el consumo de RAM y CPU](GUIA.md#comparar-lectura-reposo-y-ventana-minimizada).

La compilación de producción incluye el lector, las anotaciones y el OCR. La traducción, la búsqueda semántica y Qwen son descargas independientes en **Configuración → Aplicación → Modelos locales**. Se comprueba la integridad de las descargas y la aplicación puede seguir abierta durante la instalación.

**Yachay Intelligence** permite preguntar por el libro abierto, resumir capítulos y explicar selecciones sin enviar el contenido a servicios externos. Los pasajes enlazan al lector. También puedes preparar tarjetas y explorar relaciones entre términos. [Preparación, privacidad y límites](GUIA.md#yachay-intelligence).

### Lectura progresiva

**Reader Optimization** abre los EPUB locales y del NAS en bloques de hasta 128 KiB. El lector calcula una primera estimación del tiempo restante con el índice del archivo y la afina al visitar capítulos. La lectura del contenedor ZIP usa [zip.js](ZIP-LICENSE.txt).

En PDF se limita la cantidad de páginas que se dibujan a la vez y se omite el trabajo de selección de texto en páginas sin palabras. En ambos formatos, la precarga sigue el sentido y el ritmo de la lectura.

### Diagnóstico

**Performance** añade un [panel de diagnóstico](GUIA.md#memoria-y-consumo-en-segundo-plano) en **Configuración → Aplicación**. Muestra la memoria de Yachay y WebView2, la CPU, la RAM disponible y la evolución de la memoria privada durante la sesión.

Los PDF grandes se abren por bloques. Si escasea la RAM, Yachay reduce la caché y solicita un objetivo de memoria menor a WebView2.

### Estabilidad

**Stability** reduce la memoria necesaria para guardar libros sin conexión. Si falla el acceso a una carpeta vigilada, el escaneo sigue con las demás y evita marcar como ausentes los libros de esa carpeta.

En Manga, puedes reintentar el paso de página que falló o volver a guardar el progreso sin salir del lector. F6 lleva el foco a la barra superior. El lector respeta la preferencia del sistema de reducir el movimiento al pasar de página.

### Descargas

En **Descubre → Descargas → Almacenamiento** puedes elegir una carpeta local o del NAS para cada perfil. Mantén todos los archivos juntos u organiza las nuevas descargas por autor o por autor y saga. Los libros existentes conservan sus rutas. El panel muestra el espacio libre y permite limpiar temporales antiguos con confirmación.

La cola reintenta dos veces los fallos transitorios de conexión y permite avanzar con otros libros mientras espera. [Cómo elegir el destino y recuperar descargas](GUIA.md#destino-y-almacenamiento).

### Buscar y descargar

En **Descubre → Conjunta** puedes consultar hasta cuatro fuentes a la vez. Elige Lectulandia, Gutenberg o tus catálogos OPDS guardados. Se admiten catálogos públicos OPDS 1.x en Atom y 2.0 en JSON. Puedes comparar ediciones, fijar fuentes favoritas y guardar títulos en **Mis deseos**.

**Para ti** recomienda títulos sin empezar de tu propia biblioteca cuando coinciden con los autores o categorías de tus favoritos y libros mejor valorados. Las recomendaciones se calculan en el equipo.

En **Descargas** puedes pausar un archivo, reanudarlo y activar o silenciar avisos dentro de la aplicación. Al reiniciar se recuperan la cola y las pausas de los enlaces estables. Si el servidor admite rangos y confirma la versión, se aprovechan los datos ya recibidos. Los enlaces marcados **Solo esta sesión** se descartan al salir.

También puedes pegar un **Enlace HTTPS** o seguir usando el acceso rápido en **Biblioteca → + → Desde la web**. [Comparar con 1.2.4](https://github.com/GianSSource/yachay-reader/compare/v1.2.4...v1.2.5).

## Funciones destacadas

- **Manga** agrupa los tomos por serie. Elige lectura japonesa, occidental o vertical, ajusta los márgenes y continúa con el tomo siguiente.
- **Biblioteca → + → Desde la web** permite buscar en Lectulandia o pegar un enlace HTTPS. Puedes cancelar la transferencia. Yachay comprueba el formato y detecta duplicados antes de importar.
- **Colecciones** permite eliminar una colección manual con la papelera o con el botón derecho. La confirmación muestra el nombre y el número de libros. Se conservan los archivos, las fichas y las anotaciones.

Desde Folio 1.0.0, Yachay incorpora el nuevo nombre e icono, seis paletas claras y oscuras, animaciones configurables y mejoras de memoria. [Ver los cambios desde v1.0.0](https://github.com/GianSSource/yachay-reader/compare/v1.0.0...v1.2.5).

![Yachay Manga con un tomo en curso y cuatro series de ejemplo](docs/manga.png)

## Empezar a leer

Necesitas Windows x64 con WebView2. Si ya usabas Folio, haz una copia de seguridad y ciérralo antes de abrir Yachay. Se mantienen el identificador de la aplicación y las rutas de datos para conservar la biblioteca.

1. Si dispones del paquete portátil, extrae todo el ZIP en una carpeta con permiso de escritura. Conserva `portable.flag`, `WebView2Loader.dll` y, si ya instalaste módulos, `models` junto a `Yachay.exe`. Si descargaste el ZIP de código de GitHub, sigue las [instrucciones de compilación](#compilar-en-windows).
2. En **Biblioteca → +** elige **Importar libros** o **Importar carpeta**. La importación local guarda referencias a los originales. Si están en el NAS, puedes elegir **Editar ficha → Guardar sin conexión** antes de desconectarte.
3. Abre una portada. Usa la rueda o las flechas en modo paginado y acerca el puntero a los bordes superior o inferior para mostrar las barras. Pulsa **Esc** para volver y **Ctrl + K** para buscar en la biblioteca.

| Contenido | Formatos | Funciones |
| --- | --- | --- |
| Libros | EPUB y PDF sin DRM | Una o dos páginas, desplazamiento, notas, voz y búsqueda |
| Manga y cómic | CBZ, CBR, CB7 y CBT | Series, panorámicas, doble página y tira vertical |
| Audiolibros | MP3, M4A, M4B, WAV, FLAC y OGG | Velocidad, temporizador y posición por perfil |

Los libros y tomos admiten hasta 256 MiB por archivo. La compatibilidad con archivos comprimidos y audio depende de Windows y WebView2. Consulta los [límites y controles de lectura](GUIA.md).

## Organizar y estudiar

**Biblioteca inteligente** permite crear reglas, revisar duplicados y editar varias fichas. **Cuaderno** reúne las notas y los subrayados, permite relacionarlos en un gráfico y exportarlos a Obsidian. Para buscar por significado en el contenido, prepara el índice desde **Cuaderno → Explorar**.

### Datos y conexiones

- Las fichas y el progreso se guardan en SQLite. La traducción y la búsqueda semántica se procesan en el equipo una vez instalados los modelos.
- La sincronización por NAS es opcional. El modo ampliado sincroniza también notas, colecciones, valoraciones y preferencias. Los archivos de sincronización y los índices contienen datos sin cifrar. Usa una carpeta privada y conserva copias independientes de la base de datos y los originales.
- Las consultas manuales de metadatos utilizan Open Library. Cada fuente OPDS recibe las consultas que haces en su catálogo. Gutenberg recibe las búsquedas y solicitudes de fichas, portadas y libros de su catálogo. Al consultar Lectulandia se envía la búsqueda o la ruta seleccionada al sitio. Las portadas se solicitan a su servidor de imágenes y la descarga puede usar una sesión temporal de AntUpload. Descarga solo obras que tengas permiso para obtener.
- **Configuración → Buscar actualizaciones** consulta las etiquetas estables de GitHub. La comprobación automática es opcional y los resultados se almacenan durante 24 horas. La aplicación no instala ejecutables automáticamente.

## Compilar en Windows

El proyecto usa Rust, Tauri y Svelte. El entorno de desarrollo utiliza PowerShell 7, Git, Node.js 26, Edge, Rust GNU x64 y WinLibs GCC en `%LOCALAPPDATA%\LectorBuild\mingw64\bin`. Desde la raíz del repositorio, con acceso a Internet, ejecuta lo siguiente.

```powershell
npm.cmd ci
node diccionario.mjs
.\Compilar.ps1
```

El script comprueba la interfaz, ejecuta pruebas y genera `Yachay-1.2.5.exe` y `WebView2Loader.dll`. Los modelos y el diccionario se preparan por separado porque están excluidos de Git. Para generar solo el ZIP ligero usa `.\Empaquetar.ps1 -SoloPortable`. El empaquetado opcional con `.\Empaquetar.ps1` escribe en `entregas\v1.2.5`.

Para actualizar una copia Git, cierra la aplicación y ejecuta `.\Actualizar.ps1 -SoloConsultar`. En una rama `main` limpia del repositorio oficial, usa `.\Actualizar.ps1` y vuelve a compilar. El script solo avanza a una versión posterior.

[Guía de uso, pruebas y créditos](GUIA.md) · [Cambios por versión](CHANGELOG.md) · [Trabajo previsto](ROADMAP.md)
