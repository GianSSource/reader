import type { PDFPageProxy } from "pdfjs-dist";
export const colors = ["Miel", "Menta", "Rosa", "Cielo"];
export type Mark = {
  uid: string;
  pos: number;
  start: number;
  quote: string;
  note: string;
  color: number;
  scroll: number;
};
export type Hit = {
  ocr?: boolean;
  pos: number;
  start: number;
  quote: string;
  context: string;
};
const imageOnly = new WeakSet<PDFPageProxy>();
export async function selectable(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  scale: number,
) {
  const sheet = document.createElement("div"),
    layer = document.createElement("div");
  sheet.className = "sheet";
  sheet.style.width = canvas.style.width;
  layer.className = "textLayer";
  layer.style.setProperty("--total-scale-factor", String(scale));
  sheet.append(canvas, layer);
  // Retain identical geometry for spreads and OCR, without building an empty PDF.js layer.
  if (imageOnly.has(page)) return sheet;
  const content = await page.getTextContent();
  if (!content.items.length) {
    imageOnly.add(page);
    return sheet;
  }
  const { TextLayer } = await import('./pdfRuntime');
  const text = new TextLayer({
    container: layer,
    viewport: page.getViewport({ scale }),
    textContentSource: content,
  });
  await text.render();
  return sheet;
}
export function selected(root: HTMLElement) {
  const sel = getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return;
  const prefix = document.createRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(range.startContainer, range.startOffset);
  const quote = range.toString();
  if (quote.trim()) return { start: prefix.toString().length, quote };
}
export function locate(root: HTMLElement, start: number, quote: string) {
  if (!quote || root.textContent?.slice(start, start + quote.length) !== quote)
    return;
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let cursor = 0;
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const end = cursor + (node.textContent?.length || 0);
    if (start >= cursor && start < end) range.setStart(node, start - cursor);
    if (start + quote.length <= end) {
      range.setEnd(node, start + quote.length - cursor);
      return range;
    }
    cursor = end;
  }
}
export function paint(root: HTMLElement, marks: Mark[]) {
  colors.forEach((_, i) => {
    const ranges = marks
      .filter((m) => m.color === i)
      .map((m) => locate(root, m.start, m.quote))
      .filter((r): r is Range => !!r);
    CSS.highlights.set("ink" + i, new Highlight(...ranges));
  });
}
export function hits(raw: string, query: string, pos: number, limit: number) {
  const matches: Hit[] = [];
  const pattern = query
    .trim()
    .split(/\s+/)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s*");
  if (!pattern) return matches;
  for (const m of raw.matchAll(new RegExp(pattern, "giu"))) {
    const start = m.index!;
    matches.push({
      pos,
      start,
      quote: m[0],
      context: raw.slice(Math.max(0, start - 32), start + m[0].length + 44),
    });
    if (matches.length >= limit) break;
  }
  return matches;
}
