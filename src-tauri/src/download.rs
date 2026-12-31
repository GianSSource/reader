use super::*;
#[path = "resume.rs"]
mod resume;
#[path = "download_storage.rs"]
pub mod storage;
use serde_json::{json, Value};
use std::{
    fs,
    io::Read,
    net::{Ipv4Addr, ToSocketAddrs},
    os::windows::process::CommandExt,
    path::Path,
    process::{Command, Stdio},
    sync::atomic::{AtomicU8, Ordering},
    time::{Duration, Instant},
};
use storage::{Destination, Hints};
use tauri::Url;

const LIMIT: u64 = 256 * 1024 * 1024;
static STATUS: AtomicU8 = AtomicU8::new(0);
// Slot zero is reserved for ordinary browsing. The other four run independent searches. Slot five refreshes expired links.
static CATALOGS: [AtomicU8; 6] = [const { AtomicU8::new(0) }; 6];
struct Job(&'static AtomicU8);
impl Drop for Job {
    fn drop(&mut self) {
        self.0.store(0, Ordering::Release)
    }
}
struct Temp(PathBuf);
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

fn address(input: &str) -> Result<Url> {
    let mut u = Url::parse(input.trim()).map_err(|_| "Dirección incorrecta")?;
    if input.len() > 8192
        || u.scheme() != "https"
        || !u.username().is_empty()
        || u.password().is_some()
        || u.port().is_some()
        || u.domain().is_none()
    {
        return Err("Usa un dominio público HTTPS sin credenciales ni puertos especiales.".into());
    }
    u.set_fragment(None);
    Ok(u)
}
fn public(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    !ip.is_private()
        && !ip.is_loopback()
        && !ip.is_link_local()
        && !ip.is_documentation()
        && a > 0
        && a < 224
        && !(a == 100 && (64..=127).contains(&b))
        && !(a == 198 && (18..=19).contains(&b))
        && !(a == 192 && b == 0 && c == 0)
        && !(a == 192 && b == 88 && c == 99)
}
fn cancelled(status: &AtomicU8) -> Result<()> {
    if status.load(Ordering::Acquire) == 3 {
        return Err("Descarga pausada.".into());
    }
    if status.load(Ordering::Acquire) == 2 {
        return Err("Descarga cancelada.".into());
    }
    Ok(())
}
fn windows(tool: &str) -> Result<Command> {
    let root = std::env::var_os("SystemRoot").ok_or("Windows no disponible")?;
    let mut cmd = Command::new(PathBuf::from(root).join(tool));
    cmd.creation_flags(0x08000000);
    Ok(cmd)
}
// Follow only the two public download controls, never scripts or ad links.
fn host_page(html: &str) -> Option<Url> {
    let code = html
        .split_once("var linkCode = \"")?
        .1
        .split_once('"')?
        .0
        .trim_end_matches('/');
    if code.is_empty()
        || code.len() > 100
        || !code
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return None;
    }
    Url::parse(&format!("https://www.antupload.com/file/{code}/")).ok()
}
fn host_file(page: &Url, html: &str) -> Option<Url> {
    let code = page.path().strip_prefix("/file/")?.trim_end_matches('/');
    let path = html
        .split_once("id=\"downloadB\" href=\"")?
        .1
        .split_once('"')?
        .0;
    let url = page.join(path).ok()?;
    (url.origin() == page.origin() && url.path().starts_with(&format!("/filed/{code}/")))
        .then_some(url)
}
fn transfer(
    mut url: Url,
    path: &Path,
    progress: &tauri::ipc::Channel<u64>,
    slot: Option<usize>,
) -> Result<Url> {
    let catalog = slot.is_some();
    let status = slot.map_or(&STATUS, |i| &CATALOGS[i]);
    let limit = if catalog { 4 * 1024 * 1024 } else { LIMIT };
    let mut session: Option<(Temp, Url)> = None;
    for _ in 0..8 {
        cancelled(status)?;
        let host = url.domain().ok_or("Dominio incorrecto")?;

        let ip = (host, 443)
            .to_socket_addrs()
            .map_err(|_| "TEMP|No se pudo resolver el dominio.")?
            .find_map(|s| match s.ip() {
                std::net::IpAddr::V4(ip) if public(ip) => Some(ip),
                _ => None,
            })
            .ok_or("Se necesita una dirección IPv4 pública.")?;
        // Pin the validated address. Revalidate each redirect, including its scheme.
        let mut command = windows("System32/curl.exe")?;
        command.arg("-q");
        let prior = if catalog {
            None
        } else {
            resume::checkpoint(path, &url)
        };
        if let Some((n, tag)) = &prior {
            command.args([
                "--range",
                &format!("{n}-"),
                "--header",
                &format!("If-Range: {tag}"),
            ]);
        }
        if let Some((jar, page)) = &session {
            if page == &url {
                command.arg("--cookie-jar").arg(&jar.0);
            } else if page.origin() == url.origin() && url.path().starts_with("/filed/") {
                command
                    .arg("--cookie")
                    .arg(&jar.0)
                    .arg("--referer")
                    .arg(page.as_str());
            }
        }
        let mut child = command
            .args([
                "--include",
                "--silent",
                "--globoff",
                "--proto",
                "=https",
                "--noproxy",
                "*",
                "--ipv4",
                "--resolve",
                &format!("{host}:443:{ip}"),
                "--connect-timeout",
                "12",
                "--max-time",
                if catalog { "25" } else { "180" },
                "--max-filesize",
                &limit.to_string(),
                "--user-agent",
                concat!("Yachay/", env!("CARGO_PKG_VERSION"), " (Windows)"),
            ])
            .arg("--url")
            .arg(url.as_str())
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .stdout(Stdio::piped())
            .spawn()
            .map_err(|_| "No se pudo iniciar curl de Windows.")?;
        let input = child.stdout.take().unwrap();
        let dest = path.to_owned();
        let source = url.clone();
        let ranged = prior.is_some();
        let receiver = std::thread::spawn(move || {
            resume::receive(input, &dest, &source, prior, limit, !catalog)
        });
        let started = Instant::now();
        let mut last = 0;
        loop {
            let size = fs::metadata(path).map_or(0, |m| m.len());
            if cancelled(status).is_err() || size > limit || started.elapsed().as_secs() > 185 {
                let _ = child.kill();
                let _ = child.wait();
                let _ = receiver.join();
                cancelled(status)?;
                return Err("Se superó el límite de tamaño o tiempo.".into());
            }
            if size != last {
                let _ = progress.send(size);
                last = size
            }
            if child.try_wait().map_err(err)?.is_some() {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let out = child.wait_with_output().map_err(err)?;
        let received = receiver
            .join()
            .map_err(|_| "Error al recibir la descarga.")?;
        if ranged && matches!(received, Ok((416, _, _))) && out.status.success() {
            resume::discard(path);
            continue;
        }
        if let Err(ref message) = received {
            if message.starts_with("Espacio insuficiente") || out.status.code() == Some(23) {
                return Err(message.clone());
            }
        }
        if !out.status.success() {
            return Err(match out.status.code() {
                Some(63) => "Descarga mayor de 256 MiB.",
                Some(28) => "TEMP|El servidor tardó demasiado en responder.",
                Some(6 | 7 | 18 | 52 | 55 | 56 | 92) => "TEMP|Conexión interrumpida.",
                _ => "No se pudo completar la transferencia HTTPS.",
            }
            .into());
        }
        let (code, location, size) = received?;
        match code {
            200 | 206 => {
                if size == 0 {
                    return Err("Respuesta vacía.".into());
                }
                let intermediate = host == "ww3.lectulandia.com" && url.path() == "/download.php";
                let hosted = session.as_ref().is_some_and(|(_, page)| page == &url);
                if (intermediate || hosted)
                    && fs::metadata(path).map_err(err)?.len() <= 4 * 1024 * 1024
                {
                    if let Ok(html) = fs::read_to_string(path) {
                        if intermediate {
                            if let Some(page) = host_page(&html) {
                                let jar = std::env::temp_dir().join(format!(
                                    "yachay-{}.cookies",
                                    path.file_name().unwrap().to_string_lossy()
                                ));
                                fs::File::create_new(&jar).map_err(err)?;
                                session = Some((Temp(jar), page.clone()));
                                url = page;
                                continue;
                            }
                        } else if let Some(file) = host_file(&url, &html) {
                            url = address(file.as_str())?;
                            continue;
                        }
                    }
                }
                return Ok(url);
            }
            301 | 302 | 303 | 307 | 308 => {
                let next = url.join(&location).map_err(err)?;
                let next = next.as_str();
                if session.is_some() && next.starts_with("http:") {
                    return Err(
                        "El alojamiento rechazó la descarga segura. Prueba en el navegador.".into(),
                    );
                }
                url = address(next)?
            }
            408 | 500 | 502 | 503 | 504 => {
                return Err("TEMP|Servidor temporalmente no disponible.".into())
            }
            404 | 410 => return Err(
                "EXPIRED|El enlace ha caducado o ya no está disponible. Vuelve a abrir la ficha."
                    .into(),
            ),
            403 | 401 | 429 => {
                return Err(
                    "La web solicita acceso o limita las consultas. Continúa en el navegador."
                        .into(),
                )
            }
            _ => return Err("La web no entregó el archivo. Revisa el enlace.".into()),
        }
    }
    Err("Demasiadas redirecciones.".into())
}

fn format(path: &Path) -> Result<Option<&'static str>> {
    let f = fs::File::open(path).map_err(err)?;
    let size = f.metadata().map_err(err)?.len();
    if size == 0 || size > LIMIT {
        return Err("Archivo vacío o mayor de 256 MiB.".into());
    }
    let mut bytes = Vec::new();
    f.take(65536).read_to_end(&mut bytes).map_err(err)?;
    if bytes.starts_with(b"%PDF-") {
        return Ok(Some("pdf"));
    }
    let kind = if bytes.starts_with(b"PK\x03\x04") {
        if bytes.windows(20).any(|s| s == b"application/epub+zip")
            || bytes.windows(22).any(|s| s == b"META-INF/container.xml")
        {
            return Ok(Some("epub"));
        }
        "cbz"
    } else if bytes.starts_with(b"Rar!\x1a\x07") {
        "cbr"
    } else if bytes.starts_with(b"7z\xbc\xaf\x27\x1c") {
        "cb7"
    } else if bytes.get(257..262) == Some(b"ustar") {
        "cbt"
    } else if size <= 4 * 1024 * 1024
        && String::from_utf8_lossy(&bytes)
            .to_lowercase()
            .contains("<a ")
    {
        return Ok(None);
    } else {
        return Err(
            "No es un libro compatible ni una página con enlaces. Continúa en el navegador.".into(),
        );
    };
    manga::read(path, None)?;
    Ok(Some(kind))
}
fn title(input: &str) -> String {
    let name: String = input
        .chars()
        .filter(|c| c.is_alphanumeric() || " ,.-_()".contains(*c))
        .take(90)
        .collect();
    let name = name.trim_matches([' ', '.']);
    if name.is_empty() {
        "Libro".into()
    } else {
        name.into()
    }
}

#[cfg(test)]
fn fetch(
    input: &str,
    label: &str,
    db_path: &Path,
    progress: &tauri::ipc::Channel<u64>,
) -> Result<Value> {
    fetch_to(
        Destination::default_for(db_path),
        Hints::default(),
        input,
        label,
        db_path,
        progress,
    )
}
fn fetch_to(
    destination: Destination,
    hint: Hints,
    input: &str,
    label: &str,
    db_path: &Path,
    progress: &tauri::ipc::Channel<u64>,
) -> Result<Value> {
    let status = &STATUS;
    let url = address(input)?;
    destination.prepare()?;
    let path = resume::partial(&destination.parts, &url);
    for p in [&path, &path.with_extension("validator")] {
        if fs::symlink_metadata(p).is_ok_and(|m| {
            !m.is_file() || std::os::windows::fs::MetadataExt::file_attributes(&m) & 0x400 != 0
        }) {
            return Err("Archivo temporal no válido.".into());
        }
    }
    let final_url = match transfer(url, &path, progress, None)
        .and_then(|u| cancelled(status).map(|_| u))
    {
        Ok(u) => u,
        Err(e) => {
            if status.load(Ordering::Acquire) == 2 || !path.with_extension("validator").exists() {
                resume::discard(&path);
            }
            if status.load(Ordering::Acquire) == 1 && !destination.root.is_dir() {
                return Err("TEMP|Se perdió la conexión con la carpeta de descargas.".into());
            }
            return Err(e);
        }
    };
    let _ = fs::remove_file(path.with_extension("validator"));
    let tmp = Temp(path);
    let Some(kind) = format(&tmp.0)? else {
        let html = fs::read(&tmp.0).map_err(err)?;
        return Ok(json!({"url":final_url.as_str(),"html":String::from_utf8_lossy(&html)}));
    };
    let digest = exchange::digest(&tmp.0)?;

    let conn = Connection::open(db_path).map_err(err)?;
    let mut query = conn
        .prepare("SELECT id,path FROM books WHERE kind=?")
        .map_err(err)?;
    let rows = query
        .query_map([kind], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?))
        })
        .map_err(err)?;
    let len = tmp.0.metadata().map_err(err)?.len();
    for row in rows {
        cancelled(status)?;
        let (id, path) = row.map_err(err)?;
        let p = PathBuf::from(path);
        if p.metadata().is_ok_and(|m| m.len() == len)
            && exchange::digest(&p).ok().as_ref() == Some(&digest)
        {
            return Ok(json!({"id":id,"duplicate":true,"path":p,"kind":kind}));
        }
    }
    cancelled(status)?;
    let (dir, internal_title) = destination.output(&tmp.0, kind, &hint)?;
    let name = internal_title.unwrap_or_else(|| title(label));
    cancelled(status)?;
    let dest = dir.join(format!("{} - {}.{}", name, &digest[..12], kind));
    if dest.exists() {
        if exchange::digest(&dest)? != digest {
            return Err("Ya existe otro archivo con ese nombre.".into());
        }
    } else {
        fs::rename(&tmp.0, &dest).map_err(err)?;
    }
    conn.execute(
        "INSERT OR IGNORE INTO books(path,title,kind) VALUES(?,?,?)",
        params![dest.to_string_lossy(), name, kind],
    )
    .map_err(err)?;
    let duplicate = conn.changes() == 0;
    let id: i64 = conn
        .query_row(
            "SELECT id FROM books WHERE path=?",
            [dest.to_string_lossy()],
            |row| row.get(0),
        )
        .map_err(err)?;
    Ok(json!({"id":id,"path":dest,"duplicate":duplicate,"kind":kind}))
}

