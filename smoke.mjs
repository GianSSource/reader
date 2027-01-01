import { chromium } from "playwright-core";
import { preview } from "vite";
import { zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";
const epub = zipSync(
  Object.fromEntries(
    Object.entries({
      "META-INF/container.xml":
        '<container><rootfiles><rootfile full-path="Book/a.opf"/></rootfiles></container>',
      "Book/a.opf":
        '<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>El faro</dc:title><dc:creator>Ana Luna</dc:creator><dc:identifier>urn:isbn:9780306406157</dc:identifier><dc:publisher>Ediciones Faro</dc:publisher><dc:date>2022-01-01</dc:date><dc:description>Historia de un faro</dc:description><meta name="calibre:series" content="Mar"/><meta name="calibre:series_index" content="2"/></metadata><manifest><item id="nav" properties="nav" href="nav.xhtml"/><item id="cover" properties="cover-image" href="cover.png"/><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
      "Book/nav.xhtml":
        '<html><body><nav><a href="a.xhtml">Inicio</a><a href="b.xhtml">Destino</a></nav></body></html>',
      "Book/cover.png": Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
      "Book/a.xhtml":
        '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Primero</p><p>Hello world</p>' +
        "<p>Una historia para probar el paso de las páginas.</p>".repeat(110) +
        "<script>window.unsafe=true</script></body></html>",
      "Book/b.xhtml": "<html><body><p>Segundo</p></body></html>",
    }).map(([k, v]) => [k, typeof v === "string" ? strToU8(v) : v]),
  ),
);
let pdf = "%PDF-1.4\n",
  xref = "xref\n0 8\n0000000000 65535 f \n";
for (const [i, v] of [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Count 3 /Kids [3 0 R 6 0 R 7 0 R] >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
  "<< /Length 42 >>\nstream\nBT /F1 16 Tf 20 300 Td (Hola Folio) Tj ET\nendstream",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
].entries()) {
  xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
  pdf += i + 1 + " 0 obj\n" + v + "\nendobj\n";
}
pdf +=
  xref +
  "trailer\n<< /Root 1 0 R /Size 8 >>\nstartxref\n" +
  pdf.length +
  "\n%%EOF";
import { createReadStream, statSync, existsSync } from "node:fs";
const runtime="models/runtime/ort.wasm";
const optional = file => !process.env.YACHAY_BASE && existsSync(runtime) && existsSync("models/Xenova/"+file);
const server = await preview({
  preview: { host: "127.0.0.1" },
  plugins: [
    {
      name: "folio-test",
      configurePreviewServer(server) {
        server.middlewares.use("/testmodel", (req, res) => {
          const url = req.url.slice(1);
          if(url==="runtime"){createReadStream(runtime).pipe(res);return}
          if (
            !/^(semantic\/)?((tokenizer|tokenizer_config|config|generation_config)\.json|onnx\/(model|encoder_model|decoder_model_merged)_quantized\.onnx)$/.test(
              url,
            )
          ) {
            res.statusCode = 404;
            res.end();
            return;
          }
          const file =
            "models/Xenova/" +
            (url.startsWith("semantic/")
              ? "paraphrase-multilingual-MiniLM-L12-v2/" + url.slice(9)
              : "opus-mt-en-es/" + url);
          console.log("Modelo de prueba", file);
          res.setHeader("Content-Length", statSync(file).size);
          res.setHeader("Content-Type", "application/octet-stream");
          createReadStream(file).pipe(res);
        });
      },
    },
  ],
});
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  page.on("crash", () => console.log("Fallo del proceso de prueba"));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 250));
  });
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => console.error(e));
  await page.addInitScript(
    ([a, b]) => {
      localStorage["folio.welcome.1"]="seen";
      sessionStorage.folioStart="library";
      if(!sessionStorage.recovered){localStorage.folioColors="{";localStorage.readerKeys="{";}
      const books = ["epub", "pdf"].map((kind, i) => ({
        id: i,
        title: kind,
        kind,
        pos: 0,
        seconds: i ? 0 : 128,
        total: i ? 0 : 2,
        fav: false,
      }));
      // Place the PDF trailer far from its pages without serializing large fixtures.
      const original=new TextDecoder().decode(new Uint8Array(b));
      const pad=2*1024*1024;
      const offset=original.indexOf("xref\n");
      const stream="8 0 obj\n<< /Length "+pad+" >>\nstream\n"+" ".repeat(pad)+"\nendstream\nendobj\n";
      const table=original.slice(offset)
        .replace("0 8\n","0 9\n")
        .replace("/Size 8","/Size 9")
        .replace("trailer",String(offset).padStart(10,"0")+" 00000 n \ntrailer")
        .replace(/startxref\n\d+/,"startxref\n"+(offset+stream.length));
      const ranged=new TextEncoder().encode(original.slice(0,offset)+stream+table);
      window.rangeBytes=0;
      const notes = new Map();
      const demo = {};
      if (sessionStorage.graphDemo) {
        books.length = 0;
        const fixture = [
          [
            "La isla del tesoro",
            "Novela",
            "El viento nos llevó al puerto. #mar",
            [1],
          ],
          [
            "Veinte mil leguas",
            "Novela",
            "El arrecife se extendía bajo el océano. #mar #ciencia",
            [2],
          ],
          [
            "Cosmos",
            "Divulgación",
            "Las estrellas guían el viaje a través del tiempo. #ciencia",
            [6],
          ],
          [
            "El universo en una cáscara",
            "Divulgación",
            "Un viaje a través del tiempo y las estrellas. #ciencia",
            [],
          ],
          ["Odisea", "Clásicos", "La travesía del regreso. #mar #viajes", [0]],
          [
            "Viaje a Italia",
            "Ensayo",
            "Un paisaje visto desde el camino. #viajes",
            [6],
          ],
          ["Meditaciones", "Clásicos", "La mirada interior. #memoria", []],
          [
            "El tiempo recobrado",
            "Novela",
            "El recuerdo y la mirada. #memoria",
            [4],
          ],
          [
            "Las ciudades invisibles",
            "Novela",
            "Un mapa de ciudades. #viajes",
            [],
          ],
        ];
        fixture.forEach(([title, category, note, links], id) => {
          books.push({
            title,
            id,
            kind: "epub",
            pos: 0,
            total: 2,
            seconds: 0,
            fav: false,
          });
          demo[id] = JSON.stringify({
            title,
            category,
            indexed8: true,
            author: [
              "R. L. Stevenson",
              "Julio Verne",
              "Carl Sagan",
              "Stephen Hawking",
              "Homero",
              "J. W. Goethe",
              "Marco Aurelio",
              "Marcel Proust",
              "Italo Calvino",
            ][id],
            summary: [
              "Una expedición de piratas por una isla en busca de riquezas escondidas.",
              "Una aventura submarina entre ballenas y corales en las profundidades del océano.",
              "El origen de las galaxias y la historia de la astronomía.",
              "La física del espacio, el tiempo y las estrellas.",
              "Una travesía épica para volver a casa.",
              "Recuerdos de un viajero en Roma y Nápoles.",
              "La filosofía estoica y la serenidad.",
              "La memoria y el paso del tiempo.",
              "La imaginación y la arquitectura de las ciudades.",
            ][id],
          });
          notes.set(id, {
            p: JSON.stringify({
              uid: "p",
              note,
              quote: "",
              pos: 0,
              start: 0,
              scroll: 0,
              color: 0,
              links: links.map((j) => j + ":p"),
            }),
          });
        });
      }
      const shelves = ["Literatura", "Arte moderno", "Ensayos"];
      localStorage.folioSidebar ??= "expanded";
      window.__TAURI_INTERNALS__ = {
        transformCallback: () => 1,
        unregisterCallback: () => {},
        invoke: async (cmd, args) => {
          if (cmd === "open_library") {
            if (!window.queries)
              await new Promise((resolve) => setTimeout(resolve, 850));
            (window.queries ||= []).push(args);
            if (args.isbn)
              return {
                "ISBN:9780306406157": {
                  title: "Prueba OL",
                  authors: [{ name: "A. Mar" }],
                  publish_date: "1999",
                  cover: {
                    large: "https://covers.openlibrary.org/b/id/123-L.jpg",
                  },
                },
              };
            return {
              docs: [
                {
                  title: "El faro",
                  author_name: ["Ana Luna"],
                  first_publish_year: 1998,
                },
              ],
            };
          }
          if (cmd === "open_cover") {
            const c = document.createElement("canvas");
            c.width = c.height = 8;
            return Uint8Array.from(
              atob(c.toDataURL("image/jpeg").split(",")[1]),
              (s) => s.charCodeAt(0),
            ).buffer;
          }
          if (cmd === "preferences")
            return {
              name: "Principal",
              profiles: ["Principal", "Viajes"],
              folders: [],
              sync: "",
              portable: false,
            };
          if (cmd === "choose_profile") {
            window.profileRequest = args;
            return false;
          }
          if (cmd === "square_frame") return !!window.mockMaximized;
          if (cmd === "window_action") {
            if (args.op === "maximize") {
              window.mockMaximized = !window.mockMaximized;
              window.dispatchEvent(new Event("resize"));
            }
            window.lastWindowAction = args.op;
            return;
          }
          if (cmd === "activity")
            return [[0, new Date().toLocaleDateString("sv-SE"), 128]];
          if (cmd === "backup") return "Copia.sqlite";
          if (cmd === "speech") {
            window.lastSpeech = args;
            return ["Sabina", "Zira"];
          }
          if (cmd === "shelves") return [...shelves];
          if (cmd === "create_shelf") {
            shelves.push(args.name);
            return;
          }
          if (cmd === "import_books") {
            window.lastImport = args.folder;
            if (!args.folder) return null;
            args.progress.onmessage({
              phase: "Buscando libros",
              done: 2,
              total: 0,
              file: "Ejemplos",
            });
            await new Promise((r) => setTimeout(r, 350));
            args.progress.onmessage({
              phase: "Comprobando duplicados",
              done: 1,
              total: 2,
              file: "El faro.epub",
            });
            await new Promise((r) => setTimeout(r, 1100));
            return { added: 0, duplicates: 2, skipped: 0 };
          }
          if (cmd === "ai_modules") {
            window.modules ??= [];
            if(args.installGroup)window.modules.push(args.installGroup);
            return window.modules;
          }
          if (cmd === "local_ai") {
            if (!args.prompt) return "ready";
            window.aiPrompt = args.prompt;
            return "Respuesta de prueba [1]";
          }
          if (cmd === "model_file")
            return (await fetch("/testmodel/" + args.name)).arrayBuffer();
          if (cmd === "export_notes") {
            window.exported = args.content;
            return true;
          }
          if (cmd === "fullscreen") {
            window.full = args.enabled;
            return;
          }
          if (cmd === "notebook")
            return [...notes].flatMap(([id, list]) =>
              Object.values(list).map((s) => [id, s]),
            );
          if (cmd === "export_obsidian") {
            window.vault = args.files;
            return "Yachay-001";
          }
          if (cmd === "marks") return Object.values(notes.get(args.id) || {});
          if (cmd === "mark") {
            const stored = notes.get(args.id) || {};
            if (args.body) stored[args.uid] = args.body;
            else delete stored[args.uid];
            notes.set(args.id, stored);
            return;
          }
          if (cmd === "offline") {
            window.copies ||= {};
            if (args.action === "save") window.copies[args.id] = 4096;
            if (args.action === "remove") delete window.copies[args.id];
            return { ...window.copies };
          }
          if (cmd === "audit_library")
            return {
              added: 0,
              moved: 1,
              hashed: 0,
              errors: 0,
              missing: [],
              duplicates: [["uno.epub", "otro.epub"]],
            };
          if (cmd === "catalog") {
            demo[args.id] = args.data;
            return;
          }
          if (cmd === "details") return structuredClone(demo);
          if (cmd === "index_store") {
            const { id, parts, stamp } = args;
            window.savedIndex[id] = { parts, stamp };
            window.writes.push(id);
            return;
          }
          if (cmd === "index_scan") {
            if (args.mode === "choose") {
              window.savedIndex = {};
              window.writes = [];
              window.rev = ["one", "one"];
            }
            if (!window.savedIndex) return null;
            if (args.mode === "clear") {
              if (args.only === null) window.savedIndex = {};
              else delete window.savedIndex[args.only];
            }
            let hits = [];
            const rows = books.map(({ id }) => {
              const stamp = window.rev[id],
                record = window.savedIndex[id],
                ready = record?.stamp === stamp;
              if (ready && args.query)
                for (const { vector, ...item } of record.parts) {
                  const score =
                    vector.reduce((n, x, i) => n + x * args.query[i], 0) /
                    Math.hypot(...vector);
                  if (score > 0.21) hits.push({ ...item, id, score });
                }
              return {
                id,
                stamp,
                ready,
                count: record?.parts.length ?? 0,
                size: record?.parts.length * 650 || 0,
              };
            });
            return {
              rows,
              hits: hits.sort((a, b) => b.score - a.score),
              path: "NAS / Folio-Indices / Prueba",
              orphan: 0,
              bytes: rows.reduce((n, r) => n + r.size, 0),
            };
          }
          if(cmd==="library"&&!sessionStorage.recovered){sessionStorage.recovered="yes";throw Error("Fallo transitorio de prueba")}
          if (cmd === "library") return structuredClone(books);
          if(cmd==="performance_sample"){
            const usage={working:32*1024**2,private:24*1024**2,cpuMs:100,processes:1};
            return {app:usage,web:usage,available:1024**3,total:8*1024**3,reduced:!!window.lowMemory};
          }
          if(cmd==="book_range"){
            if(window.failNext){window.failNext=false;throw Error("NAS de prueba desconectado")}
            if(!args.id)return args.version?new Uint8Array(a.slice(args.begin,args.end)).buffer:{length:a.length,version:"epub"};
            if(!args.version)return {length:ranged.length,version:"demo"};
            if(args.end-args.begin>262144)throw Error("Bloque demasiado grande");
            window.rangeBytes+=args.end-args.begin;
            return ranged.slice(args.begin,args.end).buffer;
          }
          if(cmd==="read_book"&&window.failNext){window.failNext=false;throw Error("NAS de prueba desconectado")}
          if (cmd === "read_book")
            return new Uint8Array(args.id ? b : a).buffer;
          if (cmd === "update") books[args.id] = args;
        },
      };
    },
    [[...epub], [...strToU8(pdf)]],
  );
  await page.goto(server.resolvedUrls.local[0]);
  const retry=page.getByRole("button",{name:"Reintentar",exact:true});
  await page.getByText(/Fallo transitorio de prueba/).waitFor();
  await retry.click();
  await page.locator("button[aria-label='Biblioteca']").focus();
  await page.keyboard.press("F6");
  assert(await page.locator(".shelf").evaluate(el=>el===document.activeElement));
  await page.keyboard.press("F6");
  assert(await page.locator(".rail").evaluate(el=>el.contains(document.activeElement)));
  console.log("OK inicio recuperable, ajustes dañados y F6");
  const nav123 = page.locator("aside.rail");
  const editor123 = page.locator("dialog.sidebarEditor");
  const choose123 = name => editor123.getByRole("button", { name, exact:true }).click();
  const edit123 = async () => {
    await nav123.locator(".rail-brand").click({ button:"right" });
    await page.locator(".sidePopup button").filter({hasText:"Personalizar barra lateral"}).click();
  };
  assert.equal(await nav123.locator('[aria-label="Estadísticas"]').count(),0);
  await page.keyboard.press("Control+k");
  await page.getByLabel("Buscar título o autor").fill("Estadísticas");
  await page.locator(".sidePopup button").filter({hasText:"Estadísticas"}).click();
  await nav123.locator('[aria-label="Biblioteca"]').click();
  await edit123();
  assert.equal(await editor123.getByRole("button",{name:"Lector"}).getAttribute("aria-pressed"),"true");
  await editor123.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  if(process.env.SIDEBAR) await page.screenshot({path:"docs/v1.0.0/sidebar123.png"});
  await choose123("Minimalista");
  await choose123("Añadir Estadísticas");
  await choose123("Subir Estadísticas");
  await editor123.getByLabel("Nombre del grupo").fill("Lectura");
  await choose123("Crear grupo");
  await choose123("Separador");
  await choose123("Anclar Literatura");
  const rows123 = editor123.locator(".row");
  await rows123.nth(2).dragTo(rows123.nth(3));
  assert.match(await rows123.nth(3).innerText(),/Estadísticas/);
  await choose123("Cancelar");
  assert.equal(await nav123.locator('[aria-label="Estadísticas"]').count(),0);
  await edit123();
  await choose123("Estudiante");
  await choose123("Diseño");
  await choose123("Oculto");
  await choose123("Guardar");
  await page.keyboard.press("F6");
  await nav123.locator('[aria-label="Estadísticas"]').waitFor();
  await edit123();
  await choose123("Restablecer");
  await choose123("Completo");
  await choose123("Guardar");
  await page.reload();
  await nav123.locator('[aria-label="Estadísticas"]').waitFor();
  console.log("OK barra modular, Lector, edición, cancelación, F6 y persistencia");
  const homePage = page.locator(".home96");
  const homeEdit = page.locator("dialog.homeEditor");
  const homeAction = name => homeEdit.getByRole("button",{name,exact:true}).click();
  const visitHome = () => nav123.getByRole("button",{name:"Inicio",exact:true}).click();
  const customizeHome = () => homePage.getByRole("button",{name:"Personalizar Inicio"}).click();
  await visitHome();
  await homePage.locator(".hero96").waitFor();
  await customizeHome();
  assert.equal(await homeEdit.getByRole("button",{name:"Lector"}).getAttribute("aria-pressed"),"true");
  if(process.env.SIDEBAR) {
    await homeEdit.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    await page.screenshot({path:"docs/v1.0.0/home124.png"});
  }
  await homeAction("Minimalista");
  await homeAction("Ocultar Continuar leyendo");
  await homeAction("Ocultar Añadidos recientemente");
  await homePage.locator(".emptyHome").waitFor();
  await page.keyboard.press("Escape");
  await homePage.locator(".hero96").waitFor();
  await customizeHome();
  await homeAction("Minimalista");
  await homeAction("Añadir Favoritos");
  await homeAction("Subir Favoritos");
  const homeRows = homeEdit.locator(".row");
  await homeRows.nth(1).dragTo(homeRows.first());
  await homeAction("Guardar");
  await page.reload();
  await visitHome();
  await homePage.locator(".tiles96 > .favorites:first-child").waitFor();
  assert.equal(await homePage.locator(".homeGoal").count(),0);
  await customizeHome();
  await homeAction("Restablecer");
  await homeAction("Guardar");
  await homePage.locator(".homeGoal").waitFor();
  const originalHomeSize = page.viewportSize();
  for (const width of [760, 1280]) {
    await page.setViewportSize({width,height:720});
    await page.waitForTimeout(300);
    assert(await homePage.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.SIDEBAR) await page.screenshot({path:"docs/v1.0.0/start124-"+width+".png"});
  }
  await page.setViewportSize(originalHomeSize);
  await nav123.getByRole("button",{name:"Biblioteca",exact:true}).click();
  console.log("OK Inicio por perfil, módulos, arrastre, flechas, cancelar, restaurar y persistencia");
  const cover = page.locator(".cover");
  async function bentoTest(name) {
    const original = page.viewportSize();
    for (const width of [1160, 760]) {
      await page.setViewportSize({ width, height: width === 760 ? 540 : 780 });
      await page.locator(".shelf").evaluate((el) => (el.scrollTop = 0));
      await page.waitForTimeout(160);
      if (process.env.BENTO)
        await page.screenshot({ path: "docs/v1.0.0/" + name + width + ".png" });
      assert.ok(
        await page
          .locator(".shelf")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    }
    await page.setViewportSize(original);
  }
  await page.getByLabel("Maximizar o restaurar", { exact: true }).click();
  await page.waitForFunction(
    () =>
      window.lastWindowAction === "maximize" &&
      !document.querySelector("main").classList.contains("rounded"),
  );
  await page.getByLabel("Maximizar o restaurar", { exact: true }).click();
  await page.locator("main.rounded").waitFor();
  await page.getByLabel("Minimizar", { exact: true }).click();
  await page.waitForFunction(() => window.lastWindowAction === "minimize");
  await page.getByLabel("Cerrar Yachay", { exact: true }).click();
  await page.waitForFunction(() => window.lastWindowAction === "close");
  console.log("OK controles de ventana");
  await page.locator(".exhibit .volume").waitFor();
  async function checkLibraryHeading(view) {
    const original = page.viewportSize();
    for (const width of [760, 960, 1160, 1440]) {
      await page.setViewportSize({ width, height: width === 760 ? 540 : 780 });
      const heading = page.locator(".libraryHeading");
      const aligned = await heading.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const controls = el.querySelectorAll(
          "h1, .filters, .viewTrigger, .plus",
        );
        let right = rect.left;
        return [...controls].every((control) => {
          const box = control.getBoundingClientRect();
          const ok =
            box.left >= right - 1 &&
            box.right <= rect.right + 1 &&
            Math.abs(box.top + box.height / 2 - rect.top - rect.height / 2) < 1;
          right = box.right;
          return ok;
        });
      });
      if (process.env.BENTO)
        await page.screenshot({
          path: "docs/v1.0.0/" + view + width + ".png",
          clip: { x: 0, y: 0, width, height: 150 },
        });
      assert.ok(aligned, "Cabecera desalineada a " + width);
      if (width === 760) {
        const field = page.getByLabel("Formato", { exact: true });
        await field.selectOption("pdf");
        await page
          .getByRole("button", { name: "Limpiar", exact: true })
          .click();
        assert.equal(await field.inputValue(), "");
      }
    }
    await page.setViewportSize(original);
    console.log("OK filtros y vistas en una fila");
  }
  assert.equal(await page.locator(".read-link svg").count(), 0);
  await checkLibraryHeading("cabecera");
  await page.keyboard.press("Control+k");
  assert.ok(
    await page
      .getByLabel("Buscar título o autor", { exact: true })
      .evaluate((el) => el === document.activeElement),
  );
  await page.getByRole("button", { name: "Colecciones", exact: true }).click();
  assert.equal(await page.locator(".rail-box").count(), 0);
  await page.getByRole("button", { name: "Colecciones", exact: true }).click();
  const menu = page.getByLabel("Formato", { exact: true });
  await menu.focus();
  await page.keyboard.press("Alt+ArrowDown");
  await page.waitForTimeout(230);
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/filtro.png" });
  await page.keyboard.press("Escape");
  await menu.blur();
  await page.getByLabel("Libro siguiente").click();
  const switcher = page.getByRole("button", { name: "Cambiar vista" });
  const viewMenu = page.getByRole("menu", { name: "Vistas de biblioteca" });
  async function chooseView(name) {
    await switcher.click();
    await viewMenu.getByRole("menuitemradio", { name, exact: true }).click();
    await viewMenu.waitFor({ state: "hidden" });
    assert.equal(
      await switcher.getAttribute("title"),
      "Cambiar vista · " + name,
    );
  }
  assert.equal(
    await page.locator(".libraryHeading h1").innerText(),
    "Mi biblioteca",
  );
  assert.equal(await page.locator(".rail-count, .rail-badge").count(), 0);
  await switcher.focus();
  await page.keyboard.press("ArrowDown");
  await viewMenu.waitFor();
  assert.equal(await viewMenu.getByRole("menuitemradio").count(), 5);
  assert.equal(
    await viewMenu.locator('[aria-checked="true"]').innerText(),
    "Galería",
  );
  await page.keyboard.press("Escape");
  await viewMenu.waitFor({ state: "hidden" });
  assert.ok(await switcher.evaluate((el) => el === document.activeElement));
  await switcher.click();
  await page.locator(".libraryHeading h1").click();
  await viewMenu.waitFor({ state: "hidden" });
  await switcher.click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await viewMenu.waitFor({ state: "hidden" });
  assert.equal(
    await switcher.getAttribute("title"),
    "Cambiar vista · Estantería",
  );
  console.log("OK selector de vistas con teclado, Escape y clic exterior");
  assert.equal(await page.locator(".play svg").count(), 0);
  await checkLibraryHeading("estanteria");
  await page.locator(".spine").first().click();
  await page.keyboard.press("ArrowRight");
  await chooseView("Galería");
  await chooseView("Cuadrícula");
  console.log("OK galería y estantería");
  await page.locator(".cover img").nth(1).waitFor();
  await page.getByLabel("Buscar título o autor", { exact: true }).fill("Luna");
  assert.equal(await cover.count(), 1);
  await page.getByLabel("Buscar título o autor", { exact: true }).fill("");
  const btn = async (name) => {
    const button = page.getByRole("button", { name, exact: true });
    if (await page.locator("main > .readerTop").getByRole("button", { name, exact: true }).count())
      await page.mouse.move(200, 8);
    await button.click();
  };
  await chooseView("Lista");
  assert.equal(await page.locator(".rows .card").count(), 2);
  await page.getByLabel("Formato", { exact: true }).selectOption("pdf");
  assert.equal(await cover.count(), 1);
  await btn("Limpiar");
  await chooseView("Cuadrícula");
  await page.getByLabel("Editar ficha").first().click();
  await page.screenshot({path:"docs/v1.0.0/editor.png"});
  await btn("Guardar sin conexión");
  await page.getByText("Copia local lista.").waitFor();
  await btn("Actualizar copia");
  await btn("Quitar copia local");
  await page.getByText("Copia retirada. El original se conserva.").waitFor();
  console.log("OK copia local, actualización y retirada");
  assert.equal(
    await page.getByLabel("ISBN", { exact: true }).inputValue(),
    "9780306406157",
  );
  assert.equal(
    await page.getByLabel("Editorial", { exact: true }).inputValue(),
    "Ediciones Faro",
  );
  assert.equal(
    await page.getByLabel("Saga", { exact: true }).inputValue(),
    "Mar",
  );
  assert.equal(
    await page.getByLabel("Volumen", { exact: true }).inputValue(),
    "2",
  );
  console.log("OK metadatos de EPUB");
  assert.equal(await page.evaluate(() => window.queries?.length || 0), 0);
  await btn("Buscar en Open Library");
  const loadingCard = page.locator(".folio-status:popover-open");
  await loadingCard.waitFor();
  assert.equal(
    await loadingCard.locator(".folio-loader .particle").count(),
    13,
  );
  assert.equal(
    await loadingCard.textContent().then((t) => t.trim()),
    "Consultando Open Library…",
  );
  assert.equal(
    await loadingCard.evaluate((el) => getComputedStyle(el).pointerEvents),
    "none",
  );
  if (process.env.BENTO)
    await loadingCard.screenshot({ path: "docs/v1.0.0/estado.png" });
  await loadingCard.waitFor({ state: "hidden" });
  console.log("OK cargador común sobre diálogo y cierre automático");
  await btn("Ver portada");
  await btn("Usar portada");
  await btn("Usar datos");
  assert.equal(
    await page.getByLabel("Título", { exact: true }).inputValue(),
    "Prueba OL",
  );
  assert.equal(
    await page.getByLabel("Año", { exact: true }).inputValue(),
    "1999",
  );
  await page
    .locator("dialog[open]")
    .getByRole("button", { name: "Cancelar", exact: true })
    .click();
  await page.getByLabel("Editar ficha").first().click();
  assert.equal(
    await page.getByLabel("Título", { exact: true }).inputValue(),
    "El faro",
  );
  await page.getByLabel("Buscar por título en lugar del ISBN").check();
  await btn("Buscar en Open Library");
  await page.getByText(/Primera publicación en 1998/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.queries), [
    { isbn: "9780306406157", title: "", author: "" },
    { isbn: "", title: "El faro", author: "Ana Luna" },
  ]);
  console.log("OK Open Library, privacidad, portada y cancelación");
  await page.getByLabel("Título", { exact: true }).fill("Viaje al faro");
  await page.getByLabel("Autor", { exact: true }).fill("Ana Luna Pérez");
  await page.locator("dialog input[type=file]").setInputFiles({
    name: "nueva.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByLabel("Categoría", { exact: true }).fill("Ficción");
  await page.getByRole("dialog").getByText("Nueva colección").click();
  await page.getByPlaceholder("Nombre de colección").fill("Viajes");
  await btn("Crear");
  await page.getByRole("checkbox", { name: "Viajes" }).waitFor();
  await btn("Guardar ficha");
  await btn("Viajes");
  const rail = page.locator(".rail");
  await page.setViewportSize({ width: 1160, height: 780 });
  if (process.env.FOLIO_PREVIEW)
    await rail.screenshot({
      path: process.env.FOLIO_PREVIEW + "/abierta.png",
      animations: "disabled",
    });
  async function checkRail(state, width, height) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(350);
    const geometry = await rail.evaluate(el => {
      const box = el.getBoundingClientRect();
      const inside = [...el.querySelectorAll(".rail-user,.rail-bottom,.rail-brand,.rail-theme")].every(button => {
        const rect = button.getBoundingClientRect();
        return rect.top >= box.top && rect.bottom <= box.bottom;
      });
      const aligned = !el.classList.contains("compact") || [...el.querySelectorAll("button")].every(button => {
        const icon = button.querySelector("svg,img,.avatar,.rail-monogram");
        if(!icon) return true;
        const bounds = icon.getBoundingClientRect();
        return Math.abs(bounds.x + bounds.width/2 - box.x - box.width/2) < 1;
      });
      return {inside,aligned};
    });
    assert.deepEqual(geometry,{inside:true,aligned:true});
    if (process.env.BENTO) await rail.screenshot({path:"docs/v1.0.0/barra-"+state+"-"+width+".png"});
  }
  await checkRail("expandida",760,540);
  await checkRail("expandida",1160,780);
  const libraryIcon = rail.locator('[aria-label="Biblioteca"] svg');
  const expandedX = (await libraryIcon.boundingBox()).x;
  await btn("Contraer barra lateral");
  await page.waitForFunction(
    () => document.querySelector(".rail").offsetWidth === 60,
  );
  assert.ok(Math.abs((await libraryIcon.boundingBox()).x - expandedX) <= 1);
  await checkRail("compacta",760,540);
  await checkRail("compacta",1160,780);
  await checkLibraryHeading("compacta");
  await btn("Buscar libros");
  await page.locator(".sideSearch.floating input").fill("faro");
  assert.equal(await page.locator(".searchDock input").count(), 0);
  await page.keyboard.press("Escape");
  await page.locator(".sideSearch.floating").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Viajes", exact: true }).hover();
  await page.getByRole("tooltip").waitFor();
  assert.equal(await page.getByRole("tooltip").innerText(), "Viajes");
  if (process.env.FOLIO_PREVIEW)
    await page.screenshot({
      path: process.env.FOLIO_PREVIEW + "/compacta.png",
      clip: { x: 0, y: 0, width: 218, height: 780 },
    });
  await btn("Expandir barra lateral");
  await page.waitForFunction(
    () => document.querySelector(".rail").offsetWidth === 202,
  );
  console.log("OK estados de la barra y etiquetas");
  await page.getByText("Viaje al faro", { exact: true }).waitFor();
  await page.getByText("Ana Luna Pérez · Ficción").waitFor();
  await page.getByLabel("Categoría del filtro").selectOption("Ficción");
  await page.getByLabel("Ordenar").selectOption("title");
  await page.getByLabel("Ordenar").selectOption("recent");
  assert.equal(await cover.count(), 1);
  await btn("Biblioteca");
  assert.equal(
    await page.getByRole("button", { name: "Importar carpeta" }).count(),
    0,
  );
  await btn("Importar");
  await page.keyboard.press("Escape");
  assert.equal(
    await page.getByRole("button", { name: "Importar libros" }).count(),
    0,
  );
  await btn("Importar");
  await btn("Importar libros");
  await page.waitForFunction(() => window.lastImport === false);
  await btn("Importar");
  await btn("Importar carpeta");
  await page.getByText("2 libros encontrados").waitFor();
  await page.getByText("50 %").waitFor();
  const orbit = page.locator(".import-progress .folio-loader");
  assert.deepEqual(
    await orbit.evaluate((el) => {
      const dots = [...el.querySelectorAll(".particle")];
      const motion = getComputedStyle(dots[0], "::before");
      return [
        el.clientWidth,
        el.clientHeight,
        dots.length,
        getComputedStyle(el).animationDuration,
        motion.backgroundColor,
        motion.animationDuration,
        motion.animationTimingFunction,
        motion.animationIterationCount,
        getComputedStyle(dots[10], "::before").animationDelay,
        dots[12].style.transform,
      ];
    }),
    [
      45,
      45,
      13,
      "7s",
      "rgb(240, 249, 255)",
      "1.75s",
      "linear",
      "infinite",
      "-2.1s",
      "rotate(240deg)",
    ],
  );
  assert.equal(await page.locator(".folio-status:popover-open").count(), 0);
  if (process.env.BENTO)
    await page
      .locator(".import-progress")
      .screenshot({ path: "docs/v1.0.0/carga.png" });
  if (process.env.FOLIO_PREVIEW)
    await page
      .locator(".import-progress")
      .screenshot({ path: process.env.FOLIO_PREVIEW + "/importacion.png" });
  console.log("OK menú de importación y progreso de carpeta");
  await page.getByText(/2 duplicados/).waitFor();
  await btn("Historial");
  await page.locator(".entry6").waitFor();
  await page.locator(".read6").click();
  await page.getByText(/2 min 8 s/).waitFor();
  await btn("Configuración");
  await bentoTest("lectura");
  await btn("Aplicación");
  await btn("Descargar Traducción");
  await page.locator(".optionalModels").getByText("Instalado",{exact:true}).waitFor();
  assert.equal(await page.locator(".optionalModels .modelRow button").count(),2);
  console.log("OK gestor de módulos independientes");
  const diagnostics = page.locator(".diagnostics");
  await diagnostics.waitFor();
  await diagnostics.getByText(/Caché\s*normal/).waitFor();
  await page.evaluate(()=>window.lowMemory=true);
  await btn("Actualizar medición");
  await diagnostics.getByText(/Caché\s*reducida/).waitFor();
  await page.evaluate(()=>window.lowMemory=false);
  await btn("Actualizar medición");
  await diagnostics.getByText(/Caché\s*normal/).waitFor();
  console.log("OK diagnóstico y cambio de presupuesto");
  await btn("Biblioteca y NAS");
  await page.getByText("Carpetas supervisadas", { exact: true }).waitFor();
  await bentoTest("preferencias");
  await btn("Revisar biblioteca");
  await page.getByText(/Duplicados exactos/).click();
  await page.getByText("uno.epub", { exact: true }).waitFor();
  console.log("OK revisión de biblioteca");
  assert.equal(await page.locator(".prefs6 .profile").count(), 0);
  await btn("Perfil · Principal");
  await page.getByRole("heading", { name: "Mi perfil", exact: true }).waitFor();
  assert.equal(await page.locator(".prefs6 .storage").count(), 0);
  await bentoTest("perfil");
  await page.getByLabel("Cambiar de perfil").selectOption("Viajes");
  await btn("Cambiar");
  await page.waitForFunction(
    () =>
      window.profileRequest?.mode === "open" &&
      window.profileRequest.name === "Viajes",
  );
  await btn("Restaurar");
  await page
    .getByText("Restaurar copia en perfil nuevo", { exact: true })
    .waitFor();
  await btn("Nuevo perfil");
  await page.getByLabel("Nombre del nuevo perfil").fill("Principal");
  assert.ok(
    await page
      .getByRole("button", { name: "Crear perfil", exact: true })
      .isDisabled(),
  );
  await page.getByLabel("Nombre del nuevo perfil").fill("Otro");
  await btn("Crear perfil");
  await page.waitForFunction(() => window.profileRequest?.name === "Otro");
  await btn("Crear copia de seguridad");
  await page.getByText(/Copia verificada/).waitFor();
  await btn("Configuración");
  // Sample the outgoing snapshot until WebView2 removes the whole transition.
  // If it becomes opaque again even for one frame, the old theme flashes.
  const checkTheme = async (label, expected) => {
    const result = await page.evaluate(async name => {
      const target = [...document.querySelectorAll(".themeStrip button")]
        .find(button => button.textContent.trim().endsWith(name));
      const root = document.documentElement;
      const opacity = [];
      target.click();
      while (root.dataset.themeMotion) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (!root.dataset.themeMotion) break;
        const style = getComputedStyle(root, "::view-transition-old(root)");
        if (style.animationName.startsWith("yachay-theme-")) opacity.push(Number(style.opacity));
      }
      return {opacity, background:getComputedStyle(document.querySelector("main")).backgroundColor,
        sample:getComputedStyle(target.querySelector(".pageSample")).backgroundColor};
    }, label);
    assert.equal(result.background,expected);
    assert.equal(result.sample,expected);
    assert(result.opacity.every((value,i,frames)=>!i || value<=frames[i-1]+0.001),
      label+" volvió a mostrar la paleta anterior "+result.opacity);
  };
  await checkTheme("Oscuro","rgb(0, 0, 0)");
  await checkTheme("Claro","rgb(250, 246, 239)");
  await checkTheme("AMOLED","rgb(0, 0, 0)");
  await checkTheme("Claro","rgb(250, 246, 239)");
  console.log("OK temas sin reaparición del fondo anterior y negro puro en Oscuro y AMOLED");
  await btn("Usar tema personalizado");
  await page.waitForFunction(
    () => document.querySelector("main").dataset.theme === "custom",
  );
  await btn("Claro");
  await page.waitForFunction(()=>document.querySelector("main").dataset.theme==="light");
  console.log("OK configuración de perfiles y tema personalizado");

  await btn("Probar voz");
  await page.waitForFunction(() => window.lastSpeech.op === "speak");
  console.log("OK calendario y controles de voz y copia");
  await btn("Animaciones");
  await btn("Paso de página");
  await page.getByLabel("Efecto de página EPUB").selectOption("fade");
  await page.getByLabel("Duración de página EPUB").fill("350");
  await page.getByLabel("Efecto de página PDF").selectOption("turn");
  await page.getByLabel("Duración de página PDF").fill("250");
  await page.getByLabel("Intensidad de página EPUB").fill("75");
  await page.getByLabel("Intensidad de página PDF").fill("125");
  await btn("Estadísticas");
  await page.getByText("Tiempo por libro").waitFor();
  await bentoTest("estadisticas");
  assert.equal(await page.locator(".trendBars i").count(), 7);
  await btn("Biblioteca");
  console.log(
    "OK colecciones, categorías, lista, filtros, importación y estadísticas",
  );
  await cover.first().focus();
  await page.keyboard.press("Shift+F10");
  await page.locator("dialog.menu96[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.evaluate(()=>window.failNext=true);
  await cover.first().click();
  await page.getByText(/NAS de prueba desconectado/).waitFor();
  assert.equal(await page.locator(".bookOpening").count(), 0);
  await retry.click();
  await page.getByText("Primero").waitFor();
  await page.keyboard.press("F6");
  assert(await page.locator("main > article").evaluate(el=>document.activeElement===el));
  await page.keyboard.press("F6");
  assert(await page.locator(".readerTop").evaluate(el=>el.contains(document.activeElement)));
  await page.keyboard.press("F6");
  console.log("OK menú accesible, recuperación NAS y controles del lector");
  assert.equal(await page.locator("article script").count(), 0);
  const click = btn;
  async function checkReaderBars(kind) {
    const area = page.locator("main > article");
    await area.hover();
    const bounds = await area.boundingBox();
    const waitBars = (opacity) =>
      page.waitForFunction(
        (value) =>
          [".readerTop", ".readerBottom"].every(
            (selector) =>
              getComputedStyle(document.querySelector(selector)).opacity ===
              value,
          ),
        opacity,
      );
    await waitBars("0");
    await page.mouse.move(250, 10);
    await waitBars("1");
    const initialSize = page.viewportSize();
    for (const width of [760, 1160]) {
      await page.setViewportSize({width, height: width === 760 ? 540 : 780});
      await page.waitForTimeout(350);
      for (const selector of [".readerTop", ".readerBottom"]) {
        assert(await page.locator(selector).evaluate(el => {
          const boxes = [...el.children].filter(node => node.tagName !== "PROGRESS" && node.offsetWidth)
            .map(node => node.getBoundingClientRect()).sort((a,b) => a.left-b.left);
          return el.scrollWidth <= el.clientWidth + 1 && boxes.every((b,i) => !i || b.left >= boxes[i-1].right - 1);
        }), selector + " " + kind + " " + width);
      }
      if (process.env.BENTO && width === 760)
        await page.screenshot({path:"docs/v1.0.0/lector-"+kind+"-compacto.png"});
    }
    await page.setViewportSize(initialSize);
    await page.waitForTimeout(350);
    if (process.env.BENTO)
      await page.screenshot({ path: "docs/v1.0.0/barras-" + kind + ".png" });
    await area.hover();
    await waitBars("0");
    assert.deepEqual(await area.boundingBox(), bounds);
    assert.equal(bounds.y, 0);
    assert.equal(bounds.height, page.viewportSize().height);
    if (kind === "pdf") {
      const paper = await area.locator("canvas").first().boundingBox();
      assert.ok(Math.abs(paper.y) < 1 && Math.abs(paper.height - bounds.height) < 1);
      if (process.env.BENTO)
        await page.screenshot({ path: "docs/v1.0.0/pdf-completo.png" });
      await page.keyboard.press("Shift");
    } else {
      assert.ok(await area.evaluate(el => parseFloat(getComputedStyle(el).paddingTop) <= 24));
      if (process.env.BENTO)
        await page.screenshot({ path: "docs/v1.0.0/epub-completo.png" });
      await page.mouse.move(40, 170);
    }
    assert.ok(await page.locator("main.controlsIdle").count());
    await page.mouse.move(250, page.viewportSize().height - 8);
    await waitBars("1");
    await area.hover();
    await waitBars("0");
    assert.deepEqual(await area.boundingBox(), bounds);
    console.log("OK barras automáticas sin salto", kind);
  }
  await checkReaderBars("epub");
  await btn("Yachay Intelligence");
  const ai = page.locator(".intellect");
  await ai.getByLabel("Pregunta sobre el libro").fill("¿Qué ocurre primero?");
  await btn("Enviar pregunta");
  await ai.locator(".answer .inlineRef").first().waitFor();
  assert((await page.evaluate(()=>window.aiPrompt)).includes("Primero"));
  await btn("Tarjetas");
  await ai.getByText(/^Crear tarjetas/).click();
  await ai.locator("summary").first().click();
  await ai.getByText("Guardar tarjeta").first().click();
  await btn("Mapa");
  await ai.getByText(/^Crear mapa/).click();
  await ai.locator(".branches button").first().waitFor();
  await btn("Resumen");
  await ai.getByText(/^Resumir/).click();
  await ai.getByText("Resumen · Capítulo 1",{exact:true}).waitFor();
  await ai.locator(".citation").first().click();
  await page.waitForFunction(()=>CSS.highlights.get("found")?.size===1);
  await btn("Yachay Intelligence");
  await btn("Tarjetas");
  await btn("Quitar de guardadas");
  await btn("Cerrar menú de lectura");
  console.log("OK Intelligence EPUB, conversación, resumen, tarjetas persistentes, mapa y salto");

  async function annotate(selector) {
    await page
      .locator(selector)
      .first()
      .evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
      });
    await click("Menta");
    await page.getByLabel("Nota", { exact: true }).fill("Mi apunte");
    await click("Guardar subrayado");
    await page.waitForFunction(() => CSS.highlights.get("ink1")?.size === 1);
  }
  await click("Opciones de lectura");
  assert.equal(await page.locator(".effectPicker [aria-pressed=true]").innerText(),"Fundido");
  assert.equal(await page.getByLabel("Duración del efecto").inputValue(),"350");
  assert.equal(await page.getByLabel("Intensidad del efecto").inputValue(),"75");
  assert.equal(
    await page.locator("main > header button").first().innerText(),
    "",
  );
  const warmth = page.getByLabel("Luz cálida", { exact: true });
  await warmth.fill("35");
  await warmth.press("ArrowRight");
  await page.waitForFunction(
    () =>
      document
        .querySelector(".warmSlider")
        .style.getPropertyValue("--fraction") === "0.4",
  );
  if (process.env.BENTO) {
    await page
      .locator(".readerBlock")
      .screenshot({ path: "docs/v1.0.0/deslizadores.png" });
  }
  await page.setViewportSize({ width: 760, height: 540 });
  await page.waitForTimeout(320);
  assert.ok(
    await page
      .locator("nav.settings")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/lectura.png" });
  await page.setViewportSize({ width: 1160, height: 780 });
  await page.waitForTimeout(250);
  await page.waitForFunction(() =>
    document.querySelector("article").style.filter.includes("sepia"),
  );
  await page.getByLabel("Luz cálida", { exact: true }).fill("0");
  await click("Desplazamiento automático");
  await page.waitForFunction(
    () => document.querySelector("article").scrollTop > 8,
  );
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".autoPause").count(), 0);
  await page.locator("article").evaluate((el) => (el.scrollTop = 0));
  await click("Opciones de lectura");
  await page.getByLabel("Avanzar", { exact: true }).press("PageDown");
  async function checkPagedHeight() {
    await page.waitForFunction(() => {
      const prose = document.querySelector("article.paged .prose");
      return prose && prose.clientHeight === innerHeight;
    });
  }
  await click("Deslizar");
  await page.getByLabel("Duración del efecto").fill("500");
  if (process.env.BENTO)
    await page.locator(".pageEffects").screenshot({path: "docs/v1.0.0/efectos.png"});
  await click("Doble página");
  await checkPagedHeight();
  await page.waitForFunction(
    () => document.querySelector("article.double .prose") !== null,
  );
  await page.keyboard.press("PageDown");
  assert.equal(await page.locator("main.controlsIdle").count(), 1);
  await page.waitForFunction(
    () => document.querySelector("article").scrollLeft > 0,
  );
  const epubView = page.locator("main > article.paged");
  async function epubWheel(delta, position) {
    await page.mouse.wheel(0, delta);
    await page.waitForFunction(n => {
      const el = document.querySelector("article.paged");
      return !document.querySelector("footer input").disabled &&
        Math.abs(el.scrollLeft - n * el.clientWidth) < 1;
    }, position);
    assert.equal(await page.locator("main.controlsIdle").count(), 1);
  }
  await epubView.hover();
  await epubWheel(-120, 0);
  await epubWheel(120, 1);
  assert.ok(await epubView.evaluate(el => el.getAnimations().some(a =>
    a.id === "folio-slide" && a.effect.getTiming().duration === 500)));
  await epubWheel(-120, 0);
  await click("Opciones de lectura");
  await click("Hoja 3D");
  await page.getByLabel("Duración del efecto").fill("600");
  await click("Opciones de lectura");
  await epubView.hover();
  await epubWheel(120, 1);
  await page.locator(".spreadFront[data-side=right] .prose").waitFor({state:"attached"});
  assert.equal(await page.locator(".spreadBack article").evaluate(el=>el.scrollLeft),await epubView.evaluate(el=>el.scrollLeft));
  await epubWheel(-120, 0);
  await page.locator(".spreadBack[data-side=right] .prose").waitFor({state:"attached"});
  await page.locator(".spreadScene").waitFor({state:"detached"});
  await click("Opciones de lectura");
  await click("Sin efecto");
  await click("Restablecer atajos");
  await click("Una página");
  await checkPagedHeight();
  await epubView.hover();
  await epubView.dispatchEvent("wheel", { deltaY: 120, ctrlKey: true });
  assert.equal(await epubView.evaluate(el => el.scrollLeft), 0);
  await epubWheel(120, 1);
  assert.equal(await epubView.evaluate(el => el.getAnimations().length), 0);
  const last = await epubView.evaluate(el => Math.round(el.scrollWidth / el.clientWidth) - 1);
  for (let n = 2; n <= last; n++) {
    await page.waitForTimeout(175);
    await epubWheel(120, n);
  }
  await page.waitForTimeout(175);
  await epubWheel(120, 0);
  await page.getByText("Segundo").waitFor();
  await epubWheel(-120, last);
  await page.getByText("Primero").waitFor();
  console.log("OK rueda EPUB en una y dos páginas, efectos y cruce de capítulos");
  await click("Opciones de lectura");
  await click("Hoja 3D");
  await page.getByLabel("Duración del efecto").fill("600");
  const studio = "Papel, perfiles y modo inmersivo";
  await click(studio);
  await click("Fibra");
  await page.getByLabel("Ritmo de lectura").fill("180");
  await page.getByLabel("Nombre del perfil de lectura").fill("Noche");
  await click("Guardar perfil de lectura");
  assert.match(await page.locator(".studio strong").innerText(), /capítulo/);
  if (process.env.BENTO) {
    await page.locator("nav.settings").evaluate(el => el.scrollTop = 0);
    await page.locator("nav.settings").screenshot({path:"docs/v1.0.0/perfiles.png"});
  }
  await click("Lino");
  await click("Aplicar Noche");
  await page.locator(".stockOverlay[data-stock=fiber]").waitFor();
  await click("Opciones de lectura");
  await click(studio);
  await click("Entrar en modo inmersivo");
  await page.locator("main.immersive .focusLine").waitFor();
  assert.ok(await page.evaluate(() => window.full));
  await page.mouse.move(420, 380);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(() => document.querySelectorAll(".leafFold i").length === 20);
  if (process.env.BENTO) {
    await page.waitForTimeout(200);
    await page.screenshot({path:"docs/v1.0.0/hoja.png"});
  }
  await page.locator(".leafScene").waitFor({ state: "detached" });
  assert.equal(await epubView.evaluate(el => el.scrollLeft / el.clientWidth), last - 1);
  await page.emulateMedia({reducedMotion: "reduce"});
  await epubWheel(120, last);
  assert.equal(await page.locator(".leafScene").count(), 0);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !window.full);
  await click("Opciones de lectura");
  await click(studio);
  await click("Eliminar Noche");
  await click("Liso");
  await click("‹ Opciones de lectura");
  console.log("OK perfiles, papel, ritmo, inmersión y hoja 3D");
  await click("Giro");
  await click("Desplazamiento vertical");
  await click("Pantalla completa");
  assert.ok(await page.evaluate(() => window.full));
  await click("Pantalla completa");
  const selectSample = () => page.getByText("Hello world").evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  });
  await selectSample();
  await click("Explicar fragmento");
  await ai.locator(".answer .inlineRef").first().waitFor();
  assert((await page.evaluate(()=>window.aiPrompt)).includes("[1] Hello world"));
  await btn("Cerrar menú de lectura");
  console.log("OK explicación de selección");
  await selectSample();
  if(optional("opus-mt-en-es/onnx/encoder_model_quantized.onnx")) {
  await click("Traducir inglés → español");
  const translated = await page
    .locator(".translated")
    .innerText({ timeout: 90000 });
  console.log("Local:", translated);
  assert.match(translated, /hola/i);
  }
  await click("Cancelar");
  await annotate("article p");
  await click("Tema");
  await page.locator(".themeGrid").waitFor();
  await click("Arrakis");
  await page.locator('main[data-theme="arrakis"]').waitFor();
  assert(await page.locator("nav.readerMenu").evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1));
  if (process.env.BENTO) await page.locator("nav.readerMenu").screenshot({path:"docs/v1.0.0/temas-lector.png"});
  await click("Oscuro");
  await page.getByRole("button", {name: "Oscuro", pressed: true}).waitFor();
  await page.mouse.move(150, 8);
  await page.waitForTimeout(320);
  if (process.env.BENTO) await page.screenshot({path:"docs/v1.0.0/lector-oscuro.png"});
  await click("Sepia");
  await click("Tema");
  await click("Anotaciones");
  if (process.env.BENTO) await page.locator("nav.readerMenu").screenshot({path:"docs/v1.0.0/notas-lector.png"});
  await click("Exportar Markdown");
  await page.waitForFunction(() => window.exported?.includes("Mi apunte"));
  await click("Añadir marcador");
  await click("Guardar marcador");
  await click("Anotaciones");
  await click("Tipografía");
  if (process.env.BENTO) await page.locator("nav.readerMenu").screenshot({path:"docs/v1.0.0/tipografia.png"});
  await page.getByLabel("Márgenes", { exact: true }).fill("52");
  await page
    .locator("nav input[type=file]")
    .setInputFiles(process.env.WINDIR + "/Fonts/arial.ttf");
  await page.getByText("Fuente guardada en este perfil.").waitFor();
  await page.waitForFunction(() =>
    document.querySelector("article").style.fontFamily.startsWith("Folio"),
  );
  await click("Retirar fuente del perfil");
  await page.getByText("Fuente retirada.").waitFor();
  await page.locator("select").selectOption("Cambria");
  console.log("OK márgenes, fuente local, luz cálida y avance automático");
  await click("Índice");
  await page.getByRole("button", { name: "Destino" }).click();
  await click("Lectura sin distracciones");
  assert.equal(await page.locator(".chrome-bar").isVisible(), false);
  await page.getByLabel("Mostrar controles").click();
  assert.equal(
    await page
      .locator("article")
      .evaluate((el) => getComputedStyle(el).fontFamily),
    "Cambria",
  );
  await page.getByText("Segundo").waitFor();
  await click("Biblioteca");
  await page.locator(".readingSlide").waitFor();
  assert.equal(await page.locator(".recentArrow").count(), 0);
  const opening = page.locator(".bookOpening");
  await page.locator(".readingSlide").click();
  await opening.waitFor();
  await page.getByText("Segundo").waitFor();
  await opening.waitFor({ state: "detached" });
  await page.evaluate(() => localStorage.setItem("yachay.bookClose", JSON.stringify({ effect:"slide", speed:.5, intensity:25 })));
  await click("Biblioteca");
  const returning = page.locator(".bookOpening.returning");
  await returning.waitFor();
  assert.equal(await returning.getAttribute("data-book"), await page.locator(".readingSlide").getAttribute("data-book"));
  const landing = await returning.locator(".openingJacket").evaluate(el => {
    const effect = el.getAnimations()[0].effect;
    return [effect.getTiming().duration, effect.getKeyframes()[0].transform];
  });
  assert.equal(landing[0], 1220);
  assert.match(landing[1], /-20%/);
  await returning.waitFor({state:"detached"});
  await page.evaluate(() => localStorage.removeItem("yachay.bookClose"));
  await page.getByLabel("Formato", {exact:true}).selectOption("epub");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cover.first().click();
  await page.getByText("Segundo").waitFor();
  assert.equal(await opening.count(), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click("Buscar en el libro");
  await page.getByLabel("Texto a buscar").fill("primero");
  await click("Buscar coincidencias");
  await page.locator("nav .item").first().click();
  await page.waitForFunction(() => CSS.highlights.get("ink1")?.size === 1);
  await click("Anotaciones");
  await page.getByText("Mi apunte", { exact: false }).waitFor();
  assert.equal(await page.locator(".record").count(), 2);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await click("Biblioteca");
  await cover.last().waitFor();
  assert.equal(await returning.count(), 0);
  assert.equal(await page.getByLabel("Formato", {exact:true}).inputValue(), "epub");
  await btn("Limpiar");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(()=>window.rangeBytes=0);
  await cover.last().click();
  await opening.waitFor();
  await page.locator("article canvas").waitFor();
  const transfer=await page.evaluate(()=>window.rangeBytes);
  assert(transfer>0&&transfer<2*1024**2,"Transferencia inicial inesperada de PDF: "+transfer);
  console.log("OK apertura parcial de PDF",transfer);
  await opening.waitFor({ state: "detached" });
  console.log("OK apertura EPUB y PDF, error de NAS y movimiento reducido");
  assert.ok(
    await page.locator("article canvas").evaluate((c) => c.width > 100),
  );
  async function checkPdfFit(count = 1) {
    await page.waitForFunction((count) => {
      const reader = document.querySelector("article.pdf");
      const pages = reader.querySelectorAll(".sheet");
      if (pages.length !== count) return false;
      // The 300 × 400 test pages can also be width-limited in a spread.
      const gap = count > 1 ? parseFloat(getComputedStyle(reader).columnGap) : 0;
      const height = Math.min(reader.clientHeight, (reader.clientWidth - gap) / count * 4 / 3);
      return [...pages].every(
        (sheet) => Math.abs(sheet.clientHeight - height) <= 1,
      );
    }, count);
    const geometry = await page.locator("article.pdf").evaluate((reader) => {
      const area = reader.getBoundingClientRect();
      const sheets = [...reader.querySelectorAll(".sheet")];
      const first = sheets[0].getBoundingClientRect();
      const last = sheets.at(-1).getBoundingClientRect();
      return {
        noOverflow:
          reader.scrollWidth === reader.clientWidth &&
          reader.scrollHeight === reader.clientHeight,
        noGutter: reader.offsetWidth === reader.clientWidth,
        centered:
          Math.abs(first.left + last.right - area.left - area.right) < 1,
        aligned: sheets.every((sheet) => {
          const canvas = sheet.querySelector("canvas").getBoundingClientRect();
          const layer = sheet
            .querySelector(".textLayer")
            .getBoundingClientRect();
          return ["top", "left", "bottom", "right"].every(
            (key) => Math.abs(canvas[key] - layer[key]) < 1,
          );
        }),
      };
    });
    assert.deepEqual(geometry, {
      noOverflow: true,
      noGutter: true,
      centered: true,
      aligned: true,
    });
  }
  await checkPdfFit();
  await checkReaderBars("pdf");
  await btn("Yachay Intelligence");
  await btn("Resumen");
  await ai.getByText(/^Resumir/).click();
  await ai.locator(".citation").first().getByText(/Página/).waitFor();
  await btn("Cerrar menú de lectura");
  console.log("OK Intelligence PDF con referencia");

  await click("Opciones de lectura");
  assert.equal(await page.locator(".effectPicker [aria-pressed=true]").innerText(),"Giro");
  assert.equal(await page.getByLabel("Duración del efecto").inputValue(),"250");
  assert.equal(await page.getByLabel("Intensidad del efecto").inputValue(),"125");
  console.log("OK preferencias de paso de página aplicadas al lector EPUB y PDF");
  await click("Hoja 3D");
  await page.getByLabel("Duración del efecto").fill("600");
  await click(studio);
  await click("Pergamino");
  await page.getByLabel("Línea de progreso").uncheck();
  await click("Entrar en modo inmersivo");
  await page.locator("main.immersive").waitFor();
  assert.equal(await page.locator(".focusLine").count(),0);
  await page.mouse.move(420, 380);
  await page.mouse.wheel(0, 120);
  const snapshot = await page.locator(".leafScene canvas").elementHandle();
  assert(await snapshot.evaluate(el=>el.width>0));
  await page.waitForFunction(() => document.querySelector("footer input").value === "2");
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(() => document.querySelector("footer input").value === "1");
  await page.locator(".leafScene").waitFor({state:"detached"});
  assert.equal(await snapshot.evaluate(el=>el.width),0);
  await snapshot.dispose();
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !window.full);
  await click("Opciones de lectura");
  await click(studio);
  await click("Liso");
  await page.getByLabel("Línea de progreso").check();
  await click("‹ Opciones de lectura");
  await click("Fundido");
  await page.getByLabel("Duración del efecto").fill("100");
  await click("Opciones de lectura");
  console.log("OK giro PDF interrumpible, textura e inmersión sin línea");
  const pdfView = page.locator("article.pdf");
  async function wheelTo(delta, number) {
    await pdfView.hover();
    const started = performance.now();
    await page.mouse.wheel(0, delta);
    await page.waitForFunction((n) => {
      const input = document.querySelector("footer input");
      return !input.disabled && input.valueAsNumber === n;
    }, number);
    assert.equal(await page.locator("main.controlsIdle").count(), 1);
    console.log("RUEDA ms", number, Math.round(performance.now() - started));
  }
  await pdfView.hover();
  await page.mouse.wheel(0, -120);
  await page.mouse.wheel(120, 0);
  await pdfView.dispatchEvent("wheel", { deltaY: 120, ctrlKey: true });
  await pdfView.dispatchEvent("wheel", { deltaY: 1 });
  assert.equal(await page.locator("footer input").inputValue(), "1");
  const originalCanvas = await pdfView.locator("canvas").elementHandle();
  await wheelTo(120, 2);
  await wheelTo(-120, 1);
  assert.ok(await originalCanvas.evaluate(el => el.isConnected));
  await originalCanvas.dispose();
  await checkPdfFit();
  console.log("OK rueda PDF en ambos sentidos y límite inicial");
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/pdf-ajustado.png" });
  await page.setViewportSize({ width: 760, height: 540 });
  await checkPdfFit();
  await click("Lectura sin distracciones");
  await checkPdfFit();
  await click("Mostrar controles");
  await checkPdfFit();
  await page.setViewportSize({ width: 1160, height: 780 });
  await checkPdfFit();
  await click("Ampliar zoom");
  assert.equal(await page.locator(".readerScale span").innerText(), "111%");
  await page.waitForFunction(() => {
    const el = document.querySelector("article.pdf");
    return el.scrollHeight > el.clientHeight;
  });
  await click("Opciones de lectura");
  await click("Ajustar al ancho");
  await page.waitForFunction(() => {
    const el = document.querySelector("article.pdf");
    return (
      el.scrollWidth === el.clientWidth && el.scrollHeight > el.clientHeight * 1.5
    );
  });
  await page.locator("article.pdf").hover();
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(
    () => document.querySelector("article.pdf").scrollTop > 0,
  );
  assert.equal(await page.locator("footer input").inputValue(), "1");
  await pdfView.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await wheelTo(120, 2);
  assert.equal(await pdfView.evaluate((el) => el.scrollTop), 0);
  await wheelTo(-120, 1);
  assert.ok(
    await pdfView.evaluate(
      (el) => el.scrollHeight - el.clientHeight - el.scrollTop <= 1,
    ),
  );
  console.log("OK rueda en los bordes del PDF ampliado");
  await click("Opciones de lectura");
  await click("Ajustar a la página");
  await checkPdfFit();
  console.log(
    "OK PDF centrado sin barras, cambio de tamaño, enfoque, zoom y ajuste al ancho",
  );
  await click("Voz, diccionario y OCR");
  await page.getByLabel("Palabra en español").fill("libro");
  await click("Consultar palabra");
  await page.locator("nav ol li").first().waitFor();
  await click("Leer página");
  await page.waitForFunction(() =>
    window.lastSpeech.text.includes("Hola Folio"),
  );
  await click("Reconocer página (OCR)");
  const recognized = await page
    .getByLabel("Texto reconocido")
    .inputValue({ timeout: 45000 });
  console.log("OCR", recognized);
  assert.match(recognized, /Hola/i);
  await click("Voz, diccionario y OCR");
  console.log("OK diccionario y OCR");
  await click("Miniaturas");
  await page.locator(".mini canvas").first().waitFor();
  if (process.env.BENTO) await page.locator("nav.readerMenu").screenshot({path:"docs/v1.0.0/miniaturas.png"});
  await click("Cerrar menú de lectura");
  await page.locator(".readerMenu").waitFor({state:"detached"});
  await click("Opciones de lectura");
  await click("Hoja 3D");
  await page.getByLabel("Duración del efecto").fill("600");
  await click("Doble página");
  await page.waitForFunction(
    () => document.querySelectorAll("article.pair canvas").length === 2,
  );
  await wheelTo(120, 3);
  await page.locator(".spreadFront[data-side=right] canvas").waitFor({state:"attached"});
  await page.locator(".spreadBack[data-side=left] canvas").waitFor({state:"attached"});
  assert(await pdfView.locator("canvas").evaluate(el=>el.getBoundingClientRect().right <= innerWidth/2));
  assert.ok(
    await page
      .getByRole("button", { name: "Siguiente", exact: true })
      .isDisabled(),
  );
  await wheelTo(-120, 1);
  await page.locator(".spreadBack[data-side=right] canvas").waitFor({state:"attached"});
  await page.locator(".spreadScene").waitFor({state:"detached"});
  await page
    .locator("article.pair .slot[data-index='0'] .textLayer span")
    .first()
    .waitFor();
  await click("Opciones de lectura");
  await checkPdfFit(2);
  console.log("OK doble página PDF con texto seleccionable");
  await click("Desplazamiento continuo");
  await page.waitForFunction(
    () => document.querySelectorAll(".slot").length === 3,
  );
  await pdfView.hover();
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(
    () => document.querySelector("article.flow").scrollTop > 0,
  );
  assert.equal(await page.locator("footer input").inputValue(), "1");
  await page.evaluate(()=>window.dispatchEvent(new Event("yachay-minimized")));
  assert(await page.locator("article.flow canvas").count()>0);
  await page.evaluate(()=>window.dispatchEvent(new Event("yachay-restored")));
  await pdfView.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.locator("article.flow .slot[data-index='2'] canvas").waitFor();
  console.log("OK restauración del PDF continuo");
  await page.waitForFunction(
    () => document.querySelector("footer input").value === "3",
  );
  await page.locator("article").evaluate((el) => (el.scrollTop = 0));
  await page.waitForFunction(
    () => document.querySelector("footer input").value === "1",
  );
  await annotate(".textLayer span");
  await click("Buscar en el libro");
  await page.getByLabel("Texto a buscar").fill("Hola Folio");
  await click("Buscar coincidencias");
  await page.locator("nav .item").first().click();
  console.log("OK notas, búsqueda, marcadores y subrayados en EPUB y PDF");
  console.log(
    "OK portadas, autor, índice, tipografía, enfoque, progreso y PDF",
  );
  await btn("Biblioteca");
  await returning.waitFor();
  assert.equal(await returning.getAttribute("data-book"), await cover.last().evaluate(el=>el.closest("[data-book]").dataset.book));
  await page.keyboard.press("Shift");
  assert.equal(await returning.count(), 0);
  console.log("OK retorno al carrusel y cuadrícula, interrupción y movimiento reducido");
  await chooseView("Lista");
  await btn("Libro siguiente");
  await page.locator(".readingSlide").click();
  await opening.waitFor();
  await page.keyboard.press("Shift");
  assert.equal(await opening.count(), 0);
  await page.locator("article.pdf canvas").first().waitFor();
  await page.evaluate(() => localStorage.setItem("yachay.bookClose", JSON.stringify({effect:"none"})));
  await btn("Biblioteca");
  await page.locator(".readingSlide").waitFor();
  assert.equal(await returning.count(), 0);
  await page.evaluate(() => localStorage.removeItem("yachay.bookClose"));
  await chooseView("Cuadrícula");
  console.log("OK retomar EPUB y PDF desde el carrusel");
  await btn("Cuaderno");
  const cards = page.locator(".journal article");
  await cards.first().waitFor();
  const originalNotebookSize = page.viewportSize();
  await page.setViewportSize({width:760,height:540});
  const settleSidebar = () => page.locator(".shelf").evaluate(async el => {
    el.getBoundingClientRect();
    await Promise.all(el.getAnimations().map(animation=>animation.finished));
  });
  await settleSidebar();
  const bar = page.locator(".journalBar");
  const before = await bar.boundingBox();
  const notebookContent = page.locator(".journalContent");
  await page.getByRole("button", {name:"Cuaderno",exact:true}).focus();
  await page.keyboard.press("F6");
  assert(await notebookContent.evaluate(el => document.activeElement === el));
  const moved = await notebookContent.evaluate(el=>{ el.scrollTop=300; return el.scrollTop; });
  assert.equal(await page.locator(".shelf").evaluate(el=>el.scrollTop),0);
  assert(moved>0 && Math.abs((await bar.boundingBox()).y-before.y)<1);
  await page.screenshot({path:"docs/v1.0.0/cuaderno-compacto.png"});
  const tabs = page.locator(".journalBar .switches");
  const fixedTabs = await tabs.boundingBox();
  await btn("Gráfico de libros");
  assert.deepEqual(await tabs.boundingBox(), fixedTabs);
  await btn("Anotaciones");
  assert.equal(await notebookContent.evaluate(el=>el.scrollTop),0);
  await page.setViewportSize(originalNotebookSize);
  await cards.first().getByText("Editar").click();
  await page
    .getByLabel("Nota del cuaderno")
    .fill("Un pasaje para revisar #lectura");
  await click("Guardar nota");
  await page
    .getByLabel("Etiqueta del cuaderno")
    .selectOption({ label: "#lectura" });
  await click("Exportar a Obsidian");
  await page.waitForFunction(
    () => window.vault?.length === 2 && window.vault[0][1].includes("#lectura"),
  );
  await click("Limpiar filtros");
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/cuaderno.png" });
  await cards.first().getByText("Vincular").click();
  await page.getByLabel("Buscar anotación").fill("Hola Folio");
  await page.locator(".candidate").first().click();
  await page.locator(".relation").nth(1).waitFor();
  await btn("Biblioteca");
  await btn("Cuaderno");
  await page.locator(".relation").nth(1).waitFor();
  await settleSidebar();
  const wideTabs = await tabs.boundingBox();
  await btn("Gráfico de libros");
  assert.deepEqual(await tabs.boundingBox(), wideTabs);
  await page.locator(".node").first().click();
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/grafico.png" });
  await page.locator(".pair").first().click();
  if ((await cards.count()) !== 2) throw Error("Relación incorrecta");
  await click("Exportar a Obsidian");
  await page.waitForFunction(
    () =>
      window.vault?.length === 3 &&
      window.vault.slice(0, 2).every((f) => f[1].includes("#Nota ")),
  );
  await page.locator(".relation button").first().click();
  await btn("Quitar vínculo");
  await page.getByText("Vínculo eliminado.").waitFor();
  if (await page.locator(".relation").count()) throw Error("Vínculo residual");
  console.log("OK vínculos, persistencia, gráfico, Obsidian y desvinculación");
  await page.getByLabel("Buscar en el cuaderno").fill("pasaje");
  await cards.first().getByText("Abrir").click();
  await page.locator("main > .readerTop button[aria-label=Biblioteca]:enabled").waitFor();
  await btn("Biblioteca");
  await page.getByText("Un pasaje para revisar #lectura").waitFor();
  console.log("OK Cuaderno y Obsidian");
  if(optional("paraphrase-multilingual-MiniLM-L12-v2/onnx/model_quantized.onnx")) {
  await btn("Explorar");
  const panel = page
    .locator("details")
    .filter({ hasText: "Índice de texto completo" });
  await panel.locator("summary").click();
  await btn("Elegir carpeta del NAS");
  await btn("Actualizar índice");
  await page
    .getByText(/Libros actualizados · 2 de 2/)
    .waitFor({ timeout: 120000 });
  assert.deepEqual(await page.evaluate(() => window.writes), [0, 1]);
  await btn("Actualizar índice");
  await page.getByText(/Libros actualizados · 0 de 0/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.writes), [0, 1]);
  await page.evaluate(() => (window.rev[1] = "two"));
  await btn("Actualizar índice");
  await page
    .getByText(/Libros actualizados · 1 de 1/)
    .waitFor({ timeout: 30000 });
  assert.deepEqual(await page.evaluate(() => window.writes), [0, 1, 1]);
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/indice.png" });
  await panel.locator("summary").click();
  async function indexedPassage(query, bookId) {
    await page.getByRole("button", { name: /Solo texto completo/ }).click();
    await page.getByLabel("Idea para buscar").fill(query);
    await btn("Buscar idea");
    const result = page
      .locator('.matches article[data-book="' + bookId + '"]')
      .filter({ hasText: query })
      .first();
    await result.waitFor({ timeout: 20000 });
    if (process.env.BENTO && bookId === 0)
      await page.screenshot({ path: "docs/v1.0.0/fragmento.png" });
    await result.getByText("Abrir pasaje").click();
    await page.waitForFunction(
      (q) =>
        Array.from(CSS.highlights.get("found") || []).some((r) =>
          r.toString().includes(q),
        ),
      query,
    );
    await btn("Biblioteca");
    await btn("Explorar");
  }
  await indexedPassage("Segundo", 0);
  await indexedPassage("Hola Folio", 1);
  await panel.locator("summary").click();
  await btn("Indexar solo Viaje al faro");
  await page
    .getByText(/Libros actualizados · 1 de 1/)
    .waitFor({ timeout: 30000 });
  assert.deepEqual(await page.evaluate(() => window.writes), [0, 1, 1, 0]);
  await btn("Eliminar índice de Viaje al faro");
  await btn("Confirmar limpieza");
  await page.getByText("Limpieza completada.").waitFor();
  assert.equal(
    await page.evaluate(() => Object.keys(window.savedIndex).length),
    1,
  );
  await btn("Vaciar índice");
  await btn("Confirmar limpieza");
  await page.getByText("Limpieza completada.").waitFor();
  assert.equal(
    await page.evaluate(() => Object.keys(window.savedIndex).length),
    0,
  );
  console.log(
    "OK indexación EPUB/PDF, actualización incremental, búsqueda, apertura con resaltado y limpieza",
  );
  await btn("Biblioteca");
  await page.setViewportSize({ width: 760, height: 540 });
  await btn("Contraer barra lateral");
  await page.reload();
  await page.getByRole("button", { name: "Expandir barra lateral" }).waitFor();
  await btn("Configuración");
  await page.getByRole("heading", { name: "Configuración" }).waitFor();
  await btn("Expandir barra lateral");
  await page.waitForFunction(
    () => document.querySelector(".rail").offsetWidth === 182,
  );
  await btn("Biblioteca");
  assert.ok(
    await page
      .locator(".rail")
      .evaluate((node) => node.scrollWidth <= node.clientWidth),
  );
  console.log("OK preferencia al recargar y ventana mínima");
  await page.evaluate(() => (sessionStorage.graphDemo = "1"));
  await page.reload();
  await btn("Cuaderno");
  await btn("Gráfico de libros");
  await page.locator(".node.topic").first().waitFor();
  assert.equal(await page.locator(".node").count(), 13);
  assert.equal(await page.locator(".pair").count(), 6);
  await bentoTest("red");
  await page.setViewportSize({ width: 1320, height: 900 });
  await page.waitForTimeout(220);
  if (process.env.BENTO) await page.screenshot({ path: "docs/v1.0.0/red.png" });
  const zoom = page.locator(".zoom .graph-scale"),
    level = await zoom.textContent();
  assert.ok(
    await zoom.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        el.previousElementSibling.getBoundingClientRect().right <= r.left &&
        el.nextElementSibling.getBoundingClientRect().left >= r.right
      );
    }),
  );
  const wheelRegion = page.locator(".stage");
  await wheelRegion.hover();
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(
    (level) =>
      document.querySelector(".zoom .graph-scale").textContent !== level,
    level,
  );
  await btn("Ajustar vista");
  await btn("Acercar");
  assert.notEqual(await zoom.textContent(), level);
  await btn("Alejar");
  await btn("Ajustar vista");
  const stage = page.locator(".stage"),
    pos = await stage.boundingBox();
  const world = page.locator(".world");
  const transform = await world.getAttribute("style");
  const drag = async (x, y) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 34, y + 21, { steps: 6 });
    await page.mouse.up();
  };
  await drag(pos.x + 10, pos.y + 10);
  assert.notEqual(transform, await world.getAttribute("style"));
  const node = page.locator(".node b").first(),
    start = await node.boundingBox();
  await drag(start.x + 15, start.y + 15);
  assert.ok((await node.boundingBox()).x > start.x + 25);
  await btn("Restablecer gráfico");
  await btn("Etiquetas");
  assert.equal(await page.locator(".topic").count(), 0);
  await btn("Etiquetas");
  await btn("Vínculos");
  assert.equal(await page.locator(".pair").count(), 0);
  await page.locator('.node[data-id="#mar"]').click();
  await page.locator(".relations .tag").click();
  assert.equal(await cards.count(), 3);
  await btn("Sugerencias");
  await page.locator(".suggestions article").first().waitFor();
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/sugerencias.png" });
  await page
    .locator(".suggestions article")
    .first()
    .getByText("Vincular")
    .click();
  await page.getByText("Vínculo creado.").waitFor();
  await btn("Gráfico de libros");
  await page.locator(".pair").nth(6).waitFor();
  await page.locator('.node[data-id="#memoria"]').click();
  await page.locator(".relations .tag").click();
  await cards.first().getByText("Editar").click();
  await page.getByLabel("Nota del cuaderno").fill("El recuerdo permanece.");
  await click("Guardar nota");
  await btn("Gráfico de libros");
  await page.locator(".pair").nth(6).waitFor();
  assert.equal(await page.locator(".topic").count(), 3);
  assert.equal(await page.locator('.node[data-id="#memoria"]').count(), 0);
  console.log("OK red global, zoom, arrastre, etiquetas y sugerencias locales");
  await btn("Autores");
  assert.equal(await page.locator(".authorNode").count(), 9);
  await btn("Conceptos");
  await page.locator(".conceptNode").first().waitFor();
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/conceptos.png" });
  await page.locator('.authorNode[data-id="author:carl sagan"]').click();
  await page.locator(".relations .facet").click();
  assert.equal(await page.locator(".matches article").count(), 1);
  assert.equal(
    await page.locator(".matches article").first().getAttribute("data-book"),
    "2",
  );
  await btn("Gráfico de libros");
  await btn("Conceptos");
  await page.locator(".conceptNode").first().click();
  await page.locator(".relations .facet").click();
  await page.locator(".matches article").first().waitFor();
  await btn("Ver todos los temas");
  await page
    .getByLabel("Idea para buscar")
    .fill("Animales que viven lejos de la superficie del mar");
  await btn("Buscar idea");
  const hits = page.locator(".matches article");
  await page.waitForFunction(
    () =>
      document.querySelector(".feedback") &&
      !document.querySelector(".feedback button"),
    null,
    { timeout: 120000 },
  );
  console.log(
    "Semántica",
    await page.locator(".feedback").textContent(),
    (await hits.allTextContents()).slice(0, 2),
  );
  assert.equal(await hits.first().getAttribute("data-book"), "1");
  if (process.env.BENTO)
    await page.screenshot({ path: "docs/v1.0.0/semantica.png" });
  await page.getByLabel("Libro de referencia").selectOption("2");
  await btn("Recomendar libros");
  await page.locator(".matches article").first().waitFor();
  assert.equal(
    await page.locator('.matches article[data-book="2"]').count(),
    0,
  );
  assert.equal(await hits.first().getAttribute("data-book"), "3");
  await bentoTest("recomendaciones");
  await page.getByLabel("Libro de referencia").selectOption("notes");
  await btn("Recomendar libros");
  await hits.first().waitFor();
  assert.ok((await hits.count()) > 0);
  assert.equal(
    await page
      .locator(".matches article")
      .filter({ hasText: "Abrir pasaje" })
      .count(),
    0,
  );
  await page
    .getByLabel("Idea para buscar")
    .fill("A coral reef deep in the ocean");
  await page.getByLabel("Idea para buscar").press("Enter");
  await hits.first().waitFor();
  assert.equal(await hits.first().getAttribute("data-book"), "1");
  console.log("OK recomendaciones por anotaciones y búsqueda bilingüe");
  console.log("OK modelo multilingüe, temas, autores y recomendaciones");
  const engines = () => page.workers().filter(w => w.url().includes("inference.worker"));
  assert.equal(engines().length, 1);
  if (process.env.CHECK_IDLE) {
    await engines()[0].waitForEvent("close", { timeout: 100000 });
    assert.equal(engines().length, 0);
    console.log("OK liberación del modelo local tras la inactividad");
  }
  } else console.log("Sin módulo semántico, se omiten las pruebas de exploración e índice");
} finally {
  await browser?.close();
  server.httpServer.close();
}
