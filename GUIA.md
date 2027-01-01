# Guía de Yachay 1.2.5

[Inicio y compilación](README.md) · [Historial](CHANGELOG.md) · [Hoja de ruta](ROADMAP.md)

[Atlas del sistema](docs/ARQUITECTURA.md) · [PDF ilustrado](docs/Yachay.pdf) · [Diagnóstico y recuperación](docs/MANTENIMIENTO.md#diagnóstico-y-recuperación)

## Fondo negro

En **Configuración → Lectura → Apariencia** o en el selector del lector, elige **Oscuro** para conservar los tonos cálidos en texto y paneles o **AMOLED** para usar tonos neutros. Ambos tienen fondo negro puro (#000000).

## Personalizar Inicio

Pulsa **Personalizar** junto al saludo de Inicio. La selección se guarda por perfil en este equipo y es independiente de la barra lateral.

- **Lector** incluye Continuar leyendo, Meta de lectura, Añadidos recientemente, Recomendaciones y Cita destacada.
- **Minimalista** conserva la lectura actual y los libros recientes.
- **Completo** añade Favoritos. La tarjeta muestra hasta cinco libros y permite abrir el resto con la flecha.

Usa **+** para añadir módulos y **−** para ocultarlos. Arrastra una fila o usa sus flechas para cambiar el orden. Puedes ocultar todas las tarjetas y volver a abrir el editor desde el encabezado. La cita solo se muestra cuando hay un fragmento destacado asociado a un libro disponible.

Pulsa **Guardar** para conservar los cambios o **Cancelar** para descartarlos. **Restablecer** recupera Lector al guardar. Ocultar una tarjeta conserva los libros, las metas y las anotaciones.

## Barra lateral

**Lector** muestra Inicio, Biblioteca, Favoritos, Historial, Manga, Audiolibros y Colecciones. Para abrir una sección oculta usa **Más módulos** o pulsa **Ctrl + K**, escribe su nombre y elige el resultado. La búsqueda de libros sigue disponible en el mismo campo.

Haz clic derecho en la barra y elige **Personalizar barra lateral**. También puedes entrar por **Configuración → Lectura → Apariencia**.

1. Elige Minimalista, Lector, Estudiante o Completo. Para personalizar, añade u oculta módulos, arrastra las filas o usa las flechas. Inicio y Biblioteca permanecen disponibles.
2. Añade grupos, separadores y colecciones. También puedes anclar o desanclar una colección con el botón derecho sobre su nombre.
3. En **Diseño**, ajusta el ancho, los iconos, la separación, las animaciones, el indicador de descargas y la pantalla inicial. El modo Automático se expande al pasar el cursor. En Oculto, acerca el puntero al borde izquierdo o pulsa **F6**.
4. Comprueba la vista previa y pulsa **Guardar**. Cada perfil conserva su barra en este equipo. **Cancelar** descarta la vista previa y **Restablecer** recupera Lector al guardar.

## Modelos locales

En **Configuración → Aplicación → Modelos locales**, pulsa **Descargar** en el módulo que quieras. Mantén la aplicación abierta hasta ver **Instalado**. Si falla la conexión, vuelve a pulsar el botón. Se reutilizan los archivos completos que superan la comprobación SHA-256.

- Traducción inglés a español con Opus MT, unos 119 MB.
- Búsqueda semántica e índice de texto con MiniLM, unos 135 MB.
- Conversación y resúmenes con Qwen y llama.cpp, unos 1,13 GB de descarga y algo más en disco.

Los dos primeros comparten ONNX Runtime, una descarga adicional de 21,6 MB la primera vez. Desde versiones anteriores, conserva la carpeta `models` junto al ejecutable y completa los módulos que aparezcan pendientes. Los archivos permanecen en esa ubicación, también si está en el NAS. Necesitas permiso de escritura y acceso a los servidores de distribución de Hugging Face, jsDelivr o GitHub durante la instalación. Cada módulo se comparte entre los perfiles de esa instalación.

## Yachay Intelligence

Abre un EPUB o PDF y pulsa el botón de destellos de la barra superior. Para generar respuestas, instala el módulo de conversación desde Modelos locales. Yachay descarga [llama.cpp b9000](https://github.com/ggml-org/llama.cpp/releases/tag/b9000) y [Qwen2.5 1.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) y comprueba sus hashes SHA-256. Reserva al menos 1,3 GB de disco y deja memoria libre para la inferencia. La primera consulta desde un NAS puede tardar en cargar los pesos.

- **Conversar** busca en el libro abierto. Si el índice semántico está actualizado y MiniLM está disponible, consulta ese índice. Sin índice, recorre el texto bajo demanda buscando coincidencias y puede tardar en libros grandes. Desmarca **Buscar en todo el libro** para acotar el intervalo.
- **Resumen** propone el capítulo actual del EPUB o la sección del índice PDF. En PDF sin índice propone la página actual. Puedes cambiar los dos extremos. Usa una muestra de hasta seis pasajes, por lo que puede omitir detalles.
- Para **Explicar fragmento**, selecciona texto en el lector. Se usan como máximo los primeros 1000 caracteres.
- Pulsa un número de cita o un pasaje para abrir el original. Los números de PDF corresponden al archivo. En EPUB se indica la posición del capítulo y se intenta resaltar la frase. El OCR puede llevar solo a la página. Si un PDF es un escaneo, elige una sola página para aplicar OCR o crea antes el índice para conversar con todo el libro.
- **Tarjetas** oculta una palabra en cada pasaje para practicar. Pulsa **Ver respuesta** y guarda las que quieras repetir. Se conservan en el almacenamiento local del navegador integrado por perfil y libro. No se sincronizan. **Mapa** conecta términos que aparecen juntos. Cambia el término central para explorar otras ramas y pulsa una relación para verificarla. Estas dos herramientas también funcionan sin Qwen.

Las consultas se procesan localmente. El motor se inicia por consulta y dispone de hasta tres minutos. El texto se escribe en un archivo temporal del usuario que Yachay retira al terminar o cancelar. Un cierre forzado podría dejar ese archivo. El panel conserva hasta seis intercambios en memoria hasta cerrar el libro y usa hasta dos como contexto. **Vaciar conversación** descarta ese historial. Sin motor, se muestran los pasajes disponibles. Comprueba las conclusiones en las fuentes, ya que el modelo puede equivocarse o citar un fragmento irrelevante.

## Recuperación y teclado

- Si una carpeta vigilada del NAS está inaccesible, restablece la conexión y repite la revisión de la biblioteca. Los archivos de una carpeta que sí se pudo leer siguen sujetos a la comprobación normal.
- Si falla la lectura de una página de manga, usa **Reintentar**. En una vista doble se conserva el sentido del salto. En vertical se vuelven a cargar las imágenes pendientes en pantalla.
- Si aparece **Reintentar guardado**, puedes continuar leyendo. El siguiente guardado correcto conserva la posición más reciente. Comprueba que el aviso desaparezca antes de cerrar el lector.
- En Manga, pulsa **F6** para enfocar el botón de regreso, **Tab** para recorrer los controles y **Escape** para cerrar los ajustes y recuperar el foco.

## Biblioteca y perfiles

Yachay conserva el identificador interno de Folio, las preferencias y las rutas de sincronización e índices para mantener la compatibilidad con bibliotecas existentes.

Al abrir Yachay por primera vez puedes ir a Inicio o importar libros o carpetas. Pulsa Escape para cerrar la bienvenida y vuelve a abrirla desde **Configuración → Ver bienvenida**.

Pulsa el logotipo para expandir o contraer la barra lateral. Ctrl+K abre el buscador incluso si está contraída. El avatar abre Mi perfil para cambiar de lector, crear un perfil, restaurar una copia o guardar una copia de seguridad. El engranaje abre Configuración.

Los filtros de formato, estado, categoría y orden se alinean con el título y los botones de vista. En ventanas estrechas se muestran como iconos. Limpiar restablece la búsqueda y los filtros.

Configuración y Estadísticas usan tarjetas adaptables. La actividad semanal incluye hoy y los seis días anteriores. Los desplegables conservan la navegación por teclado.

En **Biblioteca → +** importa libros o carpetas. El recorrido incluye subcarpetas. Las fichas se procesan en segundo plano. Quitar un libro de la biblioteca elimina su progreso y sus anotaciones, pero conserva el original.

Las carpetas supervisadas se revisan al iniciar, al volver del lector y cada minuto en la biblioteca. Solo se agregan archivos nuevos. Los archivos retirados desde Yachay se omiten hasta su importación manual. Los cambios de ubicación no actualizan rutas automáticamente.

Inicio reúne lecturas en curso, libros recientes, una cita del cuaderno y sugerencias locales por saga, autor y categoría. Las lecturas, favoritos y valoraciones de cuatro o cinco estrellas influyen en las sugerencias.

Haz clic derecho sobre un libro para consultar su ficha, leer, marcar como favorito, editar o retirar de la biblioteca. En las vistas de galería usa también el botón de información. En lista y cuadrícula pulsa el título. La ficha guarda tu valoración en el catálogo del perfil y permite quitarla. Biblioteca inteligente agrupa los libros con cuatro o cinco estrellas en Mejor valorados. El tiempo restante de la ficha es orientativo y se estima a partir del tiempo acumulado y la posición actual tras al menos dos páginas o capítulos y un minuto de lectura.

El objetivo diario empieza en 20 minutos y se ajusta desde Inicio o Estadísticas por perfil y equipo. La racha cuenta días consecutivos con actividad y se mantiene si ayer leíste y hoy aún no. El calendario muestra 26 semanas y compara los días con la meta actual.

**Historial** muestra los días de lectura desde la v0.6. Pulsa un día para filtrar los libros y vuelve a pulsarlo para ver el mes. El tiempo anterior sigue figurando en Estadísticas sin fechas asignadas.

### Vistas y metadatos

El botón **Cambiar vista** permite elegir Galería, Estantería, Cuadrícula, Lista o Cover Flow 3D. La selección se guarda en el equipo. En Continuar leyendo, Galería y Estantería puedes recorrer las portadas con la rueda.

En Galería y Estantería usa las flechas, desliza en una pantalla táctil o selecciona un punto o lomo. Pulsa la portada central para abrir el libro. Los lomos se generan a partir del título, formato y portada de cada archivo. Conserva los filtros, la búsqueda y las opciones de edición en ambas vistas.

La galería y la estantería adaptan el fondo a los colores de la portada. La galería muestra un extracto de la sinopsis cuando hay espacio.

Al importar un libro, Yachay lee sus metadatos locales. Al actualizar, vuelve a revisar una vez las fichas antiguas y conserva los campos ya guardados. Los campos disponibles dependen de cada archivo. En Editar ficha puedes recuperar los datos o la portada original y revisar el borrador antes de guardar. El buscador incluye ISBN, editorial, año y saga. Usa el orden Saga y volumen para agrupar series. Las rutas y los datos de tus lecturas permanecen en tu equipo salvo los datos que elijas compartir mediante la sincronización opcional.

En Editar ficha, pulsa Buscar en Open Library para consultar el ISBN o el título y el autor visibles. Las consultas son manuales y usan curl de Windows. La portada se solicita por identificador público a Open Library y puede servirse desde Internet Archive. Revisa la edición, aplica datos o portada al borrador y pulsa Guardar ficha para confirmar. Cancelar descarta los cambios. El año de primera publicación de una obra no sustituye al año de tu edición.

## Colecciones

En la barra lateral pulsa **Nueva colección** y escribe un nombre. Desde **Editar ficha** puedes asignar un libro a varias colecciones.

Selecciona una colección manual y pulsa la papelera junto al selector de vista, o haz clic derecho sobre su nombre y elige **Eliminar colección**. Al confirmar se elimina la colección y su asociación con las fichas, conservando los libros, las anotaciones y las demás colecciones. El cambio se transmite en la siguiente sincronización del perfil.

## Descubre

Abre **Más módulos → Descubre**. Puedes escribir un título o autor, pulsar **Novedades**, elegir entre ocho géneros o probar una búsqueda con un autor sugerido. Estas acciones consultan Lectulandia. La búsqueda lateral con Ctrl + K busca libros locales y secciones.

Las tarjetas muestran el título, el autor y la portada cuando están disponibles. En la ficha puedes leer la sinopsis y elegir un formato. Las portadas se solicitan al proveedor seleccionado. El aviso **Título en tu biblioteca** compara títulos locales sin distinguir mayúsculas ni acentos. Puede tratarse de otra edición. Al descargar, Yachay comprueba el contenido y ofrece **Leer ahora** para el ejemplar correspondiente.

Usa **Volver** para recuperar resultados, **Nueva búsqueda** para empezar de nuevo o **Enlace HTTPS** para consultar otra página. Los resultados se conservan en memoria al cambiar de sección. El panel muestra los datos recibidos y permite cancelar la operación o reintentar tras un fallo. Se procesa una transferencia a la vez.

En **Gutenberg**, busca en el catálogo de Project Gutenberg por título o autor, elige una sugerencia o pulsa **En español**. Las fichas ofrecen los formatos EPUB o PDF que el catálogo indique para cada obra. Las consultas y portadas se solicitan a www.gutenberg.org.

### Fuentes OPDS

Desde **Descubre → OPDS**, elige Ebooks libres et gratuits o Gutenberg en español. También puedes pegar la dirección HTTPS de un catálogo público OPDS 1.x (Atom) u OPDS 2.0 (JSON) y pulsar **Abrir catálogo**. Se admiten fuentes sin autenticación en dominios públicos con IPv4. Los catálogos privados del NAS quedan fuera de esta versión.

Pulsa **Guardar fuente** en el catálogo abierto para conservar hasta 20 direcciones sin parámetros por perfil. **Quitar fuente** retira el acceso guardado y conserva los libros. Explora las categorías y abre un título para elegir entre los formatos disponibles. Las consultas se envían al catálogo que seleccionas.

### Búsqueda conjunta y deseos

Abre **Descubre → Conjunta**. Al iniciar se seleccionan Lectulandia y Gutenberg. Pulsa los nombres para elegir hasta cuatro fuentes, incluidos tus catálogos OPDS guardados. La estrella fija una fuente al principio sin seleccionarla para la búsqueda. Pulsa **Buscar** para consultar las fuentes elegidas. Cada consulta puede cancelarse por separado.

Cuando un catálogo anuncia una plantilla de búsqueda compatible en su propio dominio, Yachay envía el término a ese buscador. En los demás catálogos OPDS filtra localmente la primera página recibida. El indicador **solo esta página** señala ese límite. Puedes explorar el resto del catálogo desde **OPDS**.

Los resultados con título, autor e idioma coincidentes se agrupan. Selecciona una edición para ver los formatos antes de descargar. En una ficha, pulsa **Añadir a deseos**. **Mis deseos** conserva los datos bibliográficos en el perfil. **Buscar título** prepara una nueva consulta para que elijas las fuentes antes de enviarla.

Antes de buscar, **Para ti** muestra hasta cuatro libros sin empezar de tu biblioteca, relacionados por autor o categoría con favoritos y valoraciones de cuatro o cinco estrellas. No se envían datos de lectura a los proveedores.

### Destino y almacenamiento

En **Descubre → Descargas → Almacenamiento**, con la cola vacía, pulsa **Cambiar carpeta**. Selecciona una carpeta local o una carpeta del NAS accesible desde Windows. Se verifica que puedas escribir y eliminar un archivo de prueba. **Abrir carpeta** muestra el destino en el Explorador. **Usar predeterminada** recupera la ubicación original del perfil.

El destino y la organización se guardan por perfil. Se aplican a las nuevas descargas, incluidas las del acceso rápido desde Biblioteca. Los archivos ya importados permanecen en su ubicación. Si eliges el NAS, los datos del archivo se escriben directamente allí. Los temporales del perfil se guardan en una subcarpeta de trabajo. Antes de desconectarte, usa **Guardar sin conexión** para los libros que necesites.

- **Una carpeta** mantiene el comportamiento anterior y es la opción inicial.
- **Autor** crea una subcarpeta por autor.
- **Autor y saga** añade un segundo nivel si se conoce la serie.

En los dos modos organizados se intenta leer el título, autor y saga del OPF de un EPUB o de ComicInfo.xml en un cómic. Si faltan datos se usa la ficha de la fuente cuando esté disponible. Para PDF se usa la ficha. Sin autor conocido se utiliza **Sin autor**. Los nombres incluyen un identificador corto del contenido para distinguir archivos.

El panel muestra el espacio disponible cuando Windows puede calcularlo. Si se conoce el tamaño del archivo, Yachay comprueba el espacio necesario y reserva un margen de 1 MiB. **Limpiar temporales** aparece si hay archivos parciales o validadores de Yachay de al menos siete días en el destino actual. Requiere la cola vacía y confirmación. Eliminar esos parciales implica volver a descargar los datos. Los libros terminados se conservan.

### Recuperar descargas

En la cola de Descubre los fallos transitorios de red, la falta de conexión con el destino y ciertos errores del servidor permiten hasta dos reintentos automáticos, tras 2 y 8 segundos. Otros libros pueden avanzar durante la espera. Si el NAS no está disponible, Yachay conserva el destino. Comprueba la conexión y pulsa **Reintentar** si se agotan los intentos.

Si una descarga iniciada en una ficha de Gutenberg o Lectulandia devuelve HTTP 404 o 410, Yachay puede consultar esa misma ficha una vez. Solo utiliza un enlace de sustitución si coinciden título, formato y servidor y hay una única alternativa válida. Para otros enlaces caducados vuelve a buscar la obra. Los errores de acceso, formato y espacio requieren intervención.

### Cola e historial

1. Selecciona un formato o pega un enlace HTTPS directo. Puedes añadir hasta 50 descargas, incluida la activa. Los enlaces repetidos se rechazan mientras están en la cola.
2. Abre **Descargas** para ver el progreso. **Pausar cola** deja terminar el archivo actual. Puedes priorizar otro archivo para que sea el siguiente, cancelar uno o reanudar la cola. Puedes cambiar de sección o abrir el lector durante la transferencia.
3. En **Historial**, pulsa **Leer** si el libro sigue en tu biblioteca. Los intentos fallidos o cancelados pueden reintentarse durante la misma sesión. **Borrar historial** conserva los libros y la cola.

El historial local conserva los últimos 100 resultados, con título o nombre de archivo, dominio, formato, fecha, estado e identificador del libro si existe. La cola se guarda por separado en el perfil local. Al cerrar Yachay se detienen las transferencias. Al abrirlo vuelven a la cola los enlaces estables y se respeta el orden de prioridad y las pausas. Los enlaces con parámetros, salvo los identificadores de descarga de Lectulandia, se marcan **Solo esta sesión** y tendrás que volver a solicitarlos.

**Pausar descarga** detiene un archivo y permite avanzar al siguiente. **Reanudar descarga** lo vuelve a poner en circulación. Si también habías pausado la cola, pulsa **Reanudar cola**. Para continuar desde el último byte, el servidor debe aceptar rangos y confirmar la versión mediante ETag o fecha de modificación. Si devuelve el archivo entero, Yachay reemplaza el parcial. Un rango incorrecto se rechaza.

**Avisos activos** muestra notificaciones breves dentro de Yachay al recuperar la cola y al añadir, duplicar, cancelar o fallar una descarga. Pulsa el botón para silenciarlas. Esta preferencia se conserva en el perfil.

## Descargar desde la web

En **Biblioteca → + → Desde la web**, busca en Lectulandia y abre una ficha para elegir un formato. La consulta se envía al sitio al pulsar **Buscar**. Al elegir un formato de Lectulandia, Yachay puede conectar con AntUpload y conservar una sesión anónima temporal durante la descarga. No ejecuta scripts de esas páginas. Con **Enlace HTTPS** puedes pegar la URL pública de un archivo o una página con enlaces de descarga. Los enlaces detectados muestran el dominio de destino. Si la página necesita JavaScript, inicio de sesión o verificación, ábrela en el navegador e importa el archivo localmente.

Descarga solo obras que tengas permiso para obtener. Se admiten EPUB, PDF, CBZ, CBR, CB7 y CBT de hasta 256 MiB por archivo. Se usa curl de Windows con HTTPS por el puerto 443 e IPv4 pública. Yachay guarda el archivo en la carpeta `*.descargas` del perfil, comprueba duplicados por contenido y añade la ficha. Puedes cancelar la transferencia desde el panel.

Para probar el flujo sin consultar sitios externos, ejecuta `npm run build` y después `node web-import.test.mjs` con Edge instalado.

## Biblioteca inteligente

Abre **Más módulos → Biblioteca inteligente**. En Automáticas puedes combinar formato, estado y un campo de la ficha. Las reglas se guardan por perfil en este equipo y se actualizan al cambiar el catálogo. Sagas ordena por volumen y Autores reúne los libros de cada autor por año usando los datos locales.

Duplicados muestra coincidencias por ISBN o por título y autor. Comparar archivos comprueba el contenido mediante SHA-256 solo entre archivos del mismo tamaño. La lectura de archivos del NAS puede tardar. No se elimina ningún libro.

En Edición múltiple selecciona libros, completa solo los campos que quieras sustituir y revisa el resumen antes de aplicar los cambios. La operación modifica las fichas del catálogo y conserva los archivos originales.

En Biblioteca, elige Cover Flow 3D en el selector de vistas. Usa la rueda, las flechas o una portada lateral para cambiar de libro y pulsa la portada central para leer.

## Yachay Manga

En **Manga → +** importa CBZ, CBR, CB7 y CBT o selecciona **Imágenes a CBT** para crear un tomo local desde los JPG, PNG, WebP o AVIF de una carpeta. Esta opción toma únicamente archivos del primer nivel y crea una copia TAR sin compresión en la carpeta `*.manga` del perfil. Conserva los originales y no sobrescribe tomos del mismo nombre. Quitar una ficha no elimina el archivo. La importación normal de carpetas busca libros y tomos recursivamente.

El formato del lector se decide por extensión. PDF y EPUB conservan sus lectores habituales. Los tomos se agrupan por saga y volumen a partir de nombres como `Horizonte Tomo 02.cbz` o `Horizonte 03.cbz`. Desde **Editar ficha** puedes corregir la agrupación, el autor, la ilustración, los géneros y el estado de publicación. Las vistas Editorial, Portadas y Series comparten el mismo progreso.

El lector inicia en doble página, con la portada y las panorámicas por separado. La rueda hacia abajo avanza y la flecha izquierda avanza en lectura japonesa. Puedes cambiar de sentido, recortar márgenes blancos y activar Hoja 3D. El doble clic amplía la zona elegida en modo paginado. En Vertical la rueda desplaza la tira. Avanzar después de la última página abre el siguiente tomo disponible. En Vertical se conserva la posición relativa del borde superior dentro de la imagen. Puedes cambiar el ancho de la ventana o cerrar y reabrir el tomo. El desplazamiento se guarda en este equipo y perfil. La sincronización por NAS conserva la página. Si cambian la página guardada o el total de páginas, se descarta la posición interna anterior.

Usa Re Pág, Av Pág o el deslizador para saltar por la tira. Al ocultar la ventana, el lector libera las imágenes verticales y conserva el espacio de cada página. Al volver puede necesitar leerlas de nuevo desde el NAS.

El lector usa `archiveint.dll` de Windows. Los métodos de compresión disponibles dependen del sistema. No admite archivos cifrados ni divididos en partes. Los tomos admiten hasta 256 MiB al importarse, con 5000 páginas como máximo y hasta 32 MiB por imagen descomprimida del archivo y 48 megapíxeles por página. Se cargan páginas bajo demanda. El modo paginado conserva las visibles y vecinas y descarta otras según un presupuesto estimado de 48 MiB. Las páginas visibles se conservan aunque superen ese presupuesto, que no representa la RAM total del lector. Los archivos sólidos pueden requerir más tiempo para saltar de página en el NAS. La indexación de texto completo se mantiene para EPUB y PDF.

## Lectura de EPUB y PDF

Solo documentos sin DRM de hasta 256 MiB. Se carga el archivo completo. EPUB admite XHTML básico con imágenes rasterizadas, sin estilos del editor, scripts ni enlaces interactivos. Límite de 200 MiB descomprimidos declarados y 32 MiB por entrada. Usa libros de confianza. PDF se muestra en un lienzo por página, con una capa de texto para seleccionar y buscar cuando existe texto extraíble. Las portadas usan la imagen declarada por el EPUB o la primera página del PDF. Si falta una portada se muestra una cubierta tipográfica.

Acerca el puntero al borde superior o inferior para mostrar las barras. Al cambiar de página, los controles permanecen ocultos si ya lo estaban. En Configuración → Animaciones puedes previsualizar y ajustar efectos para EPUB y PDF por separado. En la vista previa puedes pasar de página con la rueda.

Usa las flechas izquierda y derecha para pasar de página o capítulo, Esc para volver y A− o A+ para ajustar la escala. El progreso refleja la página o capítulo abierto. El desplazamiento se guarda en píxeles y puede variar al cambiar la escala. En la instalación por usuario la base SQLite queda en %LOCALAPPDATA%\app.gian.folio. El tema y el desplazamiento usan almacenamiento local de WebView2.

En Opciones de lectura elige página individual, doble página o desplazamiento. En PDF la vista doble comienza en la página seleccionada y avanza de dos en dos. Ajusta la luz cálida y la animación desde el mismo panel. El paso animado respeta la preferencia del sistema de reducir movimiento.

El desplazamiento automático está disponible en EPUB vertical y PDF individual o continuo. Ajusta la velocidad antes o durante la lectura. Esc, la rueda, un clic en el texto o cambiar de ventana lo detienen. El desplazamiento no arranca al volver a abrir el libro.

En Tipografía puedes importar fuentes TTF, OTF, WOFF y WOFF2 de hasta 16 MiB para EPUB. Se guardan en el perfil local, fuera de las copias SQLite. Los márgenes son mínimos en lectura vertical y se combinan con el ancho máximo. En doble página se limitan para mantener legibles las columnas. El modo de enfoque oculta los controles de ventana. Usa Esc o el botón superior para volver.

- En **Opciones de lectura** selecciona desplazamiento vertical, una página o doble página para EPUB. Usa las flechas para cambiar de vista dentro del capítulo. El porcentaje general refleja capítulos. La distribución depende de la ventana y la fuente.
- En PDF elige entre desplazamiento continuo, página individual y doble página. El panel de miniaturas permite saltar de página. La vista individual encaja la página completa en la ventana. Gira la rueda hacia abajo sobre el PDF para avanzar y hacia arriba para retroceder. En vista doble se avanza por pares. Al ampliar, la rueda recorre primero la página y cambia de hoja al seguir girando en el borde. En lectura continua se mantiene el desplazamiento libre. Con **Ajustar al ancho** puedes leer de arriba abajo con la rueda o el panel táctil. A− y A+ cambian el zoom. **Ajustar a la página** vuelve a mostrar la hoja completa.
- **F11** alterna pantalla completa. El modo de lectura sin distracciones oculta los controles por separado. **Ctrl+B** crea un marcador. En **Opciones de lectura**, pulsa sobre un atajo e introduce otra combinación. Esc se reserva para salir.

En Opciones de lectura, elige Hoja 3D para ver el pliegue con sombras al pasar de página. Se respeta la preferencia de movimiento reducido. Los efectos se configuran por formato.

En Papel, perfiles y modo inmersivo puedes guardar los ajustes actuales con un nombre, elegir una textura y calibrar el ritmo. El tiempo es aproximado. EPUB cuenta palabras localmente y estima la posición según la vista o el desplazamiento del capítulo. PDF utiliza 250 palabras por página. El ritmo inicial es de 220 palabras por minuto. Los perfiles se guardan localmente por usuario y formato.

El modo inmersivo utiliza pantalla completa con una línea de progreso opcional. Pulsa Esc para regresar.

## Paletas de lectura

En **Configuración → Lectura → Apariencia** o en **Tema** dentro del lector, elige Arrakis, Caladan, Cobre, Azafrán, Venecia o Pandora. Usa el sol o la luna de la barra lateral para alternar entre la versión clara y oscura de la misma paleta. También puedes hacerlo debajo de las muestras. La selección se conserva al reiniciar y se incluye en la sincronización opcional del perfil. Los PDF conservan sus colores originales con estas paletas.

## Voz, traducción y OCR

- En **Configuración** puedes cambiar el tema, elegir una voz de Windows, ajustar la velocidad y seleccionar el idioma del OCR. Yachay usa voces de escritorio de Microsoft SAPI instaladas en este equipo.
- Abre **Voz, diccionario y OCR** en el lector para escuchar la página PDF o el capítulo EPUB. Puedes pausar, reanudar o detener la voz. Si seleccionas un fragmento, pulsa **Escuchar o consultar palabra**. La voz lee el fragmento completo y el diccionario busca su primera palabra.
- El diccionario funciona sin Internet y admite consultas en español. Para consultar otra palabra, escríbela y pulsa Intro. Conserva los acentos. Las entradas dependen de Wikcionario.
- En PDF, **Reconocer página (OCR)** analiza la imagen de la página actual con Tesseract en español o inglés. Revisa el texto reconocido, cópialo o escúchalo antes de cerrar el panel. El resultado es temporal. No se añade una capa de texto al PDF.

- Selecciona hasta 500 caracteres de texto inglés y pulsa **Traducir inglés → español**. El modelo se carga desde la carpeta local de modelos al primer uso. El texto se procesa en el equipo. No hay envío a servicios externos. El modelo neuronal puede cometer errores.

## Audiolibros y voz

En Audiolibros pulsa Añadir audio para elegir uno o varios archivos MP3, M4A, M4B, WAV, FLAC u OGG sin protección. La reproducción depende de los códecs de WebView2. Cada archivo es una entrada independiente. El reproductor lee fragmentos de hasta 2 MiB desde la ruta original y necesita acceso al NAS si el archivo está allí.

El reproductor permite buscar, avanzar o retroceder 15 segundos, cambiar la velocidad entre 0,5× y 2× y programar una pausa. Al salir de la sección se detiene el audio. El progreso se guarda por perfil, separado de las estadísticas de lectura. Retirar un audiolibro borra su referencia y su progreso de escucha, conservando el archivo.

En un EPUB o PDF abre Voz, diccionario y OCR y despliega Voz y velocidad. Puedes probar las voces de Windows antes de leer una selección, página o capítulo. Los cambios se aplican al iniciar otra lectura en voz alta.

## Cuaderno y anotaciones

- Arrastra el ratón sobre el texto con los paneles cerrados. Elige Miel, Menta, Rosa o Cielo, escribe una nota opcional y pulsa **Guardar subrayado**.
- En **Anotaciones**, usa **Añadir marcador** para guardar la posición actual con una nota opcional. Pulsa un registro para volver, el lápiz para editar o la papelera para eliminarlo. Estos datos quedan en SQLite, fuera del documento.
- Pulsa **Ctrl+F** o la lupa del lector para buscar en el libro. Pulsa Intro y elige una coincidencia. Se muestran hasta 200. Los PDF escaneados sin texto necesitan OCR externo. La selección depende del orden de lectura del PDF. Si cambia el contenido del archivo, pueden dejar de coincidir las posiciones guardadas.

- En **Anotaciones**, **Exportar Markdown** guarda las notas, marcadores y citas del libro en un archivo .md elegido por el usuario.

En Cuaderno puedes buscar notas, subrayados y marcadores del perfil actual. Escribe #etiquetas en las notas para clasificarlas. Pulsa Abrir para volver al pasaje. Exportar a Obsidian guarda los resultados filtrados en una carpeta nueva dentro de la bóveda que elijas. Incluye un índice y un Markdown por libro. Es una copia puntual, sin sincronización.

En Cuaderno, pulsa Vincular y busca otra anotación por texto, título o autor. El vínculo se puede recorrer y quitar desde ambos extremos. El gráfico muestra las conexiones manuales entre libros del perfil. Selecciona un libro para explorar sus vecinos y ver los pasajes relacionados. Las conexiones dentro de un mismo libro se consultan en las tarjetas. Obsidian recibe enlaces entre las entradas incluidas en cada exportación.

Abre Cuaderno y pulsa Gráfico de libros para ver todos los libros con anotaciones del perfil. Arrastra los nodos o el fondo y usa la rueda o los controles de zoom. El color corresponde a la categoría. Las líneas continuas indican vínculos guardados. Las discontinuas conectan libros por #etiquetas compartidas en sus notas. Pulsa una etiqueta para consultar los pasajes. Si cambias la etiqueta, el gráfico se actualiza sin modificar tus vínculos.

En Sugerencias, Yachay compara localmente el vocabulario de notas y citas de distintos libros. Omite las etiquetas y palabras frecuentes. Muestra hasta 30 coincidencias destacadas con sus términos compartidos. El porcentaje mide similitud de vocabulario. Pulsa Vincular para guardar la relación en el cuaderno e incluirla en las exportaciones de Obsidian. Ocultar solo afecta la consulta actual.

En Gráfico de libros activa Autores o Conceptos para explorar los temas extraídos automáticamente. Las etiquetas manuales se mantienen separadas. La extracción usa términos y expresiones destacados del catálogo y de las anotaciones. Es una aproximación editable mediante los textos de origen.

En Cuaderno → Explorar busca una idea en las fichas, notas y subrayados del perfil, o elige un libro para recibir recomendaciones de otros títulos de tu biblioteca. Mis anotaciones compara cada ficha con las notas y citas de otros libros. La primera búsqueda carga el modelo e indexa esos textos en memoria. Puedes cancelar el análisis. Los resultados dependen de las fichas y anotaciones disponibles. No se releen los archivos completos ni se envían consultas a Internet.

## Índice de texto completo

En Cuaderno → Explorar → Índice de texto completo selecciona una carpeta privada del NAS. Los índices contienen texto legible y vectores sin cifrar. Cada perfil usa su propio subdirectorio en Folio-Indices. Cambiar la ubicación no mueve ni elimina los archivos anteriores.

Pulsa Actualizar índice para procesar capítulos EPUB y páginas PDF. El botón de actualización junto a un título permite indexar solo ese libro o forzar su reconstrucción. Los PDF sin capa de texto usan OCR por página en el idioma del lector. En EPUB se extrae el texto del libro, sin OCR de imágenes. Se aplican los límites del lector (archivos de hasta 256 MiB). Al detener el trabajo o salir de Explorar se conservan los libros completados. El libro en curso se procesa desde el inicio en la próxima pasada.

La actualización es manual e incremental por libro. Se comprueban ubicación, tamaño y fecha de modificación de la fuente utilizada por el lector, incluida la copia local si existe. Si la copia está desactualizada, actualízala antes de indexar. Si cambiaste el contenido manteniendo la misma fecha y tamaño, fuerza la reconstrucción. Para los PDF también se comprueba el idioma de OCR. Al buscar se omiten los índices desactualizados o con fuente inaccesible. La opción Solo texto completo limita la consulta a fragmentos indexados. Abrir pasaje lleva a la página o al capítulo y resalta el texto. Cuando no hay capa seleccionable se muestra el fragmento reconocido en la página.

Puedes borrar el índice de un libro, limpiar los de libros retirados o vaciar toda la caché del índice de este perfil. Las acciones requieren confirmación y no modifican los originales, las anotaciones ni las copias locales.

## Copias de seguridad y NAS

En **Mi perfil** puedes crear perfiles, guardar una copia de la base SQLite y restaurarla con un nombre nuevo. La copia incluye las fichas, portadas, rutas, colecciones, progreso, anotaciones, tiempos e historial. Conserva los archivos originales por separado. Los ajustes de WebView2, los modelos y las fuentes personales quedan fuera de la copia. Restaura solo copias de confianza.

Para leer sin NAS, instala o extrae Yachay en el equipo local. En Editar ficha pulsa Guardar sin conexión. La sección Sin conexión reúne las copias de este perfil. Yachay usa la copia primero y solo la renueva con Actualizar copia. Quitar copia local conserva el libro original y la ficha. Las copias ocupan espacio local, no están cifradas y no forman parte de la copia de seguridad. El modo portable guarda los datos junto al ejecutable.

En Configuración → Biblioteca y almacenamiento, Revisar biblioteca calcula huellas SHA-256 de los originales disponibles. Hazlo antes de reorganizar el NAS. La primera pasada requiere leer esos libros y puede tardar. Yachay reutiliza las huellas mientras el tamaño y la fecha de modificación no cambien. La revisión automática detecta archivos nuevos o reubicados en carpetas supervisadas, conserva el identificador de un original ausente con coincidencia única y omite duplicados. El informe permite comparar rutas y volver a vincular manualmente un original. No se eliminan ni se mueven archivos de la biblioteca en el NAS.

## Sincronización por NAS

1. En cada equipo abre el mismo nombre de perfil e importa los mismos archivos. Las rutas pueden ser distintas. Comprueba que los relojes estén sincronizados.
2. En Configuración, dentro de Sincronización multidispositivo, elige la misma carpeta privada del NAS. Por defecto solo se intercambian las páginas o capítulos en .folio-v1.
3. Activa «Sincronizar también mi perfil» en los equipos que quieras vincular. La primera vez, Yachay calcula las huellas de los archivos, incluidos los audiolibros, y puede tardar.
4. Vuelve a la biblioteca después de leer o escuchar. Pulsa «Actualizar ahora» y espera el resultado antes de cambiar de equipo. Repite la actualización en el segundo equipo. Yachay también revisa la carpeta al inicio y periódicamente desde la biblioteca.

El modo ampliado añade .folio-v2 con un JSON por dispositivo y perfil. Incluye anotaciones y citas, vínculos entre libros disponibles, valoraciones, colecciones manuales y reglas automáticas, punto de escucha, preferencias y estilos de lectura compatibles. El punto dentro del capítulo EPUB es proporcional y puede variar con el tamaño de pantalla. El PDF se reanuda por página. Las fuentes instaladas por el usuario, las voces locales, los archivos originales y las portadas no se copian.

Los JSON no están cifrados. Usa una carpeta privada de confianza. Desactivar la sincronización no borra los datos ya guardados en el NAS. La sincronización no reemplaza una copia de seguridad. Las eliminaciones de notas, valoraciones, colecciones y pertenencias se propagan. En la primera conexión prevalecen los valores compartidos en caso de conflicto. Después, cada cambio se fecha al detectarse en una sincronización. Si dos equipos modifican el mismo elemento, prevalece la detección más reciente y en empate se usa el identificador del equipo. Las anotaciones independientes se combinan. El límite del archivo ampliado por dispositivo es de 32 MiB.

## Actualizaciones desde GitHub

En **Configuración → Buscar actualizaciones**, Yachay compara su versión con las etiquetas estables `vX.Y.Z` de las primeras 100 etiquetas de [GianSSource/yachay-reader](https://github.com/GianSSource/yachay-reader). La consulta automática al iniciar es opcional. Los resultados válidos se guardan durante 24 horas. Se consulta la API pública de GitHub sin enviar libros, rutas ni datos del perfil. Puedes revisar una versión en GitHub o descargar su código fuente en ZIP.

Para actualizar una copia Git en Windows, cierra Yachay y abre PowerShell en el directorio del proyecto.

```powershell
.\Actualizar.ps1 -SoloConsultar
.\Actualizar.ps1
.\Compilar.ps1
```

El script busca la última etiqueta estable o la indicada con `-Version v1.2.5`. Requiere la rama `main` limpia y el origen HTTPS oficial. Solo avanza a una versión posterior incluida en la rama principal sin reescribir el historial. La compilación se ejecuta por separado. Yachay no instala ejecutables automáticamente.

El instalador por usuario, si lo generas, crea accesos directos en Inicio y el escritorio. Para quitar esa instalación cierra Yachay y retira esos accesos y la carpeta `%LOCALAPPDATA%\Programs\Yachay\1.2.5`. La biblioteca permanece aparte. En modo portátil conserva toda la carpeta, incluidos `Datos` y `portable.flag`.

## Accesibilidad y rendimiento

- F6 alterna entre el menú lateral y la sección abierta. En el lector alterna entre la lectura y los controles. Mayús + F10 o la tecla de menú abren las acciones de un libro con el foco del teclado.
- Si falla el acceso al catálogo o a un libro, restablece la conexión y pulsa Reintentar. Los avisos se pueden cerrar. Las fichas con formato inválido se apartan de la indexación en segundo plano y los libros siguen visibles por su título original.
- El lector anuncia los cambios de página o capítulo. Los controles resaltan el foco y admiten contraste forzado y movimiento reducido.
- Yachay procesa hasta cuatro portadas visibles o próximas a la pantalla a la vez. La caché de cadenas reserva hasta 64 entradas y utiliza un presupuesto de 12 MiB. Los mapas de bits PDF se limitan a 6 megapíxeles por página, con un máximo de dos miniaturas en proceso. Estos límites no representan el consumo total de la aplicación.
- La búsqueda reutiliza el texto normalizado de las fichas. Los índices locales de SQLite ayudan a ordenar la biblioteca y el historial. El registro periódico del tiempo de lectura ya no vuelve a consultar la lista completa.

Las fichas se cargan sin las imágenes al iniciar. Las portadas se solicitan a SQLite cuando se aproximan a la zona visible y se reutilizan las 64 más recientes. La generación de fichas pendientes cede tiempo al lector y se reanuda al volver a la biblioteca.

### Memoria y consumo en segundo plano

En **Configuración → Aplicación → Rendimiento**, pulsa **Actualizar medición** para consultar el consumo actual. Yachay toma una muestra por minuto mientras la ventana permanece visible. El gráfico conserva hasta 480 muestras en memoria, unas ocho horas sin actualizaciones manuales. Al cerrar la aplicación se pierde el historial. Para incluir períodos minimizados usa el monitor de PowerShell.

El gráfico suma la memoria privada del proceso principal y sus procesos WebView2. Las tarjetas muestran memoria residente. La CPU se estima a partir del intervalo entre dos muestras y puede superar el 100 % si se usan varios núcleos. Un guion indica que faltan muestras comparables.

Con menos de 1 GiB o del 12 % de RAM disponible se reduce la carga anticipada. El modo normal vuelve al recuperar al menos 1,5 GiB y el 18 %. Los presupuestos de caché son orientativos y excluyen el contenido que debe permanecer en pantalla.

| Recurso | Normal | Reducida |
| --- | --- | --- |
| Portadas | 12 MiB y 4 cargas simultáneas | 4 MiB y 1 carga |
| Bloques del ZIP de EPUB | 8 × 128 KiB | 3 × 128 KiB |
| Recursos EPUB descomprimidos | 8 MiB | 2 MiB |
| Páginas de manga | 32 MiB | 12 MiB |
| PDF paginado | Hasta dos renderizados simultáneos | Uno a la vez y sin precarga |

Los PDF de más de 256 KiB usan bloques de hasta 256 KiB. El formato interno del documento determina cuántos necesita PDF.js. Si el archivo cambia o se interrumpe el acceso al NAS, restablece la conexión y abre de nuevo el libro. En los PDF escaneados se limita la resolución de las imágenes grandes. Las páginas sin texto conservan la misma geometría y el OCR sigue disponible.

Para abrir un EPUB se consultan el índice ZIP, los metadatos y el capítulo solicitado con sus recursos. Los archivos pequeños pueden caber en un solo bloque. La ficha y el lector tienen cachés independientes. La búsqueda de texto y la indexación completa sí pueden recorrer el libro entero. Para leer sin acceso al NAS, guarda una copia local antes de desconectarte.

Los tiempos de capítulos sin visitar se estiman a partir del tamaño descomprimido. La cifra mejora al abrir cada capítulo. Los libros con muchas imágenes, etiquetas o tablas pueden dar estimaciones imprecisas. Si falta el índice de navegación, los encabezados de los capítulos se incorporan al índice al visitarlos.

Tras dos avances consecutivos, el lector puede preparar la siguiente página o pareja de páginas de PDF, o el texto del próximo capítulo EPUB de hasta 512 KiB. El intervalo se adapta al ritmo de lectura. También funciona al retroceder. Cambiar de dirección, saltar de posición o desplazarse muy rápido interrumpe la predicción. Se evita iniciar precargas al minimizar o con memoria reducida.

La interfaz carga los motores de EPUB y PDF cuando necesita abrir o catalogar ese formato. Las fuentes personalizadas se activan al abrir el primer EPUB y la voz de Windows se inicializa al solicitarla. Al ocultar la ventana se pausan las revisiones automáticas del NAS y la cola de fichas después del libro en curso. Al minimizar, Yachay solicita a WebView2 el nivel de memoria bajo si el motor instalado lo admite. La reproducción de audio sigue disponible.

La traducción y la búsqueda semántica comparten un único hilo de trabajo local. Al cambiar de modelo se libera el anterior. El hilo se cierra tras 90 segundos de inactividad o tras 10 segundos con la ventana oculta, una vez finalizado el trabajo en curso. La siguiente consulta puede tardar más por la recarga desde disco. La caché de vectores conserva hasta 2048 textos de hasta 2048 caracteres y se vacía al ocultar la ventana.

Para medir una sesión de Windows, identifica el ID del proceso de Yachay y ejecuta en PowerShell desde el directorio del proyecto. Sustituye 1234 por ese ID.

```powershell
Get-Process -Name 'Yachay*' | Select-Object Id, ProcessName
.\Medir-RAM.ps1 -AppId 1234 -Minutes 30 -Interval 15
```

El monitor imprime la ruta a un CSV temporal y termina cuando se cierra la app o vence el plazo. Registra únicamente métricas numéricas de Yachay y sus procesos WebView2 descendientes. Las columnas PrivateMiB indican memoria privada comprometida. WorkingMiB mide memoria residente e incluye páginas compartidas que pueden contarse varias veces. CpuSeconds refleja el tiempo de CPU acumulado por los procesos que siguen vivos en cada muestra.

Para resumir un CSV ya generado, ejecuta `.\Resumen-RAM.ps1 -Csv 'ruta-del-archivo.csv'`. La media y el pico corresponden a la memoria privada muestreada. El cálculo de CPU excluye los intervalos en los que los contadores retroceden. El resumen incluye la media, el máximo y el percentil 95 del uso de CPU por intervalo. El máximo de un intervalo de cinco segundos puede ser inferior a un pico instantáneo.

### Comparar lectura, reposo y ventana minimizada

Ejecuta cada caso por separado en Windows, sin compilaciones simultáneas. Necesitas Node con soporte para `node:sqlite`, las dependencias del proyecto, el ejecutable de cada versión y `WebView2Loader.dll` junto al script.

```powershell
node Medir-Lector.mjs 1.2.1 epub
node Medir-Lector.mjs 1.2.1 pdf
node Medir-Lector.mjs 1.2.2 epub
node Medir-Lector.mjs 1.2.2 pdf
```

El script crea un perfil portátil temporal y un documento local de 200 capítulos de texto o 200 páginas escaneadas. Navega 24 veces hacia delante y ocho hacia atrás, con un objetivo de un cambio por segundo. Mide 12 segundos de reposo, minimiza la ventana, espera tres segundos y mide otros 20 segundos. Al final restaura la ventana y comprueba que cambia la página. Deja que la ventana se cierre sola.

El archivo `measures.json` queda en la ruta temporal que muestra la consola. Registra memoria privada y residente en MiB, tiempo acumulado de CPU en milisegundos y número de procesos WebView2. Las muestras incluyen el proceso de Yachay y sus WebView2. La CPU se expresa como porcentaje de un núcleo. La memoria residente puede contar varias veces páginas compartidas. Los picos son máximos de las muestras, tomadas cada uno, dos o cuatro segundos según la fase. La toma de muestras también consume CPU. Si cambia la cantidad de procesos o se activa el modo de memoria reducida, repite la prueba antes de comparar.

### Prueba prolongada de PDF escaneado

Desde la raíz del proyecto en Windows, con las dependencias instaladas, PowerShell 7, Node con soporte para `node:sqlite`, el ejecutable compilado y WebView2Loader.dll, ejecuta `node Medir-Lector.mjs`. Para probar una versión anterior disponible localmente usa, por ejemplo, `node Medir-Lector.mjs 1.1.8`.

Se crea un perfil portátil temporal con una copia del ejecutable, un PDF sintético de 200 páginas de 2100 × 2940 píxeles y un CSV. La prueba controla únicamente esa ventana a través de un puerto local temporal de WebView2. No interactúes con la ventana de prueba hasta que se cierre. Las 300 órdenes duran unos diez minutos. El script indica cuántos cambios detectó en 1450 ms, su mediana y el percentil 95. El tiempo mide el reemplazo del lienzo, sin esperar al final de la animación. El perfil y las mediciones se conservan en la carpeta temporal indicada en la consola.

La prueba corta `node reader.test.mjs` comprueba rangos de EPUB, reutilización de bloques, reintentos y precarga. Usa datos sintéticos en Edge y no necesita abrir la aplicación de escritorio.

Para comparar versiones, repite con la misma biblioteca, ventana y zoom. Deja un minuto en Inicio, lee PDF y EPUB durante diez minutos cada uno, vuelve a Inicio y minimiza cinco minutos. Compara intervalos estables y picos por separado. Los modelos, las imágenes escaneadas y el zoom pueden cambiar mucho los resultados. En las pruebas automáticas, `node preview-gallery.mjs --benchmark` mide el desplazamiento del catálogo simulado y `$env:CHECK_IDLE="1"` antes de `node smoke.mjs` comprueba el cierre del hilo de IA.

## Desarrollo y pruebas

Ejecuta ./Compilar.ps1 desde PowerShell en este equipo. Requiere Node, Edge, Rust GNU x64 y WinLibs GCC 16.2.0 POSIX SEH UCRT x64 descomprimido en %LOCALAPPDATA%\LectorBuild. El script genera una compilación de producción y copia el ejecutable al repositorio. El proyecto usa Tauri, Svelte, TypeScript, SQLite y PDF.js. Los archivos de prueba se generan en memoria con node smoke.mjs. La prueba usa Edge con una implementación simulada de los comandos de Tauri.

Con las dependencias instaladas, ejecuta en orden `npm run check`, `npm run build`, `node preview-gallery.mjs`, `node smoke.mjs` y `cargo test --locked --manifest-path src-tauri/Cargo.toml`. Las pruebas de interfaz usan datos simulados en Edge. Para validar una instalación real conviene comprobar con dos equipos la desconexión física del NAS y medir el consumo de WebView2 en sesiones prolongadas con documentos reales.

Para probar la interfaz después de compilar, ejecuta `node manga.test.mjs`. Las pruebas usan ilustraciones simuladas y no modifican tu biblioteca. Para generar las capturas con portadas propias puedes indicar en `MANGA_ART` la ruta de una hoja de 1536 × 1024 con seis celdas de 512 × 512, cuatro portadas y dos páginas de lectura.

Para generar el instalador y la versión portátil ejecuta `.\Empaquetar.ps1`. Las pruebas de red de conocimiento se ejecutan con `node --test network.test.mjs`.

## Créditos y recursos locales

Yachay utiliza Luna dorada Y1 Editorial en Windows, la barra lateral, la bienvenida y las actualizaciones. El original está en `assets/yachay-y1.png`. Ejecuta `node icon.mjs` en Windows con Edge para regenerar `public/yachay.png` y `src-tauri/icons/icon.ico` desde la misma imagen.

Las definiciones proceden de los colaboradores de [Wikcionario en español](https://es.wiktionary.org/), extraídas por [Kaikki y Wiktextract](https://kaikki.org/eswiktionary/Espa%C3%B1ol/index.html). La selección y reorganización de definiciones se comparte bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Se normalizaron las claves y se conservaron hasta cinco acepciones por entrada. Consulta la página e historial de cada término en Wikcionario. El script `node diccionario.mjs` regenera los fragmentos de public/lexico si faltan y requiere descargar el conjunto de datos. La compilación prepara el OCR local con Tesseract.js y los datos de idioma de @tesseract.js-data.

El traductor usa [Xenova/opus-mt-en-es](https://huggingface.co/Xenova/opus-mt-en-es), conversión ONNX cuantizada del modelo [Helsinki-NLP/opus-mt-en-es](https://huggingface.co/Helsinki-NLP/opus-mt-en-es), con Transformers.js y ONNX Runtime Web. Los archivos locales están en models/Xenova/opus-mt-en-es. Si faltan, ejecuta DescargarModelo.ps1 con acceso a Internet antes de probar o compilar.

Modelo local de representaciones multilingües sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 (Apache 2.0), versión ONNX cuantizada Xenova, revisión 2c4055b12046f11709e9df2c122e59ffbdc2f900. Se distribuye sin cambios con su licencia en models/Xenova/paraphrase-multilingual-MiniLM-L12-v2.