#[tauri::command]
pub async fn web_import(
    home: State<'_, Home>,
    url: String,
    label: String,
    hints: Option<Hints>,
    progress: tauri::ipc::Channel<u64>,
) -> Result<Value> {
    let destination = Destination::load(&home)?;
    STATUS
        .compare_exchange(0, 1, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "Hay otra descarga en curso.")?;
    let file = home.file();
    tauri::async_runtime::spawn_blocking(move || {
        let _job = Job(&STATUS);
        fetch_to(
            destination,
            hints.unwrap_or_default(),
            &url,
            &label,
            &file,
            &progress,
        )
    })
    .await
    .map_err(err)?
}
#[tauri::command]
pub async fn web_catalog(
    url: String,
    slot: Option<usize>,
    progress: tauri::ipc::Channel<u64>,
) -> Result<Value> {
    let url = address(&url)?;
    let slot = slot.unwrap_or(0);
    let status = CATALOGS.get(slot).ok_or("Consulta incorrecta.")?;
    status
        .compare_exchange(0, 1, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "Hay otra consulta en curso.")?;
    let guard = Job(status);
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        let path = std::env::temp_dir().join(format!(
            "yachay-catalog-{slot}-{}-{}.part",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(err)?
                .as_nanos()
        ));
        fs::File::create_new(&path).map_err(err)?;
        let tmp = Temp(path);
        let final_url = transfer(url, &tmp.0, &progress, Some(slot))?;
        cancelled(status)?;
        let text =
            fs::read_to_string(&tmp.0).map_err(|_| "El catálogo no devolvió una página válida.")?;
        if !text
            .trim_start_matches('\u{feff}')
            .trim_start()
            .starts_with(['<', '{'])
        {
            return Err("Respuesta de catálogo no válida.".into());
        }
        Ok(json!({"url":final_url.as_str(),"html":text}))
    })
    .await
    .map_err(err)?
}

