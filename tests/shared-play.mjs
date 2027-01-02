// The page of a shared play (/s) and of a public play (/play/), as a player
// sees it: upright and large on a phone, as before on a computer.
//
// Run: node tests/shared-play.mjs [part of a test name]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { tried } from './lib/why.mjs';
const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) { try { return require(id); } catch { /* next */ } }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright(), ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const share = require(path.join(ROOT, 'netlify/functions/share-page.js')), render = require(path.join(ROOT, 'netlify/functions/_play-render.js')), COURTS = require(path.join(ROOT, 'src/court-svgs.js')), PLAYS = require(path.join(ROOT, 'tactics-library.js'));
const assert = (ok, msg) => { if (!ok) throw new Error(msg || 'assertion failed'); };
const tests = [], test = (name, fn, browser) => tests.push({ name, fn, browser });
const encode = o => Buffer.from(encodeURIComponent(JSON.stringify(o)), 'latin1').toString('base64');
const html = async o => (await share.handler({ httpMethod: 'GET', queryStringParameters: { p: encode(o) } })).body;
const play = id => { const { courtId, objects, tokens } = PLAYS.find(p => p.id === id); return { courtId, objects, tokens }; };
const h1 = s => s.match(/<h1>([\s\S]*?)<\/h1>/)[1], title = s => s.match(/<title>([\s\S]*?)<\/title>/)[1];

test('the title is the name of the play, or the sport in plain words', async () => {
  const named = await html({ ...play('basketball_horns'), name: 'Corner 1' }); assert(h1(named) === 'Corner 1' && title(named).startsWith('Corner 1') && /og:title" content="Corner 1/.test(named), h1(named));
  for (const [court, want] of [['basketball_half', 'A basketball play'], ['football_full', 'A football play'], ['tennis_singles', 'A tennis play'], ['american_football', 'An American football play'], ['ice_hockey', 'An ice hockey play'], ['australian_rules', 'An Australian rules play'], ['gaelic_football', 'A Gaelic football play'], ['futsal_mini', 'A futsal play'], ['whiteboard', 'A play']]) {
    const s = await html({ ...play('basketball_horns'), courtId: court }); assert(h1(s) === want, `${court}: ${h1(s)}`); assert(!/basketball half|football full/i.test(s.replace(/<svg[\s\S]*?<\/svg>/g, '')), `${court}: the name of the court`);
  }
  for (const bad of ['  ', 7, null, {}, []]) assert(h1(await html({ ...play('basketball_horns'), name: bad })) === 'A basketball play', JSON.stringify(bad));
  const nasty = await html({ ...play('basketball_horns'), name: '"><script>x</script>' + 'n'.repeat(500) }); assert(!/<script/i.test(nasty) && h1(nasty).length < 200, 'a hostile or endless name');
});

test('the ball looks like the ball of the app, on every court', async () => {
  const app = fs.readFileSync(path.join(ROOT, 'courtdraw-app.html'), 'utf8'), { files } = await import(path.join(ROOT, 'scripts/sync-courts.mjs'));
  for (const [f, text] of files(ROOT)) assert(fs.readFileSync(path.join(ROOT, f), 'utf8') === text, `${f}: run node scripts/sync-courts.mjs`);
  for (const id of Object.keys(COURTS)) { const s = render.playToSvg({ courtId: id, objects: [], tokens: [{ team: 'ball', label: '', pct: [.5, .5] }] }); assert(/viewBox="0 0 24 24"/.test(s), `${id}: no ball`); }
  const s = render.playToSvg({ courtId: 'ice_hockey', tokens: [{ team: 'ball', pct: [.5, .5] }] }); assert(s.includes('rx="10" ry="5.5"') && app.includes('rx="10" ry="5.5"'), 'ice hockey has a puck');
});

