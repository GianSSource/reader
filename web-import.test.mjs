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
    localStorage["folio.welcome.1"] = "seen";
    sessionStorage.folioStart = "library";
    window.calls = [];
    let cancel;
    window.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      unregisterCallback: () => {},
      convertFileSrc: () => "",
      invoke: async (cmd, args) => {
        if (cmd === "library" || cmd === "shelves") return [];
        if (cmd === "details") return {};
        if (cmd === "web_cancel") {
          cancel("Descarga cancelada.");
          return;
        }
        if (cmd !== "web_import") return null;
        const { url } = args;
        window.calls.push(url);
        if (url.includes("?s="))
          return {
            url,
            html: '<script>window.ran=true</script><img src="https://invalid.test/a"><a class="title" href="/book/quijote/">Don Quijote</a><a href="javascript:alert(1)">PDF</a><a href="https://example.org/bad.exe">Descargar</a>',
          };
        if (url.endsWith("/book/quijote/"))
          return {
            url,
            html: '<h1>Don Quijote</h1><a href="/download.php?t=1&amp;d=X"><input value="epub"></a><a href="/download.php?t=2"><input value="pdf"></a><a class="title" href="/book/otro/">Otro</a>',
          };
        if (url.endsWith("/slow"))
          return new Promise((resolve, reject) => (cancel = reject));
        return { duplicate: false, path: "test.epub", kind: "epub" };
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
  assert.deepEqual(errors, []);
  console.log(
    "OK búsqueda, fichas, formatos, enlaces inertes, cancelación y reintento",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
