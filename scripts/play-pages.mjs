// The pages of single plays, /plays/<sport>/<play>/, and their list, /plays/.
// The texts are in play-pages-data.js, the players and the lines in
// tactics-library.js; the head, the menu, the styles and the footer come from
// the page of a sport, so that they stay the same.
//
//   node scripts/sync-plays.mjs              writes the pages, the links to them and the sitemap
//   node scripts/play-pages.mjs --pictures   makes the share pictures (needs Playwright)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { UPDATED, PLAY_PAGES, addressOf, pageOf } = require('./play-pages-data.js');
const { closeSvg, uprightSvg, playToSvg, tokenToSvg, esc } = require('../netlify/functions/_play-render.js');
const SITE = 'https://courtdraw.app';
const SPORTS = { basketball: 'Basketball', 'american-football': 'American Football', 'ice-hockey': 'Ice Hockey', 'field-hockey': 'Field Hockey', football: 'Football', 'rugby-union': 'Rugby', tennis: 'Tennis',
  futsal: 'Futsal', volleyball: 'Volleyball', handball: 'Handball', padel: 'Padel', pickleball: 'Pickleball' };
// What the lines are called: a serve is not a pass.
const BALL = { tennis: 'Ball', padel: 'Ball', pickleball: 'Ball', volleyball: 'Ball' }, SHOT = { volleyball: 'Attack' };

// ── The movement ──
// What moves in every beat, as points on the board: the players, and the ball,
// which goes along the passes and the shots and rides with whoever has it.
export function movesOf(page, play) {
  const at = play.tokens.map(t => [Math.round(t.pct[0] * 1e6) / 1e3, Math.round(t.pct[1] * 6e5) / 1e3]), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const who = (p, places = at) => { let best = -1; places.forEach((a, i) => { if (far(a, p) <= 45 && (best < 0 || far(a, p) < far(places[best], p))) best = i; }); return best; };
  const long = pts => pts.slice(1).reduce((n, p, i) => n + far(pts[i], p), 0), isBall = o => o.type === 'arrow';
  const cut = key => { const i = parseInt(key, 10), o = play.objects[i], part = String(key).slice(-1); return { i, ball: isBall(o), shot: o.color === '#22c55e', points: part === 'a' ? o.points.slice(0, 2) : part === 'b' ? o.points.slice(1) : o.points }; };
  const beats = page.beats.map(b => ({ soon: !!b.soon, moves: b.steps.flatMap(s => s.do.map(cut)) }));

  // Who has the ball before the first pass: walk there, and see who that is.
  const early = at.map(a => [...a]); let holder = -1;
  for (const b of beats) {
    const pass = b.moves.find(m => m.ball); if (pass) { holder = who(pass.points[0], early); break; }
    for (const m of b.moves) early[who(m.points[0], early)] = m.points.at(-1);
  }
  if (holder < 0) holder = page.holds;
  let ball = [...at[holder]]; const start = [...ball];
  const out = beats.map(b => {
    const run = b.moves.filter(m => !m.ball).map(m => { const t = who(m.points[0]); return [t, [[...at[t]], ...m.points.slice(1)]]; });
    const pass = b.moves.find(m => m.ball), ride = run.find(([t]) => t === holder), beat = { ms: 0, run, lines: [...new Set(b.moves.map(m => m.i))] };
    if (b.soon) beat.soon = true;
    const held = [holder >= 0 ? 1 : 0];
    if (pass) beat.ball = far(ball, pass.points[0]) > 6 ? [ball, ...pass.points] : [ball, ...pass.points.slice(1)]; else if (ride) beat.ball = ride[1];
    for (const [t, pts] of run) at[t] = pts.at(-1);
    // A shot at the goalkeeper stops at the goalkeeper, not on top of the label.
    if (pass && pass.shot) { const [from, to] = beat.ball.slice(-2), way = far(from, to), on = at.find(a => far(a, to) < 16); if (on) for (let k = way; k > 0; k--) { const p = [from[0] + (to[0] - from[0]) * k / way, from[1] + (to[1] - from[1]) * k / way].map(v => Math.round(v * 10) / 10); if (far(p, on) >= 37) { beat.ball = [...beat.ball.slice(0, -1), p]; break; } } }
    if (beat.ball) { ball = beat.ball.at(-1); if (pass) holder = pass.shot ? -1 : who(ball); beat.held = [held[0], holder >= 0 ? 1 : 0]; }
    beat.ms = Math.round(Math.min(2200, Math.max(900, ...run.map(([, p]) => long(p) / 0.13), pass ? long(beat.ball) / 0.27 : 0)));
    return beat;
  });
  return { ball: start, beside: page.beside || [22, 22], beats: out };
}

