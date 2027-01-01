//! Only assets in the embedded manifest can be downloaded. No book data is used.
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{fs, io::Read, path::Path, process::Command, sync::Mutex};

static INSTALL: Mutex<()> = Mutex::new(());
#[derive(Deserialize)]
struct Asset {
    group: String,
    path: String,
    url: String,
    size: u64,
    sha256: String,
}
fn manifest() -> Vec<Asset> {
    serde_json::from_str(include_str!("../../modulos.json")).expect("manifest")
}
fn system(exe: &str) -> Result<Command, String> {
    use std::os::windows::process::CommandExt;
    let root = std::env::var_os("SystemRoot").ok_or("Falta la ruta de Windows")?;
    let mut cmd = Command::new(Path::new(&root).join("System32").join(exe));
    cmd.creation_flags(0x08000000);
    Ok(cmd)
}
fn valid(path: &Path, a: &Asset) -> bool {
    let Ok(mut file) = fs::File::open(path) else {
        return false;
    };
    if file.metadata().map(|m| m.len()).ok() != Some(a.size) {
        return false;
    }
    let mut buf = vec![0; 256 * 1024];
    let mut hash = Sha256::new();
    loop {
        match file.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => hash.update(&buf[..n]),
            Err(_) => return false,
        }
    }
    hash.finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>()
        == a.sha256
}
fn install(root: &Path, a: &Asset) -> Result<(), String> {
    let path = root.join(&a.path);
    let parent = path.parent().ok_or("Ruta inválida")?;
    let existed = path.exists();
    if !valid(&path, a) {
        fs::create_dir_all(parent).map_err(super::err)?;
        let part = parent.join(format!("{}.{}.part", a.sha256, std::process::id()));
        let result = system("curl.exe")?
            .args([
                "-q",
                "-fsSL",
                "--proto",
                "=https",
                "--proto-redir",
                "=https",
                "--retry",
                "2",
                "--connect-timeout",
                "20",
                "--max-time",
                "1200",
                "-o",
            ])
            .arg(&part)
            .arg(&a.url)
            .status();
        if !result.is_ok_and(|s| s.success()) || !valid(&part, a) {
            let _ = fs::remove_file(&part);
            return Err(format!(
                "No se pudo descargar o verificar {}. Revisa la conexión y el espacio disponible.",
                a.path
            ));
        }
        fs::rename(&part, &path).map_err(super::err)?;
    }
    if a.path.ends_with(".zip") {
        let dest = parent.join("b9000");
        fs::create_dir_all(&dest).map_err(super::err)?;
        let status = system("tar.exe")?
            .arg("-xf")
            .arg(&path)
            .arg("-C")
            .arg(&dest)
            .args(["*.dll", "llama-completion.exe"])
            .status()
            .map_err(super::err)?;
        if !status.success() {
            return Err("No se pudo extraer llama.cpp".into());
        }
        if !existed {
            let _ = fs::remove_file(&path);
        }
    }
    Ok(())
}
fn belongs(a: &Asset, group: &str) -> bool {
    a.group == group || (a.group == "runtime" && matches!(group, "semantic" | "translation"))
}
fn available(root: &Path, assets: &[Asset], group: &str) -> bool {
    if group == "chat"
        && ![
            "llama-completion.exe",
            "llama.dll",
            "ggml.dll",
            "llama-common.dll",
            "ggml-base.dll",
            "ggml-cpu-x64.dll",
        ]
        .iter()
        .all(|file| root.join("intelligence/b9000").join(file).is_file())
    {
        return false;
    }
    assets
        .iter()
        .filter(|a| belongs(a, group) && !a.path.ends_with(".zip"))
        .all(|a| fs::metadata(root.join(&a.path)).is_ok_and(|m| m.is_file() && m.len() == a.size))
}
#[tauri::command]
pub async fn ai_modules(install_group: Option<String>) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = std::env::current_exe()
            .map_err(super::err)?
            .parent()
            .ok_or("Sin directorio")?
            .join("models");
        let assets = manifest();
        let groups = ["translation", "semantic", "chat"];
        if let Some(group) = install_group {
            if !groups.contains(&group.as_str()) {
                return Err("Módulo desconocido".into());
            }
            let _guard = INSTALL
                .try_lock()
                .map_err(|_| "Ya hay una instalación en curso")?;
            for asset in assets.iter().filter(|a| belongs(a, &group)) {
                install(&root, asset)?;
            }
            if !available(&root, &assets, &group) {
                return Err("Instalación incompleta".into());
            }
        }
        Ok(groups
            .into_iter()
            .filter(|g| available(&root, &assets, g))
            .map(String::from)
            .collect())
    })
    .await
    .map_err(super::err)?
}

#[test]
fn optional_modules() {
    let assets = manifest();
    for a in &assets {
        assert!(a.url.starts_with("https://") && a.sha256.len() == 64 && a.size > 0);
        assert!(Path::new(&a.path)
            .components()
            .all(|p| matches!(p, std::path::Component::Normal(_))));
    }
    for group in ["translation", "semantic", "chat"] {
        assert!(assets.iter().any(|a| a.group == group));
        assert_eq!(
            assets
                .iter()
                .filter(|a| belongs(a, group) && a.group == "runtime")
                .count(),
            usize::from(group != "chat")
        );
    }
}
