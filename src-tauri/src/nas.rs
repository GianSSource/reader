use super::*;
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::Read,
    os::windows::fs::MetadataExt,
    path::Path,
};
const LIMIT: u64 = 256 * 1024 * 1024;
fn stamp(m: &fs::Metadata) -> String {
    format!("{:?}-{}", m.modified(), m.len())
}
fn remember(c: &Connection, id: i64, time: &str, hash: &str) -> Result<()> {
    c.execute(
        "INSERT OR REPLACE INTO fingerprints VALUES(?,?,?)",
        params![id, time, hash],
    )
    .map_err(err)?;
    Ok(())
}
fn cache_dir(file: &Path) -> PathBuf {
    file.with_extension("offline")
}
pub fn local(file: &Path, id: i64) -> PathBuf {
    cache_dir(file).join(format!("{id}.book"))
}
fn bytes(path: &Path) -> Result<Vec<u8>> {
    let f = fs::File::open(path).map_err(err)?;
    let len = f.metadata().map_err(err)?.len();
    if len == 0 || len > LIMIT {
        return Err("Archivo vacío o superior a 256 MiB".into());
    }
    let mut data = Vec::with_capacity(len as usize);
    f.take(LIMIT + 1).read_to_end(&mut data).map_err(err)?;
    if data.len() as u64 != len {
        return Err("El archivo cambió durante la lectura".into());
    }
    Ok(data)
}
fn read(file: &Path, id: i64, source: &Path) -> Result<Vec<u8>> {
    let copy = local(file, id);
    if copy.is_file() {
        if let Ok(data) = bytes(&copy) {
            return Ok(data);
        }
    }
    bytes(source).map_err(|e|format!("No se pudo leer el original. Comprueba la conexión o vincula el archivo desde Configuración. {e}"))
}
#[tauri::command]
pub async fn read_book(
    db: State<'_, Db>,
    home: State<'_, Home>,
    id: i64,
) -> Result<tauri::ipc::Response> {
    let path: String = db
        .lock()
        .map_err(err)?
        .query_row("SELECT path FROM books WHERE id=?", [id], |r| r.get(0))
        .map_err(err)?;
    let file = home.file();
    tauri::async_runtime::spawn_blocking(move || {
        read(&file, id, Path::new(&path)).map(tauri::ipc::Response::new)
    })
    .await
    .map_err(err)?
}
fn pin(c: &Connection, file: &Path, id: i64, source: &Path) -> Result<()> {
    let input = fs::File::open(source).map_err(err)?;
    let meta = input.metadata().map_err(err)?;
    let len = meta.len();
    if !(1..=LIMIT).contains(&len) {
        return Err("Archivo vacío o superior a 256 MiB".into());
    }
    let before = stamp(&meta);
    let dst = local(file, id);
    fs::create_dir_all(cache_dir(file)).map_err(err)?;
    let tmp = dst.with_extension(format!(
        "{}-{}.tmp",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(err)?
            .as_nanos()
    ));
    let mut f = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp)
        .map_err(err)?;
    let result = (|| {
        let (hash, count) = exchange::digest_into(input.take(len + 1), &mut f)?;
        if count != len || before != stamp(&source.metadata().map_err(err)?) {
            return Err("El original ha cambiado. Vuelve a intentarlo.".into());
        }
        f.sync_all().map_err(err)?;
        drop(f);
        let tx = c.unchecked_transaction().map_err(err)?;
        remember(&tx, id, &before, &hash)?;
        fs::rename(&tmp, &dst).map_err(err)?;
        tx.commit().map_err(err)
    })();
    if result.is_err() {
        let _ = fs::remove_file(tmp);
    }
    result
}
pub fn unpin(file: &Path, id: i64) -> Result<()> {
    match fs::remove_file(local(file, id)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(err(e)),
        _ => Ok(()),
    }
}
#[tauri::command]
pub async fn offline(home: State<'_, Home>, id: i64, action: String) -> Result<Value> {
    let file = home.file();
    tauri::async_runtime::spawn_blocking(move || {
        if action == "list" {
            let mut copies = HashMap::new();
            if cache_dir(&file).exists() {
                for entry in fs::read_dir(cache_dir(&file)).map_err(err)?.flatten() {
                    let p = entry.path();
                    if p.extension().and_then(|s| s.to_str()) != Some("book") {
                        continue;
                    }
                    if let Some(key) = p
                        .file_stem()
                        .and_then(|s| s.to_str())
                        .and_then(|s| s.parse::<i64>().ok())
                    {
                        copies.insert(key, entry.metadata().map_err(err)?.len());
                    }
                }
            }
            return Ok(json!(copies));
        }
        let c = Connection::open(&file).map_err(err)?;
        c.execute_batch("PRAGMA foreign_keys=ON").map_err(err)?;
        let path: String = c
            .query_row("SELECT path FROM books WHERE id=?", [id], |r| r.get(0))
            .map_err(err)?;
        match action.as_str() {
            "save" => pin(&c, &file, id, Path::new(&path))?,
            "remove" => unpin(&file, id)?,
            _ => return Err("Operación desconocida".into()),
        }
        Ok(Value::Null)
    })
    .await
    .map_err(err)?
}
#[derive(Default)]
pub struct Report {
    pub added: usize,
    pub moved: usize,
    pub duplicates: Vec<(String, String)>,
    pub missing: Vec<(i64, String)>,
    pub errors: usize,
    pub hashed: usize,
}
fn inventory(
    roots: Vec<PathBuf>,
    report: &mut Report,
    unavailable: &mut HashSet<PathBuf>,
) -> HashMap<PathBuf, String> {
    let mut todo = roots;
    let mut found = HashMap::new();
    let mut visited = HashSet::new();
    while let Some(dir) = todo.pop() {
        if !visited.insert(dir.clone()) {
            continue;
        }
        if !dir
            .symlink_metadata()
            .is_ok_and(|m| m.is_dir() && m.file_attributes() & 0x400 == 0)
        {
            report.errors += 1;
            unavailable.insert(dir);
            continue;
        }
        let Ok(entries) = dir.read_dir() else {
            unavailable.insert(dir);
            report.errors += 1;
            continue;
        };
        for e in entries {
            let Ok(e) = e else {
                unavailable.insert(dir.clone());
                report.errors += 1;
                continue;
            };
            let Ok(m) = e.metadata() else {
                unavailable.insert(e.path());
                report.errors += 1;
                continue;
            };
            if m.file_attributes() & 0x400 != 0 {
                continue;
            }
            if m.is_dir() {
                todo.push(e.path());
                continue;
            }
            let p = e.path();
            if m.is_file()
                && (1..=LIMIT).contains(&m.len())
                && matches!(
                    p.extension()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_ascii_lowercase()
                        .as_str(),
                    "pdf" | "epub" | "cbz" | "cbr" | "cb7" | "cbt"
                )
            {
                found.insert(p, stamp(&m));
            }
        }
    }
    found
}
fn fingerprint(p: &Path, time: &str, report: &mut Report) -> Option<String> {
    let result = exchange::digest(p)
        .ok()
        .filter(|_| p.metadata().is_ok_and(|m| stamp(&m) == time));
    if result.is_some() {
        report.hashed += 1
    } else {
        report.errors += 1
    }
    result
}
pub fn scan(c: &Connection, roots: Vec<PathBuf>, audit: bool) -> Result<Report> {
    let mut report = Report::default();
    if roots.is_empty() && !audit {
        return Ok(report);
    }
    let mut unavailable = HashSet::new();
    let mut files = inventory(roots.clone(), &mut report, &mut unavailable);
    let mut known: HashMap<String, PathBuf> = HashMap::new();
    let mut absent: HashMap<String, Vec<(i64, PathBuf)>> = HashMap::new();
    let rows=c.prepare("SELECT books.id,path,coalesce(time,''),coalesce(hash,'') FROM books LEFT JOIN fingerprints USING(id) ORDER BY books.id").map_err(err)?.query_map([],|r|Ok((r.get::<_,i64>(0)?,PathBuf::from(r.get::<_,String>(1)?),r.get::<_,String>(2)?,r.get::<_,String>(3)?))).map_err(err)?.collect::<rusqlite::Result<Vec<_>>>().map_err(err)?;
    for (id, p, old, mut hash) in rows {
        let stamp_now = files.remove(&p);
        // A failed directory listing is not evidence of a deleted book.
        if stamp_now.is_none()
            && !unavailable.is_empty()
            && p.ancestors().any(|a| unavailable.contains(a))
        {
            if !hash.is_empty() {
                known.entry(hash).or_insert(p);
            }
            continue;
        }
        if !audit
            && stamp_now.is_none()
            && !roots.iter().any(|r| p.starts_with(r))
            && !hash.is_empty()
        {
            known.entry(hash).or_insert(p);
            continue;
        }
        let time = match stamp_now {
            Some(t) => t,
            None => match p.metadata() {
                Ok(m) if m.is_file() && m.len() <= LIMIT => stamp(&m),
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                    report.missing.push((id, p.display().to_string()));
                    if !hash.is_empty() {
                        absent.entry(hash).or_default().push((id, p));
                    }
                    continue;
                }
                _ => {
                    report.errors += 1;
                    continue;
                }
            },
        };
        if old != time || hash.is_empty() {
            let Some(key) = fingerprint(&p, &time, &mut report) else {
                continue;
            };
            hash = key;
            remember(c, id, &time, &hash)?;
        }
        if let Some(first) = known.get(&hash) {
            report
                .duplicates
                .push((first.display().to_string(), p.display().to_string()))
        } else {
            known.insert(hash, p);
        }
    }
    for p in c
        .prepare("SELECT path FROM ignored")
        .map_err(err)?
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(err)?
    {
        files.remove(Path::new(&p.map_err(err)?));
    }
    // Resolve new content only after checking every existing path. This keeps
    // a rename from being imported as a second book.
    let mut entries: Vec<_> = files.into_iter().collect();
    entries.sort();
    for (p, time) in entries {
        let cached = c
            .query_row(
                "SELECT hash FROM scan_cache WHERE path=? AND time=?",
                params![p.to_string_lossy(), time],
                |r| r.get::<_, String>(0),
            )
            .ok();
        let reused = cached.is_some();
        let Some(key) = cached.or_else(|| fingerprint(&p, &time, &mut report)) else {
            continue;
        };
        if let Some(first) = known.get(&key) {
            if !reused {
                c.execute(
                    "INSERT OR REPLACE INTO scan_cache VALUES(?,?,?)",
                    params![p.to_string_lossy(), time, key],
                )
                .map_err(err)?;
            }
            report
                .duplicates
                .push((first.display().to_string(), p.display().to_string()));
            continue;
        }
        let tx = c.unchecked_transaction().map_err(err)?;
        let id = if let Some(matches) = absent.get(&key) {
            if matches.len() != 1 {
                report.errors += 1;
                continue;
            }
            let (id, old) = &matches[0];
            if !same_kind(old, &p)
                || tx
                    .execute(
                        "UPDATE OR IGNORE books SET path=? WHERE id=? AND path=?",
                        params![p.to_string_lossy(), id, old.to_string_lossy()],
                    )
                    .map_err(err)?
                    != 1
            {
                continue;
            }
            report.moved += 1;
            report.missing.retain(|(n, _)| n != id);
            *id
        } else {
            insert_book(&tx, &p)?;
            if tx.changes() == 0 {
                continue;
            }
            report.added += 1;
            tx.last_insert_rowid()
        };
        remember(&tx, id, &time, &key)?;
        tx.commit().map_err(err)?;
        known.insert(key, p);
    }
    Ok(report)
}
fn same_kind(a: &Path, b: &Path) -> bool {
    a.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(b.extension().unwrap_or_default()))
}
#[tauri::command]
pub async fn audit_library(home: State<'_, Home>) -> Result<Value> {
    let file = home.file();
    let roots = home.folders()?.into_iter().map(PathBuf::from).collect();
    tauri::async_runtime::spawn_blocking(move||{
 let c=Connection::open(file).map_err(err)?;c.execute_batch("PRAGMA foreign_keys=ON").map_err(err)?;
 let r=scan(&c,roots,true)?;
 Ok(json!({"added":r.added,"moved":r.moved,"duplicates":r.duplicates,"missing":r.missing,"errors":r.errors,"hashed":r.hashed}))
 }).await.map_err(err)?
}

