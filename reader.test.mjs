import { build } from "vite";
import { chromium } from "playwright-core";
import { strToU8, zipSync } from "fflate";
import assert from "node:assert/strict";

// Bundle the same TS modules used by the desktop app. No Tauri profile needed.
async function bundle(entry, name) {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: "error",
    build: {
      write: false,
      lib: { entry, formats: ["iife"], name },
      minify: false,
    },
  });
  return (Array.isArray(result) ? result[0] : result).output.find(
    (file) => file.type === "chunk" && file.isEntry,
  ).code;
}
const predictor = await bundle("src/turnPredictor.ts", "Turns");
const scans = await bundle("src/pages.ts", "Scans");
const reader = await bundle("src/epub.ts", "Books");
const files = {
  "META-INF/container.xml": strToU8(
    '<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>',
  ),
  "book.opf": strToU8(
    "<package><manifest>" +
      Array.from(
        { length: 5 },
        (_, i) => '<item id="c' + i + '" href="' + i + '.xhtml"/>',
      ).join("") +
      "</manifest><spine>" +
      Array.from({ length: 5 }, (_, i) => '<itemref idref="c' + i + '"/>').join(
        "",
      ) +
      "</spine></package>",
  ),
};
for (let i = 0; i < 5; i++) {
  files[i + ".xhtml"] = strToU8(
    '<html><body><h1 id="head" onclick="alert(1)">Capítulo ' +
      i +
      "</h1><p>Lectura de prueba</p></body></html>",
  );
  files["gap" + i] = [new Uint8Array(512 * 1024), { level: 0 }];
}
const archive = zipSync(files);
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: predictor });
  await page.addScriptTag({ content: reader });
  await page.addScriptTag({content:scans});
  const cache = await page.evaluate(async () => {
    const buffer = new Scans.PageBuffer();
    let renders = 0;
    const pdf = {
      numPages: 40,
      async getPage() {
        return {
          getViewport: ({scale})=>({width:512*scale,height:512*scale,scale}),
          render: ()=>{renders++;return {promise:Promise.resolve()}},
          getTextContent: async()=>({items:[]}),
          cleanup: ()=>{},
        };
      },
    };
    const load=async (i,width=512)=>buffer.render(pdf,i,width,width,1);
    for(let i=0;i<=6;i++) await load(i);
    const before=renders;
    await load(2);
    const after=renders;
    buffer.trimNeighbors();
    await load(4);
    const trimmed=renders;
    await load(4,1024);
    for(let i=5;i<=10;i++) await load(i,1024);
    const large=renders;
    await load(4,1024);
    buffer.reset();
    return {reused:before===after,trimmed:trimmed>after,limited:renders>large};
  });
  assert.deepEqual(cache,{reused:true,trimmed:true,limited:true});
  console.log("OK caché PDF por tamaño, reuso y liberación");
  const result = await page.evaluate(() => {
    function sequence(positions, stride = 1, ms = 1000) {
      const turns = new Turns.TurnPredictor();
      return positions.map(
        (pos, i) => turns.observe(pos, stride, i * ms)?.next ?? null,
      );
    }
    return [
      sequence([0, 1, 2, 3, 2, 1, 15, 16, 17]),
      sequence([0, 2, 4], 2),
      sequence([3, 4, 5], 1, 75),
    ];
  });
  assert.deepEqual(result, [
    [null, null, 3, 4, null, 0, null, null, 18],
    [null, null, 6],
    [null, null, null],
  ]);
  const calls = [];
  let fail = false;
  await page.exposeFunction("request", (cmd, args) => {
    assert.equal(cmd, "book_range");
    assert.equal(args.id, 7);
    if (args.version === null) return { length: archive.length, version: "v1" };
    assert.equal(args.version, "v1");
    assert(
      args.begin >= 0 &&
        args.end <= archive.length &&
        args.end > args.begin &&
        args.end - args.begin <= 131072,
    );
    calls.push([args.begin, args.end]);
    if (fail) throw Error("Desconexión simulada");
    return Buffer.from(archive.subarray(args.begin, args.end)).toString(
      "base64",
    );
  });
  await page.evaluate(async () => {
    window.__TAURI_INTERNALS__ = {
      invoke: async (cmd, args) => {
        const data = await window.request(cmd, args);
        return typeof data === "string"
          ? Uint8Array.from(atob(data), (x) => x.charCodeAt(0)).buffer
          : data;
      },
    };
    window.testBook = await Books.epub(7);
    await testBook.contents();
    window.showChapter = async (index) => {
      const el = document.createElement("div");
      await testBook.render(index, el);
      return el.querySelector("h1").textContent;
    };
  });
  const read = (i) => page.evaluate((i) => showChapter(i), i);
  assert.equal(await read(0), "Capítulo 0");
  const total = calls.reduce((n, [a, b]) => n + b - a, 0);
  assert(total < archive.length / 4);
  const initial = calls.length;
  await read(0);
  assert.equal(calls.length, initial);
  fail = true;
  await assert.rejects(read(1), /Desconexión simulada/);
  fail = false;
  assert.equal(await read(1), "Capítulo 1");
  await read(2);
  const before = calls.length;
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) {
      testBook.predict(i);
      await new Promise((r) => setTimeout(r, 240));
    }
  });
  await page.waitForTimeout(150);
  assert.equal(calls.length, before + 1);
  assert.equal(await read(3), "Capítulo 3");
  assert.equal(calls.length, before + 1);
  await page.evaluate(() => {
    testBook.predict(3);
    window.dispatchEvent(new Event("yachay-minimized"));
  });
  await page.waitForTimeout(500);
  assert.equal(calls.length, before + 1);
  await page.evaluate(() => {
    testBook.trim();
    window.dispatchEvent(new Event("yachay-restored"));
  });
  assert.equal(await read(3), "Capítulo 3");
  assert(
    calls.length > before + 1,
    "El recorte debe soltar recursos y bloques ZIP",
  );
  const checked = await page.evaluate(async () => {
    const root = document.createElement("div");
    await testBook.render(3, root);
    const totals = testBook.times(3, root);
    await testBook.render(1, root);
    const updated = testBook.times(1, root);
    return [
      root.firstElementChild.dataset.anchor,
      root.querySelector("[onclick]") === null,
      totals[4] - totals[3],
      testBook.times(3, root) === updated,
    ];
  });
  assert.deepEqual(checked, ["head", true, 5, true]);
  console.log(
    "OK rangos EPUB",
    total,
    "de",
    archive.length,
    "bytes, caché, desconexión, reintento, predicción y pausa",
  );
} finally {
  await browser.close();
}