// How large the players are drawn: as large as usual, or smaller where two of them
// come so close that one would cover the other. And who is drawn first: whoever
// stands still, then whoever moves, red before blue.
const DISC = 48, UPRIGHT = 1.35;
export function looksOf(play, moves) {
  const at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]), runs = new Set(moves.beats.flatMap(b => b.run.map(([t]) => t))); let near = Infinity;
  for (const b of [{ run: [] }, ...moves.beats]) {
    for (const [t, points] of b.run) at[t] = points.at(-1);
    at.forEach((a, i) => { for (const c of at.slice(i + 1)) near = Math.min(near, Math.hypot(a[0] - c[0], a[1] - c[1])); });
  }
  // The ball of a shot stays off the label of whoever stands next to it.
  const last = moves.beats.filter(b => b.ball).at(-1), end = last && !last.held[1] ? Math.min(...at.map(a => Math.hypot(a[0] - last.ball.at(-1)[0], a[1] - last.ball.at(-1)[1]))) / 27 : 9;
  const size = most => Math.min(most, Math.floor(Math.min(near / DISC, end) * 100) / 100), rank = i => (runs.has(i) ? 2 : 0) + (play.tokens[i].team === 'red' ? 0 : 1);
  return { lying: size(1), upright: size(UPRIGHT), order: play.tokens.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b) };
}

