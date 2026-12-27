import { writable } from "svelte/store";

// One visible status even when several background operations overlap.
export const loading = writable("");
export const importVisible = writable(false);
const jobs = new Map<symbol, string>();
function update() {
  loading.set([...jobs.values()].at(-1) ?? "");
}
export function beginLoading(text: string) {
  const token = Symbol();
  jobs.set(token, text);
  update();
  return () => {
    jobs.delete(token);
    update();
  };
}
export function watchLoading(label: () => string | false | undefined) {
  $effect(() => {
    const text = label();
    if (text) return beginLoading(text);
  });
}
