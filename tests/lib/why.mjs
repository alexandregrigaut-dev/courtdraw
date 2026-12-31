/**
 * Why did a test fail? The first line of the error, and when a tap or a wait ran
 * out of time also what Playwright was waiting for and how each open page looked
 * at that moment: does it still draw, what is open, what is moving.
 */
const look = () => new Promise(done => {
  let frames = 0; const count = () => { frames++; requestAnimationFrame(count); }; count();
  setTimeout(() => done(JSON.stringify({
    frames, seen: document.visibilityState, focus: document.hasFocus(), size: [innerWidth, innerHeight],
    open: [...document.querySelectorAll('.open, .visible')].map(e => e.id || e.className).slice(0, 12),
    moving: document.getAnimations().map(a => `${a.effect?.target?.id || a.effect?.target?.className} ${a.playState}`).slice(0, 12),
  })), 1000);
});
export async function why(error, browser) {
  const text = String(error.message), first = text.split('\n')[0];
  if (!/Timeout \d+ms exceeded/.test(first)) return first;
  const pages = browser.contexts().flatMap(c => c.pages());
  const seen = await Promise.all(pages.map(p => Promise.race([p.evaluate(look).catch(e => 'gone: ' + e.message.split('\n')[0]), new Promise(r => setTimeout(r, 4000, 'no answer in 4 s'))])));
  return [first, ...text.split('\n').slice(1, 40).map(l => l.trim()).filter(Boolean), ...seen.map((s, i) => `page ${i + 1}: ${s}`)].join('\n        ');
}
