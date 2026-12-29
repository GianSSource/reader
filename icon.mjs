import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";

// Render the original vector mark directly at each Windows icon size.
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  const svg = readFileSync("public/yachay.svg", "utf8");
  const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  const parts = [header];
  let offset = header.length;
  for (const [i, n] of sizes.entries()) {
    const data = await page.evaluate(
      async ({ svg, n }) => {
        const image = new Image();
        image.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        await image.decode();
        const c = document.createElement("canvas");
        c.width = c.height = n;
        c.getContext("2d").drawImage(image, 0, 0, n, n);
        return c.toDataURL("image/png").split(",")[1];
      },
      { svg, n },
    );
    const bytes = Buffer.from(data, "base64");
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