#[tauri::command]
pub async fn relink(home: State<'_, Home>, id: i64) -> Result<bool> {
    let file = home.file();
    let Some(selected) = rfd::AsyncFileDialog::new()
        .add_filter("Libro", manga::FORMATS)
        .pick_file()
        .await
    else {
        return Ok(false);
    };
    let new = selected.path().to_owned();
    tauri::async_runtime::spawn_blocking(move||{
 let c=Connection::open(file).map_err(err)?;
 let (old,key)=c.query_row("SELECT path,coalesce(hash,'') FROM books LEFT JOIN fingerprints USING(id) WHERE id=?",[id],|r|Ok((PathBuf::from(r.get::<_,String>(0)?),r.get::<_,String>(1)?))).map_err(err)?;
 if !same_kind(&old,&new)||old.exists(){return Err("El formato no coincide o el original ya está disponible.".into())}
 let meta=new.metadata().map_err(err)?;
 if !meta.is_file()||meta.len()>LIMIT||meta.len()==0{return Err("Archivo no válido".into())}
 let hash=exchange::digest(&new)?;
 if !key.is_empty()&&hash!=key{return Err("El contenido es diferente. Se conserva la ficha original.".into())}
 let tx=c.unchecked_transaction().map_err(err)?;
 if tx.execute("UPDATE OR IGNORE books SET path=? WHERE id=? AND path=?",params![new.to_string_lossy(),id,old.to_string_lossy()]).map_err(err)?!=1{return Err("Esta ruta ya está vinculada a otro libro.".into())}
 remember(&tx,id,&stamp(&meta),&hash)?;tx.commit().map_err(err)?;Ok(true)
 }).await.map_err(err)?
}
#[test]
fn catalog_keeps_images_out_of_startup() {
    let c = Connection::open_in_memory().unwrap();
    initialize(&c).unwrap();
    let tx = c.unchecked_transaction().unwrap();
    let image = "a".repeat(65536);
    for i in 1..=349 {
        insert_book(&tx, Path::new(&format!("{i}.epub"))).unwrap();
        tx.execute(
            "INSERT INTO details VALUES(?,?)",
            params![i, json!({"title":i.to_string(),"cover":image}).to_string()],
        )
        .unwrap();
    }
    tx.commit().unwrap();
    initialize(&c).unwrap();
    let sizes = c
        .query_row(
            "SELECT (SELECT sum(length(data)) FROM details),sum(length(data)) FROM summaries",
            [],
            |r| Ok((r.get::<_, usize>(0)?, r.get::<_, usize>(1)?)),
        )
        .unwrap();
    println!(
        "349 registros, fichas completas {} bytes, resumen {} bytes",
        sizes.0, sizes.1
    );
    assert!(sizes.1 < 349 * 64 && sizes.0 > 349 * 65536);
    c.execute(
        "INSERT OR REPLACE INTO details VALUES(1,?)",
        [json!({"title":"nuevo","cover":""}).to_string()],
    )
    .unwrap();
    assert_eq!(
        c.query_row(
            "SELECT json_extract(data,'$.title') FROM summaries WHERE book_id=1",
            [],
            |r| r.get::<_, String>(0)
        )
        .unwrap(),
        "nuevo"
    );
    c.execute("DELETE FROM books WHERE id=1", []).unwrap();
    assert_eq!(
        c.query_row("SELECT count(*) FROM summaries", [], |r| r
            .get::<_, usize>(0))
            .unwrap(),
        348
    );
}
#[test]
fn incremental_scan_and_offline() {
    let dir = std::env::temp_dir().join(format!(
        "folio-nas-{}-{:?}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&dir).unwrap();
    let file = dir.join("db.sqlite");
    let p = dir.join("a.epub");
    let q = dir.join("b.epub");
    let other = dir.join("copy.epub");
    let c = Connection::open_in_memory().unwrap();
    initialize(&c).unwrap();
    let scan_now = || scan(&c, vec![dir.clone()], false).unwrap();
    fs::write(&p, b"book").unwrap();
    assert_eq!(scan_now().added, 1);
    c.execute("UPDATE books SET pos=2,total=4", []).unwrap();
    change(&c, 1, "m", Some("{}")).unwrap();
    pin(&c, &file, 1, &p).unwrap();
    fs::rename(&p, &q).unwrap();
    assert!(pin(&c, &file, 1, &p).is_err());
    assert_eq!(read(&file, 1, &p).unwrap(), b"book");
    assert_eq!(scan_now().moved, 1);
    assert_eq!(
        c.query_row(
            "SELECT pos FROM books JOIN marks ON id=book_id WHERE path=?",
            [q.to_string_lossy()],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        2
    );
    fs::copy(&q, &other).unwrap();
    assert_eq!(scan_now().duplicates.len(), 1);
    assert_eq!(scan_now().hashed, 0);
    unpin(&file, 1).unwrap();
    assert!(read(&file, 1, &p).is_err());
    assert!(q.exists());
    fs::remove_file(q).unwrap();
    fs::remove_file(other).unwrap();
    fs::remove_dir(cache_dir(&file)).unwrap();
    fs::remove_dir(dir).unwrap();
}

#[test]
fn disconnected_root_is_not_a_mass_deletion() {
    let dir = std::env::temp_dir().join(format!("yachay-scan-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let root = dir.join("offline");
    let other = dir.join("available.epub");
    fs::write(&other, b"ok").unwrap();
    let c = Connection::open_in_memory().unwrap();
    initialize(&c).unwrap();
    for i in 0..100 {
        c.execute(
            "INSERT INTO books(path,title,kind) VALUES(?,'Test','pdf')",
            [root.join(format!("{i}.pdf")).to_string_lossy()],
        )
        .unwrap();
    }
    for audit in [false, true] {
        let report = scan(&c, vec![dir.clone(), root.clone()], audit).unwrap();
        assert_eq!(report.errors, 1);
        assert!(report.missing.is_empty());
        assert_eq!(report.hashed, usize::from(!audit));
    }
    fs::remove_file(other).unwrap();
    fs::remove_dir(dir).unwrap();
}

#[test]
#[ignore = "Windows working set benchmark, run alone"]
fn memory_pin() {
    let dir = std::env::temp_dir().join(format!("yachay-memory-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let file = dir.join("db.sqlite");
    let source = dir.join("sample.pdf");
    fs::File::create_new(&source)
        .unwrap()
        .set_len(128 * 1024 * 1024)
        .unwrap();
    let c = Connection::open_in_memory().unwrap();
    initialize(&c).unwrap();
    c.execute(
        "INSERT INTO books(path,title,kind) VALUES(?,'Sample','pdf')",
        [source.to_string_lossy()],
    )
    .unwrap();
    let peak = || {
        let output = std::process::Command::new("powershell.exe")
            .args([
                "-NoProfile",
                "-Command",
                &format!("(Get-Process -Id {}).PeakWorkingSet64", std::process::id()),
            ])
            .output()
            .unwrap();
        assert!(output.status.success());
        String::from_utf8(output.stdout)
            .unwrap()
            .trim()
            .parse::<u64>()
            .unwrap()
    };
    let before = peak();
    pin(&c, &file, 1, &source).unwrap();
    println!("Peak working set bytes before {before} after {}", peak());
    assert_eq!(
        exchange::digest(&local(&file, 1)).unwrap(),
        exchange::digest(&source).unwrap()
    );
    unpin(&file, 1).unwrap();
    fs::remove_file(source).unwrap();
    fs::remove_dir(cache_dir(&file)).unwrap();
    fs::remove_dir(dir).unwrap();
}
// A range request is always resolved by library ID. No path comes from the WebView.
fn range_source(file: &Path, id: i64, source: &Path) -> Result<(fs::File, String, u64)> {
    let open = |path: &Path, prefix: &str| -> Result<_> {
        let handle = fs::File::open(path).map_err(err)?;
        let meta = handle.metadata().map_err(err)?;
        if !meta.is_file() || !(1..=LIMIT).contains(&meta.len()) {
            return Err("Libro vacío o superior a 256 MiB".into());
        }
        Ok((handle, format!("{prefix}{}", stamp(&meta)), meta.len()))
    };
    open(&local(file, id), "copy").or_else(|_| open(source, "source"))
}

fn chunk(mut input: fs::File, length: u64, begin: u64, end: u64) -> Result<Vec<u8>> {
    use std::io::{Seek, SeekFrom};
    if end <= begin || end > length || end - begin > 1024 * 1024 {
        return Err("Intervalo de lectura inválido".into());
    }
    input.seek(SeekFrom::Start(begin)).map_err(err)?;
    let mut bytes = vec![0; (end - begin) as usize];
    input.read_exact(&mut bytes).map_err(err)?;
    Ok(bytes)
}
#[tauri::command]
pub async fn book_range(
    db: State<'_, Db>,
    home: State<'_, Home>,
    id: i64,
    version: Option<String>,
    begin: u64,
    end: u64,
) -> Result<tauri::ipc::Response> {
    let path: String = db
        .lock()
        .map_err(err)?
        .query_row(
            "SELECT path FROM books WHERE id=? AND kind IN ('pdf','epub')",
            [id],
            |r| r.get(0),
        )
        .map_err(err)?;
    let file = home.file();
    tauri::async_runtime::spawn_blocking(move || {
        let (input, key, len) = range_source(&file, id, Path::new(&path))?;
        let Some(version) = version else {
            return Ok(tauri::ipc::Response::new(
                json!({"version":key,"length":len}).to_string(),
            ));
        };
        if key != version {
            return Err("El archivo cambió. Vuelve a abrir el libro.".into());
        }
        chunk(input, len, begin, end).map(tauri::ipc::Response::new)
    })
    .await
    .map_err(err)?
}

#[test]
fn partial_reads_are_bounded() {
    let dir = std::env::temp_dir().join(format!("range-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let path = dir.join("book.pdf");
    fs::write(&path, b"123456789").unwrap();
    let open = || fs::File::open(&path).unwrap();
    assert_eq!(chunk(open(), 9, 3, 6).unwrap(), b"456");
    for (begin, end) in [(3, 2), (9, 9), (0, 10), (u64::MAX, 0)] {
        assert!(chunk(open(), 9, begin, end).is_err());
    }
    assert!(chunk(open(), LIMIT, 0, LIMIT).is_err());
    let file = dir.join("db");
    let (_, original, _) = range_source(&file, 1, &path).unwrap();
    fs::create_dir(cache_dir(&file)).unwrap();
    fs::copy(&path, local(&file, 1)).unwrap();
    let (_, copy, _) = range_source(&file, 1, &path).unwrap();
    assert_ne!(original, copy);
    unpin(&file, 1).unwrap();
    fs::remove_file(path).unwrap();
    fs::remove_dir(cache_dir(&file)).unwrap();
    fs::remove_dir(dir).unwrap();
}
