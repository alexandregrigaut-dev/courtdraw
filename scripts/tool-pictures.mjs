// Takes the pictures of the two free tools, assets/tools/*.webp: Match Day from
// this folder, Match Chart from its address, both as a phone shows them. Run it
// again when one of them looks different.
//
//   node scripts/tool-pictures.mjs [address of Match Chart]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), CHART = process.argv[2] || 'https://courtdraw.app/match-chart';
const WIDTH = 330, HEIGHT = 440, SHARP = 480 / WIDTH, MOST = 25000;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const at = new URL(q.url, 'http://x').pathname, f = path.join(ROOT, at.endsWith('/') ? `${at}index.html` : at);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const open = async address => {
  const ctx = await browser.newContext({ viewport: { width: WIDTH, height: 900 }, deviceScaleFactor: SHARP, serviceWorkers: 'block' });
  await ctx.addInitScript(() => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() })));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); await page.goto(address); return page;
};
async function picture(page, name, top) {
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
  const png = await page.screenshot({ clip: { x: 0, y: top, width: WIDTH, height: HEIGHT } });
  const webp = Buffer.from(await page.evaluate(async src => {
    const image = new Image(); image.src = src; await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }); canvas.getContext('2d').drawImage(image, 0, 0);
    return [canvas.toDataURL('image/webp', 0.82).split(',')[1], image.width, image.height].join();
  }, `data:image/png;base64,${png.toString('base64')}`).then(s => { console.log(`${name}: ${s.split(',').slice(1).join(' x ')}`); return s.split(',')[0]; }), 'base64');
  if (webp.length >= MOST) throw new Error(`${name}: ${webp.length} bytes`);
  fs.mkdirSync(path.join(ROOT, 'assets/tools'), { recursive: true }); fs.writeFileSync(path.join(ROOT, `assets/tools/${name}.webp`), webp); console.log(`  ${webp.length} bytes`);
}

const day = await open(`http://127.0.0.1:${server.address().port}/match-day/`);
await day.locator('input[value="7v7"]').check({ force: true });
await day.fill('#names', ['Leo', 'Mia', 'Sam', 'Emma', 'Noah', 'Lily', 'Max', 'Zoe', 'Finn'].join('\n'));
await day.locator('#bar [data-go="line-up"]').first().click();
await picture(day, 'match-day', await day.locator('.court').first().evaluate(e => e.getBoundingClientRect().top - 5));

const chart = await open(CHART), tap = (words, i = 0) => chart.getByRole('button', { name: words, exact: true }).nth(i).click();
await tap('New match'); await chart.getByPlaceholder('Your player').fill('Mia'); await chart.getByPlaceholder('Opponent').fill('Emma');
await tap('Mia'); await tap('Start match');
// It takes a second tap within a moment for a slip of the finger.
const press = async (words, i) => { await chart.waitForTimeout(400); await tap(words, i); }, point = async who => { await press('In'); await press('Winner', who); };
for (const game of [0, 1, 0, 1, 0]) for (let i = 0; i < 4; i++) await point(game);
for (const who of [1, 0, 1]) await point(who);
await press('In'); await picture(chart, 'match-chart', 0);
await browser.close(); server.close();
