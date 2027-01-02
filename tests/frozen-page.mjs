/**
 * tests/frozen-page.mjs — the one case in which a test is done again: WebKit without
 * a screen now and then stops drawing a page that is visible (seen on GitHub: 1 frame
 * in a second), and a tap then waits for ever. Everything else fails at once.
 *
 * Usage:  node tests/frozen-page.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { attempt, tried, WATCH } from './lib/why.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core',
                    '/opt/node-tools/node_modules/playwright/index.js',
                    '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const { chromium } = loadPlaywright();

const page = (frames, least = 90) => ({ evaluate: async () => JSON.stringify({ frames, seen: 'visible', least }) });
const browser = (frames, least) => ({ contexts: () => [{ pages: () => [page(60), page(frames, least)] }] });
const late = () => { throw new Error('page.click: Timeout 8000ms exceeded.\nCall log:\n  - waiting for element to be stable'); };
async function go(engine, was, ...rounds) {
  let runs = 0; const said = [];
  const error = await attempt({ name: 'a tap', fn: async () => { rounds[runs++]?.(); } }, engine, browser(...[was].flat()), line => said.push(line));
  return { runs, error, said: said.join('\n') };
}
const cases = {
  'a test that passes runs once': async () => assert.deepEqual(await go('webkit', 1), { runs: 1, error: null, said: '' }),
  'WebKit stopped drawing: once more, and it says so': async () => { const r = await go('webkit', 1, late);
    assert.equal(r.runs, 2); assert.equal(r.error, null); assert.match(r.said, /stopped drawing.*a tap/s); assert.match(r.said, /"frames":1/); },
  'Playwright also writes the time with decimals': async () => { const r = await go('webkit', 1, () => { throw new Error('locator.scrollIntoViewIfNeeded: Timeout 7982.637000000002ms exceeded.\nCall log:\n  - waiting for element to be stable'); }); assert.equal(r.runs, 2); assert.equal(r.error, null); },
  'it hangs again: red': async () => { const r = await go('webkit', 1, late, late, late); assert.equal(r.runs, 2); assert.match(r.error, /Timeout.*to be stable.*"frames":1/s); },
  'the second time something is wrong: red': async () => { const r = await go('webkit', 1, late, () => { throw new Error('the animation is free'); }); assert.equal(r.runs, 2); assert.equal(r.error, 'the animation is free'); },
  'the page still draws: red at once, with what the tap waited for': async () => { const r = await go('webkit', 60, late); assert.equal(r.runs, 1); assert.match(r.error, /to be stable/); },
  'it did not draw during the test and draws again now: once more': async () => { const r = await go('webkit', [25, 3], late); assert.equal(r.runs, 2); assert.equal(r.error, null); assert.match(r.said, /"least":3/); },
  'slow, but it always drew: red at once': async () => { const r = await go('webkit', [25, 20], late); assert.equal(r.runs, 1); assert.match(r.error, /"least":20/); },
  'the counter in a page: it draws, it stops drawing, and our own code that blocks it is no excuse': async () => {
    const b = await chromium.launch(), least = async (before, during) => { const c = await b.newContext(); await c.addInitScript(before); await c.addInitScript(WATCH); const p = await c.newPage(); await p.goto('data:text/html,<p>x'); await p.waitForTimeout(500); await p.evaluate(during); await p.waitForTimeout(3600); const n = await p.evaluate(() => window.__least()); await c.close(); return n; };
    const none = () => {}, stop = () => { const f = requestAnimationFrame.bind(window); window.requestAnimationFrame = c => f(t => { if (!window.halt) c(t); else window.held = c; }); };
    const [draws, stops, blocked] = await Promise.all([least(none, none), least(stop, () => { window.halt = true; }), least(none, () => { const end = Date.now() + 3500; while (Date.now() < end); })]); await b.close();
    assert(draws > 20, `draws: ${draws}`); assert(stops <= 5, `stops: ${stops}`); assert(blocked > 5, `blocked: ${blocked}`); },
  'Chromium: red at once': async () => { const r = await go('chromium', 1, late); assert.equal(r.runs, 1); assert.match(r.error, /Timeout/); },
  'a wrong answer: red at once': async () => { const r = await go('webkit', 1, () => { throw new Error('shared for free\nmore'); }); assert.equal(r.runs, 1); assert.equal(r.error, 'shared for free'); },
  'a file with its own way of reporting: the same rule, and its error comes out as it was': async () => {
    const wrong = new Error('a\nb'), log = console.log, said = []; let runs = 0; const go = (engine, was, ...rounds) => { runs = 0; return tried({ name: 'a tap', fn: async given => { assert.equal(given, 'what it needs'); rounds[runs++]?.(); } }, engine, browser(was), 'what it needs').then(() => null, e => e); };
    console.log = x => said.push(x);
    try {
      assert.equal(await go('webkit', 60), null); assert.equal(runs, 1); assert.equal(said.length, 0);
      assert.equal(await go('webkit', 1, late), null); assert.equal(runs, 2); assert.match(said.join(), /stopped drawing/);
      assert.equal(await go('webkit', 1, () => { throw wrong; }), wrong); assert.equal(runs, 1);
      said.length = 0; assert.match((await go('webkit', 60, late)).message, /^page\.click: Timeout/); assert.equal(runs, 1); assert.match(said.join(), /ran out of time: a tap.*"frames":60/s);
      assert.match((await go('chromium', 1, late)).message, /Timeout/); assert.equal(runs, 1);
    } finally { console.log = log; } },
  'every test file that runs in WebKit has this rule': async () => {
    const dir = new URL('.', import.meta.url), without = fs.readdirSync(dir).filter(f => f.endsWith('.mjs')).filter(f => { const code = fs.readFileSync(new URL(f, dir), 'utf8'); return /launch\(/.test(code) && /webkit/.test(code) && !/await (attempt|tried)\(|\? tried\(/.test(code); });
    assert.deepEqual(without, []); },
};
let failed = 0;
for (const [name, fn] of Object.entries(cases)) {
  try { await fn(); console.log(`  ✓ ${name}`); } catch (e) { console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); failed++; }
}
console.log(`\n${Object.keys(cases).length - failed}/${Object.keys(cases).length} passed`);
process.exit(failed ? 1 : 0);
