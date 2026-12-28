use super::*;
use serde_json::{json, Value};
use std::collections::BTreeMap;

fn patch_books(c: &mut Connection, ids: &[i64], fields: &BTreeMap<String, String>) -> Result<()> {
    let allowed = [
        "author",
        "category",
        "publisher",
        "year",
        "series",
        "language",
        "rating",
    ];
    if ids.is_empty()
        || fields.is_empty()
        || fields
            .iter()
            .any(|(k, v)| !allowed.contains(&k.as_str()) || v.trim().is_empty() || v.len() > 512)
    {
        return Err("Revisa los campos y la selección.".into());
    }
    if let Some(value) = fields.get("rating") {
        if !matches!(value.as_str(), "0" | "1" | "2" | "3" | "4" | "5") {
            return Err("Valoración inválida".into());
        }
    }
    let patch = serde_json::to_string(fields).map_err(err)?;
    let tx = c.transaction().map_err(err)?;
    for id in ids {
        let data: String = tx
            .query_row(
                "SELECT json_patch(coalesce(details.data,'{}'),?2) FROM books
             LEFT JOIN details ON books.id=details.book_id WHERE books.id=?1",
                params![id, patch],
                |row| row.get(0),
            )
            .map_err(err)?;
        if data.len() > 500000 {
            return Err("Ficha demasiado grande".into());
        }
        // The insert trigger also refreshes the lightweight summary with a local cover reference.
        tx.execute(
            "INSERT OR REPLACE INTO details VALUES(?,?)",
            params![id, data],
        )
        .map_err(err)?;
    }
    tx.commit().map_err(err)
}

#[tauri::command]
pub async fn batch_catalog(
    home: State<'_, Home>,
    ids: Vec<i64>,
    fields: BTreeMap<String, String>,
) -> Result<()> {
    let file = home.file();
    tauri::async_runtime::spawn_blocking(move || {
        let mut c = Connection::open(file).map_err(err)?;
        c.execute_batch("PRAGMA foreign_keys=ON;").map_err(err)?;
        patch_books(&mut c, &ids, &fields)
    })
    .await
    .map_err(err)?
}

fn compare(c: &Connection) -> Result<Value> {
    let mut q = c
        .prepare("SELECT id,path FROM books ORDER BY id")
        .map_err(err)?;
    let rows = q
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
        .map_err(err)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(err)?;
    let mut sizes = BTreeMap::<u64, Vec<_>>::new();
    let mut groups = BTreeMap::<String, Vec<_>>::new();
    let mut unavailable = 0;
    for (id, path) in rows {
        match std::fs::metadata(&path) {
            Ok(m) if m.is_file() && m.len() > 0 => {
                sizes.entry(m.len()).or_default().push((id, path))
            }
            _ => unavailable += 1,
        }
    }
    for candidates in sizes.into_values().filter(|g| g.len() > 1) {
        for (id, path) in candidates {
            match exchange::digest(std::path::Path::new(&path)) {
                Ok(hash) => groups
                    .entry(hash)
                    .or_default()
                    .push(json!({"id":id,"path":path})),
                Err(_) => unavailable += 1,
            }
        }
    }
    Ok(
        json!({"groups": groups.into_values().filter(|g|g.len()>1).collect::<Vec<_>>(),"unavailable":unavailable}),
    )
}

#[tauri::command]
pub async fn compare_books(home: State<'_, Home>) -> Result<Value> {
    let file = home.file();
    tauri::async_runtime::spawn_blocking(move || compare(&Connection::open(file).map_err(err)?))
        .await
        .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn batch_is_atomic_and_preserves_covers() {
        let mut c = Connection::open_in_memory().unwrap();
        initialize(&c).unwrap();
        c.execute_batch(r#"INSERT INTO books(id,title) VALUES(1,'A'),(2,'B');
          INSERT INTO details VALUES(1,'{"cover":"abc","title":"Original","collections":["Uno"]}');"#).unwrap();
        let fields = BTreeMap::from([("author".into(), "Autora".into())]);
        assert!(patch_books(&mut c, &[1, 99], &fields).is_err());
        for score in ["5", "6", "0"] {
            let vote = BTreeMap::from([("rating".into(), score.into())]);
            assert_eq!(patch_books(&mut c, &[1], &vote).is_ok(), score != "6");
        }
        let fetch = |c: &Connection, table: &str| -> Value {
            let raw: String = c
                .query_row(
                    &format!("SELECT data FROM {table} WHERE book_id=1"),
                    [],
                    |r| r.get(0),
                )
                .unwrap();
            serde_json::from_str(&raw).unwrap()
        };
        assert!(fetch(&c, "details")["author"].is_null());
        patch_books(&mut c, &[1, 2], &fields).unwrap();
        let row = fetch(&c, "details");
        assert_eq!(row["cover"], "abc");
        assert_eq!(row["collections"][0], "Uno");
        assert_eq!(fetch(&c, "summaries")["cover"], "local:1");
        assert_eq!(fetch(&c, "summaries")["author"], "Autora");
        assert!(patch_books(
            &mut c,
            &[1],
            &BTreeMap::from([("cover".into(), "x".into())])
        )
        .is_err());
    }
    #[test]
    fn compare_distinguishes_equal_sizes() {
        let c = Connection::open_in_memory().unwrap();
        initialize(&c).unwrap();
        let dir = std::env::temp_dir().join(format!("folio-compare-{}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        for (i, body) in ["abc", "def", "abc", ""].iter().enumerate() {
            let p = dir.join(i.to_string());
            if i != 3 {
                std::fs::write(&p, body).unwrap();
            }
            c.execute("INSERT INTO books(path) VALUES(?)", [p.to_str().unwrap()])
                .unwrap();
        }
        let result = compare(&c).unwrap();
        assert_eq!(result["groups"].as_array().unwrap().len(), 1);
        assert_eq!(result["groups"][0][1]["id"], 3);
        assert_eq!(result["unavailable"], 1);
        for i in 0..3 {
            std::fs::remove_file(dir.join(i.to_string())).unwrap();
        }
        std::fs::remove_dir(dir).unwrap();
    }
}
