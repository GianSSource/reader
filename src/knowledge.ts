import { stop } from "./similarity";
export type Entry = {
  kind: string;
  id: number;
  title: string;
  author: string;
  category: string;
  summary: string;
};
export type Passage = { id: number; uid: string; quote: string; note: string };
export type Item = { id: number; text: string; uid?: string };
export type Facet = {
  label: string;
  ids: Set<number>;
  kind: "author" | "concept";
};
export const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
const ignore = new Set(
  "libro novela ensayo clasicos divulgacion veinte unos lado parte llevo sobre hace ahora vez vista capitulos capitulo volumen tomo parte pagina edicion editorial epub pdf ediciones autor autoras autores varios desconocido autoría acerca hacia segun hacer anos les mais asi mas ser son sin cada vez aun dos tres bien despues todos siempre veces gran hombre todo donde quien hoy nada bajo mundo manera aqui ahora mientras hay puede mismo desde cuyo cuya otros sus nuestros durante parece hacer encontraron algo tan tal entre nuevo nueva fin cuenta caso muy tanto hasta cuando pues los las del una con pero para ellos ellas otras esos algunas unos unas por como fuera alguna aquel primera primer tambien antes sino aunque luego solo otra cual haber tiene estan tener nunca todo hace asi sido habia book chapter press one two and from could how what more most then into our".split(
    " ",
  ),
);
function terms(s: string) {
  const result = new Map<string, { label: string; n: number }>();
  let last = "";
  for (const match of s
    .replace(/#[\p{L}\p{N}_-]+/gu, " ")
    .matchAll(/\p{L}{1,40}|[.!?;:,\n]/gu)) {
    const token = match[0].toLowerCase(),
      w = normalize(token);
    if (w.length < 4 || stop.has(w) || ignore.has(w)) {
      last = "";
      continue;
    }
    for (const label of last ? [token, last + " " + token] : [token]) {
      const k = normalize(label),
        prev = result.get(k);
      result.set(k, { label: prev?.label ?? label, n: (prev?.n ?? 0) + 1 });
    }
    last = token;
  }
  return result;
}
export function knowledge(books: Entry[], rows: Passage[]) {
  const notes = new Map<number, Passage[]>(),
    facets = new Map<string, Facet>(),
    topics = new Map<number, string[]>(),
    items: Item[] = [];
  for (const r of rows) {
    const list = notes.get(r.id) ?? [];
    list.push(r);
    notes.set(r.id, list);
  }
  const docs = books.map((b) =>
    terms(
      [
        b.summary,
        ...(notes.get(b.id) ?? []).map((r) => r.quote + "\n" + r.note),
        b.title,
        b.category,
      ].join("\n"),
    ),
  );
  const df = new Map<string, number>();
  for (const doc of docs)
    for (const w of doc.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  function add(label: string, id: number, kind: Facet["kind"]) {
    const key = kind + ":" + normalize(label);
    const f = facets.get(key) ?? { label, kind, ids: new Set<number>() };
    f.ids.add(id);
    facets.set(key, f);
  }
  books.forEach((b, i) => {
    const score = (k: string, n: number) => {
      const count = df.get(k)!;
      const phrase = k.includes(" ");
      return (
        (1 + Math.log(n)) *
        (1 + Math.log((1 + books.length) / (1 + count))) *
        (count > 1 ? 1.65 : 1) *
        (phrase ? (n > 1 || count > 1 ? 1.55 : 1.04) : 1)
      );
    };
    const ranked = [...docs[i]]
      .map(([k, v]) => ({ ...v, k, score: score(k, v.n) }))
      .sort((a, b) => b.score - a.score || b.n - a.n);
    const chosen: string[] = [];
    for (const { label, k } of ranked) {
      if (
        chosen.some((t) =>
          normalize(t)
            .split(" ")
            .some((w) => k.split(" ").includes(w)),
        )
      )
        continue;
      chosen.push(label);
      add(label, b.id, "concept");
      if (chosen.length === 5) break;
    }
    topics.set(b.id, chosen);
    for (const name of b.author.split(/\s*(?:;|\||\n|\s&\s)\s*/)) {
      const author = name.trim().replace(/\s+/g, " ");
      if (
        author &&
        !/^(autor desconocido|desconocido|unknown|varios|sin autor|an[oó]nimo|n\/a)$/i.test(
          author,
        )
      )
        add(author, b.id, "author");
    }
    append(
      b.id,
      [b.title, b.author, b.category, b.summary].filter(Boolean).join(". "),
    );
    for (const r of notes.get(b.id) ?? [])
      append(r.id, [r.note, r.quote].filter(Boolean).join("\n"), r.uid);
  });
  function append(id: number, s: string, uid?: string) {
    let text = s.replace(/\s+/g, " ").trim();
    while (text) {
      let end = text.length > 310 ? text.lastIndexOf(" ", 310) : text.length;
      if (end < 160 && text.length > 310) end = 310;
      items.push({ id, uid, text: text.slice(0, end) });
      if (end >= text.length) break;
      text = text.slice(end - 32).trimStart();
    }
  }
  return { facets, topics, items };
}
export type Hit = Item & { score: number };
export function rank(
  items: Item[],
  vectors: Float32Array[],
  query?: Float32Array,
  seed?: number | "notes",
) {
  const basis = query ?? new Float32Array(vectors[0]?.length ?? 0);
  // Build one interest vector per annotated book. Omit its own notes when scoring its catalog entry.
  const profiles = new Map<number, Float32Array>();
  if (seed === "notes") {
    for (const [i, r] of items.entries()) {
      if (!r.uid) continue;
      const v = profiles.get(r.id) ?? new Float32Array(basis.length);
      for (let j = 0; j < v.length; j++) v[j] += vectors[i][j];
      profiles.set(r.id, v);
    }
    for (const v of profiles.values()) {
      const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
      for (let j = 0; j < v.length; j++) {
        v[j] /= norm;
        basis[j] += v[j];
      }
    }
  } else if (!query) {
    let n = 0;
    for (const [i, r] of items.entries())
      if (r.id === seed) {
        const weight = r.uid ? 1 : 0.65;
        for (let j = 0; j < basis.length; j++)
          basis[j] += weight * vectors[i][j];
        n++;
      }
    if (!n) return [];
    const length = Math.sqrt(basis.reduce((v, x) => v + x * x, 0)) || 1;
    for (let j = 0; j < basis.length; j++) basis[j] /= length;
  }
  const top = new Map<string, Hit>();
  for (const [i, item] of items.entries()) {
    if (item.id === seed) continue;
    let score = 0;
    if (seed === "notes") {
      if (item.uid) continue;
      const own = profiles.get(item.id);
      if (own && profiles.size === 1) continue;
      let norm = 0;
      for (let j = 0; j < basis.length; j++) {
        const value = basis[j] - (own?.[j] ?? 0);
        score += vectors[i][j] * value;
        norm += value * value;
      }
      score /= Math.sqrt(norm) || 1;
    } else score = vectors[i].reduce((v, x, j) => v + x * basis[j], 0);
    const key = String(item.id) + (query ? ":" + (item.uid ?? "") : "");
    if (score > (top.get(key)?.score ?? (query ? 0.21 : 0.17)))
      top.set(key, { ...item, score });
  }
  return [...top.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, query ? 40 : 12);
}
