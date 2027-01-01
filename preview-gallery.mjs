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
    localStorage["yachay.sidebar.1.Principal"] = JSON.stringify({items:["home","all","fav","history","manga","audio","notebook","stats","smart","discover","offline","collections"]});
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
      seconds: 600+id*67,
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
        series:b.id<3?"Mareas":"",volume:["10","2","1"][b.id],
        isbn:b.id===5||b.id===6?"9780140328721":"",
        cover:"local:"+b.id,
        collections: ["Lecturas de verano"],
        category: "Novela",
      });
    }
    // Silent PCM fixture for playback, seeking and resume.
    const wav=new Uint8Array(44+8000*60).fill(128);
    const view=new DataView(wav.buffer);
    for(const [offset,text] of [[0,"RIFF"],[8,"WAVEfmt "],[36,"data"]])wav.set(new TextEncoder().encode(text),offset);
    for(const [offset,value] of [[4,wav.length-8],[16,16],[24,8000],[28,8000],[40,wav.length-44]])view.setUint32(offset,value,true);
    for(const [offset,value] of [[20,1],[22,1],[32,1],[34,8]])view.setUint16(offset,value,true);
    const clip=URL.createObjectURL(new Blob([wav],{type:"audio/wav"}));
    let tracks=[];
    if(sessionStorage.largeCatalog){
      for(let id=books.length;id<500;id++){
        const title="Libro "+id;
        books.push({...books[0],id,title,total:0});
        data[id]=JSON.stringify({title,author:"Prueba",cover:"local:"+id,indexed8:true});
        images[id]=images[id%17];
      }
      data[490]="{";
      window.inFlight=window.peak=0;
    }
    window.__TAURI_INTERNALS__ = {
      convertFileSrc:()=>clip,
      invoke: async (cmd,args) => cmd==="preferences"?{profiles:["Principal"],name:"Principal",sync:"NAS de prueba",folders:[],portable:false}:
      cmd==="check_updates"?(window.checks=(window.checks||0)+1,window.failUpdate?Promise.reject("offline"):{available:true,tag:"v1.1.1"}):
      cmd==="open_version"?(window.openedVersion=args,true):
      cmd==="maintain"?["Biblioteca revisada",false]:
      cmd==="speech"?[]:
      cmd==="sync_profile"?(window.shared=args,[3,{leading:"1.9",stock:"linen",readerMargin:"56",theme:"venecia-alt",unknown:"ignored"}]):
      cmd==="audio_list"?structuredClone(tracks):
      cmd==="add_audio"?(tracks.push({id:1,title:"El atlas de las mareas",position:0,duration:0}),1):
      cmd==="audio_save"?(Object.assign(tracks[0],args),true):
      cmd==="audio_remove"?(tracks=[],true):
      cmd==="batch_catalog"?(window.updated=args,true):
        cmd==="highlight"?[0,"Las mareas también guardan la memoria de la costa."]:
        cmd==="activity"?Array.from({length:170},(_,i)=>{
          const d=new Date(); d.setDate(d.getDate()-i);
          return [i%17,d.toLocaleDateString("sv-SE"),i===0?600:i%5?i*11:0];
        }):
        cmd==="compare_books"?{groups:[[{id:3,path:"a.pdf"},{id:4,path:"b.pdf"}]],unavailable:1}:
        cmd==="load_cover"&&sessionStorage.largeCatalog?new Promise(resolve=>{
          window.coverReads++;window.peak=Math.max(window.peak,++window.inFlight);
          setTimeout(()=>{window.inFlight--;resolve(images[args.id])},25);
        }):cmd==="load_cover"?(window.coverReads++,images[args.id]):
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
  mkdirSync("docs/v1.0.0", { recursive: true });
  const hit=name=>page.getByRole("button",{name,exact:true}).click();
  const welcome=page.locator("dialog.welcome[open]");
  await welcome.waitFor();
  const initial = await page.evaluate(() => performance.getEntriesByType("resource").map(r=>r.name));
  assert(!initial.some(url=>/\/(pdfRuntime-|epub-|inference\.worker-|ort-wasm-)/.test(url)));
  console.log("OK arranque sin cargar los lectores ni la IA");
  const logo = welcome.locator(".identity img");
  await logo.evaluate(img => img.decode());
  assert.equal(await logo.getAttribute("src"), "/yachay.png");
  for (const [width,height] of [[760,540],[1160,780]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(250);
    assert(await welcome.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1));
    await page.screenshot({path:"docs/v1.0.0/bienvenida-"+width+".png"});
  }
  await hit("Ir a Inicio");
  await page.reload();
  await page.locator(".hero96 .jacket96").waitFor();
  assert.equal(await welcome.count(),0);
  console.log("OK bienvenida adaptable y primera ejecución");
  const navigation = page.locator(".shelf");
  const transitionCount = () => navigation.evaluate(el =>
    el.getAnimations().filter(a => a.id === "yachay-section").length);
  assert.equal(await transitionCount(), 0);
  await hit("Estadísticas");
  assert.equal(await transitionCount(), 1);
  await hit("Inicio");
  assert.equal(await transitionCount(), 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => !document.querySelector(".shelf").getAnimations().some(a => a.id === "yachay-section"));
  await hit("Estadísticas");
  assert.equal(await transitionCount(), 0);
  await hit("Inicio");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  console.log("OK navegación rápida, cancelación y movimiento reducido");
  assert.equal(await page.locator(".shelf").evaluate(el=>getComputedStyle(el).scrollbarWidth),"none");
  assert.equal(await page.getByLabel("Minutos diarios").evaluate(el=>getComputedStyle(el.selectedOptions[0],"::checkmark").display),"none");
  await page.getByLabel("Minutos diarios").selectOption("30");
  await page.getByText("33%",{exact:true}).waitFor();
  await page.screenshot({path:"docs/v1.0.0/inicio.png"});
  await hit("Libro siguiente");
  await page.locator(".hero96 .jacket96").click({button:"right"});
  const context = page.locator("dialog.menu96[open]");
  await context.waitFor();
  assert((await context.locator(".menuTitle").innerText()).trim());
  await context.screenshot({path:"docs/v1.0.0/contextual.png",animations:"disabled"});
  await hit("Ver ficha");
  await hit("Valorar con 4");
  await page.locator('.stars96 [aria-pressed=true]').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.updated),{ids:[1],fields:{rating:"4"}});
  await page.waitForFunction(() => document.querySelector(".sheet96 .jacket96 img")?.naturalWidth > 0);
  await page.screenshot({path:"docs/v1.0.0/ficha.png"});
  await page.keyboard.press("Escape");
  await page.locator(".hero96 .jacket96").click();
  assert.equal(await page.getByLabel("Valorar con 4").getAttribute("aria-pressed"),"true");
  await page.keyboard.press("Escape");
  await hit("Biblioteca inteligente");
  await page.locator(".smartCard").filter({hasText:"Mejor valorados"}).click();
  assert.equal(await page.locator(".smartRow").count(),1);
  await page.locator(".smartRow button").first().click({button:"right"});
  await hit("Ver ficha");
  await hit("Quitar valoración");
  await page.locator(".smartRow").waitFor({state:"detached"});
  await page.keyboard.press("Escape");
  await hit("Estadísticas");
  await page.locator(".cells96").waitFor();
  assert.equal(await page.getByLabel("Minutos diarios").inputValue(),"30");
  const captureData=async file=>{
    await page.mouse.move(4,4);
    for (const width of [760,1160]) {
      await page.setViewportSize({width,height:width===760?540:780});
      await page.waitForTimeout(320);
      assert(await page.locator(".shelf").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await page.screenshot({path:"docs/v1.0.0/"+file+width+".png"});
    }
  };
  await captureData("estadisticas-claro-");
  await hit("30 días");
  assert.equal(await page.locator(".trendBars i").count(),30);
  await hit("7 días");
  assert.equal(await page.locator(".trendBars i").count(),7);
  await hit("Tema oscuro");
  await captureData("estadisticas-oscuro-");
  await hit("Inicio");
  await captureData("inicio-oscuro-");
  await hit("Biblioteca inteligente");
  await captureData("colecciones-oscuro-");
  const filter = page.getByLabel("Buscar en catálogo");
  await filter.fill("Favoritos");
  assert.equal(await page.locator(".smartCard").count(),1);
  await filter.clear();
  await hit("Inicio");
  await hit("Ver estadísticas");
  await page.locator(".shelf").evaluate(el=>el.scrollTop=el.scrollHeight);
  assert.equal((await page.locator(".shelf").boundingBox()).y,(await page.locator(".prefHead").boundingBox()).y);
  await page.screenshot({path:"docs/v1.0.0/desglose.png"});
  await page.locator(".shelf").evaluate(el=>el.scrollTop=0);
  await hit("Ver historial");
  await page.locator(".entry6").first().waitFor();
  await captureData("historial-oscuro-");
  await hit("Mes anterior");
  assert(await page.locator(".entry6").count()>1);
  await hit("Hoy");
  assert.equal(await page.locator(".entry6").count(),1);
  assert.equal(await page.locator(".entry6 time").innerText(),"10 min");
  await hit("Ver todo el mes");
  await hit("Tema claro");
  await captureData("historial-claro-");
  console.log("OK períodos, calendario, selección del día, temas y ventana mínima");
  await page.setViewportSize({width:760,height:540});
  await hit("Inicio");
  await captureData("inicio-claro-");
  await hit("Biblioteca inteligente");
  await captureData("colecciones-claro-");
  await hit("Inicio");
  await page.setViewportSize({width:760,height:540});
  await page.screenshot({path:"docs/v1.0.0/compacto.png"});
  assert(await page.locator(".shelf").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.setViewportSize({width:1160,height:780});
  await hit("Audiolibros");
  await page.locator(".emptyAudio").waitFor();
  await page.screenshot({path:"docs/v1.0.0/audio-vacio.png"});
  await hit("Añadir audio");
  await hit("Reproducir audio");
  await page.getByLabel("Pausar audio").waitFor();
  await hit("Avanzar 15 segundos");
  await page.getByLabel("Velocidad de audio").selectOption("1.5");
  await page.getByLabel("Temporizador").selectOption("15");
  await page.screenshot({path:"docs/v1.0.0/audio.png"});
  await hit("Pausar audio");
  await page.setViewportSize({width:760,height:540});
  await page.waitForTimeout(300);
  assert(await page.locator(".audio97").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.screenshot({path:"docs/v1.0.0/audio-compacto.png"});
  assert.match(await page.locator(".audio97 .time").innerText(), /00:00:(2[0-9]|30) restantes/);
  await page.getByLabel("Buscar audiolibros").fill("xyz-no-existe");
  await hit("Limpiar búsqueda");
  await page.locator(".audio97 .track").waitFor();
  await page.setViewportSize({width:1160,height:780});
  await hit("Inicio");
  await hit("Audiolibros");
  assert(Number(await page.getByLabel("Posición de audio").inputValue())>=15);
  await hit("Reproducir audio");
  await page.getByLabel("Pausar audio").waitFor();
  await hit("Retirar El atlas de las mareas");
  await hit("Retirar");
  await page.locator(".audio97 .emptyAudio").waitFor();
  assert.equal(await page.getByLabel("Posición de audio").count(), 0);
  assert.equal(await page.locator(".audio97 .track").count(), 0);
  console.log("OK reproducción WAV, avance, pausa, reanudación y retirada");
  await hit("Biblioteca");
  await page.reload();
  console.log("OK Inicio, menú contextual, ficha, estrellas, metas y estadísticas");
  const views = page.getByRole("button", { name: "Cambiar vista" });
  async function selectView(name) {
    await views.click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  }
  async function testScroll(name) {
    const shelf = page.locator(".shelf");
    const title = shelf.locator(".libraryHeading h1 span");
    const size = await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    assert(Math.abs(size - Math.max(30, Math.min(43, page.viewportSize().width * 0.031))) < 0.01, name);
    assert(await title.evaluate(el => el.scrollWidth <= el.clientWidth + 1), name);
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
      await page.screenshot({path: "docs/v1.0.0/cabecera-fija.png"});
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
    await page.screenshot({ path: "docs/v1.0.0/" + name + ".png" });
    await page.setViewportSize({ width: 760, height: 540 });
    await page.waitForTimeout(300);await page.screenshot({path:"docs/v1.0.0/"+name+"-compact.png"})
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
  await selectView("Cover Flow 3D");
  const front=page.locator(".flowCover.front");
  await front.waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({path:"docs/v1.0.0/cover-flow.png"});
  await front.hover();
  await page.mouse.wheel(0,120);
  await page.waitForFunction(()=>document.querySelector(".flowCover.front").title==="La casa de las aves");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await front.getAttribute("title"),"El atlas de las mareas");
  await page.setViewportSize({width:760,height:540});
  await page.waitForTimeout(500);
  await page.screenshot({path:"docs/v1.0.0/flow-compact.png"});
  assert(await page.locator(".flow3d").evaluate(el => el.scrollHeight <= el.clientHeight + 1));
  await page.setViewportSize({width:1160,height:780});
  const press=name=>page.getByRole("button",{name,exact:true}).click();
  await press("Biblioteca inteligente");
  await press("Crear regla");
  await page.getByLabel("Nombre de la colección").fill("Novelas digitales");
  await page.locator(".smartDialog").getByLabel("Formato").selectOption("epub");
  await page.locator(".smartDialog").getByLabel("Campo").selectOption("category");
  await page.getByLabel("Contiene").fill("Novela");
  await page.locator(".ruleCount").getByText(/9 libros/).waitFor();
  await page.setViewportSize({width:760,height:540});
  const resultBox = await page.locator(".ruleCount").boundingBox();
  const saveBox = await page.locator(".smartDialog[open] .formActions").boundingBox();
  assert(resultBox.y + resultBox.height <= saveBox.y);
  await page.screenshot({path:"docs/v1.0.0/regla.png"});
  await press("Guardar regla");
  await page.setViewportSize({width:1160,height:780});
  await page.locator(".groupHero").waitFor();
  assert.equal(await page.locator(".smartRow").count(),9);
  await press("Volver");
  await page.waitForTimeout(400);
  await page.screenshot({path:"docs/v1.0.0/inteligente.png"});
  await press("Sagas");
  await page.locator(".smartCard").first().click();
  assert.match(await page.locator(".smartRow").first().innerText(),/Vol. 1 ·/);
  await press("Autores");
  await page.locator(".smartCard").first().click();
  await page.waitForTimeout(300);
  await page.screenshot({path:"docs/v1.0.0/autora.png"});
  assert.equal(await page.locator(".smartRow").count(),17);
  await press("Duplicados");
  assert.equal(await page.locator(".smartCard").count(),1);
  await press("Comparar archivos");
  await page.locator(".smartCard").nth(1).waitFor();
  await press("Edición múltiple");
  const shelf = page.locator(".shelf");
  await shelf.evaluate(el=>el.scrollTop=el.scrollHeight);
  await page.waitForTimeout(300);
  const head = await page.locator(".catalogHead").boundingBox();
  assert.equal(head.y,(await shelf.boundingBox()).y);
  const panel = await page.locator(".bulkFields").boundingBox();
  assert(panel.y >= head.y + head.height - 1, JSON.stringify({head,panel}));
  await shelf.evaluate(el=>el.scrollTop=0);
  await page.locator(".pickRow input").first().check();
  await page.locator(".pickRow input").nth(2).check();
  await page.locator(".bulkFields").getByLabel("Categoría",{exact:true}).fill("Ensayo");
  await page.screenshot({path:"docs/v1.0.0/edicion.png"});
  await press("Revisar cambios");
  await press("Aplicar cambios");
  await page.getByText("Fichas actualizadas · 2").waitFor();
  assert.deepEqual(await page.evaluate(()=>window.updated),{ids:[0,2],fields:{category:"Ensayo"}});
  await press("Automáticas");
  await page.locator(".smartCard").first().click();
  assert.equal(await page.locator(".smartRow").count(),7);
  await press("Biblioteca");
  await press("Biblioteca inteligente");
  await page.locator(".smartCard").filter({hasText:"Novelas digitales"}).click();
  await press("Eliminar regla");
  await press("Biblioteca");
  console.log("OK carrusel 3D, reglas persistentes, sagas, autores, duplicados y lote");
  await selectView("Cuadrícula");
  const card = page.locator(".readingCard");
  await card.locator("img").waitFor();
  const sampleCover = page.locator(".grid .cover").first();
  const plus = page.locator(".viewActions .plus");
  await plus.hover();
  await page.mouse.down();
  await page.waitForTimeout(120);
  assert.ok(await plus.evaluate(el => Number(getComputedStyle(el).scale) < 1));
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await sampleCover.hover();
  await page.waitForTimeout(280);
  const coverState = () => sampleCover.evaluate(el => [
    getComputedStyle(el).transform,
    getComputedStyle(el, "::before").animationName,
    getComputedStyle(el.closest(".card")).transitionProperty.includes("box-shadow"),
  ]);
  assert.deepEqual(await coverState(), ["matrix(1, 0, 0, 1, 0, -3)", "yachay-glint", true]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.deepEqual(await coverState(), ["none", "none", false]);
  await page.mouse.move(2, 2);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  console.log("OK pulsación, tarjeta, reflejo y movimiento reducido");
  assert.match(await card.innerText(), /Capítulo 7 de 20/);
  assert.equal(await card.locator("progress").evaluate(el => el.value), 0.35);
  for (const width of [1160, 760]) {
    await page.setViewportSize({ width, height: 780 });
    await page.waitForTimeout(420);
    assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth));
    const firstBook = page.locator(".grid .card").first();
    assert.equal(await firstBook.locator(".bookLabel").innerText(), "EPUB");
    assert(await firstBook.locator(".caption").evaluate(el => el.scrollHeight <= el.clientHeight + 1));
    const firstCover = await page.locator(".grid .cover").first().boundingBox();
    const banner = await card.boundingBox();
    assert.ok(firstCover.y - banner.y - banner.height >= 16);
    await page.screenshot({ path: "docs/v1.0.0/continuar-" + width + ".png" });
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
  await page.locator('[aria-label="Editar ficha"]').first().click();
  await page.locator(".editorial[open] .pairs").waitFor();
  await page.waitForTimeout(200);
  const image = page.locator(".editorial .coverFrame img");
  await image.evaluate(el=>el.decode());
  assert((await image.boundingBox()).width>90);
  await page.screenshot({path:"docs/v1.0.0/editar-ficha.png"});
  const body = page.locator(".editorial .formBody");
  const actions = page.locator(".editorial .formActions");
  const initialY = (await actions.boundingBox()).y;
  assert(await body.evaluate(el=>{el.scrollTop=el.scrollHeight;return el.scrollTop>0;}));
  assert.equal((await actions.boundingBox()).y,initialY);
  await press("Cerrar editor");
  await page.locator(".shelf").evaluate(el=>el.scrollTop=0);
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
  assert.equal(await page.locator(".rows .bookLabel").first().innerText(), "EPUB");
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
  await page.screenshot({path:"docs/v1.0.0/carrusel-lista.png"});
  await testScroll("lista");
  await page.screenshot({path: "docs/v1.0.0/lista.png"});
  await views.click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.viewMenu [aria-checked=true] svg').count(),1);
  await page.screenshot({path:"docs/v1.0.0/vistas.png",clip: {x:834,y:32,width:326,height:268}});
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Tema oscuro"}).click();
  await page.mouse.move(600, 90);
  await page.screenshot({path:"docs/v1.0.0/lista-oscura.png"});
  await page.keyboard.press("Control+k");
  await page.locator(".sideSearch.floating input").waitFor();
  await page.waitForTimeout(240);
  const searchBox=await page.locator(".sideSearch.floating").boundingBox();
  const filtersBox=await page.locator(".searchDock").boundingBox();
  assert(searchBox.x+searchBox.width < filtersBox.x && Math.abs(searchBox.y+searchBox.height/2-filtersBox.y-filtersBox.height/2)<1);
  await page.screenshot({path:"docs/v1.0.0/busqueda.png",clip:{x:0,y:0,width:400,height:170}});
  await page.keyboard.press("Escape");
  const settingsButton = page.locator(".rail-bottom");
  const gear = settingsButton.locator("svg");
  const center = ({x,y,width,height}) => [x + width/2, y + height/2];
  assert.deepEqual(center(await gear.boundingBox()), center(await settingsButton.boundingBox()));
  await page.getByRole("button", {name: "Expandir barra lateral"}).click();
  await page.waitForTimeout(350);
  assert(await page.locator(".sideSearch").evaluate(el=>{
    const centers = [...el.children].map(child=>{const r=child.getBoundingClientRect();return r.y+r.height/2;});
    return Math.max(...centers)-Math.min(...centers)<1 && el.scrollWidth<=el.clientWidth;
  }));
  const [gearX, gearY] = center(await gear.boundingBox());
  assert.equal(gearX, center(await page.locator(".rail-links button svg").first().boundingBox())[0]);
  assert.equal(gearY, center(await settingsButton.boundingBox())[1]);
  await testScroll("lista oscura con barra expandida");
  await selectView("Estantería");
  await page.reload();
  await page.locator(".cinema").waitFor();
  console.log("OK vistas y persistencia");
  await hit("Configuración");
  const prefPanel = page.locator(".preferences");
  await hit("Animaciones");
  const openEffect = page.getByLabel("Efecto de apertura");
  const closeEffect = page.getByLabel("Efecto de cierre");
  for (const width of [760, 1160]) {
    await page.setViewportSize({width, height:width===760?540:780});
    await page.waitForTimeout(300);
    assert(await prefPanel.evaluate(el=>el.scrollWidth <= el.clientWidth + 1));
    await page.screenshot({path:"docs/v1.0.0/animaciones-"+width+".png"});
  }
  await hit("Paso de página");
  const epubFx = page.getByLabel("Efecto de página EPUB");
  const pdfFx = page.getByLabel("Efecto de página PDF");
  const epubMs = page.getByLabel("Duración de página EPUB");
  const pdfMs = page.getByLabel("Duración de página PDF");
  const epubStrength = page.getByLabel("Intensidad de página EPUB");
  const pdfStrength = page.getByLabel("Intensidad de página PDF");
  const numbers = format => page.locator('section[aria-label="Paso de página '+format+'"] .frame > .samplePage em').allTextContents();
  assert.deepEqual(await numbers("EPUB"),["1"]);
  for (const format of ["EPUB", "PDF"]) {
    const other = format === "EPUB" ? "PDF" : "EPUB";
    const demo = page.getByRole("region", {name:"Paso de página " + format});
    const stage = demo.locator(".stage");
    for (const pair of [false, true]) {
      if (pair) await hit("Doble página " + format);
      await stage.hover();
      const top = await page.locator("main > .shelf").evaluate(el => el.scrollTop);
      const check = async expected => {
        await demo.locator(".count").filter({hasText:expected.join("–") + " de 6"}).waitFor();
        assert.deepEqual(await numbers(format), expected);
        assert.deepEqual(await numbers(other), ["1"]);
        assert.equal(await page.locator("main > .shelf").evaluate(el => el.scrollTop), top);
      };
      await page.mouse.wheel(0,120);
      await check(pair ? ["3","4"] : ["2"]);
      await page.mouse.wheel(0,-120);
      await check(pair ? ["1","2"] : ["1"]);
    }
    assert(await stage.evaluate(el => el.dispatchEvent(new WheelEvent("wheel", {
      deltaY:120, ctrlKey:true, cancelable:true, bubbles:true
    }))));
    await hit("Una página " + format);
  }
  console.log("OK rueda en ambas direcciones sin mover Configuración ni la otra vista previa");

  await hit("Doble página EPUB");
  assert.deepEqual(await numbers("EPUB"),["1","2"]);
  assert.deepEqual(await numbers("PDF"),["1"]);
  await hit("Página siguiente EPUB");
  assert.deepEqual(await numbers("EPUB"),["3","4"]);
  await hit("Página anterior EPUB");
  await hit("Doble página PDF");
  await hit("Página anterior PDF");
  assert.deepEqual(await numbers("PDF"),["5","6"]);
  await hit("Una página PDF");
  assert.deepEqual(await numbers("PDF"),["5"]);
  await hit("Doble página PDF");
  for (const width of [760,1160]) {
    await page.setViewportSize({width,height:width===760?540:780});
    await page.waitForTimeout(320);
    assert(await prefPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.screenshot({path:"docs/v1.0.0/paso-pagina-"+width+".png"});
  }
  async function checkLeaf(format, delta, before, after) {
    const demo = page.locator('section[aria-label="Paso de página '+format+'"]');
    await hit((delta > 0 ? "Página siguiente " : "Página anterior ") + format);
    const scene = demo.locator(".spreadScene");
    await scene.locator(".spreadBack").waitFor({state:"attached"});
    const faces = await scene.evaluate(node => [...node.querySelectorAll(".spreadSide")].map(side => {
      const index = side.dataset.side === "right" ? 1 : 0;
      return [side.dataset.side, side.querySelectorAll("em")[index].textContent];
    }));
    assert.deepEqual(faces, delta > 0
      ? [["left", before[0]], ["right", before[1]], ["left", after[0]]]
      : [["right", before[1]], ["left", before[0]], ["right", after[1]]]);
    assert.deepEqual(await numbers(format), after);
    await page.waitForFunction(node =>
      node.querySelector(".spreadBack")?.style.visibility === "visible" &&
      node.querySelector(".spreadFront")?.style.visibility === "hidden",
      await scene.elementHandle());
    if (delta > 0) await page.screenshot({path:"docs/v1.0.0/giro-doble-"+format+".png"});
    await scene.waitFor({state:"detached"});
  }
  for (const format of ["EPUB", "PDF"]) {
    await hit("Restablecer " + format);
    await hit("Doble página " + format);
    await page.getByLabel("Duración de página "+format).fill("600");
    await page.getByLabel("Efecto de página "+format).selectOption("curl");
    await page.locator(".leafScene").waitFor({state:"detached"});
    const before = await numbers(format);
    const next = (Number(before[0]) + 1) % 6 + 1;
    const after = [String(next), String(next+1)];
    await checkLeaf(format, 1, before, after);
    await checkLeaf(format, -1, after, before);
    await hit("Restablecer " + format);
    await hit("Doble página " + format);
  }
  console.log("OK una hoja, página fija y reverso en ambos sentidos para EPUB y PDF");
  await epubStrength.fill("125");
  await pdfStrength.fill("50");
  await epubMs.fill("600");
  await epubFx.selectOption("curl");
  await page.locator(".pageDemo .leafScene").waitFor();
  await hit("Página anterior EPUB");
  assert.equal(await page.locator(".pageDemo .leafScene").count(),1);
  await pdfMs.fill("500");
  await pdfFx.selectOption("slide");
  const pdfSurface = page.locator(".pageDemo .samplePage").last();
  assert(await pdfSurface.evaluate(el=>el.getAnimations().some(a=>a.id==="folio-slide" && a.effect.getTiming().duration===500 && a.effect.getKeyframes()[0].transform.includes("4.5%"))));
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForFunction(()=>!document.querySelector(".leafScene"));
  await hit("Probar EPUB");
  assert.equal(await page.locator(".leafScene").count(),0);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.reload();
  await hit("Configuración");
  await hit("Animaciones");
  await hit("Paso de página");
  assert.equal(await epubFx.inputValue(),"curl");
  assert.equal(await epubMs.inputValue(),"600");
  assert.equal(await pdfFx.inputValue(),"slide");
  assert.equal(await pdfMs.inputValue(),"500");
  assert.equal(await epubStrength.inputValue(),"125");
  assert.equal(await pdfStrength.inputValue(),"50");
  assert.deepEqual(await numbers("PDF"),["1","2"]);
  assert.deepEqual(await numbers("EPUB"),["1","2"]);
  await pdfFx.selectOption("none");
  assert(await pdfMs.isDisabled());
  assert(await pdfStrength.isDisabled());
  await hit("Restablecer PDF");
  assert.equal(await pdfStrength.inputValue(),"100");
  assert.equal(await epubStrength.inputValue(),"125");
  assert.equal(await pdfFx.inputValue(),"fade");
  assert.equal(await epubFx.inputValue(),"curl");
  await hit("Restablecer EPUB");
  assert.equal(await epubFx.inputValue(),"turn");
  await hit("Libros");
  console.log("OK vistas previas de página EPUB y PDF, dirección, duración, persistencia y movimiento reducido");
  await openEffect.selectOption("zoom");
  await closeEffect.selectOption("slide");
  await page.getByLabel("Velocidad de apertura").press("End");
  await page.getByLabel("Intensidad de cierre").press("Home");
  await hit("Probar cierre");
  const preview = page.locator(".motionCard .mini").last();
  assert(await preview.evaluate(el=>el.getAnimations().some(a=>a.effect.getTiming().duration===610)));
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.waitForFunction(()=>document.querySelector(".motionCard .primary").disabled);
  assert.equal(await preview.evaluate(el=>el.getAnimations().length),0);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.reload();
  await hit("Configuración");
  await hit("Animaciones");
  assert.equal(await openEffect.inputValue(),"zoom");
  assert.equal(await closeEffect.inputValue(),"slide");
  assert.equal(await page.getByLabel("Velocidad de apertura").inputValue(),"2");
  assert.equal(await page.getByLabel("Intensidad de cierre").inputValue(),"25");
  await closeEffect.selectOption("none");
  assert(await page.getByRole("button",{name:"Probar cierre"}).isDisabled());
  await hit("Restablecer apertura");
  await hit("Restablecer cierre");
  assert.equal(await closeEffect.inputValue(),"fold");
  assert.equal(await openEffect.inputValue(),"fold");
  await hit("Secciones");
  await page.getByLabel("Efecto de secciones").selectOption("sweep");
  await page.getByLabel("Velocidad de secciones").press("Home");
  await hit("Temas");
  const section = await page.locator(".motionPanel > div:last-child").evaluate(el => {
    const effect = el.getAnimations().find(a => a.id === "yachay-section")?.effect;
    return [effect?.getTiming().duration, effect?.getKeyframes()[0].clipPath];
  });
  assert.equal(section[0],440);
  assert.match(section[1],/72%/);
  await page.getByLabel("Efecto de temas").selectOption("sweep");
  await page.getByLabel("Velocidad de temas").press("Home");
  await page.locator(".rail-theme").click();
  await page.waitForFunction(()=>document.getAnimations().some(a=>a.animationName==="yachay-theme-sweep" && a.effect.getTiming().duration===440));
  await page.waitForFunction(()=>!document.documentElement.dataset.themeMotion);
  await page.locator(".rail-theme").click();
  await page.waitForFunction(()=>document.querySelector("main").classList.contains("dark") && !document.documentElement.dataset.themeMotion);
  await hit("Microinteracciones");
  const micro = page.getByLabel("Efecto de microinteracciones");
  await micro.selectOption("lift");
  await page.getByLabel("Intensidad de microinteracciones").press("Home");
  await page.getByLabel("Velocidad de microinteracciones").press("End");
  await hit("Probar microinteracciones");
  assert(await page.locator(".demoBook").evaluate(el=>el.getAnimations().length===1));
  for (const width of [760,1160]) {
    await page.setViewportSize({width,height:width===760?540:780});
    await page.waitForTimeout(420);
    assert(await prefPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.screenshot({path:"docs/v1.0.0/interfaz-"+width+".png"});
  }
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("data-micro"),"lift");
  await selectView("Cuadrícula");
  await sampleCover.hover();
  await page.waitForTimeout(200);
  assert.deepEqual((await coverState()).slice(0,2),["matrix(1, 0, 0, 1, 0, -0.75)","none"]);
  await hit("Configuración");
  await hit("Animaciones");
  await hit("Microinteracciones");
  await micro.selectOption("none");
  assert(await page.getByRole("button",{name:"Probar microinteracciones"}).isDisabled());
  await hit("Restablecer microinteracciones");
  await hit("Secciones");
  await page.getByLabel("Efecto de secciones").selectOption("none");
  await hit("Temas");
  assert.equal(await page.locator(".motionPanel > div:last-child").evaluate(el=>el.getAnimations().length),0);
  await hit("Restablecer temas");
  await hit("Secciones");
  await hit("Restablecer secciones");
  console.log("OK movimiento de interfaz, preferencias independientes, temas y microinteracciones");
  await hit("Lectura");
  console.log("OK ajustes de animación independientes, vista previa, persistencia y restablecimiento");
  for(const width of [760,1160]){
    await page.setViewportSize({width,height:width===760?540:780});
    await page.waitForTimeout(350);
    assert(await prefPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.screenshot({path:"docs/v1.0.0/lectura-oscura-"+width+".png"});
  }
  const root = page.locator("main");
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = update => {
      const fade = start(update);
      window.themeFade = fade.ready.then(async () => {
        const animated = document.getAnimations().some(a => a.animationName === "yachay-theme-out");
        await fade.finished;
        return animated;
      });
      return fade;
    };
  });
  const verifyFade = async () => {
    assert.equal(await page.evaluate(() => window.themeFade), true);
    await page.evaluate(() => { window.themeFade = null; });
  };
  async function checkPaletteContrast() {
    const result = await root.evaluate(main => {
      const ctx = document.createElement("canvas").getContext("2d");
      const luminance = color => {
        if (!CSS.supports("color", color)) throw Error("Color inválido: " + color);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, n => {
          const c = n / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return .2126 * r + .7152 * g + .0722 * b;
      };
      const ratios = {};
      const measure = (name, fg, bg) => {
        const a = luminance(fg), b = luminance(bg);
        ratios[name] = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      };
      const css = getComputedStyle(main);
      const token = key => css.getPropertyValue("--" + key).trim();
      measure("lectura", css.color, css.backgroundColor);
      measure("acento", token("accent"), token("surface"));
      measure("destacados", token("brand-highlight"), token("brand"));
      measure("botón", token("on-brand"), token("brand-hover"));
      const rail = main.querySelector(".rail");
      measure("navegación", getComputedStyle(rail.querySelector(".rail-heading")).color, getComputedStyle(rail).backgroundColor);
      const selected = getComputedStyle(rail.querySelector(".rail-bottom"));
      measure("selección", selected.color, selected.backgroundColor);
      return {theme: main.dataset.theme, ratios};
    });
    for (const [name, value] of Object.entries(result.ratios))
      assert(value >= 4.5, result.theme + " · " + name + " " + value.toFixed(2));
    console.log("Contraste mínimo", result.theme, Math.min(...Object.values(result.ratios)).toFixed(2));
  }
  for (const [label, id, night] of [
    ["Arrakis", "arrakis", true], ["Caladan", "caladan", true],
    ["Cobre", "cobre", true], ["Azafrán", "azafran", false],
    ["Venecia", "venecia", false], ["Pandora", "pandora", false],
  ]) {
    await hit(label);
    await verifyFade();
    assert.equal(await root.getAttribute("data-theme"), id);
    assert.equal(await root.evaluate(el => el.classList.contains("dark")), night);
    await checkPaletteContrast();
    await hit(night ? "Tema claro" : "Tema oscuro");
    await verifyFade();
    assert.equal(await root.getAttribute("data-theme"), id + "-alt");
    assert.equal(await root.evaluate(el => el.classList.contains("dark")), !night);
    await checkPaletteContrast();
    await page.locator(".paletteMode").click();
    await verifyFade();
    assert.equal(await page.evaluate(() => localStorage.theme), id);
    await page.mouse.move(5, 5);
    await page.screenshot({path:"docs/v1.0.0/paleta-"+id+".png", animations:"disabled"});
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hit("Arrakis");
  assert.equal(await root.getAttribute("data-theme"), "arrakis");
  assert.equal(await page.evaluate(() => window.themeFade), null);
  await hit("Pandora");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await page.waitForSelector('main[data-theme="pandora"]');
  await hit("Configuración");
  await hit("Claro");
  await page.locator('.themeStrip button[aria-pressed="true"]').filter({hasText:"Claro"}).waitFor();
  assert.equal(await page.locator('.themeStrip button[aria-pressed="true"]').innerText().then(s=>s.trim().endsWith("Claro")),true);
  await page.mouse.move(5, 5);
  await page.screenshot({path:"docs/v1.0.0/lectura-clara.png"});
  await hit("Oscuro");
  await hit("Aplicación");
  await hit("Ver bienvenida");
  await welcome.waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(()=>window.checks),undefined);
  await page.evaluate(()=>window.failUpdate=true);
  await hit("Buscar actualizaciones");
  await page.getByText(/No se pudo consultar GitHub/).waitFor();
  await page.evaluate(()=>window.failUpdate=false);
  await hit("Buscar actualizaciones");
  await page.getByText("Yachay v1.1.1 está disponible").waitFor();
  await hit("Descargar código ZIP");
  assert.deepEqual(await page.evaluate(()=>window.openedVersion),{tag:"v1.1.1",download:true});
  await hit("Ver en GitHub");
  assert.equal(await page.evaluate(()=>window.openedVersion.download),false);
  await page.getByLabel("Comprobar al iniciar, una vez al día").check();
  assert.equal(await page.evaluate(()=>window.checks),2);
  await page.screenshot({path:"docs/v1.0.0/actualizaciones.png"});
  console.log("OK consulta voluntaria, error de red, aviso de actualización y enlaces");
  await hit("Ir a Mi perfil");
  await page.getByRole("heading",{name:"Mi perfil",exact:true}).waitFor();
  assert.equal(await page.locator(".readingSummary dd").first().innerText(),"17");
  for (const width of [760,1160]) {
    await page.setViewportSize({width,height:width===760?540:780});
    await page.waitForTimeout(350);
    assert(await page.locator(".shelf").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const avatar = await page.locator(".profileAvatar").boundingBox();
    assert(Math.abs(avatar.width-avatar.height)<1);
    assert.equal(await page.locator(".readingSummary dd").last().innerText(),"51");
    await page.screenshot({path:"docs/v1.0.0/perfil-oscuro-"+width+".png"});
  }
  await hit("Configuración");
  await hit("Caladan");
  await hit("Biblioteca y NAS");
  const sync = page.getByRole("checkbox",{name:"Sincronizar también mi perfil"});
  await sync.waitFor();
  await page.setViewportSize({width:760,height:540});
  await page.waitForTimeout(350);
  const sticky = page.locator(".prefHead");
  const headerY = (await sticky.boundingBox()).y;
  await sync.scrollIntoViewIfNeeded();
  assert.equal((await sticky.boundingBox()).y,headerY);
  assert(await prefPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.setViewportSize({width:1160,height:780});
  await page.waitForTimeout(350);
  assert.equal(await sync.isChecked(),false);
  assert.equal(await page.evaluate(()=>window.shared),undefined);
  await sync.check();
  await page.getByText(/Perfil actualizado/).first().waitFor();
  const settings=await page.evaluate(()=>[window.shared.folder,localStorage.leading,localStorage.stock,localStorage.readerMargin,localStorage.unknown,Object.keys(window.shared.prefs)]);
  assert.deepEqual(settings.slice(0,5),["NAS de prueba","1.9","linen","56",undefined]);
  assert(!settings[5].includes("voiceIndex"));
  assert.equal(await page.evaluate(() => window.shared.prefs.theme), "caladan");
  assert.equal(await root.getAttribute("data-theme"), "venecia-alt");
  await sync.scrollIntoViewIfNeeded();
  await page.screenshot({path:"docs/v1.0.0/sync.png"});
  await sync.uncheck();
  await page.evaluate(()=>{window.shared=null});
  await hit("Actualizar ahora");
  await page.waitForFunction(()=>document.body.innerText.includes("Biblioteca revisada") && !document.body.innerText.includes("Perfil actualizado"));
  assert.equal(await page.evaluate(()=>window.shared),null);
  console.log("OK consentimiento, preferencias remotas, claves limitadas y desactivación");
  await page.evaluate(()=>{sessionStorage.largeCatalog="yes";localStorage.folioPresentation="list";sessionStorage.folioStart="library"});
  await page.reload();
  await page.locator(".card").last().waitFor({state:"attached"});
  assert.equal(await page.locator(".card").count(),500);
  await page.getByText(/Fichas que no se pudieron cargar/).waitFor();
  await hit("Cerrar aviso");
  await page.locator(".shelf").evaluate(el=>el.scrollTop=el.scrollHeight);
  await page.waitForFunction(()=>Array.from(document.querySelectorAll(".card")).at(-1)?.querySelector("img")?.naturalWidth>0);
  const usage=await page.evaluate(()=>({peak:window.peak,reads:window.coverReads,attached:document.querySelectorAll(".card img[src]").length}));
  assert(usage.peak>0&&usage.peak<=4&&usage.reads<80&&usage.attached<40);
  console.log("OK catálogo de 500 libros y ficha dañada",usage);
  for (const mode of ["list", "grid"]) {
    if (mode === "grid") {
      await page.evaluate(()=>{localStorage.folioPresentation="grid";sessionStorage.folioStart="library"});
      await page.reload();
      await hit("Cerrar aviso");
    }
    const cards = page.locator(".grid.buffered .card");
    const shelf = page.locator(".shelf");
    const height = await shelf.evaluate(el=>el.scrollHeight);
    for (const fraction of [0, .5, 1]) {
      await shelf.evaluate((el,f)=>el.scrollTop=f*(el.scrollHeight-el.clientHeight),fraction);
      await cards.nth(Math.round(fraction*499)).locator(".metadata").waitFor();
      assert(await cards.locator(".metadata").count() < 70);
      assert.equal(await shelf.evaluate(el=>el.scrollHeight),height);
    }
    await cards.first().locator(".cover").focus();
    await cards.first().locator(".metadata").waitFor();
    await page.keyboard.press("Tab");
    assert(await cards.first().locator(".caption").evaluate(el=>el===document.activeElement));
    console.log("OK tarjetas bajo demanda y teclado",mode);
    if (process.argv.includes("--benchmark")) {
      await shelf.evaluate(el=>el.scrollTop=0);
      await page.waitForTimeout(500);
      const client = await page.context().newCDPSession(page);
      await client.send("HeapProfiler.collectGarbage");
      const stats = await shelf.evaluate(async el => {
        const frames = [];
        let prev = await new Promise(requestAnimationFrame);
        for (let i=1; i<=60; i++) {
          el.scrollTop = i*55;
          const time = await new Promise(requestAnimationFrame);
          frames.push(time-prev);
          prev = time;
        }
        return {
          nodes: document.querySelectorAll("*").length,
          p95ms: frames.sort((a,b)=>a-b)[56],
          elapsedMs: frames.reduce((a,b)=>a+b),
        };
      });
      const {usedSize} = await client.send("Runtime.getHeapUsage");
      console.log("Rendimiento", mode, {...stats, jsBytes:usedSize});
      await client.detach();
    }
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
