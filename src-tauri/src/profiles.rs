use super::*;
use rusqlite::OptionalExtension;
use serde_json::{json, Value};
use std::{fs, path::Path};
pub const DEFAULT: &str = "Principal";
pub struct Home {
    pub dir: PathBuf,
    pub name: String,
    pub portable: bool,
}
fn valid(name: &str) -> bool {
    !name.is_empty()
        && name.trim() == name
        && name.chars().count() <= 40
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || " _-".contains(c))
}
fn path(dir: &Path, name: &str) -> PathBuf {
    if name == DEFAULT {
        dir.join("biblioteca.sqlite")
    } else {
        dir.join("perfiles").join(format!("p-{name}.sqlite"))
    }
}
fn control(dir: &Path) -> Result<Connection> {
    let c = Connection::open(dir.join("preferencias.sqlite")).map_err(err)?;
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS options(profile TEXT,k TEXT,v TEXT,PRIMARY KEY(profile,k))",
    )
    .map_err(err)?;
    Ok(c)
}
fn put(c: &Connection, profile: &str, key: &str, value: &str) -> Result<()> {
    c.execute(
        "INSERT OR REPLACE INTO options VALUES(?,?,?)",
        params![profile, key, value],
    )
    .map_err(err)?;
    Ok(())
}
fn get(c: &Connection, profile: &str, key: &str) -> Result<String> {
    Ok(c.query_row(
        "SELECT v FROM options WHERE profile=? AND k=?",
        params![profile, key],
        |r| r.get(0),
    )
    .optional()
    .map_err(err)?
    .unwrap_or_default())
}
impl Home {
    pub fn new(local: PathBuf) -> Result<Self> {
        let exe = std::env::current_exe().map_err(err)?;
        let base = exe.parent().ok_or("Directorio no disponible")?;
        let portable = base.join("portable.flag").is_file();
        let dir = if portable { base.join("Datos") } else { local };
        fs::create_dir_all(dir.join("perfiles")).map_err(err)?;
        let mut name = get(&control(&dir)?, "", "active")?;
        if !valid(&name) || !path(&dir, &name).is_file() {
            name = DEFAULT.into()
        }
        Ok(Self {
            dir,
            name,
            portable,
        })
    }
    pub fn file(&self) -> PathBuf {
        path(&self.dir, &self.name)
    }
    pub fn settings(&self) -> Result<Connection> {
        control(&self.dir)
    }
    pub fn value(&self, k: &str) -> Result<String> {
        get(&self.settings()?, &self.name, k)
    }
    pub fn set(&self, k: &str, v: &str) -> Result<()> {
        put(&self.settings()?, &self.name, k, v)
    }
    fn names(&self) -> Result<Vec<String>> {
        let mut names = vec![DEFAULT.to_owned()];
        for entry in fs::read_dir(self.dir.join("perfiles")).map_err(err)? {
            let file = entry.map_err(err)?.path();
            if file.extension().is_some_and(|x| x == "sqlite") {
                if let Some(n) = file
                    .file_stem()
                    .and_then(|x| x.to_str())
                    .and_then(|s| s.strip_prefix("p-"))
                {
                    if valid(n) {
                        names.push(n.into())
                    }
                }
            }
        }
        names[1..].sort();
        Ok(names)
    }
    pub fn folders(&self) -> Result<Vec<String>> {
        let value = self.value("watch")?;
        if value.is_empty() {
            Ok(vec![])
        } else {
            serde_json::from_str(&value).map_err(err)
        }
    }
}
#[tauri::command]
pub fn preferences(home: State<Home>) -> Result<Value> {
    Ok(
        json!({"name":home.name,"profiles":home.names()?,"portable":home.portable,"folders":home.folders()?,"sync":home.value("sync")?}),
    )
}
#[tauri::command]
pub async fn folder_setting(
    home: State<'_, Home>,
    kind: String,
    remove: Option<String>,
) -> Result<()> {
    if kind != "watch" && kind != "sync" {
        return Err("Opción desconocida".into());
    }
    let mut list = home.folders()?;
    if let Some(old) = remove {
        if kind == "sync" {
            return home.set("sync", "");
        }
        list.retain(|p| p != &old);
    } else {
        let Some(pick) = rfd::AsyncFileDialog::new().pick_folder().await else {
            return Ok(());
        };
        let p = pick.path().to_string_lossy().into_owned();
        if kind == "sync" {
            return home.set("sync", &p);
        }
        if !list.contains(&p) {
            list.push(p)
        }
    }
    home.set("watch", &serde_json::to_string(&list).map_err(err)?)
}
// Import only library records into a clean schema. Never import folder permissions.
fn import_copy(target: &Connection, source: &Path) -> Result<()> {
    let input = Connection::open_with_flags(source, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(err)?;
    input
        .execute_batch("PRAGMA trusted_schema=OFF")
        .map_err(err)?;
    let ok: String = input
        .query_row("PRAGMA quick_check", [], |r| r.get(0))
        .map_err(err)?;
    if ok != "ok" {
        return Err("La copia está dañada".into());
    }
    let tx = target.unchecked_transaction().map_err(err)?;
    for (table, columns) in [
        ("books", "id,path,title,kind,pos,total,fav,touched"),
        ("details", "book_id,data"),
        ("marks", "book_id,uid,body"),
        ("shelves", "name"),
        ("reading", "book_id,seconds"),
        ("activity", "book_id,day,seconds,last_seen"),
        ("positions", "book_id,stamp"),
    ] {
        let exists: bool = input
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name=?)",
                [table],
                |r| r.get(0),
            )
            .map_err(err)?;
        if !exists {
            if table == "books" {
                return Err("No es una copia de Yachay".into());
            }
            continue;
        }
        let mut select = input
            .prepare(&format!("SELECT {columns} FROM {table}"))
            .map_err(err)?;
        let count = select.column_count();
        let mut insert = tx
            .prepare(&format!(
                "INSERT INTO {table} ({columns}) VALUES({})",
                vec!["?"; count].join(",")
            ))
            .map_err(err)?;
        let mut rows = select.query([]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            let values = (0..count)
                .map(|i| row.get::<_, rusqlite::types::Value>(i))
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(err)?;
            insert
                .execute(rusqlite::params_from_iter(values))
                .map_err(err)?;
        }
    }
    let bad:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM books WHERE kind NOT IN ('pdf','epub','cbz','cbr','cb7','cbt') OR pos<0 OR total<0 OR lower(path) NOT LIKE '%.'||kind UNION ALL SELECT 1 FROM details WHERE NOT json_valid(data) UNION ALL SELECT 1 FROM marks WHERE NOT json_valid(body))",[],|r|r.get(0)).map_err(err)?;
    if bad {
        return Err("La copia contiene datos no válidos".into());
    }
    tx.commit().map_err(err)
}
fn create(dir: &Path, name: &str, source: Option<&Path>) -> Result<()> {
    if !valid(name) || name.to_lowercase() == DEFAULT.to_lowercase() {
        return Err("Usa otro nombre de hasta 40 letras, números, espacios o guiones".into());
    }
    let file = path(dir, name);
    let temp = file.with_extension(format!("{}.tmp", std::process::id()));
    if file.exists() {
        return Err("Ya existe ese perfil".into());
    }
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(err)?;
    let result = (|| {
        let db = Connection::open(&temp).map_err(err)?;
        initialize(&db).map_err(err)?;
        if let Some(src) = source {
            import_copy(&db, src)?
        }
        drop(db);
        if file.exists() {
            return Err("Perfil existente".into());
        }
        fs::rename(&temp, file).map_err(err)
    })();
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result
}
#[tauri::command]
pub async fn choose_profile(
    app: tauri::AppHandle,
    home: State<'_, Home>,
    name: String,
    mode: String,
) -> Result<bool> {
    let name = name.trim().to_owned();
    if mode == "open" {
        if !home.names()?.contains(&name) || !path(&home.dir, &name).is_file() {
            return Err("Perfil no disponible".into());
        }
    } else {
        let source = match mode.as_str() {
            "restore" => {
                let Some(file) = rfd::AsyncFileDialog::new()
                    .add_filter("Copia de Yachay", &["sqlite", "db"])
                    .pick_file()
                    .await
                else {
                    return Ok(false);
                };
                Some(file.path().to_owned())
            }
            "new" => None,
            _ => return Err("Operación desconocida".into()),
        };
        let dir = home.dir.clone();
        let label = name.clone();
        tauri::async_runtime::spawn_blocking(move || create(&dir, &label, source.as_deref()))
            .await
            .map_err(err)??;
    }
    put(&home.settings()?, "", "active", &name)?;
    app.request_restart();
    Ok(true)
}
#[test]
fn restoring_keeps_both_profiles() {
    let dir = std::env::temp_dir().join(format!("test-folio-profile-{}", std::process::id()));
    fs::create_dir_all(dir.join("perfiles")).unwrap();
    let src = path(&dir, DEFAULT);
    {
        let c = Connection::open(&src).unwrap();
        initialize(&c).unwrap();
        insert_book(&c, Path::new("prueba.epub")).unwrap();
        change(&c, 1, "a", Some("{}")).unwrap();
    }
    create(&dir, "Copia", Some(&src)).unwrap();
    create(&dir, "Vacío", None).unwrap();
    assert!(create(&dir, "Copia", None).is_err());
    assert!(create(&dir, "../otro", None).is_err());
    for name in [DEFAULT, "Copia", "Vacío"] {
        let p = path(&dir, name);
        let db = Connection::open(&p).unwrap();
        assert_eq!(
            db.query_row("SELECT count(*) FROM marks", [], |r| r.get::<_, usize>(0))
                .unwrap(),
            usize::from(name != "Vacío")
        );
        drop(db);
        fs::remove_file(p).unwrap();
    }
    fs::remove_dir(dir.join("perfiles")).unwrap();
    fs::remove_dir(dir).unwrap()
}
