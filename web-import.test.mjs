import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 760, height: 540 } });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    localStorage["yachay.sidebar.1.Principal"] = JSON.stringify({items:["home","all","fav","history","manga","audio","notebook","stats","smart","discover","offline","collections"]});
    localStorage["folio.welcome.1"] = "seen";
    sessionStorage.folioStart = "library";
    window.calls = [];
    let cancel;
    const destination = {
      path: "Predeterminada",
      free: 1000000000,
      online: true,
      stale: 8000,
      partials: 9000,
      layout: "flat",
      custom: false,
      removed: 0,
    };
    const library = sessionStorage.recommendations
      ? [1, 2].map((id) => ({
          id,
          title: id === 1 ? "Don Quijote" : "La Galatea",
          kind: "epub",
          fav: id === 1,
          pos: 0,
          total: 0,
          notes: 0,
          seconds: 0,
        }))
      : [];
    window.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      unregisterCallback: () => {},
      convertFileSrc: () => "",
      invoke: async (cmd, args) => {
        if (cmd === "library") return structuredClone(library);
        if (cmd === "shelves") return [];
        if (cmd === "details")
          return {
            ...(sessionStorage.recommendations
              ? {
                  2: JSON.stringify({
                    title: "La Galatea",
                    author: "Cervantes",
                    indexed8: true,
                  }),
                }
              : {}),
            1: JSON.stringify({
              title: "Don Quijote",
              author: "Cervantes",
              indexed8: true,
            }),
          };
        if (cmd === "download_storage") {
          if (args.action === "choose") {
            destination.path = "NAS de prueba";
            destination.custom = true;
          }
          if (args.action === "reset") {
            destination.path = "Predeterminada";
            destination.custom = false;
          }
          if (["flat", "series", "author"].includes(args.action))
            destination.layout = args.action;
          if (args.action === "clean") {
            destination.removed = destination.stale;
            destination.partials -= destination.stale;
            destination.stale = 0;
          }
          return structuredClone(destination);
        }
        if (cmd === "web_cancel") {
          cancel("Descarga cancelada.");
          return;
        }
        if (cmd !== "web_import" && cmd !== "web_catalog") return null;
        const { url } = args;
        window.calls.push(url);
        if (
          url.endsWith("/transient.epub") &&
          window.calls.filter((x) => x === url).length === 1
        )
          throw "TEMP|Prueba de conexión";
        if (url.endsWith("/full.epub")) throw "Espacio insuficiente";
        if (
          url === "https://example.org/opds" ||
          url.startsWith("https://example.org/find?")
        ) {
          const publications = ["es", "es", "en"].map((language, i) => ({
            metadata: {
              title: "Mar",
              author: { name: "Sol" },
              language,
              publisher: "Editorial " + i,
            },
            links: [
              {
                type: "application/epub+zip",
                rel: "http://opds-spec.org/acquisition",
                href: "/mar" + i + ".epub",
              },
              {
                type: "application/pdf",
                rel: "http://opds-spec.org/acquisition",
                href: "javascript:alert(1)",
              },
            ],
          }));
          return {
            url,
            html: JSON.stringify({
              metadata: { title: "Catálogo JSON" },
              publications,
              links: [{ rel: "search", templated: true, href: "/find{?q}" }],
            }),
          };
        }
        if (url.includes("query=Mar")) throw Error("No disponible");
        if (url.includes("query=Frenar"))
          return new Promise((resolve, reject) => (cancel = reject));
        if (url === "https://example.org/catalog")
          return {
            url,
            html: '<feed xmlns="http://www.w3.org/2005/Atom"><title>Pruebas</title><entry><title>Ejemplo</title><author><name>Autor</name></author><link rel="http://opds-spec.org/acquisition/open-access" type="application/epub+zip" href="/demo.epub"/><link rel="http://opds-spec.org/acquisition" type="application/pdf" href="javascript:alert(1)"/></entry></feed>',
          };
        if (url.startsWith("https://www.gutenberg.org/ebooks/search.opds/"))
          return {
            url,
            html: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Orgullo</title><content>Jane Austen</content><link rel="subsection" href="/ebooks/1342.opds"/></entry></feed>',
          };
        if (url.endsWith("/1342.epub3.images")) throw "EXPIRED|Enlace caducado";
        if (
          url.endsWith("/1342.opds") &&
          window.calls.some((x) => x.endsWith("/1342.epub3.images"))
        )
          return {
            url,
            html: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Orgullo</title><link type="application/epub+zip" rel="http://opds-spec.org/acquisition" href="/ebooks/1342.epub.noimages"/></entry></feed>',
          };
        if (url.endsWith("/1342.opds"))
          return {
            url,
            html: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Orgullo</title><author><name>Jane Austen</name></author><link type="application/epub+zip" rel="http://opds-spec.org/acquisition" href="https://www.gutenberg.org/ebooks/1342.epub3.images"/></entry></feed>',
          };
        if (
          url.endsWith("/fail.epub") &&
          window.calls.filter((x) => x === url).length === 1
        )
          throw Error("fallo de prueba");
        if (url.includes("?s=") || url.includes("/genero/"))
          return {
            url,
            html: '<script>window.ran=true</script><img src="https://invalid.test/a"><article><a class="title" href="/book/quijote/">Don Quijote</a><a href="/autor/cervantes/">Cervantes</a><img class="cover" src="https://invalid.test/img.jpg"/></article><a href="javascript:alert(1)">PDF</a><a href="https://example.org/bad.exe">Descargar</a>',
          };
        if (url.endsWith("/book/quijote/"))
          return {
            url,
            html: '<h1>Don Quijote</h1><div id="sinopsis">Una aventura de caballería.</div><div id="autor"><a>Cervantes</a></div><a href="/download.php?t=1&amp;d=X"><input value="epub"></a><a href="/download.php?t=2"><input value="pdf"></a><a class="title" href="/book/otro/">Otro</a>',
          };
        if (url.endsWith("/slow"))
          return new Promise((resolve, reject) => (cancel = reject));
        const duplicate = library.length > 0;
        if (!duplicate)
          library.push({
            id: 1,
            title: "Don Quijote",
            kind: "epub",
            pos: 0,
            total: 0,
            seconds: 0,
            notes: 0,
            fav: false,
          });
        return { id: 1, duplicate, path: "test.epub", kind: "epub" };
      },
    };
  });
  await page.goto(server.resolvedUrls.local[0]);
  const dialog = page.getByRole("dialog", { name: "Descargar desde la web" });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Importar");
  await click("Desde la web");
  await dialog.getByRole("textbox").fill("don quijote");
  await dialog.getByRole("button", { name: "Buscar", exact: true }).click();
  const links = dialog.locator(".results button");
  await links.first().waitFor();
  assert.equal(await links.count(), 1);
  assert(!(await page.evaluate(() => window.ran)));
  await links.first().click();
  assert.deepEqual(await dialog.locator(".tag").allTextContents(), [
    "EPUB",
    "PDF",
  ]);
  assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await links.first().click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(() => window.calls.at(-1)),
    "https://ww3.lectulandia.com/download.php?t=1&d=X",
  );
  await click("Importar");
  await click("Desde la web");
  await click("Enlace HTTPS");
  await dialog.getByRole("textbox").fill("https://example.org/slow");
  await click("Abrir enlace");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await dialog.getByText("Descarga cancelada.").waitFor();
  await dialog.getByRole("textbox").fill("https://example.org/test.epub");
  await click("Abrir enlace");
  await dialog.waitFor({ state: "hidden" });
  const requests = await page.evaluate(() => window.calls.length);
  await click("Descubre");
  const discover = page.locator(".discover");
  await discover.getByText("Explora por género").waitFor();
  assert.equal(await page.evaluate(() => window.calls.length), requests);
  assert(await discover.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await click("Clásicos");
  await discover.getByText("Título en tu biblioteca").waitFor();
  assert.equal(await discover.locator("img").count(), 0);
  await click("Biblioteca");
  await click("Descubre");
  await discover.locator(".hit").click();
  await discover.getByText("Una aventura de caballería.").waitFor();
  await click("EPUB");
  await discover.getByText("Ya estaba en tu biblioteca").waitFor();
  await discover.getByText("Leer ahora").waitFor();
  await click("Volver");
  await click("Nueva búsqueda");
  await discover.getByRole("textbox").fill("don quijote");
  await click("Buscar");
  await discover.locator(".hit").waitFor();
  await click("Enlace HTTPS");
  await discover.getByRole("textbox").fill("https://example.org/slow");
  await click("Abrir enlace");
  await click("Cancelar");
  await discover.getByText("Descarga cancelada.").waitFor();
  await discover.getByRole("textbox").fill("http://example.org/test");
  await click("Abrir enlace");
  await discover
    .getByRole("alert")
    .getByText(/HTTPS válida/)
    .waitFor();
  await click("Gutenberg");
  await discover.getByRole("textbox").fill("Austen");
  await click("Buscar");
  await discover.locator(".hit").click();
  await click("EPUB");
  await discover.getByText("Ya estaba en tu biblioteca").waitFor();
  await click("Descargas");
  assert(
    await page.evaluate(() =>
      window.calls.some((x) => x.endsWith("/1342.epub.noimages")),
    ),
  );
  await click("Pausar cola");
  await click("Enlace HTTPS");
  for (const n of ["primero", "otro", "ultimo"]) {
    await discover
      .getByRole("textbox")
      .fill("https://example.org/" + n + ".epub?token=no-guardar");
    await click("Abrir enlace");
  }
  await click("Descargas");
  assert(
    !(await page.evaluate(() =>
      localStorage["yachay.queue.v1"].includes("no-guardar"),
    )),
  );
  await click("Priorizar ultimo");
  await click("Cancelar otro");
  await click("Biblioteca");
  await click("Descubre");
  await discover.getByRole("button", {name:"Reanudar cola", exact:true}).waitFor();
  await click("Biblioteca");
  await click("Más módulos");
  await page.locator(".sideTools[open]").getByRole("button",{name:"Descargas", exact:true}).click();
  await click("Reanudar cola");
  await page.waitForFunction(() =>
    window.calls.some((url) => url.includes("primero.epub")),
  );
  assert.deepEqual(
    await page.evaluate(() =>
      window.calls
        .filter((u) => u.includes("no-guardar"))
        .map((u) => new URL(u).pathname),
    ),
    ["/ultimo.epub", "/primero.epub"],
  );
  await discover.getByText(/Cola vacía/).waitFor();
  assert(
    !(await page.evaluate(() =>
      localStorage["yachay.downloads.v1"].includes("no-guardar"),
    )),
  );
  await page.reload();
  await click("Descubre");
  await click("Descargas");
  await discover.getByText("ultimo", { exact: true }).waitFor();
  await click("Borrar historial");
  await click("Confirmar borrado");
  assert.equal(
    await page.evaluate(() => localStorage["yachay.downloads.v1"]),
    "[]",
  );
  await click("Enlace HTTPS");
  await discover.getByRole("textbox").fill("https://example.org/fail.epub");
  await click("Abrir enlace");
  await discover.getByText(/fallo de prueba/).waitFor();
  await click("Descargas");
  await click("Reintentar");
  await discover.getByText("Añadido", { exact: true }).waitFor();
  assert.equal(
    await page.evaluate(
      () => window.calls.filter((u) => u.endsWith("/fail.epub")).length,
    ),
    2,
  );
  console.log(
    "OK Gutenberg, cola, prioridad, historial local, privacidad y reintento",
  );
  await click("OPDS");
  await discover.getByRole("textbox").fill("https://example.org/catalog");
  await click("Abrir catálogo");
  await click("Guardar fuente");
  await discover.locator(".hit").click();
  assert.equal(await discover.locator(".files button").count(), 1);
  await click("Descargas");
  await click("Pausar cola");
  await click("Descargas");
  await click("EPUB");
  await page.reload();
  await click("Descubre");
  await click("Descargas");
  await discover.getByText("Ejemplo", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await click("Reanudar cola");
  await discover.getByText(/Cola vacía/).waitFor();
  assert.equal(
    await page.evaluate(() => window.calls[0]),
    "https://example.org/demo.epub",
  );
  await page
    .locator(".transferNotice")
    .getByText(/Añadido/)
    .waitFor();
  await click("Avisos activos");
  await click("OPDS");
  await click("Quitar fuente");
  await click("Enlace HTTPS");
  await discover.getByRole("textbox").fill("https://example.org/slow");
  await click("Abrir enlace");
  await click("Descargas");
  await click("Pausar descarga");
  await discover.getByText(/En pausa/).waitFor();
  await page.reload();
  await click("Descubre");
  await click("Descargas");
  await discover.getByText(/En pausa/).waitFor();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await click("Reanudar descarga");
  await click("Cancelar");
  await discover.getByText(/Cola vacía/).waitFor();
  assert.equal(await page.locator(".transferNotice").count(), 0);
  console.log("OK OPDS, recuperación de cola, pausa individual y avisos");
  await click("OPDS");
  await discover.getByRole("textbox").fill("https://example.org/opds");
  await click("Abrir catálogo");
  await click("Guardar fuente");
  await discover.locator(".hit").first().click();
  assert.equal(await discover.locator(".files button").count(), 1);
  await click("Añadir a deseos");
  await click("Conjunta");
  await click("Favorita example.org/opds");
  await click("example.org/opds");
  await discover.getByRole("textbox").fill("Mar");
  await click("Buscar");
  await discover.getByText(/Gutenberg.*No disponible/).waitFor();
  await discover.locator(".edition").filter({ hasText: "Editorial 0" }).click();
  await click("Volver a resultados");
  assert.equal(
    await discover.locator("article").filter({ hasText: "Mar" }).count(),
    2,
  );
  assert(
    await page.evaluate(() =>
      window.calls.includes("https://example.org/find?q=Mar"),
    ),
  );
  await discover.getByRole("textbox").fill("Frenar");
  await click("Buscar");
  await click("Cancelar Gutenberg");
  await discover.getByText(/Gutenberg.*Cancelada/).waitFor();
  assert(await discover.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await page.reload();
  await click("Descubre");
  await click("Conjunta");
  assert.equal(
    await discover
      .getByRole("button", { name: "Favorita example.org/opds" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await click("Mis deseos · 1");
  await click("Quitar de deseos Mar");
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  console.log(
    "OK JSON OPDS, ediciones, favoritos, deseos, cancelación y fallos aislados",
  );
  await page.evaluate(() => (sessionStorage.recommendations = "1"));
  await page.reload();
  await click("Descubre");
  await click("Conjunta");
  await discover.getByText(/La Galatea/).waitFor();
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  console.log("OK recomendaciones de biblioteca sin consultas externas");
  await click("Descargas");
  await click("Cambiar carpeta");
  await discover.getByText("NAS de prueba", { exact: true }).waitFor();
  await click("Autor y saga");
  await page.waitForFunction(
    () =>
      document.querySelector('.discover button[aria-pressed="true"]') !== null,
  );
  assert.equal(
    await discover
      .getByRole("button", { name: "Autor y saga" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await discover.getByRole("button", { name: /Limpiar temporales/ }).click();
  await click("Confirmar limpieza");
  await discover.getByText(/Espacio recuperado/).waitFor();
  await click("Usar predeterminada");
  await click("Enlace HTTPS");
  const send = async (file) => {
    await discover
      .getByRole("textbox")
      .fill("https://example.org/" + file + ".epub");
    await click("Abrir enlace");
  };
  await send("transient");
  await send("full");
  await discover.getByText("Espacio insuficiente").waitFor();
  await click("Descargas");
  await discover.getByText(/Cola vacía/).waitFor();
  assert.deepEqual(
    await page.evaluate(() => window.calls.map((url) => new URL(url).pathname)),
    ["/transient.epub", "/full.epub", "/transient.epub"],
  );
  console.log(
    "OK almacenamiento, limpieza confirmada, reintentos no bloqueantes y errores permanentes",
  );
  assert.deepEqual(errors, []);
  console.log(
    "OK Descubre, exploración, búsqueda, navegación, fichas, duplicados, enlaces y cancelación",
  );
  console.log(
    "OK búsqueda, fichas, formatos, enlaces inertes, cancelación y reintento",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
