import { isbn, type Info } from "./catalog";

export type Item = {
  id: number;
  title: string;
  kind: string;
  pos: number;
  total: number;
  fav: boolean;
  seconds?: number;
  notes?: number;
};
export type Details = Record<number, Info & { collections?: string[] }>;
export type Rule = {
  name: string;
  field: string;
  term: string;
  kind: string;
  state: string;
};
export type Group = { key: string; name: string; hint: string; items: Item[] };
export const fields = {
  author: "Autor",
  category: "Categoría",
  publisher: "Editorial",
  year: "Año",
  series: "Saga",
  language: "Idioma",
} as const;
export const fieldKeys = Object.keys(fields) as (keyof typeof fields)[];
export const norm = (s = "") =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim()
    .replace(/\s+/g, " ");
export const titleOf = (b: Item, d: Details) => d[b.id]?.title || b.title;
export function matches(b: Item, d: Details, r: Rule) {
  if (r.kind && r.kind !== b.kind) return false;
  if (
    (r.state === "rated" && !(Number(d[b.id]?.rating) >= 4)) ||
    (r.state === "fav" && !b.fav) ||
    (r.state === "new" && b.total) ||
    (r.state === "reading" && (!b.total || b.pos + 1 >= b.total)) ||
    (r.state === "end" && (!b.total || b.pos + 1 < b.total)) ||
    (r.state === "notes" && !b.notes)
  )
    return false;
  if (!r.term) return true;
  const data = d[b.id];
  const text =
    r.field === "title"
      ? titleOf(b, d)
      : r.field === "collection"
        ? data?.collections?.join(" ")
        : data?.[r.field as keyof typeof fields];
  return norm(text).includes(norm(r.term));
}
function groupBy(books: Item[], values: (b: Item) => string[], prefix: string) {
  const map = new Map<string, Group>();
  for (const b of books) {
    for (const name of values(b)) {
      const id = norm(name);
      if (!id) continue;
      const key = prefix + ":" + id;
      if (!map.has(key))
        map.set(key, { key, name: name.trim(), items: [], hint: "" });
      const items = map.get(key)!.items;
      if (items.at(-1) !== b) items.push(b);
    }
  }
  return [...map.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "es", { numeric: true }),
  );
}
export function families(books: Item[], d: Details, authors: boolean) {
  const groups = groupBy(
    books,
    (b) =>
      authors
        ? (d[b.id]?.author || "").split(/\s*(?:;|\|| & )\s*/)
        : [d[b.id]?.series || ""],
    authors ? "author" : "series",
  );
  const collator = new Intl.Collator("es", {
    numeric: true,
    sensitivity: "base",
  });
  for (const group of groups) {
    const items = group.items;
    items.sort((a, b) => {
      const left = d[a.id],
        right = d[b.id];
      const key = (v?: Info) => (authors ? v?.year : v?.volume);
      return (
        collator.compare(key(left) || "\uffff", key(right) || "\uffff") ||
        collator.compare(titleOf(a, d), titleOf(b, d))
      );
    });
    const tags = [
      ...new Set(items.map((b) => d[b.id]?.category).filter(Boolean)),
    ];
    group.hint = authors
      ? tags.slice(0, 2).join(" · ") || "Ficha de autor"
      : [...new Set(items.map((b) => d[b.id]?.author).filter(Boolean))].join(
          " · ",
        ) || "Saga";
  }
  return groups;
}
export type Scan = {
  groups: { id: number; path: string }[][];
  unavailable: number;
};
export function duplicates(books: Item[], d: Details, scan: Scan | null) {
  const byId = new Map(books.map((b) => [b.id, b]));
  const exact = (scan?.groups || []).map((rows, i) => {
    const items = rows.flatMap((row) => byId.get(row.id) || []);
    return {
      key: "file:" + i,
      name: items.length ? titleOf(items[0], d) : "",
      hint: "Archivo idéntico · SHA-256",
      items,
    };
  });
  const codes = groupBy(books, (b) => [isbn(d[b.id]?.isbn || "")], "isbn");
  for (const g of codes) g.hint = "Mismo ISBN · posible duplicado";
  const titles = groupBy(
    books,
    (b) => {
      const author = d[b.id]?.author?.trim();
      return author ? [titleOf(b, d) + " · " + author] : [];
    },
    "title",
  );
  for (const g of titles) g.hint = "Título y autor · revisar ediciones";
  const seen = new Set<string>();
  return [...exact, ...codes, ...titles].filter((g) => {
    const signature = g.items
      .map((b) => b.id)
      .sort()
      .join(",");
    if (g.items.length < 2 || seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}
