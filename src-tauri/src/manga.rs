use super::*;
use libloading::os::windows::Library;
use std::{
    ffi::c_void,
    fs,
    io::{Read, Write},
    os::windows::ffi::OsStrExt,
    path::Path,
    ptr,
    sync::OnceLock,
};
type Handle = *mut c_void;
type Support = unsafe extern "C" fn(Handle) -> i32;
const MAX_PAGE: u64 = 32 * 1024 * 1024;
const MAX_PAGES: usize = 5000;
pub const FORMATS: &[&str] = &["pdf", "epub", "cbz", "cbr", "cb7", "cbt"];

fn image(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "png" | "jpg" | "jpeg" | "webp" | "avif"
    )
}
struct Reader(Handle, Support);
impl Drop for Reader {
    fn drop(&mut self) {
        unsafe {
            (self.1)(self.0);
        }
    }
}
#[derive(serde::Serialize)]
struct Page {
    index: usize,
    name: String,
}

// Only load the OS copy. Never extract entries or use their names as disk paths.
pub(super) fn read(path: &Path, target: Option<usize>) -> Result<Vec<u8>> {
    archive_entry(path, target, None)
}
pub(super) fn metadata_xml(path: &Path, epub: bool) -> Result<Vec<u8>> {
    archive_entry(path, None, Some(epub))
}
fn archive_entry(path: &Path, target: Option<usize>, metadata: Option<bool>) -> Result<Vec<u8>> {
    static LIB: OnceLock<Result<Library>> = OnceLock::new();
    let lib = LIB
        .get_or_init(|| unsafe {
            Library::load_with_flags("archiveint.dll", 0x800).map_err(|_| {
                "Este Windows no incluye el lector de archivos comprimidos.".to_string()
            })
        })
        .as_ref()
        .map_err(Clone::clone)?;
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut pages = Vec::new();
    // SAFETY: libarchive C ABI. The library outlives Reader and the entry name
    // is copied before advancing to the next header. Each call owns its handle.
    unsafe {
        let create = lib
            .get::<unsafe extern "C" fn() -> Handle>(b"archive_read_new")
            .map_err(err)?;
        let free = *lib.get::<Support>(b"archive_read_free").map_err(err)?;
        let open = lib
            .get::<unsafe extern "C" fn(Handle, *const u16, usize) -> i32>(
                b"archive_read_open_filename_w",
            )
            .map_err(err)?;
        let next = lib
            .get::<unsafe extern "C" fn(Handle, *mut Handle) -> i32>(b"archive_read_next_header")
            .map_err(err)?;
        let name = lib
            .get::<unsafe extern "C" fn(Handle) -> *const u16>(b"archive_entry_pathname_w")
            .map_err(err)?;
        let size = lib
            .get::<unsafe extern "C" fn(Handle) -> i64>(b"archive_entry_size")
            .map_err(err)?;
        let kind = lib
            .get::<unsafe extern "C" fn(Handle) -> u32>(b"archive_entry_filetype")
            .map_err(err)?;
        let data = lib
            .get::<unsafe extern "C" fn(Handle, *mut u8, usize) -> isize>(b"archive_read_data")
            .map_err(err)?;
        let raw = create();
        if raw.is_null() {
            return Err("Memoria insuficiente".into());
        }
        let _reader = Reader(raw, free);
        for format in ["zip", "rar", "rar5", "7zip", "tar"] {
            if let Ok(enable) =
                lib.get::<Support>(format!("archive_read_support_format_{format}").as_bytes())
            {
                enable(raw);
            }
        }
        if open(raw, wide.as_ptr(), 65536) != 0 {
            return Err("Tomo inaccesible o formato no compatible".into());
        }
        for index in 0..=20000 {
            let mut entry = ptr::null_mut();
            match next(raw, &mut entry) {
                1 => break,
                0 if !entry.is_null() => {}
                _ => return Err("Tomo dañado o protegido".into()),
            }
            if index == 20000 {
                return Err("Demasiadas entradas en el tomo".into());
            }
            if kind(entry) != 0o100000 {
                continue;
            }
            let p = name(entry);
            if p.is_null() {
                continue;
            }
            let mut len = 0;
            while len < 2048 && *p.add(len) != 0 {
                len += 1
            }
            if len == 2048 {
                continue;
            }
            let filename = String::from_utf16_lossy(std::slice::from_raw_parts(p, len));
            let wanted = match metadata {
                Some(true) => filename.to_ascii_lowercase().ends_with(".opf"),
                Some(false) => {
                    filename
                        .to_ascii_lowercase()
                        .rsplit(['/', char::from(92)])
                        .next()
                        == Some("comicinfo.xml")
                }
                None => image(Path::new(&filename)),
            };
            if !wanted
                || filename.contains("__MACOSX")
                || filename.split(['/', '\\']).any(|s| s.starts_with("._"))
            {
                continue;
            }
            let length = size(entry);
            if length <= 0 || length as u64 > MAX_PAGE {
                return Err("Imagen vacía o mayor de 32 MiB".into());
            }
            if metadata.is_some() && length > 2 * 1024 * 1024 {
                return Err("Metadatos demasiado grandes".into());
            }
            if metadata.is_some() || target == Some(index) {
                let mut bytes = vec![0u8; length as usize];
                let mut pos = 0;
                while pos < bytes.len() {
                    let n = data(raw, bytes[pos..].as_mut_ptr(), bytes.len() - pos);
                    if n <= 0 {
                        return Err("Imagen dañada o protegida".into());
                    }
                    pos += n as usize;
                }
                return Ok(bytes);
            }
            if target.is_none() {
                if pages.len() >= MAX_PAGES {
                    return Err("Máximo de 5000 páginas por tomo".into());
                }
                pages.push(Page {
                    index,
                    name: filename,
                });
            }
        }
    }
    if pages.is_empty() {
        return Err("No se encontraron páginas compatibles en el tomo".into());
    }
    serde_json::to_vec(&pages).map_err(err)
}

