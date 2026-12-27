import { invoke } from "@tauri-apps/api/core";
import { getDocument } from "pdfjs-dist";
import { epub } from "./epub";
import { recognize } from "./access";

export type FileState = {
  id: number;
  stamp: string | null;
  size: number;
  ready: boolean;
  count: number;
};
export type Passage = {
  pos: number;
  start: number;
  quote: string;
  ocr: boolean;
};
export type Indexed = Passage & { id: number; score: number };
export type Report = {
  path: string;
  bytes: number;
  orphan: number;
  rows: FileState[];
  hits: Indexed[];
};
const language = () => (localStorage.ocrLang === "eng" ? "eng" : "spa");
export function scan(mode = "scan", query?: Float32Array, only?: number) {
  return invoke<Report | null>("index_scan", {
    mode,
    lang: language(),
    query: query ? Array.from(query) : null,
    only: only ?? null,
  });
}

// Offsets refer to unmodified UTF-16 text in the reader. Structural breaks
// improve the model input without shifting the range used by locate().
export function fragments(
  raw: string,
  pos: number,
  ocr: boolean,
  breaks: Set<number>,
) {
  const result: (Passage & { text: string })[] = [];
  let start = 0;
  while (start < raw.length) {
    while (start < raw.length && /\s/.test(raw[start])) start++;
    if (start >= raw.length) break;
    let end = Math.min(raw.length, start + 330);
    if (end < raw.length) {
      let word = 0;
      for (let i = end; i > start + 155; i--) {
        if (breaks.has(i) || /[.!?。]/u.test(raw[i - 1])) {
          end = i;
          word = 0;
          break;
        }
        if (!word && /\s/.test(raw[i])) word = i;
      }
      if (word) end = word;
      if (/[\uDC00-\uDFFF]/.test(raw[end])) end--;
    }
    const quote = raw.slice(start, end).trimEnd();
    let text = "";
    for (let i = 0; i < quote.length; i++)
      text += (breaks.has(start + i) ? " " : "") + quote[i];
    if (quote)
      result.push({
        pos,
        start,
        quote,
        ocr,
        text: text.replace(/\s+/g, " ").trim(),
      });
    if (end === raw.length) break;
    start = end - 38;
    if (/[\uDC00-\uDFFF]/.test(raw[start])) start--;
  }
  return result;
}
export async function indexBook(
  row: FileState,
  kind: string,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  const lang = language();
  const { vectors } = await import("./translate");
  signal.throwIfAborted();
  const data = new Uint8Array(
    await invoke<ArrayBuffer>("read_book", { id: row.id }),
  );
  signal.throwIfAborted();
  const pdf = kind === "pdf" ? await getDocument({ data }).promise : null;
  const source = pdf ? null : epub(data);
  const parts: (Passage & { vector: number[] })[] = [];
  const total = pdf ? pdf.numPages : source!.chapters.length;
  let batch: ReturnType<typeof fragments> = [];
  async function encode() {
    const encoded = await vectors(
      batch.map((p) => p.text),
      signal,
      () => {},
      false,
    );
    batch.forEach(({ text, ...part }, i) => {
      const v = encoded[i];
      const scale =
        127 / (v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1);
      parts.push({
        ...part,
        vector: Array.from(v, (x) => Math.round(x * scale)),
      });
    });
    batch = [];
  }
  try {
    for (let pos = 0; pos < total; pos++) {
      signal.throwIfAborted();
      const status =
        (pdf ? "Página " : "Capítulo ") + (pos + 1) + " de " + total;
      progress(status);
      const breaks = new Set<number>();
      let raw = "",
        ocr = false;
      if (pdf) {
        const page = await pdf.getPage(pos + 1);
        for (const item of (await page.getTextContent()).items) {
          if ("str" in item) {
            raw += item.str;
            if (item.hasEOL) breaks.add(raw.length);
          }
        }
        if (!raw.trim()) {
          ocr = true;
          raw = await recognize(pdf, pos, lang, (n) =>
            progress(status + " · OCR " + n + " %"),
          );
        }
        page.cleanup();
      } else {
        const el = document.createElement("div");
        source!.render(pos, el, false);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let previous: Element | null = null;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent =
            node.parentElement?.closest(
              "p,div,li,h1,h2,h3,h4,h5,h6,tr,pre,blockquote",
            ) ?? null;
          if (parent !== previous) breaks.add(raw.length);
          previous = parent;
          raw += node.textContent || "";
        }
      }
      for (const piece of fragments(raw, pos, ocr, breaks)) {
        batch.push(piece);
        if (batch.length === 32) {
          progress(status + " · " + parts.length + " fragmentos");
          await encode();
        }
      }
      if (pos % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (batch.length) await encode();
    signal.throwIfAborted();
    progress("Guardando " + parts.length + " fragmentos…");
    await invoke("index_store", { id: row.id, stamp: row.stamp, lang, parts });
    return parts.length;
  } finally {
    await pdf?.destroy();
  }
}
