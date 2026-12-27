import type { PDFDocumentProxy } from "pdfjs-dist";
import { beginLoading } from "./loading.svelte";
import { selectable } from "./reading";
export async function pageImage(
  doc: PDFDocumentProxy,
  pos: number,
  width: number,
  {
    thumb = false,
    height = Infinity,
  }: { thumb?: boolean; height?: number } = {},
) {
  const done = beginLoading(
    thumb ? "Cargando miniaturas…" : "Cargando página…",
  );
  try {
    const page = await doc.getPage(pos + 1);
    const ratio = thumb ? 1 : Math.min(2, devicePixelRatio);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(
        4500 / Math.max(size.width, size.height),
        (ratio * width) / size.width,
        (ratio * height) / size.height,
      ),
    });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = viewport.width / ratio + "px";
    canvas.style.height = viewport.height / ratio + "px";
    await page.render({ canvas, viewport }).promise;
    if (!thumb) {
      try {
        return await selectable(page, canvas, viewport.scale / ratio);
      } catch {
        return canvas;
      } finally {
        page.cleanup();
      }
    }
    return canvas;
  } finally {
    done();
  }
}
export function thumbnail(
  el: HTMLElement,
  args: { doc: PDFDocumentProxy; pos: number },
) {
  let alive = true;
  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      void pageImage(args.doc, args.pos, 130, { thumb: true })
        .then((canvas) => {
          if (alive) el.replaceChildren(canvas);
        })
        .catch(() => {});
    },
    { rootMargin: "120px" },
  );
  io.observe(el);
  return {
    destroy() {
      alive = false;
      io.disconnect();
    },
  };
}
export async function continuousPages(
  doc: PDFDocumentProxy,
  root: HTMLElement,
  pos: number,
  width: number,
  paint: () => void,
) {
  const initial = await pageImage(doc, pos, width);
  const slots = Array.from({ length: doc.numPages }, (_, i) => {
    const s = document.createElement("div");
    s.className = "slot";
    s.dataset.index = String(i);
    s.style.width = width + "px";
    return s;
  });
  root.replaceChildren(...slots);
  slots[pos].append(initial);
  const height = initial.offsetHeight;
  for (const s of slots) s.style.height = height + "px";
  const pending = new Set<HTMLElement>(),
    visible = new Set<HTMLElement>();
  let alive = true;
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const s = entry.target as HTMLElement;
        if (!entry.isIntersecting) {
          visible.delete(s);
          s.replaceChildren();
          continue;
        }
        visible.add(s);
        if (s.firstChild || pending.has(s)) continue;
        pending.add(s);
        void pageImage(doc, Number(s.dataset.index), width)
          .then((node) => {
            if (!alive || !visible.has(s)) return;
            const above =
              s.getBoundingClientRect().bottom <
              root.getBoundingClientRect().top;
            const prev = s.offsetHeight;
            s.append(node);
            s.style.height = node.offsetHeight + "px";
            if (above) root.scrollTop += s.offsetHeight - prev;
            paint();
          })
          .catch(() => {
            if (alive) s.textContent = "No se pudo mostrar la página";
          })
          .finally(() => pending.delete(s));
      }
    },
    { root, rootMargin: "550px 0px" },
  );
  for (const s of slots) io.observe(s);
  return {
    slots,
    stop() {
      alive = false;
      io.disconnect();
    },
  };
}
