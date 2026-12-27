import { invoke } from "@tauri-apps/api/core";
import { writable } from "svelte/store";
const covers = new Map<string, Promise<string>>();
let revision = 0;
function remember(key: string, value: Promise<string>) {
  covers.delete(key);
  covers.set(key, value);
  if (covers.size > 64) covers.delete(covers.keys().next().value!);
  return value;
}
export function cached<T extends { cover: string }>(id: number, item: T): T {
  const key = "local:" + id + ":" + ++revision;
  if (!item.cover) return item;
  remember(key, Promise.resolve(item.cover));
  return { ...item, cover: key };
}
export function resolveCover(src: string): Promise<string> {
  if (!src.startsWith("local:")) return Promise.resolve(src);
  let result = covers.get(src);
  if (!result) {
    const id = Number(src.split(":")[1]);
    result = invoke<string>("load_cover", { id }).catch((e) => {
      covers.delete(src);
      throw e;
    });
  }
  return remember(src, result);
}
export function picture(source: string) {
  return (node: HTMLImageElement) => {
    let active = false;
    node.decoding = "async";
    const observer = new IntersectionObserver(
      ([entry]) => {
        active = entry.isIntersecting;
        if (!active) {
          node.removeAttribute("src");
          return;
        }
        resolveCover(source)
          .then((data) => {
            if (active && data) node.src = data;
          })
          .catch(() => {});
      },
      { rootMargin: "320px" },
    );
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  };
}
export const copies = writable<Record<number, number>>({});
export const copying = writable<number | null>(null);
export async function listCopies() {
  const map = await invoke<Record<number, number>>("offline", {
    id: 0,
    action: "list",
  });
  copies.set(map || {});
}
export async function changeCopy(id: number, action: "save" | "remove") {
  copying.set(id);
  try {
    await invoke("offline", { id, action });
    await listCopies();
  } finally {
    copying.set(null);
  }
}
export const size = (n: number) =>
  n < 1048576 ? Math.ceil(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
