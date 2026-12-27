import { test } from "node:test";
import assert from "node:assert/strict";
import { suggest } from "./src/similarity.ts";
import { layout, sharedTags } from "./src/graphLayout.ts";
const row = (id, text, links = []) => ({ id, key: id + ":x", text, links });
test("Comparación simétrica sin etiquetas, enlaces anteriores ni términos aislados", () => {
  const a = row(1, "Océano memoria viento #mar"),
    b = row(2, "OCEANO, memoria y viento #olas");
  const [p] = suggest([a, b]);
  assert.ok(p.score > 0.99);
  assert.equal(p.words.length, 3);
  assert.deepEqual(suggest([a, row(2, "Océano #mar #memoria")]), []);
  assert.deepEqual(suggest([a, { ...b, id: 1 }]), []);
  assert.deepEqual(suggest([a, { ...b, links: [a.key] }]), []);
  assert.deepEqual(suggest([{ ...b, links: [a.key] }, a]), []);
  assert.deepEqual(
    suggest([row(1, "#mar #arte para todos"), row(2, "#arte #mar para todos")]),
    [],
  );
  assert.deepEqual(suggest([row(1, ""), row(2, "")]), []);
  assert.equal(
    suggest(
      Array.from({ length: 10 }, (_, i) => row(i, "luna estrellas cielo")),
    ).length,
    30,
  );
});
test("Una etiqueta compartida requiere dos libros y se recalcula al editar", () => {
  const rows = [
    { id: 0, note: "mar" },
    { id: 0, note: "mar" },
    { id: 1, note: "sol" },
  ];
  const tags = (s) => [s];
  assert.equal(sharedTags(rows, tags).size, 0);
  rows[2].note = "mar";
  assert.deepEqual([...sharedTags(rows, tags).get("mar")], [0, 1]);
  rows[0].note = rows[1].note = "luna";
  assert.equal(sharedTags(rows, tags).size, 0);
});
test("Con 350 libros una etiqueta usa 350 aristas y se preservan los vínculos", () => {
  const books = new Map(
    Array.from({ length: 350 }, (_, i) => [
      i,
      { title: String(i), category: "A" },
    ]),
  );
  const { points, lines } = layout(
    books,
    [{ a: 1, b: 2, count: 3 }],
    new Map([["mar", new Set(books.keys())]]),
  );
  assert.equal(points.length, 351);
  assert.equal(lines.length, 351);
  assert.equal(lines[0].count, 3);
  assert.ok(points.every((p) => Number.isFinite(p.x + p.y)));
  assert.equal(new Set(points.map((p) => p.key)).size, 351);
});

test("Autores y conceptos con nombres iguales no se confunden con etiquetas", () => {
  const books = new Map(
    [0, 1].map((id) => [id, { title: "Libro " + id, category: "Narrativa" }]),
  );
  const facets = new Map([
    ["author:mar", { kind: "author", label: "Mar", ids: new Set([0]) }],
    ["concept:mar", { kind: "concept", label: "mar", ids: new Set([0, 1]) }],
  ]);
  const { points, lines } = layout(
    books,
    [],
    new Map([["mar", new Set([0, 1])]]),
    facets,
  );
  assert.equal(new Set(points.map((p) => p.key)).size, 5);
  assert.equal(lines.length, 5);
  assert.deepEqual(
    lines.filter((e) => e.b.facet === "author").map((e) => e.a.book),
    [0],
  );
});
