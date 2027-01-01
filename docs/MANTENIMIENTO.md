# Yachay · Guía de mantenimiento

[Atlas visual](ARQUITECTURA.md) · [Diagramas técnicos](FLUJOS.md) · [Referencia de Rust](REFERENCIA.md) · [Guía de uso](../GUIA.md)

## Elegir un punto de entrada

| Quiero… | Empiezo aquí | Siguiente comprobación |
|---|---|---|
| Leer sin configurar toda la app | [Primera lectura](ARQUITECTURA.md#tema-1) | Abrir, avanzar, cerrar y reabrir |
| Cambiar de equipo | [Datos del perfil](ARQUITECTURA.md#tema-11) | Respaldar originales y ensayar la restauración |
| Entender una pantalla | [Bookshelf.svelte](../src/Bookshelf.svelte) | Buscar el valor de mode y el componente que se monta |
| Seguir una solicitud a Rust | [Registro de Tauri](../src-tauri/src/main.rs) | Buscar el nombre de invoke en la [referencia](REFERENCIA.md) |
| Evaluar una propuesta | [Hoja de ruta](../ROADMAP.md) | Distinguir una propuesta de lo publicado en el [historial](../CHANGELOG.md) |

## Recorrido práctico sin datos personales

Usa un perfil nuevo de prueba, sin carpeta de sincronización y con dos archivos pequeños que puedas copiar. Crea una carpeta de prueba distinta de tu biblioteca. Evita experimentar con una carpeta supervisada de uso diario.

1. Importa un EPUB y un PDF. Comprueba que cada uno aparece una vez. Marca un favorito y crea una colección llamada Ensayo.
2. Lee el segundo capítulo del EPUB, crea una nota reconocible y vuelve a Inicio. Abre el PDF, cambia de página y vuelve al catálogo.
3. Abre Cuaderno desde Más módulos. Localiza la nota y vuelve al fragmento. Reinicia Yachay y comprueba la página del PDF.
4. Personaliza Inicio y la barra por separado. Activa Favoritos en Inicio y retira su acceso de la barra. Verifica que los libros siguen marcados.
5. Desde Mi perfil crea una copia y restáurala en un perfil de nombre distinto. Verifica el favorito, la colección, la nota y la página. Compara los ajustes visuales por separado.
6. Si tienes un NAS de pruebas, guarda una copia sin conexión de un libro. Con Yachay instalado en el disco del equipo, prueba la lectura cuando esa carpeta de prueba esté inaccesible. Evita desconectar una unidad que otras tareas estén usando.

## Mapa del código

| Área | Punto de entrada | Dependencias útiles |
|---|---|---|
| Arranque | [main.rs](../src-tauri/src/main.rs) | [main.ts](../src/main.ts), [App.svelte](../src/App.svelte) |
| Vistas y portada | [Bookshelf.svelte](../src/Bookshelf.svelte) | [Exhibit](../src/Exhibit.svelte), [cache.ts](../src/cache.ts), [BookSheet](../src/BookSheet.svelte) |
| Inicio y barra | [Home](../src/Home.svelte) | [homeLayout](../src/homeLayout.ts), [sidebar](../src/sidebar.ts), [ModuleOrder](../src/ModuleOrder.svelte) |
| Apariencia | [ThemePicker](../src/ThemePicker.svelte) | [themes](../src/themes.ts), [identity.css](../src/identity.css), [uiMotion](../src/uiMotion.ts) |
| Lector | [App](../src/App.svelte) | [EPUB](../src/epub.ts), [PDF](../src/pdfRuntime.ts), [lectura](../src/reading.ts), [páginas](../src/pages.ts) |
| Manga y audio | [MangaReader](../src/MangaReader.svelte) | [manga.rs](../src-tauri/src/manga.rs), [AudioShelf](../src/AudioShelf.svelte), [audio.rs](../src-tauri/src/audio.rs) |
| Notas y vínculos | [Notebook](../src/Notebook.svelte) | [knowledge](../src/knowledge.ts), [Graph](../src/Graph.svelte) |
| Perfil y NAS | [workspace](../src/workspace.ts) | [profiles.rs](../src-tauri/src/profiles.rs), [nas.rs](../src-tauri/src/nas.rs), [sync.rs](../src-tauri/src/sync.rs) |
| Descargas | [Discover](../src/Discover.svelte) | [cola](../src/downloads.svelte.ts), [download.rs](../src-tauri/src/download.rs), [resume.rs](../src-tauri/src/resume.rs) |
| Modelos opcionales | [ModelModules](../src/ModelModules.svelte) | [manifiesto](../modulos.json), [modules.rs](../src-tauri/src/modules.rs), [trabajador](../src/inference.worker.ts) |
| Rendimiento | [Diagnostics](../src/Diagnostics.svelte) | [visibility](../src/visibility.ts), [performance.rs](../src-tauri/src/performance.rs) |

## Preparar un entorno Windows

Consulta los [requisitos de compilación](../README.md#compilar-en-windows). El script actual usa PowerShell, Node y npm, Rust para Windows GNU x64, WinLibs en %LOCALAPPDATA%\LectorBuild\mingw64 y Edge para Playwright. Usa las versiones de dependencias fijadas por package-lock.json y src-tauri/Cargo.lock. WebView2 es el entorno de ejecución de la interfaz de escritorio.

Desde la raíz de una copia de desarrollo ejecuta las comprobaciones en orden. En una copia nueva, npm.cmd ci instala las dependencias bloqueadas y reemplaza node_modules si ya existe. Los recursos de modelos y diccionario excluidos de Git se preparan aparte.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd run build
node smoke.mjs
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

Como alternativa, [Compilar.ps1](../Compilar.ps1) ya incluye esas comprobaciones, instala las dependencias si faltan y genera el ejecutable de producción. [Empaquetar.ps1](../Empaquetar.ps1) con -SoloPortable empaqueta el ejecutable existente. No ejecutes compilaciones simultáneas sobre dist ni ejecutes las pruebas de interfaz en paralelo si comparten archivos generados.

### Qué prueba elegir

| Cambio | Prueba desde la raíz | Verificación adicional |
|---|---|---|
| Navegación, temas o perfiles | `node smoke.mjs` | Reiniciar en WebView2 y probar el perfil secundario |
| Lector | `node reader.test.mjs` | EPUB con imágenes y PDF de texto y escaneado |
| Manga | `node manga.test.mjs` | Dos sentidos de lectura y cambio de tamaño |
| Catálogos y cola | `node web-import.test.mjs` | Destino de prueba, interrupción y reanudación |
| Grafo de notas | `node --test network.test.mjs` | Abrir vínculos entre libros diferentes |
| Rendimiento | `node performance.test.mjs` | Medir en Windows según la [guía](../GUIA.md#comparar-lectura-reposo-y-ventana-minimizada) |
| Rust o persistencia | `cargo test --locked --manifest-path src-tauri/Cargo.toml` | Restaurar una copia de prueba y comprobar integridad |

Las pruebas de interfaz con comandos simulados ayudan a reproducir casos de forma estable. Para validar el puente nativo, el sistema de archivos, los permisos del NAS o la mezcla entre equipos se necesita además el ejecutable real.

## Diagnóstico y recuperación

| Síntoma | Primera comprobación | Acción que conserva los datos |
|---|---|---|
| Una sección desapareció | Diseño actual de la barra | Ctrl + K, Más módulos o F6. Reincorpora el acceso |
| Un libro no abre | Ruta, permisos, tamaño y conexión | Abrir la copia o volver a vincular la ficha |
| El libro parece antiguo | Existe una copia sin conexión | Actualizar copia tras confirmar cuál es el original correcto |
| Faltan notas en otro equipo | Perfil, huella y modo ampliado | Guardar copias locales antes de actualizar en ambos equipos |
| No aparece texto en un PDF | Página escaneada sin capa de texto | Probar OCR en una página |
| La cola está detenida | Pausa, espacio libre, destino y conectividad | Recuperar el acceso y reanudar antes de descartar parciales |
| Falla un modelo | Estado y recursos de instalación | Revisar Modelos locales. Comprobar lectura básica independientemente |
| Pantalla en blanco | WebView2, DLL, permisos de datos y versión | Guardar el mensaje, comprobar la distribución completa y probar otro perfil si es posible |

### Límites que explican errores

- [nas.rs](../src-tauri/src/nas.rs) comprueba que la fuente leída por rangos no esté vacía ni supere 256 MiB. Rechaza intervalos mayores que 1 MiB o fuera del archivo. La versión del archivo debe coincidir con la consultada al abrir.
- [epubArchive.ts](../src/epubArchive.ts) limita el EPUB descomprimido a 200 MiB, 32 MiB por entrada y 50 000 entradas de archivo.
- [manga.rs](../src-tauri/src/manga.rs) establece 5 000 páginas y 32 MiB por página.
- [main.rs](../src-tauri/src/main.rs) valida el tamaño del JSON recibido por catalog y mark. Los límites son 500 000 y 100 000 bytes, respectivamente.

### Qué conservar al liberar espacio

Guarda originales, descargas terminadas, perfiles, copias de seguridad y preferencias. Una descarga puede ser el único ejemplar de una obra. Si el portátil está en una carpeta de versión, revisa Datos y portable.flag antes de tocarla. Para retirar copias locales, índices o parciales usa los controles correspondientes y comprueba que puedes volver a obtener el original.

## Mantener el atlas

1. Actualiza [ARQUITECTURA.md](ARQUITECTURA.md) cuando cambie un flujo. Cada ficha usa seis nodos A–F, dos líneas por nodo y aristas simples. El orden de letras fija dos filas en la edición sin conexión.
2. Revisa [FLUJOS.md](FLUJOS.md) cuando cambien los estados o intercambios. En [generar.mjs](generar.mjs) actualiza descriptions y entities si incorporas comandos o tablas. El generador lee las declaraciones de Rust mediante patrones. Si cambia la sintaxis de registro o del SQL, revisa esos patrones.
3. Ejecuta `node docs/generar.mjs --pdf` con Edge y las dependencias instaladas. Sin --pdf, Node genera la referencia Markdown y el atlas HTML sin arrancar el navegador. Revisa el índice, los enlaces, las flechas y los ejemplos antes de publicar.
4. El generador contrasta el inventario con el registro de Tauri y las sentencias de creación de tablas. La edición PDF comprueba desbordamientos, etiquetas, búsqueda y ancho móvil. La exactitud de las explicaciones requiere revisión humana.
5. Los enlaces al código de la edición sin conexión apuntan a la etiqueta indicada. El PDF del atlas requiere una excepción específica en .gitignore porque los libros PDF de usuario se excluyen del repositorio.