// ── The page ──
// 5-on-4 and 2-3 stay on one line, and stay the characters people search for.
export const heading = text => esc(text).replace(/\d-(?:on-)?\d(?:-\d)*/g, n => `<span style="white-space:nowrap">${n}</span>`);
const STYLE = `    /* the pages of single plays: scripts/play-pages.mjs */
    .breadcrumb nav { position: static; background: none; border: 0; backdrop-filter: none; }
    .footer-legal { flex-wrap: wrap; }
    @media (max-width: 360px) { nav .nav-logo { gap: 6px; font-size: 1.1rem; } nav .nav-cta { gap: 6px; } nav .nav-cta .btn { padding-left: 10px; padding-right: 10px; } }
    .pl-top { padding: 32px 0 56px; }
    .pl-top h1 { font-size: clamp(1.6rem, 4vw, 2.6rem); font-weight: 800; line-height: 1.15; letter-spacing: -0.03em; margin-bottom: 10px; }
    .pl-when { color: #cbd5e1; font-size: 1.05rem; line-height: 1.55; max-width: 720px; margin-bottom: 20px; }
    .pl-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 40px; align-items: start; }
    .pl-board { border-radius: 14px; overflow: hidden; border: 1px solid var(--border2); }
    .pl-board svg { width: 100%; height: auto; max-height: 58vh; }
    .pl-board .upright { display: none; }
    .pl-board [data-ball] { visibility: hidden; }
    .pl-board.ready [data-ball] { visibility: visible; }
    .pl-board [data-a] { transition: opacity .2s; }
    .pl-board.on [data-a] { opacity: .22; }
    .pl-board.on [data-a].was { opacity: .5; }
    .pl-board.on [data-a].now { opacity: 1; }
    .pl-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
    .pl-bar button { min-height: 46px; padding: 10px 18px; font-size: 0.95rem; justify-content: center; visibility: hidden; }
    .pl-bar.ready button { visibility: visible; }
    #pl-play { min-width: 128px; background: var(--bg3); color: var(--text); border: 1.5px solid var(--border2); }
    #pl-step { padding: 10px 18px; }
    .pl-lines { display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--muted); font-size: 0.85rem; }
    .pl-lines span::before { content: ''; display: inline-block; width: 22px; vertical-align: middle; margin-right: 6px; border-top: 3px solid #22c55e; }
    .pl-lines .run::before { border-top: 3px dashed #60a5fa; }
    .pl-lines .pass::before { border-top-color: #fbbf24; }
    .pl-side h2, .pl-more h2 { font-size: 1.3rem; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 14px; }
    .pl-steps { list-style: none; counter-reset: s; display: grid; gap: 4px; }
    .pl-steps li { counter-increment: s; display: grid; grid-template-columns: 30px 1fr; gap: 10px; padding: 7px 10px 7px 7px; border-radius: 10px; color: #cbd5e1; line-height: 1.5; transition: background .2s; }
    .pl-steps li::before { content: counter(s); width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: var(--bg3); border: 1px solid var(--border2); color: var(--text); font-size: 0.85rem; font-weight: 800; }
    .pl-steps li.now { background: rgba(59,130,246,0.18); color: #fff; }
    .pl-steps li.now::before { background: #2563eb; border-color: #60a5fa; }
    .pl-key { color: var(--muted); font-size: 0.9rem; line-height: 1.55; margin: 14px 0 0; }
    .pl-open { margin-top: 22px; }
    .pl-open .btn { min-height: 52px; justify-content: center; }
    .pl-open p { color: var(--muted); font-size: 0.85rem; margin-top: 8px; }
    .pl-more { padding: 56px 0; background: var(--bg2); border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .pl-more .container { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px; }
    .pl-more ul { padding-left: 20px; display: grid; gap: 10px; }
    .pl-more li, .pl-more p { color: #cbd5e1; font-size: 0.975rem; line-height: 1.6; }
    .pl-more p + p { margin-top: 12px; }
    .pl-more strong { color: var(--text); }
    .pl-next { padding: 56px 0 64px; }
    .pl-next h2 { font-size: 1.3rem; font-weight: 800; margin-bottom: 18px; }
    .pl-next .play-card-name a { display: block; }
    .pl-next .play-card-desc { margin-bottom: 0; }
    .pl-sport { display: block; color: #93c5fd; font-size: 0.8rem; font-weight: 700; }
    .play-card[hidden] { display: none; }
    .pl-pick { visibility: hidden; margin: 0 0 8px; color: var(--muted); font-size: 0.95rem; }
    .pl-pick.ready { visibility: visible; }
    .pl-pick select { min-height: 46px; margin-left: 8px; padding: 8px 12px; font-family: inherit; font-size: 16px; font-weight: 600; color: var(--text); background: var(--bg3); border: 1.5px solid var(--border2); border-radius: 10px; }
    .pl-links { margin-top: 24px; color: var(--muted); line-height: 2; }
    .pl-links a { color: #93c5fd; text-decoration: underline; text-underline-offset: 3px; }
    @media (max-width: 900px) { .pl-grid, .pl-more .container { grid-template-columns: minmax(0, 1fr); gap: 28px; } }
    @media (max-width: 600px) {
      .pl-top { padding: 20px 0 40px; } .pl-more, .pl-next { padding: 40px 0; }
      .pl-open .btn { width: 100%; padding-left: 12px; padding-right: 12px; font-size: 1rem; }
    }
    @media (max-width: 600px) and (orientation: portrait) {
      .pl-board .lying { display: none; } .pl-board .upright { display: block; }
    }
    @media (prefers-reduced-motion: reduce) { .pl-board [data-a], .pl-steps li { transition: none; } }
`;

