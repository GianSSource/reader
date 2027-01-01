use super::*;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs,
    io::{BufReader, BufWriter, Read, Write},
    path::Path,
};

const DIM: usize = 384;
const MAGIC: &[u8; 8] = b"FOLIO093";
const HEADER: u64 = 84;
#[derive(serde::Deserialize)]
pub struct Chunk {
    pos: u32,
    start: u32,
    quote: String,
    ocr: bool,
    vector: Vec<i8>,
}

fn source(file: &Path, id: i64, path: &str, lang: &str) -> Result<String> {
    let local = nas::local(file, id);
    let src = if local.is_file() {
        local.as_path()
    } else {
        Path::new(path)
    };
    let meta = src.metadata().map_err(err)?;
    let lang = if path.to_lowercase().ends_with(".pdf") {
        lang
    } else {
        "epub"
    };
    let key = format!(
        "MiniLM-q8-v1|{lang}|{}|{}|{:?}",
        src.display(),
        meta.len(),
        meta.modified().map_err(err)?
    );
    Ok(exchange::hex(Sha256::digest(key.as_bytes())))
}
fn directory(h: &Home) -> Result<Option<PathBuf>> {
    let base = h.value("index_base")?;
    if base.is_empty() {
        return Ok(None);
    }
    let token = h.value("index_key")?;
    if token.len() != 32 || !token.bytes().all(|x| x.is_ascii_hexdigit()) {
        return Err("Selecciona de nuevo la carpeta del índice".into());
    }
    Ok(Some(PathBuf::from(base).join("Folio-Indices").join(token)))
}
fn file_for(root: &Path, id: i64) -> PathBuf {
    root.join(format!("libro-{id}.fidx"))
}
fn number(r: &mut impl Read) -> Result<u32> {
    let mut v = [0; 4];
    r.read_exact(&mut v).map_err(err)?;
    Ok(u32::from_le_bytes(v))
}
fn header(f: &mut fs::File, size: u64) -> Result<(String, u32)> {
    // One read instead of multiple round trips to the share per book.
    let mut data = [0; HEADER as usize];
    f.read_exact(&mut data).map_err(err)?;
    let count = number(&mut &data[80..])?;
    if &data[..8] != MAGIC
        || data[72..80] != size.to_le_bytes()
        || size < HEADER + u64::from(count) * 397
    {
        return Err("Índice incompleto".into());
    }
    Ok((String::from_utf8(data[8..72].to_vec()).map_err(err)?, count))
}
fn store(root: &Path, id: i64, sig: &str, parts: &[Chunk]) -> Result<()> {
    if sig.len() != 64
        || parts.len() > 250000
        || parts
            .iter()
            .any(|c| c.quote.len() > 4096 || c.vector.len() != DIM)
    {
        return Err("Fragmentos inválidos".into());
    }
    let size = HEADER
        + parts
            .iter()
            .map(|p| 397 + p.quote.len() as u64)
            .sum::<u64>();
    let tmp = root.join(format!(
        "libro-{id}-{}-{}.tmp",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(err)?
            .as_nanos()
    ));
    let mut f = BufWriter::with_capacity(256 * 1024, fs::File::create_new(&tmp).map_err(err)?);
    let write = (move || -> std::io::Result<()> {
        f.write_all(MAGIC)?;
        f.write_all(sig.as_bytes())?;
        f.write_all(&size.to_le_bytes())?;
        f.write_all(&(parts.len() as u32).to_le_bytes())?;
        let mut data = [0; DIM];
        for c in parts {
            for x in [c.pos, c.start, c.quote.len() as u32] {
                f.write_all(&x.to_le_bytes())?
            }
            f.write_all(&[c.ocr as u8])?;
            for (a, b) in data.iter_mut().zip(&c.vector) {
                *a = *b as u8
            }
            f.write_all(&data)?;
            f.write_all(c.quote.as_bytes())?;
        }
        f.flush()?;
        f.get_ref().sync_all()
    })()
    .and_then(|_| fs::rename(&tmp, file_for(root, id)));
    if write.is_err() {
        let _ = fs::remove_file(tmp);
    }
    write.map_err(err)
}
#[derive(serde::Serialize)]
struct Match {
    id: i64,
    pos: u32,
    start: u32,
    quote: String,
    ocr: bool,
    score: f32,
}
fn search(f: fs::File, id: i64, n: u32, q: &[f32]) -> Result<Vec<Match>> {
    let mut input = BufReader::with_capacity(128 * 1024, f);
    let mut out = Vec::<Match>::new();
    let mut vector = [0; DIM];
    let mut text = [0; 4096];
    for _ in 0..n {
        let pos = number(&mut input)?;
        let start = number(&mut input)?;
        let len = number(&mut input)? as usize;
        if len > text.len() {
            return Err("Índice dañado".into());
        }
        let mut flag = [0];
        input.read_exact(&mut flag).map_err(err)?;
        input.read_exact(&mut vector).map_err(err)?;
        input.read_exact(&mut text[..len]).map_err(err)?;
        let mut score = 0.;
        let mut norm = 0.;
        for (v, x) in vector.iter().zip(q) {
            let v = (*v as i8) as f32;
            score += v * x;
            norm += v * v
        }
        score /= norm.sqrt().max(1.);
        if score < 0.21 || out.len() >= 40 && out[39].score >= score {
            continue;
        }
        out.push(Match {
            id,
            pos,
            start,
            quote: std::str::from_utf8(&text[..len]).map_err(err)?.to_owned(),
            ocr: flag[0] != 0,
            score,
        });
        out.sort_by(|a, b| b.score.total_cmp(&a.score));
        out.truncate(40);
    }
    Ok(out)
}
fn inspect(
    file: &Path,
    root: &Path,
    books: HashMap<i64, String>,
    mode: &str,
    lang: &str,
    query: Option<Vec<f32>>,
    only: Option<i64>,
) -> Result<Value> {
    let mut bytes = 0;
    let mut orphan = 0;
    let mut cached = HashMap::new();
    let mut rows = vec![];
    let mut hits = Vec::<Match>::new();
    if query.as_ref().is_some_and(|q| q.len() != DIM) {
        return Err("Consulta inválida".into());
    }
    for entry in fs::read_dir(root).map_err(err)? {
        let e = entry.map_err(err)?;
        let name = e.file_name().to_string_lossy().to_string();
        let Some(id) = name
            .strip_prefix("libro-")
            .and_then(|s| s.strip_suffix(".fidx"))
            .and_then(|s| s.parse::<i64>().ok())
        else {
            continue;
        };
        if mode == "ask" && Some(id) != only {
            continue;
        }
        if file_for(root, id) != e.path() || !e.file_type().map_err(err)?.is_file() {
            continue;
        }
        let unused = !books.contains_key(&id);
        if (mode == "clear" && only.is_none_or(|v| v == id)) || (mode == "prune" && unused) {
            fs::remove_file(e.path()).map_err(err)?;
            continue;
        }
        let len = e.metadata().map_err(err)?.len();
        bytes += len;
        if unused {
            orphan += len
        }
        cached.insert(id, len);
    }
    for (id, path) in books {
        let sig = source(file, id, &path, lang).ok();
        let size = cached.get(&id).copied().unwrap_or(0);
        let mut ready = false;
        let mut count = 0;
        if let Some(stamp) = &sig {
            if size > 0 {
                let mut f = fs::File::open(file_for(root, id)).map_err(err)?;
                if let Ok((saved, n)) = header(&mut f, size) {
                    if *stamp == saved {
                        ready = true;
                        count = n;
                        if let Some(q) = &query {
                            match search(f, id, n, q) {
                                Ok(found) => {
                                    hits.extend(found);
                                    hits.sort_by(|a, b| b.score.total_cmp(&a.score));
                                    hits.truncate(40)
                                }
                                Err(_) => ready = false,
                            }
                        }
                    }
                }
            }
        }
        rows.push(json!({"id":id,"stamp":sig,"size":size,"ready":ready,"count":count}));
    }
    Ok(
        json!({"path":root.display().to_string(),"bytes":bytes,"orphan":orphan,"rows":rows,"hits":hits}),
    )
}
#[tauri::command]
pub async fn index_scan(
    home: State<'_, Home>,
    db: State<'_, Db>,
    mode: String,
    lang: String,
    query: Option<Vec<f32>>,
    only: Option<i64>,
) -> Result<Value> {
    if mode == "choose" {
        if let Some(p) = rfd::AsyncFileDialog::new()
            .set_title("Carpeta del NAS para el índice de Yachay")
            .pick_folder()
            .await
        {
            let mut token = home.value("index_key")?;
            if token.is_empty() {
                token = home
                    .settings()?
                    .query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))
                    .map_err(err)?;
                home.set("index_key", &token)?;
            }
            if token.len() != 32 || !token.bytes().all(|x| x.is_ascii_hexdigit()) {
                return Err("Identificador de índice inválido".into());
            }
            let path = p.path().join("Folio-Indices").join(&token);
            fs::create_dir_all(path).map_err(err)?;
            home.set("index_base", &p.path().display().to_string())?;
        }
    }
    let Some(root) = directory(&home)? else {
        return Ok(Value::Null);
    };
    let file = home.file();
    let books = {
        let conn = db.lock().map_err(err)?;
        let mut stmt = conn
            .prepare(
                "SELECT id,path FROM books WHERE kind IN ('pdf','epub') AND (?1 IS NULL OR id=?1)",
            )
            .map_err(err)?;
        let list = stmt
            .query_map([if mode == "ask" { only } else { None }], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .map_err(err)?;
        list.collect::<rusqlite::Result<HashMap<i64, String>>>()
            .map_err(err)?
    };
    tauri::async_runtime::spawn_blocking(move || {
        inspect(&file, &root, books, &mode, &lang, query, only)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
pub async fn index_store(
    home: State<'_, Home>,
    db: State<'_, Db>,
    id: i64,
    stamp: String,
    lang: String,
    parts: Vec<Chunk>,
) -> Result<()> {
    let root = directory(&home)?.ok_or("Elige la carpeta de caché")?;
    let file = home.file();
    let path: String = db
        .lock()
        .map_err(err)?
        .query_row("SELECT path FROM books WHERE id=?", [id], |r| r.get(0))
        .map_err(err)?;
    tauri::async_runtime::spawn_blocking(move || {
        if source(&file, id, &path, &lang)? != stamp {
            return Err("Libro modificado durante la indexación".into());
        }
        store(&root, id, &stamp, &parts)
    })
    .await
    .map_err(err)?
}

#[test]
fn incremental_cache() {
    let root = std::env::temp_dir().join(format!(
        "folio-idx-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&root).unwrap();
    let db = root.join("profile.sqlite");
    let original = root.join("example.pdf");
    fs::write(&original, b"one").unwrap();
    let path = original.display().to_string();
    let sig = source(&db, 1, &path, "spa").unwrap();
    let chunk = Chunk {
        pos: 5,
        start: 11,
        quote: "Árbol".into(),
        ocr: false,
        vector: vec![5; DIM],
    };
    store(&root, 1, &sig, &[chunk]).unwrap();
    let inspect_one = |mode: &str| {
        inspect(
            &db,
            &root,
            HashMap::from([(1, path.clone())]),
            mode,
            "spa",
            Some(vec![1. / (DIM as f32).sqrt(); DIM]),
            None,
        )
        .unwrap()
    };
    let first = inspect_one("scan");
    assert_eq!(first["rows"][0]["ready"], true);
    assert_eq!(first["hits"][0]["quote"], "Árbol");
    assert_eq!(first["hits"][0]["start"], 11);
    assert_eq!(first["hits"][0]["pos"], 5);
    assert_ne!(sig, source(&db, 1, &path, "eng").unwrap());
    fs::write(&original, b"different").unwrap();
    let next = inspect_one("scan");
    assert_eq!(next["rows"][0]["ready"], false);
    assert_eq!(next["hits"], json!([]));
    store(&root, 1, &source(&db, 1, &path, "spa").unwrap(), &[]).unwrap();
    assert_eq!(inspect_one("scan")["rows"][0]["ready"], true);
    store(&root, 2, &sig, &[]).unwrap();
    assert!(inspect_one("scan")["orphan"].as_u64().unwrap() > 0);
    assert_eq!(inspect_one("prune")["orphan"], 0);
    assert!(file_for(&root, 1).is_file());
    fs::write(file_for(&root, 1), b"broken").unwrap();
    assert_eq!(inspect_one("scan")["rows"][0]["ready"], false);
    assert_eq!(inspect_one("clear")["bytes"], 0);
    assert_eq!(fs::read(&original).unwrap(), b"different");
    fs::remove_file(original).unwrap();
    fs::remove_dir(root).unwrap()
}
