/**
 * Runs a test and says why it failed: the first line of the error, and when a tap or
 * a wait ran out of time also what Playwright was waiting for and how each open page
 * looked at that moment: does it still draw, what is open, what is moving.
 *
 * WebKit without a screen now and then stops drawing a page that is visible and
 * answers (seen on GitHub: 1 frame in a second). Playwright waits for two frames
 * before it taps, so the tap never comes. No page can do that to itself. Only then
 * the test is done again, once, on a new page, and the log says so.
 *
 * It may draw again by the time we look, so a counter runs in every page of WebKit:
 * `least` is the smallest number of frames in 3 seconds in which the timers of the
 * page went on. Code of ours that blocks a page stops its timers as well, and does
 * not count.
 */
export const WATCH = () => {
  let frames = 0, least = null; const last = [];
  const count = () => { frames++; requestAnimationFrame(count); };
  addEventListener('load', () => { count(); setInterval(() => {
    if (document.visibilityState !== 'visible') { last.length = 0; return; }
    last.push(frames); if (last.length > 30) { const n = frames - last.shift(); if (least === null || n < least) least = n; }
  }, 100); });
  window.__least = () => least;
};
function watch(browser) {
  if (!browser.newContext || browser.watched) return;
  const make = browser.newContext.bind(browser); browser.watched = true;
  browser.newContext = async (...o) => { const c = await make(...o); await c.addInitScript(WATCH); return c; };
}
const look = () => new Promise(done => {
  let frames = 0; const count = () => { frames++; requestAnimationFrame(count); }; count();
  setTimeout(() => done(JSON.stringify({
    frames, seen: document.visibilityState, least: window.__least?.() ?? null, focus: document.hasFocus(), size: [innerWidth, innerHeight], at: location.pathname + location.search.slice(0, 60), share: document.body.classList.contains('share-view'),
    open: [...document.querySelectorAll('.open, .visible')].map(e => e.id || e.className).slice(0, 12),
    moving: document.getAnimations().map(a => `${a.effect?.target?.id || a.effect?.target?.className} ${a.playState}`).slice(0, 12),
  })), 1000);
});
async function why(error, browser) {
  const text = String(error.message), first = text.split('\n')[0];
  if (!/Timeout [\d.]+ms exceeded/.test(first)) return { text: first, frozen: false };
  const pages = browser.contexts().flatMap(c => c.pages());
  const seen = await Promise.all(pages.map(p => Promise.race([p.evaluate(look).catch(e => 'gone: ' + e.message.split('\n')[0]), new Promise(r => setTimeout(r, 4000, 'no answer in 4 s').unref())])));
  return {
    text: [first, ...text.split('\n').slice(1, 40).map(l => l.trim()).filter(Boolean), ...seen.map((s, i) => `page ${i + 1}: ${s}`)].join('\n        '),
    frozen: seen.some(s => /"frames":[012],"seen":"visible"/.test(s) || /"least":[0-5]\b/.test(s)),
  };
}
/** null when the test passed, otherwise what to print. */
export async function attempt(test, engine, browser, say = console.log) {
  if (engine === 'webkit') watch(browser);
  for (let round = 1; ; round++) {
    try { await test.fn(); return null; }
    catch (e) {
      const { text, frozen } = await why(e, browser);
      if (round > 1 || !frozen || engine !== 'webkit') return text;
      say(`  ↻ [${engine}] stopped drawing the page, once more: ${test.name}\n      ${text}`);
    }
  }
}
/**
 * The same for a file with its own way of reporting: the test passes, or its error comes
 * out as it was. What the pages looked like stands in the log before it.
 *   try { await tried(t, engine, browser); ... } catch (e) { ... }      more: what the test is given
 */
export async function tried(test, engine, browser, ...more) {
  let last;
  const text = await attempt({ name: test.name, fn: async () => { try { await test.fn(...more); } catch (e) { last = e; throw e; } } }, engine, browser);
  if (text === null) return;
  if (text.includes('\n')) console.log(`  ? [${engine}] ran out of time: ${test.name}\n      ${text}`);
  throw last;
}
