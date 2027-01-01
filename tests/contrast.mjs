// Text contrast in the board app: at least 4.5:1 (3:1 for large text), on
// every court, in the dark and the light theme, on phone, sideways and desktop.
//
// Colours are read from the real page in Chromium and blended the way the
// browser blends them. Whatever floats over the court is measured over both a
// white and a black background, because courts are any colour in between.
// Every text in the page counts, shown or not: a dialog nobody opened in the
// test is still a dialog somebody reads. Disabled controls are exempt.
//
// Run: node tests/contrast.mjs   (AUDIT=1 lists every failure)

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
const AUDIT = !!process.env.AUDIT;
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

const PLAY = { id: 'play-000001', name: 'Corner press', courtId: 'football_full', sport: 'Football', category: 'Defending',
  authorName: 'coach_one', authorUid: 'u1', saveCount: 3, objects: [], tokens: [{ pct: [0.3, 0.5], team: 'blue', label: '1' }], phases: [] };

async function open(viewport, theme) {
  const touch = viewport.width < 900;
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  await ctx.addInitScript((th) => {
    localStorage.setItem('cd_welcomed', '1');
    localStorage.setItem('courtdraw_free_court', 'tennis_singles');
    localStorage.setItem('courtdraw_theme', th);
  }, theme);
  await ctx.route(u => u.origin !== BASE, r => r.abort());
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ plays: [PLAY], total: 1 }) }));
  const page = await ctx.newPage();
  await page.goto(BASE + '/courtdraw-app.html');
  await page.waitForFunction(() => typeof window.__getDefaultTokens === 'function' && document.querySelector('.player-token'));
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
  await page.evaluate(PROBE);
  return { ctx, page };
}

// Runs in the page.
const PROBE = `(() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const x = cv.getContext('2d', { willReadFrequently: true });
  const rgba = v => { x.clearRect(0,0,1,1); x.fillStyle = v; x.fillRect(0,0,1,1); const d = x.getImageData(0,0,1,1).data; return [d[0],d[1],d[2],d[3]/255]; };
  const over = (f,b) => [0,1,2].map(i => f[i]*f[3] + b[i]*(1-f[3])).concat(1);
  const lum = c => { const a = c.slice(0,3).map(v => { v/=255; return v<=.03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }); return .2126*a[0]+.7152*a[1]+.0722*a[2]; };
  const ratio = (a,b) => { const p=lum(a), q=lum(b); return (Math.max(p,q)+.05)/(Math.min(p,q)+.05); };
  const COL = /rgba?\\([^)]*\\)|color\\([^)]*\\)|oklab\\([^)]*\\)/g;
  // Every background an element's text can sit on: one per gradient stop, and
  // white and black for anything floating over the court.
  function backgrounds(el) {
    const layers = []; let floats = true;
    for (let n = el; n; n = n.parentElement) {
      if (n.id === 'board-area') break;
      const cs = getComputedStyle(n);
      // A locked court has a veil laid over the whole card.
      const veil = n.matches('.court-card.locked') && n.querySelector('.court-lock-overlay');
      if (veil) layers.push([rgba(getComputedStyle(veil).backgroundColor)]);
      const stops = cs.backgroundImage.includes('gradient') ? cs.backgroundImage.match(COL).map(rgba) : null;
      const flat = rgba(cs.backgroundColor);
      const layer = stops ? stops.map(c => over(c, flat[3] ? flat : [0,0,0,0]).slice(0,3).concat(Math.max(c[3], flat[3]))) : [flat];
      if (layer.some(c => c[3] > 0)) layers.push(layer);
      if (layer.every(c => c[3] >= .99)) { floats = false; break; }
      if (cs.position === 'fixed') break;
    }
    let bgs = floats ? [[255,255,255,1],[0,0,0,1]] : [[0,0,0,1]];
    for (const layer of layers.reverse()) bgs = bgs.flatMap(b => layer.map(c => over(c, b)));
    return bgs;
  }
  window.__contrast = {
    ratio, rgba, over,
    texts(root) {
      const out = new Map();
      const w = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode()); ) {
        const t = n.textContent.trim(), e = n.parentElement;
        if (!/[\\p{L}\\p{N}]/u.test(t) || e.closest('script,style,noscript,svg,#token-layer,.app-title,option')) continue;
        if (e.closest('[disabled]')) continue;
        const cs = getComputedStyle(e);
        let op = 1; for (let m = e; m; m = m.parentElement) { const o = +getComputedStyle(m).opacity; if (o > 0) op *= o; }
        const f = rgba(cs.color); f[3] *= op;
        const R = Math.min(...backgrounds(e).map(b => ratio(over(f, b), b)));
        const size = parseFloat(cs.fontSize), big = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
        if (R < (big ? 3 : 4.5)) {
          const key = (e.closest('[id]') || {}).id + ' ' + e.tagName + '.' + String(e.className).trim().split(/\\s+/).join('.');
          if (!out.has(key)) out.set(key, R.toFixed(2) + '  ' + key + '  "' + t.slice(0,30) + '"');
        }
      }
      for (const e of (root || document).querySelectorAll('input:not([type=color]):not([type=range]):not([type=file]):not([type=checkbox]):not([type=radio]),textarea')) {
        for (const ps of [null, '::placeholder']) {
          if (ps && !e.placeholder) continue;
          const cs = getComputedStyle(e, ps), f = rgba(cs.color); f[3] *= +cs.opacity;
          const R = Math.min(...backgrounds(e).map(b => ratio(over(f, b), b)));
          if (R < 4.5) out.set('#' + e.id + (ps || ''), R.toFixed(2) + '  #' + e.id + (ps || ' text'));
        }
      }
      return [...out.values()];
    },
  };
})()`;

