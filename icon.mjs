import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";

// Use the same Y1 artwork for the webview and every Windows icon size.
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  const png = readFileSync("assets/yachay-y1.png").toString("base64");
  await page.setContent(`<img src="data:image/png;base64,${png}">`);
  await page.evaluate(() => document.images[0].decode());
  const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  const parts = [header];
  let offset = header.length;
  for (const [i, n] of sizes.entries()) {
    const data = await page.evaluate((size) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.roundRect(0, 0, size, size, size * 0.22);
      ctx.clip();
      ctx.drawImage(document.images[0], 0, 0, size, size);
      return canvas.toDataURL("image/png").split(",")[1];
    }, n);
    const bytes = Buffer.from(data, "base64");
    if (n === 128) writeFileSync("public/yachay.png", bytes);
    const k = 6 + i * 16;
    header[k] = header[k + 1] = n % 256;
    header.writeUInt16LE(1, k + 4);
    header.writeUInt16LE(32, k + 6);
    header.writeUInt32LE(bytes.length, k + 8);
    header.writeUInt32LE(offset, k + 12);
    parts.push(bytes);
    offset += bytes.length;
  }
  writeFileSync("src-tauri/icons/icon.ico", Buffer.concat(parts));
} finally {
  await browser.close();
}
