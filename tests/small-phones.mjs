// The top menu and the footer of every page that has our footer, and the table of
// one guide, end inside the smallest phones (320 px), also with a wider font.
//
// Run: node tests/small-phones.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tried } from './lib/why.mjs';

const require = createRequire(import.meta.url);
const load = ids => { for (const id of ids) { try { return require(id); } catch { /* next */ } } throw new Error('Playwright not found'); };
const pw = load(['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']);
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = fs.readdirSync(ROOT, { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => f.endsWith('.html') && !/node_modules|^\./.test(f) && /class="(footer-legal|nav-cta)"/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`; let failed = 0, ran = 0;
for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  let browser; try { browser = await pw[engine].launch(); } catch (e) { if (engine === 'chromium' || process.env.CI) throw e; console.log(`  – ${engine} is not here`); continue; }
  const bad = []; ran++;
  await tried({ name: 'menus and footers', fn: () => { const queue = [...pages]; bad.length = 0; return Promise.all([1, 2, 3, 4].map(async () => {
    // The pages are whole without a script; the width is the one of the screen, not of a page that sticks out.
    const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort());
    const page = await ctx.newPage();
    for (let f; (f = queue.shift());) {
      await page.goto(`${BASE}/${f}`, { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: 'nav, footer, .compare-table { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
      const out = await page.evaluate(() => [...document.querySelectorAll('nav *, footer *, .compare-table, .compare-table *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > 320.5; }).map(e => `${e.className || e.tagName} ends at ${Math.round(e.getBoundingClientRect().right)}`)); if (out.length) bad.push(`${f}: ${out.slice(0, 2)}`);
      // "Sign in" and "Try Free" stay on one line.
      for (const width of [320, 340, 375, 390]) { await page.setViewportSize({ width, height: 568 }); for (const t of await page.$$eval('.nav-cta .btn', bs => bs.filter(b => b.getBoundingClientRect().height > parseFloat(getComputedStyle(b).fontSize) * 3.6).map(b => b.textContent))) bad.push(`${f}: "${t}" on two lines at ${width}`); }
      await page.setViewportSize({ width: 320, height: 568 });
    }
    await ctx.close();
  })); } }, engine, browser);
  if (pages.length > 75 && !bad.length) console.log(`  ✓ [${engine}] ${pages.length} menus and footers, and the table of the guide, end inside 320 px, and no button breaks`); else { failed++; console.log(`  ✗ [${engine}] ${pages.length} menus and footers, and the table of the guide, end inside 320 px\n      ${bad.length}: ${bad.slice(0, 12).join(' | ')}`); }
  await browser.close();
}
srv.close(); console.log(`\n${ran - failed}/${ran} passed`); process.exit(failed ? 1 : 0);