const VIEWS = { phone: { width: 390, height: 844 }, sideways: { width: 844, height: 390 }, desktop: { width: 1280, height: 800 } };

// Screens whose text is written by script, so it has to be drawn to be measured.
const SCREENS = {
  board:      () => { window._showPtChrome && _showPtChrome(); window._showLsChrome && _showLsChrome(); },
  picker:     () => openCourtPicker(),
  library:    () => { state.savedTactics = [{ id: 's1', name: 'My play', courtId: 'tennis_singles', tags: 'press', notes: 'note', rating: 3, objects: [], tokens: [], createdAt: Date.now() }]; openLibrary(); },
  community:  async () => { await openCommunityLibrary(); await new Promise(r => setTimeout(r, 400)); },
  sessions:   () => { state.isPro = true; openSessionBuilder(); },
  builder:    async () => {
    state.savedSessions = [{ id: 1, name: 'Monday', target: 30, ts: 1, plays: [{ kind: 'warmup', name: '', duration: 40, note: 'Slowly' }, { libraryId: 'basketball_flex', duration: 10 }] }];
    openSessionBuilder(); for (let i = 0; i < 100 && !window.sessionBuilder; i++) await new Promise(r => setTimeout(r, 50));
    sessionBuilder.edit(state.savedSessions[0]); if (!document.querySelector('.sb-total.over')) throw new Error('no session');
  },
  onCourt:    async () => {
    for (let i = 0; i < 100 && !window.sessionRun; i++) await new Promise(r => setTimeout(r, 50));
    sessionRun.start(state.savedSessions[0]); if (!document.querySelector('.sr-note').textContent) throw new Error('no note');
  },
  offCourt:   () => document.querySelector('.sr-exit').click(),
  byLink:     async () => {
    window.sharedSession = '#session=j' + btoa(JSON.stringify({ name: 'Tuesday', plays: [{ kind: 'game', name: 'Game', duration: 8, note: 'First to 7' }] }));
    document.querySelector('script[src*="session-share"]')?.remove(); delete window.sessionShare;
    await new Promise(r => { const s = document.createElement('script'); s.src = '/src/session-share.js'; s.onload = r; document.head.append(s); });
    for (let i = 0; i < 100 && !document.querySelector('#session-cover.open'); i++) await new Promise(r => setTimeout(r, 50));
    if (!document.querySelector('.sc-note')) throw new Error('no session');
  },
  readIt:     () => { document.querySelector('.sc-close').click(); document.getElementById('session-cover').remove(); },
  adding:     () => document.getElementById('session-build-view').classList.add('adding'),
  formations: () => { switchCourt('football_full', false, true); toggleFormationsPanel(); },
  toast:      () => showToast('Saved to your plays', 9000),
  playing:    () => document.getElementById('btn-play-anim').classList.add('playing'),
  toggles:    () => ['btn-loop', 'btn-cumulative'].forEach(i => document.getElementById(i).classList.add('active')),
  counter:    () => { const c = document.getElementById('save-counter'); c.textContent = '1 free save left'; c.className = 'warn'; },
  counterOut: () => { const c = document.getElementById('save-counter'); c.textContent = '0 free saves left'; c.className = 'full'; },
  // With a club and two steps: its name and the strip with the steps.
  fullScreen: () => { Object.assign(state, { isPro: true, isClub: true, clubName: 'Riverside Club' }); addPhase(); enterPresentation(); if (!document.body.matches('.presentation-mode.full-steps')) throw new Error('the full screen has no steps'); },
};

