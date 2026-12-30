// Every page with our footer fits the smallest phones: nothing to push sideways
// at 320 px, also with a wider font.
//
// Run: node tests/small-phones.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const load = ids => { for (const id of ids) { try { return require(id); } catch { /* next */ } } throw new Error('Playwright not found'); };
const pw = load(['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']);
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = fs.readdirSync(ROOT, { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => f.endsWith('.html') && !/node_modules|^\./.test(f) && fs.readFileSync(path.join(ROOT, f), 'utf8').includes('class="footer-legal"'));
// The table of this guide is wider than such a phone: known, and not a matter of the footer.
const TABLE = 'guides/free-vs-pro-tactics-board-comparison/index.html';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`; let failed = 0, ran = 0;
for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  let browser; try { browser = await pw[engine].launch(); } catch (e) { if (engine === 'chromium' || process.env.CI) throw e; console.log(`  – ${engine} is not here`); continue; }
  const queue = [...pages], bad = []; ran++;
  await Promise.all([1, 2, 3, 4].map(async () => {
    // The pages are whole without a script; the width is the one of the screen, not of a page that sticks out.
    const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort());
    const page = await ctx.newPage();
    for (let f; (f = queue.shift());) {
      await page.goto(`${BASE}/${f}`, { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '.footer-legal { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
      const s = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - 320, links: [...document.querySelectorAll('.footer-legal a')].filter(a => a.getBoundingClientRect().right > 320).map(a => a.textContent) })); if ((s.over > 0 && f !== TABLE) || s.links.length) bad.push(`${f}: ${s.over} px too wide, ${s.links}`);
    }
    await ctx.close();
  }));
  if (pages.length > 75 && !bad.length) console.log(`  ✓ [${engine}] ${pages.length} pages with our footer fit 320 px`); else { failed++; console.log(`  ✗ [${engine}] ${pages.length} pages with our footer fit 320 px\n      ${bad.length}: ${bad.slice(0, 12).join(' | ')}`); }
  await browser.close();
}
srv.close(); console.log(`\n${ran - failed}/${ran} passed`); process.exit(failed ? 1 : 0);
