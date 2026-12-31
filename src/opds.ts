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
  if (xml.trimStart().startsWith("{"))
    return jsonPage(JSON.parse(xml.trimStart()), address);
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
  const search =
    children(root, "link")
      .find((el) => el.getAttribute("rel") === "search")
      ?.getAttribute("href") || undefined;
  return {
    links,
    title,
    description: "",
    author: "",
    cover: undefined,
    files,
    search,
  };
}

type Obj = Record<string, unknown>;
const object = (x: unknown): x is Obj =>
  !!x && typeof x === "object" && !Array.isArray(x);
const items = (x: unknown) =>
  Array.isArray(x) ? x.slice(0, 500).filter(object) : [];
function label(value: unknown): string {
  if (typeof value === "string") return value.trim().slice(0, 220);
  if (Array.isArray(value))
    return value.slice(0, 6).map(label).filter(Boolean).join(", ");
  if (object(value))
    return label(value.name ?? value.es ?? value.en ?? Object.values(value)[0]);
  return "";
}
function jsonPage(data: unknown, address: string) {
  if (
    !object(data) ||
    (!Array.isArray(data.publications) &&
      !Array.isArray(data.navigation) &&
      !Array.isArray(data.groups) &&
      !object(data.metadata))
  )
    throw Error("El documento no es un catálogo OPDS 2.0.");
  const title =
    label(object(data.metadata) ? data.metadata.title : "") ||
    new URL(address).hostname;
  const links: Link[] = [];
  const files = new Map<string, Link[]>();
  const seen = new Set<string>();
  const add = (l: Link) => {
    if (!seen.has(l.href) && links.length < 500) {
      seen.add(l.href);
      links.push(l);
    }
  };
  const href = (l: Obj) =>
    typeof l.href === "string" && !l.templated
      ? safe(l.href, address)
      : undefined;
  const rels = (l: Obj) => (Array.isArray(l.rel) ? l.rel : [l.rel]);
  for (const group of [data, ...items(data.groups)]) {
    for (const nav of items(group.navigation)) {
      const url = href(nav);
      if (url)
        add({
          title: label(nav.title) || new URL(url).hostname,
          href: url,
          type: "Ficha",
          host: new URL(url).hostname,
        });
    }
    const publications = Array.isArray(group.publications)
      ? items(group.publications)
      : [group];
    for (const pub of publications) {
      if (!object(pub.metadata)) continue;
      const meta = pub.metadata;
      const name = label(meta.title);
      if (!name) continue;
      const downloads: Link[] = [];
      let detail: string | undefined;
      for (const l of items(pub.links)) {
        const url = href(l);
        if (!url) continue;
        const mime = label(l.type).split(";")[0].trim().toLowerCase();
        const format = formats.get(mime);
        if (
          format &&
          rels(l).some(
            (r) =>
              typeof r === "string" &&
              /^https?:\/\/opds-spec\.org\/acquisition(\/open-access)?$/.test(
                r,
              ),
          )
        ) {
          if (!downloads.some((d) => d.href === url))
            downloads.push({
              title: name,
              type: format,
              href: url,
              host: new URL(url).hostname,
            });
        } else if (
          mime === "application/opds-publication+json" &&
          rels(l).includes("alternate")
        )
          detail = url;
      }
      const url = downloads[0]?.href || detail;
      if (!url || seen.has(url)) continue;
      if (downloads.length) files.set(url, downloads);
      add({
        title: name,
        author: label(meta.author),
        series: object(meta.belongsTo) ? label(meta.belongsTo.series) : "",
        language: label(meta.language),
        edition: [
          label(meta.publisher),
          label(meta.published).slice(0, 4),
          label(meta.identifier),
        ]
          .filter(Boolean)
          .join(" · "),
        href: url,
        host: new URL(url).hostname,
        type: "Ficha",
      });
    }
  }
  for (const l of items(data.links)) {
    const url = href(l);
    if (url && rels(l).includes("next"))
      add({
        title: "Siguiente página",
        type: "Página",
        href: url,
        host: new URL(url).hostname,
      });
  }
  const search = items(data.links).find(
    (l) =>
      rels(l).includes("search") &&
      typeof l.href === "string" &&
      l.href.includes("{"),
  );
  return {
    links,
    title,
    description: "",
    author: "",
    cover: undefined,
    files,
    search: typeof search?.href === "string" ? search.href : undefined,
  };
}

// Search only on the chosen origin. Never expand unrelated URI variables.
export function searchEndpoint(template: string, base: string, term: string) {
  const encoded = encodeURIComponent(term);
  const raw = template.replace(
    /\{([?&]?)(searchTerms|query|q)(?:,[\w]+)*\}/g,
    (_, sep, key) => (sep ? sep + key + "=" + encoded : encoded),
  );
  if (raw === template || /[{}]/.test(raw)) return;
  const url = safe(raw, base);
  if (url && new URL(url).origin === new URL(base).origin) return url;
}
