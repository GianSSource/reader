import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
// Windows x64, Node with node:sqlite and a locally built Yachay executable.
// Run from the project root. Keep the isolated portable profile and CSV under TEMP.
const version =
  process.argv[2] ??
  JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8")).version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Versión inválida");
const scenario = process.argv[3];
if (scenario && !["epub", "pdf"].includes(scenario))
  throw Error("Usa epub o pdf");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yachay-" + version + "-"));
const exe = path.join(tmp, "yachay.exe"),
  data = path.join(tmp, "Datos");
fs.copyFileSync("Yachay-" + version + ".exe", exe);
fs.copyFileSync("WebView2Loader.dll", path.join(tmp, "WebView2Loader.dll"));
fs.writeFileSync(path.join(tmp, "portable.flag"), "");
fs.mkdirSync(data);

const app = spawn(exe, [], {
  cwd: tmp,
  windowsHide: true,
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      "--remote-debugging-port=0 --remote-debugging-address=127.0.0.1",
  },
});
let browser, page;
let stopping = false;
app.once("exit", (code, signal) => {
  if (!stopping) console.error("Salida anticipada de Yachay", { code, signal });
});
try {
  let port;
  for (let i = 0; i < 320 && !port; i++) {
    const file = path.join(
      data,
      "biblioteca.webview",
      "EBWebView",
      "DevToolsActivePort",
    );
    if (fs.existsSync(file)) port = parseInt(fs.readFileSync(file, "utf8"));
    if (!port) await wait(125);
  }
  if (!port) throw Error("Sin WebView");
  browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
  const context = browser.contexts()[0];
  page = context.pages()[0] ?? (await context.waitForEvent("page"));
  page.setDefaultTimeout(25000);
  page.on("pageerror", console.error);
  page.on("crash", () => console.error("WebView2 dejó de responder"));
  browser.on("disconnected", () => {
    if (!stopping)
      console.error(
        "WebView2 desconectado",
        new Date().toISOString(),
        app.exitCode,
      );
  });
  const hit = (name) => page.getByRole("button", { name, exact: true }).click();
  await hit("Ir a Inicio");
  await wait(700);
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(path.join(data, "biblioteca.sqlite"));
  const source = path.join(tmp, "sesion." + (scenario || "pdf"));
  if (scenario === "epub") {
    const { zipSync, strToU8 } = await import("fflate");
    const chapters = Array.from({ length: 200 }, (_, i) => i);
    const files = {
      "META-INF/container.xml": strToU8(
        '<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>',
      ),
      "book.opf": strToU8(
        "<package><manifest>" +
          chapters
            .map((i) => '<item id="c' + i + '" href="' + i + '.xhtml"/>')
            .join("") +
          "</manifest><spine>" +
          chapters.map((i) => '<itemref idref="c' + i + '"/>').join("") +
          "</spine></package>",
      ),
    };
    for (const i of chapters)
      files[i + ".xhtml"] = strToU8(
        "<html><body><h1>Lectura " +
          i +
          "</h1>" +
          (
            "<p>El camino entre los álamos sigue el curso del río. " +
            "La casa está al otro lado del puente. ".repeat(4) +
            "</p>"
          ).repeat(70) +
          "</body></html>",
      );
    fs.writeFileSync(source, zipSync(files));
  } else {
    let pdf = "%PDF-1.5\n",
      offsets = ["0000000000 65535 f "];
    function obj(str) {
      offsets.push(String(pdf.length).padStart(10, "0") + " 00000 n ");
      pdf += offsets.length - 1 + " 0 obj\n" + str + "\nendobj\n";
    }
    obj("<< /Type /Catalog /Pages 2 0 R >>");
    obj(
      "<< /Type /Pages /Count 200 /Kids [" +
        Array.from({ length: 200 }, (_, i) => 4 + i + " 0 R").join(" ") +
        "] >>",
    );
    obj("<< >>");
    for (let i = 0; i < 200; i++)
      obj(
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 700] /Contents 204 0 R /Resources << /XObject << /Scan " +
          (205 + i) +
          " 0 R >> >> >>",
      );
    const content = "q 500 0 0 700 0 0 cm /Scan Do Q";
    obj(
      "<< /Length " +
        content.length +
        " >>\nstream\n" +
        content +
        "\nendstream",
    );
    // Different image objects prevent the viewer from reusing one decoded bitmap.
    const { deflateSync } = await import("node:zlib");
    const img = Buffer.alloc(2100 * 2940, 242);
    for (let r = 200; r < 2730; r += 46)
      for (let c = 150; c < 1930; c += 32)
        img.fill(64, 2100 * r + c, 2100 * r + c + 24);
    for (let i = 0; i < 200; i++) {
      img.fill(50, 2100 * 100, 2100 * 100 + 10 * i + 1);
      const buf = deflateSync(img, { level: 1 });
      obj(
        "<< /Type /XObject /Subtype /Image /Width 2100 /Height 2940 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length " +
          buf.length +
          " >>\nstream\n" +
          buf.toString("latin1") +
          "\nendstream",
      );
    }
    fs.writeFileSync(
      source,
      pdf +
        "xref\n0 " +
        offsets.length +
        "\n" +
        offsets.join("\n") +
        "\ntrailer\n<< /Size " +
        offsets.length +
        " /Root 1 0 R >>\nstartxref\n" +
        pdf.length +
        "\n%%EOF\n",
      "latin1",
    );
  }
  db.prepare("INSERT INTO books(path,title,kind,total) VALUES(?,?,?,200)").run(
    source,
    "Sesion",
    scenario || "pdf",
  );
  db.close();
  await page.evaluate(() => {
    sessionStorage.folioStart = "library";
    localStorage.view = "grid";
  });
  await page.reload();
  await wait(2000);
  console.log("Perfil de prueba", tmp);
  const csv = path.join(tmp, "stats.csv");
  if (!scenario)
    spawn(
      "pwsh.exe",
      [
        "-NoProfile",
        "-File",
        "Medir-RAM.ps1",
        "-AppId",
        String(app.pid),
        "-Minutes",
        "10",
        "-Interval",
        "5",
        "-Csv",
        csv,
      ],
      { windowsHide: true, stdio: "inherit" },
    );
  await page
    .getByText("Continuar leyendo", { exact: true })
    .first()
    .click({ timeout: 4500 });
  if (scenario) await compare(page, scenario, tmp);
  else {
    await page.locator("article.pdf canvas").first().waitFor();
    console.log(
      "Inicio",
      await page.evaluate(() =>
        window.__TAURI_INTERNALS__.invoke("performance_sample", {
          detail: true,
        }),
      ),
    );
    await wait(1200);
    const start = Date.now(),
      lat = [];
    for (let i = 0; i < 300; i++) {
      const last = await page
        .locator("article.pdf canvas")
        .first()
        .elementHandle();
      const time = Date.now();
      await page.keyboard.press(i % 150 < 110 ? "ArrowRight" : "ArrowLeft");
      await page
        .waitForFunction((el) => !el.isConnected, last, { timeout: 1450 })
        .then(() => lat.push(Date.now() - time))
        .catch((e) => {
          if (e.name !== "TimeoutError") throw e;
        });
      await last.dispose();
      if (i % 50 === 49)
        console.log("Órdenes y cambios detectados", i + 1, lat.length);
      await wait(Math.max(0, start + 2000 * (i + 1) - Date.now()));
    }
    lat.sort((a, b) => a - b);
    console.log(
      "Mediana (ms)",
      lat[Math.floor(lat.length * 0.5)],
      "p95",
      lat[Math.floor(lat.length * 0.95)],
    );
    console.log(
      "Fin de prueba",
      lat.length,
      "cambios detectados de 300 órdenes",
    );
    if (lat.length < 270)
      throw Error("Insuficientes cambios para una comparación fiable");
  }
} finally {
  stopping = true;
  await browser?.close();
  if (app.exitCode === null) app.kill();
}

