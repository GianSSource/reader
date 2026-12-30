use super::*;
use crate::exchange::hex;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    io::Read,
    path::Path,
};
type Values = BTreeMap<String, Value>;
type Records = BTreeMap<String, Record>;
type Books = BTreeMap<i64, String>;
const LIMIT: u64 = 32 * 1024 * 1024;
#[derive(serde::Serialize, serde::Deserialize, Clone, PartialEq)]
struct Record {
    stamp: i64,
    origin: String,
    data: Value,
}

fn collect(dir: &Path) -> Result<Records> {
    let mut out = Records::new();
    for entry in fs::read_dir(dir).map_err(err)? {
        let path = entry.map_err(err)?.path();
        if path.extension().and_then(|v| v.to_str()) != Some("json") {
            continue;
        }
        let mut buf = Vec::new();
        fs::File::open(path)
            .map_err(err)?
            .take(LIMIT + 1)
            .read_to_end(&mut buf)
            .map_err(err)?;
        if buf.len() as u64 > LIMIT {
            return Err("Archivo de sincronización demasiado grande".into());
        }
        let snapshot: Records = serde_json::from_slice(&buf).map_err(err)?;
        for (k, r) in snapshot {
            if r.stamp < 1 || r.origin.len() > 64 || k.len() > 1024 {
                return Err("Registro de sincronización incorrecto".into());
            }
            if out
                .get(&k)
                .is_none_or(|old| (old.stamp, &old.origin) < (r.stamp, &r.origin))
            {
                out.insert(k, r);
            }
        }
    }
    Ok(out)
}
fn links(body: &mut Value, books: &Books, local: bool) {
    if let Some(list) = body.get_mut("links").and_then(Value::as_array_mut) {
        list.retain_mut(|v| {
            let Some((id, uid)) = v.as_str().and_then(|s| s.split_once(':')) else {
                return false;
            };
            let prefix = if local {
                books
                    .iter()
                    .find(|(_, h)| h.as_str() == id)
                    .map(|(i, _)| i.to_string())
            } else {
                id.parse::<i64>().ok().and_then(|i| books.get(&i).cloned())
            };
            if let Some(p) = prefix {
                *v = json!(format!("{p}:{uid}"));
                true
            } else {
                false
            }
        });
    }
}
fn valid_mark(v: &Value, uid: &str) -> bool {
    v["uid"].as_str() == Some(uid)
        && v["note"].is_string()
        && v["quote"].is_string()
        && v["pos"].as_u64().is_some_and(|n| n < 10000000)
        && v["start"].as_i64().is_some()
        && v["color"].as_u64().is_some_and(|n| n <= 3)
        && v["scroll"].is_number()
        && v.get("links").is_none_or(Value::is_array)
}
#[tauri::command]
pub fn epub_spot(db: State<Db>, id: i64, pos: i64, fraction: Option<f64>) -> Result<Option<f64>> {
    use rusqlite::OptionalExtension;
    let c = db.lock().map_err(err)?;
    if let Some(value) = fraction {
        if !value.is_finite() || !(0.0..=1.0).contains(&value) {
            return Err("Posición inválida".into());
        }
        let tx = c.unchecked_transaction().map_err(err)?;
        tx.execute(
            "INSERT OR REPLACE INTO epub_spots VALUES(?,?,?,0)",
            params![id, pos, value],
        )
        .map_err(err)?;
        tx.execute("INSERT OR REPLACE INTO positions SELECT id,CAST(unixepoch('subsec')*1000 AS INTEGER) FROM books WHERE id=? AND pos=? AND kind='epub'",params![id,pos]).map_err(err)?;
        tx.commit().map_err(err)?;
        return Ok(None);
    }
    c.query_row(
        "SELECT fraction FROM epub_spots WHERE book_id=? AND pos=? AND remote=1",
        params![id, pos],
        |r| r.get(0),
    )
    .optional()
    .map_err(err)
}
fn snapshot(c: &Connection, books: &Books, prefs: Values) -> Result<Values> {
    let mut values = Values::new();
    for (k, v) in prefs {
        values.insert(format!("pref:{k}"), v);
    }
    let mut q = c.prepare("SELECT name FROM shelves").map_err(err)?;
    for row in q.query_map([], |r| r.get::<_, String>(0)).map_err(err)? {
        values.insert(format!("shelf:{}", row.map_err(err)?), json!(true));
    }
    let mut q = c
        .prepare("SELECT book_id,uid,body FROM marks")
        .map_err(err)?;
    let rows = q
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })
        .map_err(err)?;
    for row in rows {
        let (id, uid, s) = row.map_err(err)?;
        if let Some(h) = books.get(&id) {
            let mut v: Value = serde_json::from_str(&s).map_err(err)?;
            if !valid_mark(&v, &uid) {
                return Err("Anotación local no válida".into());
            }
            links(&mut v, books, false);
            values.insert(format!("mark:{h}:{uid}"), v);
        }
    }
    let mut q=c.prepare("SELECT book_id,json_extract(data,'$.rating'),json_extract(data,'$.collections') FROM summaries").map_err(err)?;
    let rows = q
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, Option<String>>(1)?,
                r.get::<_, Option<String>>(2)?,
            ))
        })
        .map_err(err)?;
    for row in rows {
        let (id, rating, collections) = row.map_err(err)?;
        if let Some(h) = books.get(&id) {
            if let Some(n) = rating.filter(|n| n != "0") {
                values.insert(format!("rating:{h}"), json!(n));
            }
            let names: Vec<String> =
                serde_json::from_str(collections.as_deref().unwrap_or("[]")).map_err(err)?;
            for n in names {
                values.insert(format!("member:{h}:{n}"), json!(true));
            }
        }
    }
    let mut spots = c
        .prepare("SELECT book_id,pos,fraction FROM epub_spots")
        .map_err(err)?;
    for row in spots
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, f64>(2)?,
            ))
        })
        .map_err(err)?
    {
        let (id, pos, fraction) = row.map_err(err)?;
        if let Some(h) = books.get(&id) {
            values.insert(format!("spot:{h}"), json!([pos, fraction]));
        }
    }
    Ok(values)
}
fn apply(
    c: &Connection,
    books: &Books,
    ids: &BTreeMap<String, i64>,
    key: &str,
    data: &Value,
) -> Result<()> {
    let (field, tail) = key.split_once(':').ok_or("Clave inválida")?;
    if field == "shelf" {
        if data.is_null() {
            return organize::remove_shelf(c, tail);
        }
        if !tail.trim().is_empty() && tail.len() <= 256 && data == true {
            c.execute("INSERT OR IGNORE INTO shelves(name) VALUES(?)", [tail])
                .map_err(err)?;
        }
        return Ok(());
    }
    let (hash, name) = tail.split_once(':').unwrap_or((tail, ""));
    let Some(&id) = ids.get(hash) else {
        return Ok(());
    };
    match field {
        "spot" => {
            let pos = data[0]
                .as_u64()
                .filter(|n| *n < 10000000)
                .ok_or("Capítulo inválido")?;
            let fraction = data[1]
                .as_f64()
                .filter(|n| (0.0..=1.0).contains(n))
                .ok_or("Posición inválida")?;
            c.execute(
                "INSERT OR REPLACE INTO epub_spots VALUES(?,?,?,1)",
                params![id, pos, fraction],
            )
            .map_err(err)?;
        }
        "mark" => {
            if data.is_null() {
                change(c, id, name, None)?
            } else {
                if !valid_mark(data, name) {
                    return Err("Anotación compartida inválida".into());
                }
                let mut v = data.clone();
                links(&mut v, books, true);
                change(c, id, name, Some(&v.to_string()))?;
            }
        }
        "rating" | "member" => {
            let raw: String = c
                .query_row(
                    "SELECT coalesce((SELECT data FROM details WHERE book_id=?),'{}')",
                    [id],
                    |r| r.get(0),
                )
                .map_err(err)?;
            let mut v: Value = serde_json::from_str(&raw).map_err(err)?;
            if field == "rating" {
                if !data.is_null() && !matches!(data.as_str(), Some("1" | "2" | "3" | "4" | "5")) {
                    return Err("Valoración inválida".into());
                }
                v["rating"] = if data.is_null() {
                    json!("0")
                } else {
                    data.clone()
                };
            } else {
                if name.trim().is_empty() || name.len() > 256 {
                    return Err("Colección inválida".into());
                }
                let mut names = v["collections"].as_array().cloned().unwrap_or_default();
                names.retain(|n| n != name);
                if data == true {
                    names.push(json!(name));
                }
                v["collections"] = json!(names);
            }
            let body = v.to_string();
            if body.len() > 500000 {
                return Err("Ficha demasiado grande".into());
            }
            c.execute(
                "INSERT OR REPLACE INTO details VALUES(?,?)",
                params![id, body],
            )
            .map_err(err)?;
        }
        _ => return Err("Tipo de sincronización desconocido".into()),
    }
    Ok(())
}
fn profile_sync(
    c: &Connection,
    root: &Path,
    name: &str,
    device: &str,
    prefs: Values,
) -> Result<(usize, Values)> {
    if !root.is_dir() {
        return Err("NAS no disponible".into());
    }
    if device.is_empty() || device.len() > 64 || !device.bytes().all(|v| v.is_ascii_alphanumeric())
    {
        return Err("Equipo inválido".into());
    }
    let dir = root
        .join(".folio-v2")
        .join(hex(Sha256::digest(name.as_bytes())));
    fs::create_dir_all(&dir).map_err(err)?;
    let remote = collect(&dir)?;
    let scope = hex(Sha256::digest(dir.to_string_lossy().as_bytes()));
    c.execute_batch("CREATE TABLE IF NOT EXISTS sync_state(scope TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS audio_hash(id INTEGER PRIMARY KEY REFERENCES audiobooks(id) ON DELETE CASCADE,stamp TEXT,hash TEXT);").map_err(err)?;
    let audio = audio_ids(c)?;
    let tx = c.unchecked_transaction().map_err(err)?;
    let c = &*tx;
    let prior: String = c
        .query_row(
            "SELECT coalesce((SELECT data FROM sync_state WHERE scope=?),'{}')",
            [&scope],
            |r| r.get(0),
        )
        .map_err(err)?;
    let mut state: Records = serde_json::from_str(&prior).map_err(err)?;
    let first = state.is_empty();
    let books = c
        .prepare("SELECT id,hash FROM fingerprints ORDER BY id")
        .map_err(err)?
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
        .map_err(err)?
        .collect::<rusqlite::Result<Books>>()
        .map_err(err)?;
    let ids: BTreeMap<_, _> = books.iter().map(|(i, h)| (h.clone(), *i)).collect();
    let mut local = snapshot(c, &books, prefs)?;
    for (h, id) in &audio {
        let (p, d): (f64, f64) = c
            .query_row(
                "SELECT position,duration FROM audiobooks WHERE id=?",
                [id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(err)?;
        if d > 0.0 {
            local.insert(format!("audio:{h}"), json!([p, d]));
        }
    }
    let now: i64 = c
        .query_row(
            "SELECT CAST(unixepoch('subsec')*1000 AS INTEGER)",
            [],
            |r| r.get(0),
        )
        .map_err(err)?;
    let keys: BTreeSet<_> = state
        .keys()
        .chain(remote.keys())
        .chain(local.keys())
        .cloned()
        .collect();
    let mut received = Values::new();
    let mut count = 0;
    for key in keys {
        let pref = key.strip_prefix("pref:");
        let hash = key.split(':').nth(1).unwrap_or_default();
        let sound = key.starts_with("audio:");
        if sound && !audio.contains_key(hash)
            || !sound && pref.is_none() && !key.starts_with("shelf:") && !ids.contains_key(hash)
        {
            continue;
        }
        let value = local.get(&key).unwrap_or(&Value::Null);
        let old = state.get(&key);
        let mut candidate = old.cloned();
        let mut previous = old.map(|x| x.data.clone()).unwrap_or_default();
        let mark = key.starts_with("mark:");
        if mark {
            links(&mut previous, &books, true);
            links(&mut previous, &books, false);
        }
        if previous != *value {
            // A fresh device must not replace an established preference or rating just by connecting.
            let stamp = if first && remote.contains_key(&key) {
                1
            } else {
                now.max(old.map_or(1, |x| x.stamp.saturating_add(1)))
            };
            candidate = Some(Record {
                stamp,
                origin: device.into(),
                data: value.clone(),
            });
        }
        if let Some(r) = remote.get(&key) {
            if r.stamp > now + 86400000 {
                return Err("Revisa la hora de los equipos".into());
            }
            if candidate
                .as_ref()
                .is_none_or(|x| (x.stamp, &x.origin) < (r.stamp, &r.origin))
            {
                candidate = Some(r.clone())
            }
        }
        let Some(next) = candidate else { continue };
        if &next.data != value {
            if let Some(k) = pref {
                received.insert(k.into(), next.data.clone());
            } else if sound {
                if let (Some(p), Some(d)) = (next.data[0].as_f64(), next.data[1].as_f64()) {
                    if p >= 0.0 && d >= p && d > 0.0 {
                        c.execute(
                            "UPDATE audiobooks SET position=?,duration=? WHERE id=?",
                            params![p, d, audio[hash]],
                        )
                        .map_err(err)?;
                    }
                }
            } else {
                apply(c, &books, &ids, &key, &next.data)?;
            }
            count += 1;
        }
        state.insert(key, next);
    }
    let data = serde_json::to_string(&state).map_err(err)?;
    if data.len() as u64 > LIMIT {
        return Err("El perfil supera 32 MiB de datos sincronizables".into());
    }
    if data != prior {
        c.execute(
            "INSERT OR REPLACE INTO sync_state VALUES(?,?)",
            params![scope, data],
        )
        .map_err(err)?;
    }
    let file = dir.join(format!("{device}.json"));
    if fs::read(&file).ok().as_deref() != Some(data.as_bytes()) {
        let tmp = file.with_extension("tmp");
        fs::write(&tmp, data).map_err(err)?;
        fs::rename(tmp, file).map_err(err)?;
    }
    tx.commit().map_err(err)?;
    Ok((count, received))
}
fn audio_ids(c: &Connection) -> Result<BTreeMap<String, i64>> {
    let rows=c.prepare("SELECT a.id,path,coalesce(stamp,''),coalesce(hash,'') FROM audiobooks a LEFT JOIN audio_hash h ON h.id=a.id").map_err(err)?.query_map([],|r|Ok((r.get::<_,i64>(0)?,PathBuf::from(r.get::<_,String>(1)?),r.get::<_,String>(2)?,r.get::<_,String>(3)?))).map_err(err)?.collect::<rusqlite::Result<Vec<_>>>().map_err(err)?;
    let mut ids = BTreeMap::new();
    for (id, path, stamp, mut key) in rows {
        if let Ok(m) = path.metadata() {
            let version = format!("{:?}-{}", m.modified(), m.len());
            if version != stamp {
                key = exchange::digest(&path)?;
                c.execute(
                    "INSERT OR REPLACE INTO audio_hash VALUES(?,?,?)",
                    params![id, version, key],
                )
                .map_err(err)?;
            }
        }
        if !key.is_empty() {
            ids.insert(key, id);
        }
    }
    Ok(ids)
}
#[tauri::command]
pub async fn sync_profile(
    home: State<'_, Home>,
    prefs: Values,
    folder: String,
) -> Result<(usize, Values)> {
    let root = home.value("sync")?;
    if root.is_empty() || folder != root {
        return Err("Carpeta de sincronización no configurada".into());
    }
    let path = home.file();
    let device = home.value("device")?;
    let name = home.name.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let c = Connection::open(path).map_err(err)?;
        c.execute_batch("PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000")
            .map_err(err)?;
        profile_sync(&c, Path::new(&root), &name, &device, prefs)
    })
    .await
    .map_err(err)?
}

