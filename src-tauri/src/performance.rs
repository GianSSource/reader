use super::*;
use std::{collections::HashSet, mem::size_of};
use windows_sys::Win32::{
    Foundation::*,
    System::{Diagnostics::ToolHelp::*, ProcessStatus::*, SystemInformation::*, Threading::*},
};

#[derive(Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct Usage {
    working: u64,
    private: u64,
    processes: u32,
    cpu_ms: u64,
}
fn ticks(t: FILETIME) -> u64 {
    ((t.dwHighDateTime as u64) << 32) | t.dwLowDateTime as u64
}
impl Usage {
    fn add(&mut self, id: u32) {
        // SAFETY: all buffers have Win32 layout. The handle is owned here and closed once.
        unsafe {
            let proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, id);
            if proc.is_null() {
                return;
            }
            let mut mem = PROCESS_MEMORY_COUNTERS_EX::default();
            let size = size_of::<PROCESS_MEMORY_COUNTERS_EX>() as u32;
            if K32GetProcessMemoryInfo(
                proc,
                (&mut mem as *mut PROCESS_MEMORY_COUNTERS_EX).cast(),
                size,
            ) != 0
            {
                self.working += mem.WorkingSetSize as u64;
                self.private += mem.PrivateUsage as u64;
                self.processes += 1;
                let [mut start, mut end, mut kernel, mut user] = [FILETIME::default(); 4];
                if GetProcessTimes(proc, &mut start, &mut end, &mut kernel, &mut user) != 0 {
                    self.cpu_ms += (ticks(kernel) + ticks(user)) / 10000;
                }
            }
            CloseHandle(proc);
        }
    }
}
fn snapshot(detail: bool) -> Result<serde_json::Value> {
    let mut app = Usage::default();
    let mut web = Usage::default();
    let mut ram = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    // SAFETY: Win32 writes to the initialized structures for this call only.
    unsafe {
        if GlobalMemoryStatusEx(&mut ram) == 0 {
            return Err(err(std::io::Error::last_os_error()));
        }
        if detail {
            let id = std::process::id();
            app.add(id);
            let handle = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if handle == INVALID_HANDLE_VALUE {
                return Err(err(std::io::Error::last_os_error()));
            }
            let mut entry = PROCESSENTRY32W {
                dwSize: size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut more = Process32FirstW(handle, &mut entry);
            let mut edges = vec![];
            while more != 0 {
                let n = entry
                    .szExeFile
                    .iter()
                    .position(|&u| u == 0)
                    .unwrap_or(entry.szExeFile.len());
                if String::from_utf16_lossy(&entry.szExeFile[..n])
                    .eq_ignore_ascii_case("msedgewebview2.exe")
                {
                    edges.push((entry.th32ParentProcessID, entry.th32ProcessID));
                }
                more = Process32NextW(handle, &mut entry);
            }
            CloseHandle(handle);
            let mut tree = HashSet::from([id]);
            loop {
                let count = tree.len();
                for &(parent, child) in &edges {
                    if tree.contains(&parent) && tree.insert(child) {
                        web.add(child)
                    }
                }
                if tree.len() == count {
                    break;
                }
            }
        }
    }
    Ok(
        serde_json::json!({"available":ram.ullAvailPhys,"total":ram.ullTotalPhys,"app":app,"web":web}),
    )
}
use std::sync::atomic::{AtomicBool, Ordering};
static REDUCED: AtomicBool = AtomicBool::new(false);
pub fn reduced() -> bool {
    REDUCED.load(Ordering::Relaxed)
}
fn low_memory(free: u64, total: u64, low: bool) -> bool {
    let mib = 1024 * 1024;
    let (floor, percent) = if low {
        (1536 * mib, 18)
    } else {
        (1024 * mib, 12)
    };
    free < floor.max(total * percent / 100)
}
#[test]
fn pressure_has_hysteresis() {
    let gib = 1024 * 1024 * 1024;
    assert!(low_memory(gib, 16 * gib, false));
    assert!(!low_memory(2 * gib, 16 * gib, false));
    assert!(low_memory(2 * gib, 16 * gib, true));
    assert!(!low_memory(3 * gib, 16 * gib, true));
}
#[tauri::command]
pub async fn performance_sample(
    window: tauri::WebviewWindow,
    detail: bool,
) -> Result<serde_json::Value> {
    let mut value = tauri::async_runtime::spawn_blocking(move || snapshot(detail))
        .await
        .map_err(err)??;
    let low = low_memory(
        value["available"].as_u64().unwrap_or_default(),
        value["total"].as_u64().unwrap_or_default(),
        reduced(),
    );
    if REDUCED.swap(low, Ordering::Relaxed) != low {
        memory_target(&window, low || window.is_minimized().unwrap_or(false));
    }
    value["reduced"] = low.into();
    Ok(value)
}
#[test]
fn native_sample() {
    let value = snapshot(true).unwrap();
    assert!(value["app"]["working"].as_u64().unwrap() > 0);
    assert!(value["total"].as_u64().unwrap() >= value["available"].as_u64().unwrap());
}
