// Makes the PNG icons of the Match Day app from match-day/app/icons/icon.svg, the
// same way as Match Chart. The icon is the one of CourtDraw with another name.
//
//   node scripts/match-day-icons.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), { chromium } = require('playwright');
const at = f => new URL(`../match-day/app/icons/${f}`, import.meta.url), svg = fs.readFileSync(at('icon.svg'), 'utf8');
// Its own blue fills the corners where the phone cuts the icon itself.
const BLUE = '#3b82f6', SIZES = [['icon-192.png', 192, 0, null], ['icon-512.png', 512, 0, null], ['maskable-512.png', 512, 0.1, BLUE], ['apple-touch-icon.png', 180, 0, BLUE], ['favicon-32.png', 32, 0, null]];

const browser = await chromium.launch(), page = await browser.newPage();
for (const [file, size, room, blue] of SIZES) {
  const inner = Math.round(size * (1 - room * 2));
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:${blue ?? 'transparent'};display:grid;place-items:center;width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body>`);
  fs.writeFileSync(at(file), await page.screenshot({ omitBackground: !blue }));
}
await browser.close();
