// Takes the pictures of "What You Can Do With CourtDraw" on the homepage,
// assets/can/*.webp: the app of this folder as a phone shows it, with plays of the
// library. Run it again when one of these parts looks different.
//
//   node scripts/app-pictures.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIDTH = 360, HEIGHT = 240, SHARP = 1.5, MOST = 25000;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const at = new URL(q.url, 'http://x').pathname, f = path.join(ROOT, at === '/app' ? 'courtdraw-app.html' : at.replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const HERE = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch();

async function open(address, { pro = true, high = 440, bars = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: WIDTH, height: high }, deviceScaleFactor: SHARP, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== HERE, r => r.abort());
  await ctx.addInitScript(() => {
    localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }));
    for (const k of ['cd_welcomed', 'cd_board_hint', 'cd_zoom_hint', 'cd_players_hint', 'cd_community_opened', 'pwa_banner_dismissed', 'courtdraw_matchday_dismissed', 'courtdraw_matchchart_dismissed']) localStorage.setItem(k, '1');
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); await page.goto(HERE + address);
  await page.waitForFunction(() => document.querySelector('.player-token'));
  await page.evaluate(p => { state.isPro = p; }, pro);
  await page.evaluate(b => document.body.classList.toggle('pt-chrome-visible', b), bars); await page.waitForTimeout(700);
  return page;
}
async function picture(page, name, top, wide = WIDTH) {
  await page.evaluate(() => document.getElementById('toast')?.remove());
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
  const png = await page.screenshot({ clip: { x: 0, y: Math.round(top), width: wide, height: HEIGHT * wide / WIDTH } });
  const src = await page.evaluate(async src => {
    const image = new Image(); image.src = src; await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 540, height: 360 }), c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(image, 0, 0, 540, 360);
    return canvas.toDataURL('image/webp', 0.8).split(',')[1];
  }, `data:image/png;base64,${png.toString('base64')}`), webp = Buffer.from(src, 'base64');
  if (webp.length >= MOST) throw new Error(`${name}: ${webp.length} bytes`);
  fs.mkdirSync(path.join(ROOT, 'assets/can'), { recursive: true }); fs.writeFileSync(path.join(ROOT, `assets/can/${name}.webp`), webp); console.log(`${name}: ${webp.length} bytes`);
}
const bottom = (page, q) => page.locator(q).first().evaluate(e => e.getBoundingClientRect().bottom);
const load = (page, id) => page.evaluate(id => loadCommunityPlay(_libraryPlays().find(p => p.id === id)), id).then(() => page.waitForTimeout(500));
const inSteps = page => page.evaluate(() => { addPhase(); addPhase(); showPhase(0); updatePhaseUI(); });