test('on a phone the board stands upright, cut close to the court, and nothing is lost', async b => {
  const cases = [...PLAYS.map(p => ({ id: p.id, ...play(p.id) })), ...Object.keys(COURTS).map(courtId => ({ id: courtId, courtId, objects: [{ type: 'arrow', color: '#fff', lineWidth: 3, points: [[300, 200], [700, 420]] }, { type: 'text', nx: 500, ny: 300, text: 'Press', color: '#fff', fontSize: 20 }], tokens: [{ team: 'blue', label: 'WM10', pct: [.5, .5] }, { team: 'red', label: 'GK', pct: [.02, .97] }, { team: 'ball', label: '', pct: [.4, .4] }] }))];
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.route('**/*', r => r.abort()); const wrong = [];
  for (const c of cases) {
    await p.setContent(await html(c));
    const bad = await p.evaluate(court => {
      const seen = [...document.querySelectorAll('.board svg.upright, .board svg.lying')].filter(s => s.getBoundingClientRect().width), s = seen[0], out = []; if (seen.length !== 1 || !s.matches('.upright')) return ['not upright'];
      const r = s.getBoundingClientRect(), v = s.viewBox.baseVal, scale = r.width / v.width; if (document.documentElement.scrollWidth > innerWidth) out.push('too wide'); if (r.height > innerHeight * .8) out.push(`${Math.round(r.height)} high`); if (r.width < 300 && r.height < innerHeight * .6) out.push(`small: ${Math.round(r.width)} x ${Math.round(r.height)}`);
      for (const e of s.querySelectorAll('circle[r="22"], path[marker-end], g.ball, text')) { const b = e.getBoundingClientRect(); if (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1) out.push(`cut: ${e.textContent || e.tagName}`); }
      for (const t of s.querySelectorAll('text')) { if (t.closest('g[text-anchor]')) continue;   // yard numbers, painted on the field
        const m = t.getScreenCTM(); if (Math.abs(m.b) > 1e-3 || m.a < 0) out.push(`turned: ${t.textContent}`); if (t.parentNode.matches('.player') && (+t.getAttribute('font-size')) * scale < 7.5) out.push(`${t.textContent}: ${((+t.getAttribute('font-size')) * scale).toFixed(1)} px`); }
      return out;
    }, c.courtId);
    if (bad.length) wrong.push(`${c.id}: ${[...new Set(bad)].slice(0, 3).join(', ')}`);
  }
  await p.close(); assert(!wrong.length, `${wrong.length}: ${wrong.slice(0, 8).join(' | ')}`);
}, 1);

test('a word written on the board stands where the coach put it', async () => {
  const s = await html({ courtId: 'futsal', objects: [{ type: 'text', nx: 620, ny: 210, text: 'Press', color: '#fff', fontSize: 20 }], tokens: [{ team: 'blue', label: '1', pct: [.2, .5] }] });
  assert((s.match(/x="620" y="210"[^>]*>Press</g) || []).length === 2, s.match(/<text[^>]*>Press</g)?.join());
});

test('on a computer the board lies as before; the embed code is only there', async b => {
  const s = await html(play('basketball_pick_and_roll'));
  for (const [w, h, upright] of [[390, 844, true], [844, 390, false], [768, 1024, false], [1280, 800, false]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/*', r => r.abort()); await p.setContent(s);
    const got = await p.evaluate(() => ({ svg: [...document.querySelectorAll('.board svg.upright, .board svg.lying')].filter(s => s.getBoundingClientRect().width).map(s => s.className.baseVal).join(), embed: document.querySelector('details').offsetHeight > 0 }));
    assert(got.svg === (upright ? 'upright' : 'lying'), `${w} x ${h}: ${got.svg}`); assert(got.embed === (w >= 768 && h > 500), `${w} x ${h}: embed ${got.embed}`); await p.close();
  }
}, 1);

const only = process.argv[2]; let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only)), say = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n')[0]}`); };
for (const t of run.filter(t => !t.browser)) try { await t.fn(); say(1, t.name); } catch (e) { say(0, t.name, e); }
for (const engine of run.some(t => t.browser) ? (process.env.ENGINES || 'chromium,webkit').split(',') : []) {
  let b; try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) say(0, engine, e); else console.log(`  – ${engine} is not here`); continue; }
  for (const t of run.filter(t => t.browser)) try { await tried(t, engine, b, b); say(1, `${engine}: ${t.name}`); } catch (e) { say(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
console.log(`\n${ran - bad}/${ran} passed`); process.exit(bad ? 1 : 0);
