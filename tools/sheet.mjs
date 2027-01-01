// sheet.mjs <tree> <sport page> <out.png>: all plays of a sport, drawn as their pages draw them, with the steps
import { createRequire } from 'node:module'; import path from 'node:path'; const [tree, sport, out] = process.argv.slice(2), R = path.resolve(tree), require = createRequire(R + '/x.js');
const pw = createRequire(import.meta.url)('playwright'), L = require(R + '/tactics-library.js'), { PLAY_PAGES, FREE_MOVES, SPORTS } = require(R + '/scripts/play-pages-data.js'), { playToSvg } = require(R + '/netlify/functions/_play-render.js');
const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cards = PLAY_PAGES.filter(p => p.sport === sport).map((p, i) => { const play = L.find(x => x.id === p.id);
  return `<article><h2>${i + 1}. ${e(p.name)} <small>${play.category}${FREE_MOVES.includes(p.id) ? ' · moves for free' : ''}</small></h2>${playToSvg(play, { title: p.name }).replace(/(\bid="|url\(#)/g, `$1s${i}-`).replace(/height="auto"/, '')}<p>${e(play.description)}</p><ol>${p.beats.map(b => `<li>${b.steps.map(s => e(s.say)).join(' ')}</li>`).join('')}</ol></article>`; });
const b = await pw.chromium.launch(), g = await b.newPage({ viewport: { width: 1240, height: 800 }, deviceScaleFactor: 2 });
await g.setContent(`<style>body{margin:20px;font:14px/1.45 system-ui;color:#111;background:#fff}h1{margin:0 0 12px;font-size:22px}main{display:grid;grid-template-columns:1fr 1fr;gap:22px}h2{font-size:17px;margin:0 0 6px}small{font-weight:500;color:#555}svg{display:block;width:100%;border-radius:8px}p{margin:8px 0 4px}ol{margin:0;padding-left:20px}</style><h1>${SPORTS[sport]}: ${cards.length} plays</h1><main>${cards.join('')}</main>`);
await g.screenshot({ path: out, fullPage: true }); await b.close();
