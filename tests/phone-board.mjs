// The board on a phone: what has to be in reach, what must not be covered,
// how the free court is chosen, and which counts are shown.
//
// The real page in Chromium, Firebase and GA4 left out.
//
// Run: node tests/phone-board.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

function loadChromium() {
  const require = createRequire(import.meta.url);
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id).chromium; } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const chromium = loadChromium();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();


// Cookies answered already: until then the question has the place at the top
// (tests/cookie-choice.mjs).
const ANSWERED = JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() });
async function open([width, height], storage = {}, query = '') {
  const touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    { cd_welcomed: '1', courtdraw_privacy_choice: ANSWERED, ...storage });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [], total: 0 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + '/courtdraw-app.html' + query);
  await page.waitForFunction(() => document.querySelector('.player-token'));
  await page.waitForTimeout(500);
  return { ctx, page };
}
// The bars hide themselves after a few seconds, so the tests set the state they
// want instead of racing the timer.
const setBars = (page, on) => page.evaluate(async (on) => {
  document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id));
  const cls = innerWidth > innerHeight ? 'ls-chrome-visible' : 'pt-chrome-visible';
  if (window.__bars) clearInterval(window.__bars);
  const set = () => document.body.classList.toggle(cls, on);
  set(); window.__bars = setInterval(set, 20);
  await new Promise(r => setTimeout(r, 450));
}, on);
// Is the middle of this element the thing a finger would hit?
const reachable = (page, sel) => page.evaluate((sel) => {
  const e = document.querySelector(sel), b = e.getBoundingClientRect();
  if (b.left < 0 || b.right > innerWidth || b.top < -4 || b.bottom > innerHeight + 4) return 'off screen';
  const t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  return t && (t === e || e.contains(t)) ? 'ok' : 'covered by ' + (t && (t.id || t.className));
}, sel);
// One finished arrow, as the canvas makes it.
async function draw(page) {
  await page.addStyleTag({ content: '.player-token{pointer-events:none!important}#mc-card{display:none!important}' });
  await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); setTool('arrow'); });
  const b = await page.locator('#drawing-canvas').boundingBox();
  const x = b.x + b.width * 0.4, y = b.y + b.height * 0.4;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 40, y + 40, { steps: 4 }); await page.mouse.move(x + 80, y + 60, { steps: 4 }); await page.mouse.up();
}
const free = (page) => page.evaluate(() => [state.freeCourt, localStorage.getItem('courtdraw_free_court') || null, state.objects.length]);
const pick = async (page, id) => { await page.evaluate((id) => switchCourt(id, false), id); await page.waitForTimeout(350); };

// Somebody who has been here before: the Match Chart card is for them only.
const LATER = { courtdraw_visits: JSON.stringify({ n: 2, seen: Date.now() }) };
const closeAll = (page) => page.evaluate(() => document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)));

const PHONES = [[320, 640], [390, 844], [430, 932]], SIDEWAYS = [[568, 320], [667, 375], [844, 390]];

test('Save and Share are on screen without scrolling the toolbar', async () => {
  for (const size of [...PHONES, ...SIDEWAYS]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'football_full' });
    await setBars(page, true);
    for (const sel of ['#btn-save', '#btn-share']) for (const at of [0, 500, 9999]) {
      await page.evaluate((x) => { document.getElementById('toolbar').scrollLeft = x; }, at);
      const r = await reachable(page, sel);
      assert(r === 'ok', `${size} ${sel} scrolled ${at}: ${r}`);
    }
    await ctx.close();
  }
});

test('the court name is shown in full, whatever the court; beside "Plays" on a phone it may end in dots', async () => {
  for (const size of [[820, 1180], [1280, 800]]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'football_full' });
    const cut = await page.evaluate(() => COURTS.filter(c => {
      setCourtChip(c); const e = document.getElementById('court-name-chip');
      return !e.textContent.includes(c.name) || e.scrollWidth > e.clientWidth;
    }).map(c => c.id));
    assert(!cut.length, `${size}: ${cut}`);
    await ctx.close();
  }
});

