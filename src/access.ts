import { invoke } from "@tauri-apps/api/core";
import type { PDFDocumentProxy } from "pdfjs-dist";
const base = () => new URL("/ocr/", location.href).href;
export async function recognize(
  doc: PDFDocumentProxy,
  pos: number,
  lang: string,
  progress: (n: number) => void,
) {
  const { createWorker } = await import("tesseract.js");
  const page = await doc.getPage(pos + 1);
  const original = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: Math.min(4, 2450 / Math.max(original.width, original.height)),
  });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, viewport, background: "#ffffff" }).promise;
  const worker = await createWorker(lang, 1, {
    workerPath: base() + "worker.min.js",
    workerBlobURL: false,
    corePath: base() + "tesseract-core-lstm.wasm.js",
    langPath: base().slice(0, -1),
    cacheMethod: "none",
    gzip: false,
    logger: (m) => {
      if (m.status === "recognizing text")
        progress(Math.round(m.progress * 100));
    },
  });
  try {
    return (await worker.recognize(canvas)).data.text.trim();
  } finally {
    await worker.terminate();
  }
}
export function speech(op: string, text = "") {
  return invoke<string[]>("speech", {
    op,
    text,
    idx: Number(localStorage.voiceIndex ?? -1),
    rate: Number(localStorage.rate || 0),
  });
}
export async function lookup(word: string): Promise<string[]> {
  const key = word
    .trim()
    .normalize("NFC")
    .toLowerCase()
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
  if (!key) return [];
  const shard = [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 64, 0);
  const response = await fetch("/lexico/" + shard + ".bin");
  if (!response.ok || !response.body) throw Error("Diccionario no disponible");
  const words = await new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
  return Object.hasOwn(words, key) ? words[key] : [];
}
