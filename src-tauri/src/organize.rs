use super::*;
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::Read,
    path::Path,
};
#[tauri::command]
pub fn shelves(db: State<Db>) -> Result<Vec<String>> {
    let conn = db.lock().map_err(err)?;
    let mut query = conn
        .prepare("SELECT name FROM shelves ORDER BY name COLLATE NOCASE")
        .map_err(err)?;
    let rows = query.query_map([], |r| r.get(0)).map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}
#[tauri::command]
pub fn create_shelf(db: State<Db>, name: String) -> Result<()> {
    if name.trim().is_empty() || name.len() > 256 {
        return Err("Nombre de colección no válido".into());
    }
    db.lock()
        .map_err(err)?
        .execute("INSERT OR IGNORE INTO shelves VALUES(?)", [name.trim()])
        .map_err(err)?;
    Ok(())
}
// Called within the local deletion or NAS merge transaction. Reinsert details
// to refresh summaries through cache_detail, preserving other metadata.
pub(super) fn remove_shelf(conn: &Connection, name: &str) -> Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO details(book_id,data)
         SELECT d.book_id,json_set(d.data,'$.collections',
            (SELECT json_group_array(value) FROM json_each(d.data,'$.collections') WHERE value<>?1))
         FROM details d WHERE EXISTS
            (SELECT 1 FROM json_each(d.data,'$.collections') WHERE value=?1)",
        [name],
    )
    .map_err(err)?;
    conn.execute("DELETE FROM shelves WHERE name=?", [name])
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
pub fn delete_shelf(db: State<Db>, name: String) -> Result<()> {
    let mut conn = db.lock().map_err(err)?;
    let tx = conn.transaction().map_err(err)?;
    remove_shelf(&tx, &name)?;
    tx.commit().map_err(err)
}
#[test]
fn deleting_collection_preserves_books_and_metadata() {
    let c = Connection::open_in_memory().unwrap();
    initialize(&c).unwrap();
    c.execute_batch(r#"INSERT INTO shelves VALUES('Uno'),('Dos');
        INSERT INTO books(id,title) VALUES(1,'Libro');
        INSERT INTO details VALUES(1,'{"collections":["Uno","Dos"],"rating":"5","cover":"local"}');"#).unwrap();
    remove_shelf(&c, "Uno").unwrap();
    let result: (String, String, String, String) = c
        .query_row(
            "SELECT name,title,d.data,s.data FROM shelves,books,details d,summaries s",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .unwrap();
    assert_eq!(result.0, "Dos");
    assert_eq!(result.1, "Libro");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&result.2).unwrap(),
        serde_json::json!({"collections":["Dos"],"rating":"5","cover":"local"})
    );
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&result.3).unwrap()["collections"],
        serde_json::json!(["Dos"])
    );
}
#[tauri::command]
pub fn reading_time(db: State<Db>, id: i64, seconds: i64) -> Result<()> {
    let conn = db.lock().map_err(err)?;
    add_time(&conn, id, seconds)
}
fn add_time(conn: &Connection, id: i64, seconds: i64) -> Result<()> {
    let tx = conn.unchecked_transaction().map_err(err)?;
    tx.execute("INSERT INTO reading VALUES(?,?) ON CONFLICT(book_id) DO UPDATE SET seconds=reading.seconds+excluded.seconds",params![id,seconds.clamp(0,60)]).map_err(err)?;
    tx.execute("INSERT INTO activity VALUES(?,date('now','localtime'),?,unixepoch()) ON CONFLICT(book_id,day) DO UPDATE SET seconds=seconds+excluded.seconds,last_seen=excluded.last_seen",params![id,seconds.clamp(0,60)]).map_err(err)?;
    tx.commit().map_err(err)?;
    Ok(())
}
#[derive(Default, serde::Serialize)]
pub struct Report {
    added: usize,
    duplicates: usize,
    skipped: usize,
}
fn same(a: &Path, b: &Path, size: u64) -> std::io::Result<bool> {
    let (mut left, mut right) = (fs::File::open(a)?, fs::File::open(b)?);
    let (mut x, mut y) = (vec![0; 65536], vec![0; 65536]);
    let mut todo = size;
    while todo > 0 {
        let n = todo.min(65536) as usize;
        left.read_exact(&mut x[..n])?;
        right.read_exact(&mut y[..n])?;
        if x[..n] != y[..n] {
            return Ok(false);
        }
        todo -= n as u64;
    }
    Ok(true)
}
#[derive(serde::Serialize, Clone)]
pub struct Progress {
    phase: &'static str,
    done: usize,
    total: usize,
    file: String,
}
pub(super) fn scan(
    mut paths: Vec<PathBuf>,
    existing: Vec<PathBuf>,
    mut emit: impl FnMut(Progress),
) -> (Report, Vec<PathBuf>) {
    use std::os::windows::fs::MetadataExt;
    let mut report = Report::default();
    let mut sizes: HashMap<u64, Vec<PathBuf>> = HashMap::new();
    let mut names = HashSet::new();
    let mut last = std::time::Instant::now();
    let mut update = |phase: &'static str, done: usize, total: usize, p: &Path, force: bool| {
        if force || last.elapsed().as_millis() >= 70 {
            emit(Progress {
                phase,
                done,
                total,
                file: p
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned(),
            });
            last = std::time::Instant::now()
        }
    };
    let count = existing.len();
    for (i, p) in existing.into_iter().enumerate() {
        update("Revisando biblioteca", i, count, &p, i == 0);
        names.insert(p.clone());
        if let Ok(m) = p.metadata() {
            sizes.entry(m.len()).or_default().push(p)
        }
    }
    let mut candidates = vec![];
    update("Buscando libros", 0, 0, Path::new(""), true);
    while let Some(p) = paths.pop() {
        update("Buscando libros", candidates.len(), 0, &p, false);
        let Ok(meta) = p.symlink_metadata() else {
            report.skipped += 1;
            continue;
        };
        if meta.file_attributes() & 0x400 != 0 {
            report.skipped += 1;
            continue;
        }
        if meta.is_dir() {
            match fs::read_dir(p) {
                Ok(entries) => {
                    for e in entries {
                        match e {
                            Ok(child) => paths.push(child.path()),
                            Err(_) => report.skipped += 1,
                        }
                    }
                }
                Err(_) => report.skipped += 1,
            }
            continue;
        }
        if !matches!(
            p.extension()
                .unwrap_or_default()
                .to_string_lossy()
                .to_lowercase()
                .as_str(),
            "epub" | "pdf" | "cbz" | "cbr" | "cb7" | "cbt"
        ) {
            continue;
        }
        if names.contains(&p) {
            report.duplicates += 1;
            continue;
        }
        if !meta.is_file()
            || meta.len() == 0
            || meta.len() > 256 * 1024 * 1024
            || fs::File::open(&p).is_err()
        {
            report.skipped += 1;
            continue;
        }
        candidates.push((p, meta.len()));
    }
    let mut added = vec![];
    let total = candidates.len();
    for (i, (p, size)) in candidates.into_iter().enumerate() {
        update("Comprobando duplicados", i, total, &p, i == 0);
        let peers = sizes.entry(size).or_default();
        if !names.insert(p.clone())
            || peers
                .iter()
                .any(|peer| same(&p, peer, size).unwrap_or(false))
        {
            report.duplicates += 1;
            continue;
        }
        peers.push(p.clone());
        added.push(p);
    }
    update("Comprobando duplicados", total, total, Path::new(""), true);
    report.added = added.len();
    (report, added)
}
#[tauri::command]
pub async fn import_books(
    db: State<'_, Db>,
    folder: bool,
    progress: tauri::ipc::Channel<Progress>,
) -> Result<Option<Report>> {
    let dialog = rfd::AsyncFileDialog::new();
    let files = if folder {
        dialog.pick_folder().await.map(|d| vec![d])
    } else {
        dialog
            .add_filter("Libros", manga::FORMATS)
            .pick_files()
            .await
    };
    let Some(files) = files else { return Ok(None) };
    let _ = progress.send(Progress {
        phase: "Buscando libros",
        done: 0,
        total: 0,
        file: String::new(),
    });
    let existing = {
        let conn = db.lock().map_err(err)?;
        let mut q = conn.prepare("SELECT path FROM books").map_err(err)?;
        let rows = q
            .query_map([], |r| Ok(PathBuf::from(r.get::<_, String>(0)?)))
            .map_err(err)?;
        rows.collect::<rusqlite::Result<Vec<_>>>().map_err(err)?
    };
    let paths = files.into_iter().map(|f| f.path().to_owned()).collect();
    let channel = progress.clone();
    let (report, added) = tauri::async_runtime::spawn_blocking(move || {
        scan(paths, existing, |event| {
            let _ = channel.send(event);
        })
    })
    .await
    .map_err(err)?;
    let mut conn = db.lock().map_err(err)?;
    let tx = conn.transaction().map_err(err)?;
    let mut sent = std::time::Instant::now();
    for (i, p) in added.into_iter().enumerate() {
        if i == 0 || sent.elapsed().as_millis() >= 70 {
            let _ = progress.send(Progress {
                phase: "Guardando libros",
                done: i,
                total: report.added,
                file: p
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned(),
            });
            sent = std::time::Instant::now()
        }
        insert_book(&tx, &p)?
    }
    tx.commit().map_err(err)?;
    let _ = progress.send(Progress {
        phase: "Guardando libros",
        done: report.added,
        total: report.added,
        file: String::new(),
    });
    Ok(Some(report))
}
#[test]
fn nested_import_skips_exact_copies() {
    let dir = std::env::temp_dir().join(format!("folio-test-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let sub = dir.join("sub");
    fs::create_dir(&sub).unwrap();
    let files = [
        dir.join("a.pdf"),
        sub.join("copy.PDF"),
        sub.join("other.epub"),
        dir.join("ignore.txt"),
    ];
    for (p, data) in files.iter().zip(["abc", "abc", "xyz", "abc"]) {
        fs::write(p, data).unwrap()
    }
    let mut events = vec![];
    let (report, paths) = scan(vec![dir.clone()], vec![], |e| events.push(e));
    assert_eq!(events.first().unwrap().phase, "Buscando libros");
    assert_eq!(
        (events.last().unwrap().done, events.last().unwrap().total),
        (3, 3)
    );
    assert_eq!((report.added, report.duplicates), (2, 1));
    assert_eq!(scan(vec![dir.clone()], paths, |_| {}).0.duplicates, 3);
    for file in files {
        fs::remove_file(file).unwrap()
    }
    fs::remove_dir(sub).unwrap();
    fs::remove_dir(dir).unwrap()
}

#[cfg(test)]
#[test]
fn time_is_cumulative_and_scoped() {
    let conn = Connection::open_in_memory().unwrap();
    initialize(&conn).unwrap();
    insert_book(&conn, Path::new("book.pdf")).unwrap();
    add_time(&conn, 1, 12).unwrap();
    add_time(&conn, 1, 18).unwrap();
    assert_eq!(
        conn.query_row(
            "SELECT seconds FROM activity WHERE day=date('now','localtime')",
            [],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        30
    );
    initialize(&conn).unwrap();
    assert_eq!(
        conn.query_row("SELECT seconds FROM reading WHERE book_id=1", [], |r| r
            .get::<_, i64>(0))
            .unwrap(),
        30
    );
}
