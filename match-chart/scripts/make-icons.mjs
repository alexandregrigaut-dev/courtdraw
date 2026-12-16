// Rasterise public/icons/icon.svg into the PNG sizes the manifest and iOS need.
// Uses the Playwright Chromium that is available in CI/dev containers.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

// Prefer a local install; fall back to the global Playwright (e.g. dev containers).
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  const req = createRequire(execSync('npm root -g').toString().trim() + '/');
  ({ chromium } = req('playwright'));
}
import { readFileSync, writeFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const out = (f) => new URL(`../public/icons/${f}`, import.meta.url);
const targets = [
  { file: 'icon-192.png', size: 192, pad: 0 },
  { file: 'icon-512.png', size: 512, pad: 0 },
  { file: 'maskable-512.png', size: 512, pad: 0.1 }, // keep artwork in the safe zone
  { file: 'apple-touch-icon.png', size: 180, pad: 0 },
  { file: 'favicon-32.png', size: 32, pad: 0 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, pad } of targets) {
  const inner = Math.round(size * (1 - pad * 2));
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:#1D4FA6;display:grid;place-items:center;width:${size}px;height:${size}px">
     <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div>
     </body></html>`,
  );
  writeFileSync(out(file), await page.screenshot({ type: 'png', omitBackground: false }));
  console.log('wrote', file);
}
await browser.close();
