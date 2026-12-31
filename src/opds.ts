import type { Link } from "./webLinks";
export const presets = [
  {
    name: "Ebooks libres et gratuits",
    url: "https://www.ebooksgratuits.com/opds/",
  },
  {
    name: "Gutenberg · Español",
    url: "https://www.gutenberg.org/ebooks/search.opds/?query=l.es",
  },
];
const key = "yachay.opds.v1";
export function safe(raw: string, base?: string) {
  try {
    if (!raw || raw.length > 8192) return;
    const u = new URL(raw, base);
    if (u.protocol === "https:" && !u.username && !u.password && !u.port) {
      u.hash = "";
      return u.href;
    }
  } catch {}
}
export function sources(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(list))
      return list
        .filter((x) => typeof x === "string" && safe(x) && !new URL(x).search)
        .slice(0, 20);
  } catch {}
  return [];
}
export function storeSources(list: string[]) {
  localStorage.setItem(key, JSON.stringify(list));
}
const formats = new Map([
  ["application/epub+zip", "EPUB"],
  ["application/pdf", "PDF"],
  ["application/vnd.comicbook+zip", "CBZ"],
  ["application/vnd.comicbook-rar", "CBR"],
]);
export function opdsPage(xml: string, address: string) {
  if (/<!DOCTYPE/i.test(xml)) throw Error("El catálogo no admite DTD.");
  const root = new DOMParser().parseFromString(
    xml,
    "application/xml",
  ).documentElement;
  if (
    !["feed", "entry"].includes(root.localName) ||
    root.namespaceURI !== "http://www.w3.org/2005/Atom"
  )
    throw Error("Se necesita un catálogo OPDS 1.x en formato Atom.");
  const children = (e: Element, name: string) =>
    Array.from(e.children).filter((x) => x.localName === name);
  const text = (e: Element, name: string) =>
    children(e, name)[0]?.textContent?.trim().slice(0, 200) || "";
  const links: Link[] = [];
  const title = text(root, "title") || new URL(address).hostname;
  const files = new Map<string, Link[]>();
  for (const entry of (root.localName === "feed"
    ? children(root, "entry")
    : [root]
  ).slice(0, 250)) {
    const name = text(entry, "title") || title;
    const author = children(entry, "author")
      .map((a) => text(a, "name"))
      .join(", ");
    const downloads: Link[] = [];
    let navigation: Link | undefined;
    for (const el of children(entry, "link")) {
      const href = safe(el.getAttribute("href") || "", address);
      if (!href) continue;
      const mime = el.getAttribute("type")?.split(";")[0].trim() || "";
      const rel = el.getAttribute("rel") || "";
      const host = new URL(href).hostname;
      const format = formats.get(mime);
      if (
        format &&
        /^https?:\/\/opds-spec\.org\/acquisition(\/open-access)?$/.test(rel)
      )
        downloads.push({ type: format, title: name, href, host });
      else if (mime === "application/atom+xml" || rel === "subsection")
        navigation = { title: name, author, href, host, type: "Ficha" };
    }
    const first = downloads[0];
    const hit = first ? { ...first, author, type: "Ficha" } : navigation;
    if (!hit || links.some((l) => l.href === hit.href)) continue;
    if (first) files.set(first.href, downloads);
    links.push(hit);
  }
  for (const el of children(root, "link")) {
    const href = safe(el.getAttribute("href") || "", address);
    if (href && el.getAttribute("rel") === "next")
      links.push({
        href,
        type: "Página",
        title: "Siguiente página",
        host: new URL(href).hostname,
      });
  }
  return { links, title, description: "", author: "", cover: undefined, files };
}
