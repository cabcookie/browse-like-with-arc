#!/usr/bin/env node
// Renders the extension's icon (ARC-170, the owner's choice D, "Space dots")
// from its SVG sources in docs/design/icon/ into the PNGs the manifests name,
// and the Chrome Web Store's icon and promo tile into docs/store/images/.
// The 16 and 32 px icons come from icon-small.svg, a full-bleed form with
// fewer lines and bigger dots that stays readable in a toolbar; the larger
// ones from icon.svg, which keeps the store's 16 px margin at 128 px.
// Run it after a change to a source: node scripts/icons.mjs
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const source = (name) => readFileSync(resolve(root, "docs/design/icon", name), "utf8");
const sized = (svg, size) => svg.replace("<svg ", `<svg width="${size}" height="${size}" `);

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const render = async (html, path, { width, height }) => {
  await page.setViewportSize({ width, height });
  await page.setContent(`<body style="margin:0;background:transparent">${html}</body>`);
  await page.screenshot({ path, omitBackground: true, clip: { x: 0, y: 0, width, height } });
};

for (const size of [16, 32, 48, 96, 128]) {
  const svg = size <= 32 ? source("icon-small.svg") : source("icon.svg");
  await render(sized(svg, size), resolve(root, `public/icon/${size}.png`), { width: size, height: size });
}
await render(sized(source("icon.svg"), 128), resolve(root, "docs/store/images/icon-128.png"), { width: 128, height: 128 });

// The store's small promo tile: the icon and the name, on the icon's light grey.
await render(
  `<div style="width:440px;height:280px;background:#f8f9fa;display:flex;align-items:center;justify-content:center;gap:20px;font-family:sans-serif">
    ${sized(source("icon.svg"), 128)}
    <div style="font-size:30px;font-weight:700;color:#202124;line-height:1.15">Browse-like-<br>with-Arc</div>
  </div>`,
  resolve(root, "docs/store/images/promo-440x280.png"),
  { width: 440, height: 280 },
);
await browser.close();