// Every player and every line in a group of its own, so that the page can move them.
const wrap = (kind, i, svg) => `<g data-${kind === 'player' ? 't' : 'a'}="${i}">${svg}</g>`;
function boards(page, play, moves) {
  const title = `${page.name}, ${play.sport} diagram`, looks = looksOf(play, moves), ball = (turned, size) => `<g data-ball="" data-size="${size}" transform="translate(${(moves.ball[0] + moves.beside[0] * size).toFixed(1)} ${(moves.ball[1] + moves.beside[1] * size).toFixed(1)})">${tokenToSvg({ team: 'ball', pct: [0, 0] }, play.courtId, turned, size)}</g>`;
  const lying = closeSvg(play, { title, show: page.show, size: looks.lying, order: looks.order, wrap }).replace(/<\/svg>$/, `${ball(0, looks.lying)}</svg>`);
  const upright = uprightSvg(play, { title, show: page.upright || page.show, size: looks.upright, order: looks.order, wrap }).replace(/<\/g><\/svg>$/, `${ball(1, looks.upright)}</g></svg>`);
  return [lying, upright].join('\n          ');
}
const card = (href, play, name, line, own, sport) => `        <div class="play-card"${sport ? ` data-sport="${sport}"` : ''}>
          <a href="${href}" class="play-card-board" tabindex="-1" aria-hidden="true">${playToSvg(play, { title: `${name}, ${play.sport}` }).replace(' height="auto"', '').replace(/(\bid="|url\(#)/g, `$1${own}-`)}</a>
          <div class="play-card-name"><a href="${href}">${heading(name)}</a>${sport ? `<span class="pl-sport">${esc(SPORTS[sport])}</span>` : ''}</div>
          <p class="play-card-desc">${esc(line)}</p>
        </div>`;

function mainOf(page, play, byId) {
  const moves = movesOf(page, play), sport = SPORTS[page.sport]; let n = 0;
  const steps = page.beats.flatMap((b, k) => b.steps.map(s => `          <li data-b="${k}">${esc(s.say)}</li>`));
  const lines = [['run', 'Run'], ['pass', BALL[page.sport] || 'Pass'], ['shot', SHOT[page.sport] || 'Shot']].filter(([k]) => play.objects.some(o => (o.type === 'dashed-arrow' ? 'run' : o.color === '#22c55e' ? 'shot' : 'pass') === k));
  return `<main>
<section class="pl-top">
  <div class="container">
    <h1>${heading(page.h1)}</h1>
    <p class="pl-when">${esc(page.when)}</p>
    <div class="pl-grid">
      <div>
        <div class="pl-board">
          ${boards(page, play, moves)}
        </div>
        <div class="pl-bar">
          <button type="button" class="btn" id="pl-play">Play</button>
          <button type="button" class="btn btn-ghost" id="pl-step">Step</button>
          <p class="pl-lines">${lines.map(([k, w]) => `<span class="${k}">${w}</span>`).join('')}</p>
        </div>
      </div>
      <div class="pl-side">
        <h2>Step by Step</h2>
        <ol class="pl-steps">
${steps.join('\n')}
        </ol>
        <p class="pl-key">${esc(page.key)}</p>
        <div class="pl-open">
          <a href="/app?play=${page.id}" class="btn btn-primary btn-lg pl-go" onclick="gtag('event', 'play_page_open', { play_id: '${page.id}' })">Open this play in CourtDraw</a>
          <p>Free, no account needed</p>
        </div>
      </div>
    </div>
    <script type="application/json" id="pl-moves">${JSON.stringify(moves)}</script>
  </div>
</section>

<section class="pl-more">
  <div class="container">
    <div>
      <h2>Coaching Points</h2>
      <ul>
${page.points.map(s => `        <li>${esc(s)}</li>`).join('\n')}
      </ul>
    </div>
    <div>
      <h2>Common Mistakes</h2>
${page.mistakes.map(m => `      <p><strong>${esc(m.wrong)}</strong> ${esc(m.fix)}</p>`).join('\n')}
    </div>
    <div>
      <h2>Easier and Harder</h2>
      <p><strong>Easier:</strong> ${esc(page.easier)}</p>
      <p><strong>Harder:</strong> ${esc(page.harder)}</p>
    </div>
  </div>
</section>

<section class="pl-next">
  <div class="container">
    <h2>More ${esc(sport)} Plays</h2>
    <div class="plays-grid">
${page.related.map(id => { const other = PLAY_PAGES.find(p => p.id === id), p = byId(id); return card(pageOf(id) || `/play/${id}`, p, other ? other.name : p.name, other ? other.when : p.description, `r${++n}`); }).join('\n')}
    </div>
    <p class="pl-links"><a href="/${page.sport}-tactics-board/">${esc(sport)} tactics board</a> · <a href="/plays/">All plays, step by step</a></p>
  </div>
</section>
</main>`;
}