async function compare(page, kind, tmp) {
  const selector = kind === "pdf" ? "article.pdf canvas" : "article .prose";
  const visible = page.locator(selector).first();
  await visible.waitFor();
  await wait(2000);
  const rows = [];
  async function snapshot() {
    const { app, web, reduced } = await page.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke("performance_sample", { detail: true }),
    );
    if (!web.processes) throw Error("Falta WebView2");
    return {
      ms: performance.now(),
      cpu: app.cpuMs + web.cpuMs,
      ram: (app.working + web.working) / 1048576,
      private: (app.private + web.private) / 1048576,
      count: web.processes,
      reduced,
    };
  }
  async function phase(name, n, step, action) {
    const points = [await snapshot()],
      times = [];
    for (let i = 0; i < n; i++) {
      const start = performance.now();
      if (action) {
        await action(i);
        times.push(performance.now() - start);
      }
      await wait(
        Math.max(0, points[0].ms + (i + 1) * step - performance.now()),
      );
      points.push(await snapshot());
    }
    rows.push({ name, points, times });
    fs.writeFileSync(path.join(tmp, "measures.json"), JSON.stringify(rows));
    const a = points[0],
      b = points.at(-1);
    const mean = (k) => points.reduce((s, p) => s + p[k], 0) / points.length;
    console.log(
      kind,
      name,
      JSON.stringify({
        private: mean("private"),
        peak: Math.max(...points.map((p) => p.private)),
        working: mean("ram"),
        cpu: (100 * (b.cpu - a.cpu)) / (b.ms - a.ms),
        p50: times.slice().sort((x, y) => x - y)[Math.floor(n / 2)],
        changes: times.length,
        processes: [...new Set(points.map((p) => p.count))],
        low: points.some((p) => p.reduced),
      }),
    );
  }
  await phase("lectura", 32, 1000, async (i) => {
    const old = await visible.elementHandle();
    await page.keyboard.press(i < 24 ? "ArrowRight" : "ArrowLeft");
    await page.waitForFunction((el) => !el.isConnected, old, { timeout: 3000 });
    await old.dispose();
  });
  await phase("reposo", 6, 2000);
  await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("window_action", { op: "minimize" }),
  );
  await wait(3000);
  await phase("minimizada", 5, 4000);
  // A hidden controller must resume drawing, not just accept IPC.
  await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("window_action", { op: "maximize" }),
  );
  await page.waitForFunction(() => !document.hidden, undefined, {
    polling: 100,
    timeout: 10000,
  });
  await wait(1200);
  const old = await visible.elementHandle();
  try {
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction((el) => !el.isConnected, old, { timeout: 5000 });
  } finally {
    await old.dispose();
  }
  console.log("OK restauración y navegación", kind);
}
