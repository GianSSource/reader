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
export const message = writable(""),
  working = writable(false);
export async function reload() {
  const value = await invoke<Config>("preferences");
  if (value?.profiles) config.set(value);
}
export async function review() {
  const { folders, sync } = get(config);
  if (get(working) || (!folders.length && !sync)) return;
  working.set(true);
  try {
    const [report,changed] = await invoke<[string,boolean]>("maintain");
    message.set(new Date().toLocaleTimeString() + " · " + report);
    if(changed)window.dispatchEvent(new Event("folio-refresh"));
  } catch (e) {
    message.set(String(e));
  } finally {
    working.set(false);
  }
}
export const colors = writable<{ bg: string; ink: string; panel: string }>(
  JSON.parse(localStorage.folioColors || "null") || {
    bg: "#192331",
    ink: "#faf3de",
    panel: "#293749",
  },
);
colors.subscribe((c) => (localStorage.folioColors = JSON.stringify(c)));
