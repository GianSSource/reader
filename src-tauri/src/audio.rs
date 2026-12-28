use super::*;
use std::io::{Read, Seek, SeekFrom};
use tauri::http::{Request, Response};

const EXT: &[&str] = &["mp3", "m4a", "m4b", "wav", "flac", "ogg"];
fn mime(path: &std::path::Path) -> Option<&'static str> {
    match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "mp3" => Some("audio/mpeg"),
        "m4a" | "m4b" => Some("audio/mp4"),
        "wav" => Some("audio/wav"),
        "flac" => Some("audio/flac"),
        "ogg" => Some("audio/ogg"),
        _ => None,
    }
}
#[tauri::command]
pub async fn add_audio(db: State<'_, Db>) -> Result<usize> {
    let Some(files) = rfd::AsyncFileDialog::new()
        .add_filter("Audiolibros", EXT)
        .pick_files()
        .await
    else {
        return Ok(0);
    };
    let mut c = db.lock().map_err(err)?;
    let tx = c.transaction().map_err(err)?;
    let mut count = 0;
    for file in files {
        let path = file.path();
        if mime(path).is_none() {
            continue;
        }
        count += tx
            .execute(
                "INSERT OR IGNORE INTO audiobooks(path,title) VALUES(?,?)",
                params![
                    path.to_string_lossy(),
                    path.file_stem().unwrap_or_default().to_string_lossy()
                ],
            )
            .map_err(err)?;
    }
    tx.commit().map_err(err)?;
    Ok(count)
}
#[tauri::command]
pub fn audio_list(db: State<Db>) -> Result<Vec<serde_json::Value>> {
    let c = db.lock().map_err(err)?;
    let mut stmt = c
        .prepare("SELECT id,title,position,duration FROM audiobooks ORDER BY touched DESC,id DESC")
        .map_err(err)?;
    let rows=stmt.query_map([],|r|Ok(serde_json::json!({"id":r.get::<_,i64>(0)?,"title":r.get::<_,String>(1)?,"position":r.get::<_,f64>(2)?,"duration":r.get::<_,f64>(3)?}))).map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}
#[tauri::command]
pub fn audio_save(db: State<Db>, id: i64, position: f64, duration: f64) -> Result<()> {
    if !duration.is_finite() || duration <= 0.0 || !position.is_finite() {
        return Err("Duración desconocida".into());
    }
    db.lock()
        .map_err(err)?
        .execute(
            "UPDATE audiobooks SET position=?,duration=?,touched=unixepoch('subsec') WHERE id=?",
            params![position.clamp(0.0, duration), duration, id],
        )
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
pub fn audio_remove(db: State<Db>, id: i64) -> Result<()> {
    db.lock()
        .map_err(err)?
        .execute("DELETE FROM audiobooks WHERE id=?", [id])
        .map_err(err)?;
    Ok(())
}
const CHUNK: u64 = 2 * 1024 * 1024;
fn interval(range: &str, len: u64) -> Option<(u64, u64)> {
    let (a, b) = range.strip_prefix("bytes=")?.split_once('-')?;
    let last = len.checked_sub(1)?;
    let start = if a.is_empty() {
        len.saturating_sub(b.parse().ok()?)
    } else {
        a.parse().ok()?
    };
    let end = if a.is_empty() || b.is_empty() {
        last
    } else {
        last.min(b.parse().ok()?)
    };
    (start <= end).then(|| (start, end.min(start.saturating_add(CHUNK - 1))))
}
fn stream(req: Request<Vec<u8>>, path: String) -> std::result::Result<Response<Vec<u8>>, u16> {
    let kind = mime(std::path::Path::new(&path)).ok_or(404u16)?;
    let mut file = std::fs::File::open(path).map_err(|_| 404u16)?;
    let meta = file.metadata().map_err(|_| 404u16)?;
    if !meta.is_file() {
        return Err(404);
    }
    let len = meta.len();
    let mut res = Response::builder()
        .header("Content-Type", kind)
        .header("Accept-Ranges", "bytes")
        .header("Cache-Control", "no-store");
    if req.method() == "HEAD" {
        return res
            .header("Content-Length", len)
            .body(vec![])
            .map_err(|_| 500);
    }
    let range = req.headers().get("range").and_then(|v| v.to_str().ok());
    let Some((start, end)) = interval(range.unwrap_or("bytes=0-"), len) else {
        return res
            .status(416)
            .header("Content-Range", format!("bytes */{len}"))
            .body(vec![])
            .map_err(|_| 500);
    };
    if range.is_some() || len > CHUNK {
        res = res
            .status(206)
            .header("Content-Range", format!("bytes {start}-{end}/{len}"))
    }
    file.seek(SeekFrom::Start(start)).map_err(|_| 500u16)?;
    let mut data = vec![0; (end - start + 1) as usize];
    file.read_exact(&mut data).map_err(|_| 500u16)?;
    res.header("Content-Length", data.len())
        .body(data)
        .map_err(|_| 500)
}
pub fn serve(db: &Db, req: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let path = req
        .uri()
        .path()
        .strip_prefix('/')
        .and_then(|n| n.parse::<i64>().ok())
        .and_then(|id| {
            db.lock()
                .ok()?
                .query_row("SELECT path FROM audiobooks WHERE id=?", [id], |r| {
                    r.get::<_, String>(0)
                })
                .ok()
        });
    path.ok_or(404u16)
        .and_then(|p| stream(req, p))
        .unwrap_or_else(|status| Response::builder().status(status).body(vec![]).unwrap())
}
#[test]
fn audio_ranges() {
    assert_eq!(interval("bytes=10-", CHUNK * 4), Some((10, CHUNK + 9)));
    assert_eq!(interval("bytes=-5", 10), Some((5, 9)));
    assert_eq!(interval("bytes=1-4", 8), Some((1, 4)));
    for s in ["bytes=9-", "bytes=-0", "bytes=4-2", "bytes=0-1,2-3"] {
        assert!(interval(s, 8).is_none())
    }
    assert!(interval("bytes=0-", 0).is_none());
}

#[test]
fn reads_only_catalogued_audio_ranges() {
    let db = Mutex::new(Connection::open_in_memory().unwrap());
    let path = std::env::temp_dir().join(format!(
        "folio-test-{}-{}.wav",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::write(&path, b"0123456789").unwrap();
    {
        let c = db.lock().unwrap();
        initialize(&c).unwrap();
        c.execute(
            "INSERT INTO audiobooks(path,title) VALUES(?, 'Test')",
            [path.to_string_lossy()],
        )
        .unwrap();
    }
    let request = |uri: &str, range: &str| {
        Request::builder()
            .uri(uri)
            .header("Range", range)
            .body(Vec::new())
            .unwrap()
    };
    let reply = serve(&db, request("/1", "bytes=2-6"));
    assert_eq!(reply.status(), 206);
    assert_eq!(reply.headers()["content-range"], "bytes 2-6/10");
    assert_eq!(reply.body(), b"23456");
    assert_eq!(serve(&db, request("/1", "bytes=30-")).status(), 416);
    assert_eq!(serve(&db, request("/2", "bytes=0-")).status(), 404);
    std::fs::remove_file(path).unwrap();
}
