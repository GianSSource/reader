use super::*;
pub(super) fn hex(d: impl AsRef<[u8]>) -> String {
    d.as_ref().iter().map(|b| format!("{b:02x}")).collect()
}
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, fs, io::Read, path::Path};
#[derive(serde::Deserialize, serde::Serialize, Clone)]
struct Point {
    stamp: i64,
    pos: i64,
    total: i64,
}
type Points = BTreeMap<String, Point>;
pub(super) fn digest(p: &Path) -> Result<String> {
    let file = fs::File::open(p).map_err(err)?;
    digest_into(file, std::io::sink()).map(|(hash, _)| hash)
}

// One pass for hashing alone and for streaming a copy from a network share.
pub(super) fn digest_into(
    mut input: impl Read,
    mut output: impl std::io::Write,
) -> Result<(String, u64)> {
    let mut h = Sha256::new();
    let mut buf = vec![0; 256 * 1024];
    let mut count = 0;
    loop {
        let n = match input.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => n,
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(err(e)),
        };
        output.write_all(&buf[..n]).map_err(err)?;
        h.update(&buf[..n]);
        count += n as u64;
    }
    Ok((hex(h.finalize()), count))
}
fn exchange(c: &Connection, root: &Path, profile: &str, device: &str) -> Result<usize> {
    if !root.is_dir() {
        return Err("La carpeta compartida no está disponible".into());
    }
    let dir = root
        .join(".folio-v1")
        .join(hex(Sha256::digest(profile.as_bytes())));
    fs::create_dir_all(&dir).map_err(err)?;
    let mut all = Points::new();
    for entry in fs::read_dir(&dir).map_err(err)? {
        let file = entry.map_err(err)?.path();
        if file.extension().and_then(|v| v.to_str()) != Some("json") {
            continue;
        }
        let mut bytes = Vec::new();
        fs::File::open(file)
            .map_err(err)?
            .take(16 * 1024 * 1024)
            .read_to_end(&mut bytes)
            .map_err(err)?;
        let data: Points = serde_json::from_slice(&bytes).map_err(err)?;
        for (k, v) in data {
            if v.pos >= 0
                && v.pos <= v.total
                && v.total <= 10000000
                && v.stamp > all.get(&k).map_or(0, |p| p.stamp)
            {
                all.insert(k, v);
            }
        }
    }
    let mut out = Points::new();
    let mut changed = 0;
    let rows=c.prepare("SELECT id,path,coalesce(stamp,touched*1000),pos,total FROM books LEFT JOIN positions ON id=book_id").map_err(err)?.query_map([],|r|Ok((r.get::<_,i64>(0)?,PathBuf::from(r.get::<_,String>(1)?),Point{stamp:r.get(2)?,pos:r.get(3)?,total:r.get(4)?}))).map_err(err)?.collect::<rusqlite::Result<Vec<_>>>().map_err(err)?;
    for (id, path, mut p) in rows {
        let Ok(m) = path.metadata() else { continue };
        let time = format!("{:?}-{}", m.modified(), m.len());
        let key = match c.query_row(
            "SELECT hash FROM fingerprints WHERE id=? AND time=?",
            params![id, time],
            |r| r.get::<_, String>(0),
        ) {
            Ok(k) => k,
            Err(_) => {
                let k = digest(&path)?;
                c.execute(
                    "INSERT OR REPLACE INTO fingerprints VALUES(?,?,?)",
                    params![id, time, k],
                )
                .map_err(err)?;
                k
            }
        };
        if let Some(v) = all.get(&key).filter(|v| v.stamp > p.stamp) {
            let tx = c.unchecked_transaction().map_err(err)?;
            if tx.execute("UPDATE books SET pos=?,total=?,touched=? WHERE id=? AND coalesce((SELECT stamp FROM positions WHERE book_id=books.id),touched*1000)<?",params![v.pos,v.total,v.stamp/1000,id,v.stamp]).map_err(err)?>0{
 tx.execute("INSERT OR REPLACE INTO positions VALUES(?,?)",params![id,v.stamp]).map_err(err)?;
 changed+=1;p=v.clone();
 }
            tx.commit().map_err(err)?;
        }
        if p.stamp > 0 {
            out.insert(key, p);
        }
    }
    let dst = dir.join(format!("{device}.json"));
    let bytes = serde_json::to_vec(&out).map_err(err)?;
    if fs::read(&dst).ok().as_ref() != Some(&bytes) {
        let tmp = dst.with_extension("tmp");
        fs::write(&tmp, bytes).map_err(err)?;
        fs::rename(tmp, dst).map_err(err)?;
    }
    Ok(changed)
}
#[cfg(test)]
fn watch(c: &Connection, paths: Vec<PathBuf>) -> Result<usize> {
    Ok(nas::scan(c, paths, false)?.added)
}
#[tauri::command]
pub async fn maintain(home: State<'_, Home>) -> Result<(String, bool)> {
    let path = home.file();
    let folders = home.folders()?;
    let sync = home.value("sync")?;
    let name = home.name.clone();
    let mut device = home.value("device")?;
    if device.is_empty() {
        device = home
            .settings()?
            .query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))
            .map_err(err)?;
        home.set("device", &device)?;
    }
    if device.len() != 32 || !device.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Identificador inválido".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let c = Connection::open(path).map_err(err)?;
        c.execute_batch("PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000")
            .map_err(err)?;
        let count = folders.len();
        let paths: Vec<_> = folders
            .into_iter()
            .map(PathBuf::from)
            .filter(|p| p.read_dir().is_ok())
            .collect();
        let offline = count - paths.len();
        let r = nas::scan(&c, paths, false)?;
        let mut changed = r.added + r.moved > 0;
        let mut msg = format!(
            "Añadidos: {} · Reubicados: {} · Duplicados: {} · No disponibles: {}",
            r.added,
            r.moved,
            r.duplicates.len(),
            r.errors + r.missing.len()
        );
        if offline > 0 {
            msg.push_str(&format!(" · Carpetas inaccesibles: {offline}"))
        }
        if !sync.is_empty() {
            match exchange(&c, Path::new(&sync), &name, &device) {
                Ok(m) => {
                    changed |= m > 0;
                    msg.push_str(&format!(" · Avances recibidos: {m}"))
                }
                Err(e) => msg.push_str(&format!(" · Error de sincronización: {e}")),
            }
        }
        Ok((msg, changed))
    })
    .await
    .map_err(err)?
}
#[test]
fn two_readers() {
    let dir = std::env::temp_dir().join(format!("folio-watch-{}", std::process::id()));
    fs::create_dir_all(&dir).unwrap();
    let book = dir.join("a.epub");
    fs::write(&book, b"sample").unwrap();
    let a = Connection::open_in_memory().unwrap();
    let b = Connection::open_in_memory().unwrap();
    for c in [&a, &b] {
        initialize(c).unwrap();
    }
    assert_eq!(watch(&a, vec![dir.clone()]).unwrap(), 1);
    assert_eq!(watch(&a, vec![dir.clone()]).unwrap(), 0);
    a.execute("UPDATE books SET pos=3,total=7", []).unwrap();
    exchange(&a, &dir, "reader", "a").unwrap();
    let other = dir.join("b.epub");
    fs::rename(book, &other).unwrap();
    insert_book(&b, &other).unwrap();
    assert_eq!(exchange(&b, &dir, "reader", "b").unwrap(), 1);
    assert_eq!(
        b.query_row("SELECT pos FROM books", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        3
    );
    assert_eq!(exchange(&b, &dir, "reader", "b").unwrap(), 0);
    b.execute("DELETE FROM books", []).unwrap();
    assert_eq!(watch(&b, vec![dir.clone()]).unwrap(), 0);
    fs::remove_file(other).unwrap();
    let sub = dir.join(".folio-v1").join(hex(Sha256::digest(b"reader")));
    for d in ["a.json", "b.json"] {
        fs::remove_file(sub.join(d)).unwrap();
    }
    fs::remove_dir(sub).unwrap();
    fs::remove_dir(dir.join(".folio-v1")).unwrap();
    fs::remove_dir(dir).unwrap();
}
