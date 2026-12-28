import { invoke } from "@tauri-apps/api/core";
import { get, writable } from "svelte/store";
import app from "../src-tauri/tauri.conf.json";
export const version = app.version;
type Release = { available: boolean; tag: string };
export const release = writable<Release | null>(null);
export const checking = writable(false);
export const updateError = writable("");
export const automatic = writable(localStorage.folioUpdates === "true");
export async function checkUpdates() {
  if (get(checking)) return;
  checking.set(true);
  updateError.set("");
  try {
    const data = await invoke<Release>("check_updates");
    release.set(data);
    localStorage.lastFolioCheck = String(Date.now());
    localStorage.lastFolioRelease = JSON.stringify({ version, data });
  } catch {
    updateError.set(
      "No se pudo consultar GitHub. Comprueba tu conexión y vuelve a intentarlo.",
    );
  } finally {
    checking.set(false);
  }
}
export function startUpdates() {
  if (!get(automatic)) return;
  if (Date.now() - Number(localStorage.lastFolioCheck) < 86400000) {
    try {
      const saved = JSON.parse(localStorage.lastFolioRelease);
      if (saved.version === version) {
        release.set(saved.data);
        return;
      }
    } catch {}
  }
  void checkUpdates();
}
export function autoCheck(value: boolean) {
  automatic.set(value);
  localStorage.folioUpdates = String(value);
  if (value) startUpdates();
}