#[tauri::command]
pub fn web_discard(home: State<Home>, url: String) -> Result<()> {
    let dir = Destination::load(&home)?.parts;
    if !dir.is_dir() {
        return Ok(());
    }
    storage::normal_dir(&dir)?;
    let path = resume::partial(&dir, &address(&url)?);
    resume::discard(&path);
    Ok(())
}
#[tauri::command]
pub fn web_cancel(catalog: Option<bool>, pause: Option<bool>, slot: Option<usize>) {
    let status = if catalog.unwrap_or(false) {
        let Some(status) = CATALOGS.get(slot.unwrap_or(0)) else {
            return;
        };
        status
    } else {
        &STATUS
    };
    let _ = status.compare_exchange(
        1,
        if pause.unwrap_or(false) { 3 } else { 2 },
        Ordering::AcqRel,
        Ordering::Acquire,
    );
}
#[tauri::command]
pub fn web_browser(url: String) -> Result<()> {
    let target = address(&url)?;
    windows("explorer.exe")?
        .arg(target.as_str())
        .spawn()
        .map_err(err)?;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn controls() {
        let page = host_page(r#"var linkCode = "abc123/";"#).unwrap();
        assert!(host_page(r#"var linkCode = "../other";"#).is_none());
        assert!(host_file(&page, r#"<a id="downloadB" href="/filed/abc123/Libro">"#).is_some());
        assert!(host_file(
            &page,
            r#"<a id="downloadB" href="//other.net/filed/abc123/Libro">"#
        )
        .is_none());
        assert!(host_file(&page, r#"<a id="downloadB" href="/filed/otro/Libro">"#).is_none());
    }
    #[test]
    fn limits() {
        for u in [
            "file:///c:/x",
            "http://example.org",
            "https://user@example.org",
            "https://localhost:8888",
            "https://127.0.0.1",
            "https://[::1]",
        ] {
            assert!(address(u).is_err())
        }
        for ip in [
            "127.0.0.1",
            "10.0.0.1",
            "169.254.169.254",
            "192.168.0.2",
            "100.64.1.1",
        ] {
            assert!(!public(ip.parse().unwrap()))
        }
        assert!(address("https://www.gutenberg.org/ebooks/").is_ok());
        assert_eq!(title("../Libro: / 1"), "Libro  1");
    }
    #[test]
    #[ignore = "Consulta pública y descarga temporal de dominio público"]
    fn public_catalog() {
        let dir = std::env::temp_dir().join(format!("yachay-download-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("prueba.sqlite");
        initialize(&Connection::open(&file).unwrap()).unwrap();
        let progress = tauri::ipc::Channel::<u64>::new(|_| Ok(()));
        let search = fetch(
            "https://ww3.lectulandia.com/?s=don+quijote",
            "",
            &file,
            &progress,
        )
        .unwrap();
        assert!(search["html"].as_str().unwrap().contains("/book/"));
        println!("OK búsqueda Lectulandia");
        let url = "https://www.gutenberg.org/ebooks/1342.epub3.images";
        let result = fetch(url, "Pride and Prejudice", &file, &progress).unwrap();
        assert_eq!(result["kind"], "epub");
        let repeated = fetch(url, "Repetido", &file, &progress).unwrap();
        assert_eq!(repeated["duplicate"], true);
        assert!(result["id"].is_i64());
        assert_eq!(result["id"], repeated["id"]);
        fs::remove_file(result["path"].as_str().unwrap()).unwrap();
        fs::remove_file(&file).unwrap();
        fs::remove_dir(file.with_extension("descargas")).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
