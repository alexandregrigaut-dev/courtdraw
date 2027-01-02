// Makes the icons of the Match Day app from its two drawings in match-day/app/icons:
// icon-v2.svg with the name in it, and small-v2.svg without it, for the tab of a
// browser and beside the name of the tool. Phones and browsers keep an icon under its name, so another drawing gets
// new names; the first names stay and give the same pictures.
//
//   node scripts/match-day-icons.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), { chromium } = require('playwright');
const at = f => new URL(`../match-day/app/icons/${f}`, import.meta.url), drawing = f => fs.readFileSync(at(f), 'utf8');
// Its own green fills the corners where the phone cuts the icon itself.
const GREEN = '#16a34a', SIZES = [['icon-v2-192.png', 192, 0, null], ['icon-v2-512.png', 512, 0, null], ['maskable-v2-512.png', 512, 0.1, GREEN], ['apple-touch-icon-v2.png', 180, 0, GREEN], ['favicon-v2-32.png', 32, 0, null, 'small-v2.svg']];

const browser = await chromium.launch(), page = await browser.newPage();
for (const [file, size, room, green, from = 'icon-v2.svg'] of SIZES) {
  const inner = Math.round(size * (1 - room * 2));
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:${green ?? 'transparent'};display:grid;place-items:center;width:${size}px;height:${size}px">${drawing(from).replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body>`);
  fs.writeFileSync(at(file), await page.screenshot({ omitBackground: !green }));
}
await browser.close();
for (const file of ['icon-v2.svg', ...SIZES.map(s => s[0])]) fs.copyFileSync(at(file), at(file.replace('-v2', '')));