#[tauri::command]
pub async fn manga_read(
    db: State<'_, Db>,
    home: State<'_, Home>,
    id: i64,
    index: Option<usize>,
) -> Result<tauri::ipc::Response> {
    let path: String = db
        .lock()
        .map_err(err)?
        .query_row(
            "SELECT path FROM books WHERE id=? AND kind IN ('cbz','cbr','cb7','cbt')",
            [id],
            |r| r.get(0),
        )
        .map_err(err)?;
    let copy = nas::local(&home.file(), id);
    tauri::async_runtime::spawn_blocking(move || {
        let file = if copy.is_file() {
            copy
        } else {
            PathBuf::from(path)
        };
        read(&file, index).map(tauri::ipc::Response::new)
    })
    .await
    .map_err(err)?
}

// Write a plain TAR with predictable ASCII entry names. Originals are read-only.
fn pack(files: &[PathBuf], out: &mut fs::File) -> Result<()> {
    let mut total = 1024u64;
    for (i, file) in files.iter().enumerate() {
        let input = fs::File::open(file).map_err(err)?;
        let n = input.metadata().map_err(err)?.len();
        if n == 0 || n > MAX_PAGE {
            return Err("Imagen vacía o mayor de 32 MiB".into());
        }
        let padding = (512 - n % 512) % 512;
        total += 512 + n + padding;
        if total > 256 * 1024 * 1024 {
            return Err("Tomo mayor de 256 MiB".into());
        }
        let mut header = [0u8; 512];
        let name = format!(
            "{:05}.{}",
            i + 1,
            file.extension().unwrap().to_string_lossy()
        );
        header[..name.len()].copy_from_slice(name.as_bytes());
        header[100..108].copy_from_slice(b"0000644\0");
        header[124..136].copy_from_slice(format!("{n:011o}\0").as_bytes());
        header[148..156].fill(b' ');
        header[156] = b'0';
        header[257..265].copy_from_slice(b"ustar\000");
        let sum: u32 = header.iter().map(|b| u32::from(*b)).sum();
        header[148..156].copy_from_slice(format!("{sum:06o}\0 ").as_bytes());
        out.write_all(&header).map_err(err)?;
        if std::io::copy(&mut input.take(n), out).map_err(err)? != n {
            return Err("Imagen modificada durante la lectura".into());
        }
        out.write_all(&[0; 512][..padding as usize]).map_err(err)?;
    }
    out.write_all(&[0; 1024]).map_err(err)
}