test('from 600 px on every court name is whole with room to spare, in a shorter form below 800 px, and every button keeps its name', async () => {
  const wrong = [];
  await Promise.all([[600, 960], [640, 900], [680, 900], [719, 900], [720, 960], [744, 1133], [750, 343], [767, 1000], [768, 1024], [799, 1000], [800, 1280], [820, 1180]].map(async ([w, h]) => {
    const { ctx, page } = await open([w, h], { courtdraw_free_court: 'football_full' });
    wrong.push(...await page.evaluate(w => {
      const chip = document.getElementById('court-name-chip'), out = [];
      for (const c of COURTS) { setCourtChip(c); chip.insertAdjacentHTML('beforeend', '<i style="display:inline-block;width:8px"></i>');   /* 8 px to spare with the widest letters we test with (GitHub: 9 and 12) */
        if (chip.scrollWidth > chip.clientWidth) out.push(`${w}: "${chip.innerText.trim()}" ${chip.scrollWidth - chip.clientWidth}`); }
      for (const [id, name] of Object.entries({ football_full: 'Football (Full)', football_half: 'Football (Half)', australian_rules: 'Australian Rules', hurling: 'Hurling', futsal_mini: 'Futsal Mini', american_football: 'American Football', badminton_doubles: 'Badminton (Doubles)' })) {
        const c = COURTS.find(c => c.id === id); setCourtChip(c); const said = chip.innerText.replace(/[^\w()/ -]/g, '').trim(), want = w < 800 ? name : c.name; if (said !== want) out.push(`${w}: "${said}" and not "${want}"`);
        if (!chip.textContent.includes(c.name) || !document.title.includes(c.name)) out.push(`${w}: ${c.name} is lost`);
      }
      if (w >= 720 && !/Sessions|Training/.test(document.getElementById('btn-sessions').innerText)) out.push(`${w}: the word beside the calendar is gone`);
      for (const b of document.querySelectorAll('#app-header button')) if (b.getClientRects().length) { const r = b.getBoundingClientRect(); if (b.id !== 'pro-badge' && (r.height < 36 || r.width < 38) || r.right > innerWidth || !(b.getAttribute('aria-label') || b.innerText.trim() || b.title)) out.push(`${w}: ${b.id} ${Math.round(r.width)}x${Math.round(r.height)}`); }
      return out;
    }, w)); await ctx.close();
  }));
  assert(!wrong.length, wrong.slice(0, 12).join(' | ') + ` (${wrong.length})`);
});

test('on a phone of 375 px and more every court name is whole, on one line, with and without "New", and after turning the phone', async () => {
  const look = () => { const chip = document.getElementById('court-name-chip'), out = []; let pictures = 0;
    for (const c of COURTS) { setCourtChip(c); const s = chip.querySelector('.chip-sport'), more = chip.querySelector('.chip-more')?.textContent ?? '', all = c.name.replace(more, ''), said = chip.innerText;
      if (chip.scrollWidth > chip.clientWidth) out.push(`${c.id} is cut by ${chip.scrollWidth - chip.clientWidth}`); if (!said.includes(all)) out.push(`${c.id}: "${said}"`); if (chip.offsetHeight > 46) out.push(`${c.id}: ${chip.offsetHeight} high`);
      if (!document.title.includes(c.name)) out.push(`${c.id}: the title`); pictures += !!s.offsetWidth; }
    const P = document.getElementById('btn-pro-library'), T = document.getElementById('btn-sessions'); if (!/^Plays/.test(P.innerText.trim()) || !/Training/.test(T.innerText) || T.getBoundingClientRect().right > innerWidth) out.push('Plays or Training');
    return { out, pictures }; };
  await Promise.all([375, 390, 393, 402, 430, 479].flatMap(w => [true, false].map(async isNew => {
    const { ctx, page } = await open([w, 844], { courtdraw_free_court: 'football_full', ...(isNew ? {} : { cd_community_opened: '1', cd_sessions_opened: '1' }) });
    for (const turn of [false, true]) { if (turn) { await page.setViewportSize({ width: 844, height: w }); await page.waitForTimeout(150); await page.setViewportSize({ width: w, height: 844 }); await page.waitForFunction(() => document.body.classList.contains('portrait-mode')); await page.waitForTimeout(250); }
      const kept = await page.evaluate(() => { const chip = document.getElementById('court-name-chip'); return [chip.classList.contains('tight'), chip.scrollWidth > chip.clientWidth]; }); assert(!kept.includes(true), `${w}${turn ? ', turned' : ''}: "Football (Full)" is ${kept}`);
      const { out, pictures } = await page.evaluate(look); assert(!out.length, `${w}${isNew ? ', new' : ''}${turn ? ', turned' : ''}: ${out.slice(0, 6).join(' | ')} (${out.length})`); assert(pictures >= 15, `${w}: only ${pictures} names keep the picture of the sport`); }
    await ctx.close();
  })));
});

