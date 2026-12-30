import { invoke } from "@tauri-apps/api/core";
import type { PDFDocumentProxy } from "pdfjs-dist";
export function isbn(value: string) {
  for (const match of value.matchAll(
    /\b(?:97[89][ -]?)?\d(?:[ -]?\d){8}[ -]?[\dX]\b/gi,
  )) {
    const s = match[0].replace(/[ -]/g, "").toUpperCase();
    const sum = [...s].reduce(
      (n, d, i) =>
        n + (d === "X" ? 10 : +d) * (s.length === 10 ? 10 - i : i % 2 ? 3 : 1),
      0,
    );
    if (sum % (s.length === 10 ? 11 : 10) === 0) return s;
  }
  return "";
}
export type Info = {
  artist?: string;
  genres?: string;
  publication?: string;
  rating?: string;
  indexed8?: boolean;
  category?: string;
  isbn?: string;
  series?: string;
  volume?: string;
  summary?: string;
  language?: string;
  publisher?: string;
  year?: string;
  title: string;
  author: string;
  cover: string;
};
export type Entry = { label: string; pos: number; anchor: string };
export async function inspect(id: number, kind: string): Promise<Info> {
  const data = new Uint8Array(await invoke<ArrayBuffer>("read_book", { id }));
  const extra: Partial<Info> = { indexed8: true };
  const canvas = document.createElement("canvas");
  let title = "",
    author = "",
    cover = "";
  if (kind === "pdf") {
    const doc = await (await import("./pdfRuntime")).getDocument({ data }).promise;
    try {
      const { info, metadata } = await doc.getMetadata();
      const xmp = (key: string) => String(metadata?.get("dc:" + key) || "");
      const raw = info as Record<string, string>;
      extra.isbn = isbn(
        [xmp("identifier"), raw.Title, raw.Keywords, raw.Subject].join(" "),
      );
      extra.summary = (xmp("description") || raw.Subject || "").slice(0, 4000);
      extra.language = xmp("language").slice(0, 40);
      extra.publisher = xmp("publisher").slice(0, 240);
      extra.year = xmp("date").match(/\d{4}/)?.[0] || "";
      const fields = info as { Title?: string; Author?: string };
      title = String(fields.Title || "")
        .trim()
        .slice(0, 512);
      author = String(fields.Author || "")
        .trim()
        .slice(0, 512);
      const page = await doc.getPage(1);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(320 / size.width, 480 / size.height),
      });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      cover = canvas.toDataURL("image/jpeg", 0.83);
    } finally {
      await doc.destroy();
    }
  } else {
    const doc = (await import("./epub")).epub(data);
    const {
      publisher,
      year,
      summary,
      language,
      series,
      volume,
      category,
      identifier,
    } = doc;
    Object.assign(extra, {
      publisher,
      year,
      summary,
      language,
      series,
      volume,
      category,
      isbn: isbn(identifier),
    });
    title = doc.title;
    author = doc.author;
    if (doc.cover) {
      try {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(doc.cover)]),
        );
        const ratio = Math.min(320 / bitmap.width, 480 / bitmap.height, 1);
        canvas.width = ratio * bitmap.width;
        canvas.height = ratio * bitmap.height;
        canvas
          .getContext("2d")!
          .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        cover = canvas.toDataURL("image/jpeg", 0.85);
      } catch {}
    }
  }
  return { ...extra, title, author, cover };
}
export async function outline(doc: PDFDocumentProxy) {
  const entries: Entry[] = [];
  const tree = await doc.getOutline();
  async function walk(items: NonNullable<typeof tree>) {
    for (const item of items) {
      try {
        const dest =
          typeof item.dest === "string"
            ? await doc.getDestination(item.dest)
            : item.dest;
        if (dest) {
          const pos =
            typeof dest[0] === "number"
              ? dest[0]
              : await doc.getPageIndex(dest[0]);
          if (pos >= 0 && pos < doc.numPages)
            entries.push({ label: item.title, pos, anchor: "" });
        }
      } catch {}
      if (item.items.length) await walk(item.items);
    }
  }
  if (tree) await walk(tree);
  return entries;
}
