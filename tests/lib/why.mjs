/**
 * Runs a test and says why it failed: the first line of the error, and when a tap or
 * a wait ran out of time also what Playwright was waiting for and how each open page
 * looked at that moment: does it still draw, what is open, what is moving.
 *
 * WebKit without a screen now and then stops drawing a page that is visible and
 * answers (seen on GitHub: 1 frame in a second). Playwright waits for two frames
 * before it taps, so the tap never comes. No page can do that to itself. Only then
 * the test is done again, once, on a new page, and the log says so.
 */
const look = () => new Promise(done => {
  let frames = 0; const count = () => { frames++; requestAnimationFrame(count); }; count();
  setTimeout(() => done(JSON.stringify({
    frames, seen: document.visibilityState, focus: document.hasFocus(), size: [innerWidth, innerHeight],
    open: [...document.querySelectorAll('.open, .visible')].map(e => e.id || e.className).slice(0, 12),
    moving: document.getAnimations().map(a => `${a.effect?.target?.id || a.effect?.target?.className} ${a.playState}`).slice(0, 12),
  })), 1000);
});
async function why(error, browser) {
  const text = String(error.message), first = text.split('\n')[0];
  if (!/Timeout \d+ms exceeded/.test(first)) return { text: first, frozen: false };
  const pages = browser.contexts().flatMap(c => c.pages());
  const seen = await Promise.all(pages.map(p => Promise.race([p.evaluate(look).catch(e => 'gone: ' + e.message.split('\n')[0]), new Promise(r => setTimeout(r, 4000, 'no answer in 4 s').unref())])));
  return {
    text: [first, ...text.split('\n').slice(1, 40).map(l => l.trim()).filter(Boolean), ...seen.map((s, i) => `page ${i + 1}: ${s}`)].join('\n        '),
    frozen: seen.some(s => /"frames":[012],"seen":"visible"/.test(s)),
  };
}
/** null when the test passed, otherwise what to print. */
export async function attempt(test, engine, browser, say = console.log) {
  for (let round = 1; ; round++) {
    try { await test.fn(); return null; }
    catch (e) {
      const { text, frozen } = await why(e, browser);
      if (round > 1 || !frozen || engine !== 'webkit') return text;
      say(`  ↻ [${engine}] stopped drawing the page, once more: ${test.name}\n      ${text}`);
    }
  }
}