#[tauri::command]
pub async fn manga_folder(home: State<'_, Home>, db: State<'_, Db>) -> Result<Option<bool>> {
    let Some(folder) = rfd::AsyncFileDialog::new().pick_folder().await else {
        return Ok(None);
    };
    let source = folder.path().to_owned();
    let dir = home.file().with_extension("manga");
    let dest = tauri::async_runtime::spawn_blocking(move || {
        let mut files = vec![];
        for item in fs::read_dir(&source).map_err(err)? {
            let item = item.map_err(err)?;
            if item.file_type().map_err(err)?.is_file() && image(&item.path()) {
                files.push(item.path())
            }
        }
        if files.is_empty() || files.len() > MAX_PAGES {
            return Err("Elige una carpeta con entre 1 y 5000 imágenes".to_string());
        }
        files.sort_by_cached_key(|p| natural(&p.file_name().unwrap().to_string_lossy()));
        fs::create_dir_all(&dir).map_err(err)?;
        let title = source
            .file_name()
            .ok_or("Selecciona una subcarpeta")?
            .to_string_lossy();
        let dest = dir.join(format!("{title}.cbt"));
        let mut out = fs::File::create_new(&dest)
            .map_err(|e| format!("No se pudo crear el tomo {title}. {e}"))?;
        if let Err(e) = pack(&files, &mut out).and_then(|_| out.sync_all().map_err(err)) {
            drop(out);
            let _ = fs::remove_file(&dest);
            return Err(e);
        }
        Ok(dest)
    })
    .await
    .map_err(err)??;
    let c = db.lock().map_err(err)?;
    insert_book(&c, &dest)?;
    Ok(Some(c.changes() > 0))
}
fn natural(s: &str) -> String {
    let mut key = String::new();
    let mut digits = String::new();
    for c in s.to_lowercase().chars().chain(Some('\0')) {
        if c.is_ascii_digit() {
            digits.push(c)
        } else {
            if !digits.is_empty() {
                key.push_str(&format!("{:0>20}", digits));
                digits.clear()
            }
            key.push(c)
        }
    }
    key
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_tome() {
        let dir = std::env::temp_dir().join(format!("yachay-manga-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let page = dir.join("imagen.jpg");
        fs::write(&page, b"page").unwrap();
        let tome = dir.join("test.cbt");
        pack(
            &[page.clone(), page.clone()],
            &mut fs::File::create_new(&tome).unwrap(),
        )
        .unwrap();
        assert_eq!(read(&tome, Some(1)).unwrap(), b"page");
        assert!(read(&tome, Some(2)).is_err());
        assert!(natural("tomo 2") < natural("tomo 11"));
        let zip = dir.join("test.cbz");
        assert!(std::process::Command::new("tar.exe")
            .arg("-acf")
            .arg(dir.join("test.zip"))
            .arg("-C")
            .arg(&dir)
            .arg("imagen.jpg")
            .status()
            .unwrap()
            .success());
        fs::rename(dir.join("test.zip"), &zip).unwrap();
        assert_eq!(read(&zip, Some(0)).unwrap(), b"page");
        let seven = dir.join("test.cb7");
        assert!(std::process::Command::new("tar.exe")
            .args(["--format=7zip", "-cf"])
            .arg(&seven)
            .arg("-C")
            .arg(&dir)
            .arg("imagen.jpg")
            .status()
            .unwrap()
            .success());
        assert_eq!(read(&seven, Some(0)).unwrap(), b"page");
        for file in [tome, zip, seven, page] {
            fs::remove_file(file).unwrap()
        }
        fs::remove_dir(dir).unwrap();
    }
}
