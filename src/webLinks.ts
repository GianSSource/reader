export type Link = {
  edition?: string;
  series?: string;
  language?: string;
  author?: string;
  cover?: string;
  href: string;
  host: string;
  type: string;
  title: string;
};
const clean = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 180);
export function webLinks(html: string, address: string, label: string) {
  // Never mount remote markup. Template content remains inert, including images.
  const template = document.createElement("template");
  template.innerHTML = html;
  const doc = template.content;
  const base = new URL(address);
  const site = base.hostname === "ww3.lectulandia.com";
  const detail = site && /^\/book\/[^/]+\/?$/.test(base.pathname);
  function coverOf(node: Element | null) {
    const path = node?.getAttribute("src");
    if (
      !path ||
      !/^https:\/\/assets\.lectulandia\.com\/b\/[^?#]+\.(jpg|png|webp)$/i.test(
        path,
      )
    )
      return;
    return path;
  }
  const metadata = detail
    ? {
        series: clean(
          doc.querySelector('#serie a, a[href*="/serie/"]')?.textContent || "",
        ),
        author: clean(doc.querySelector("#autor a")?.textContent || ""),
        cover: coverOf(doc.querySelector("#cover img")),
        description: doc
          .querySelector("#sinopsis")
          ?.textContent?.replace(/\s+/g, " ")
          .trim()
          .slice(0, 2400),
      }
    : {};
  const title = clean(
    (detail && doc.querySelector("#book h1")?.textContent) ||
      doc.querySelector("h1:not(.site-title)")?.textContent ||
      doc.querySelector("title")?.textContent ||
      label,
  );
  const links = new Map<string, Link>();
  const root = detail ? doc.querySelector("#downloadContainer") || doc : doc;
  for (const a of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (links.size >= 80) break;
    const raw = a.getAttribute("href")?.trim();
    if (!raw || raw.startsWith("#")) continue;
    let u: URL;
    try {
      u = new URL(raw, base);
    } catch {
      continue;
    }
    u.hash = "";
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      u.href === base.href ||
      links.has(u.href)
    )
      continue;
    const book =
      site &&
      u.origin === base.origin &&
      /^\/book\/[^/]+\/?$/.test(u.pathname) &&
      a.classList.contains("title");
    const button = a.querySelector("input")?.value || "";
    const text = clean(a.textContent || "") || clean(a.title) || clean(button);
    const match =
      u.pathname.match(/\.(epub|pdf|cbz|cbr|cb7|cbt)$/i) ||
      text.match(/\b(epub|pdf|cbz|cbr|cb7|cbt)\b/i);
    const page =
      site && u.origin === base.origin && a.matches(".next,.page-numbers");
    if (
      !match &&
      !book &&
      !page &&
      !a.hasAttribute("download") &&
      !/^(descargar|download)\b/i.test(text)
    )
      continue;
    if (/\.(exe|msi|cmd|bat|js|ps1|apk)$/i.test(u.pathname)) continue;
    const type = book
      ? "Ficha"
      : page
        ? "Página"
        : match?.[1].toUpperCase() || "Descarga";
    const name =
      book || page
        ? text
        : !text ||
            /^(epub|pdf|cbz|cbr|cb7|cbt|descargar|download)( gratis)?$/i.test(
              text,
            )
          ? title
          : text;
    const card = book ? a.closest("article") : null;
    links.set(u.href, {
      author: clean(
        card?.querySelector('a[href^="/autor/"]')?.textContent || "",
      ),
      cover: coverOf(card?.querySelector("img.cover") || null),
      href: u.href,
      host: u.hostname,
      type,
      title: name || label,
    });
  }
  const list = [...links.values()];
  if (detail) {
    const formats = list.filter(
      (l) => l.type !== "Ficha" && l.type !== "Página",
    );
    return { title, ...metadata, links: formats };
  }
  return { title, ...metadata, links: list };
}