test('at every width the court name is whole or ends in dots, and Upgrade is on one line', async () => {
  const wrong = [];
  for (const [w, h] of [[320, 640], [480, 800], [500, 800], [560, 800], [599, 900], [600, 900], [680, 900], [767, 1000], [768, 1000], [568, 320], [667, 375], [844, 390]]) {
    const { ctx, page } = await open([w, h], { courtdraw_free_court: 'football_full' });
    wrong.push(...await page.evaluate(size => {
      const chip = document.getElementById('court-name-chip'), up = document.getElementById('pro-badge'), out = [], was = chip.textContent;
      for (const c of COURTS) { setCourtChip(c); if (chip.scrollWidth > chip.clientWidth + 1 && (innerWidth >= 390 && innerWidth < 600 && innerHeight > 600 && c.name.length < 20 || getComputedStyle(chip).textOverflow !== 'ellipsis' || chip.clientWidth < 80)) out.push(`${size}: "${chip.textContent.trim()}" is cut`); }
      chip.textContent = was;
      const line = parseFloat(getComputedStyle(up).fontSize) * 2.4, b = up.getBoundingClientRect(), head = document.getElementById('app-header');
      if (b.height > line) out.push(`${size}: Upgrade is ${b.height} high`);
      if (b.right > innerWidth || head.scrollWidth > head.clientWidth + 1) out.push(`${size}: the header is wider than the screen`);
      return out;
    }, `${w}x${h}`));
    await ctx.close();
  }
  assert(!wrong.length, wrong.slice(0, 12).join(' | ') + ` (${wrong.length})`);
});

test('the Match Chart card leaves the account button, Upgrade, the menu and its own X clear', async () => {
  for (const size of [...PHONES, ...SIDEWAYS, [1280, 760]]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'padel', ...LATER });
    await closeAll(page);
    if (size[0] < 1000) {
      await setBars(page, true);
      for (const sel of ['#btn-account', '#pro-badge', '#court-name-chip']) {
        const r = await reachable(page, sel); assert(r === 'ok', `${size} ${sel}: ${r}`);
      }
      await setBars(page, false);
    }
    assert(await page.isVisible('#mc-card'), `${size}: the card is not shown`);
    for (const sel of ['#mc-card .mc-x', '#mc-link', ...(size[0] < 1000 ? ['#pt-top-hint'] : ['#btn-account', '#pro-badge'])]) {
      const r = await reachable(page, sel); assert(r === 'ok', `${size} ${sel}: ${r}`);
    }
    const before = await page.evaluate(() => canvasW);
    await page.click('#mc-card .mc-x');
    await page.waitForTimeout(200);
    assert(!(await page.isVisible('#mc-card')), `${size}: X did not close it`);
    const after = await page.evaluate(() => [canvasW, document.body.classList.contains('mc-on')]);
    assert(after[0] >= before && !after[1], `${size}: the board did not take the space back`);
    await ctx.close();
  }
});

