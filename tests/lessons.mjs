// The lessons: one data file each, and a page that is made from it. What does not fit
// together in a data file must fail here, before anybody sees it on a page.
//
// Chromium and WebKit, the pages from this folder.
//
// Run: node tests/lessons.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { LIVE, build, files, sessionOf } from '../scripts/lesson-pages.mjs';

const require = createRequire(import.meta.url);
const { esc } = require('../netlify/functions/_play-render.js');
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright(), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [], test = (name, fn) => tests.push({ name, fn }), once = (name, fn) => tests.push({ name, fn, once: true });
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
// Once as it is for everybody, and once with every lesson complete: the drawings, the film and
// the class view of all lessons are looked at there. Those pages are in no file.
const PRO_ON = new Map(files(ROOT, () => {}, true)), ALL_OPEN = files(ROOT, () => {}, false);
const serve = made => http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')), text = made?.get(path.relative(ROOT, f));
  if (text) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(text); }
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('not found'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
const srv = serve(new Map(ALL_OPEN)), pro = serve(PRO_ON);
await Promise.all([srv, pro].map(s => new Promise(r => s.listen(0, '127.0.0.1', r))));
const BASE = `http://127.0.0.1:${srv.address().port}`, PRO_BASE = `http://127.0.0.1:${pro.address().port}`, AT = '/lessons/basketball/pass-and-move/', made = files(), LIST = 'lessons/index.html', LESSONS = ALL_OPEN.filter(([f]) => f !== LIST && !f.startsWith('lessons/test/'));
const SAMPLE = JSON.parse(read('lessons/data/basketball/pass-and-move.json')), copy = change => { const l = structuredClone(SAMPLE); change(l); return l; };
const SCREENS = { 'smallest phone': [320, 568], iPhone: [390, 664], iPad: [820, 1180], computer: [1440, 900], 'phone on its side': [750, 343] };

let browser;
async function open(size, { still = false, at = AT, base = BASE, before = async () => {}, until = 'load', more = {} } = {}) {
  const [width, height] = Array.isArray(size) ? size : SCREENS[size], touch = size !== 'computer';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: still ? 'reduce' : 'no-preference', serviceWorkers: 'block', ...more });
  await ctx.route(u => u.origin !== BASE && u.origin !== base, r => r.abort());
  await before(ctx); const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
  await page.goto(base + at, { waitUntil: until });
  return { ctx, page };
}
const wide = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const close = async ({ ctx, page }) => { same(page.wrong, [], 'errors on the page'); await ctx.close(); };

// ── The data ──
once('every page is the one that the script makes from its data', () => {
  assert(made.length > 0, 'no lesson');
  for (const [f, text] of made) assert(fs.existsSync(path.join(ROOT, f)) && read(f) === text, `${f} is old: node scripts/lesson-pages.mjs`);
  const there = fs.readdirSync(path.join(ROOT, 'lessons'), { recursive: true }).filter(f => f.endsWith('.html')).map(f => `lessons/${f}`).sort(); same(there, made.map(([f]) => f).sort(), 'a page that the script no longer makes');
});
const data = f => JSON.parse(read(f.replace('lessons/', 'lessons/data/').replace('/index.html', '.json')));
once('the words are the same in every lesson, each one works alone, and American readers find theirs once', () => {
  const need = text => text.match(/<dl class="need">[\s\S]*?<\/dl>/)[0];
  for (const [f, text] of LESSONS) {
    const d = data(f), all = JSON.stringify(d), page = text.split('<div class="sheet"')[0], drills = JSON.stringify(d.parts);
    for (const no of [/free (place|space)/i, /\bguard/i, /from below/i, /from lesson|lessons before/i, /“Mine!”\./, /change of opponents/, /floor of the other/]) assert(!no.test(all), `${f}: ${all.match(no)?.[0]}`);
    for (const yes of ['(gym)', '(50 x 92 ft)', '(about 3 feet)']) assert(need(page).split(yes).length === 2, `${f}: ${yes} once under what you need`);
    assert(!/\b(gym|ft|feet\)|pinnies|soccer)\b/.test(drills), `${f}: repeated in the drills`); if (/Bibs/.test(all)) assert(need(page).includes('Bibs (pinnies)'), `${f}: pinnies`);
    if (/underarm/.test(drills)) { const u = page.slice(page.indexOf('<section class="part"')); assert(u.indexOf('underarm') === u.indexOf('underarm (US: underhand)') && u.split('underhand').length === 2, `${f}: underhand, the first time and once`); }
    assert(text.includes('<title>') && (d.sport !== 'football' || /<title>[^<]*Football \(soccer\)/.test(text)), `${f}: soccer in the title`);
  }
});
once('the paper has the groups, and what to do with five', () => {
  for (const [f, text] of LESSONS) { const d = data(f), sheet = text.split('<div class="sheet"')[1]; assert(sheet.includes(`<b>Groups:</b> ${d.groups}`), `${f}: groups`); same(sheet.split('<b>Group of five:</b>').length - 1, d.parts.filter(p => p.five && p.easier).length, `${f}: five`); assert(d.parts.every(p => !p.five || p.easier), `${f}: five without easier`); }
});
once('there are cones enough for every drill, and the pickleball has holes', () => {
  for (const [f, text] of LESSONS) { const d = data(f), notes = build(d).notes; same(notes, [], f); for (const [sport, colour] of [['pickleball', '#F7E32C'], ['handball', '#FFC83D'], ['badminton', '#E4573D']]) same(text.includes(`fill="${colour}"`), d.sport === sport, `${f}: its ball`); }
});
once('a mistake in the data is named, and no page is made', () => {
  const part = l => l.parts[2];   // Give and Go
  for (const [what, change, says] of [
    ['minutes', l => { l.parts[0].minutes = 7; }, /46 minutes, not 45/],
    ['an unknown name', l => { part(l).steps[0].moves[0].pass = 'Z'; }, /nobody is called Z/],
    ['a pass to oneself', l => { part(l).steps[0].moves[0].pass = 'A'; }, /A passes to A/],
    ['outside', l => { part(l).steps[1].moves[0].run.A = [9, 3]; }, /A leaves the picture/],
    ['through the defender', l => { part(l).drawing.players.X = [1.7, 6.6]; }, /pass goes through X/],
    ['two on one spot', l => { part(l).steps[1].moves[0].run.A = [1.2, 4.9]; }, /A and B stand on each other/],
    ['a run through a net', l => { part(l).drawing.net = [0.8, 4, 4.2, 4]; }, /A runs through the net/],
    ['a court without lines', l => { part(l).drawing.lines = { of: 'padel', at: [0, 0] }; }, /no lines for padel/],
    ['two balls and one name', l => { l.parts[0].steps[0].moves[0].pass = 'B'; }, /two balls: say who passes to whom/],
    ['a pass without the ball', l => { l.parts[0].steps[0].moves[0].pass = { B: 'A' }; }, /B has no ball/],
    ['two balls for one child', l => { l.parts[0].steps[0].moves[0].pass = { A: 'B', C: 'B' }; }, /one child has two balls/],
    ['too much to read in the class view', l => { l.parts[4].class = "Catch a pass inside the other team's end zone: one point. No dribbling."; }, /End Zone Ball: too long for the class view/],
    ['more cones than the list has', l => { l.parts[1].drawing.cones.push([1, 1], [6, 1]); }, /Pass and Follow: 6 × 5 = 30 cones, the list has 24/],
    ['a sport we do not have', l => { l.sport = 'chess'; }, /no such sport/],
    ['tested', l => { l.parts[0].text += ' Tested on court.'; }, /tested on court/]]) {
    let error = ''; try { build(copy(change)); } catch (e) { error = e.message; }
    assert(says.test(error), `${what}: ${error || 'nothing was said'}`);
  }
});
once('the blocks for Training Sessions are the parts of the lesson, with their minutes', () => {
  const s = sessionOf(build(SAMPLE));
  same(s.plays.map(p => p.duration), SAMPLE.parts.map(p => p.minutes), 'minutes'); same(s.target, SAMPLE.minutes, 'length');
  same(s.plays.map(p => p.kind), ['warmup', 'own', 'own', 'own', 'game', 'talk'], 'kinds of src/sessions.js');
  for (const p of s.plays) assert(p.name.length <= 50 && p.note.length <= 300, `too long for a block: ${p.name}`);
});

