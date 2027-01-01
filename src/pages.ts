import { backgrounded } from "./visibility";
import { constrained } from "./performance";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { beginLoading } from "./loading.svelte";
import { selectable } from "./reading";
import { TurnPredictor } from "./turnPredictor";

// Bound simultaneous image decodes across continuous reading, sheets and thumbnails.
const waiting = new Set<() => void>();
let active = 0;
function dispatch() {
  while (active < (constrained ? 1 : 2) && waiting.size) {
    const start = waiting.values().next().value!;
    waiting.delete(start);
    start();
  }
}
function acquire(signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    function start() {
      signal?.removeEventListener("abort", cancel);
      active++;
      resolve();
    }
    function cancel() {
      waiting.delete(start);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", cancel, { once: true });
    waiting.add(start);
    dispatch();
  });
}
export async function pageImage(
  doc: PDFDocumentProxy,
  pos: number,
  width: number,
  {
    thumb = false,
    height = Infinity,
    silent = false,
    signal,
  }: {
    thumb?: boolean;
    height?: number;
    silent?: boolean;
    signal?: AbortSignal;
  } = {},
) {
  await acquire(signal);
  const done = silent
    ? undefined
    : beginLoading(thumb ? "Cargando miniaturas…" : "Cargando página…");
  try {
    signal?.throwIfAborted();
    const page = await doc.getPage(pos + 1);
    try {
      signal?.throwIfAborted();
      const size = page.getViewport({ scale: 1 });
      const scale = Math.min(
        width / size.width,
        height / size.height,
        4500 / Math.max(size.width, size.height),
      );
      // Keep layout and text coordinates independent of the bitmap budget.
      const ratio = Math.min(
        thumb ? 1 : Math.min(2, devicePixelRatio),
        4500 / (Math.max(size.width, size.height) * scale),
        Math.sqrt(
          ((constrained ? 3 : 6) * 1024 * 1024) / (size.width * size.height),
        ) / scale,
      );
      const viewport = page.getViewport({ scale: scale * ratio });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = viewport.width / ratio + "px";
      canvas.style.height = viewport.height / ratio + "px";
      const task = page.render({ canvas, viewport });
      const cancel = () => task.cancel();
      signal?.addEventListener("abort", cancel, { once: true });
      try {
        await task.promise;
        signal?.throwIfAborted();
      } catch (e) {
        canvas.width = 0;
        throw e;
      } finally {
        signal?.removeEventListener("abort", cancel);
      }
      signal?.throwIfAborted();
      if (!thumb) {
        try {
          return await selectable(page, canvas, viewport.scale / ratio);
        } catch {
          return canvas;
        }
      }
      return canvas;
    } finally {
      page.cleanup();
    }
  } finally {
    active--;
    dispatch();
    done?.();
  }
}
// Drop graphics buffers immediately, without waiting for DOM garbage collection.
function releaseBitmaps(node: HTMLElement) {
  if (node instanceof HTMLCanvasElement) node.width = 0;
  else for (const canvas of node.querySelectorAll("canvas")) canvas.width = 0;
}