for (const [view, viewport] of Object.entries(VIEWS)) for (const theme of ['dark', 'light']) {
  test(`${view}, ${theme}: every text reaches 4.5:1`, async () => {
    const { ctx, page } = await open(viewport, theme);
    const bad = new Set();
    for (const [name, show] of Object.entries(SCREENS)) {
      const list = await page.evaluate(`(async () => { await (${show})(); await new Promise(r => setTimeout(r, 60)); return __contrast.texts(); })()`);
      list.forEach(l => bad.add(AUDIT ? l : `${l} (${name})`));
    }
    await ctx.close();
    assert(!bad.size, `${bad.size} below:\n      ` + [...bad].sort().slice(0, AUDIT ? 400 : 12).join('\n      '));
  });
}

test('the name written on each court reaches 4.5:1', async () => {
  const { ctx, page } = await open(VIEWS.desktop, 'dark');
  const bad = await page.evaluate(async () => {
    const { ratio, rgba, over } = __contrast, out = [];
    for (const c of COURTS) {
      const box = document.createElement('div'); box.innerHTML = c.svg();
      const src = box.querySelector('svg') || (() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.innerHTML = c.svg(); return s; })();
      if (!src.getAttribute('viewBox')) src.setAttribute('viewBox', '0 0 1000 600');
      src.style.cssText = 'position:fixed;left:0;top:0;width:1000px;height:600px'; document.body.appendChild(src);
      const labels = [...src.querySelectorAll('text')].map(t => ({ t: t.textContent, b: t.getBBox(), fill: t.getAttribute('fill') }));
      src.querySelectorAll('text').forEach(t => t.remove()); src.remove(); src.removeAttribute('style');
      src.setAttribute('width', 1000); src.setAttribute('height', 600); src.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(src));
      await img.decode();
      const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 600;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      for (const l of labels) {
        const d = g.getImageData(l.b.x, l.b.y, Math.max(1, l.b.width), Math.max(1, l.b.height)).data, seen = new Map();
        for (let i = 0; i < d.length; i += 4) { const k = [d[i], d[i+1], d[i+2]].join(); seen.set(k, (seen.get(k) || 0) + 1); }
        // The surface under the label: the colour most of its box is on.
        const bg = [...seen].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number).concat(1);
        const R = ratio(over(rgba(l.fill), bg), bg);
        if (R < 4.5) out.push({ id: c.id, t: l.t, fill: l.fill, bg: bg.slice(0, 3).join(), R: +R.toFixed(2) });
      }
    }
    return out;
  });
  await ctx.close();
  assert(!bad.length, bad.length + ' below:\n      ' + bad.map(b => JSON.stringify(b)).join('\n      '));
});

test('player labels are readable on any team colour', async () => {
  const { ctx, page } = await open(VIEWS.phone, 'dark');
  const bad = await page.evaluate(() => {
    const { ratio, rgba } = __contrast, out = [];
    for (const colour of ['#60a5fa', '#dc2626', '#ffffff', '#111827', '#f59e0b', '#22c55e', '#808080', '#ffff00']) {
      setTeamColor('blue', colour); setTeamColor('red', colour);
      for (const el of document.querySelectorAll('.player-token:not(.ball-token)')) {
        const cs = getComputedStyle(el), R = ratio(rgba(cs.color), rgba(cs.backgroundColor));
        if (R < 4.5) { out.push(colour + ' ' + el.className + ' ' + R.toFixed(2)); break; }
      }
    }
    return out;
  });
  await ctx.close();
  assert(!bad.length, bad.join('\n      '));
});

let failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}`); }
}
await browser.close(); srv.close();
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
