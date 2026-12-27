import { env, pipeline } from "@huggingface/transformers";
import { invoke } from "@tauri-apps/api/core";
import wasm from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url";
function localRuntime() {
  env.allowLocalModels = true;
  env.allowRemoteModels = false;
  env.useBrowserCache = false;
  env.useCustomCache = true;
  env.customCache = {
    async match(key: string) {
      const semantic = key.split("paraphrase-multilingual-MiniLM-L12-v2/")[1];
      const name = semantic
        ? "semantic/" + semantic
        : key.split("opus-mt-en-es/")[1];
      if (!name) return undefined;
      const data = await invoke<ArrayBuffer>("model_file", { name });
      return new Response(data, {
        headers: { "Content-Length": String(data.byteLength) },
      });
    },
    async put() {},
  } as unknown as Cache;
  const runtime = env.backends.onnx.wasm!;
  runtime.numThreads = 1;
  runtime.wasmPaths = { wasm: new URL(wasm, location.href).href };
}
async function load() {
  localRuntime();
  return pipeline("translation", "Xenova/opus-mt-en-es", {
    dtype: "q8",
    device: "wasm",
    local_files_only: true,
  });
}
let translator: ReturnType<typeof load> | undefined;
export async function translate(input: string) {
  const engine = await (translator ??= load());
  const result = await engine(input);
  return (result as { translation_text: string }[])[0].translation_text;
}
async function createEmbedder() {
  localRuntime();
  return pipeline(
    "feature-extraction",
    "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
    { dtype: "q8", device: "wasm", local_files_only: true },
  );
}
let embedder: ReturnType<typeof createEmbedder> | undefined;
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
  const model = await (embedder ??= createEmbedder().catch((e) => {
    embedder = undefined;
    throw e;
  }));
  for (let i = 0; i < missing.length; i += 4) {
    signal.throwIfAborted();
    const batch = missing.slice(i, i + 4);
    const result = await model(batch, { pooling: "mean", normalize: true });
    const data = result.data as Float32Array;
    const size = data.length / batch.length;
    batch.forEach((text, j) => {
      const vector = data.slice(j * size, (j + 1) * size);
      found.set(text, vector);
      if (retain) memory.set(text, vector);
      if (memory.size > 12000) memory.delete(memory.keys().next().value!);
    });
    result.dispose();
    progress(unique.length - missing.length + i + batch.length, unique.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  return texts.map((t) => found.get(t)!);
}
