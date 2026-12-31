import { chromium } from "playwright-core";
import { preview } from "vite";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const out = process.env.MANGA_OUT || "docs/v1.1.1";
mkdirSync(out, { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1240, height: 850 },
  });
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", (e) => {
    console.log(e);
    errors.push(e);
  });
  const sheet = process.env.MANGA_ART
    ? readFileSync(process.env.MANGA_ART).toString("base64")
    : "";
  await page.addInitScript((data) => {
    localStorage["folio.welcome.1"] = "seen";
    localStorage.theme = "arrakis";
    localStorage.pdfPageDuration = "500";
    sessionStorage.folioStart = "library";
    const books = [],
      details = {},
      art = [];
    const ready = (async () => {
      const im = new Image();
      if (data) {
        im.src = "data:image/png;base64," + data;
        await im.decode();
      }
      for (let i = 0; i < 6; i++) {
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = i < 4 ? 600 : 620;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = ["tomato", "teal", "violet", "brown", "grey", "navy"][
          i
        ];
        ctx.fillRect(0, 0, 512, 620);
        if (data)
          ctx.drawImage(
            im,
            512 * (i % 3),
            512 * Math.floor(i / 3),
            512,
            512,
            0,
            0,
            512,
            canvas.height,
          );
        art.push(canvas.toDataURL("image/jpeg", 0.94));
      }
      const pano = document.createElement("canvas");
      pano.width = 800;
      pano.height = 360;
      art.push(pano.toDataURL());
      for (const [i, title] of [
        "Sol de ceniza",
        "Marea",
        "Nexo",
        "Hojas",
      ].entries()) {
        for (let v = 1; v <= [6, 3, 4, 2][i]; v++) {
          const id = books.length + 1;
          books.push({
            id,
            title: title + " · Tomo " + v,
            kind: ["cbz", "cbr", "cb7", "cbt"][i],
            pos: v === 1 ? (i === 0 ? 1 : 6) : 0,
            total: v === 1 ? 7 : 0,
            fav: false,
            seconds: 0,
            notes: 0,
          });
          details[id] = JSON.stringify({
            title: books.at(-1).title,
            author: ["Aki Sora", "Nami Ito", "Rei Kuro", "Yuki Ren"][i],
            series: title,
            volume: String(v),
            cover: art[i],
            indexed8: true,
          });
        }
      }
    })();
    window.__TAURI_INTERNALS__ = {
      convertFileSrc: () => "",
      invoke: async (cmd, args) => {
        await ready;
        if (cmd === "preferences")
          return {
            profiles: ["Principal"],
            name: "Principal",
            sync: "",
            folders: [],
            portable: false,
          };
        if (cmd === "library") return structuredClone(books);
        if (cmd === "details") return details;
        if (cmd === "shelves" || cmd === "activity") return [];
        if (cmd === "update") {
          if(window.failSave) throw Error("Prueba de escritura");
          Object.assign(
            books.find((b) => b.id === args.id),
            args,
          );
          return;
        }
        if (cmd === "manga_read") {
          if (args.index == null)
            return new TextEncoder().encode(
              JSON.stringify(
                (args.id === 2 ? Array.from({ length: 5000 }, (_, i) => i + 1) : [10, 1, 2, 3, 4, 5, 6]).map((n, i) => ({
                  index: i,
                  name: n + ".jpg",
                })),
              ),
            ).buffer;
          if(window.failPage === args.index) throw Error("Prueba de desconexión");
          const index = args.id === 2 ? 4 : [6, 0, 5, 4, 5, 4, 5][args.index];
          return (await fetch(art[index])).arrayBuffer();
        }
        return null;
      },
    };
  }, sheet);
  await page.goto(server.resolvedUrls.local[0]);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const snap = async (name) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: out + "/" + name + ".png" });
  };
  await click("Manga");
  await page.locator(".mangaShelf .poster img").waitFor();
  await page.mouse.move(600, 20);
  await snap("01-editorial");
  await click("Portadas");
  await snap("02-portadas");
  await click("Series");
  await snap("03-series");
  await click("Editorial");
  await click("Retomar");
  const img = page.locator(".screen > .panels img");
  await img.nth(1).waitFor();
  await snap("04-lector");
  await page.keyboard.press("F6");
  assert(await page.getByLabel("Volver a Manga").evaluate(e=>e===document.activeElement));
  const settings=page.getByLabel("Ajustes de manga");
  await settings.click();
  assert.equal(await settings.getAttribute("aria-expanded"),"true");
  await page.keyboard.press("Escape");
  assert(await settings.evaluate(e=>e===document.activeElement && e.getAttribute("aria-expanded")==="false"));
  await page.evaluate(()=>{window.failPage=4;window.failSave=true;});
  await click("Ajustes de manga");
  const direction = page.getByLabel("Lectura de derecha a izquierda");
  await direction.uncheck();
  assert((await img.first().boundingBox()).x < (await img.nth(1).boundingBox()).x);
  await direction.check();
  await page.getByLabel("Recortar márgenes blancos").check();
  await page.locator(".opts input:enabled").nth(2).waitFor();
  await click("Ajustes de manga");
  await page.locator(".tap").dblclick();
  await page.waitForFunction(()=>document.querySelector(".screen > .panels").style.width==="200%");
  await page.locator(".tap").dblclick();
  await page.waitForFunction(()=>document.querySelector(".screen > .panels").style.width==="100%");
  assert.deepEqual(await img.evaluateAll((els) => els.map((e) => e.alt)), [
    "Página 2",
    "Página 3",
  ]);
  assert(
    (await img.nth(0).boundingBox()).x > (await img.nth(1).boundingBox()).x,
  );
  await page.mouse.move(400, 390);
  await page.mouse.wheel(0, 120);
  await page.getByRole("alert").waitFor();
  assert.equal(await img.first().getAttribute("alt"), "Página 2");
  await page.evaluate(()=>{window.failPage=null;});
  await click("Reintentar");
  await page.locator(".spreadScene").waitFor({ state: "attached" });
  await page.evaluate(()=>{window.failSave=false;});
  await click("Reintentar guardado");
  await page.locator(".saveWarning").waitFor({state:"detached"});
  console.log("OK foco, recuperación de página y reintento de progreso");
  await page.locator(".spreadScene").waitFor({ state: "detached" });
  assert.equal(await img.first().getAttribute("alt"), "Página 4");
  await page.keyboard.press("ArrowLeft");
  await page.locator('.screen > .panels img[alt="Página 6"]').waitFor();
  await page.locator(".top button[aria-pressed=true]:enabled").waitFor();
  await page.keyboard.press("ArrowLeft");
  await page.locator('img[alt="Página 7"]').first().waitFor();
  assert.equal(await img.count(), 1);
  await page.locator(".leafScene").waitFor({ state: "detached" });
  await page.mouse.move(420, 8);
  await click("Una página");
  await page.locator('.mReader button[aria-pressed="true"]:enabled').waitFor();
  await page.keyboard.press("ArrowRight");
  await page.locator('.screen > .panels img[alt="Página 6"]').waitFor();
  await page.locator(".leafScene").waitFor({state:"detached"});
  await page.mouse.move(450,8);
  await snap("06-individual");
  await click("Vertical");
  await page.locator(".vertical img").first().waitFor();
  await snap("05-vertical");
  await page.keyboard.press("PageDown");
  await page.waitForFunction(()=>document.querySelector(".bottom input").value==="7");
  await click("Doble");
  await page.locator(".top button[aria-pressed=true]:enabled").waitFor();
  await page.mouse.move(400, 390);
  await page.mouse.wheel(0, 120);
  await page.locator(".mReader strong").filter({ hasText: "Tomo 2" }).waitFor();
  await img.first().waitFor();
  assert.equal(await img.count(), 1);
  // Exercise the real vertical observer on a long simulated volume.
  await page.mouse.move(500, 10);
  await click("Vertical");
  const strip = page.locator(".panels.vertical");
  await strip.locator("img").first().waitFor();
  const jump = async (number) => {
    await page.locator(".bottom input").evaluate((input, n) => {
      input.value = String(n);
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, number);
    await strip.locator('img[alt="Página ' + number + '"]').waitFor();
  };
  for (const n of [4800, 5, 4999, 500, 2300]) {
    await jump(n);
    assert(await strip.locator("img").count() <= 6);
  }
  await page.keyboard.press("PageDown");
  await strip.locator('img[alt="Página 2301"]').waitFor();
  await strip.evaluate((el) => {
    const slot = el.children[2300];
    el.scrollTop = slot.offsetTop + slot.offsetHeight * 0.38;
  });
  const fraction = () => strip.evaluate((el) => {
    const slot = el.children[2300];
    return (el.scrollTop - slot.offsetTop) / slot.offsetHeight;
  });
  await page.waitForTimeout(120);
  assert(Math.abs(await fraction() - 0.38) < 0.005);
  await page.keyboard.press("Escape");
  await page.locator(".mangaShelf").waitFor();
  await page.setViewportSize({width: 800, height: 600});
  await page.locator('.mangaShelf .hero[data-book="2"]').waitFor();
  await click("Retomar");
  await strip.locator('img[alt="Página 2301"]').waitFor();
  assert(Math.abs(await fraction() - 0.38) < 0.005, "Reabrir en la misma viñeta");
  await page.setViewportSize({width: 1100, height: 760});
  await page.waitForTimeout(180);
  assert(Math.abs(await fraction() - 0.38) < 0.005, "Mantener la viñeta al redimensionar");
  const setHidden = (hidden) => page.evaluate(value => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await setHidden(true);
  assert.equal(await strip.locator("img").count(), 0);
  await setHidden(false);
  await strip.locator('img[alt="Página 2301"]').waitFor();
  assert(Math.abs(await fraction() - 0.38) < 0.005);
  console.log("OK liberar páginas al ocultar y restaurar al volver");
  console.log("OK 5000 páginas, saltos, caché vertical y reanudación tras cambio de ventana");
  await page.keyboard.press("Escape");
  await page.locator(".mangaShelf").waitFor();
  await page.setViewportSize({ width: 760, height: 540 });
  for (const name of ["Series", "Portadas", "Editorial"]) {
    await click(name);
    assert(
      await page
        .locator(".shelf")
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "OK Manga, cuatro formatos simulados, tres vistas, doble RTL, hoja 3D, panorama, vertical, siguiente tomo y retorno",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
