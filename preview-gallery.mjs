import { chromium } from "playwright-core";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await chromium.launch({ channel: "msedge", headless: true, ignoreDefaultArgs: ["--hide-scrollbars"] });
try {
  const page = await browser.newPage({
    viewport: { width: 1160, height: 780 },
  });
  page.setDefaultTimeout(6000);
  page.on("pageerror", console.error);
  await page.addInitScript(() => {
    const titles = [
      "El atlas de las mareas",
      "La casa de las aves",
      "Polvo de estrellas",
      "Bajo el río",
      "Ceniza",
      "La última frontera",
      "Eclipse lunar",
      "Los mapas perdidos",
      "Norte",
      "Espejos de invierno",
      "El viajero nocturno",
      "Mundos de cristal",
      "La ciudad dormida",
      "La memoria del aire",
      "Otoño",
      "Viento del sur",
      "La noche de los faros",
    ];
    const books = titles.map((title, id) => ({
      title,
      id,
      total: 20,
      pos: id ? 0 : 6,
      fav: id === 4,
      kind: id % 2 ? "pdf" : "epub",
      notes: 3,
    }));
    const data = {},images={};window.coverReads=0;
    for (const b of books) {
      const color = [
        "#b8422a",
        "#395865",
        "#4e5340",
        "#cc9b63",
        "#623447",
        "#39528b",
        "#b58b78",
      ][b.id % 7];
      const art =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 540"><rect width="360" height="540" fill="' +
        color +
        '"/><rect x="13" y="13" width="334" height="514" stroke="#fae0af" stroke-opacity=".7" fill="none"/><text x="180" y="59" font-family="Georgia" letter-spacing="3" text-anchor="middle" fill="#fff2da">INÉS ALDANA</text><circle cx="180" cy="306" r="96" fill="#f5ca89"/>' +
        Array.from(
          { length: 19 },
          (_, i) =>
            '<path d="M 0 ' +
            (320 + i * 10) +
            ' q 80 -60 180 0 t 180 0 v 35 H0Z" fill="#1e3844" stroke="#d7c8aa" stroke-width="2"/>',
        ).join("") +
        '<text x="180" y="131" text-anchor="middle" font-size="34" fill="#ffebd1" font-family="Georgia">' +
        b.title.split(" ").slice(0, 3).join(" ") +
        '</text><text x="180" y="172" text-anchor="middle" font-size="34" fill="#ffebd1" font-family="Georgia">' +
        b.title.split(" ").slice(3).join(" ") +
        "</text></svg>";
      images[b.id]="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(art);data[b.id] = JSON.stringify({
        title: b.title,
        indexed8:true,year:"2025",publisher:"Ediciones Norte",summary:"Un viaje a las islas del norte y una carta que lleva años esperando respuesta.",author: "Inés Aldana",
        cover:"local:"+b.id,
        collections: ["Lecturas de verano"],
        category: "Novela",
      });
    }
    window.__TAURI_INTERNALS__ = {
      invoke: async (cmd,args) => cmd==="load_cover"?(window.coverReads++,images[args.id]):
        cmd === "library"
          ? books
          : cmd === "details"
            ? data
            : cmd === "shelves"
              ? ["Lecturas de verano"]
              : null,
    };
  });
  await page.goto(server.resolvedUrls.local[0]);
  mkdirSync("docs/v0.9.3", { recursive: true });
  const views = page.getByRole("button", { name: "Cambiar vista" });
  async function selectView(name) {
    await views.click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  }
  async function testScroll(name) {
    const shelf = page.locator(".shelf");
    const controls = shelf.locator(".libraryHeading h1, .filters, .viewTrigger, .plus");
    const positions = () => controls.evaluateAll((items) => items.map((el) => el.getBoundingClientRect().top));
    const before = await positions();
    assert.equal(before.length, 4);
    await shelf.locator(".libraryHeading h1").hover();
    await page.mouse.wheel(0, 160);
    await page.waitForFunction(() => document.querySelector(".shelf").scrollTop > 0);
    const scrollTop = await shelf.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    assert.ok(scrollTop > 0);
    assert.deepEqual(await positions(), before);
    await views.click();
    await page.getByRole("menuitemradio", {name: "Lista"}).waitFor();
    assert.equal(await shelf.evaluate((el) => el.scrollTop), scrollTop);
    if (name === "lista") {
      await page.waitForTimeout(200);
      await page.screenshot({path: "docs/v0.9.3/cabecera-fija.png"});
    }
    await page.keyboard.press("Escape");
    await page.getByRole("button", {name:"Importar", exact: true}).click();
    await page.getByRole("button", {name:"Importar carpeta"}).click({trial:true});
    await page.keyboard.press("Escape");
    await page.getByLabel("Formato", {exact:true}).click({trial:true});
    assert.deepEqual(await positions(), before);
    assert.equal(await shelf.evaluate((el) => el.scrollTop), scrollTop);
    await shelf.evaluate((el) => (el.scrollTop = 0));
    console.log("OK cabecera fija y menús", name);
  }
  for (const [label, name] of [
    ["Galería", "galeria"],
    ["Estantería", "estanteria"],
  ]) {
    await selectView(label);
    await page.locator(".volume img").waitFor();
    await page.waitForTimeout(580);
await page.waitForFunction(()=>document.querySelector(".volume img")?.naturalWidth>0)
if(label==="Galería")assert.equal(await page.evaluate(()=>window.coverReads),1);
    const viewer = page.locator(".exhibit");
    const activeTitle = viewer.locator(".volume img");
    const first = await activeTitle.getAttribute("alt");
    await viewer.hover();
    await page.mouse.wheel(0, 120);
    await page.waitForFunction(title => document.querySelector(".volume img")?.alt !== title, first);
    const second = await activeTitle.getAttribute("alt");
    assert.equal(second, "La casa de las aves");
    for (const selector of [".volume", ".legend, .film-title"]) {
      const motion = await viewer.locator(selector).evaluate(el => {
        const style = getComputedStyle(el);
        return [style.animationName, style.getPropertyValue("--direction").trim()];
      });
      assert.deepEqual(motion, ["folioBookEnter", "1"]);
    }
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(title => document.querySelector(".volume img")?.alt === title, first);
    assert.equal(await viewer.evaluate(el => el.style.getPropertyValue("--direction")), "-1");
    await viewer.dispatchEvent("wheel", { deltaY: 120, ctrlKey: true });
    assert.equal(await activeTitle.getAttribute("alt"), first);
    await page.waitForTimeout(200);
    await viewer.evaluate(el => {
      for (const deltaX of [-10, -24, -65, -42, -12])
        el.dispatchEvent(new WheelEvent("wheel", {deltaX, cancelable: true}));
    });
    assert.equal(await activeTitle.getAttribute("alt"), "La noche de los faros");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await viewer.dispatchEvent("wheel", {deltaY: 1, deltaMode: 1});
    assert.equal(await activeTitle.getAttribute("alt"), first);
    assert.equal(await viewer.locator(".volume").evaluate(el => getComputedStyle(el).animationName), "none");
    assert.equal(await page.locator(".shelf").evaluate(el => el.scrollTop), 0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForTimeout(420);
    console.log("OK rueda, sentido, inercia y movimiento reducido", name);
    await page.screenshot({ path: "docs/v0.9.3/" + name + ".png" });
    await page.setViewportSize({ width: 760, height: 540 });
    await page.waitForTimeout(300);await page.screenshot({path:"docs/v0.9.3/"+name+"-compact.png"})
    assert.ok(
      await page
        .locator(".shelf")
        .evaluate((x) => x.scrollWidth <= x.clientWidth),
    );
    const exhibit = page.locator(".exhibit");
    const rect = await exhibit.boundingBox();
    const cover = await exhibit.locator(".volume img").boundingBox();
    assert.ok(cover && cover.width > 100 && cover.height > 150);
    assert.ok(rect.y + rect.height <= page.viewportSize().height);
    assert.ok(rect.y + rect.height >= page.viewportSize().height - 16);
    // Simular contenido adicional para probar la cabecera fija.
    await exhibit.evaluate(el => el.style.minHeight = "700px");
    await testScroll(name);
    await exhibit.evaluate(el => el.style.removeProperty("min-height"));
    await page.setViewportSize({ width: 1160, height: 780 });
  }
  await selectView("Cuadrícula");
  const card = page.locator(".readingCard");
  await card.locator("img").waitFor();
  assert.match(await card.innerText(), /Capítulo 7 de 20/);
  assert.equal(await card.locator("progress").evaluate(el => el.value), 0.35);
  for (const width of [1160, 760]) {
    await page.setViewportSize({ width, height: 780 });
    await page.waitForTimeout(420);
    assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth));
    const firstCover = await page.locator(".grid .cover").first().boundingBox();
    const banner = await card.boundingBox();
    assert.ok(firstCover.y - banner.y - banner.height >= 16);
    await page.screenshot({ path: "docs/v0.9.3/continuar-" + width + ".png" });
  }
  await page.setViewportSize({ width: 1160, height: 780 });
  async function testWheel(view) {
    const count = card.locator(".recentCount");
    await card.hover();
    await page.mouse.wheel(0, 120);
    await page.waitForFunction(() => document.querySelector(".recentCount")?.innerText === "2 / 10");
    const motion = await card.locator(".readingInfo").evaluate(el => {
      const style = getComputedStyle(el);
      return [style.animationName !== "none", style.getPropertyValue("--direction").trim()];
    });
    assert.deepEqual(motion, [true, "1"]);
    assert.equal(await count.innerText(), "2 / 10");
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(() => document.querySelector(".recentCount")?.innerText === "1 / 10");
    await card.evaluate(el => {
      for (const deltaX of [10, 20, 40, 20, 15, 5]) {
        el.dispatchEvent(new WheelEvent("wheel", {deltaX, cancelable: true}));
      }
    });
    assert.equal(await count.innerText(), "2 / 10");
    await card.dispatchEvent("wheel", {deltaY: -1, deltaMode: 1});
    assert.equal(await count.innerText(), "1 / 10");
    await card.dispatchEvent("wheel", { deltaY: 120, ctrlKey: true });
    assert.equal(await count.innerText(), "1 / 10");
    assert.equal(await page.locator(".shelf").evaluate(el => el.scrollTop), 0);
    console.log("OK rueda del carrusel", view);
  }
  await testWheel("cuadrícula");
  const previous = card.getByRole("button", {name: "Libro anterior"});
  const next = card.getByRole("button", {name: "Libro siguiente"});
  await previous.click();
  assert.equal(await card.locator(".recentCount").innerText(), "10 / 10");
  await next.click();
  assert.match(await card.innerText(), /El atlas de las mareas/);
  await next.press("ArrowRight");
  assert.match(await card.innerText(), /La casa de las aves/);
  assert.match(await card.innerText(), /Página 1 de 20/);
  assert.equal(await card.locator("progress").evaluate(el => el.value), 0.05);
  await testScroll("cuadricula");
  await selectView("Lista");
  await page.locator(".rows .card").first().waitFor();
  assert.match(await card.innerText(), /La casa de las aves/);
  await previous.press("ArrowLeft");
  assert.match(await card.innerText(), /El atlas de las mareas/);
  await testWheel("lista");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await next.click();
  assert.equal(await card.locator(".readingInfo").evaluate(el => getComputedStyle(el).animationName), "none");
  await previous.click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForTimeout(420);
  await page.screenshot({path:"docs/v0.9.3/carrusel-lista.png"});
  await testScroll("lista");
  await page.screenshot({path: "docs/v0.9.3/lista.png"});
  await views.click();
  await page.waitForTimeout(200);
  await page.screenshot({path:"docs/v0.9.3/vistas.png",clip: {x:834,y:32,width:326,height:268}});
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Tema oscuro"}).click();
  await page.mouse.move(600, 90);
  await page.screenshot({path:"docs/v0.9.3/lista-oscura.png"});
  await page.getByRole("button", {name: "Expandir barra lateral"}).click();
  await page.waitForTimeout(300);
  await testScroll("lista oscura con barra expandida");
  await selectView("Estantería");
  await page.reload();
  await page.locator(".cinema").waitFor();
  console.log("OK vistas y persistencia");
} finally {
  await browser.close();
  server.httpServer.close();
}
