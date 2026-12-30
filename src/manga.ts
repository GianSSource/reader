import { invoke } from "@tauri-apps/api/core";
import type { Info } from "./catalog";
export type Tome = {
  id: number;
  title: string;
  kind: string;
  pos: number;
  total: number;
  fav: boolean;
};
export const comics = ["cbz", "cbr", "cb7", "cbt"];
export const manga = (kind: string) => comics.includes(kind);
export function identity(title: string) {
  const match = title.match(
    /^(.*?)[\s_.-]+(?:(?:tomo|v(?:ol(?:umen)?)?|t|cap(?:ítulo)?|ch)\.?\s*)?(\d{1,4}(?:\.\d+)?)\s*$/i,
  );
  return { series: match?.[1].trim() || title, volume: match?.[2] || "" };
}
export function series(books: Tome[], info: Record<number, Info>) {
  const groups = new Map<string, { title: string; items: Tome[] }>();
  for (const b of books.filter((b) => manga(b.kind))) {
    const title = info[b.id]?.series || identity(b.title).series;
    const key = title.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, { title, items: [] });
    groups.get(key)!.items.push(b);
  }
  const order = (b: Tome) =>
    info[b.id]?.volume || identity(b.title).volume || b.title;
  return [...groups.values()].map((g) => ({
    ...g,
    items: g.items.sort((a, b) =>
      order(a).localeCompare(order(b), "es", { numeric: true }),
    ),
  }));
}

export type Page = { name: string; index: number };
export async function pages(id: number) {
  const raw = await invoke<ArrayBuffer>("manga_read", { id, index: null });
  const order = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
  return (JSON.parse(new TextDecoder().decode(raw)) as Page[]).sort((a, b) =>
    order.compare(a.name, b.name),
  );
}
export async function image(id: number, index: number) {
  const blob = new Blob([
    await invoke<ArrayBuffer>("manga_read", { id, index }),
  ]);
  const bitmap = await createImageBitmap(blob);
  if (bitmap.width * bitmap.height > 48_000_000) {
    bitmap.close();
    throw Error("Página de más de 48 megapíxeles");
  }
  return { bitmap, blob };
}
export async function inspectManga(id: number, title: string): Promise<Info> {
  const list = await pages(id);
  const { bitmap } = await image(id, list[0].index);
  try {
    const canvas = document.createElement("canvas"),
      scale = Math.min(320 / bitmap.width, 480 / bitmap.height, 1);
    canvas.width = bitmap.width * scale;
    canvas.height = bitmap.height * scale;
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return {
      title,
      author: "",
      cover: canvas.toDataURL("image/jpeg", 0.84),
      category: "Manga",
      indexed8: true,
      ...identity(title),
    };
  } finally {
    bitmap.close();
  }
}

// Sample the edges at low resolution and preserve a small safety margin.
export function bounds(bitmap: ImageBitmap) {
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 160, 160);
  ctx.drawImage(bitmap, 0, 0, 160, 160);
  const px = ctx.getImageData(0, 0, 160, 160).data;
  let x0 = 160,
    y0 = 160,
    x1 = 0,
    y1 = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] + px[i + 1] + px[i + 2] > 710) continue;
    const x = (i / 4) % 160,
      y = Math.floor(i / 640);
    x0 = Math.min(x, x0);
    x1 = Math.max(x, x1);
    y0 = Math.min(y, y0);
    y1 = Math.max(y, y1);
  }
  const pad = (v: number) => Math.max(0, Math.min(25, v - 2)) / 160;
  return x0 > x1
    ? [0, 0, 0, 0]
    : [pad(x0), pad(y0), pad(159 - x1), pad(159 - y1)];
}
