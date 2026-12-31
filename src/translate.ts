import { backgrounded } from "./visibility";
import { invoke } from "@tauri-apps/api/core";

// Keep only one WASM heap. Serialize requests so switching models cannot
// terminate another operation while it is still using the worker.
let worker: Worker | undefined;
let translating = false;
let idle = 0;
let busy = false;
let queue = Promise.resolve();
function release() {
  clearTimeout(idle);
  worker?.terminate();
  worker = undefined;
}
function scheduleRelease() {
  clearTimeout(idle);
  if (worker && !busy) idle = window.setTimeout(release, backgrounded() ? 10000 : 90000);
}
document.addEventListener("yachay-visibility", () => {
  if (backgrounded()) memory.clear();
  scheduleRelease();
});

function infer<T>(input: string | string[], signal?: AbortSignal): Promise<T> {
  const job = queue.then(async () => {
    signal?.throwIfAborted();
    clearTimeout(idle);
    busy = true;
    try {
      if (translating !== (typeof input === "string")) release();
      translating = typeof input === "string";
      const current = worker ??= new Worker(new URL("./inference.worker.ts", import.meta.url), { type: "module" });
      return await new Promise<T>((resolve, reject) => {
        current.onerror = (e) => reject(new Error(e.message || "No se pudo iniciar el modelo local"));
        current.onmessageerror = () => reject(new Error("Respuesta de IA inválida"));
        current.onmessage = async ({ data }) => {
          if (data.request) {
            const { name, request } = data;
            try {
              const bytes = await invoke<ArrayBuffer>("model_file", { name });
              if (current === worker) current.postMessage({ request, bytes }, [bytes]);
            } catch (error) {
              if (current === worker) current.postMessage({ request, error: String(error) });
            }
          } else if (data.error) reject(new Error(data.error));
          else resolve(data.output);
        };
        current.postMessage({ input });
      });
    } catch (error) {
      release();
      throw error;
    } finally {
      busy = false;
      scheduleRelease();
    }
  });
  queue = job.then(() => {}, () => {});
  return job;
}

export function translate(input: string) {
  return infer<string>(input);
}

const memory = new Map<string, Float32Array>();
export async function vectors(
  texts: string[],
  signal: AbortSignal,
  progress: (n: number, total: number) => void,
  retain = true,
) {
  const unique = [...new Set(texts)];
  const missing = unique.filter((t) => !memory.has(t));
  const found = new Map(unique.map((t) => [t, memory.get(t)]));
  signal.throwIfAborted();
  if (!missing.length) progress(unique.length, unique.length);
  for (let i = 0; i < missing.length; i += 4) {
    signal.throwIfAborted();
    const batch = missing.slice(i, i + 4);
    const data = await infer<Float32Array>(batch, signal);
    signal.throwIfAborted();
    const size = data.length / batch.length;
    batch.forEach((text, j) => {
      const vector = data.slice(j * size, (j + 1) * size);
      found.set(text, vector);
      if (retain && text.length <= 2048 && !backgrounded()) memory.set(text, vector);
      if (memory.size > 2048) memory.delete(memory.keys().next().value!);
    });
    progress(unique.length - missing.length + i + batch.length, unique.length);
  }
  signal.throwIfAborted();
  return texts.map((t) => found.get(t)!);
}
