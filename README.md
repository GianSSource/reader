# Yachay 1.1.0

Lector de EPUB y PDF para Windows con Rust, Tauri y Svelte.

## Eliminar una colección

Selecciona una colección manual y pulsa la papelera junto al selector de vista, o haz clic derecho sobre su nombre. Al confirmar se elimina la colección y su asociación con las fichas, conservando los libros, las anotaciones y las demás colecciones. El cambio se transmite en la siguiente sincronización del perfil.

## Descargar desde la web

En **Biblioteca → + → Desde la web**, busca en Lectulandia y abre una ficha para elegir un formato. La consulta se envía al sitio al pulsar **Buscar**. Al elegir un formato de Lectulandia, Yachay puede conectar con AntUpload y conservar una sesión anónima temporal durante la descarga. No ejecuta scripts de esas páginas. Con **Enlace HTTPS** puedes pegar la URL pública de un archivo o una página con enlaces de descarga. Los enlaces detectados muestran el dominio de destino. Si la página necesita JavaScript, inicio de sesión o verificación, ábrela en el navegador e importa el archivo localmente.

Descarga solo obras que tengas permiso para obtener. Se admiten EPUB, PDF, CBZ, CBR, CB7 y CBT de hasta 256 MiB por archivo. Se usa curl de Windows con HTTPS por el puerto 443 e IPv4 pública. Yachay guarda el archivo en la carpeta `*.descargas` del perfil, comprueba duplicados por contenido y añade la ficha. Puedes cancelar la transferencia desde el panel.

Para probar el flujo sin consultar sitios externos, ejecuta `npm run build` y después `node web-import.test.mjs` con Edge instalado.

## Yachay Manga

En **Manga → +** importa CBZ, CBR, CB7 y CBT o selecciona **Imágenes a CBT** para crear un tomo local desde los JPG, PNG, WebP o AVIF de una carpeta. Esta opción toma únicamente archivos del primer nivel y crea una copia TAR sin compresión en la carpeta `*.manga` del perfil. Conserva los originales y no sobrescribe tomos del mismo nombre. Quitar una ficha no elimina el archivo. La importación normal de carpetas busca libros y tomos recursivamente.

El formato del lector se decide por extensión. PDF y EPUB conservan sus lectores habituales. Los tomos se agrupan por saga y volumen a partir de nombres como `Horizonte Tomo 02.cbz` o `Horizonte 03.cbz`. Desde **Editar ficha** puedes corregir la agrupación, el autor, la ilustración, los géneros y el estado de publicación. Las vistas Editorial, Portadas y Series comparten el mismo progreso.

El lector inicia en doble página, con la portada y las panorámicas por separado. La rueda hacia abajo avanza y la flecha izquierda avanza en lectura japonesa. Puedes cambiar de sentido, recortar márgenes blancos y activar Hoja 3D. El doble clic amplía la zona elegida en modo paginado. En Vertical la rueda desplaza la tira. Avanzar después de la última página abre el siguiente tomo disponible. Se guarda la página, sin el desplazamiento interno de una imagen vertical.

El lector usa `archiveint.dll` de Windows. Los métodos de compresión disponibles dependen del sistema. No admite archivos cifrados ni divididos en partes. Los tomos admiten hasta 256 MiB al importarse, con 5000 páginas como máximo y hasta 32 MiB por imagen descomprimida del archivo y 48 megapíxeles por página. Se cargan páginas bajo demanda. El modo paginado conserva las visibles y vecinas y descarta otras según un presupuesto estimado de 48 MiB. Los archivos sólidos pueden requerir más tiempo para saltar de página en el NAS. La indexación de texto completo se mantiene para EPUB y PDF.

Para probar la interfaz después de compilar, ejecuta `node manga.test.mjs`. Las pruebas usan ilustraciones simuladas y no modifican tu biblioteca. Para generar las capturas con portadas propias puedes indicar en `MANGA_ART` la ruta de una hoja de 1536 × 1024 con seis celdas de 512 × 512, cuatro portadas y dos páginas de lectura.

## Identidad y bienvenida

Yachay conserva el identificador interno de Folio, las preferencias y las rutas de sincronización e índices para mantener la compatibilidad con bibliotecas existentes.

Yachay utiliza Luna dorada Y1 Editorial en Windows, la barra lateral, la bienvenida y las actualizaciones. El original está en `assets/yachay-y1.png`. Ejecuta `node icon.mjs` en Windows con Edge para regenerar `public/yachay.png` y `src-tauri/icons/icon.ico` desde la misma imagen.

Al abrir Yachay por primera vez puedes ir a Inicio o importar libros o carpetas. Pulsa Escape para cerrar la bienvenida y vuelve a abrirla desde **Configuración → Ver bienvenida**.

## Paletas de lectura

