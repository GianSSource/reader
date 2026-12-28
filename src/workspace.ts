import {readObject} from "./recovery";
import { scope, synchronize } from "./sync";
import { writable, get } from "svelte/store";
import { invoke } from "@tauri-apps/api/core";
type Config = {
  name: string;
  profiles: string[];
  portable: boolean;
  folders: string[];
  sync: string;
};
export const config = writable<Config>({
  name: "Principal",
  profiles: ["Principal"],
  portable: false,
  folders: [],
  sync: "",
});
export const expanded = writable(false);
export function setExpanded(on: boolean) {
  const { name, sync } = get(config);
  if (!sync) return;
  localStorage.setItem(scope(name, sync), String(on));
  expanded.set(on);
}
export const message = writable(""),
  working = writable(false);
export async function reload() {
  const value = await invoke<Config>("preferences");
  if (value?.profiles) {
    config.set(value);
    expanded.set(
      !!value.sync &&
        localStorage.getItem(scope(value.name, value.sync)) === "true",
    );
  }
}
export async function review() {
  const { folders, sync, name } = get(config);
  if (get(working) || (!folders.length && !sync)) return;
  working.set(true);
  try {
    const [report, changed] = await invoke<[string, boolean]>("maintain");
    let extra = "",
      received = 0;
    if (sync && get(expanded) && !report.includes("Error de sincronización")) {
      try {
        received = await synchronize(name, sync);
        extra = " · Perfil actualizado · Cambios recibidos: " + received;
      } catch (e) {
        extra = " · No se sincronizó el perfil: " + String(e);
      }
    }
    message.set(new Date().toLocaleTimeString() + " · " + report + extra);
    if (changed || received) window.dispatchEvent(new Event("folio-refresh"));
  } catch (e) {
    message.set(String(e));
  } finally {
    working.set(false);
  }
}
export const colors = writable<{ bg: string; ink: string; panel: string }>(
  readObject(localStorage.folioColors,{
    bg: "#192331",
    ink: "#faf3de",
    panel: "#293749",
  },v=>/^#[0-9a-f]{6}$/i.test(v)),
);
colors.subscribe((c) => (localStorage.folioColors = JSON.stringify(c)));