#[test]
fn two_device_sync() {
    let dir = std::env::temp_dir().join(format!(
        "folio-sync-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&dir).unwrap();
    let a = Connection::open_in_memory().unwrap();
    let b = Connection::open_in_memory().unwrap();
    for (c, id) in [(&a, 1), (&b, 9)] {
        initialize(c).unwrap();
        c.execute("INSERT INTO books(id,title) VALUES(?,'Secret title')", [id])
            .unwrap();
        c.execute("INSERT INTO fingerprints VALUES(?,'t','abc')", [id])
            .unwrap();
        c.execute(
            "INSERT INTO details VALUES(?,?)",
            params![id, r#"{"cover":"private","author":"Local"}"#],
        )
        .unwrap();
    }
    let audio = dir.join("local-test.mp3");
    fs::write(&audio, b"test file").unwrap();
    for (c, id, progress) in [(&a, 1, 32.5), (&b, 15, 0.0)] {
        c.execute("INSERT INTO audiobooks(id,path,title,position,duration) VALUES(?,?,'Secret title',?,?)",params![id,audio.to_string_lossy(),progress,if progress>0.0{60}else{0}]).unwrap();
    }
    let note = json!({"uid":"test","note":"Nota","quote":"Texto","color":0,"scroll":0,"pos":2,"start":0,"links":["1:other"]});
    change(&a, 1, "test", Some(&note.to_string())).unwrap();
    a.execute_batch(r#"INSERT INTO shelves VALUES('Uno');INSERT OR REPLACE INTO details VALUES(1,'{"rating":"5","collections":["Uno"]}');"#).unwrap();
    a.execute("INSERT INTO epub_spots VALUES(1,2,0.42,0)", [])
        .unwrap();
    let p = Values::from([("theme".into(), json!("dark"))]);
    let sync = |c: &Connection, d: &str, p: Values| profile_sync(c, &dir, "Lector", d, p).unwrap();
    sync(&a, "a", p.clone());
    let (_, prefs) = sync(&b, "b", Values::from([("theme".into(), json!("light"))]));
    assert_eq!(prefs, p);
    assert_eq!(
        b.query_row("SELECT position FROM audiobooks WHERE id=15", [], |r| r
            .get::<_, f64>(0))
            .unwrap(),
        32.5
    );
    fs::remove_file(audio).unwrap();
    assert_eq!(
        b.query_row(
            "SELECT fraction FROM epub_spots WHERE book_id=9 AND pos=2 AND remote=1",
            [],
            |r| r.get::<_, f64>(0)
        )
        .unwrap(),
        0.42
    );
    let row = || {
        b.query_row("SELECT data FROM details WHERE book_id=9", [], |r| {
            r.get::<_, String>(0)
        })
        .unwrap()
    };
    assert_eq!(
        serde_json::from_str::<Value>(&row()).unwrap(),
        json!({"cover":"private","author":"Local","rating":"5","collections":["Uno"]})
    );
    let body: String = b
        .query_row("SELECT body FROM marks WHERE book_id=9", [], |r| r.get(0))
        .unwrap();
    assert_eq!(
        serde_json::from_str::<Value>(&body).unwrap()["links"][0],
        "9:other"
    );
    assert_eq!(sync(&b, "b", p.clone()).0, 0);
    organize::remove_shelf(&b, "Uno").unwrap();
    change(&b, 9, "test", None).unwrap();
    b.execute_batch(
        r#"INSERT OR REPLACE INTO details VALUES(9,'{"rating":"0","collections":[]}');"#,
    )
    .unwrap();
    sync(&b, "b", p.clone());
    sync(&a, "a", p.clone());
    assert_eq!(
        a.query_row("SELECT count(*) FROM marks", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        0
    );
    assert_eq!(
        a.query_row(
            "SELECT json_extract(data,'$.rating') FROM details",
            [],
            |r| r.get::<_, String>(0)
        )
        .unwrap(),
        "0"
    );
    assert_eq!(a.query_row("SELECT count(*) FROM shelves", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
    assert_eq!(sync(&a, "a", p).0, 0);
    let folder = dir.join(".folio-v2").join(hex(Sha256::digest(b"Lector")));
    let broken = folder.join("broken.json");
    fs::write(&broken, "{").unwrap();
    assert!(profile_sync(&b, &dir, "Lector", "b", Values::new()).is_err());
    fs::remove_file(broken).unwrap();
    for name in ["a.json", "b.json"] {
        let f = folder.join(name);
        let data = fs::read_to_string(&f).unwrap();
        assert!(
            !data.contains("Secret title")
                && !data.contains("private")
                && !data.contains("local-test.mp3")
        );
        fs::remove_file(f).unwrap();
    }
    fs::remove_dir(folder).unwrap();
    fs::remove_dir(dir.join(".folio-v2")).unwrap();
    fs::remove_dir(dir).unwrap();
}