once('the real courts have their measurements, and the net in the middle', () => {
  // Width, length and the lines across, from the net, in metres.
  const real = { volleyball: [9, 18, [3, 3]], tennis: [10.97, 23.77, [6.4, 6.4]], pickleball: [6.1, 13.41, [2.13, 2.13]] };
  for (const p of build(JSON.parse(read('lessons/data/test/three-courts.json'))).parts) {
    const svg = p.svgs[0], M = Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]) / p.drawing.size[0], [w, h, across] = real[p.sport], box = svg.match(/class="court" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/).slice(1).map(v => v / M);
    const near = (a, b, what) => assert(Math.abs(a - b) < 0.02, `${p.sport}, ${what}: ${a}, not ${b}`), net = svg.match(/class="net" d="M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)"/).slice(1).map(v => v / M);
    near(box[2], w, 'width'); near(box[3], h, 'length'); near(net[1], box[1] + h / 2, 'net'); near(net[3], net[1], 'net'); assert(net[0] < box[0] && net[2] > box[0] + w, 'posts');
    const lines = [...svg.match(/class="line" d="([^"]+)"/)[1].matchAll(/M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)/g)].map(m => m.slice(1).map(v => v / M)).filter(l => l[1] === l[3] && l[2] - l[0] > 1); same(lines.length, 2, 'lines across');
    lines.forEach((l, i) => near(Math.abs(l[1] - net[1]), across[i], 'line'));
  }
});
once('numbers on the arrows do not cover each other', () => {
  for (const f of fs.readdirSync(path.join(ROOT, 'lessons/data'), { recursive: true }).filter(f => f.endsWith('.json'))) for (const p of build(JSON.parse(read(path.join('lessons/data', f)))).parts) {
    const at = [...(p.svgs?.[0] || '').matchAll(/translate\(([\d.]+) ([\d.]+)\)"><circle class="no"/g)].map(m => [+m[1], +m[2]]);
    at.forEach((a, i) => { for (const b of at.slice(i + 1)) assert(Math.hypot(a[0] - b[0], a[1] - b[1]) > 20, `${f}, ${p.name}`); });
  }
});

once('a rally has a ball and no pass, and everybody reads how long a metre is', () => {
  for (const [f, text] of LESSONS) { const word = /lessons\/badminton/.test(f) ? 'shuttle' : /lessons\/(tennis|pickleball|volleyball)/.test(f) ? 'ball' : 'pass', words = [...text.matchAll(/class="l-pass">(\w+)</g)].map(m => m[1]); same([...new Set(words)], [word], f); same(text.match(/1 metre = one big step/g)?.length, 2, `${f}: page and sheet`); }
});
// Six groups at the same time, or three courts: number x width and the gaps between them, in
// metres. The width is the one in the words, and then the drawing must have the same; without
// one it is the field in the drawing, or how far the players and the cones reach.
const NUMBER = { two: 2, three: 3, six: 6 }, HALL = [28, 15], M = '(\\d+(?:\\.\\d+)?)';
const reach = (d, steps, i) => { const all = [...Object.values(d.players), ...(d.cones || []), ...steps.flatMap(s => s.moves.flatMap(m => [m.run, m.shift].flatMap(o => Object.values(o || {})))).flatMap(v => (Array.isArray(v[0]) ? v : [v]))].map(q => q[i]); return Math.max(...all) - Math.min(...all); };
function roomOf(l) {
  const sums = []; let before;
  const gapIn = s => (/half a metre apart/.test(s) ? 0.5 : /one big step apart/.test(s) ? 1 : Number(s.match(new RegExp(`${M} metres? apart`))?.[1] || 0));
  const small = l.space.match(new RegExp(`Six small courts of ${M} x ${M} m side by side[^.]*`)); if (small) sums.push({ name: 'small courts', n: 6, wide: Number(small[1]), gap: gapIn(small[0]), hall: HALL[0] });
  for (const p of l.parts) {
    const d = p.drawing; if (!d) continue;
    const said = [p.text, p.safety || ''].join(' ').split(/(?<=[.!?])\s+/).find(s => /\b(two|three|six) (small )?(lanes|streets|fields|courts|triangles|goals)\b[^,]*(side by side|along (the hall|each side of the hall|each long wall))|^Six fields, three along each side/i.test(s));
    if (!said) { if (/^The same field/.test(p.text) && before) sums.push({ ...before, name: p.name, wide: d.court[2] }); continue; }
    const words = `${p.text} ${said}`, pair = said.match(new RegExp(`${M} by ${M} metres`)), one = words.match(new RegExp(`(?:lane|field|court|street)s?\\b[^.]*?(?:\\.\\d[^.]*?)?${M} metres wide`, 'i')), wide = Number(pair?.[1] || (/cones, \d/.test(one?.[0]) ? 0 : one?.[1])) || null;
    const n = NUMBER[(/three along/i.test(said) ? 'three' : said.match(/\b(two|three|six)\b/i)[1]).toLowerCase()], gap = gapIn(said), size = d.court ? d.court.slice(2) : [reach(d, p.steps, 0), reach(d, p.steps, 1)];
    if (wide && d.court) assert(Math.abs(wide - d.court[2]) < 0.05, `${l.name}, ${p.name}: ${wide} metres in the words, ${d.court[2]} in the drawing`);
    if (/two across/.test(said)) { sums.push({ name: p.name, n, wide: Math.max(...size), gap, hall: HALL[0] }, { name: `${p.name}, across`, n: 2, wide: Math.min(...size), gap, hall: HALL[1] }); continue; }
    before = { name: p.name, n, wide: wide || size[0], gap, hall: HALL[0] }; sums.push(before);
  }
  return sums.map(s => ({ ...s, sum: Math.round((s.n * s.wide + (s.n - 1) * s.gap) * 10) / 10 }));
}
once('everything that stands side by side has room in the hall, 28 metres long and 15 wide', () => {
  const lessons = LESSONS.map(([f]) => JSON.parse(read(`lessons/data/${f.split('/').slice(1, 3).join('/')}.json`))), tight = [];
  for (const l of lessons) { const sums = roomOf(l); assert(sums.length, `${l.sport}, ${l.name}: nothing to add up`); for (const s of sums) if (s.sum > s.hall) tight.push(`${l.sport}, ${l.name}, ${s.name}: ${s.n} x ${s.wide} and ${s.n - 1} x ${s.gap} are ${s.sum} metres, the hall has ${s.hall}`); }
  assert(!tight.length, tight.join(' | '));
  const wider = structuredClone(lessons.find(l => l.sport === 'handball' && l.no === 3)); for (const p of wider.parts.slice(1, 4)) { p.drawing.court[2] = 4; p.text = p.text.replace('3.5 metres', '4 metres'); }
  same(roomOf(wider).map(s => s.sum), [29, 29, 29, 27], 'half a metre more is too much');
});

once('badminton has shuttles, not balls', () => {
  for (const [f, html] of LESSONS.filter(([f]) => /badminton/.test(f))) { const text = html.replace(/<(script|style)\b.*?<\/\1>/gs, '').replace(/<[^>]+>/g, ' ').replace(/Racket and Ball/g, ''), at = text.search(/\bballs?\b/i); assert(at < 0, `${f}: ${text.slice(Math.max(0, at - 40), at + 30)}`); assert(/With fewer shuttles|with fewer shuttles/.test(text), `${f}: fewer shuttles`); }
});

once('a ball that comes back from a wall goes to the wall first', () => {
  const l = JSON.parse(read('lessons/data/handball/three-steps-and-shoot.json')), p = build(l).parts.find(x => x.name === 'Step, Step, Step, Throw'), [px, py] = p.steps[1].moves[0].off, M = 50, way = p.moves.beats.flatMap(b => (b.ball || []).length === 3 ? [b.ball] : [])[0];
  assert(way, 'the ball has three points'); assert(Math.hypot((way[1][0] + 28) / M - px, (way[1][1] + 17) / M - py) < 0.1, JSON.stringify(way));   // 28 and 17: the ball is drawn beside who has it
  const wrong = structuredClone(l); wrong.parts.find(x => x.name === p.name).steps[1].moves[0].off = [px, -2]; let said = ''; try { build(wrong); } catch (e) { said = e.message; } assert(/off/.test(said), said || 'a place outside the picture is refused');
});
// Every arrow of a page: its way, and where its number stands.
const nearTo = (p, [a, b], [c, d]) => { const [x, y] = [c - a, d - b], q = Math.max(0, Math.min(1, ((p[0] - a) * x + (p[1] - b) * y) / (x * x + y * y || 1))); return Math.hypot(a + x * q - p[0], b + y * q - p[1]); };
const arrowsOf = svg => [...svg.matchAll(/<g data-a="(\d+)" class="\w+">(?:<path class="way" d="([^"]*)"\/><path class="head" d="M([\d.,-]+)[^"]*"\/>)?(?:<g transform="translate\(([^)]*)\)[^>]*><circle class="no")?/g)].map(m => ({ i: m[1], way: m[2] ? [...m[2].matchAll(/([\d.-]+),([\d.-]+)/g), m[3].match(/([\d.-]+),([\d.-]+)/)].map(q => [+q[1], +q[2]]) : [], at: m[4]?.split(' ').map(Number) }));
const away = (p, way) => Math.min(99, ...way.slice(1).map((b, i) => nearTo(p, way[i], b)));
once('no arrow goes through the figure of another number or through a word', () => {
  let seen = 0;
  for (const [f, text] of LESSONS) for (const [svg] of text.matchAll(/<svg class="(?:upright|lying)".*?<\/svg>/gs)) {
    const arrows = arrowsOf(svg);
    for (const a of arrows) for (const b of arrows) if (a.at && a !== b) { seen++; assert(away(a.at, b.way) >= 7, `${f}: an arrow goes through the number of arrow ${a.i}, ${away(a.at, b.way).toFixed(1)}`); }
    for (const [, place, , word] of svg.matchAll(/<g transform="translate\(([^)]*)\)( rotate\(-90\))?"><text class="label" y="5"[^>]*>(kitchen)</g)) { const [x, y] = place.split(' ').map(Number); for (const a of arrows) for (let q = -28; q <= 28; q += 7) assert(away([x, y + q], a.way) >= 7, `${f}: an arrow goes through “${word}”`); }
  }
  assert(seen > 500, `only ${seen} looked at`);
});
once('an arrow is never only its point', () => {
  for (const [f, text] of LESSONS) for (const { i, way } of arrowsOf(text)) if (way.length) { const l = way.slice(1).reduce((n, b, k) => n + Math.hypot(b[0] - way[k][0], b[1] - way[k][1]), 0); assert(l > 16, `${f}: arrow ${i} is ${l.toFixed(1)} long`); }
});
once('numbers stand on no player and no ball', () => {
  for (const [f, text] of LESSONS) for (const svg of text.split('class="sheet"')[0].match(/<div class="board"[\s\S]*?<svg class="lying"/g)) {
    const points = (re, far) => [...svg.matchAll(re)].map(m => [+m[1], +m[2], far]), w = Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]);
    const taken = [...points(/data-t="\d"><g transform="translate\(([\d.]+) ([\d.]+)\)"><(?!g)/g, 30), ...points(/data-ball="" data-size="1" transform="translate\(([\d.]+) ([\d.]+)\)/g, 15)]; assert(taken.length > 2 && w, `${f}: no players found`);
    for (const [x, y] of points(/translate\(([\d.]+) ([\d.]+)\)"><circle class="no"/g)) for (const [a, b, far] of taken) assert(Math.hypot(a - x, b - y) > far, `${f}: a number at ${x}, ${y}`);
  }
});

// ── Open ──
once('search engines find every lesson, and neither the test page nor the part that is Pro', () => {
  assert(LIVE, 'the switch is off'); const map = [...read('sitemap.xml').matchAll(/<loc>https:\/\/courtdraw\.app(\/lessons\/[^<]*)/g)].map(m => m[1]).sort(), at = f => `/${f.replace('index.html', '')}`;
  const hidden = f => f.startsWith('lessons/test/') || f.endsWith('rest.html');
  for (const [f, text] of made) { same(/<meta name="robots" content="noindex/.test(text), hidden(f), `${f}: noindex`); same(text.includes(`<link rel="canonical" href="https://courtdraw.app${at(f)}" />`), !hidden(f), `${f}: canonical`); }
  same(map, made.filter(([f]) => !hidden(f)).map(([f]) => at(f)).sort(), 'the sitemap');
});
once('the homepage, the page for PE teachers and the app lead to the lessons, and name them in the right list', () => {
  const pages = ['index.html', 'pe-teachers/index.html'], count = LESSONS.length, free = [...PRO_ON.get(LIST).matchAll(/free-tag/g)].length;
  for (const f of [...pages, 'courtdraw-app.html', 'llms.txt']) { const text = read(f); assert(/(href="|\()(https:\/\/courtdraw\.app)?\/lessons\/["#)]/.test(text), `${f} has no link`); for (const m of text.matchAll(/(?:"|\()(?:https:\/\/courtdraw\.app)?\/(lessons\/[^"#)]*)/g)) assert(fs.existsSync(path.join(ROOT, m[1], 'index.html')), `${f}: ${m[1]}`); }
  for (const f of pages) { const [, a, b] = read(f).split('<div class="plans">')[1].split(/<h3 class="plan-name">/); assert(a.includes(`<li>${free} ready-made PE lessons</li>`) && b.includes(`<li>All ${count} ready-made PE lessons</li>`), `${f}: the lists`); }
  assert(read('courtdraw-app.html').includes(`All ${count} ready-made PE lessons`), 'the list in the app');
  for (const a of read('pe-teachers/index.html').matchAll(/href="\/(lessons\/\w+\/[^"]*)"/g)) assert(!PRO_ON.has(`${a[1]}rest.html`), `${a[1]} is not free`);
});
test('on courtdraw.app a lesson opens, and the test page does not', async () => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage();
  await ctx.route('**', r => { const u = new URL(r.request().url()), f = path.join(ROOT, u.pathname.replace(/\/$/, '/index.html')); return u.hostname === 'courtdraw.app' && fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'text/plain' }) : r.fulfill({ status: 404, body: '' }); });
  for (const at of ['/lessons/', AT, LOCKED]) { await page.goto(`https://courtdraw.app${at}`); await page.waitForTimeout(300); same(page.url(), `https://courtdraw.app${at}`, 'where it leads'); assert(await page.locator('h1').first().isVisible(), at); }
  await page.goto('https://courtdraw.app/lessons/test/three-courts/').catch(() => {}); await page.waitForURL('https://courtdraw.app/404.html', { timeout: 8000 });
  await ctx.close();
});

// ── The page ──
for (const size of Object.keys(SCREENS)) test(`${size}: everything fits, buttons are large enough, and letters can be read`, async () => {
  const o = await open(size), { page } = o;
  same(await wide(page), 0, 'too wide');
  const small = await page.evaluate(() => [...document.querySelectorAll('.screen button, .screen summary, .order a')].filter(b => b.getBoundingClientRect().height < 44).map(b => b.textContent)); same(small, [], 'small buttons');
  const letters = await page.evaluate(() => [...document.querySelectorAll('.board > .upright')].map(s => s.getBoundingClientRect().width / s.viewBox.baseVal.width * 18)); same(letters.length, 5, 'drawings'); for (const px of letters) assert(px >= 9.5, `letters of ${px}px`);
  if (size === 'iPhone') assert(await page.evaluate(() => document.querySelector('#print').getBoundingClientRect().bottom < innerHeight), 'the four buttons are not on the first screen');
  await close(o);
});
for (const size of ['smallest phone', 'iPhone', 'iPad']) test(`${size}: the courts with a net fit, and their letters can be read`, async () => {
  const o = await open(size, { at: '/lessons/test/three-courts/' }), { page } = o; same(await wide(page), 0, 'too wide');
  const all = await page.evaluate(() => [...document.querySelectorAll('.board > .upright')].map(s => { const b = s.getBoundingClientRect(), n = s.querySelector('.net').getBoundingClientRect(); return [b.width / s.viewBox.baseVal.width * 18, n.left > b.left && n.right < b.right]; }));
  same(all.length, 3, 'courts'); for (const [px, inside] of all) assert(px >= 9.5 && inside, `letters of ${px}px, net inside: ${inside}`); await close(o);
});
test('a drawing starts when it is seen, one at a time, and its sentence is marked', async () => {
  const o = await open('iPhone'), { page } = o, board = page.locator('[data-board="1"]');
  await board.scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector('[data-board="1"]').scrollIntoView({ block: 'center', behavior: 'instant' }));
  const places = () => board.evaluate(b => [...b.querySelectorAll('.upright [data-t]')].map(g => g.getAttribute('transform')).join());
  const before = await places(); await page.waitForFunction(() => document.querySelector('[data-play="1"]').textContent.includes('Pause')); await page.waitForTimeout(1800);
  assert(await places() !== before, 'nobody moves'); same(await page.locator('#pass-and-follow .steps li.now').count(), 1, 'sentences');
  await page.evaluate(() => document.querySelector('[data-board="3"]').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(() => document.querySelector('[data-play="3"]').textContent.includes('Pause') && !document.querySelector('[data-play="1"]').textContent.includes('Pause'));
  await close(o);
});
test('with two balls each one goes its own way, and comes back to who started', async () => {
  const o = await open('computer', { still: true }), { page } = o, balls = () => page.evaluate(() => { const b = document.querySelector('[data-board="0"] .upright').getBoundingClientRect(); return [...document.querySelectorAll('[data-board="0"] .upright [data-ball], [data-board="0"] .upright [data-t="4"] > g')].map(g => { const r = g.getBoundingClientRect(); return [Math.round(r.x - b.x), Math.round(r.y - b.y)]; }); });
  const start = await balls(); same(start.length, 2, 'balls'); await page.click('[data-step="0"]'); await page.waitForTimeout(200);
  const then = await balls(); for (const k of [0, 1]) assert(Math.hypot(then[k][0] - start[k][0], then[k][1] - start[k][1]) > 50, `ball ${k + 1} does not move`); assert(then[0][0] > start[0][0] && then[1][0] < start[1][0], 'both go the same way');
  await close(o);
});
test('"Next step" shows one whole sentence: the pass and the run after it', async () => {
  const o = await open('computer', { still: true }), { page } = o, x = n => page.evaluate(n => document.querySelectorAll('[data-board="1"] .upright [data-t]')[n].transform.baseVal[0].matrix.e, n);
  await page.click('[data-step="1"]'); same(await x(0), 0, 'A before the pass is there');
  await page.waitForFunction(() => document.querySelector('[data-board="1"] .upright [data-t]').transform.baseVal[0].matrix.e > 100);
  same(await page.locator('#pass-and-follow .steps li').evaluateAll(l => l.map(e => e.classList.contains('now'))), [true, false, false, false], 'marked');
  await close(o);
});
test('easier, harder and group of five are folded away and open with a tap', async () => {
  const o = await open('smallest phone'), { page } = o, d = page.locator('#give-and-go details');
  assert(!await d.locator('dl').isVisible(), 'open from the start'); await d.locator('summary').click();
  same(await d.locator('dt').allTextContents(), ['Easier', 'Harder', 'Group of five'], 'what is in it'); assert(await d.locator('dl').isVisible(), 'closed'); same(await wide(page), 0, 'too wide');
  await close(o);
});

// ── The film ──
once('the film takes about one minute', () => { for (const [f, text] of LESSONS) { const ms = JSON.parse(text.match(/id="lesson">(.*?)<\/script>/)[1]).filmMs; assert(ms > 45e3 && ms <= 65e3, `${f}: ${ms / 1000} s`); } });
for (const size of Object.keys(SCREENS)) test(`${size}: the film shows one drill after another, and stops, goes on and goes back`, async () => {
  const o = await open(size), { page } = o, title = () => page.locator('.f-title').textContent(), places = () => page.evaluate(() => [...document.querySelectorAll('.f-stage [data-t], .f-stage [data-ball]')].map(g => g.getAttribute('transform')).join());
  await page.click('#watch'); same(await title(), 'Warm-up: Find a Space', 'first');
  const first = await places(); await page.waitForFunction(was => [...document.querySelectorAll('.f-stage [data-t], .f-stage [data-ball]')].map(g => g.getAttribute('transform')).join() !== was, first);
  await page.click('.f-play'); const here = await places(); await page.waitForTimeout(500); same(await places(), here, 'it goes on after Pause');
  await page.click('.f-play'); await page.waitForTimeout(700); assert(await places() !== here, 'it does not go on');
  for (const want of ['Drill 1: Pass and Follow', 'Drill 2: Give and Go', 'Drill 3: Three Against One', 'Small game: End Zone Ball']) {
    await page.click('.f-next'); same(await title(), want, 'next');
    const fits = await page.evaluate(() => { const s = document.querySelector('.f-stage > svg').getBoundingClientRect(), b = document.querySelector('.f-stage').getBoundingClientRect(), say = document.querySelector('.f-say'), bar = document.querySelector('.f-bar').getBoundingClientRect(); return s.width > 100 && s.left >= b.left - 1 && s.right <= b.right + 1 && s.top >= b.top - 1 && s.bottom <= b.bottom + 1 && say.scrollHeight <= say.clientHeight + 1 && bar.bottom <= innerHeight; }); assert(fits, `${want} does not fit`);
  }
  assert(await page.locator('.f-next').isDisabled(), 'after the last one'); await page.click('.f-back'); same(await title(), 'Drill 3: Three Against One', 'back');
  await page.goBack(); await page.waitForFunction(() => !document.querySelector('#film').open); assert(page.url().endsWith(AT), 'the back gesture leaves the page');
  await close(o);
});
test('the film goes from drill to drill by itself and offers to watch it again', async () => {
  const o = await open('iPhone'), { page } = o;
  // Twenty times as quick: only the clock of the page is another one.
  await page.evaluate(() => { const real = performance.now.bind(performance), t0 = real(), set = window.setTimeout, raf = window.requestAnimationFrame; window.setTimeout = (f, ms, ...a) => set(f, ms / 20, ...a); performance.now = () => t0 + (real() - t0) * 20; window.requestAnimationFrame = f => raf(() => f(performance.now())); });
  await page.evaluate(() => { window.seen = []; new MutationObserver(() => seen.push(document.querySelector('.f-title').textContent)).observe(document.querySelector('.f-title'), { childList: true }); });
  await page.click('#watch'); await page.waitForFunction(() => document.querySelector('.f-play').textContent.includes('Watch again'), null, { timeout: 30000 });
  same(await page.evaluate(() => seen), ['Warm-up: Find a Space', 'Drill 1: Pass and Follow', 'Drill 2: Give and Go', 'Drill 3: Three Against One', 'Small game: End Zone Ball'], 'the order');
  await page.click('.f-play'); same(await page.locator('.f-title').textContent(), 'Warm-up: Find a Space', 'again'); await close(o);
});

// ── The class view ──
for (const size of Object.keys(SCREENS)) test(`${size}: the class sees every part with its clock, large, and "Next"`, async () => {
  const o = await open(size), { page } = o;
  await page.click('#show'); await page.waitForSelector('#session-run.open');
  for (const [i, p] of SAMPLE.parts.entries()) {
    same(await page.locator('.sr-at').textContent(), `${i + 1} of 6`, 'where'); assert((await page.locator('.sr-name').textContent()).includes(p.name), p.name);
    assert(new RegExp(`^(${p.minutes}:00|${p.minutes - 1}:5\\d)$`).test(await page.locator('.sr-clock').textContent()), `clock of ${p.name}`);
    same(await page.locator('.sr-note').textContent(), p.class || p.words, 'what the children read');
    if (size !== 'smallest phone') assert(await page.evaluate(() => { const n = document.querySelector('.sr-note'); return n.scrollHeight <= n.clientHeight + 1; }), `${p.name}: the words for the class are cut`);
    if (p.drawing) { await page.waitForSelector('.sr-stage > svg'); const part = await page.evaluate(() => { const s = document.querySelector('.sr-stage > svg').getBoundingClientRect(), b = document.querySelector('.sr-stage').getBoundingClientRect(); return [Math.max(s.width / b.width, s.height / b.height), s.width <= b.width + 1 && s.height <= b.height + 1]; }); assert(part[0] > 0.98 && part[1], `${p.name}: ${part}`); }
    await page.click('.sr-next');
  }
  same([await page.locator('.sr-done').textContent(), await page.locator('.sr-next').innerText(), await page.locator('.sr-close').isVisible()], ['Done: 6 blocks, 45 minutes', 'Close', false], 'the end'); await page.click('.sr-next'); await page.waitForFunction(() => !document.querySelector('#session-run.open')); same(await page.evaluate(() => document.activeElement.id), 'show', 'the focus afterwards');
  same(await page.evaluate(() => Object.keys(localStorage)), [], 'something was kept'); await close(o);
});
test('the class view moves the drawing, and the page behind it rests', async () => {
  const o = await open('iPad'), { page } = o; await page.click('#show'); await page.click('.sr-next'); await page.waitForSelector('.sr-stage > svg'); const at = () => page.evaluate(() => document.querySelector('.sr-stage [data-t]').getAttribute('transform')), was = await at();
  await page.waitForFunction(w => document.querySelector('.sr-stage [data-t]').getAttribute('transform') !== w, was); assert(await page.evaluate(() => [...document.querySelectorAll('[data-play]')].every(b => !b.textContent.includes('Pause'))), 'another one moves too'); await close(o);
});

// ── All of them ──
test('every lesson: nothing is too wide, the class can read its words, and it prints on one page', async () => {
  const o = await open('iPhone', { still: true }), { page } = o;
  const go = async (f, page = o.page) => { const at = f.replace('index.html', ''); await page.goto(`${BASE}/${at}`); return at; };
  await page.emulateMedia({ media: 'print' }); await page.setViewportSize({ width: Math.floor((215.9 - 22) * 96 / 25.4), height: 900 });
  for (const [f] of LESSONS) { const at = await go(f), high = await page.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().height * 25.4 / 96); assert(high > 100 && high < 279.4 - 20 - 5, `${at}: ${Math.round(high)} mm on Letter`); }
  // A page of its own for each size: the class view is in full screen, where a window keeps its size.
  for (const [width, height] of [[390, 664], [360, 640]]) { const page = await o.ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', e => o.page.wrong.push(e.message)); await page.setViewportSize({ width, height }); for (const [f] of LESSONS) {
    const at = await go(f, page); same(await wide(page), 0, `${at} is too wide`); await page.click('#show'); await page.waitForSelector('#session-run.open');
    for (let i = 0; i < 6; i++) { assert(await page.evaluate(() => { const n = document.querySelector('.sr-note'); return n.scrollHeight <= n.clientHeight + 1; }), `${width}, ${at}, part ${i + 1}: the words are cut`); await page.click('.sr-next'); }
  } await page.close(); }
  await close(o);
});

// ── The list ──
for (const size of Object.keys(SCREENS)) test(`${size}: the list shows every lesson in its order, and one sport when asked`, async () => {
  const o = await open(size, { at: '/lessons/' }), { page } = o, seen = () => page.locator('.card:visible h3').allTextContents(); same(await wide(page), 0, 'too wide');
  same((await seen()).length, LESSONS.length, 'lessons'); same((await seen()).slice(0, 4), ['Pass and Move', 'Dribble with Your Head Up', 'Stop and Shoot', 'Three Against Three'], 'the order');
  same(await page.locator('.what').allTextContents(), LESSONS.map((_, i) => `Lesson ${i % 4 + 1}`), 'numbers'); same(await page.locator('.c-pic > svg:visible').count(), LESSONS.length, 'drawings');
  assert((await page.locator('.sports a').evaluateAll(l => l.map(a => a.getBoundingClientRect().height))).every(h => h >= 44), 'small buttons');
  await page.click('.sports a[href="#tennis"]'); same(await seen(), ['Racket and Ball', 'Turn and Hit', 'Rally Together', 'Serve and Play'], 'tennis'); assert(page.url().endsWith('#tennis'), 'the address'); same(await page.locator('.sports [aria-current]').textContent(), 'Tennis', 'marked');
  await page.locator('.card:visible').nth(1).click(); await page.waitForURL('**/lessons/tennis/turn-and-hit/'); await page.click('.top a[href^="/lessons/"]'); await page.waitForURL('**/lessons/#tennis'); same((await seen()).length, 4, 'back to tennis');
  await page.click('.sports a[href="#all"]'); same((await seen()).length, LESSONS.length, 'all again'); await close(o);
});
once('every card leads to a lesson, and the test page is not in the list', () => {
  const text = PRO_ON.get(LIST), to = [...text.matchAll(/class="card" href="\/(.*?)"/g)].map(m => `${m[1]}index.html`).sort(); same(to, LESSONS.map(([f]) => f).sort(), 'links'); assert(!text.includes('lessons/test'), 'the test page'); assert(/<title>PE Lesson Plans with Moving Drills/.test(text), 'title');
});

// ── From one lesson to the next, and who the letters are ──
once('every lesson says its number and leads to the next one, the last one to the list', () => {
  const at = f => `/${f.replace('index.html', '')}`, go = text => text.match(/<nav class="next"[^>]*><a class="btn" href="([^"]*)">([^<]*)/).slice(1);
  const order = [...new Map(ALL_OPEN).get(LIST).matchAll(/class="card" href="\/(.*?)"/g)].map(m => `${m[1]}index.html`); same(order.length, LESSONS.length, 'lessons');
  for (const [i, f] of order.entries()) for (const [set, name] of [[new Map(ALL_OPEN), 'open'], [PRO_ON, 'Pro']]) {
    const text = set.get(f), d = data(f), to = order[i + 1]; assert(new RegExp(`class="kicker">[A-Z][a-z]+(?: .soccer.)?, lesson ${d.no} of 4<`).test(text), `${f}: its number`);
    const [href, words] = go(text); same(href, to ? at(to) : '/lessons/', `${f}, ${name}: the next one`); assert(to ? words.includes(`lesson ${data(to).no}, ${esc(data(to).name)}`) : words === 'All lessons', `${f}: ${words}`);
    same(/of every sport come with <a href="\/pe-teachers\/#pro-plan">Pro/.test(text), name === 'Pro' && d.no === 1, `${f}, ${name}: the line about Pro`);
    const nav = text.match(/<nav class="next"[\s\S]*?<\/nav>/)[0], free = order.filter(x => data(x).no === 1).length - 1; same(/<\/span><\/a>/.test(nav) && nav.includes('<span class="pro">Pro</span></a>'), name === 'Pro' && !!to && data(to).no > 1, `${f}, ${name}: the sign at the next one`);
    same(nav.includes(`<a class="btn" href="/lessons/#free">${free} more free lessons</a>`), name === 'Pro' && d.no === 1, `${f}, ${name}: the other free ones`); same(free, LESSONS.length / 4 - 1, 'free ones');
  }
  same(order.filter(f => data(f).no === 1).map(f => f.split('/')[2]), ['pass-and-move', 'stop-look-pass', 'catch-throw-move', 'catch-and-throw-on-the-run', 'racket-and-shuttle', 'racket-and-ball', 'paddle-and-kitchen'], 'the first ones');
});
once('the letters are explained once on the page, under the first drawing, and once on the sheet', () => {
  const words = 'A, B, C, D = the players of one group. X = the other team or the defender. From drill 1 on, all six groups play at the same time.';
  for (const [f, text] of LESSONS) { const [page, sheet] = text.split('<div class="sheet"'); same([page.split(words).length, sheet.split(words).length], [2, 2], f); assert(page.indexOf(words) > page.indexOf('data-board="0"') && page.indexOf(words) < page.indexOf('data-part="1"'), `${f}: not under the first drawing`); }
});
test('the class view from 1000 pixels: large words, nothing cut, and the sentence of the step that moves', async () => {
  for (const [width, height, large] of [[1920, 1080, 56], [1366, 768, 40], [1180, 820, 38], [1024, 768, 33], [1093, 614, 33]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' }), page = await ctx.newPage(); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message)); await page.route(u => u.origin !== BASE, r => r.abort());
    await page.goto(BASE + AT); await page.click('#show'); await page.waitForSelector('#session-run.open .sr-stage svg'); await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => document.querySelector('.sr-at').textContent.startsWith('2'));
    const sizes = await page.evaluate(() => ['.sr-note', '.sr-step', '.sr-name'].map(q => parseFloat(getComputedStyle(document.querySelector(q)).fontSize))); assert(sizes.every(s => s >= large) && sizes[2] > sizes[0], `${width}: ${sizes}`);
    const says = JSON.parse(await page.locator('#lesson').textContent()).parts[1].says.map(s => s.say), seen = new Set(); for (let i = 0; i < 60 && seen.size < 2; i++) { seen.add(await page.locator('.sr-step').textContent()); await page.waitForTimeout(150); }
    assert(seen.size > 1 && [...seen].every(s => says.includes(s)), [...seen].join(' | ')); await close({ ctx, page });
  }
  // The lessons with the most to read: on an iPad on its side and a small laptop nothing is cut.
  for (const [width, height] of [[1024, 768], [1093, 614]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' }), page = await ctx.newPage(); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message)); await page.route(u => u.origin !== BASE, r => r.abort());
    for (const at of ['pickleball/serve-and-two-bounces', 'volleyball/the-overhead-pass', 'football/two-against-one', 'basketball/pass-and-move']) {
      await page.goto(`${BASE}/lessons/${at}/`); await page.click('#show'); const says = JSON.parse(await page.locator('#lesson').textContent()).parts.map(p => (p.says || []).map(s => s.say).sort((a, b) => b.length - a.length)[0]);
      for (const [i, longest] of says.entries()) {
        await page.waitForFunction(n => document.querySelector('.sr-at')?.textContent.startsWith(n), `${i + 1}`);
        const cut = await page.evaluate(t => { if (t) document.querySelector('.sr-step').textContent = t; return ['.sr-name', '.sr-note', '.sr-say', '.sr-text'].filter(q => { const e = document.querySelector(q); return e.scrollHeight > e.clientHeight + 4 || e.scrollWidth > e.clientWidth + 1; }); }, longest); same(cut, [], `${width} x ${height}, ${at}, block ${i + 1}: cut`);
        await page.keyboard.press('ArrowRight');
      }
    }
    await close({ ctx, page });
  }
  { const o = await open('iPhone'); await o.page.click('#show'); await o.page.waitForSelector('#session-run.open .sr-stage svg'); assert(!await o.page.locator('.sr-step').isVisible(), 'iPhone: it was to stay as it is'); await close(o); }
});

test('the class view on an iPad held upright: the sentence of the step under the drawing, larger words, nothing cut', async () => {
  await Promise.all([[768, 954], [820, 1106], [1024, 1292]].map(async ([width, height]) => {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort());
    for (const at of ['pickleball/serve-and-two-bounces', 'volleyball/the-overhead-pass', 'football/two-against-one', 'volleyball/three-touches']) {
      const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message));
      await page.goto(`${BASE}/lessons/${at}/`); await page.click('#show'); const says = JSON.parse(await page.locator('#lesson').textContent()).parts.map(p => (p.says || []).map(s => s.say).sort((a, b) => b.length - a.length)[0]);
      for (const [i, longest] of says.entries()) {
        await page.waitForFunction(n => document.querySelector('.sr-at')?.textContent.startsWith(n), `${i + 1}`);
        const got = await page.evaluate(t => { const $ = q => document.querySelector(q), size = q => parseFloat(getComputedStyle($(q)).fontSize); if (t) $('.sr-step').textContent = t; const s = $('.sr-step').getBoundingClientRect(), d = $('.sr-stage').getBoundingClientRect();
          return { cut: ['.sr-name', '.sr-note', '.sr-say', '.sr-text'].filter(q => { const e = $(q); return e.scrollHeight > e.clientHeight + 4 || e.scrollWidth > e.clientWidth + 1; }), low: !!t && !(s.height > 40 && s.top >= d.bottom && s.top < d.bottom + 30), small: !!t && !(size('.sr-step') >= 28 && size('.sr-note') >= 26) }; }, longest);
        same(got, { cut: [], low: false, small: false }, `${width} x ${height}, ${at}, block ${i + 1}`); await page.keyboard.press('ArrowRight');
      }
      assert(!page.wrong.length, page.wrong.join()); await page.close();
    }
    await ctx.close();
  }));
});

// ── Free and Pro ── with the setting on.
// Firebase as the page sees it: who is signed in, and what is in their document; null: it cannot be read.
const LOCKED = '/lessons/basketball/stop-and-shoot/', BUTTONS = ['#watch', '#show', '#print'];
const visitor = (user, { kept = user, storage = {} } = {}) => async ctx => {
  ctx.asked = []; ctx.user = user;
  await ctx.addInitScript(([kept, storage]) => { if (kept) localStorage.setItem('firebase:authUser:x:[DEFAULT]', JSON.stringify({ uid: 'coach' })); for (const [k, v] of Object.entries(storage)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); window.print = () => { window.printed = true; }; }, [kept !== undefined, storage]);
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => { ctx.asked.push(r.request().url()); if (ctx.user === 'offline') return r.abort();
    r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: `export const initializeApp = () => ({}), initializeAuth = () => ({ app: {}, currentUser: ${ctx.user === undefined ? 'null' : "{ uid: 'coach' }"}, authStateReady: async () => {} }), indexedDBLocalPersistence = 0, browserLocalPersistence = 0, browserSessionPersistence = 0, getFirestore = () => ({}), doc = (db, ...at) => at.join('/');
      export const getDoc = async at => { if (at !== 'users/coach') throw new Error(at); const d = ${JSON.stringify(ctx.user ?? null)}; if (!d) throw new Error('unavailable'); return { exists: () => true, data: () => d }; };` }); });
};
const locked = (user, more = {}) => open(more.size || 'iPhone', { at: LOCKED, base: PRO_BASE, before: visitor(user, more) }), drawings = page => page.locator('.board').count();
once('with the setting for Pro on, the first lesson of a sport is complete and the others keep the rest out of the page', () => {
  for (const [f, text] of LESSONS) {
    const lesson = JSON.parse(read(f.replace('lessons/', 'lessons/data/').replace('/index.html', '.json'))), now = PRO_ON.get(f), rest = PRO_ON.get(f.replace('index.html', 'rest.html'));
    if (lesson.no === 1) { same(now.replace(/ <span class="pro">Pro<\/span>(<\/a>)<a class="btn" href="\/lessons\/#free">.*?<\/a><p class="small">This lesson is free\..*?<\/p>/, '$1') === text, true, `${f} without the line about Pro is the same`); assert(!rest, `${f} has a rest`); continue; }
    for (const p of lesson.parts) { assert(now.includes(esc(p.name)), `${f}: ${p.name} is not in the order`); for (const s of p.steps || []) { const there = esc(s.text); same(now.includes(there), p.kind === 'warmup', `${f}, ${p.name}: ${there}`); assert(rest.includes(there), `${f}: not in the rest: ${there}`); } }
    assert(/noindex/.test(rest) && rest.includes("location.replace('./')"), `${f}: the rest opens by itself`);
  }
  same(PRO_ON.get(LIST).match(/free-tag/g).length, LESSONS.length / 4, 'free ones in the list');
});
for (const size of Object.keys(SCREENS)) test(`Pro, ${size}: who is not signed in sees the warm-up and what Pro gives, and nothing more is loaded`, async () => {
  const o = await locked(undefined, { size }), { page, ctx } = o; same(await drawings(page), 1, 'drawings'); same(await wide(page), 0, 'too wide');
  for (const q of BUTTONS) { await page.evaluate(() => { scrollTo(0, 0); document.activeElement.blur(); }); await page.click(q); await page.waitForFunction(() => document.activeElement.closest('#pro')); }
  same(await page.locator('#pro a').evaluateAll(l => l.map(a => a.getAttribute('href'))), ['/login.html?checkout=proMonthly', '/pe-teachers/#pro-plan', `/login.html?next=${encodeURIComponent(LOCKED)}`, '/lessons/basketball/pass-and-move/'], 'where the links lead');
  same(await page.evaluate(() => [...document.querySelectorAll('.order a, .screen .btn')].filter(a => a.getBoundingClientRect().height < 44 || a.hash && !document.querySelector(a.hash) && a.pathname === location.pathname).length), 0, 'small buttons or links to nowhere');
  same(ctx.asked, [], 'Firebase was loaded'); await close(o);
});
test('Pro: what the lesson says about the price is what the price block says, in the currency of the visitor, and the other free lessons are one tap away', async () => {
  const home = read('index.html').match(/const PRICING = \{[\s\S]*?\};/)[0];
  for (const [zone, money] of [['Europe/Budapest', 'EUR'], ['Europe/London', 'GBP'], ['America/Chicago', 'USD'], ['America/Toronto', 'CAD'], ['Australia/Sydney', 'AUD'], ['Pacific/Auckland', 'AUD'], ['Asia/Tokyo', 'EUR']]) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, timezoneId: zone, serviceWorkers: 'block' }), page = await ctx.newPage(); page.wrong = []; page.on('pageerror', e => page.wrong.push(e.message)); await ctx.route(u => u.origin !== PRO_BASE, r => r.abort());
    const [, sign, month, year] = home.match(new RegExp(`${money}: \\{ symbol: '([^']+)', proMonthly: (\\d+), proYearly: (\\d+)`)), about = money === 'EUR' ? '' : 'about ';
    await page.goto(PRO_BASE + LOCKED); const line = page.locator('.pro-price'), says = `Pro: 7 days free, then ${about}${sign}${month} a month or ${about}${sign}${year} a year.`, day = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: zone }); same(await line.textContent(), `You need a card. ${sign}0 today, then ${about}${sign}${month} every month from ${day}. Cancel anytime. We e-mail you 3 days before.`, zone);
    const y = async q => (await page.locator(q).boundingBox()).y; assert(await y('#pro .main') < await y('.pro-price') && await y('.pro-price') < await y('.pro-more'), 'button, line, and the quiet links under it'); same(await wide(page), 0, 'too wide');
    await page.goto(`${PRO_BASE}/pe-teachers/`); assert((await page.textContent('#price-lines')).startsWith(says), `${zone}: the price block says ${await page.textContent('#price-lines')}`); await close({ ctx, page });
  }
  for (const size of Object.keys(SCREENS)) {
    const o = await open(size, { at: AT, base: PRO_BASE }), { page } = o; await page.click('.next a[href$="#free"]'); await page.waitForURL(/#free$/); same(await page.locator('.card:visible .what').allTextContents(), Array(LESSONS.length / 4).fill('Lesson 1 Free'), size); same(await page.locator('.sports [aria-current]').textContent(), 'Free', size); same(await wide(page), 0, `${size}: too wide`);
    await page.click('.sports a >> text=All'); same(await page.locator('.card:visible').count(), LESSONS.length, 'all again'); await page.click('.sports a >> text=Tennis'); same(await page.locator('.card:visible').count(), 4, 'one sport'); await close(o);
  }
});
test('Pro: on every width of a phone the buttons stay on the page of a lesson, and its warm-up starts by itself', async () => {
  const o = await locked(), { page } = o;
  for (const width of [320, 360, 375, 390, 412, 430]) for (const [f] of LESSONS.filter(([f]) => PRO_ON.has(f.replace('index.html', 'rest.html'))).slice(0, 4)) {
    await page.setViewportSize({ width, height: 700 }); await page.goto(`${PRO_BASE}/${f.replace('index.html', '')}`);
    same(await page.locator('.do .btn').evaluateAll((l, w) => l.filter(b => { const r = b.getBoundingClientRect(), box = b.parentElement.getBoundingClientRect(); return r.right > box.right + 1 || r.right > w - 8 || r.height < 44; }).length, width), 0, `${width}, ${f}: a button sticks out`); same(await wide(page), 0, `${width}, ${f}: too wide`);
  }
  await page.locator('.board').first().evaluate(b => b.scrollIntoView({ block: 'center' })); await page.waitForFunction(() => /Pause/.test(document.querySelector('[data-play]').textContent)); await close(o);
});
test('Pro: a coach without Pro is asked once who they are, and sees the same', async () => {
  const o = await locked({ plan: 'free' }), { page, ctx } = o; await page.click('#watch'); await page.waitForFunction(() => document.activeElement.closest('#pro')); same(await drawings(page), 1, 'drawings'); same(ctx.asked.length, 3, 'files of Firebase'); await close(o);
});
for (const [who, data] of [['Pro', { plan: 'pro' }], ['Club', { plan: 'club' }], ['a coach of a club', { plan: 'free', clubMember: true, clubId: 'x' }]]) test(`Pro: ${who} has the whole lesson: film, class view, print`, async () => {
  const o = await locked(data), { page } = o; await page.waitForFunction(() => document.querySelectorAll('.board').length === 5); same(await page.locator('#pro, .plan-says').count(), 0, 'what Pro gives');
  await page.click('#watch'); await page.waitForFunction(() => document.querySelector('#film').open); await page.click('.f-next'); assert(/^Drill 1/.test(await page.locator('.f-title').textContent()), 'the film'); await page.click('.f-close'); await page.waitForFunction(() => !document.querySelector('#film').open);
  await page.click('#print'); assert(await page.evaluate(() => window.printed), 'print'); await page.evaluate(() => { document.querySelector('[data-board="3"]').scrollIntoView({ block: 'center', behavior: 'instant' }); }); await page.waitForFunction(() => document.querySelector('[data-play="3"]').textContent.includes('Pause'));
  await page.click('#show'); await page.waitForSelector('#session-run.open'); await close(o);
});
test('Pro: a tap before the plan is known waits for it and then does what was asked', async () => {
  let go; const wait = new Promise(r => { go = r; }), o = await open('iPhone', { at: LOCKED, base: PRO_BASE, until: 'domcontentloaded', before: async ctx => { await visitor({ plan: 'pro' })(ctx); await ctx.route('**/src/firebase-session.js', async r => { await wait; r.fallback(); }); } }), { page } = o;
  await page.click('#watch'); await page.waitForFunction(() => /checking your plan/.test(document.querySelector('.plan-says').textContent)); go(); await page.waitForFunction(() => document.querySelector('#film')?.open); await close(o);
});
test('Pro: when the plan cannot be read nobody is told to pay, and the next tap tries again', async () => {
  const o = await locked(null), { page, ctx } = o; await page.click('#show'); await page.waitForFunction(() => /did not load/.test(document.querySelector('.plan-says').textContent)); assert(!await page.evaluate(() => document.activeElement.closest('#pro')), 'told to pay'); await close(o);
});
test('Pro: in a hall without internet the plan of last time counts, and one that has ended is noticed', async () => {
  const o = await locked({ plan: 'pro' }), { page, ctx } = o, five = () => page.waitForFunction(() => document.querySelectorAll('.board').length === 5), kept = () => page.evaluate(() => localStorage.getItem('cd_lessons_pro')); await five(); await page.waitForFunction(() => localStorage.getItem('cd_lessons_pro') === 'coach');
  ctx.user = 'offline'; await page.reload(); await five(); ctx.user = { plan: 'free' }; await page.reload(); await five(); await page.waitForFunction(() => localStorage.getItem('cd_lessons_pro') === 'no coach');
  await page.reload(); await page.click('#print'); await page.waitForFunction(() => document.activeElement.closest('#pro')); same(await drawings(page), 1, 'drawings'); same(await kept(), 'no coach', 'kept'); await close(o);
});

