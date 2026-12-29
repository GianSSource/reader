import { norm, type Item, type Details } from "./smart";
export type Activity = [number, string, number][];
export const stamp = (d: Date) => d.toLocaleDateString("sv-SE");
export function calendar(rows: Activity, now = new Date()) {
  const date = (i: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
  const today = stamp(now),
    month = today.slice(0, 7),
    year = today.slice(0, 4);
  const days = new Map<string, number>();
  let monthly = 0,
    annual = 0,
    active = 0,
    best = 0,
    run = 0,
    prev = "";
  for (const [, day, t] of rows) {
    if (t <= 0 || day > today) continue;
    days.set(day, (days.get(day) || 0) + t);
    if (day.startsWith(month)) monthly += t;
    if (day.startsWith(year)) annual += t;
  }
  for (const day of [...days.keys()].sort()) {
    if (day.startsWith(month)) active++;
    const last = new Date(day + "T12:00:00");
    last.setDate(last.getDate() - 1);
    run = stamp(last) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  const streak = prev === today || prev === stamp(date(-1)) ? run : 0;
  const offset = 175 + ((now.getDay() + 6) % 7);
  const cells = Array.from({ length: offset + 1 }, (_, i) => {
    const d = date(i - offset);
    return {
      month: i % 7 === 0 && d.getDate() <= 7 ? d.toLocaleDateString("es", {month:"short"}) : "",
      label: d.toLocaleDateString("es", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      time: days.get(stamp(d)) || 0,
    };
  });
  return {
    today: days.get(today) || 0,
    monthly,
    annual,
    active,
    best,
    streak,
    cells,
  };
}
export function related(books: Item[], info: Details, source?: Item) {
  const weights = new Map<string, number>();
  const tags = (b: Item) =>
    [info[b.id]?.series, info[b.id]?.author, info[b.id]?.category].map(
      (s, i) => (s ? i + ":" + norm(s) : ""),
    );
  for (const b of source ? [source] : books) {
    const score = source
      ? 1
      : (b.fav ? 3 : 0) +
        (b.total ? 1 : 0) +
        (Number(info[b.id]?.rating || 0) >= 4 ? 4 : 0);
    if (!score) continue;
    tags(b).forEach((key, i) => {
      if (key) weights.set(key, (weights.get(key) || 0) + score * [6, 3, 1][i]);
    });
  }
  return books
    .filter((b) => (source ? b.id !== source.id : !b.total))
    .map((b) => ({
      b,
      n: tags(b).reduce((n, k) => n + (weights.get(k) || 0), 0),
    }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 5)
    .map((x) => x.b);
}
export function breakdown(
  books: Item[],
  info: Details,
  key: "author" | "category",
) {
  const totals = new Map<string, number>();
  for (const b of books) {
    const label = info[b.id]?.[key]?.trim() || "Sin datos";
    if (b.seconds) totals.set(label, (totals.get(label) || 0) + b.seconds);
  }
  return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 4);
}
