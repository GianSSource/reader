#![windows_subsystem = "windows"]
use rusqlite::{params, Connection};
use std::{path::PathBuf, sync::Mutex};
use tauri::{Manager, State};
type Db = Mutex<Connection>;
type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
mod audio;
mod download;
mod manga;
mod corners;
mod smart;
mod sync;
mod fulltext;
mod intelligence;
mod modules;
mod nas;
mod performance;
mod online;
mod updates;
mod organize;
use nas::read_book;
mod profiles;
mod voice;
use profiles::*;
mod exchange;
use exchange::maintain;
use organize::*;
use voice::speech;
#[derive(serde::Serialize)]
struct LibraryRow {
    id: i64,
    title: String,
    kind: String,
    pos: i64,
    total: i64,
    fav: bool,
    seconds: i64,
    notes: i64,
}
#[tauri::command]
fn library(db: State<Db>) -> Result<Vec<LibraryRow>> {
    let conn = db.lock().map_err(err)?;
    let mut q = conn
        .prepare("SELECT id,title,kind,pos,total,fav,coalesce((SELECT seconds FROM reading WHERE book_id=books.id),0),(SELECT count(*) FROM marks WHERE book_id=books.id) FROM books ORDER BY touched DESC,id DESC")
        .map_err(err)?;
    let rows = q.query_map([], |r| Ok(LibraryRow {
        id: r.get(0)?, title: r.get(1)?, kind: r.get(2)?, pos: r.get(3)?,
        total: r.get(4)?, fav: r.get(5)?, seconds: r.get(6)?, notes: r.get(7)?,
    })).map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}