test('the card changing size causes no page error', async () => {
  const { ctx, page } = await open([390, 760], { courtdraw_free_court: 'padel', ...LATER });
  await page.waitForFunction(() => document.getElementById('mc-card').offsetHeight > 0);
  await page.evaluate(() => { window.__errors = []; addEventListener('error', e => __errors.push(e.message)); });
  // Fixed heights, because the same words can be as tall as before in another font.
  for (const height of [150, 210, 170]) {
    const before = await page.evaluate(() => _mcHeight);
    await page.evaluate((h) => { document.getElementById('mc-card').style.height = h + 'px'; }, height);
    await page.waitForFunction((b) => _mcHeight !== b, before, { timeout: 3000 });
    await page.waitForTimeout(200);
  }
  const errors = await page.evaluate(() => __errors);
  assert(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('no Match Chart card on a first visit, on any device, reloads included', async () => {
  for (const size of [[390, 760], [844, 390], [768, 1024], [1280, 760]]) {
    // `open` marks the welcome as seen, which is how coaches from before are
    // recognised, so this visitor starts with nothing stored at all.
    const touch = size[0] < 1000;
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    await ctx.route(u => u.origin !== BASE, r => r.abort());
    const page = await ctx.newPage();
    const shown = async () => page.evaluate(() => { maybeShowToolCard('padel'); return document.getElementById('mc-card').classList.contains('show'); });
    await page.goto(BASE + '/courtdraw-app.html?court=padel'); await page.waitForTimeout(900);
    assert(!(await shown()), `${size}: shown on the first visit`);
    await page.evaluate(() => dismissWelcome());
    await page.reload(); await page.waitForTimeout(400);
    assert(!(await shown()), `${size}: shown after a reload in the first visit`);
    // The next day.
    await page.goto(BASE + '/package.json');
    await page.evaluate((a) => { localStorage.setItem('courtdraw_visits', JSON.stringify({ n: 1, seen: Date.now() - 864e5 })); localStorage.setItem('courtdraw_privacy_choice', a); }, ANSWERED);
    await page.goto(BASE + '/courtdraw-app.html?court=padel'); await page.waitForTimeout(400);
    assert(await shown(), `${size}: not shown on a later visit`);
    await ctx.close();
  }
  const { ctx, page } = await open([390, 760], { courtdraw_free_court: 'padel' });
  assert(await page.evaluate(() => _laterVisit), 'a coach from before this change counts as new');
  await ctx.close();
});

test('the Match Chart card never covers a player or the ball', async () => {
  const under = (page) => page.evaluate(() => {
    const k = document.getElementById('mc-card').getBoundingClientRect();
    const board = document.getElementById('board-area').getBoundingClientRect();
    if (!k.height) return ['no card'];
    return [...document.querySelectorAll('.player-token')].filter(e => {
      const b = e.getBoundingClientRect();
      const top = Math.max(b.top, board.top);          // the board cuts off what leaves it
      return b.left < k.right && b.right > k.left && top < k.bottom - 0.5 && b.bottom > top;
    }).map(e => e.textContent.trim() || 'ball');
  });
  for (const size of [[320, 640], [390, 664], [390, 760], [430, 932], [768, 1024], [568, 320], [844, 390], [1280, 760]]) {
    const { ctx, page } = await open(size, { courtdraw_pro: '1', ...LATER });
    await closeAll(page);
    if (size[0] < 1000) await setBars(page, false);
    for (const court of ['tennis_singles', 'tennis_doubles', 'padel', 'pickleball', 'table_tennis', 'beach_tennis']) {
      await page.evaluate((c) => { state.isPro = true; switchCourt(c, false); }, court);
      await page.waitForTimeout(350);
      let u = await under(page); assert(!u.length, `${size} ${court}: ${u}`);
      // Everybody on the edges and in the corners.
      await page.evaluate(() => {
        const at = [[0, 0], [0, 1], [1, 0], [1, 1], [0, 0.5], [0.5, 0], [0.5, 1]];
        state.tokenPositions.forEach((t, i) => { t.pct = at[i % at.length]; }); renderTokensFromState();   // as when a play is opened
      });
      u = await under(page); assert(!u.length, `${size} ${court}, on the edges: ${u}`);
      // Whole, not cut off by the edge of the board either.
      const cut = await page.evaluate(() => { const b = document.getElementById('board-area').getBoundingClientRect(); return [...document.querySelectorAll('.player-token')].filter(e => e.getBoundingClientRect().top < b.top - 0.5).length; });
      assert(!cut, `${size} ${court}: ${cut} cut off at the top`);
      await page.evaluate(() => { state.zoom = 3; state.panX = state.panY = 9999; applyZoom(); });
      u = await under(page); assert(!u.length, `${size} ${court}, zoomed in: ${u}`);
      await page.evaluate(() => { state.zoom = 1; state.panX = state.panY = 0; applyZoom(); });
    }
    // And with a real drag, onto the card itself.
    await page.evaluate(() => { state.tokenPositions[0].pct = [0.5, 0.5]; repositionTokens(); });
    const b = await page.locator('.player-token').first().boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + 30, b.y - 60, { steps: 3 }); await page.mouse.move(size[0] / 2, 2, { steps: 5 });
    const mid = await under(page); await page.mouse.up(); await page.waitForTimeout(150);
    const end = await under(page);
    assert(!mid.length && !end.length, `${size} dragged onto the card: ${mid} / ${end}`);
    await ctx.close();
  }
});

for (const above of ['card', 'cookie question']) test(`with the ${above} shown, drawing and pinching still land under the finger`, async () => {
  for (const size of [[390, 760], [844, 390]]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'padel', ...LATER });
    if (above === 'cookie question') { await page.evaluate(() => openCookieSettings()); await page.waitForTimeout(300); }
    await closeAll(page); await setBars(page, false);
    await page.addStyleTag({ content: '.player-token{pointer-events:none!important}' });
    await page.evaluate(() => setTool('arrow'));
    const b = await page.locator('#drawing-canvas').boundingBox();
    const from = [b.x + b.width * 0.3, b.y + b.height * 0.3], to = [b.x + b.width * 0.6, b.y + b.height * 0.7];
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await page.mouse.move(...to, { steps: 4 }); await page.mouse.up();
    // A point on the court → where the page shows it.
    const off = await page.evaluate((to) => {
      const p = state.objects[0].points.at(-1), r = canvas.getBoundingClientRect(), up = state.portraitRotated;
      const x = up ? r.right - p[1] / 600 * r.width : r.left + p[0] / 1000 * r.width, y = up ? r.top + p[0] / 1000 * r.height : r.top + p[1] / 600 * r.height;
      return Math.hypot(x - to[0], y - to[1]);
    }, to);
    assert(off < 6, `${size}: the arrow ends ${off.toFixed(1)} px from the finger`);
    const slip = await page.evaluate(() => {
      const el = document.getElementById('court-container'), r0 = canvas.getBoundingClientRect();
      const cx = r0.x + r0.width * 0.45, cy = r0.y + r0.height * 0.4;
      const fire = (type, d) => { const ts = [-d, d].map((k, i) => new Touch({ identifier: i, target: el, clientX: cx + k, clientY: cy })); el.dispatchEvent(new TouchEvent(type, { touches: ts, targetTouches: ts, changedTouches: ts, bubbles: true, cancelable: true })); };
      fire('touchstart', 40); fire('touchmove', 80);
      const r1 = canvas.getBoundingClientRect(); const z = state.zoom;
      state.zoom = 1; state.panX = state.panY = 0; state.pinching = false; applyZoom();
      return [z, Math.hypot(r1.x + r1.width * 0.45 - cx, r1.y + r1.height * 0.4 - cy)];
    });
    assert(Math.abs(slip[0] - 2) < 0.001 && slip[1] < 2, `${size}: zoom ${slip[0]}, the point under the fingers moved ${slip[1].toFixed(1)} px`);
    await ctx.close();
  }
});

