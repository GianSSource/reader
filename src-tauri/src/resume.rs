use super::*;
use sha2::{Digest, Sha256};
use std::io::{BufRead, BufReader, Write};

fn key(url: &Url) -> String {
    Sha256::digest(url.as_str().as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
pub(super) fn partial(dir: &Path, url: &Url) -> PathBuf {
    dir.join(format!("{}.part", key(url)))
}
pub(super) fn discard(path: &Path) {
    let _ = fs::remove_file(path.with_extension("validator"));
    let _ = fs::remove_file(path);
}
fn validator(value: &str) -> bool {
    value.len() <= 512
        && value.bytes().all(|b| (32..=126).contains(&b))
        && ((value.starts_with('"') && value.ends_with('"') && value.len() > 1)
            || (value.len() == 29 && value.ends_with(" GMT") && value.contains(", ")))
}
pub(super) fn checkpoint(path: &Path, url: &Url) -> Option<(u64, String)> {
    let n = path.metadata().ok()?.len();
    let meta = fs::read_to_string(path.with_extension("validator")).ok()?;
    let (id, tag) = meta.split_once('\n')?;
    (n > 0 && n < LIMIT && id == key(url) && validator(tag)).then(|| (n, tag.into()))
}
fn range_total(range: &str, offset: u64) -> Option<u64> {
    let (span, total) = range.strip_prefix("bytes ")?.split_once('/')?;
    let (start, end) = span.split_once('-')?;
    let total = total.parse::<u64>().ok()?;
    (start.parse::<u64>().ok()? == offset
        && end.parse::<u64>().ok()?.checked_add(1)? == total
        && total > offset
        && total <= LIMIT)
        .then_some(total)
}

// Curl handles TLS and transfer framing. Only append after validating the response.
pub(super) fn receive(
    input: impl Read,
    path: &Path,
    url: &Url,
    prior: Option<(u64, String)>,
    limit: u64,
    durable: bool,
) -> Result<(u16, String, u64)> {
    let mut reader = BufReader::new(input);
    let mut headers = String::new();
    let code = loop {
        headers.clear();
        loop {
            let mut line = Vec::new();
            if reader
                .by_ref()
                .take(65537)
                .read_until(b'\n', &mut line)
                .map_err(err)?
                == 0
                || headers.len() + line.len() > 65536
            {
                return Err("Cabeceras HTTPS incompletas.".into());
            }
            if line == b"\r\n" || line == b"\n" {
                break;
            }
            headers.push_str(&String::from_utf8_lossy(&line));
        }
        let code = headers
            .split_whitespace()
            .nth(1)
            .and_then(|s| s.parse::<u16>().ok())
            .ok_or("Respuesta HTTP incorrecta.")?;
        if !(100..200).contains(&code) {
            break code;
        }
    };
    let field = |name: &str| {
        headers
            .lines()
            .filter_map(|s| s.split_once(':'))
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.trim())
            .unwrap_or("")
    };
    if code != 200 && code != 206 {
        let location = field("location").to_owned();
        std::io::copy(&mut reader, &mut std::io::sink()).map_err(err)?;
        return Ok((code, location, 0));
    }
    let etag = field("etag");
    let tag = if etag.starts_with('"') {
        etag
    } else {
        field("last-modified")
    };
    let (offset, total) = if code == 206 {
        let (n, expected) = prior.ok_or("Respuesta parcial inesperada.")?;
        let total =
            range_total(field("content-range"), n).ok_or("Rango de descarga incorrecto.")?;
        if expected != tag || path.metadata().map_err(err)?.len() != n {
            return Err("El archivo cambió durante la descarga.".into());
        }
        (n, Some(total))
    } else {
        (0, field("content-length").parse::<u64>().ok())
    };
    if total.is_some_and(|n| n > limit) {
        return Err("Se superó el tamaño permitido.".into());
    }
    if durable {
        if let Some(free) = path.parent().and_then(storage::available) {
            let reusable = if offset == 0 {
                path.metadata().map(|m| m.len()).unwrap_or(0)
            } else {
                0
            };
            if free.saturating_add(reusable)
                < total.unwrap_or(offset).saturating_sub(offset) + 1024 * 1024
            {
                return Err("Espacio insuficiente en el destino.".into());
            }
        }
    }
    let mut file = if offset > 0 {
        fs::OpenOptions::new()
            .append(true)
            .open(path)
            .map_err(err)?
    } else {
        let meta = path.with_extension("validator");
        let _ = fs::remove_file(&meta);
        let f = fs::File::create(path).map_err(err)?;
        if durable && validator(tag) {
            fs::write(meta, format!("{}\n{}", key(url), tag)).map_err(err)?;
        }
        f
    };
    let end = total.unwrap_or(limit);
    let written = std::io::copy(&mut reader.take(end - offset + 1), &mut file).map_err(err)?;
    file.flush().map_err(err)?;
    if written + offset > end || total.is_some_and(|n| n != written + offset) {
        return Err("Transferencia incompleta.".into());
    }
    Ok((code, String::new(), written + offset))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn interrupted_and_changed_file() {
        let u = address("https://example.org/a.epub").unwrap();
        let p = std::env::temp_dir().join(format!("yachay-test-{}.part", std::process::id()));
        let run = |data: &str| receive(data.as_bytes(), &p, &u, checkpoint(&p, &u), LIMIT, true);
        assert!(run("HTTP/2 200\r\nETag: \"abc\"\r\nContent-Length: 6\r\n\r\nabc").is_err());
        assert_eq!(checkpoint(&p, &u).unwrap().0, 3);
        assert!(
            run("HTTP/2 206\r\nETag: \"abc\"\r\nContent-Range: bytes 2-5/6\r\n\r\ncdef").is_err()
        );
        assert!(
            run("HTTP/2 206\r\nETag: \"xyz\"\r\nContent-Range: bytes 3-5/6\r\n\r\ndef").is_err()
        );
        assert_eq!(fs::read(&p).unwrap(), b"abc");
        run("HTTP/2 206\r\nETag: \"abc\"\r\nContent-Range: bytes 3-5/6\r\n\r\ndef").unwrap();
        assert_eq!(fs::read(&p).unwrap(), b"abcdef");
        run("HTTP/2 200\r\nContent-Length: 3\r\n\r\nxyz").unwrap();
        assert_eq!(fs::read(&p).unwrap(), b"xyz");
        assert!(checkpoint(&p, &u).is_none());
        discard(&p);
    }
}