#[tauri::command]
fn update(db: State<Db>, id: i64, pos: i64, total: i64, fav: bool) -> Result<()> {
    db.lock()
        .map_err(err)?
        .execute(
            "UPDATE books SET pos=?,total=?,fav=?,touched=CASE WHEN fav<>? THEN touched ELSE unixepoch() END WHERE id=?",
            params![pos, total, fav, fav, id],
        )
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
fn forget(db: State<Db>, home: State<Home>, id: i64) -> Result<()> {
    nas::unpin(&home.file(), id)?;
    db.lock()
        .map_err(err)?
        .execute("DELETE FROM books WHERE id=?", [id])
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
fn load_cover(db: State<Db>, id: i64) -> Result<String> {
    db.lock()
        .map_err(err)?
        .query_row(
            "SELECT json_extract(data,'$.cover') FROM details WHERE book_id=?",
            [id],
            |r| r.get(0),
        )
        .map_err(err)
}
fn insert_book(tx: &Connection, p: &std::path::Path) -> Result<()> {
    let kind = p
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    if !manga::FORMATS.contains(&kind.as_str()) {
        return Ok(());
    }
    tx.execute(
        "INSERT OR IGNORE INTO books(path,title,kind) VALUES(?,?,?)",
        params![
            p.to_string_lossy(),
            p.file_stem().unwrap_or_default().to_string_lossy(),
            kind
        ],
    )
    .map_err(err)?;

    Ok(())
}
fn initialize(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS epub_spots(book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,pos INTEGER NOT NULL,fraction REAL NOT NULL,remote INTEGER NOT NULL);")?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS audiobooks(id INTEGER PRIMARY KEY AUTOINCREMENT,path TEXT UNIQUE NOT NULL,title TEXT NOT NULL,position REAL DEFAULT 0,duration REAL DEFAULT 0,touched REAL DEFAULT 0);")?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY AUTOINCREMENT,path TEXT UNIQUE,title TEXT,kind TEXT,pos INTEGER DEFAULT 0,total INTEGER DEFAULT 0,fav INTEGER DEFAULT 0,touched INTEGER DEFAULT 0); PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS details(book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS marks(book_id INTEGER REFERENCES books(id) ON DELETE CASCADE, uid TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(book_id,uid)); CREATE TABLE IF NOT EXISTS shelves(name TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS reading(book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE, seconds INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS activity(book_id INTEGER REFERENCES books(id) ON DELETE CASCADE, day TEXT, seconds INTEGER DEFAULT 0, last_seen INTEGER, PRIMARY KEY(book_id,day));CREATE TABLE IF NOT EXISTS positions(book_id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,stamp INTEGER);CREATE TABLE IF NOT EXISTS fingerprints(id INTEGER PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,time TEXT,hash TEXT);CREATE TABLE IF NOT EXISTS summaries(book_id INTEGER PRIMARY KEY REFERENCES details(book_id) ON DELETE CASCADE,data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS books_recent ON books(touched DESC,id DESC);
CREATE INDEX IF NOT EXISTS activity_recent ON activity(last_seen DESC,book_id);
CREATE VIEW IF NOT EXISTS light_details AS SELECT book_id,CASE WHEN json_valid(data) AND length(json_extract(data,'$.cover'))>0 THEN json_set(data,'$.cover','local:'||book_id) ELSE data END FROM details;
CREATE TRIGGER IF NOT EXISTS cache_detail AFTER INSERT ON details BEGIN
 INSERT OR REPLACE INTO summaries SELECT * FROM light_details WHERE book_id=NEW.book_id;
END;
INSERT OR IGNORE INTO summaries SELECT * FROM light_details WHERE book_id NOT IN (SELECT book_id FROM summaries);
CREATE TABLE IF NOT EXISTS scan_cache(path TEXT PRIMARY KEY,time TEXT,hash TEXT);CREATE TABLE IF NOT EXISTS ignored(path TEXT PRIMARY KEY);CREATE TRIGGER IF NOT EXISTS remember AFTER DELETE ON books BEGIN INSERT OR IGNORE INTO ignored VALUES(OLD.path);END;CREATE TRIGGER IF NOT EXISTS unignore AFTER INSERT ON books BEGIN DELETE FROM ignored WHERE path=NEW.path;END;CREATE TRIGGER IF NOT EXISTS progress AFTER UPDATE OF pos,total ON books WHEN OLD.fav=NEW.fav BEGIN INSERT OR REPLACE INTO positions VALUES(NEW.id,CAST(unixepoch('subsec')*1000 AS INTEGER));END;")
}
#[tauri::command]
fn details(db: State<Db>) -> Result<std::collections::HashMap<i64, String>> {
    let conn = db.lock().map_err(err)?;
    let mut stmt = conn
        .prepare("SELECT book_id,data FROM summaries")
        .map_err(err)?;
    let rows = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}
#[tauri::command]
fn catalog(db: State<Db>, id: i64, data: String) -> Result<()> {
    if data.len() > 500000 {
        return Err("Portada demasiado grande".into());
    }
    db.lock()
        .map_err(err)?
        .execute(
            "INSERT OR REPLACE INTO details VALUES(?,?)",
            params![id, data],
        )
        .map_err(err)?;
    Ok(())
}
fn change(conn: &Connection, id: i64, uid: &str, body: Option<&str>) -> Result<()> {
    if let Some(data) = body {
        if data.len() > 100000 {
            return Err("La anotación es demasiado larga".into());
        }
        conn.execute(
            "INSERT OR REPLACE INTO marks VALUES(?,?,?)",
            params![id, uid, data],
        )
        .map_err(err)?;
    } else {
        conn.execute(
            "DELETE FROM marks WHERE book_id=? AND uid=?",
            params![id, uid],
        )
        .map_err(err)?;
    }
    Ok(())
}
#[tauri::command]
fn mark(db: State<Db>, id: i64, uid: String, body: Option<String>) -> Result<()> {
    let conn = db.lock().map_err(err)?;
    change(&conn, id, &uid, body.as_deref())
}
#[tauri::command]
fn highlight(db: State<Db>) -> Result<Option<(i64, String)>> {
    use rusqlite::OptionalExtension;
    let conn = db.lock().map_err(err)?;
    conn.query_row(
        "SELECT book_id,substr(json_extract(body,'$.quote'),1,260) FROM marks
         WHERE CASE WHEN json_valid(body) THEN length(trim(json_extract(body,'$.quote'))) > 0 END
         ORDER BY rowid DESC LIMIT 1",
        [],
        |row| Ok((row.get(0)?, row.get(1)?)),
    )
    .optional()
    .map_err(err)
}
#[tauri::command]
fn notebook(db: State<Db>) -> Result<Vec<(i64, String)>> {
    let conn = db.lock().map_err(err)?;
    let mut stmt = conn
        .prepare("SELECT book_id,body FROM marks ORDER BY rowid DESC")
        .map_err(err)?;
    let rows = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}
#[tauri::command]
async fn export_obsidian(files: Vec<(i64, String)>) -> Result<Option<String>> {
    let Some(folder) = rfd::AsyncFileDialog::new()
        .set_title("Selecciona tu bóveda de Obsidian")
        .pick_folder()
        .await
    else {
        return Ok(None);
    };
    let root = folder.path().to_owned();
    tauri::async_runtime::spawn_blocking(move || {
        write_notebook(&root, files).map(|p| Some(p.display().to_string()))
    })
    .await
    .map_err(err)?
}
fn write_notebook(root: &std::path::Path, files: Vec<(i64, String)>) -> Result<PathBuf> {
    use std::{fs, io::Write};
    let mut i = 1;
    let path = loop {
        let p = root.join(format!("Yachay-{i:03}"));
        match fs::create_dir(&p) {
            Ok(()) => break p,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => i += 1,
            Err(e) => return Err(err(e)),
        }
    };
    for (id, body) in files {
        let name = if id == 0 {
            "Índice.md".to_string()
        } else {
            format!("Libro-{id}.md")
        };
        let data = body.replace(
            "[[{{FOLIO_FOLDER}}/Libro-",
            &format!("[[Yachay-{i:03}/Libro-"),
        );
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(path.join(name))
            .and_then(|mut f| f.write_all(data.as_bytes()))
            .map_err(|e| format!("Exportación incompleta en {}. {e}", path.display()))?;
    }
    Ok(path)
}
#[test]
fn separate_notebooks() {
    use std::fs;
    let root = std::env::temp_dir().join(format!(
        "folio-test-{}-{:?}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&root).unwrap();
    for n in 1..=2 {
        let dir = write_notebook(
            &root,
            vec![
                (0, "[[{{FOLIO_FOLDER}}/Libro-3]]".into()),
                (3, "Café [[{{FOLIO_FOLDER}}/Libro-4#Nota 2]]".into()),
            ],
        )
        .unwrap();
        for (file, expected) in [
            ("Índice.md", format!("[[Yachay-{n:03}/Libro-3]]")),
            (
                "Libro-3.md",
                format!("Café [[Yachay-{n:03}/Libro-4#Nota 2]]"),
            ),
        ] {
            let p = dir.join(file);
            assert_eq!(fs::read_to_string(&p).unwrap(), expected);
            fs::remove_file(p).unwrap();
        }
    }
    for n in 1..=2 {
        fs::remove_dir(root.join(format!("Yachay-{n:03}"))).unwrap();
    }
    fs::remove_dir(root).unwrap();
}
#[tauri::command]
fn marks(db: State<Db>, id: i64) -> Result<Vec<String>> {
    let conn = db.lock().map_err(err)?;
    let mut stmt = conn
        .prepare("SELECT body FROM marks WHERE book_id=? ORDER BY rowid")
        .map_err(err)?;
    let rows = stmt.query_map([id], |r| r.get(0)).map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}
#[tauri::command]
fn fullscreen(window: tauri::WebviewWindow, enabled: bool) -> Result<()> {
    window.set_fullscreen(enabled).map_err(err)
}
#[tauri::command]
async fn export_notes(content: String) -> Result<bool> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .add_filter("Markdown", &["md"])
        .set_file_name("Anotaciones.md")
        .save_file()
        .await
    else {
        return Ok(false);
    };
    if !file
        .path()
        .extension()
        .is_some_and(|x| x.eq_ignore_ascii_case("md"))
    {
        return Err("Selecciona un archivo .md".into());
    }
    file.write(content.as_bytes()).await.map_err(err)?;
    Ok(true)
}
fn model_path(name: &str) -> Result<PathBuf> {
    if name == "runtime" {
        return Ok(PathBuf::from("models/runtime/ort.wasm"));
    }
    if let Some(file) = name.strip_prefix("semantic/") {
        if !matches!(
            file,
            "config.json"
                | "tokenizer_config.json"
                | "tokenizer.json"
                | "onnx/model_quantized.onnx"
        ) {
            return Err("Archivo de búsqueda desconocido".into());
        }
        return Ok(PathBuf::from("models/Xenova/paraphrase-multilingual-MiniLM-L12-v2").join(file));
    }
    if !matches!(
        name,
        "config.json"
            | "generation_config.json"
            | "tokenizer_config.json"
            | "tokenizer.json"
            | "onnx/encoder_model_quantized.onnx"
            | "onnx/decoder_model_merged_quantized.onnx"
    ) {
        return Err("Archivo desconocido".into());
    }
    Ok(PathBuf::from("models/Xenova/opus-mt-en-es").join(name))
}
#[test]
fn bundled_models_only() {
    assert!(model_path("semantic/onnx/model_quantized.onnx")
        .unwrap()
        .ends_with("onnx/model_quantized.onnx"));
    assert!(model_path("config.json")
        .unwrap()
        .ends_with("opus-mt-en-es/config.json"));
    for path in [
        "semantic/../config.json",
        "semantic/config.json.bak",
        "semantic/onnx/encoder_model_quantized.onnx",
        "unknown",
    ] {
        assert!(model_path(path).is_err())
    }
}
#[tauri::command]
async fn model_file(name: String) -> Result<tauri::ipc::Response> {
    let base = std::env::current_exe()
        .map_err(err)?
        .parent()
        .ok_or("Sin directorio")?
        .join(model_path(&name)?);
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::read(base)
            .map(tauri::ipc::Response::new)
            .map_err(|_| "Instala el módulo en Configuración → Aplicación → Modelos locales".to_string())
    })
    .await
    .map_err(err)?
}
#[tauri::command]
fn activity(db: State<Db>) -> Result<Vec<(i64, String, i64)>> {
    let conn = db.lock().map_err(err)?;
    let mut q = conn
        .prepare("SELECT book_id,day,seconds FROM activity ORDER BY last_seen DESC,book_id")
        .map_err(err)?;
    let rows = q
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}
fn snapshot(db: &Connection, path: &std::path::Path) -> Result<()> {
    if path.exists() {
        return Err("Ya existe una copia con ese nombre".into());
    }
    db.execute("VACUUM INTO ?1", [path.to_string_lossy()])
        .map_err(err)?;
    let dest = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(err)?;
    let result: String = dest
        .query_row("PRAGMA quick_check", [], |r| r.get(0))
        .map_err(err)?;
    if result != "ok" {
        return Err(result);
    }
    Ok(())
}
#[tauri::command]
async fn backup(home: State<'_, Home>) -> Result<String> {
    let Some(dir) = rfd::AsyncFileDialog::new().pick_folder().await else {
        return Ok(String::new());
    };
    let src = home.file();
    tauri::async_runtime::spawn_blocking(move || {
        let db = Connection::open_with_flags(src, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(err)?;
        let name: String = db
            .query_row(
                "SELECT strftime('Yachay-%Y%m%d-%H%M%S.sqlite','now','localtime')",
                [],
                |r| r.get(0),
            )
            .map_err(err)?;
        let target = dir.path().join(name);
        snapshot(&db, &target)?;
        Ok(target.to_string_lossy().into_owned())
    })
    .await
    .map_err(err)?
}
#[test]
fn verified_backup() {
    let db = Connection::open_in_memory().unwrap();
    initialize(&db).unwrap();
    insert_book(&db, std::path::Path::new("a.pdf")).unwrap();
    change(&db, 1, "m", Some("nota")).unwrap();
    let path = std::env::temp_dir().join(format!("folio-copy-{}.sqlite", std::process::id()));
    snapshot(&db, &path).unwrap();
    assert!(snapshot(&db, &path).is_err());
    {
        let copy =
            Connection::open_with_flags(&path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).unwrap();
        let second = path.with_extension("test.sqlite");
        snapshot(&copy, &second).unwrap();
        std::fs::remove_file(second).unwrap();
        assert_eq!(
            copy.query_row("SELECT body FROM marks", [], |r| r.get::<_, String>(0))
                .unwrap(),
            "nota"
        );
    }
    std::fs::remove_file(path).unwrap()
}
#[tauri::command]
async fn window_action(window: tauri::WebviewWindow, op: String) -> Result<()> {
    match op.as_str() {
        "minimize" => {
            window.minimize().map_err(err)?;
            notify_minimized(&window, true);
            Ok(())
        },
        "close" => window.close(),
        "drag" => window.start_dragging(),
        "maximize" => {
            if window.is_maximized().map_err(err)? {
                window.unmaximize()
            } else {
                window.maximize()
            }
        }
        _ => return Err("Acción de ventana desconocida".into()),
    }
    .map_err(err)
}
// Older runtimes can keep their default policy. Never suspend playback or IPC.
fn memory_target(window: &tauri::WebviewWindow, low: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;
    let _ = window.with_webview(move |view| {
        // SAFETY: access the controller on its owning UI thread only.
        unsafe {
            if let Ok(core) = view.controller().CoreWebView2().and_then(|v| v.cast::<ICoreWebView2_19>()) {
                let _ = core.SetMemoryUsageTargetLevel(if low {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                });
            }
        }
    });
}

fn notify_minimized(window: &tauri::WebviewWindow, minimized: bool) {
    // Hide the compositor, but keep audio and transfers running while minimized.
    let _ = window.with_webview(move |view| {
        // SAFETY: Tauri runs this closure on the controller's UI thread.
        unsafe { let _ = view.controller().SetIsVisible(!minimized); }
    });
    memory_target(window, minimized || performance::reduced());
    let _ = window.eval(if minimized {
        "window.dispatchEvent(new Event('yachay-minimized'))"
    } else {
        "window.dispatchEvent(new Event('yachay-restored'))"
    });
}

fn main() {
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("folioaudio", |ctx, req, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(audio::serve(&app.state::<Db>(), req));
            });
        })
        .setup(|app| {
            let home = Home::new(app.path().app_local_data_dir()?)?;
            let db = Connection::open(home.file())?;
            initialize(&db)?;
            let mut window =
                tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?;
            if home.portable || home.name != DEFAULT {
                window = window.data_directory(home.file().with_extension("webview"));
            }
            app.manage(home);
            app.manage(Mutex::new(db));
            app.manage(std::sync::OnceLock::<voice::Speaker>::new());
            let window = window.build()?;
            let target = window.clone();
            let minimized = std::cell::Cell::new(false);
            window.on_window_event(move |event| {
                if matches!(event, tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Focused(_)) {
                    if let Ok(low) = target.is_minimized() {
                        if minimized.replace(low) != low || matches!(event, tauri::WindowEvent::Focused(true)) {
                            notify_minimized(&target, low);
                        }
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            manga::manga_read,
            manga::manga_folder,
            download::storage::download_storage,
            download::web_import,
            download::web_catalog,
            download::web_cancel,
            download::web_discard,
            download::web_browser,
            fulltext::index_scan,
            fulltext::index_store,
            nas::offline,
            nas::relink,
            nas::audit_library,
            smart::compare_books,
            smart::batch_catalog,
            load_cover,
            corners::square_frame,
            updates::check_updates,
            updates::open_version,
            online::open_library,
            online::open_cover,
            preferences,
            folder_setting,
            choose_profile,
            maintain,
            sync::sync_profile,
            sync::epub_spot,
            library,
            audio::add_audio,
            audio::audio_list,
            audio::audio_save,
            audio::audio_remove,
            activity,
            backup,
            speech,
            fullscreen,
            window_action,
            export_notes,
            highlight,
            notebook,
            export_obsidian,
            model_file,
            intelligence::local_ai,
            modules::ai_modules,
            mark,
            marks,
            details,
            catalog,
            import_books,
            shelves,
            create_shelf,
            delete_shelf,
            reading_time,
            performance::performance_sample,
            nas::book_range,
            read_book,
            update,
            forget
        ])
        .run(tauri::generate_context!())
        .expect("Yachay");
}

#[test]
fn library_ignores_duplicates_and_other_extensions() {
    let db = Connection::open_in_memory().unwrap();
    initialize(&db).unwrap();
    for name in ["A.PDF", "A.PDF", "Otro.epub", "foto.jpg"] {
        insert_book(&db, std::path::Path::new(name)).unwrap();
    }
    let count: i64 = db
        .query_row(
            "SELECT count(*) FROM books WHERE kind IN ('pdf','epub')",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(count, 2);
    db.execute("INSERT INTO details VALUES(1,'{}')", [])
        .unwrap();
    initialize(&db).unwrap();
    assert_eq!(db.execute("DELETE FROM books WHERE id=1", []).unwrap(), 1);
    assert_eq!(db.execute("DELETE FROM details", []).unwrap(), 0);
}
#[test]
fn marks_survive_upgrade_and_are_scoped_to_each_book() {
    let db = Connection::open_in_memory().unwrap();
    initialize(&db).unwrap();
    for name in ["a.pdf", "b.epub"] {
        insert_book(&db, std::path::Path::new(name)).unwrap();
    }
    change(&db, 1, "a", Some("nota")).unwrap();
    change(&db, 2, "a", Some("otra")).unwrap();
    change(&db, 1, "a", Some("editada")).unwrap();
    initialize(&db).unwrap();
    assert_eq!(
        db.query_row("SELECT body FROM marks WHERE book_id=1", [], |r| r
            .get::<_, String>(0))
            .unwrap(),
        "editada"
    );
    change(&db, 2, "a", None).unwrap();
    assert_eq!(db.execute("DELETE FROM books WHERE id=1", []).unwrap(), 1);
    assert_eq!(db.execute("DELETE FROM marks", []).unwrap(), 0);
}
