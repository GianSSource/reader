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
  if (!stopping) console.error("Salida anticipada de Yachay", {code, signal});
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
    if (!stopping) console.error("WebView2 desconectado", new Date().toISOString(), app.exitCode);
  });
  const hit = (name) => page.getByRole("button", { name, exact: true }).click();
  await hit("Ir a Inicio");
  await wait(700);
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(path.join(data, "biblioteca.sqlite"));
  const source = path.join(tmp, "sesion.pdf");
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
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream",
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
  db.prepare("INSERT INTO books(path,title,kind,total) VALUES(?,?,?,200)").run(
    source,
    "Sesion",
    "pdf",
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
  await page.locator("article.pdf canvas").first().waitFor();
  console.log(
    "Inicio",
    await page.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke("performance_sample", { detail: true }),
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
  console.log("Fin de prueba", lat.length, "cambios detectados de 300 órdenes");
  if (lat.length < 270)
    throw Error("Insuficientes cambios para una comparación fiable");
} finally {
  stopping = true;
  await browser?.close();
  if (app.exitCode === null) app.kill();
}