// ── Use and print ──
test('"Print" gives one page, on A4 and on Letter, with every drawing', async () => {
  const o = await open('iPhone'), { page } = o;
  await page.evaluate(() => { window.print = () => { window.printed = true; }; }); await page.click('#print'); assert(await page.evaluate(() => window.printed), 'nothing is printed');
  await page.emulateMedia({ media: 'print' }); same(await page.locator('.sheet svg[role="img"]').count(), 5, 'drawings'); assert(!await page.locator('.screen').isVisible(), 'the page is printed too');
  // The sheet on the paper, with room left for a browser that has wider margins.
  for (const [paper, w, h] of [['A4', 210, 297], ['Letter', 215.9, 279.4]]) { await page.setViewportSize({ width: Math.floor((w - 22) * 96 / 25.4), height: 900 }); const high = await page.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().height * 25.4 / 96); assert(high < h - 20 - 12, `${paper}: ${Math.round(high)} mm of ${h - 20}`); }
  if (browser.browserType().name() === 'chromium') for (const format of ['A4', 'Letter']) { const pdf = (await page.pdf({ format })).toString('latin1'); same((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 1, `pages on ${format}`); }
  await close(o);
});

// The browsers inside Facebook and Instagram, as large as our visitors see them.
const IN_APP = ['[FBAN/FBIOS;FBAV/490.0.0.0]', 'Instagram 360.0.0.0'].map(app => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ${app}`);
test('the free lessons inside Facebook and Instagram: on the first screen the words, a drill that moves and the way in', async () => {
  const ready = page => page.waitForSelector('.picture.ready');   // its script comes after the page
  const A = page => page.locator('.drill [data-t="0"]').getAttribute('transform'), answered = ctx => ctx.addInitScript(() => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() })));
  for (const userAgent of IN_APP) for (const size of [[390, 560], [320, 568]]) for (const before of [undefined, answered]) {
    if (size[0] === 320 && !before) continue;   // the question takes five lines there
    const o = await open(size, { at: '/lessons/#free', base: PRO_BASE, before, more: { userAgent } }), { page } = o; await ready(page); const was = await A(page), at = `${size}, ${before ? 'answered' : 'asked'}`;
    const low = await page.evaluate(() => Math.max(...[...document.querySelectorAll('h1, .goal.for-free, .drill, .do.for-free a')].map(e => e.getBoundingClientRect().bottom))); assert(low <= size[1], `${at}: the last one ends at ${low}`); same(await wide(page), 0, `${at}: too wide`); same(await page.locator('.goal:visible').count(), 1, 'one line');
    await page.waitForFunction(was => document.querySelector('.drill [data-t="0"]').getAttribute('transform') !== was, was); same(await page.locator('.hero-say .now').count(), 1, 'sentences');
    await page.click(`text="All ${LESSONS.length} lessons"`); same(await page.locator('.card:visible').count(), LESSONS.length, 'all'); assert(!await page.locator('.drill').isVisible(), 'the drill belongs to the free ones'); await page.click('.sports >> text="Free"'); await page.click('text="Open a free lesson"'); await page.waitForURL(u => u.pathname === AT); await close(o);
  }
  const o = await open([390, 560], { at: '/lessons/#free', base: PRO_BASE, still: true }); await ready(o.page); const was = await A(o.page); await o.page.waitForTimeout(1200); same(await A(o.page), was, 'reduced motion'); await close(o);
  for (const size of Object.keys(SCREENS)) { const o = await open(size, { at: '/lessons/#free', base: PRO_BASE, still: true }); same(await o.page.evaluate(() => { const r = e => e.getBoundingClientRect(), g = r(document.getElementById('hero-again')); return [...document.querySelectorAll('.drill [data-t]')].filter(t => { const q = r(t); return g.left < q.right - 2 && g.right > q.left + 2 && g.top < q.bottom - 2 && g.bottom > q.top + 2; }).length; }), 0, `${size}: players under the button`); same(await wide(o.page), 0, `${size}: too wide`); await close(o); }
});
test('inside Facebook and Instagram "Print" sends the lesson to the computer: the share window, else the link is copied', async () => {
  const no = name => `Promise.reject(new DOMException('no', '${name}'))`, fake = (share, copy) => `window.got = []; Object.defineProperty(navigator, 'share', { value: ${share && `d => { got.push(d.url); return ${share}; }`} }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { got.push('copy ' + t); return ${copy || 'Promise.resolve()'}; } } }); window.print = () => got.push('print');`, URL_OF = at => `https://courtdraw.app${at}`;
  for (const userAgent of IN_APP) for (const [share, got, says] of [['Promise.resolve()', [URL_OF(AT)], ''], [no('AbortError'), [URL_OF(AT)], ''], [no('NotAllowedError'), [URL_OF(AT), `copy ${URL_OF(AT)}`], 'Link copied. Paste it into a message to yourself.'], [undefined, [`copy ${URL_OF(AT)}`], 'Link copied. Paste it into a message to yourself.']]) {
    const o = await open([390, 560], { base: PRO_BASE, more: { userAgent }, before: ctx => ctx.addInitScript(fake(share)) }), { page } = o; same(await page.locator('#print').textContent(), 'Send to my computer to print', 'the button'); same(await wide(page), 0, 'too wide');
    await page.click('#print'); await page.waitForFunction(n => got.length === n, got.length); if (says) await page.waitForFunction(t => document.querySelector('.plan-says')?.textContent === t, says); same(await page.evaluate(() => got), got, String(share)); await close(o);
  }
  // A lesson of Pro: who has no Pro is led to what Pro gives, who has it sends the lesson.
  const more = { userAgent: IN_APP[1] }; let o = await open([390, 560], { at: LOCKED, base: PRO_BASE, more, before: visitor() }); same(await o.page.locator('#print').textContent(), 'Send to my computer to print Pro', 'the button'); await o.page.click('#print'); await o.page.waitForFunction(() => document.activeElement.closest('#pro')); await close(o);
  o = await open([390, 560], { at: LOCKED, base: PRO_BASE, more, before: async ctx => { await visitor({ plan: 'pro' })(ctx); await ctx.addInitScript(fake('Promise.resolve()')); } }); await o.page.waitForFunction(() => document.querySelectorAll('.board').length === 5); await o.page.click('#print'); same(await o.page.evaluate(() => got), [URL_OF(LOCKED)], 'with Pro'); await close(o);
});

let passed = 0, failed = 0;
const wanted = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const [n, engine] of (process.env.ENGINES || 'chromium,webkit').split(',').entries()) {
  try { browser = await pw[engine].launch(); }
  catch (e) {
    // Never silent: a skipped engine must not look like a passing one.
    if (process.env.CI || engine === 'chromium') throw e;
    console.log(`  – WebKit is not installed here: its ${wanted.length} tests did NOT run`);
    continue;
  }
  const queue = wanted.filter(t => !t.once || !n);
  await Promise.all([1, 2, 3].map(async () => {
    for (let t; (t = queue.shift());) {
      try { await t.fn(); console.log(`  ✓ [${engine}] ${t.name}`); passed++; }
      catch (e) { console.log(`  ✗ [${engine}] ${t.name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
    }
  }));
  await browser.close();
}
srv.close(); pro.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed || !passed ? 1 : 0);
