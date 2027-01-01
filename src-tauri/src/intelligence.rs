use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::PathBuf,
    process::{Command, Stdio},
    sync::atomic::{AtomicU64, Ordering::SeqCst},
    time::{Duration, Instant},
};

static ACTIVE: AtomicU64 = AtomicU64::new(0);
struct Job(PathBuf);
impl Drop for Job {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
        ACTIVE.store(0, SeqCst);
    }
}

fn run(dir: PathBuf, request: u64, prompt: String) -> Result<String, String> {
    let engine = dir.join("b9000/llama-completion.exe");
    let model = dir.join("qwen2.5-1.5b-instruct-q4_k_m.gguf");
    if !engine.is_file() || !model.is_file() {
        return Err("Instala Qwen en Configuración → Aplicación → Modelos locales.".into());
    }
    if prompt.is_empty() {
        return Ok("ready".into());
    }
    if request == 0 || prompt.len() > 16000 {
        return Err("Consulta no válida".into());
    }
    ACTIVE
        .compare_exchange(0, request, SeqCst, SeqCst)
        .map_err(|_| "Motor ocupado")?;
    let path = std::env::temp_dir().join(format!("yachay-{}-{}.txt", std::process::id(), request));
    let mut opts = OpenOptions::new();
    opts.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut file = opts.open(&path).map_err(|e| {
        ACTIVE.store(0, SeqCst);
        e.to_string()
    })?;
    let job = Job(path);
    let written = file.write_all(prompt.as_bytes());
    drop(file);
    written.map_err(|e| e.to_string())?;
    let mut cmd = Command::new(&engine);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut child = cmd
        .current_dir(engine.parent().unwrap())
        .args([
            "--offline",
            "--no-display-prompt",
            "--no-conversation",
            "--no-escape",
            "--temp",
            "0",
            "-c",
            "4096",
            "-t",
            "4",
            "-n",
            "256",
            "-m",
        ])
        .arg(model)
        .arg("-f")
        .arg(&job.0)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let mut pipe = child.stdout.take().unwrap();
    let reader = std::thread::spawn(move || {
        let mut out = String::new();
        pipe.read_to_string(&mut out).map(|_| out)
    });
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => break,
            Ok(Some(_)) => return Err("Falló el modelo local".into()),
            Ok(None) if ACTIVE.load(SeqCst) == request && start.elapsed().as_secs() < 180 => {
                std::thread::sleep(Duration::from_millis(100));
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Consulta cancelada o tiempo agotado".into());
            }
        }
    }
    let output = reader
        .join()
        .map_err(|_| "Error del motor")?
        .map_err(|e| e.to_string())?;
    let answer = output
        .split("<|")
        .next()
        .unwrap_or("")
        .trim()
        .trim_end_matches("[end of text]")
        .trim();
    if answer.is_empty() {
        return Err("Respuesta vacía".into());
    }
    Ok(answer.into())
}

#[tauri::command]
pub async fn local_ai(request: u64, prompt: String, cancel: bool) -> Result<String, String> {
    if cancel {
        let _ = ACTIVE.compare_exchange(request, u64::MAX, SeqCst, SeqCst);
        return Ok(String::new());
    }
    let dir = std::env::current_exe()
        .map_err(|e| e.to_string())?
        .parent()
        .ok_or("Sin directorio")?
        .join("models/intelligence");
    tauri::async_runtime::spawn_blocking(move || run(dir, request, prompt))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[test]
#[ignore = "Requiere Preparar-IA.ps1"]
fn local_reading() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../models/intelligence");
    let prompt = "<|im_start|>system\nResponde en español usando solo el pasaje y cita [1].<|im_end|>\n<|im_start|>user\n[1] Celia guardó el cuaderno en la torre violeta.\n¿Dónde guardó Celia el cuaderno?<|im_end|>\n<|im_start|>assistant\n";
    let result = run(dir, 120, prompt.into()).unwrap();
    println!("{result}");
    assert!(result.to_lowercase().contains("torre"));
    assert!(!result.contains("im_start"));
    assert_eq!(ACTIVE.load(SeqCst), 0);
    assert!(!std::env::temp_dir()
        .join(format!("yachay-{}-120.txt", std::process::id()))
        .exists());
}
