/**
 * tests/frozen-page.mjs — the one case in which a test is done again: WebKit without
 * a screen now and then stops drawing a page that is visible (seen on GitHub: 1 frame
 * in a second), and a tap then waits for ever. Everything else fails at once.
 *
 * Usage:  node tests/frozen-page.mjs
 */
import assert from 'node:assert/strict';
import { attempt } from './lib/why.mjs';

const page = frames => ({ evaluate: async () => JSON.stringify({ frames, seen: 'visible' }) });
const browser = frames => ({ contexts: () => [{ pages: () => [page(60), page(frames)] }] });
const late = () => { throw new Error('page.click: Timeout 8000ms exceeded.\nCall log:\n  - waiting for element to be stable'); };
async function go(engine, frames, ...rounds) {
  let runs = 0; const said = [];
  const error = await attempt({ name: 'a tap', fn: async () => { rounds[runs++]?.(); } }, engine, browser(frames), line => said.push(line));
  return { runs, error, said: said.join('\n') };
}
const cases = {
  'a test that passes runs once': async () => assert.deepEqual(await go('webkit', 1), { runs: 1, error: null, said: '' }),
  'WebKit stopped drawing: once more, and it says so': async () => { const r = await go('webkit', 1, late);
    assert.equal(r.runs, 2); assert.equal(r.error, null); assert.match(r.said, /stopped drawing.*a tap/s); assert.match(r.said, /"frames":1/); },
  'it hangs again: red': async () => { const r = await go('webkit', 1, late, late, late); assert.equal(r.runs, 2); assert.match(r.error, /Timeout.*to be stable.*"frames":1/s); },
  'the second time something is wrong: red': async () => { const r = await go('webkit', 1, late, () => { throw new Error('the animation is free'); }); assert.equal(r.runs, 2); assert.equal(r.error, 'the animation is free'); },
  'the page still draws: red at once, with what the tap waited for': async () => { const r = await go('webkit', 60, late); assert.equal(r.runs, 1); assert.match(r.error, /to be stable/); },
  'Chromium: red at once': async () => { const r = await go('chromium', 1, late); assert.equal(r.runs, 1); assert.match(r.error, /Timeout/); },
  'a wrong answer: red at once': async () => { const r = await go('webkit', 1, () => { throw new Error('shared for free\nmore'); }); assert.equal(r.runs, 1); assert.equal(r.error, 'shared for free'); },
};
let failed = 0;
for (const [name, fn] of Object.entries(cases)) {
  try { await fn(); console.log(`  ✓ ${name}`); } catch (e) { console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`); failed++; }
}
console.log(`\n${Object.keys(cases).length - failed}/${Object.keys(cases).length} passed`);
process.exit(failed ? 1 : 0);
