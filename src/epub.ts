import { unzipSync } from "fflate";
import clean from "dompurify";
function resolve(base: string, ref: string) {
  const url = new URL(ref, "https://book/" + base);
  if (url.origin !== "https://book") return "";
  return decodeURIComponent(url.pathname.slice(1));
}
export function epub(bytes: Uint8Array) {
  let size = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (
        (size += f.originalSize) > 200 * 1024 * 1024 ||
        f.originalSize > 32 * 1024 * 1024
      )
        throw Error("EPUB demasiado grande al descomprimir");
      return true;
    },
  });
  function xml(path: string) {
    if (!files[path]) throw Error("Falta un recurso del EPUB: " + path);
    const doc = new DOMParser().parseFromString(
      new TextDecoder().decode(files[path]),
      "application/xml",
    );
    if (doc.querySelector("parsererror"))
      throw Error("XML inválido en " + path);
    return doc;
  }
  const path =
    xml("META-INF/container.xml")
      .querySelector("rootfile")
      ?.getAttribute("full-path") || "";
  const opf = xml(path);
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
  const cover = coverPath ? files[coverPath] : undefined;
  function contents() {
    const entries: { label: string; pos: number; anchor: string }[] = [];
    try {
      const nav = opf.querySelector('item[properties~="nav"]');
      const toc = items.get(
        nav?.id || opf.querySelector("spine")?.getAttribute("toc") || "ncx",
      );
      if (toc) {
        const doc = xml(toc);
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
      : chapters.map((key, pos) => {
          let label = "";
          try {
            label = xml(key).querySelector("h1,h2")?.textContent?.trim() || "";
          } catch {}
          return { label: label || "Capítulo " + (pos + 1), pos, anchor: "" };
        });
  }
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
    cover,
    contents,
    chapters,
    words(index: number) {
      const body = xml(chapters[index]).querySelector("body");
      if (!body) return 0;
      const nodes = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      let count = 0;
      while (nodes.nextNode()) count += nodes.currentNode.textContent?.match(/\S+/gu)?.length ?? 0;
      return count;
    },
    render(index: number, el: HTMLElement, images = true) {
      const key = chapters[index],
        doc = xml(key);
      const body = doc.querySelector("body");
      if (!body) throw Error("Capítulo sin contenido");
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
        for (const img of fragment.querySelectorAll("img")) {
          const file = resolve(key, img.dataset.file || ""),
            data = files[file];
          const type = file.match(/\.(png|jpe?g|gif|webp)$/i)?.[1];
          if (data && type)
            img.src = URL.createObjectURL(
              new Blob([new Uint8Array(data)], {
                type: "image/" + type.toLowerCase().replace("jpg", "jpeg"),
              }),
            );
        }
      el.replaceChildren(fragment);
    },
  };
}
