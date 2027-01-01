// Takes the picture of a sheet for each page for one sport, match-day/<sport>/sheet.webp:
// the page itself makes it, with the example of match-day-sports.mjs. Run it again when
// the sheet looks different or an example changes.
//
//   node scripts/match-day-page.mjs && node scripts/match-day-examples.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PICTURE } from './match-day-page.mjs';
import { SPORT_PAGES } from './match-day-sports.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const server = http.createServer((q, r) => {
  const at = new URL(q.url, 'http://x').pathname, f = path.join(ROOT, at.endsWith('/') ? `${at}index.html` : at);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
for (const [sport, { slug, example }] of Object.entries(SPORT_PAGES)) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); page.setDefaultTimeout(8000);
  await page.addInitScript(no => localStorage.setItem('courtdraw_privacy_choice', no), JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }));
  await page.goto(`http://127.0.0.1:${server.address().port}/match-day/${slug}/`);
  await page.fill('#names', example.names.join('\n'));
  for (const id of ['periods', 'minutes']) if (example.time) { await page.fill(`#${id}`, String(example.time[id])); await page.press(`#${id}`, 'Tab'); }
  if (example.time) await page.check(`[name="changes"][value="${example.time.changes}"]`, { force: true });
  if (example.libero) await page.selectOption('#libero-1', example.libero);
  for (const role of ['prop', 'hooker']) for (const name of example[role] ?? []) await page.check(`#trained input[value="${name}"][data-role="${role}"]`);
  await page.click('.steps [data-go="plan"]'); await page.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length);
  if (example.setter) { await page.click('.to-turns'); await page.selectOption('#setter', example.setter); for (const name of example.relieved) await page.check(`#relieved input[value="${name}"]`, { force: true }); await page.check('#rotations'); }
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#picture')]), png = fs.readFileSync(await file.path());
  const [data, width, height] = await page.evaluate(async ([src, wide, high, second]) => {
    const image = new Image(); image.src = src; await image.decode();
    // The pages stand below each other, with one margin between them: 26 of 626 for a page of 600.
    const scale = wide / image.width, page = second ? Math.round(high * 626 / 652) : 0;
    const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: second ? high : Math.round(image.height * scale) }), brush = canvas.getContext('2d');
    brush.imageSmoothingQuality = 'high'; brush.drawImage(image, 0, -page, wide, second ? image.height * scale : canvas.height); return [canvas.toDataURL('image/webp', 0.85).split(',')[1], canvas.width, canvas.height];
  }, [`data:image/png;base64,${png.toString('base64')}`, PICTURE.width, PICTURE.height, !!example.setter]);
  if (height !== PICTURE.height) throw new Error(`${sport}: the picture is ${width} x ${height}, not ${PICTURE.width} x ${PICTURE.height}: change PICTURE in match-day-page.mjs`);
  fs.writeFileSync(path.join(ROOT, `match-day/${slug}/sheet.webp`), Buffer.from(data, 'base64')); console.log(`${sport}: ${width} x ${height}, ${fs.statSync(path.join(ROOT, `match-day/${slug}/sheet.webp`)).size} bytes`); await page.close();
}
await browser.close(); server.close();
