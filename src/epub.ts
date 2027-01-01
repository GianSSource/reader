import { constrained } from "./performance";
import { archive } from "./epubArchive";
import { TurnPredictor } from "./turnPredictor";
import { backgrounded } from "./visibility";
import clean from "dompurify";
function resolve(base: string, ref: string) {
  const url = new URL(ref, "https://book/" + base);
  if (url.origin !== "https://book") return "";
  return decodeURIComponent(url.pathname.slice(1));
}
export async function epub(id: number) {
  const { resource, sizeOf, trim } = await archive(id);
  async function xml(path: string) {
    const data = await resource(path);
    if (!data) throw Error("Falta un recurso del EPUB: " + path);
    const doc = new DOMParser().parseFromString(
      new TextDecoder().decode(data),
      "application/xml",
    );
    if (doc.querySelector("parsererror"))
      throw Error("XML inválido en " + path);
    return doc;
  }
  const path =
    (await xml("META-INF/container.xml"))
      .querySelector("rootfile")
      ?.getAttribute("full-path") || "";
  const opf = await xml(path);
  const items = new Map(
    [...opf.querySelectorAll("manifest item")].map((x) => [
      x.id,
      resolve(path, x.getAttribute("href") || ""),
    ]),
  );
  const chapters = [...opf.querySelectorAll("spine itemref")]
    .map((x) => items.get(x.getAttribute("idref") || "")!)
    .filter(Boolean);
  if (!chapters.length) throw Error("No se encontraron capítulos");
  const fields = (name: string) =>
    Array.from(opf.getElementsByTagNameNS("*", name), (n) =>
      n.textContent?.trim(),
    )
      .filter(Boolean)
      .join(", ")
      .slice(0, 512);
  const coverId =
    opf.querySelector('meta[name="cover"]')?.getAttribute("content") || "cover";
  const coverPath = items.get(
    opf.querySelector('item[properties~="cover-image"]')?.id || coverId,
  );

  async function contents() {
    const entries: { label: string; pos: number; anchor: string }[] = [];
    try {
      const nav = opf.querySelector('item[properties~="nav"]');
      const toc = items.get(
        nav?.id || opf.querySelector("spine")?.getAttribute("toc") || "ncx",
      );
      if (toc) {
        const doc = await xml(toc);
        const root =
          Array.from(doc.querySelectorAll("nav")).find((n) =>
            n.getAttribute("epub:type")?.includes("toc"),
          ) || doc;
        for (const link of root.querySelectorAll(
          nav ? "a[href]" : "navPoint",
        )) {
          const ref = nav
            ? link.getAttribute("href")
            : link.querySelector("content")?.getAttribute("src");
          if (!ref) continue;
          const label = (
            nav ? link : link.querySelector("navLabel")
          )?.textContent?.trim();
          const pos = chapters.indexOf(resolve(toc, ref));
          if (pos >= 0 && label)
            entries.push({
              label,
              pos,
              anchor: decodeURIComponent(ref.split("#")[1] || ""),
            });
        }
      }
    } catch {}
    return entries.length
      ? entries
      : chapters.map((_, pos) => ({
          label: "Capítulo " + (pos + 1),
          pos,
          anchor: "",
        }));
  }
  const estimates = chapters.map((key) =>
    Math.max(1, Math.round(sizeOf(key) / 8)),
  );
  const counted = new Set<number>();
  let totals: number[] = [];
  const predictor = new TurnPredictor();
  let timer = 0;
  return {
    title: fields("title"),
    author: fields("creator"),
    publisher: fields("publisher"),
    language: fields("language"),
    year: fields("date").match(/\d{4}/)?.[0] || "",
    summary: fields("description")
      .replace(/<[^>]*>/g, " ")
      .trim(),
    category: fields("subject").split(",")[0].slice(0, 80),
    identifier: fields("identifier"),
    series:
      opf
        .querySelector('meta[name="calibre:series"]')
        ?.getAttribute("content") ||
      opf.querySelector('meta[property="belongs-to-collection"]')
        ?.textContent ||
      "",
    volume:
      opf
        .querySelector('meta[name="calibre:series_index"]')
        ?.getAttribute("content") ||
      opf.querySelector('meta[property="group-position"]')?.textContent ||
      "",
    cover() {
      return coverPath ? resource(coverPath) : undefined;
    },
    contents,
    chapters,
    cancel() {
      clearTimeout(timer);
    },
    trim() {
      clearTimeout(timer);
      trim();
    },
    times(index: number, el: HTMLElement) {
      if (counted.has(index)) return totals;
      counted.add(index);
      const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let words = 0;
      const token = /\S+/gu;
      while (nodes.nextNode()) {
        const value = nodes.currentNode.nodeValue || "";
        while (token.test(value)) words++;
      }
      estimates[index] = Math.max(1, words);
      const lengths = [0];
      for (const count of estimates)
        lengths.push(lengths[lengths.length - 1] + count);
      totals = lengths;
      return totals;
    },
    predict(index: number) {
      clearTimeout(timer);
      const plan = predictor.observe(index, 1);
      if (
        !plan ||
        !chapters[plan.next] ||
        sizeOf(chapters[plan.next]) > 512 * 1024
      )
        return;
      timer = window.setTimeout(() => {
        if (!backgrounded() && !constrained)
          void resource(chapters[plan.next])?.catch(() => {});
      }, plan.delay);
    },
    async render(index: number, el: HTMLElement, images = true) {
      const key = chapters[index],
        doc = await xml(key);
      const body = doc.querySelector("body");
      if (!body) throw Error("Capítulo sin contenido");
      // Plain chapters need neither HTML serialization nor a second parser.
      // Rebuild only literal text and known blocks. Never import XML attributes.
      const blocks = Array.from(body.childNodes);
      if (blocks.every(n => n.nodeType === Node.TEXT_NODE ||
          (n instanceof Element && /^(p|h[1-6])$/.test(n.tagName) && !n.childElementCount))) {
        const content = document.createDocumentFragment();
        for (const n of blocks) {
          if (n instanceof Element) {
            const block = document.createElement(n.tagName);
            if (n.id) block.dataset.anchor = n.id;
            block.textContent = n.textContent;
            content.append(block);
          } else content.append(n.textContent || "");
        }
        el.replaceChildren(content);
        return;
      }
      for (const node of body.querySelectorAll("[id]"))
        node.setAttribute("data-anchor", node.id);
      for (const img of body.querySelectorAll("img")) {
        img.setAttribute("data-file", img.getAttribute("src") || "");
        img.removeAttribute("src");
      }
      const fragment = clean.sanitize(body.innerHTML, {
        RETURN_DOM_FRAGMENT: true,
        ALLOWED_TAGS:
          "p div span section article blockquote h1 h2 h3 h4 h5 h6 strong b em i u sup sub ol ul li pre code br hr figure figcaption img table tr td th tbody".split(
            " ",
          ),
        ALLOWED_ATTR: ["alt", "data-file", "data-anchor"],
      });
      if (!fragment) throw Error("Capítulo inválido");
      if (images)
        try {
          for (const img of fragment.querySelectorAll("img")) {
            const file = resolve(key, img.dataset.file || "");
            const type = file.match(/\.(png|jpe?g|gif|webp)$/i)?.[1];
            const data = type ? await resource(file) : undefined;
            if (data && type)
              img.src = URL.createObjectURL(
                new Blob([data], {
                  type: "image/" + type.toLowerCase().replace("jpg", "jpeg"),
                }),
              );
          }
        } catch (e) {
          for (const img of fragment.querySelectorAll<HTMLImageElement>(
            "img[src]",
          ))
            URL.revokeObjectURL(img.src);
          throw e;
        }
      el.replaceChildren(fragment);
    },
  };
}
