// Writes the plays of the library into the pages that show them: the list on the
// page of each sport, and three pictures and the sports on the homepage. The pages
// our ads lead to are written as a whole: see ad-pages.mjs.
//
// Run after build-library.mjs or sync-courts.mjs: node scripts/sync-plays.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AD, adPage } from './ad-pages.mjs';

const PAGES = { 'American Football': 'american-football', Badminton: 'badminton', Basketball: 'basketball', 'Field Hockey': 'field-hockey', Football: 'football', Futsal: 'futsal', Handball: 'handball', 'Ice Hockey': 'ice-hockey',
  Netball: 'netball', Padel: 'padel', Pickleball: 'pickleball', Rugby: 'rugby-union', Tennis: 'tennis', Volleyball: 'volleyball' };
const ICONS = { 'American Football': '🏈', Badminton: '🏸', Basketball: '🏀', 'Field Hockey': '🏑', Football: '⚽', Futsal: '⚽', Handball: '🤾', 'Ice Hockey': '🏒', Netball: '🏐', Padel: '🎾', Pickleball: '🏓', Rugby: '🏉', Tennis: '🎾', Volleyball: '🏐' };
const ON_HOMEPAGE = ['football_give_and_go', 'basketball_pick_and_roll', 'tennis_serve_wide'];

// The names inside a drawing are its own on the whole page.
const board = (play, own, playToSvg) => playToSvg(play, { title: `${play.name}, ${play.sport}` }).replace(' height="auto"', '').replace(/(\bid="|url\(#)/g, `$1${own}-`);

const list = (sport, plays, esc, playToSvg, line = 'Every play is free to open on the board. With Pro you change plays in every sport.') => `<section class="sp-section sp-plays">
    <div class="container">
      <div class="section-header">
        <span class="badge"><span class="badge-dot"></span>Tactics Library</span>
        <h2 class="gradient-text">Ready-Made ${esc(sport)} Plays</h2>
        <p>${line}</p>
      </div>
      <div class="plays-grid">
${plays.map((p, i) => `        <div class="play-card">
          <a href="/app?play=${p.id}" class="play-card-board" tabindex="-1" aria-hidden="true">${board(p, `p${i + 1}`, playToSvg)}</a>
          <div class="play-card-name"><a href="/play/${p.id}" style="color:inherit;text-decoration:none;">${esc(p.name)}</a></div>
          <p class="play-card-desc">${esc(p.description)}</p>
          <a href="/app?play=${p.id}" class="play-load-btn" aria-label="Open ${esc(p.name)} on the board">Open this play →</a>
        </div>`).join('\n')}
      </div>
      <p style="text-align:center;margin-top:24px;"><a href="/community" class="play-load-btn">All plays in the Community Library →</a></p>
    </div>
  </section>`;

const card = (p, svg, esc) => `      <a href="/app?play=${p.id}" style="display:block;color:inherit;text-decoration:none;background:var(--surface);border:1px solid var(--border);border-radius:16px;overflow:hidden;text-align:left;">
        <div style="aspect-ratio:5/3;overflow:hidden;">${svg}</div>
        <div style="padding:14px 16px;">
          <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${esc(p.name)}</div>
          <div style="font-size:12px;color:var(--text2);">${esc(p.sport)} · ${esc(p.category)}</div>
        </div>
      </a>`;

export async function files(root) {
  const require = createRequire(path.join(root, 'x.js'));
  const plays = require('./tactics-library.js'), { playToSvg, esc } = require('./netlify/functions/_play-render.js');
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const between = (text, name, inner) => text.replace(new RegExp(`(<!-- ${name} -->)[\\s\\S]*?([ ]*<!-- /${name} -->)`), (_, a, b) => `${a}\n${inner}\n${b}`);
  const out = await Promise.all(Object.entries(PAGES).map(async ([sport, page]) => {
    const file = `${page}-tactics-board/index.html`;
    if (AD[sport]) return [file, await adPage(root, sport, read(file), plays, (own, line) => list(sport, own, esc, playToSvg, line), { esc, playToSvg })];
    return [file, read(file).replace(/<section class="sp-section sp-plays">[\s\S]*?<\/section>/, () => list(sport, plays.filter(p => p.sport === sport), esc, playToSvg))];
  }));
  let home = between(read('index.html'), 'plays', ON_HOMEPAGE.map(id => plays.find(p => p.id === id)).map((p, i) =>
    card(p, board(p, `home${i + 1}`, playToSvg), esc)).join('\n'));
  home = between(home, 'sports of the plays', [...new Set(plays.map(p => p.sport))].map(s =>
    `      <span style="padding:6px 18px;background:var(--surface);border:1px solid var(--border);border-radius:20px;font-size:13px;font-weight:600;">${ICONS[s]} ${s}</span>`).join('\n'));
  return [...out, ['index.html', home]];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const [file, text] of await files(root)) fs.writeFileSync(path.join(root, file), text);
}