En **Configuración → Lectura → Apariencia** o en **Tema** dentro del lector, elige Arrakis, Caladan, Cobre, Azafrán, Venecia o Pandora. Usa el sol o la luna de la barra lateral para alternar entre la versión clara y oscura de la misma paleta. También puedes hacerlo debajo de las muestras. La selección se conserva al reiniciar y se incluye en la sincronización opcional del perfil. Los PDF conservan sus colores originales con estas paletas.

## Actualizaciones desde GitHub

En **Configuración → Buscar actualizaciones**, Yachay compara su versión con las etiquetas estables `vX.Y.Z` de las primeras 100 etiquetas de [GianSSource/yachay-reader](https://github.com/GianSSource/yachay-reader). La consulta automática al iniciar es opcional. Los resultados válidos se guardan durante 24 horas. Se consulta la API pública de GitHub sin enviar libros, rutas ni datos del perfil. Puedes revisar una versión en GitHub o descargar su código fuente en ZIP.

Para actualizar una copia Git en Windows, cierra Yachay y abre PowerShell en el directorio del proyecto.

```powershell
.\Actualizar.ps1 -SoloConsultar
.\Actualizar.ps1
.\Compilar.ps1
```

El script busca la última etiqueta estable o la indicada con `-Version v1.0.0`. Requiere la rama `main` limpia y el origen HTTPS oficial. Solo avanza a una versión posterior incluida en la rama principal sin reescribir el historial. La compilación se ejecuta por separado. Yachay no instala ejecutables automáticamente.

## Estabilidad y accesibilidad en 0.9.9

- F6 alterna entre el menú lateral y la sección abierta. En el lector alterna entre la lectura y los controles. Mayús + F10 o la tecla de menú abren las acciones de un libro con el foco del teclado.
- Si falla el acceso al catálogo o a un libro, restablece la conexión y pulsa Reintentar. Los avisos se pueden cerrar. Las fichas con formato inválido se apartan de la indexación en segundo plano y los libros siguen visibles por su título original.
- El lector anuncia los cambios de página o capítulo. Los controles resaltan el foco y admiten contraste forzado y movimiento reducido.
- Yachay procesa hasta cuatro portadas visibles o próximas a la pantalla a la vez. La caché de cadenas reserva hasta 64 entradas y utiliza un presupuesto de 12 MiB. Los mapas de bits PDF se limitan a 6 megapíxeles por página, con un máximo de dos miniaturas en proceso. Estos límites no representan el consumo total de la aplicación.
- La búsqueda reutiliza el texto normalizado de las fichas. Los índices locales de SQLite ayudan a ordenar la biblioteca y el historial. El registro periódico del tiempo de lectura ya no vuelve a consultar la lista completa.

### Pruebas de estabilidad

Con las dependencias instaladas, ejecuta en orden `npm run check`, `npm run build`, `node preview-gallery.mjs`, `node smoke.mjs` y `cargo test --locked --manifest-path src-tauri/Cargo.toml`. Las pruebas de interfaz usan datos simulados en Edge. Para validar una instalación real conviene comprobar con dos equipos la desconexión física del NAS y medir el consumo de WebView2 en sesiones prolongadas con documentos reales.

### Memoria y consumo en segundo plano

La interfaz carga los motores de EPUB y PDF cuando necesita abrir o catalogar ese formato. Las fuentes personalizadas se activan al abrir el primer EPUB y la voz de Windows se inicializa al solicitarla. Al ocultar la ventana se pausan las revisiones automáticas del NAS y la cola de fichas después del libro en curso. Al minimizar, Yachay solicita a WebView2 el nivel de memoria bajo si el motor instalado lo admite. La reproducción de audio sigue disponible.

La traducción y la búsqueda semántica comparten un único hilo de trabajo local. Al cambiar de modelo se libera el anterior. El hilo se cierra tras 90 segundos de inactividad o tras 10 segundos con la ventana oculta, una vez finalizado el trabajo en curso. La siguiente consulta puede tardar más por la recarga desde disco. La caché de vectores conserva hasta 2048 textos de hasta 2048 caracteres y se vacía al ocultar la ventana.

Para medir una sesión de Windows, identifica el ID del proceso de Yachay y ejecuta en PowerShell desde el directorio del proyecto. Sustituye 1234 por ese ID.

```powershell
Get-Process -Name 'Yachay*' | Select-Object Id, ProcessName
.\Medir-RAM.ps1 -AppId 1234 -Minutes 30 -Interval 15
```

El monitor imprime la ruta a un CSV temporal y termina cuando se cierra la app o vence el plazo. Registra únicamente métricas numéricas de Yachay y sus procesos WebView2 descendientes. Las columnas PrivateMiB indican memoria privada comprometida. WorkingMiB mide memoria residente e incluye páginas compartidas que pueden contarse varias veces. CpuSeconds refleja el tiempo de CPU acumulado por los procesos que siguen vivos en cada muestra.

Para comparar versiones, repite con la misma biblioteca, ventana y zoom. Deja un minuto en Inicio, lee PDF y EPUB durante diez minutos cada uno, vuelve a Inicio y minimiza cinco minutos. Compara intervalos estables y picos por separado. Los modelos, las imágenes escaneadas y el zoom pueden cambiar mucho los resultados. En las pruebas automáticas, `node preview-gallery.mjs --benchmark` mide el desplazamiento del catálogo simulado y `$env:CHECK_IDLE="1"` antes de `node smoke.mjs` comprueba el cierre del hilo de IA.

## Sincronización por NAS en 0.9.8

1. En cada equipo abre el mismo nombre de perfil e importa los mismos archivos. Las rutas pueden ser distintas. Comprueba que los relojes estén sincronizados.
2. En Configuración, dentro de Sincronización multidispositivo, elige la misma carpeta privada del NAS. Por defecto solo se intercambian las páginas o capítulos en .folio-v1.
3. Activa «Sincronizar también mi perfil» en los equipos que quieras vincular. La primera vez Yachay calcula las huellas de los archivos, incluidos los audiolibros, y puede tardar.
4. Vuelve a la biblioteca después de leer o escuchar. Pulsa «Actualizar ahora» y espera el resultado antes de cambiar de equipo. Repite la actualización en el segundo equipo. Yachay también revisa la carpeta al inicio y periódicamente desde la biblioteca.

El modo ampliado añade .folio-v2 con un JSON por dispositivo y perfil. Incluye anotaciones y citas, vínculos entre libros disponibles, valoraciones, colecciones manuales y reglas automáticas, punto de escucha, preferencias y estilos de lectura compatibles. El punto dentro del capítulo EPUB es proporcional y puede variar con el tamaño de pantalla. El PDF se reanuda por página. Las fuentes instaladas por el usuario, las voces locales, los archivos originales y las portadas no se copian.

Los JSON no están cifrados. Usa una carpeta privada de confianza. Desactivar la sincronización no borra los datos ya guardados en el NAS. La sincronización no reemplaza una copia de seguridad. Las eliminaciones de notas, valoraciones y pertenencias se propagan. En la primera conexión prevalecen los valores compartidos en caso de conflicto. Después, cada cambio se fecha al detectarse en una sincronización. Si dos equipos modifican el mismo elemento, prevalece la detección más reciente y en empate se usa el identificador del equipo. Las anotaciones independientes se combinan. El límite del archivo ampliado por dispositivo es de 32 MiB.

## Audiolibros y voz en 0.9.7

En Audiolibros pulsa Añadir audio para elegir uno o varios archivos MP3, M4A, M4B, WAV, FLAC u OGG sin protección. La reproducción depende de los códecs de WebView2. Cada archivo es una entrada independiente. El reproductor lee fragmentos de hasta 2 MiB desde la ruta original y necesita acceso al NAS si el archivo está allí.

El reproductor permite buscar, avanzar o retroceder 15 segundos, cambiar la velocidad entre 0,5× y 2× y programar una pausa. Al salir de la sección se detiene el audio. El progreso se guarda por perfil, separado de las estadísticas de lectura. Retirar un audiolibro borra su referencia y su progreso de escucha, conservando el archivo.

En un EPUB o PDF abre Voz, diccionario y OCR y despliega Voz y velocidad. Puedes probar las voces de Windows antes de leer una selección, página o capítulo. Los cambios se aplican al iniciar otra lectura en voz alta.

## Inicio y fichas en 0.9.6

Inicio reúne lecturas en curso, libros recientes, una cita del cuaderno y sugerencias locales por saga, autor y categoría. Las lecturas, favoritos y valoraciones de cuatro o cinco estrellas influyen en las sugerencias.

Haz clic derecho sobre un libro para consultar su ficha, leer, marcar como favorito, editar o retirar de la biblioteca. En las vistas de galería usa también el botón de información. En lista y cuadrícula pulsa el título. La ficha guarda tu valoración en el catálogo del perfil y permite quitarla. Biblioteca inteligente agrupa los libros con cuatro o cinco estrellas en Mejor valorados. El tiempo restante de la ficha es orientativo y se estima a partir del tiempo acumulado y la posición actual tras al menos dos páginas o capítulos y un minuto de lectura.

El objetivo diario empieza en 20 minutos y se ajusta desde Inicio o Estadísticas por perfil y equipo. La racha cuenta días consecutivos con actividad y se mantiene si ayer leíste y hoy aún no. El calendario muestra 26 semanas y compara los días con la meta actual.

## Biblioteca inteligente en 0.9.5

Abre Biblioteca inteligente en la barra lateral. En Automáticas puedes combinar formato, estado y un campo de la ficha. Las reglas se guardan por perfil en este equipo y se actualizan al cambiar el catálogo. Sagas ordena por volumen y Autores reúne los libros de cada autor por año usando los datos locales.

Duplicados muestra coincidencias por ISBN o por título y autor. Comparar archivos comprueba el contenido mediante SHA-256 solo entre archivos del mismo tamaño. La lectura de archivos del NAS puede tardar. No se elimina ningún libro.

En Edición múltiple selecciona libros, completa solo los campos que quieras sustituir y revisa el resumen antes de aplicar los cambios. La operación modifica las fichas del catálogo y conserva los archivos originales.

En Biblioteca, elige Cover Flow 3D en el selector de vistas. Usa la rueda, las flechas o una portada lateral para cambiar de libro y pulsa la portada central para leer.

## Lectura en 0.9.4

En Opciones de lectura, elige Hoja 3D para ver el pliegue con sombras al pasar de página. Se respeta la preferencia de movimiento reducido. Los efectos se configuran por formato.

En Papel, perfiles y modo inmersivo puedes guardar los ajustes actuales con un nombre, elegir una textura y calibrar el ritmo. El tiempo es aproximado. EPUB cuenta palabras localmente y estima la posición según la vista o el desplazamiento del capítulo. PDF utiliza 250 palabras por página. El ritmo inicial es de 220 palabras por minuto. Los perfiles se guardan localmente por usuario y formato.

El modo inmersivo utiliza pantalla completa con una línea de progreso opcional. Pulsa Esc para regresar.

## Preparar una copia del repositorio

Usa PowerShell 7, Node.js 26, Edge y Rust GNU x64 con WinLibs GCC en `%LOCALAPPDATA%\LectorBuild\mingw64\bin`. Los modelos, el diccionario y los archivos de lectura quedan fuera de Git. Para preparar los recursos y compilar desde una copia nueva, ejecuta estos comandos en la raíz del proyecto con acceso a Internet.

```powershell
npm.cmd ci
.\DescargarModelo.ps1
node diccionario.mjs
.\Compilar.ps1
```

Para generar el instalador y la versión portátil ejecuta `.\Empaquetar.ps1`. Las pruebas de red de conocimiento se ejecutan con `node --test network.test.mjs`.

## Índice de texto completo

En Cuaderno → Explorar → Índice de texto completo selecciona una carpeta privada del NAS. Los índices contienen texto legible y vectores sin cifrar. Cada perfil usa su propio subdirectorio en Folio-Indices. Cambiar la ubicación no mueve ni elimina los archivos anteriores.

Pulsa Actualizar índice para procesar capítulos EPUB y páginas PDF. El botón de actualización junto a un título permite indexar solo ese libro o forzar su reconstrucción. Los PDF sin capa de texto usan OCR por página en el idioma del lector. En EPUB se extrae el texto del libro, sin OCR de imágenes. Se aplican los límites del lector (archivos de hasta 256 MiB). Al detener el trabajo o salir de Explorar se conservan los libros completados. El libro en curso se procesa desde el inicio en la próxima pasada.

La actualización es manual e incremental por libro. Se comprueban ubicación, tamaño y fecha de modificación de la fuente utilizada por el lector, incluida la copia local si existe. Si la copia está desactualizada, actualízala antes de indexar. Si cambiaste el contenido manteniendo la misma fecha y tamaño, fuerza la reconstrucción. Para los PDF también se comprueba el idioma de OCR. Al buscar se omiten los índices desactualizados o con fuente inaccesible. La opción Solo texto completo limita la consulta a fragmentos indexados. Abrir pasaje lleva a la página o al capítulo y resalta el texto. Cuando no hay capa seleccionable se muestra el fragmento reconocido en la página.

Puedes borrar el índice de un libro, limpiar los de libros retirados o vaciar toda la caché del índice de este perfil. Las acciones requieren confirmación y no modifican los originales, las anotaciones ni las copias locales.

En Cuaderno → Explorar busca una idea en las fichas, notas y subrayados del perfil, o elige un libro para recibir recomendaciones de otros títulos de tu biblioteca. Mis anotaciones compara cada ficha con las notas y citas de otros libros. La primera búsqueda carga el modelo e indexa esos textos en memoria. Puedes cancelar el análisis. Los resultados dependen de las fichas y anotaciones disponibles. No se releen los archivos completos ni se envían consultas a Internet.

En Gráfico de libros activa Autores o Conceptos para explorar los temas extraídos automáticamente. Las etiquetas manuales se mantienen separadas. La extracción usa términos y expresiones destacados del catálogo y de las anotaciones. Es una aproximación editable mediante los textos de origen.

Modelo local de representaciones multilingües sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 (Apache 2.0), versión ONNX cuantizada Xenova, revisión 2c4055b12046f11709e9df2c122e59ffbdc2f900. Se distribuye sin cambios con su licencia en models/Xenova/paraphrase-multilingual-MiniLM-L12-v2.


Abre Cuaderno y pulsa Gráfico de libros para ver todos los libros con anotaciones del perfil. Arrastra los nodos o el fondo y usa la rueda o los controles de zoom. El color corresponde a la categoría. Las líneas continuas indican vínculos guardados. Las discontinuas conectan libros por #etiquetas compartidas en sus notas. Pulsa una etiqueta para consultar los pasajes. Si cambias la etiqueta, el gráfico se actualiza sin modificar tus vínculos.

En Sugerencias, Yachay compara localmente el vocabulario de notas y citas de distintos libros. Omite las etiquetas y palabras frecuentes. Muestra hasta 30 coincidencias destacadas con sus términos compartidos. El porcentaje mide similitud de vocabulario. Pulsa Vincular para guardar la relación en el cuaderno e incluirla en las exportaciones de Obsidian. Ocultar solo afecta la consulta actual.


En Cuaderno, pulsa Vincular y busca otra anotación por texto, título o autor. El vínculo se puede recorrer y quitar desde ambos extremos. El gráfico muestra las conexiones manuales entre libros del perfil. Selecciona un libro para explorar sus vecinos y ver los pasajes relacionados. Las conexiones dentro de un mismo libro se consultan en las tarjetas. Obsidian recibe enlaces entre las entradas incluidas en cada exportación.

En Cuaderno puedes buscar notas, subrayados y marcadores del perfil actual. Escribe #etiquetas en las notas para clasificarlas. Pulsa Abrir para volver al pasaje. Exportar a Obsidian guarda los resultados filtrados en una carpeta nueva dentro de la bóveda que elijas. Incluye un índice y un Markdown por libro. Es una copia puntual, sin sincronización.

En Opciones de lectura elige página individual, doble página o desplazamiento. En PDF la vista doble comienza en la página seleccionada y avanza de dos en dos. Ajusta la luz cálida y la animación desde el mismo panel. El paso animado respeta la preferencia del sistema de reducir movimiento.

El desplazamiento automático está disponible en EPUB vertical y PDF individual o continuo. Ajusta la velocidad antes o durante la lectura. Esc, la rueda, un clic en el texto o cambiar de ventana lo detienen. El desplazamiento no arranca al volver a abrir el libro.

En Tipografía puedes importar fuentes TTF, OTF, WOFF y WOFF2 de hasta 16 MiB para EPUB. Se guardan en el perfil local, fuera de las copias SQLite. Los márgenes son mínimos en lectura vertical y se combinan con el ancho máximo. En doble página se limitan para mantener legibles las columnas. El modo de enfoque oculta los controles de ventana. Usa Esc o el botón superior para volver.

Para leer sin NAS, instala o extrae Yachay en el equipo local. En Editar ficha pulsa Guardar sin conexión. La sección Sin conexión reúne las copias de este perfil. Yachay usa la copia primero y solo la renueva con Actualizar copia. Quitar copia local conserva el libro original y la ficha. Las copias ocupan espacio local, no están cifradas y no forman parte de la copia de seguridad. El modo portable guarda los datos junto al ejecutable.

En Configuración → Biblioteca y almacenamiento, Revisar biblioteca calcula huellas SHA-256 de los originales disponibles. Hazlo antes de reorganizar el NAS. La primera pasada requiere leer esos libros y puede tardar. Yachay reutiliza las huellas mientras el tamaño y la fecha de modificación no cambien. La revisión automática detecta archivos nuevos o reubicados en carpetas supervisadas, conserva el identificador de un original ausente con coincidencia única y omite duplicados. El informe permite comparar rutas y volver a vincular manualmente un original. No se eliminan ni se mueven archivos de la biblioteca en el NAS.

Las fichas se cargan sin las imágenes al iniciar. Las portadas se solicitan a SQLite cuando se aproximan a la zona visible y se reutilizan las 64 más recientes. La generación de fichas pendientes cede tiempo al lector y se reanuda al volver a la biblioteca.

La búsqueda ahora está en la barra lateral. Ctrl+K abre el buscador incluso si está contraída. El avatar abre Mi perfil para cambiar de lector, crear un perfil, restaurar una copia o guardar una copia de seguridad. El engranaje abre Configuración.

Pulsa el logotipo para alternar la barra de navegación y Ctrl+K para buscar. Colecciones se puede plegar. Al pie de la barra se encuentra el perfil activo.

La búsqueda está en la barra lateral. Los filtros de formato, estado, categoría y orden se alinean con el título y los botones de vista. En ventanas estrechas se muestran como iconos. Limpiar restablece la búsqueda y los filtros. En Configuración, selecciona un perfil y pulsa Cambiar o elige Nuevo perfil o Restaurar para crear una biblioteca independiente.

Configuración y Estadísticas usan tarjetas adaptables. La actividad semanal incluye hoy y los seis días anteriores. Los desplegables conservan la navegación por teclado.

En Editar ficha, pulsa Buscar en Open Library para consultar el ISBN o el título y el autor visibles. Las consultas son manuales y usan curl de Windows. La portada se solicita por identificador público a Open Library y puede servirse desde Internet Archive. Revisa la edición, aplica datos o portada al borrador y pulsa Guardar ficha para confirmar. Cancelar descarta los cambios. El año de primera publicación de una obra no sustituye al año de tu edición.

Al importar un libro, Yachay lee sus metadatos locales. Al actualizar, vuelve a revisar una vez las fichas antiguas y conserva los campos ya guardados. Los campos disponibles dependen de cada archivo. En Editar ficha puedes recuperar los datos o la portada original y revisar el borrador antes de guardar. El buscador incluye ISBN, editorial, año y saga. Usa el orden Saga y volumen para agrupar series. Las rutas y los datos de tus lecturas permanecen en tu equipo salvo los datos que elijas compartir mediante la sincronización opcional.

La galería y la estantería adaptan el fondo a los colores de la portada. La galería muestra un extracto de la sinopsis cuando hay espacio.

Windows x64 con WebView2. El instalador por usuario crea accesos directos en Inicio y el escritorio. Para quitarlo cierra Yachay y retira esos accesos y la carpeta %LOCALAPPDATA%\Programs\Yachay\1.0.0. La biblioteca permanece aparte. Para la edición portable extrae el ZIP completo en una carpeta local con permiso de escritura y conserva portable.flag. Datos contiene los perfiles y los datos de WebView2. Los libros se referencian por ruta absoluta.

En Configuración puedes crear perfiles o restaurar una copia SQLite con un nombre nuevo. Yachay se reinicia al cambiar de perfil. La biblioteca anterior queda en Principal. Las copias no incluyen libros, preferencias ni permisos de carpetas. Restaura solo copias de confianza.

Las carpetas supervisadas se revisan al iniciar, al volver del lector y cada minuto en la biblioteca. Solo se agregan archivos nuevos. Los archivos retirados desde Yachay se omiten hasta su importación manual. Los cambios de ubicación no actualizan rutas automáticamente.

Consulta la sección de sincronización por NAS al principio de este documento.

Personaliza los colores de fondo, texto y paneles en Configuración. La estantería y las páginas PDF conservan su diseño.

Para distribuir ejecuta Compilar.ps1 y después Empaquetar.ps1 con PowerShell 7. Los paquetes se guardan en entregas\v1.0.0.

## Uso general

Lector para Windows x64 con WebView2. Mantén WebView2Loader.dll y la carpeta models junto al ejecutable. Ejecuta Yachay.exe y pulsa **Importar libros**. Puedes elegir varios PDF y EPUB locales o en una unidad de red. La biblioteca guarda referencias. Mantén disponibles las rutas originales. Quitar un libro elimina también sus anotaciones y progreso, pero conserva el archivo original.

Las barras del lector se ocultan tras 2,8 segundos de inactividad. Mueve el ratón, toca la pantalla o pulsa Mayús para mostrarlas. Permanecen visibles al usar un panel o editar una anotación.

Usa las flechas izquierda y derecha para pasar de página o capítulo, Esc para volver y A− o A+ para ajustar la escala. El progreso refleja la página o capítulo abierto. El desplazamiento se guarda en píxeles y puede variar al cambiar la escala. La base SQLite queda en %LOCALAPPDATA%\app.gian.folio. El tema y el desplazamiento usan almacenamiento local de WebView2.

## Vistas de la biblioteca

Yachay abre la vista Galería en la primera ejecución de esta versión. El botón **Cambiar vista**, junto a **Importar**, muestra el icono de la vista actual. Ábrelo para elegir Galería, Estantería, Cuadrícula o Lista. También puedes usar las flechas, Entrar y Esc. La vista se guarda en este dispositivo. La barra lateral comienza compacta si no hay una preferencia anterior.

En Galería y Estantería usa las flechas, desliza en una pantalla táctil o selecciona un punto o lomo. Pulsa la portada central para abrir el libro. Los lomos se generan a partir del título, formato y portada de cada archivo. Conserva los filtros, la búsqueda y las opciones de edición en ambas vistas.

Las capturas de docs/v0.6.5 usan una biblioteca ficticia. Se regeneran tras compilar la interfaz con `node preview-gallery.mjs`.

## Importación

Pulsa el botón circular **+** junto a la búsqueda y elige **Importar libros** o **Importar carpeta**. Esc cierra el menú. La animación de libro muestra los archivos encontrados durante la exploración. El porcentaje se calcula por etapa una vez conocido el total. Tras guardar, las portadas se procesan en segundo plano y se muestra el avance junto al resumen de importación.

El indicador de carga compartido muestra 13 partículas en órbita y toma el color del texto del panel.

## Barra lateral de la versión 0.6.5

Pulsa la cabecera de Yachay para contraer la barra. Pulsa el icono del ratón para expandirla. El estado se conserva en el equipo. En modo compacto puedes pasar el cursor o usar Tab para consultar los nombres. El botón + abre el formulario para crear una colección.

## Novedades de la versión 0.6

- En **Configuración** puedes cambiar el tema, elegir una voz de Windows, ajustar la velocidad y seleccionar el idioma del OCR. Yachay usa voces de escritorio de Microsoft SAPI instaladas en este equipo.
- Abre **Voz, diccionario y OCR** en el lector para escuchar la página PDF o el capítulo EPUB. Puedes pausar, reanudar o detener la voz. Si seleccionas un fragmento, pulsa **Escuchar o consultar palabra**. La voz lee el fragmento completo y el diccionario busca su primera palabra.
- El diccionario funciona sin Internet y admite consultas en español. Para consultar otra palabra, escríbela y pulsa Intro. Conserva los acentos. Las entradas dependen de Wikcionario.
- En PDF, **Reconocer página (OCR)** analiza la imagen de la página actual con Tesseract en español o inglés. Revisa el texto reconocido, cópialo o escúchalo antes de cerrar el panel. El resultado es temporal. No se añade una capa de texto al PDF.
- **Historial** muestra los días de lectura desde la v0.6. Pulsa un día para filtrar los libros y vuelve a pulsarlo para ver el mes. El tiempo anterior sigue figurando en Estadísticas sin fechas asignadas.
- En **Configuración → Crear copia de seguridad**, selecciona una carpeta para crear una copia fechada y verificada de la base de datos SQLite. Incluye rutas, fichas, portadas, colecciones, progreso por página o capítulo, anotaciones, tiempos e historial. Conserva por separado los originales, que deben estar disponibles en las mismas rutas. Los ajustes de WebView2, el desplazamiento dentro de cada capítulo y los modelos quedan fuera de la copia. Para recuperar una copia manualmente, cierra todas las versiones de Yachay, conserva la base actual con otro nombre y copia el archivo de respaldo como %LOCALAPPDATA%\app.gian.folio\biblioteca.sqlite.

### Fuentes locales

Las definiciones proceden de los colaboradores de [Wikcionario en español](https://es.wiktionary.org/), extraídas por [Kaikki y Wiktextract](https://kaikki.org/eswiktionary/Espa%C3%B1ol/index.html). La selección y reorganización de definiciones se comparte bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Se normalizaron las claves y se conservaron hasta cinco acepciones por entrada. Consulta la página e historial de cada término en Wikcionario. El script `node diccionario.mjs` regenera los fragmentos de public/lexico si faltan y requiere descargar el conjunto de datos. La compilación prepara el OCR local con Tesseract.js y los datos de idioma de @tesseract.js-data.

## Lectura en la versión 0.5

- En **Opciones de lectura** selecciona desplazamiento vertical, una página o doble página para EPUB. Usa las flechas para cambiar de vista dentro del capítulo. El porcentaje general refleja capítulos. La distribución depende de la ventana y la fuente.
- En PDF usa **Desplazamiento continuo** o **Página individual**. El panel de miniaturas permite saltar de página. La vista individual encaja la página completa en la ventana. Gira la rueda hacia abajo sobre el PDF para avanzar y hacia arriba para retroceder. En vista doble se avanza por pares. Al ampliar, la rueda recorre primero la página y cambia de hoja al seguir girando en el borde. En lectura continua se mantiene el desplazamiento libre. Con **Ajustar al ancho** puedes leer de arriba abajo con la rueda o el panel táctil. A− y A+ cambian el zoom. **Ajustar a la página** vuelve a mostrar la hoja completa.
- **F11** alterna pantalla completa. El modo de lectura sin distracciones oculta los controles por separado. **Ctrl+B** crea un marcador. En **Opciones de lectura**, pulsa sobre un atajo e introduce otra combinación. Esc se reserva para salir.
- Selecciona hasta 500 caracteres de texto inglés y pulsa **Traducir inglés → español**. El modelo se carga desde el NAS al primer uso. El texto se procesa en el equipo. No hay envío a servicios externos. El modelo neuronal puede cometer errores.
- En **Anotaciones**, **Exportar Markdown** guarda las notas, marcadores y citas del libro en un archivo .md elegido por el usuario.

El traductor usa [Xenova/opus-mt-en-es](https://huggingface.co/Xenova/opus-mt-en-es), conversión ONNX cuantizada del modelo [Helsinki-NLP/opus-mt-en-es](https://huggingface.co/Helsinki-NLP/opus-mt-en-es), con Transformers.js y ONNX Runtime Web. Los archivos locales están en models/Xenova/opus-mt-en-es. Si faltan, ejecuta DescargarModelo.ps1 con acceso a Internet antes de probar o compilar.

## Biblioteca en la versión 0.4

- **Importar carpeta** recorre las subcarpetas. La biblioteca sigue vinculada a los originales, así que mantén las rutas disponibles. La importación compara archivos de igual tamaño por contenido, aunque tengan nombres diferentes. Omite rutas ya registradas y copias exactas disponibles. No elimina duplicados previos. Los archivos vacíos, demasiado grandes o inaccesibles y los puntos de reanálisis de Windows se omiten. La comprobación puede tardar en un NAS.
- **Nueva colección** crea una colección. Desde el lápiz de cada libro, elige una o más colecciones y escribe una categoría. Puedes editar título, autor y portada (PNG, JPG o WebP hasta 16 MB). Pulsa **Guardar ficha**. Solo cambia la información local de Yachay.
- Cambia entre cuadrícula y lista. Combina búsqueda, formato, estado y categoría. Ordena por lectura reciente, incorporación, título, autor o progreso. Llegar a la última página o capítulo no indica necesariamente que hayas terminado el libro.
- **Estadísticas** muestra libros abiertos, anotaciones y tiempo con el lector en primer plano. El tiempo empieza a registrarse en la v0.4, incluye pausas con la ventana activa y se guarda periódicamente y al volver a la biblioteca. No recupera tiempos anteriores. Al quitar un libro se eliminan sus estadísticas.

## Lectura en la versión 0.3

- Arrastra el ratón sobre el texto con los paneles cerrados. Elige Miel, Menta, Rosa o Cielo, escribe una nota opcional y pulsa **Guardar subrayado**.
- En **Anotaciones**, usa **Añadir marcador** para guardar la posición actual con una nota opcional. Pulsa un registro para volver, el lápiz para editar o la papelera para eliminarlo. Estos datos quedan en SQLite, fuera del documento.
- Pulsa **Ctrl+F** o la lupa del lector para buscar en el libro. Pulsa Intro y elige una coincidencia. Se muestran hasta 200. Los PDF escaneados sin texto necesitan OCR externo. La selección depende del orden de lectura del PDF. Si cambia el contenido del archivo, pueden dejar de coincidir las posiciones guardadas.
- La paleta del lector ofrece Claro, Papel, Sepia, Oscuro y AMOLED. AMOLED invierte el color de las páginas PDF, incluidas las imágenes.
- La biblioteca muestra el progreso bajo cada portada y permite retomar una lectura desde el acceso superior.

## Desarrollo

Ejecuta ./Compilar.ps1 desde PowerShell en este equipo. Requiere Node, Edge, Rust GNU x64 y WinLibs GCC 16.2.0 POSIX SEH UCRT x64 descomprimido en %LOCALAPPDATA%\LectorBuild. El script genera una compilación de desarrollo y copia el ejecutable al repositorio. El proyecto usa Tauri, Svelte, TypeScript, SQLite y PDF.js. Los archivos de prueba se generan en memoria con node smoke.mjs. La prueba usa Edge con una implementación simulada de los comandos de Tauri.

## Alcance

Solo documentos sin DRM de hasta 256 MiB. Se carga el archivo completo. EPUB admite XHTML básico con imágenes rasterizadas, sin estilos del editor, scripts ni enlaces interactivos. Límite de 200 MiB descomprimidos declarados y 32 MiB por entrada. Usa libros de confianza. PDF se muestra en un lienzo por página, con una capa de texto para seleccionar y buscar cuando existe texto extraíble. Las portadas usan la imagen declarada por el EPUB o la primera página del PDF. Si falta una portada se muestra una cubierta tipográfica.


## Novedades de la versión 0.2

Al iniciar e importar, la aplicación procesa los libros sin ficha uno a uno y guarda título, autor y miniatura en SQLite. Si el NAS está desconectado, vuelve a intentar las fichas pendientes cuando esté disponible. La búsqueda incluye el nombre del archivo y el autor.

En el lector, el botón de lista abre el índice EPUB o los marcadores internos del PDF. Si el EPUB no tiene índice se usan sus encabezados. En EPUB, el botón de ajustes permite elegir fuente, ancho e interlineado. Los ajustes se conservan en el equipo. El botón de expandir oculta los controles. Pulsa Esc para recuperarlos.

Las versiones comparten la biblioteca. Evita usarlas al mismo tiempo para no sobrescribir el progreso.