const jobs = {
  async animate() { const page = await open('/app?court=basketball_half', { high: 500 }); await load(page, 'basketball_pick_and_roll'); await inSteps(page); await page.waitForTimeout(700); await picture(page, 'animate', await bottom(page, '#phase-bar') - HEIGHT); },
  async clip() { const page = await open('/app?court=basketball_half', { high: 460, bars: false }); await load(page, 'basketball_horns'); await page.evaluate(() => _showExportShareBanner(new Blob(['x']), 'x.mp4', '✓ Your clip is ready', 60000)); await page.waitForTimeout(500); await picture(page, 'clip', await bottom(page, '#export-share-banner') - HEIGHT + 10); },
  async link() {
    const page = await open('/app?court=football_full', { pro: false }); await load(page, 'football_overlap_left');
    const link = await page.evaluate(async () => { let got; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { got = t; } }, configurable: true }); await shareBoard(); await new Promise(r => setTimeout(r, 800)); return got; });
    const got = await open(`/app#s=${new URL(link).searchParams.get('p')}`, { pro: false, high: 560, bars: false }); await picture(got, 'link', 290);
  },
  async media() {
    const page = await open('/app?court=football_full', { high: 700 }), scene = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await scene.setContent(SCENE); const file = await scene.screenshot();
    await page.setInputFiles('#video-file-input', { name: 'match.png', mimeType: 'image/png', buffer: file }); await page.evaluate(d => { state.tokenPositions = []; document.querySelectorAll('.player-token').forEach(e => e.remove()); state.objects = d; redrawAll(); const o = document.getElementById('video-opacity'); o.value = 100; o.oninput(); }, DRAWN); await page.waitForTimeout(700); await picture(page, 'media', 200);
  },
  async session() {   // on court: the play, the time that is left and what comes next
    const page = await open('/app?court=basketball_half'); await page.setViewportSize({ width: 480, height: 320 });
    await page.evaluate(() => withSessionScript(() => {})); await page.waitForFunction(() => window.sessionRun);
    await page.evaluate(() => { HTMLElement.prototype.requestFullscreen = async () => {}; sessionRun.start({ id: 1, ts: 1, name: 'Tuesday practice', plays: [{ kind: 'warmup', name: 'Warm-up', duration: 10 }, { libraryId: 'basketball_give_and_go', duration: 10, note: 'Cut right after the pass.' }, { kind: 'water', name: 'Water break', duration: 2 }, { libraryId: 'basketball_23_zone', duration: 15 }, { kind: 'game', name: 'Game', duration: 10 }] }); });
    await page.click('.sr-next'); await page.waitForSelector('.sr-stage svg'); await page.waitForTimeout(2600);
    await picture(page, 'session', 0, 480);
  },
  async print() {
    const page = await open('/app?court=basketball_half'); await load(page, 'basketball_baseline_box');
    const [sheet] = await Promise.all([page.context().waitForEvent('page'), page.evaluate(() => exportPDF())]); await sheet.waitForSelector('figure img'); await sheet.setViewportSize({ width: 720, height: 480 }); await picture(sheet, 'print', 0, 720);
  },
};
// A moment of a match, drawn for this picture: no photo of real people.
const man = (x, y, k, shirt) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="2" rx="20" ry="5" fill="#0003"/><path d="M-7 0L-3-34M8-2L3-34" stroke="#1f2937" stroke-width="8" stroke-linecap="round"/><path d="M-13-36L-10-68Q0-76 10-68L13-36Z" fill="${shirt}"/><path d="M-10-66L-19-42M10-66L20-46" stroke="${shirt}" stroke-width="7" stroke-linecap="round"/><circle cy="-83" r="9" fill="#a16207"/></g>`;
const SCENE = `<body style="margin:0"><svg width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="#9cc7e6"/><rect y="150" width="1200" height="120" fill="#64748b"/><rect y="255" width="1200" height="30" fill="#1e3a8a"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${600 + (i - 3) * 330} 285H${600 + (i - 2.5) * 330}L${600 + (i - 2.5) * 620} 800H${600 + (i - 3) * 620}Z" fill="#3f9a50"/>`).join('')}<path d="M0 285H1200V800H0Z" fill="#2f8a43" opacity=".55"/><path d="M0 330H1200M330 330L150 560H1050L880 330M480 330L430 410H780L735 330" fill="none" stroke="#fff" stroke-width="5"/><path d="M500 330V215H715V330" fill="none" stroke="#fff" stroke-width="9"/>${man(610, 345, 0.95, '#facc15')}${man(520, 440, 1.15, '#dc2626')}${man(700, 455, 1.15, '#dc2626')}${man(610, 520, 1.3, '#2563eb')}${man(360, 610, 1.5, '#2563eb')}${man(860, 600, 1.5, '#dc2626')}${man(960, 700, 1.7, '#2563eb')}<circle cx="1005" cy="700" r="11" fill="#fff"/></svg></body>`;
const DRAWN = [{ type: 'dashed-arrow', color: '#ffffff', lineWidth: 7, points: [[629, 550], [477, 523], [407, 449]] }, { type: 'arrow', color: '#facc15', lineWidth: 7, points: [[629, 261], [518, 70]] }];
for (const [name, job] of Object.entries(jobs)) if (!process.argv[2] || name === process.argv[2]) await job();
await browser.close(); server.close();
