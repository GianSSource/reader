import { invoke } from "@tauri-apps/api/core";
import { requestWeb } from "./downloads.svelte";
import { webLinks, type Link } from "./webLinks";
import { opdsPage, searchEndpoint } from "./opds";
import { gutenbergSearch, gutenbergPage } from "./gutenberg";

export const primary = ["Lectulandia", "Gutenberg"];
export type Match = {
  hit: Link;
  source: string;
  address: string;
  files?: Link[];
};
type Batch = {
  source: string;
  slot: number;
  status: string;
  running: boolean;
  matches: Match[];
};
type Wish = Pick<Link, "title" | "author" | "edition" | "language">;
const key = "yachay.discovery.v1";
function clean(v: string) {
  return v
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
function identity(w: Wish) {
  return JSON.stringify([
    w.title,
    w.author || "",
    w.language || "",
    w.edition || "",
  ]);
}
export class Hub {
  active = $state(false);
  showList = $state(false);
  favorites = $state<string[]>([]);
  selected = $state([...primary]);
  wishes = $state<Wish[]>([]);
  error = $state("");
  term = $state("");
  batches = $state<Batch[]>([]);
  busy = $derived(this.batches.some((b) => b.running));
  groups = $derived.by(() => {
    const groups = new Map<string, Match[]>();
    const rows = Math.max(0, ...this.batches.map((b) => b.matches.length));
    for (let i = 0; i < rows; i++)
      for (const b of this.batches) {
        const match = b.matches[i];
        if (!match) continue;
        const h = match.hit;
        const id = JSON.stringify([
          clean(h.title),
          h.author ? clean(h.author) : h.href,
          h.language || "",
        ]);
        const list = groups.get(id) || [];
        list.push(match);
        groups.set(id, list);
      }
    return [...groups.values()];
  });
  constructor() {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "{}");
      if (Array.isArray(data.favorites))
        this.favorites = data.favorites.filter(
          (f: unknown) => typeof f === "string",
        );
      if (Array.isArray(data.wishes))
        this.wishes = data.wishes.filter(
          (w: Wish) =>
            typeof w?.title === "string" &&
            [w.author, w.language, w.edition].every(
              (v) => v == null || typeof v === "string",
            ),
        );
    } catch {
      this.error = "No se pudieron recuperar los guardados.";
    }
  }
  private save() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ favorites: this.favorites, wishes: this.wishes }),
      );
      this.error = "";
    } catch {
      this.error = "No se pudieron guardar los cambios en este perfil.";
    }
  }
  star(source: string) {
    this.favorites = this.favorites.includes(source)
      ? this.favorites.filter((f) => f !== source)
      : [...this.favorites, source];
    this.save();
  }
  has(w: Wish) {
    return this.wishes.some((x) => identity(x) === identity(w));
  }
  wish({ title, author, language, edition }: Wish) {
    const w = { title, author, language, edition };
    this.wishes = this.has(w)
      ? this.wishes.filter((x) => identity(x) !== identity(w))
      : [w, ...this.wishes];
    this.save();
  }
  async cancel(b: Batch) {
    if (!b.running) return;
    b.running = false;
    b.status = "Cancelada";
    try {
      await invoke("web_cancel", { catalog: true, slot: b.slot });
    } catch {
      this.error = "No se pudo detener la consulta.";
    }
  }
  async run(term: string) {
    if (this.busy || !this.selected.length || !term.trim()) return;
    this.showList = false;
    this.term = term.trim();
    this.error = "";
    this.batches = this.selected.slice(0, 4).map((source, i) => ({
      source,
      slot: i + 1,
      running: true,
      status: "Buscando…",
      matches: [],
    }));
    await Promise.all(this.batches.map((b) => this.query(b, this.term)));
  }
  private async query(b: Batch, term: string) {
    const get = async (url: string) => {
      const r = await requestWeb(url, "", () => {}, true, b.slot);
      if (!("html" in r) || !b.running) throw Error();
      return r;
    };
    try {
      const guten = b.source === "Gutenberg",
        lect = b.source === "Lectulandia";
      let r = await get(
        guten
          ? gutenbergSearch(term)
          : lect
            ? "https://ww3.lectulandia.com/?s=" + encodeURIComponent(term)
            : b.source,
      );
      let local = false;
      const parse = () =>
        guten
          ? gutenbergPage(r.html, r.url, term)
          : lect
            ? webLinks(r.html, r.url, term)
            : opdsPage(r.html, r.url);
      let page = parse();
      if (!guten && !lect) {
        const endpoint =
          "search" in page && typeof page.search === "string"
            ? searchEndpoint(page.search, b.source, term)
            : undefined;
        if (endpoint) {
          r = await get(endpoint);
          page = parse();
        } else local = true;
      }
      const files =
        "files" in page && page.files instanceof Map ? page.files : undefined;
      const terms = clean(term).split(" ");
      b.matches = page.links
        .filter(
          (h) =>
            h.type === "Ficha" &&
            (!local ||
              terms.every((t) =>
                clean(h.title + " " + (h.author || "")).includes(t),
              )),
        )
        .map((hit) => ({
          hit,
          source: b.source,
          address: r.url,
          files: files?.get(hit.href),
        }));
      b.status =
        String(b.matches.length) +
        (local ? " · solo esta página" : " resultados");
    } catch {
      if (b.running) b.status = "No disponible";
    } finally {
      b.running = false;
    }
  }
}
