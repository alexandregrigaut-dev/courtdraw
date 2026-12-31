// TEMPORARY, red on purpose. Does WebKit go on after `await res.text()` inside the
// round in which it tells the sizes? And after a task of its own?
import http from 'node:http';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) try { pw ||= require(id); } catch {}
const play = fs.readFileSync(new URL('../plays/basketball/pick-and-roll/index.html', import.meta.url));
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/play' ? play : '<!DOCTYPE html><div id="a" style="width:50px"></div>'); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
for (const engine of (process.env.ENGINES || 'chromium webkit').split(/[ ,]+/)) {
  const b = await pw[engine].launch(), pages = await Promise.all([1, 2, 3].map(async () => { const p = await b.newPage(); await p.goto(base); return p; }));
  const all = await Promise.all(pages.map(p => p.evaluate(async ms => {
    let inRound = false, rounds = 0; const a = document.getElementById('a'), n = { asked: 0, straight: 0, ownTask: 0 };
    // What was waiting before the end of the callback goes on before this microtask.
    new ResizeObserver(() => { rounds++; inRound = true; queueMicrotask(() => { inRound = false; }); }).observe(a);
    const turn = () => { a.style.height = (rounds % 2 ? 40 : 60) + 'px'; for (const end = performance.now() + 4; performance.now() < end;); requestAnimationFrame(turn); }; turn();
    for (const until = performance.now() + ms; performance.now() < until;) {
      const res = await fetch('/play'); await res.text(); n.asked++; if (inRound) n.straight++;
      await new Promise(r => setTimeout(r)); if (inRound) n.ownTask++;
    }
    return { ...n, rounds };
  }, Number(process.env.FOR || 60) * 1000)));
  console.log(`FOUND ${engine}: ${JSON.stringify(all)}`); await b.close();
}
srv.close(); process.exit(1);
