use super::*;
use sha2::{Digest, Sha256};
use std::os::windows::{ffi::OsStrExt, fs::MetadataExt};

#[link(name = "kernel32")]
extern "system" {
    fn GetDiskFreeSpaceExW(
        path: *const u16,
        available: *mut u64,
        total: *mut u64,
        free: *mut u64,
    ) -> i32;
}

pub(super) fn available(path: &Path) -> Option<u64> {
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain([92, 0]).collect();
    let mut bytes = 0;
    // Windows accepts a local directory or UNC share. Respect the user's quota.
    let ok = unsafe {
        GetDiskFreeSpaceExW(
            wide.as_ptr(),
            &mut bytes,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    (ok != 0).then_some(bytes)
}
pub(super) struct Destination {
    pub root: PathBuf,
    pub parts: PathBuf,
    pub layout: String,
    custom: bool,
}
impl Destination {
    pub fn default_for(db: &Path) -> Self {
        let root = db.with_extension("descargas");
        Self {
            parts: root.clone(),
            root,
            layout: "flat".into(),
            custom: false,
        }
    }
    pub fn load(home: &Home) -> Result<Self> {
        let db = home.file();
        let mut d = Self::default_for(&db);
        let folder = home.value("downloads.folder")?;
        let layout = home.value("downloads.layout")?;
        if !folder.is_empty() {
            let root = PathBuf::from(folder);
            if !root.is_absolute() {
                return Err("Ruta de descarga no válida.".into());
            }
            if root != d.root {
                let hash = Sha256::digest(db.to_string_lossy().as_bytes());
                let id: String = hash[..12].iter().map(|b| format!("{b:02x}")).collect();
                d.parts = root.join(format!(".yachay-{id}"));
                d.root = root;
                d.custom = true;
            }
        }
        if valid_layout(&layout) {
            d.layout = layout;
        }
        Ok(d)
    }
    pub fn prepare(&self) -> Result<()> {
        if self.custom && !self.root.is_dir() {
            return Err(
                "TEMP|Destino no disponible. Comprueba la conexión al NAS o la carpeta.".into(),
            );
        }
        fs::create_dir_all(&self.parts)
            .map_err(|e| format!("No se puede escribir en el destino. {e}"))?;
        normal_dir(&self.parts)?;
        Ok(())
    }
    pub fn output(
        &self,
        path: &Path,
        kind: &str,
        hint: &Hints,
    ) -> Result<(PathBuf, Option<String>)> {
        if self.layout == "flat" {
            return Ok((self.root.clone(), None));
        }
        let meta = if kind != "pdf" {
            manga::metadata_xml(path, kind == "epub")
                .ok()
                .map(|xml| parse(&xml))
                .unwrap_or_default()
        } else {
            Hints::default()
        };
        let author = segment(&meta.author)
            .or_else(|| segment(&hint.author))
            .unwrap_or_else(|| "Sin autor".into());
        let series = segment(&meta.series).or_else(|| segment(&hint.series));
        let mut dir = self.root.clone();
        for folder in [
            Some(author),
            if self.layout == "series" {
                series
            } else {
                None
            },
        ]
        .into_iter()
        .flatten()
        {
            dir.push(folder);
            if let Err(e) = fs::create_dir(&dir) {
                if e.kind() != std::io::ErrorKind::AlreadyExists {
                    return Err(err(e));
                }
            }
            normal_dir(&dir)?;
        }
        Ok((dir, segment(&meta.title).map(|_| title(&meta.title))))
    }
}
pub(super) fn normal_dir(path: &Path) -> Result<()> {
    let m = fs::symlink_metadata(path).map_err(err)?;
    if !m.is_dir() || m.file_attributes() & 0x400 != 0 {
        return Err("La subcarpeta no es un directorio normal.".into());
    }
    Ok(())
}
fn valid_layout(s: &str) -> bool {
    matches!(s, "flat" | "author" | "series")
}
fn segment(input: &str) -> Option<String> {
    let text: String = input
        .chars()
        .filter(|c| c.is_alphanumeric() || " ,.-_()".contains(*c))
        .take(50)
        .collect();
    let name = text.trim_matches([' ', '.']);
    if name.is_empty() {
        return None;
    }
    let stem = name.split('.').next()?.trim().to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (["COM", "LPT"].iter().any(|s| stem.starts_with(s)) && stem.chars().count() == 4);
    Some(if reserved {
        format!("_{name}")
    } else {
        name.to_string()
    })
}
#[derive(Default, serde::Deserialize)]
#[serde(default)]
pub struct Hints {
    #[serde(skip)]
    title: String,
    pub author: String,
    pub series: String,
}

fn parse(xml: &[u8]) -> Hints {
    use quick_xml::{events::Event, Reader};
    let mut r = Reader::from_reader(xml);
    let mut out = Hints::default();
    loop {
        match r.read_event() {
            Ok(event @ (Event::Start(_) | Event::Empty(_))) => {
                let (e, empty) = match &event {
                    Event::Start(e) => (e, false),
                    Event::Empty(e) => (e, true),
                    _ => unreachable!(),
                };
                let tag = e.local_name();
                let attr = |k: &str| {
                    e.try_get_attribute(k)
                        .ok()
                        .flatten()
                        .and_then(|a| {
                            a.normalized_value(quick_xml::XmlVersion::Implicit1_0)
                                .ok()
                                .map(|v| v.into_owned())
                        })
                        .unwrap_or_default()
                };
                if tag.as_ref() == "meta" && attr("name") == "calibre:series" {
                    out.series = attr("content");
                    continue;
                }
                let author = matches!(tag.as_ref(), "creator" | "Writer") && out.author.is_empty();
                let series = tag.as_ref() == "Series"
                    || (tag.as_ref() == "meta" && attr("property") == "belongs-to-collection");
                let book_title = matches!(tag.as_ref(), "title" | "Title") && out.title.is_empty();
                if (author || series || book_title) && !empty {
                    if let Ok(text) = r.read_text(e.name()) {
                        let value = quick_xml::escape::unescape(&text)
                            .unwrap_or_default()
                            .trim()
                            .to_string();
                        if book_title {
                            out.title = value
                        } else if author {
                            out.author = value
                        } else {
                            out.series = value
                        }
                    }
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    out
}

fn own_partial(p: &Path) -> bool {
    matches!(
        p.extension().and_then(|s| s.to_str()),
        Some("part" | "validator")
    ) && p
        .file_stem()
        .and_then(|s| s.to_str())
        .is_some_and(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()))
}
fn report(d: &Destination, clean: bool) -> Result<Value> {
    let online = d.root.is_dir() || !d.custom;
    let mut bytes = 0u64;
    let mut stale = 0u64;
    let mut removed = 0u64;
    if online && d.parts.is_dir() {
        normal_dir(&d.parts)?;
        for entry in fs::read_dir(&d.parts).map_err(err)? {
            let entry = entry.map_err(err)?;
            let p = entry.path();
            if !own_partial(&p) {
                continue;
            }
            let m = entry.metadata().map_err(err)?;
            if !m.is_file() || m.file_attributes() & 0x400 != 0 {
                continue;
            }
            let old = m
                .modified()
                .ok()
                .and_then(|t| t.elapsed().ok())
                .is_some_and(|age| age.as_secs() >= 7 * 86400);
            if old && clean {
                fs::remove_file(&p).map_err(err)?;
                removed += m.len();
                continue;
            }
            bytes += m.len();
            if old {
                stale += m.len()
            }
        }
    }
    let base = if d.root.is_dir() {
        Some(d.root.as_path())
    } else if !d.custom {
        d.root.parent()
    } else {
        None
    };
    Ok(
        json!({"path":d.root,"layout":d.layout,"custom":d.custom,"online":online,"free":base.and_then(available),"partials":bytes,"stale":stale,"removed":removed}),
    )
}

#[tauri::command]
pub async fn download_storage(app: tauri::AppHandle, action: String) -> Result<Value> {
    let chosen = if action == "choose" {
        rfd::AsyncFileDialog::new()
            .set_title("Descargas de Yachay · Equipo o NAS")
            .pick_folder()
            .await
            .map(|p| p.path().to_owned())
    } else {
        None
    };
    tauri::async_runtime::spawn_blocking(move || {
        let home = app.state::<Home>();
        let _guard = if action == "status" {
            None
        } else {
            STATUS
                .compare_exchange(0, 1, Ordering::AcqRel, Ordering::Acquire)
                .map_err(|_| "Espera a que termine la transferencia.")?;
            Some(Job(&STATUS))
        };
        match action.as_str() {
            "choose" => {
                if let Some(folder) = chosen {
                    if !folder.is_absolute() || !folder.is_dir() {
                        return Err("La carpeta no está disponible.".into());
                    }
                    let probe = folder.join(format!(
                        ".yachay-test-{}-{}",
                        std::process::id(),
                        std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .map_err(err)?
                            .as_nanos()
                    ));
                    fs::File::create_new(&probe)
                        .map_err(|_| "No se puede escribir en esta carpeta.")?;
                    fs::remove_file(&probe).map_err(err)?;
                    home.set("downloads.folder", &folder.to_string_lossy())?;
                }
            }
            "reset" => home.set("downloads.folder", "")?,
            "status" | "clean" | "open" => {}
            layout if valid_layout(layout) => home.set("downloads.layout", layout)?,
            _ => return Err("Opción no válida.".into()),
        }
        let d = Destination::load(&home)?;
        if action == "open" {
            if !d.custom {
                fs::create_dir_all(&d.root).map_err(err)?
            }
            if !d.root.is_dir() {
                return Err("La carpeta no está disponible.".into());
            }
            windows("explorer.exe")?.arg(&d.root).spawn().map_err(err)?;
        }
        report(&d, action == "clean")
    })
    .await
    .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn book_fields() {
        let meta=parse(br#"<metadata><dc:creator>Jane Austen</dc:creator><meta name="calibre:series" content="Novels"/></metadata>"#);
        assert_eq!(meta.author, "Jane Austen");
        assert_eq!(meta.series, "Novels");
        let comic = parse(b"<ComicInfo><Writer>Sol</Writer><Series>Mar</Series></ComicInfo>");
        assert_eq!((comic.author, comic.series), ("Sol".into(), "Mar".into()));
        let epub = parse(br#"<meta property="belongs-to-collection">Viaje</meta>"#);
        assert_eq!(epub.series, "Viaje");
        assert_eq!(segment("../CON").unwrap(), "_CON");
        assert_eq!(segment(".."), None);
    }
    #[test]
    fn custom_destination() {
        let root = std::env::temp_dir().join(format!("yachay-storage-test-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let d = Destination {
            root: root.clone(),
            parts: root.join(".yachay-test"),
            layout: "series".into(),
            custom: true,
        };
        d.prepare().unwrap();
        let (dest, _) = d
            .output(
                &root,
                "pdf",
                &Hints {
                    author: "Autor".into(),
                    series: "Saga".into(),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!(dest, root.join("Autor").join("Saga"));
        let opf = root.join("book.opf");
        fs::write(&opf,br#"<package><metadata><dc:title>Primer libro</dc:title><dc:creator>Autor</dc:creator><meta property="belongs-to-collection">Saga</meta></metadata></package>"#).unwrap();
        let zip = root.join("libro.zip");
        assert!(windows("System32/tar.exe")
            .unwrap()
            .arg("-acf")
            .arg(&zip)
            .arg("-C")
            .arg(&root)
            .arg("book.opf")
            .status()
            .unwrap()
            .success());
        let (organized, book) = d.output(&zip, "epub", &Hints::default()).unwrap();
        assert_eq!(organized, dest);
        assert_eq!(book.as_deref(), Some("Primer libro"));
        fs::remove_file(opf).unwrap();
        fs::remove_file(zip).unwrap();
        let file = d.parts.join(format!("{}.part", "a".repeat(64)));
        let f = fs::File::create_new(&file).unwrap();
        f.set_len(42).unwrap();
        f.set_modified(std::time::SystemTime::now() - Duration::from_secs(8 * 86400))
            .unwrap();
        drop(f);
        let keep = d.parts.join("personal.part");
        fs::write(&keep, "x").unwrap();
        assert_eq!(report(&d, false).unwrap()["stale"], 42);
        assert_eq!(report(&d, true).unwrap()["removed"], 42);
        assert!(keep.is_file());
        assert!(!file.exists());
        fs::remove_file(keep).unwrap();
        fs::remove_dir(dest).unwrap();
        fs::remove_dir(root.join("Autor")).unwrap();
        fs::remove_dir(d.parts).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
