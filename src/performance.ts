import { backgrounded } from "./visibility";
import { invoke } from "@tauri-apps/api/core";
import { writable } from "svelte/store";
export const MiB = 1024 * 1024;
type Usage = {
  working: number;
  private: number;
  processes: number;
  cpuMs: number;
};
type Sample = {
  reduced: boolean;
  available: number;
  total: number;
  app: Usage;
  web: Usage;
  at: number;
};
export const historySamples = writable<Sample[]>([]);
export const metricError = writable("");
export let constrained = false;
let pending = false;
export async function sample() {
  if (pending || backgrounded()) return;
  pending = true;
  try {
    const data = await invoke<Sample>("performance_sample", { detail: true });
    if (!data?.total || !data.app?.working) throw Error();
    data.at = Date.now();
    if (data.reduced !== constrained) {
      constrained = data.reduced;
      window.dispatchEvent(new Event("yachay-budget"));
    }
    historySamples.update((list) => [...list.slice(-479), data]);
    metricError.set("");
  } catch {
    metricError.set("No se pudieron consultar los procesos de Windows.");
  } finally {
    pending = false;
  }
}
export function monitor() {
  let timer = 0;
  const start = () => {
    clearInterval(timer);
    if (backgrounded()) return;
    void sample();
    timer = window.setInterval(sample, 60000);
  };
  start();
  document.addEventListener("yachay-visibility", start);
  return () => {
    clearInterval(timer);
    document.removeEventListener("yachay-visibility", start);
  };
}
