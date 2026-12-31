import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(9000);
  await page.addInitScript(() => {
    localStorage["folio.welcome.1"] = "seen";
    sessionStorage.folioStart = "library";
    let hidden = false;
    Object.defineProperty(document, "hidden", {
      get: () => hidden,
      configurable: true,
    });
    window.hideTest = (value) => {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    };
    window.calls = 0;
    window.__TAURI_INTERNALS__ = {
      convertFileSrc: () => "",
      invoke: async (cmd, args) => {
        if (cmd === "preferences")
          return {
            name: "Principal",
            profiles: ["Principal"],
            sync: "",
            folders: [],
            portable: false,
          };
        if (cmd === "library") return [];
        if (cmd === "details" || cmd === "offline") return {};
        if (cmd === "performance_sample") {
          window.calls++;
          if (window.fail) throw Error("prueba");
          const usage = {
            processes: 1,
            working: 1024 ** 2,
            private: 1024 ** 2 * window.calls,
            cpuMs: 100,
          };
          return {
            app: usage,
            web: usage,
            available: 4 * 1024 ** 3,
            total: 8 * 1024 ** 3,
            reduced: false,
          };
        }
        return null;
      },
    };
  });
  await page.goto(server.resolvedUrls.local[0]);
  for (const name of ["Configuración", "Aplicación"])
    await page.getByRole("button", { name, exact: true }).click();
  const panel = page.locator(".diagnostics");
  await panel.waitFor();
  const count = await page.evaluate(async () => {
    const btn = document.querySelector(".diagnostics button");
    for (let i = 0; i < 510; i++) {
      btn.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }
    return window.calls;
  });
  assert(count >= 510);
  assert.equal(await panel.locator("rect").count(), 480);
  await page.evaluate(() => window.dispatchEvent(new Event("yachay-minimized")));
  await panel.getByRole("button").click();
  assert.equal(await page.evaluate(()=>window.calls),count);
  await page.evaluate(() => window.hideTest(true));
  await page.evaluate(() => window.dispatchEvent(new Event("yachay-restored")));
  await panel.getByRole("button").click();
  assert.equal(await page.evaluate(() => window.calls), count);
  await page.evaluate(() => {
    window.fail = true;
    window.hideTest(false);
  });
  await panel.getByRole("status").waitFor();
  await page.evaluate(() => {
    window.fail = false;
  });
  await panel.getByRole("button").click();
  await panel.getByRole("status").waitFor({ state: "detached" });
  assert.equal(await panel.locator("rect").count(), 480);
  console.log("OK 510 mediciones, límite de 480, pausa y recuperación");
} finally {
  await browser.close();
  server.httpServer.close();
}
