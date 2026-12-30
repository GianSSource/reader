import { env, pipeline } from "@huggingface/transformers";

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
      const data = await file(name);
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
async function translate(input: string) {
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

let serial = 0;
const files = new Map<number, { resolve: (bytes: ArrayBuffer) => void; reject: (e: Error) => void }>();
function file(name: string) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const request = ++serial;
    files.set(request, { resolve, reject });
    self.postMessage({ request, name });
  });
}

self.onmessage = async ({ data }) => {
  if (data.request) {
    const pending = files.get(data.request);
    files.delete(data.request);
    if (data.error) pending?.reject(new Error(data.error));
    else pending?.resolve(data.bytes);
    return;
  }
  try {
    if (typeof data.input === "string") {
      self.postMessage({ output: await translate(data.input) });
    } else {
      const model = await (embedder ??= createEmbedder());
      const result = await model(data.input, { pooling: "mean", normalize: true });
      try {
        self.postMessage({ output: result.data });
      } finally {
        result.dispose();
      }
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
