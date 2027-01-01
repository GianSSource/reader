# Yachay v1.2.5 · Referencia técnica

[Atlas](ARQUITECTURA.md) · [Flujos técnicos](FLUJOS.md) · [Guía](../GUIA.md)

El registro de Tauri en [main.rs](../src-tauri/src/main.rs) expone **58 comandos**. Las firmas son de Rust. Tauri inyecta State, AppHandle y ventanas. Los parámetros de la interfaz pueden usar camelCase. El protocolo folioaudio se registra aparte.

## Catálogo e importación

### [library](../src-tauri/src/main.rs#L44)

Listar libros por actividad con tiempo y número de marcas. [main.rs · línea 44](../src-tauri/src/main.rs#L44)

    fn library(db: State<Db>) -> Result<Vec<LibraryRow>>

### [import_books](../src-tauri/src/organize.rs#L221)

Elegir archivos o carpeta, informar del progreso e importar. [organize.rs · línea 221](../src-tauri/src/organize.rs#L221)

    async fn import_books(db: State<'_, Db>, folder: bool, progress: tauri::ipc::Channel<Progress>) -> Result<Option<Report>>

### [details](../src-tauri/src/main.rs#L121)

Recuperar las fichas ligeras desde summaries. [main.rs · línea 121](../src-tauri/src/main.rs#L121)

    fn details(db: State<Db>) -> Result<std::collections::HashMap<i64, String>>

### [load_cover](../src-tauri/src/main.rs#L76)

Leer la portada incluida en la ficha de un libro. [main.rs · línea 76](../src-tauri/src/main.rs#L76)

    fn load_cover(db: State<Db>, id: i64) -> Result<String>

### [catalog](../src-tauri/src/main.rs#L132)

Guardar los datos de la ficha en JSON. [main.rs · línea 132](../src-tauri/src/main.rs#L132)

    fn catalog(db: State<Db>, id: i64, data: String) -> Result<()>

### [update](../src-tauri/src/main.rs#L56)

Escribir posición, total y favorito. [main.rs · línea 56](../src-tauri/src/main.rs#L56)

    fn update(db: State<Db>, id: i64, pos: i64, total: i64, fav: bool) -> Result<()>

### [forget](../src-tauri/src/main.rs#L67)

Retirar la copia local y el registro del libro. [main.rs · línea 67](../src-tauri/src/main.rs#L67)

    fn forget(db: State<Db>, home: State<Home>, id: i64) -> Result<()>

### [shelves](../src-tauri/src/organize.rs#L9)

Listar colecciones manuales. [organize.rs · línea 9](../src-tauri/src/organize.rs#L9)

    fn shelves(db: State<Db>) -> Result<Vec<String>>

### [create_shelf](../src-tauri/src/organize.rs#L18)

Crear una colección por nombre. [organize.rs · línea 18](../src-tauri/src/organize.rs#L18)

    fn create_shelf(db: State<Db>, name: String) -> Result<()>

### [delete_shelf](../src-tauri/src/organize.rs#L45)

Eliminar la colección y retirar sus asociaciones. [organize.rs · línea 45](../src-tauri/src/organize.rs#L45)

    fn delete_shelf(db: State<Db>, name: String) -> Result<()>

### [compare_books](../src-tauri/src/smart.rs#L105)

Comparar libros candidatos a duplicados. [smart.rs · línea 105](../src-tauri/src/smart.rs#L105)

    async fn compare_books(home: State<'_, Home>) -> Result<Value>

### [batch_catalog](../src-tauri/src/smart.rs#L53)

Aplicar cambios de ficha en lote. [smart.rs · línea 53](../src-tauri/src/smart.rs#L53)

    async fn batch_catalog(home: State<'_, Home>, ids: Vec<i64>, fields: BTreeMap<String, String>) -> Result<()>

## Lectura y cuaderno

### [book_range](../src-tauri/src/nas.rs#L600)

Consultar longitud y versión o pedir un intervalo de bytes. [nas.rs · línea 600](../src-tauri/src/nas.rs#L600)

    async fn book_range(db: State<'_, Db>, home: State<'_, Home>, id: i64, version: Option<String>, begin: u64, end: u64) -> Result<tauri::ipc::Response>

### [read_book](../src-tauri/src/nas.rs#L51)

Obtener el archivo completo del libro. [nas.rs · línea 51](../src-tauri/src/nas.rs#L51)

    async fn read_book(db: State<'_, Db>, home: State<'_, Home>, id: i64) -> Result<tauri::ipc::Response>

### [epub_spot](../src-tauri/src/sync.rs#L87)

Consultar o guardar la posición relativa del capítulo. [sync.rs · línea 87](../src-tauri/src/sync.rs#L87)

    fn epub_spot(db: State<Db>, id: i64, pos: i64, fraction: Option<f64>) -> Result<Option<f64>>

### [reading_time](../src-tauri/src/organize.rs#L78)

Registrar tiempo de lectura por libro. [organize.rs · línea 78](../src-tauri/src/organize.rs#L78)

    fn reading_time(db: State<Db>, id: i64, seconds: i64) -> Result<()>

### [activity](../src-tauri/src/main.rs#L373)

Consultar actividad para estadísticas. [main.rs · línea 373](../src-tauri/src/main.rs#L373)

    fn activity(db: State<Db>) -> Result<Vec<(i64, String, i64)>>

### [marks](../src-tauri/src/main.rs#L279)

Recuperar las marcas de un libro. [main.rs · línea 279](../src-tauri/src/main.rs#L279)

    fn marks(db: State<Db>, id: i64) -> Result<Vec<String>>

### [mark](../src-tauri/src/main.rs#L165)

Guardar o retirar una marca identificada por uid. [main.rs · línea 165](../src-tauri/src/main.rs#L165)

    fn mark(db: State<Db>, id: i64, uid: String, body: Option<String>) -> Result<()>

### [highlight](../src-tauri/src/main.rs#L170)

Buscar un fragmento destacado para Inicio. [main.rs · línea 170](../src-tauri/src/main.rs#L170)

    fn highlight(db: State<Db>) -> Result<Option<(i64, String)>>

### [notebook](../src-tauri/src/main.rs#L184)

Listar las marcas de todos los libros. [main.rs · línea 184](../src-tauri/src/main.rs#L184)

    fn notebook(db: State<Db>) -> Result<Vec<(i64, String)>>

### [export_notes](../src-tauri/src/main.rs#L292)

Escribir el contenido de las notas en un archivo. [main.rs · línea 292](../src-tauri/src/main.rs#L292)

    async fn export_notes(content: String) -> Result<bool>

### [export_obsidian](../src-tauri/src/main.rs#L195)

Exportar notas por libro a una carpeta elegida. [main.rs · línea 195](../src-tauri/src/main.rs#L195)

    async fn export_obsidian(files: Vec<(i64, String)>) -> Result<Option<String>>

## Perfiles y almacenamiento

### [preferences](../src-tauri/src/profiles.rs#L110)

Consultar el perfil, los directorios y los ajustes. [profiles.rs · línea 110](../src-tauri/src/profiles.rs#L110)

    fn preferences(home: State<Home>) -> Result<Value>

### [folder_setting](../src-tauri/src/profiles.rs#L116)

Configurar ubicaciones del perfil. [profiles.rs · línea 116](../src-tauri/src/profiles.rs#L116)

    async fn folder_setting(home: State<'_, Home>, kind: String, remove: Option<String>) -> Result<()>

### [choose_profile](../src-tauri/src/profiles.rs#L239)

Transferir el control al perfil elegido o crear uno. [profiles.rs · línea 239](../src-tauri/src/profiles.rs#L239)

    async fn choose_profile(app: tauri::AppHandle, home: State<'_, Home>, name: String, mode: String) -> Result<bool>

### [backup](../src-tauri/src/main.rs#L400)

Guardar una copia de la base activa. [main.rs · línea 400](../src-tauri/src/main.rs#L400)

    async fn backup(home: State<'_, Home>) -> Result<String>

### [offline](../src-tauri/src/nas.rs#L115)

Consultar y gestionar copias sin conexión. [nas.rs · línea 115](../src-tauri/src/nas.rs#L115)

    async fn offline(home: State<'_, Home>, id: i64, action: String) -> Result<Value>

### [audit_library](../src-tauri/src/nas.rs#L372)

Revisar rutas y huellas de la biblioteca. [nas.rs · línea 372](../src-tauri/src/nas.rs#L372)

    async fn audit_library(home: State<'_, Home>) -> Result<Value>

### [relink](../src-tauri/src/nas.rs#L383)

Seleccionar otra ruta para una ficha existente. [nas.rs · línea 383](../src-tauri/src/nas.rs#L383)

    async fn relink(home: State<'_, Home>, id: i64) -> Result<bool>

### [maintain](../src-tauri/src/exchange.rs#L119)

Revisar carpetas y sincronizar el avance básico. [exchange.rs · línea 119](../src-tauri/src/exchange.rs#L119)

    async fn maintain(home: State<'_, Home>) -> Result<(String, bool)>

### [sync_profile](../src-tauri/src/sync.rs#L455)

Intercambiar los cambios del perfil ampliado. [sync.rs · línea 455](../src-tauri/src/sync.rs#L455)

    async fn sync_profile(home: State<'_, Home>, prefs: Values, folder: String) -> Result<(usize, Values)>

## Catálogos y descargas

### [web_catalog](../src-tauri/src/download.rs#L479)

Solicitar el contenido de una fuente web. [download.rs · línea 479](../src-tauri/src/download.rs#L479)

    async fn web_catalog(url: String, slot: Option<usize>, progress: tauri::ipc::Channel<u64>) -> Result<Value>

### [web_import](../src-tauri/src/download.rs#L452)

Resolver un recurso y procesar la descarga. [download.rs · línea 452](../src-tauri/src/download.rs#L452)

    async fn web_import(home: State<'_, Home>, url: String, label: String, hints: Option<Hints>, progress: tauri::ipc::Channel<u64>) -> Result<Value>

### [web_cancel](../src-tauri/src/download.rs#L532)

Solicitar la interrupción de la transferencia. [download.rs · línea 532](../src-tauri/src/download.rs#L532)

    fn web_cancel(catalog: Option<bool>, pause: Option<bool>, slot: Option<usize>)

### [web_discard](../src-tauri/src/download.rs#L521)

Descartar los datos parciales de una URL. [download.rs · línea 521](../src-tauri/src/download.rs#L521)

    fn web_discard(home: State<Home>, url: String) -> Result<()>

### [web_browser](../src-tauri/src/download.rs#L549)

Abrir una dirección admitida en el navegador. [download.rs · línea 549](../src-tauri/src/download.rs#L549)

    fn web_browser(url: String) -> Result<()>

### [download_storage](../src-tauri/src/download_storage.rs#L271)

Consultar o modificar el destino y los temporales. [download_storage.rs · línea 271](../src-tauri/src/download_storage.rs#L271)

    async fn download_storage(app: tauri::AppHandle, action: String) -> Result<Value>

### [open_library](../src-tauri/src/online.rs#L91)

Buscar por ISBN o datos bibliográficos. [online.rs · línea 91](../src-tauri/src/online.rs#L91)

    async fn open_library(isbn: String, title: String, author: String) -> Result<Value>

### [open_cover](../src-tauri/src/online.rs#L107)

Pedir una portada por identificador. [online.rs · línea 107](../src-tauri/src/online.rs#L107)

    async fn open_cover(id: u32) -> Result<tauri::ipc::Response>

## Multimedia y modelos

### [manga_folder](../src-tauri/src/manga.rs#L248)

Preparar un tomo desde una carpeta de imágenes. [manga.rs · línea 248](../src-tauri/src/manga.rs#L248)

    async fn manga_folder(home: State<'_, Home>, db: State<'_, Db>) -> Result<Option<bool>>

### [manga_read](../src-tauri/src/manga.rs#L182)

Consultar un tomo o extraer una de sus páginas. [manga.rs · línea 182](../src-tauri/src/manga.rs#L182)

    async fn manga_read(db: State<'_, Db>, home: State<'_, Home>, id: i64, index: Option<usize>) -> Result<tauri::ipc::Response>

### [add_audio](../src-tauri/src/audio.rs#L17)

Seleccionar archivos de audio para la biblioteca. [audio.rs · línea 17](../src-tauri/src/audio.rs#L17)

    async fn add_audio(db: State<'_, Db>) -> Result<usize>

### [audio_list](../src-tauri/src/audio.rs#L47)

Consultar los audiolibros registrados. [audio.rs · línea 47](../src-tauri/src/audio.rs#L47)

    fn audio_list(db: State<Db>) -> Result<Vec<serde_json::Value>>

### [audio_save](../src-tauri/src/audio.rs#L56)

Guardar el progreso y duración de audio. [audio.rs · línea 56](../src-tauri/src/audio.rs#L56)

    fn audio_save(db: State<Db>, id: i64, position: f64, duration: f64) -> Result<()>

### [audio_remove](../src-tauri/src/audio.rs#L70)

Retirar el registro del audiolibro. [audio.rs · línea 70](../src-tauri/src/audio.rs#L70)

    fn audio_remove(db: State<Db>, id: i64) -> Result<()>

### [speech](../src-tauri/src/voice.rs#L78)

Controlar la lectura con voces del sistema. [voice.rs · línea 78](../src-tauri/src/voice.rs#L78)

    async fn speech(state: State<'_, std::sync::OnceLock<Speaker>>, op: String, text: String, idx: i32, rate: i32) -> Answer

### [index_scan](../src-tauri/src/fulltext.rs#L252)

Consultar, buscar o mantener el índice local. [fulltext.rs · línea 252](../src-tauri/src/fulltext.rs#L252)

    async fn index_scan(home: State<'_, Home>, db: State<'_, Db>, mode: String, lang: String, query: Option<Vec<f32>>, only: Option<i64>) -> Result<Value>

### [index_store](../src-tauri/src/fulltext.rs#L308)

Escribir fragmentos y vectores de un libro. [fulltext.rs · línea 308](../src-tauri/src/fulltext.rs#L308)

    async fn index_store(home: State<'_, Home>, db: State<'_, Db>, id: i64, stamp: String, lang: String, parts: Vec<Chunk>) -> Result<()>

### [model_file](../src-tauri/src/main.rs#L358)

Leer un recurso del modelo instalado. [main.rs · línea 358](../src-tauri/src/main.rs#L358)

    async fn model_file(name: String) -> Result<tauri::ipc::Response>

### [local_ai](../src-tauri/src/intelligence.rs#L119)

Solicitar o cancelar una respuesta local. [intelligence.rs · línea 119](../src-tauri/src/intelligence.rs#L119)

    async fn local_ai(request: u64, prompt: String, cancel: bool) -> Result<String, String>

### [ai_modules](../src-tauri/src/modules.rs#L126)

Consultar o instalar los recursos opcionales. [modules.rs · línea 126](../src-tauri/src/modules.rs#L126)

    async fn ai_modules(install_group: Option<String>) -> Result<Vec<String>, String>

## Ventana y mantenimiento

### [fullscreen](../src-tauri/src/main.rs#L288)

Activar o salir de la pantalla completa. [main.rs · línea 288](../src-tauri/src/main.rs#L288)

    fn fullscreen(window: tauri::WebviewWindow, enabled: bool) -> Result<()>

### [window_action](../src-tauri/src/main.rs#L446)

Ejecutar una acción de ventana. [main.rs · línea 446](../src-tauri/src/main.rs#L446)

    async fn window_action(window: tauri::WebviewWindow, op: String) -> Result<()>

### [square_frame](../src-tauri/src/corners.rs#L4)

Consultar si la ventana requiere esquinas rectas. [corners.rs · línea 4](../src-tauri/src/corners.rs#L4)

    fn square_frame(window: tauri::WebviewWindow) -> super::Result<bool>

### [performance_sample](../src-tauri/src/performance.rs#L127)

Obtener una muestra de rendimiento. [performance.rs · línea 127](../src-tauri/src/performance.rs#L127)

    async fn performance_sample(window: tauri::WebviewWindow, detail: bool) -> Result<serde_json::Value>

### [check_updates](../src-tauri/src/updates.rs#L41)

Consultar etiquetas estables de GitHub. [updates.rs · línea 41](../src-tauri/src/updates.rs#L41)

    async fn check_updates() -> Result<Value>

### [open_version](../src-tauri/src/updates.rs#L47)

Abrir el enlace de la versión seleccionada. [updates.rs · línea 47](../src-tauri/src/updates.rs#L47)

    fn open_version(tag: String, download: bool) -> Result<()>

## Tablas SQLite

Las tablas de sincronización pueden crearse al activar la función. options pertenece a preferencias.sqlite. Las demás pertenecen a la base del perfil.

| Tabla | Campos | Uso |
|---|---|---|
| [books](../src-tauri/src/main.rs#L110) | id, path, title, kind, pos, total, fav, touched | Identidad, ruta, título, formato, avance y favorito. |
| [details](../src-tauri/src/main.rs#L110) | book_id, data | Ficha completa como JSON, incluida la portada. |
| [summaries](../src-tauri/src/main.rs#L110) | book_id, data | Ficha ligera derivada de details para cargar la biblioteca. |
| [marks](../src-tauri/src/main.rs#L110) | book_id, uid, body | Anotaciones y marcas por libro e identificador. |
| [reading](../src-tauri/src/main.rs#L110) | book_id, seconds | Segundos acumulados por libro. |
| [activity](../src-tauri/src/main.rs#L110) | book_id, day, seconds, last_seen | Tiempo y última actividad por libro y día. |
| [positions](../src-tauri/src/main.rs#L110) | book_id, stamp | Marca temporal de cambios de posición. |
| [epub_spots](../src-tauri/src/main.rs#L108) | book_id, pos, fraction, remote | Fracción de lectura por capítulo y estado remoto. |
| [shelves](../src-tauri/src/main.rs#L110) | name | Nombres de las colecciones manuales. |
| [fingerprints](../src-tauri/src/main.rs#L110) | id, time, hash | Huella de contenido por libro y estado del archivo. |
| [scan_cache](../src-tauri/src/main.rs#L118) | path, time, hash | Huellas conocidas al explorar rutas. |
| [ignored](../src-tauri/src/main.rs#L118) | path | Rutas retiradas para evitar incorporaciones automáticas. |
| [audiobooks](../src-tauri/src/main.rs#L109) | id, path, title, position, duration, touched | Archivos de audio, duración y avance. |
| [audio_hash](../src-tauri/src/sync.rs#L301) | id, stamp, hash | Huellas de los audiolibros para sincronizar. |
| [sync_state](../src-tauri/src/sync.rs#L300) | scope, data | Estado del último intercambio por ámbito. |
| [options](../src-tauri/src/profiles.rs#L29) | profile, k, v | Opciones en preferencias.sqlite, separadas por perfil y clave. |

La vista light_details produce la representación ligera. Los disparadores cache_detail, remember, unignore y progress mantienen información derivada al insertar, eliminar o actualizar. Consulta la inicialización en [main.rs](../src-tauri/src/main.rs).