type Thumb = {
  el: HTMLElement;
  doc: PDFDocumentProxy;
  pos: number;
  controller?: AbortController;
};
const thumbs = new WeakMap<Element, Thumb>();
const pendingThumbs = new Set<Thumb>();
let rendering = 0;
function drain() {
  while (!backgrounded() && rendering < 1 && pendingThumbs.size) {
    const t = pendingThumbs.values().next().value!;
    pendingThumbs.delete(t);
    const controller = new AbortController();
    t.controller = controller;
    rendering++;
    void pageImage(t.doc, t.pos, 130, {
      thumb: true,
      silent: true,
      signal: controller.signal,
    })
      .then((node) => {
        if (!controller.signal.aborted) {
          t.el.replaceChildren(node);
          t.el.style.minHeight = Math.max(130, node.offsetHeight) + "px";
        } else releaseBitmaps(node);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          t.el.textContent = "Vista no disponible";
      })
      .finally(() => {
        rendering--;
        drain();
      });
  }
}
document.addEventListener("yachay-visibility", drain);
function release(t: Thumb) {
  pendingThumbs.delete(t);
  t.controller?.abort();
  releaseBitmaps(t.el);
  t.el.replaceChildren();
}
const thumbObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const t = thumbs.get(entry.target);
      if (!t) continue;
      if (!entry.isIntersecting) release(t);
      else if (!t.el.firstChild) pendingThumbs.add(t);
    }
    drain();
  },
  { rootMargin: "120px" },
);
export function thumbnail(
  el: HTMLElement,
  args: { doc: PDFDocumentProxy; pos: number },
) {
  const t = { el, ...args };
  thumbs.set(el, t);
  thumbObserver.observe(el);
  return {
    destroy() {
      release(t);
      thumbObserver.unobserve(el);
      thumbs.delete(el);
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
  const pending = new Map<HTMLElement, AbortController>(),
    visible = new Set<HTMLElement>();
  let alive = true;
  const io = new IntersectionObserver(
    (entries) => {
      if (backgrounded()) return;
      for (const entry of entries) {
        const s = entry.target as HTMLElement;
        if (!entry.isIntersecting) {
          visible.delete(s);
          pending.get(s)?.abort();
          pending.delete(s);
          releaseBitmaps(s);
          s.replaceChildren();
          continue;
        }
        visible.add(s);
        if (s.firstChild || pending.has(s)) continue;
        const controller = new AbortController();
        pending.set(s, controller);
        void pageImage(doc, Number(s.dataset.index), width, {
          signal: controller.signal,
        })
          .then((node) => {
            if (!alive || !visible.has(s) || controller.signal.aborted)
              return releaseBitmaps(node);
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
            if (!alive || controller.signal.aborted) return;
            const retry = document.createElement("button");
            retry.textContent =
              "Reintentar página " + (Number(s.dataset.index) + 1);
            retry.onclick = () => {
              s.replaceChildren();
              io.unobserve(s);
              io.observe(s);
            };
            s.replaceChildren(retry);
          })
          .finally(() => {
            if (pending.get(s) === controller) pending.delete(s);
          });
      }
    },
    { root, rootMargin: "550px 0px" },
  );
  function visibility() {
    io.disconnect();
    if (!backgrounded()) {
      for (const s of slots) io.observe(s);
      return;
    }
    for (const controller of pending.values()) controller.abort();
    pending.clear();
    const bounds = root.getBoundingClientRect();
    for (const s of visible) {
      const rect = s.getBoundingClientRect();
      if (rect.bottom < bounds.top || rect.top > bounds.bottom) {
        releaseBitmaps(s);
        s.replaceChildren();
      }
    }
    visible.clear();
  }
  document.addEventListener("yachay-visibility", visibility);
  visibility();
  return {
    slots,
    stop() {
      alive = false;
      document.removeEventListener("yachay-visibility", visibility);
      for (const controller of pending.values()) controller.abort();
      pending.clear();
      visible.clear();
      io.disconnect();
      releaseBitmaps(root);
    },
  };
}

// Text sheets stay near the current spread. Keep a bounded history of small scans.
export class PageBuffer {
  private predictor = new TurnPredictor();
  private pages = new Map<
    number,
    { task: Promise<HTMLElement>; controller: AbortController; scanBytes: number }
  >();
  private discard(n: number) {
    const entry = this.pages.get(n);
    if (!entry) return;
    entry.controller.abort();
    // The outgoing sheet may still be on screen while a replacement renders.
    void entry.task.then(
      (node) => {
        if (!node.isConnected) releaseBitmaps(node);
      },
      () => {},
    );
    this.pages.delete(n);
  }
  private empty() {
    for (const n of this.pages.keys()) this.discard(n);
  }
  private first = 0;
  private end = 0;
  private idle = 0;
  trimNeighbors() {
    clearTimeout(this.idle);
    clearTimeout(this.timer);
    for (const n of this.pages.keys()) {
      if (n < this.first || n >= this.end) this.discard(n);
    }
  }
  private timer = 0;
  private revision = 0;
  private geometry = "";

  reset() {
    clearTimeout(this.idle);
    clearTimeout(this.timer);
    this.revision++;
    this.predictor = new TurnPredictor();
    this.empty();
  }

  async render(
    doc: PDFDocumentProxy,
    pos: number,
    width: number,
    height: number,
    spread: number,
  ) {
    clearTimeout(this.timer);
    clearTimeout(this.idle);
    const revision = ++this.revision;
    this.first = pos;
    this.end = pos + spread;
    // One buffer per open document. A zoom or resize invalidates every sheet.
    const geometry = [width, height, devicePixelRatio, spread].join(":");
    if (geometry !== this.geometry) {
      this.empty();
      this.predictor = new TurnPredictor();
    }
    const plan = this.predictor.observe(pos, spread);
    this.geometry = geometry;
    // Most recent first. Only reuse completed image-only sheets. In-flight
    // requests and text layers outside the immediate neighbors are discarded.
    let budget = constrained || backgrounded() ? 0 : 8 * 1024 * 1024;
    for (const [n, entry] of Array.from(this.pages).reverse()) {
      if (n >= pos - spread && n < pos + 2 * spread) continue;
      if (entry.scanBytes && entry.scanBytes <= budget && Math.abs(n - pos) <= 8)
        budget -= entry.scanBytes;
      else this.discard(n);
    }
    const get = (n: number) => {
      const existing = this.pages.get(n);
      if (existing) {
        this.pages.delete(n);
        this.pages.set(n, existing);
        return existing.task;
      }
      const controller = new AbortController();
      const task = pageImage(doc, n, width, {
        height,
        silent: true,
        signal: controller.signal,
      });
      const entry = { task, controller, scanBytes: 0 };
      this.pages.set(n, entry);
      void task.then((sheet) => {
        const layer = sheet.querySelector(".textLayer");
        const canvas = sheet.querySelector("canvas");
        if (canvas && layer && !layer.hasChildNodes())
          entry.scanBytes = canvas.width * canvas.height * 4;
      }, () => {
        if (this.pages.get(n) === entry) this.pages.delete(n);
      });
      return task;
    };
    const count = Math.min(spread, doc.numPages - pos);
    const visible = await Promise.all(
      Array.from({ length: count }, (_, i) => get(pos + i)),
    );
    if (revision !== this.revision) return visible;

    // Avoid speculative work on large zoomed canvases (~64 MiB for three spreads).
    const pixels = visible.reduce((sum, node) => {
      const canvas =
        node instanceof HTMLCanvasElement
          ? node
          : node.querySelector("canvas")!;
      return sum + canvas.width * canvas.height;
    }, 0);
    if (backgrounded() || constrained || pixels * 12 > 64 * 1024 * 1024) {
      this.trimNeighbors();
      return visible;
    }
    // Release all off-screen sheets after a pause.
    this.idle = window.setTimeout(() => this.trimNeighbors(), 5000);
    if (!plan) return visible;
    const next = plan.next;
    if (next >= 0 && next < doc.numPages) {
      this.timer = window.setTimeout(async () => {
        for (let n = next; n < Math.min(next + spread, doc.numPages); n++) {
          if (
            backgrounded() ||
            constrained ||
            revision !== this.revision ||
            waiting.size
          )
            return;
          try {
            await get(n);
          } catch {
            // A foreground request will retry and report any persistent error.
            return;
          }
        }
      }, plan.delay);
    }
    return visible;
  }
}
