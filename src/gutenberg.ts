import type { Link } from "./webLinks";
export const gutenberg = "https://www.gutenberg.org";
export function gutenbergSearch(term: string) {
  const url = new URL("/ebooks/search.opds/", gutenberg);
  url.searchParams.set("query", term);
  return url.href;
}
export function gutenbergPage(xml: string, address: string, label: string) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.documentElement.localName !== "feed" || doc.doctype)
    throw Error("Respuesta OPDS no válida.");
  function href(node: Element | null) {
    const raw = node?.getAttribute("href");
    if (!raw) return;
    try {
      const u = new URL(raw, gutenberg);
      if (u.origin === gutenberg && !u.username && !u.password) return u;
    } catch {}
  }
  const text = (el: Element | null | undefined) =>
    el?.textContent?.replace(/\s+/g, " ").trim() || "";
  const entries = Array.from(doc.getElementsByTagNameNS("*", "entry"));
  const links: Link[] = [];
  const detail = new URL(address).pathname.match(/^\/ebooks\/(\d+)\.opds$/);
  const host = "www.gutenberg.org";
  const cover = (id: string, size: string) =>
    gutenberg + "/cache/epub/" + id + "/pg" + id + ".cover." + size + ".jpg";
  if (!detail) {
    for (const entry of entries) {
      const u = href(entry.querySelector('link[rel="subsection"]'));
      const id = u?.pathname.match(/^\/ebooks\/(\d+)\.opds$/)?.[1];
      if (u && id)
        links.push({
          title: text(entry.querySelector("title")),
          author: text(entry.querySelector("content")),
          type: "Ficha",
          href: u.href,
          host,
          cover: cover(id, "small"),
        });
    }
    const next = href(doc.querySelector('link[rel="next"]'));
    if (next?.pathname === "/ebooks/search.opds/")
      links.push({
        title: "Siguiente página",
        type: "Página",
        href: next.href,
        host,
      });
    return {
      links,
      title: label,
      author: "",
      cover: undefined,
      description: "",
    };
  }
  const id = detail[1];
  const title = text(entries[0]?.querySelector("title")) || label;
  const author = text(entries[0]?.querySelector("author name"));
  const description = text(
    Array.from(doc.querySelectorAll("content p")).find((el) =>
      text(el).startsWith("Summary:"),
    ),
  )
    .replace(/^Summary:\s*/, "")
    .slice(0, 2400);
  for (const link of doc.querySelectorAll('entry link[rel$="/acquisition"]')) {
    const url = href(link);
    if (!url?.pathname.startsWith("/ebooks/" + id + ".")) continue;
    const type = link.getAttribute("type");
    if (
      type === "application/epub+zip" &&
      (!links.some((l) => l.type === "EPUB") ||
        url.pathname.endsWith(".epub3.images"))
    ) {
      const pos = links.findIndex((l) => l.type === "EPUB");
      links[pos < 0 ? links.length : pos] = {
        title,
        href: url.href,
        host,
        type: "EPUB",
      };
    } else if (
      type === "application/pdf" &&
      !links.some((l) => l.type === "PDF")
    )
      links.push({ title, href: url.href, host, type: "PDF" });
  }
  return { links, title, author, description, cover: cover(id, "medium") };
}
