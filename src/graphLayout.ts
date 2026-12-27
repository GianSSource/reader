export type BookData = { title: string; category: string };
export type Edge = { a: number; b: number; count: number };
export type Point = {
  key: string;
  name: string;
  x: number;
  y: number;
  category: string;
  book?: number;
  tag?: string;
  facet?: "author" | "concept";
};
export type Line = { a: Point; b: Point; count: number; auto: boolean };

export function sharedTags(
  rows: { id: number; note: string }[],
  tags: (s: string) => string[],
) {
  const map = new Map<string, Set<number>>();
  for (const r of rows)
    for (const t of tags(r.note)) {
      const set = map.get(t) ?? new Set<number>();
      set.add(r.id);
      map.set(t, set);
    }
  for (const [t, set] of map) if (set.size < 2) map.delete(t);
  return map;
}

// One hub per shared tag avoids a quadratic number of edges for popular tags.
export function layout(
  books: Map<number, BookData>,
  edges: Edge[],
  groups: Map<string, Set<number>>,
  facets = new Map<
    string,
    { kind: "author" | "concept"; label: string; ids: Set<number> }
  >(),
) {
  const points: Point[] = [],
    lines: Line[] = [],
    byId = new Map<number, Point>();
  for (const [book, b] of books) {
    const p = {
      key: "b" + book,
      name: b.title,
      category: b.category,
      book,
      x: 0,
      y: 0,
    };
    points.push(p);
    byId.set(book, p);
  }
  for (const e of edges) {
    const a = byId.get(e.a),
      b = byId.get(e.b);
    if (a && b) lines.push({ a, b, count: e.count, auto: false });
  }
  for (const [tag, ids] of groups) {
    const p = {
      key: "#" + tag,
      name: "#" + tag,
      tag,
      category: "",
      x: 0,
      y: 0,
    };
    points.push(p);
    for (const id of ids) {
      const a = byId.get(id);
      if (a) lines.push({ a, b: p, count: 1, auto: true });
    }
  }
  for (const [key, f] of facets) {
    const p: Point = {
      key,
      name: f.label,
      facet: f.kind,
      x: 0,
      y: 0,
      category: "",
    };
    points.push(p);
    for (const id of f.ids) {
      const a = byId.get(id);
      if (a) lines.push({ a, b: p, count: 1, auto: true });
    }
  }
  // Start on a golden-angle spiral. Relax springs, then separate labels in nearby cells.
  points.forEach((p, i) => {
    const a = i * 2.39996,
      r = Math.sqrt(i) * 144;
    p.x = r * Math.cos(a);
    p.y = r * Math.sin(a) * 0.68;
  });
  for (let step = 0; step < 64; step++) {
    const heat = Math.max(0, 1 - step / 50);
    if (heat)
      for (const { a, b } of lines) {
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy) || 1;
        const k = (0.14 * heat * (d - 190)) / d;
        a.x += dx * k;
        a.y += dy * k;
        b.x -= dx * k;
        b.y -= dy * k;
      }
    const cells = new Map<string, Point[]>();
    for (const p of points) {
      const x = Math.floor(p.x / 165),
        y = Math.floor(p.y / 102);
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++)
          for (const q of cells.get(i + ":" + j) ?? []) {
            const dx = (p.x - q.x) / 165,
              dy = (p.y - q.y) / 102;
            const d = Math.max(0.001, Math.max(Math.abs(dx), Math.abs(dy)));
            if (d >= 1) continue;
            const push = (0.5 * (1 - d)) / d;
            const px = dx * 165 * push,
              py = dy * 102 * push;
            p.x += px;
            p.y += py;
            q.x -= px;
            q.y -= py;
          }
      const key = x + ":" + y,
        bucket = cells.get(key) ?? [];
      bucket.push(p);
      cells.set(key, bucket);
    }
  }
  return { points, lines };
}
