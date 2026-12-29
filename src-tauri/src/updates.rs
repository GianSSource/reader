use super::*;
use serde_json::Value;
const REPO: &str = "GianSSource/yachay-reader";

fn version(tag: &str) -> Option<[u32; 3]> {
    let numbers = tag
        .strip_prefix('v')?
        .split('.')
        .map(|s| {
            if s.is_empty()
                || (s.len() > 1 && s.starts_with('0'))
                || !s.bytes().all(|b| b.is_ascii_digit())
            {
                return None;
            }
            s.parse().ok()
        })
        .collect::<Option<Vec<_>>>()?;
    numbers.try_into().ok()
}
fn latest(tags: &Value) -> Result<String> {
    let [a, b, c] = tags
        .as_array()
        .ok_or("Respuesta inesperada de GitHub")?
        .iter()
        .filter_map(|t| version(t["name"].as_str()?))
        .max()
        .ok_or("Sin versiones estables publicadas")?;
    Ok(format!("v{a}.{b}.{c}"))
}
fn check() -> Result<Value> {
    let data = online::get(
        format!("https://api.github.com/repos/{REPO}/tags?per_page=100"),
        false,
    )?;
    let tag = latest(&serde_json::from_slice(&data).map_err(err)?)?;
    let current = concat!("v", env!("CARGO_PKG_VERSION"));
    Ok(serde_json::json!({"tag":tag,"available":version(&tag)>version(current)}))
}
#[tauri::command]
pub async fn check_updates() -> Result<Value> {
    tauri::async_runtime::spawn_blocking(check)
        .await
        .map_err(err)?
}
#[tauri::command]
pub fn open_version(tag: String, download: bool) -> Result<()> {
    version(&tag).ok_or("Versión no válida")?;
    let suffix = if download {
        format!("archive/refs/tags/{tag}.zip")
    } else {
        format!("tree/{tag}")
    };
    let root = std::env::var_os("SystemRoot").ok_or("Windows no disponible")?;
    std::process::Command::new(PathBuf::from(root).join("explorer.exe"))
        .arg(format!("https://github.com/{REPO}/{suffix}"))
        .spawn()
        .map_err(err)?;
    Ok(())
}
#[test]
fn stable_tags_only() {
    let tags = serde_json::json!([{"name":"v1.9.12"},{"name":"v1.10.2"},{"name":"v1.11.0-rc.1"},{"name":"v2.00.0"},{"name":"v1.10.2/../../bad"}]);
    assert_eq!(latest(&tags).unwrap(), "v1.10.2");
    assert!(latest(&serde_json::json!([])).is_err());
    for name in ["1.2.3", "v1.2", "v1.2.3.zip", "v+1.2.3", "v1.2.3?x"] {
        assert!(version(name).is_none())
    }
}
#[test]
#[ignore = "Consulta las etiquetas públicas de Yachay"]
fn live_tags() {
    println!("{}", check().unwrap())
}
