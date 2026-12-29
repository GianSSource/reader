use super::*;
use serde_json::Value;
use std::{
    os::windows::process::CommandExt,
    process::Command,
    time::{Duration, Instant},
};
fn encode(s: &str) -> String {
    s.bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) {
                (b as char).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect()
}
fn query(isbn: &str, title: &str, author: &str) -> Result<String> {
    if !isbn.is_empty() {
        if !(isbn.len() == 10 || isbn.len() == 13)
            || !isbn
                .bytes()
                .enumerate()
                .all(|(i, b)| b.is_ascii_digit() || (i == 9 && isbn.len() == 10 && b == b'X'))
        {
            return Err("ISBN inválido".into());
        }
        return Ok(format!(
            "https://openlibrary.org/api/books?bibkeys=ISBN:{isbn}&format=json&jscmd=data"
        ));
    }
    if title.trim().is_empty() || title.len() > 2000 || author.len() > 2000 {
        return Err("Revisa el título y el autor".into());
    }
    let mut url=format!("https://openlibrary.org/search.json?fields=title,author_name,cover_i,first_publish_year,subject,publisher&limit=6&title={}",encode(title.trim()));
    if !author.trim().is_empty() {
        url.push_str("&author=");
        url.push_str(&encode(author.trim()));
    }
    Ok(url)
}
pub(super) fn get(url: String, cover: bool) -> Result<Vec<u8>> {
    let root = std::env::var_os("SystemRoot").ok_or("Windows no disponible")?;
    let mut cmd = Command::new(PathBuf::from(root).join("System32").join("curl.exe"));
    cmd.creation_flags(0x08000000).args([
        "-q",
        "--silent",
        "--fail",
        "--globoff",
        "--proto",
        "=https",
        "--connect-timeout",
        "7",
        "--max-time",
        "20",
        "--max-filesize",
        "5242880",
        "--user-agent",
        "Yachay/1.0.0 (Windows)",
    ]);
    if cover {
        cmd.args(["--location", "--max-redirs", "5", "--proto-redir", "=https"]);
    }
    let out = cmd
        .arg(url)
        .output()
        .map_err(|_| "No se pudo iniciar curl de Windows")?;
    if !out.status.success() || out.stdout.len() > 5242880 {
        return Err(
            "No se pudo descargar el contenido. Comprueba la conexión o inténtalo más tarde."
                .into(),
        );
    }
    Ok(out.stdout)
}
fn search(isbn: String, title: String, author: String) -> Result<Value> {
    static LAST: Mutex<Option<Instant>> = Mutex::new(None);
    let url = query(&isbn, &title, &author)?;
    {
        let mut last = LAST.lock().map_err(err)?;
        if last.is_some_and(|t| t.elapsed() < Duration::from_secs(1)) {
            return Err("Espera un segundo entre consultas.".into());
        }
        *last = Some(Instant::now());
    }
    let data = get(url, false)?;
    serde_json::from_slice(&data).map_err(|_| "Respuesta de Open Library no válida".into())
}
#[tauri::command]
pub async fn open_library(isbn: String, title: String, author: String) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || search(isbn, title, author))
        .await
        .map_err(err)?
}
fn image(id: u32) -> Result<Vec<u8>> {
    let bytes = get(
        format!("https://covers.openlibrary.org/b/id/{id}-L.jpg?default=false"),
        true,
    )?;
    if !bytes.starts_with(&[255, 216, 255]) {
        return Err("Portada no disponible".into());
    }
    Ok(bytes)
}
#[tauri::command]
pub async fn open_cover(id: u32) -> Result<tauri::ipc::Response> {
    tauri::async_runtime::spawn_blocking(move || image(id).map(tauri::ipc::Response::new))
        .await
        .map_err(err)?
}
#[test]
fn only_selected_fields() {
    assert_eq!(
        query("9780306406157", "private", "private").unwrap(),
        "https://openlibrary.org/api/books?bibkeys=ISBN:9780306406157&format=json&jscmd=data"
    );
    assert!(query("", "Árbol & sol", "A+B")
        .unwrap()
        .ends_with("&title=%C3%81rbol%20%26%20sol&author=A%2BB"));
    assert!(query("123&extra", "a", "b").is_err());
}
#[test]
#[ignore = "Acceso opcional a Open Library con datos públicos"]
fn public_example() {
    let data = search("9780306406157".into(), String::new(), String::new()).unwrap();
    assert!(data["ISBN:9780306406157"]["title"].is_string());
    assert!(image(1162784).unwrap().len() > 1000);
    let found = search(String::new(), "Don Quijote".into(), "Cervantes".into()).unwrap();
    assert!(found["docs"][0]["title"].is_string())
}