// On a phone and an upright tablet the card sits under the open bars: tests/phone-bars.mjs.
test('in a narrow window on a computer, pinned bars leave no strip for the card, and unpinning brings it back', async () => {
  const { ctx, page } = await open([1000, 1200], { courtdraw_free_court: 'padel', ...LATER });
  const on = () => page.evaluate(() => [document.getElementById('mc-card').offsetHeight > 0, document.body.classList.contains('mc-on')].join());
  await page.evaluate(() => toggleToolbarPin()); await page.waitForTimeout(150);
  assert((await on()) === 'false,false', await on());
  await page.evaluate(() => toggleToolbarPin()); await page.waitForTimeout(150);
  assert((await on()) === 'true,true', await on());
  await ctx.close();
});

test('"+ Step" is whole and can be tapped, with one step or many', async () => {
  for (const size of [[320, 640], [360, 740], [390, 760], [430, 932], [568, 320], [844, 390]]) for (const pro of [false, true]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'padel', ...LATER });
    await closeAll(page);
    for (const phases of [1, 2, 8]) {
      await page.evaluate(([pro, n]) => {
        state.isPro = pro; while (state.phases.length < n) state.phases.push(JSON.parse(JSON.stringify(state.phases[0])));
        updatePhaseUI(); document.getElementById('btn-add-phase').textContent = pro ? '+ Step' : '+ Step 🔒';
      }, [pro, phases]);
      await setBars(page, true);
      for (const left of [0, 9999]) {
        const bad = await page.evaluate((left) => {
          document.getElementById('phase-bar').scrollLeft = left;
          const e = document.getElementById('btn-add-phase'), b = e.getBoundingClientRect(), pin = document.getElementById('toolbar-pin-btn').getBoundingClientRect();
          if (b.left < 0 || b.right > pin.left || b.width < 40 || b.height < 30) return `button ${Math.round(b.left)}–${Math.round(b.right)}, pin from ${Math.round(pin.left)}`;
          if (e.scrollWidth > e.clientWidth + 1) return 'its text is cut';
          for (const x of [b.left + 3, b.x + b.width / 2, b.right - 3]) { const t = document.elementFromPoint(x, b.y + b.height / 2); if (t !== e) return `covered at ${Math.round(x)} by ${t && (t.id || t.className)}`; }
        }, left);
        assert(!bad, `${size} ${pro ? 'Pro' : 'free'}, ${phases} phases: ${bad}`);
      }
      // The first control is not pushed off the left edge.
      await page.evaluate(() => { document.getElementById('phase-bar').scrollLeft = 0; });
      const l = await page.evaluate(() => document.getElementById('btn-phase-prev').getBoundingClientRect().left);
      assert(l >= 0, `${size}, ${phases} phases: the back arrow starts at ${l}`);
    }
    await ctx.close();
  }
});

