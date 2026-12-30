export type Link = { href: string; host: string; type: string; title: string };
const clean = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 180);
export function webLinks(html: string, address: string, label: string) {
  // Never mount remote markup. Template content remains inert, including images.
  const template = document.createElement("template");
  template.innerHTML = html;
  const doc = template.content;
  const base = new URL(address);
  const site = base.hostname === "ww3.lectulandia.com";
  const title = clean(
    doc.querySelector("h1:not(.site-title)")?.textContent ||
      doc.querySelector("title")?.textContent ||
      label,
  );
  const links = new Map<string, Link>();
  for (const a of doc.querySelectorAll<HTMLAnchorElement>("a[href]")) {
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
    links.set(u.href, {
      href: u.href,
      host: u.hostname,
      type,
      title: name || label,
    });
  }
  const list = [...links.values()];
  if (site && base.pathname.startsWith("/book/")) {
    const formats = list.filter((l) => l.type !== "Ficha" && l.type !== "Página");
    return { title, links: formats };
  }
  return { title, links: list };
}
