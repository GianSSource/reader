import { backgrounded } from "./visibility";
import {constrained} from "./performance";
import { invoke } from "@tauri-apps/api/core";
import { writable } from "svelte/store";
// Count UTF-16 storage conservatively. A pending request occupies one slot.
const covers = new Map<string, { request: Promise<string>; bytes: number }>();
const limit = 12 * 1024 * 1024;
let total = 0,
  revision = 0;
function drop(key: string) {
  const entry = covers.get(key);
  if (entry) {
    total -= entry.bytes;
    covers.delete(key);
  }
}
function trim() {
  while (covers.size > (constrained ? 24 : 64) || total > (constrained ? limit/3 : limit)) drop(covers.keys().next().value!);
}
function remember(key: string, request: Promise<string>) {
  drop(key);
  const entry = { request, bytes: 0 };
  covers.set(key, entry);
  trim();
  request.then(
    (src) => {
      if (covers.get(key) !== entry) return;
      if (!src) {
        drop(key);
        return;
      }
      entry.bytes = src.length * 2;
      total += entry.bytes;
      trim();
    },
    () => {
      if (covers.get(key) === entry) drop(key);
    },
  );
  return request;
}
export function cached<T extends { cover: string }>(id: number, item: T): T {
  if (!item.cover) return item;
  const key = "local:" + id + ":" + ++revision;
  drop("local:" + id);
  remember(key, Promise.resolve(item.cover));
  return { ...item, cover: key };
}
export function resolveCover(src: string): Promise<string> {
  if (!src.startsWith("local:")) return Promise.resolve(src);
  const hit = covers.get(src);
  if (hit) {
    covers.delete(src);
    covers.set(src, hit);
    return hit.request;
  }
  return remember(
    src,
    invoke<string>("load_cover", { id: Number(src.split(":")[1]) }),
  );
}
type Job = {
  node: HTMLImageElement;
  source: string;
  visible: boolean;
  running: boolean;
};
const observed = new WeakMap<Element, Job>();
const queue = new Set<Job>();
let active = 0;
function drain() {
  while (!backgrounded() && queue.size && active < (constrained?1:4)) {
    const job = queue.values().next().value!;
    queue.delete(job);
    active++;
    job.running = true;
    resolveCover(job.source)
      .then((data) => {
        if (job.visible && data) job.node.src = data;
      })
      .catch(() => {})
      .finally(() => {
        active--;
        job.running = false;
        drain();
      });
  }
}
window.addEventListener("yachay-budget",trim);
document.addEventListener("yachay-visibility",()=>{
  if(backgrounded()){for(const key of covers.keys())drop(key)}
  else drain()
});
const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const job = observed.get(entry.target);
      if (!job) continue;
      job.visible = entry.isIntersecting;
      if (!job.visible) {
        queue.delete(job);
        job.node.removeAttribute("src");
      } else if (!job.running) queue.add(job);
    }
    drain();
  },
  { rootMargin: "320px" },
);
export function picture(source: string) {
  return (node: HTMLImageElement) => {
    const job = { node, source, visible: false, running: false };
    node.decoding = "async";
    observed.set(node, job);
    observer.observe(node);
    return () => {
      job.visible = false;
      queue.delete(job);
      observer.unobserve(node);
      observed.delete(node);
      node.removeAttribute("src");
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