test('the homepage says "No download" once above the fold', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const hero = html.slice(html.indexOf('<h1'), html.indexOf('id="sports"'));
  const n = (hero.match(/no download/gi) || []).length;
  assert(n === 1, `${n} times`);
});

test('the trial button comes right after the title and needs no scrolling', async () => {
  for (const size of [...PHONES, ...SIDEWAYS, [1280, 800]]) {
    const { ctx, page } = await open(size, { courtdraw_free_court: 'padel' });
    await page.evaluate(() => { document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id)); openPaywall(null, 'upgrade_badge'); });
    await page.waitForTimeout(300);
    const r = await reachable(page, '#modal-paywall .modal-body > .pw-cta-primary');
    assert(r === 'ok', `${size}: ${r}`);
    await page.addStyleTag({ content: '#modal-paywall * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }' });
    const wide = await reachable(page, '#modal-paywall .modal-body > .pw-cta-primary');
    assert(wide === 'ok', `${size}, in a wide font: ${wide}`);
    const order = await page.evaluate(() => [...document.querySelectorAll('#modal-paywall .modal-body > *')].filter(e => !e.hidden).map(e => e.className).filter(Boolean));
    assert(order.join().startsWith('pw-hero,pw-cta-primary,pw-card-line,pw-sec-row,pw-grid'), order.join());
    await ctx.close();
  }
});

test('looking at courts decides nothing; the first drawing decides the free court', async () => {
  const { ctx, page } = await open([1280, 800]);
  await pick(page, 'padel'); await pick(page, 'football_full');
  assert((await free(page))[0] === null, 'a court was taken before anything was drawn');
  await draw(page);
  const [now, stored, n] = await free(page);
  assert(n === 1, `drew ${n}`);
  assert(now === 'football_full' && stored === 'football_full', `free court is ${now}/${stored}`);
  await page.evaluate(() => { state.objects = []; openCourtPicker(); });
  assert(await page.locator('.court-card.locked').count() > 30, 'the other courts are not locked');
  await ctx.close();
});