const LIST = {
  title: 'Coaching Plays, Explained Step by Step | CourtDraw', h1: 'Coaching Plays, Step by Step',
  description: 'Watch a play move, read what every player does, and take the coaching points to your next session. Basketball, football, hockey, rugby, tennis and more.',
  line: 'Pick a play, watch it move and read what every player does. Then open it on the board, free and without an account.',
};
const sportsOf = () => Object.keys(SPORTS).filter(s => PLAY_PAGES.some(p => p.sport === s));
const listMain = byId => `<main>
<section class="pl-top">
  <div class="container">
    <h1>${LIST.h1}</h1>
    <p class="pl-when">${LIST.line}</p>
    <p class="pl-pick"><label for="pl-sport">Sport</label> <select id="pl-sport"><option value="">All sports (${PLAY_PAGES.length})</option>${sportsOf().map(s => `<option value="${s}">${SPORTS[s]} (${PLAY_PAGES.filter(p => p.sport === s).length})</option>`).join('')}</select></p>
    <script>(function () {
      var pick = document.getElementById('pl-sport'); pick.parentNode.classList.add('ready');
      function show() { [].forEach.call(document.querySelectorAll('.play-card[data-sport]'), function (c) { c.hidden = !!pick.value && c.getAttribute('data-sport') !== pick.value; }); }
      pick.addEventListener('change', show); addEventListener('pageshow', show);
    })();</script>
    <div class="plays-grid pl-next" style="padding:12px 0 0;">
${sportsOf().flatMap(s => PLAY_PAGES.filter(p => p.sport === s)).map((p, i) => card(addressOf(p), byId(p.id), p.name, p.when, `l${i + 1}`, p.sport)).join('\n')}
    </div>
    <p class="pl-links">More plays to open and draw on: <a href="/community">Community Library</a> · <a href="/sports/">All sports</a></p>
  </div>
</section>
</main>`;

// A share picture has the drawing in its name: a changed play asks for a new one.
export const pictureOf = (page, play) => `assets/plays/share/${page.slug}-${crypto.createHash('sha1').update(pictureHtml(page, play)).digest('hex').slice(0, 8)}.jpg`;
const pictureHtml = (page, play) => { const looks = looksOf(play, movesOf(page, play)); return `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;display:grid;grid-template-columns:1fr 660px;background:#0a1628;color:#fff;font-family:'Plus Jakarta Sans',Inter,Arial,sans-serif}
.w{padding:56px 20px 48px 56px;display:flex;flex-direction:column}.s{color:#60a5fa;font-size:27px;font-weight:700}h1{font-size:${page.name.length > 22 ? 48 : 60}px;line-height:1.1;letter-spacing:-.02em;margin:14px 0 18px}p{font-size:27px;color:#cbd5e1;line-height:1.4}.f{margin-top:auto;font-size:29px;font-weight:800}
svg{width:660px;height:630px;display:block}</style><div class="w"><div class="s">${esc(SPORTS[page.sport])}</div><h1>${esc(page.name)}</h1><p>Watch it move, step by step</p><div class="f">CourtDraw</div></div>${closeSvg(play, { show: page.show, size: looks.lying, order: looks.order })}`; };

