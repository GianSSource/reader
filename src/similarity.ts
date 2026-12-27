export type Passage = {
  id: number;
  key: string;
  text: string;
  links: string[];
};
export type Match = { a: string; b: string; score: number; words: string[] };
export const stop = new Set(
  "traves para como pero este esta esto estos estas entre desde sobre hasta cuando donde otro otra otros otras tiene tienen hace hacer todos todas todo toda porque mismo misma mientras tambien puede pueden cada solo algo sido parte antes despues aqui entonces nada nunca siempre bajo quien cual estaba eran unos unas hacia mucho mas los las por del una que con sin hay sus ese esa son muy fue ser uno the and for are our but you not was has his her had have with that from this their there which they will were your these those what when into would more than about some then also".split(
    " ",
  ),
);

function vector(text: string) {
  const words =
    text
      .normalize("NFD")
      .toLowerCase()
      .replace(/\p{M}/gu, "")
      .replace(/#[\p{L}\p{N}_-]+/gu, " ")
      .match(/\p{L}{3,}/gu) ?? [];
  const freq = new Map<string, number>();
  for (const word of words)
    if (!stop.has(word)) freq.set(word, (freq.get(word) ?? 0) + 1);
  return freq;
}

// Sparse TF-IDF cosine. Only compare passages sharing informative words.
export function suggest(input: Passage[]) {
  const docs = input.map((p) => vector(p.text));
  const df = new Map<string, number>();
  for (const doc of docs)
    for (const w of doc.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const postings = new Map<string, number[]>(),
    best: Match[] = [];
  const maxBucket = Math.min(180, Math.max(20, Math.ceil(input.length * 0.35)));
  for (const [i, doc] of docs.entries()) {
    let length = 0;
    for (const [w, f] of doc) {
      const n = df.get(w)!;
      if (n > maxBucket) {
        doc.delete(w);
        continue;
      }
      const weight =
        (1 + Math.log(f)) * (1 + Math.log((1 + docs.length) / (1 + n)));
      doc.set(w, weight);
      length += weight * weight;
    }
    const sums = new Map<number, { score: number; hits: number }>();
    for (const [w, v] of doc) {
      const a = v / Math.sqrt(length);
      doc.set(w, a);
      const list = postings.get(w) ?? [];
      for (const j of list) {
        if (input[j].id === input[i].id) continue;
        const s = sums.get(j) ?? { score: 0, hits: 0 };
        s.score += a * docs[j].get(w)!;
        s.hits++;
        sums.set(j, s);
      }
      list.push(i);
      postings.set(w, list);
    }
    for (const [j, { score, hits }] of sums) {
      if (
        hits < 2 ||
        score < 0.24 ||
        input[i].links.includes(input[j].key) ||
        input[j].links.includes(input[i].key)
      )
        continue;
      if (best.length >= 30 && score <= best[29].score) continue;
      const words = [...doc.keys()]
        .filter((w) => docs[j].has(w))
        .sort(
          (x, y) =>
            doc.get(y)! * docs[j].get(y)! - doc.get(x)! * docs[j].get(x)!,
        )
        .slice(0, 5);
      best.push({
        a: input[j].key,
        b: input[i].key,
        score: Math.min(1, score),
        words,
      });
      best.sort((a, b) => b.score - a.score);
      if (best.length > 30) best.pop();
    }
  }
  return best;
}