test('the Whiteboard never becomes the free court, and Pro takes none', async () => {
  const a = await open([1280, 800]);
  await pick(a.page, 'whiteboard'); await draw(a.page);
  const w = await free(a.page);
  assert(w[2] === 1 && w[0] === null, `Whiteboard: ${w}`);
  await a.ctx.close();
  const b = await open([1280, 800], { courtdraw_pro: '1' });
  await b.page.evaluate(() => { state.isPro = true; });
  await pick(b.page, 'padel'); await b.page.evaluate(() => { state.isPro = true; }); await draw(b.page);
  const p = await free(b.page);
  assert(p[2] === 1 && p[0] === null, `Pro: ${p}`);
  await b.ctx.close();
});

test('someone who already has a free court keeps it', async () => {
  const { ctx, page } = await open([1280, 800], { courtdraw_free_court: 'handball' });
  assert((await page.evaluate(() => state.courtId)) === 'handball', 'did not open on it');
  await draw(page);
  await pick(page, 'whiteboard'); await draw(page);
  assert((await free(page))[0] === 'handball', String(await free(page)));
  await ctx.close();
});

test('nothing covers a drawing that comes back', async () => {
  for (const seen of [{}, { cd_welcomed: '1' }]) {
    const { ctx, page } = await open([390, 844], seen);
    await pick(page, 'basketball_full');
    await page.evaluate(() => { state.objects = [{ type: 'line', color: '#fff', lineWidth: 3, points: [[100, 100], [300, 300]] }]; state.freeCourt = null; saveToStorage(); saveBoardDraft(); });
    await page.reload();
    await page.waitForFunction(() => state.objects.length === 1);
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => ({ court: state.courtId, open: [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id) }));
    assert(r.court === 'basketball_full' && !r.open.length, JSON.stringify(r));
    await ctx.close();
  }
});

test('a new visitor with no drawing still gets the picker', async () => {
  const { ctx, page } = await open([390, 844]);
  assert(await page.isVisible('#modal-court-picker'), 'no picker');
  await ctx.close();
});

test('load counts are the real ones, and none is shown for zero', async () => {
  const { realLoadCount } = require(path.join(ROOT, 'netlify/functions/_play-count.js'));
  const cases = [
    [{ authorUid: 'courtdraw-team', saveCount: 12 }, 0], [{ seeded: true, saveCount: 8 }, 0],
    [{ authorName: 'CourtDraw Team', saveCount: 47 }, 0], [{ authorUid: 'courtdraw-team', saveCount: 15, loadCount: 3 }, 3],
    [{ authorUid: 'u1', saveCount: 12 }, 12], [{ authorUid: 'u1' }, 0], [{ authorUid: 'u1', saveCount: -4 }, 0], [{ authorUid: 'u1', saveCount: '9' }, 0],
  ];
  for (const [play, want] of cases) assert(realLoadCount(play) === want, JSON.stringify(play) + ' gave ' + realLoadCount(play));
  const mk = (id, n) => ({ id, name: id, courtId: 'football_full', sport: 'Football', authorName: 'coach', authorUid: 'u1', saveCount: n, objects: [], tokens: [], phases: [] });
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route(/\/api\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [mk('none', 0), mk('one', 1), mk('two', 2)], total: 3 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + '/community.html');
  await page.click('.filter-pill[data-sport="all"]');
  await page.waitForSelector('.play-card');
  const shown = await page.$$eval('.play-card', cs => Object.fromEntries(cs.map(c => [c.querySelector('.play-card-name').textContent, c.querySelector('.play-card-saves').textContent])));
  assert(shown.none === '' && shown.one === 'Loaded 1 time' && shown.two === 'Loaded 2 times', JSON.stringify(shown));
  await ctx.close();
});

let failed = 0;
const selected = tests.filter(t => t.name.toLowerCase().includes((process.argv[2] || '').toLowerCase()));
for (const { name, fn } of selected) {
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}`); }
}
await browser.close(); srv.close();
console.log(`\n${selected.length - failed}/${selected.length} passed`);
process.exit(failed ? 1 : 0);