export function playPages(root, frame) {
  const plays = createRequire(path.join(root, 'x.js'))('./tactics-library.js'), byId = id => plays.find(p => p.id === id);
  const put = (text, re, to) => { if (!re.test(text)) throw new Error(`play-pages: ${re} is not there`); return text.replace(re, typeof to === 'function' ? to : () => to); };
  const build = ({ title, description, address, crumbs, main, picture, motion }) => {
    let h = put(frame, /<main>[\s\S]*<\/main>/, main);
    h = put(h, /<title>[^<]*</, `<title>${esc(title)}<`);
    for (const [name, value] of [['name="description', description], ['og:title', title], ['twitter:title', title], ['og:description', description], ['twitter:description', description], ['og:url', SITE + address]])
      h = put(h, new RegExp(`(${name}" content=")[^"]*`), (_, a) => a + esc(value));
    h = put(h, /(rel="canonical" href=")[^"]*/, (_, a) => a + SITE + address);
    if (picture) for (const name of ['og:image', 'twitter:image']) h = put(h, new RegExp(`(${name}" content=")[^"]*`), (_, a) => `${a}${SITE}/${picture}`);
    const list = crumbs.map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + at }));
    h = put(h, /(ld\+json">)[\s\S]*?(<\/script>)/, (_, a, z) => a + JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list }, null, 2).replace(/</g, '\\u003c') + z);
    h = put(h, /(<ol class="bc-list">)[\s\S]*?(\n *<\/ol>)/, (_, a, z) => a + crumbs.map(([name, at], i) => `\n        <li>${i < crumbs.length - 1 ? `<a href="${at}">${esc(name)}</a>` : esc(name)}</li>`).join('') + z);
    h = put(h, /href="[^"]*" class="btn btn-primary" style/, 'href="/app" class="btn btn-primary" style');
    if (motion) h = put(h, /\n<\/body>/, '\n<script src="/src/play-motion.js" defer></script>\n</body>');
    return put(h, /( *<\/style>)/, (_, a) => STYLE + a);
  };
  const home = ['Home', '/'], top = ['Plays', '/plays/'];
  const out = PLAY_PAGES.map(p => [`plays/${p.sport}/${p.slug}/index.html`, build({ title: p.title, description: p.description, address: addressOf(p), crumbs: [home, top, [p.name, addressOf(p)]],
    main: mainOf(p, byId(p.id), byId), picture: pictureOf(p, byId(p.id)), motion: true })]);
  out.push(['plays/index.html', build({ title: LIST.title, description: LIST.description, address: '/plays/', crumbs: [home, top], main: listMain(byId) })]);

  const map = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').replace(/\n {2}<!-- plays:[\s\S]*?<!-- \/plays -->/, '');
  const entry = (at, much) => `\n  <url>\n    <loc>${SITE}${at}</loc>\n    <lastmod>${UPDATED}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${much}</priority>\n  </url>`;
  out.push(['sitemap.xml', map.replace(/\n<\/urlset>/, `\n  <!-- plays: scripts/play-pages.mjs -->${entry('/plays/', '0.8')}${PLAY_PAGES.map(p => entry(addressOf(p), '0.8')).join('')}\n  <!-- /plays -->\n</urlset>`)]);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--pictures')) {
  const plays = require('../tactics-library.js'), dir = path.join(ROOT, 'assets/plays/share'), browser = await require('playwright').chromium.launch(), tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  fs.mkdirSync(dir, { recursive: true });
  const want = new Set();
  for (const p of PLAY_PAGES) {
    const play = plays.find(x => x.id === p.id), file = pictureOf(p, play); want.add(path.basename(file));
    await tab.setContent(pictureHtml(p, play)); await tab.screenshot({ path: path.join(ROOT, file), type: 'jpeg', quality: 86 });
  }
  for (const f of fs.readdirSync(dir)) if (!want.has(f)) fs.unlinkSync(path.join(dir, f));
  await browser.close(); console.log(`${want.size} pictures`);
}
