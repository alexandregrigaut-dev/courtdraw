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
const { UPDATED, SPORTS, HANDS_OFF, PLAY_PAGES, FREE_MOVES, addressOf, pageOf } = require('./play-pages-data.js');
const { SYSTEMS } = require('./volleyball-rotation.js');
const { closeSvg, uprightSvg, tokenToSvg, esc } = require('../netlify/functions/_play-render.js');
const SITE = 'https://courtdraw.app';
// The others keep their drawing, their steps and all their words, and move in the app
// for who has Pro. What moves stands in their page too: the app takes it from there.
const moves4all = page => FREE_MOVES.includes(page.id);
// What the lines are called: a serve is not a pass.
const BALL = { ...Object.fromEntries(HANDS_OFF.map(s => [s, 'Ball'])), badminton: 'Shuttle' }, SHOT = { volleyball: 'Attack', badminton: 'Smash' }, RUN = { 'water-polo': 'Swim' };

// ── The movement ──
// What moves in every beat, as points on the board: the players, and the ball,
// which goes along the passes and the shots and rides with whoever has it.
// Nobody may carry the ball here: it waits where the player meets it.
export function movesOf(page, play) {
  const at = play.tokens.map(t => [Math.round(t.pct[0] * 1e6) / 1e3, Math.round(t.pct[1] * 6e5) / 1e3]), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const who = (p, places = at) => { let best = -1; places.forEach((a, i) => { if (far(a, p) <= 45 && (best < 0 || far(a, p) < far(places[best], p))) best = i; }); return best; };
  const long = pts => pts.slice(1).reduce((n, p, i) => n + far(pts[i], p), 0), isBall = o => o.type === 'arrow';
  const cut = key => { const i = parseInt(key, 10), o = play.objects[i], part = String(key).slice(-1); return { i, ball: isBall(o), shot: o.color === '#22c55e', points: part === 'a' ? o.points.slice(0, 2) : part === 'b' ? o.points.slice(1) : o.points }; };
  const beats = page.beats.map(b => ({ soon: !!b.soon, moves: b.steps.flatMap(s => s.do.map(cut)) }));

  // Who has the ball before the first pass: walk there, and see who that is.
  const early = at.map(a => [...a]); let holder = -1, first = null;
  for (const b of beats) {
    const pass = b.moves.find(m => m.ball); if (pass) { first = pass.points[0]; holder = who(first, early); break; }
    for (const m of b.moves) early[who(m.points[0], early)] = m.points.at(-1);
  }
  if (holder < 0) holder = page.holds;
  const carried = !HANDS_OFF.includes(page.sport), waits = !carried && first && far(first, at[holder]) > 6;
  let ball = [...(waits ? first : at[holder])]; const start = [...ball];
  const out = beats.map(b => {
    const run = b.moves.filter(m => !m.ball).map(m => { const t = who(m.points[0]); return [t, [[...at[t]], ...m.points.slice(1)]]; });
    const pass = b.moves.find(m => m.ball), ride = carried && run.find(([t]) => t === holder), beat = { ms: 0, run, lines: [...new Set(b.moves.map(m => m.i))] };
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
  return { ball: start, beside: page.beside || [22, 22], ...(page.larger && { larger: page.larger }), beats: out };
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
  const more = moves.larger || 1;
  return { lying: size(1.2 * more), picture: size(more), upright: size(UPRIGHT * more), order: play.tokens.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b) };
}

// ── The page ──
// 5-on-4 and 2-3 stay on one line, and stay the characters people search for.
export const heading = text => esc(text).replace(/\d-(?:on-)?\d(?:-\d)*/g, n => `<span style="white-space:nowrap">${n}</span>`);
const STYLE = `    /* the pages of single plays: scripts/play-pages.mjs */
    .breadcrumb nav { position: static; background: none; border: 0; backdrop-filter: none; }
    .pl-top { padding: 32px 0 56px; }
    .pl-top h1 { font-size: clamp(1.6rem, 4vw, 2.6rem); font-weight: 800; line-height: 1.15; letter-spacing: -0.03em; margin-bottom: 10px; }
    .pl-when { color: #cbd5e1; font-size: 1.05rem; line-height: 1.55; max-width: 720px; margin-bottom: 20px; }
    .pl-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 40px; align-items: start; }
    .pl-board { border-radius: 14px; overflow: hidden; border: 1px solid var(--border2); }
    .pl-board svg { width: 100%; height: auto; max-height: 58vh; }
    .pl-board .upright { display: none; }
    .pl-board [data-ball] { visibility: hidden; }
    .pl-board:is(.ready, .still) [data-ball] { visibility: visible; }
    .pl-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
    .pl-bar button { min-height: 46px; padding: 10px 18px; font-size: 0.95rem; justify-content: center; visibility: hidden; }
    .pl-bar.ready button { visibility: visible; }
    #pl-play { min-width: 128px; background: var(--bg3); color: var(--text); border: 1.5px solid var(--border2); }
    #pl-step { padding: 10px 18px; }
    #pl-watch { min-height: 46px; padding: 10px 18px; font-size: 0.95rem; justify-content: center; background: var(--bg3); color: var(--text); border: 1.5px solid var(--border2); }
    .pl-pro { padding: 0 8px; border-radius: 8px; background: #fff; color: #1e3a8a; font-size: 11px; line-height: 20px; }
    @media (max-width: 360px) { #pl-watch { gap: 6px; padding: 10px 6px; font-size: 0.8rem; } }
    .pl-train { margin-top: 4px; }
    .pl-train a { display: inline-flex; align-items: center; min-height: 44px; color: #93c5fd; font-size: 0.95rem; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
    .pl-free { display: flex; flex-wrap: wrap; align-items: center; gap: 0 14px; margin-top: 4px; color: var(--muted); font-size: 0.9rem; }
    .pl-free a { display: inline-flex; align-items: center; gap: 0.28em; min-height: 44px; color: #93c5fd; text-decoration: underline; text-underline-offset: 3px; }
    .pl-moves { display: inline-block; margin-left: 8px; padding: 0 8px; border-radius: 10px; background: #14532d; color: #dcfce7; font-size: 0.75rem; font-weight: 700; line-height: 20px; }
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
    .pl-list { scroll-margin-top: 126px; }
    .play-card-board img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .pl-sport { display: block; color: #93c5fd; font-size: 0.8rem; font-weight: 700; }
    .play-card[hidden] { display: none; }
    .pl-pick { visibility: hidden; margin: 0 0 8px; color: var(--muted); font-size: 0.95rem; }
    .pl-pick.ready { visibility: visible; position: sticky; top: 64px; z-index: 5; margin: 0 -8px 8px; padding: 8px; background: var(--bg); border-radius: 0 0 10px 10px; }
    .pl-pick select { min-height: 46px; margin-left: 8px; padding: 8px 12px; font-family: inherit; font-size: 16px; font-weight: 600; color: var(--text); background: var(--bg3); border: 1.5px solid var(--border2); border-radius: 10px; }
    .pl-links { margin-top: 24px; color: var(--muted); line-height: 2; }
    .pl-links a { color: #93c5fd; text-decoration: underline; text-underline-offset: 3px; }
    @media (max-width: 900px) { .pl-grid, .pl-more .container { grid-template-columns: minmax(0, 1fr); gap: 28px; } }
    @media (max-width: 600px) {
      /* The picture, its buttons and the running step on the first screen, as often as they can be. */
      .breadcrumb { padding: 5px 0; } .pl-top { padding: 10px 0 40px; } .pl-more, .pl-next { padding: 40px 0; }
      .pl-top h1 { font-size: 1.35rem; margin-bottom: 4px; } .pl-when { font-size: 0.95rem; line-height: 1.4; margin-bottom: 10px; }
      .pl-grid { gap: 14px; } .pl-bar { margin-top: 8px; } .pl-side h2 { font-size: 1rem; margin-bottom: 4px; } .pl-steps { gap: 0; }
      .pl-open .btn { width: 100%; padding-left: 12px; padding-right: 12px; font-size: 1rem; }
      .pl-list .play-card { display: grid; grid-template-columns: 116px minmax(0, 1fr); grid-template-rows: auto 1fr; gap: 4px 14px; padding: 12px; }
      .pl-list .play-card[hidden] { display: none; }
      .pl-list .play-card-board { grid-row: 1 / 3; align-self: start; margin: 0; border-radius: 10px; }
      .pl-list .play-card-name { margin: 0; line-height: 1.3; } .pl-list .play-card-desc { font-size: 0.85rem; line-height: 1.45; }
      .plays-grid.pl-list { gap: 10px; }
    }
    @media (max-width: 600px) and (orientation: portrait) {
      .pl-board .lying { display: none; } .pl-board .upright { display: block; max-height: min(58vh, max(100vh - 380px, var(--least))); }
    }
    @media (prefers-reduced-motion: reduce) { .pl-steps li { transition: none; } }
`;

// Every player and every line in a group of its own, so that the page can move them.
// The ball lies under the players: on its way it never hides a label.
const wrap = (kind, i, svg) => `<g data-${kind === 'player' ? 't' : 'a'}="${i}">${svg}</g>`;
export function boards(page, play, moves) {
  const title = `${page.name}, ${play.sport} diagram`, looks = looksOf(play, moves), ball = (turned, size) => `<g data-ball="" data-size="${size}" transform="translate(${(moves.ball[0] + moves.beside[0] * size).toFixed(1)} ${(moves.ball[1] + moves.beside[1] * size).toFixed(1)})">${tokenToSvg({ team: 'ball', pct: [0, 0] }, play.courtId, turned, size)}</g>`;
  const lying = closeSvg(play, { title, show: page.show, size: looks.lying, order: looks.order, wrap }).replace('<g data-t=', `${ball(0, looks.lying)}<g data-t=`);
  const upright = uprightSvg(play, { title, show: page.upright || page.show, size: looks.upright, order: looks.order, wrap }).replace('<g data-t=', `${ball(1, looks.upright)}<g data-t=`);
  // How far the court goes beyond the part that is shown: the window of the app
  // fills its room with it, unless the other half would only stand empty (`tight`).
  const room = (svg, all) => svg.replace(/ viewBox="[^"]*"/, v => `${v} data-room="${(page.tight ? svg : all).match(/viewBox="([^"]*)/)[1]}"`);
  // As low as the labels allow, so that the buttons are on the first screen of a phone.
  const least = 10.7 / looks.upright / Math.min(...[...upright.matchAll(/data-t=[\s\S]*?font-size="([\d.]+)"/g)].map(m => Number(m[1]))) * upright.match(/viewBox="([^"]*)/)[1].split(' ')[3];
  return [room(lying, closeSvg(play)), room(upright.replace(' style="', ` style="--least:${Math.ceil(least)}px;`), uprightSvg(play, { size: looks.upright }))].join('\n          ');
}
// The picture on a card is a file of its own: a browser loads it when the card comes near.
const cardFile = id => `assets/plays/cards/${id}.svg`;
const cardSvg = (play, page) => closeSvg(play, { title: `${play.name}, ${play.sport}`, show: page && page.show }).replace('<svg class="lying"', '<svg width="1000" height="600"');
const card = (href, play, name, line, sport, free, day) => `        <div class="play-card"${sport ? ` data-sport="${sport}"` : ''}>
          <a href="${href}" class="play-card-board" tabindex="-1" aria-hidden="true"><img src="/${cardFile(play.id)}" alt="" width="1000" height="600" loading="lazy" decoding="async"></a>
          <div class="play-card-name"><a href="${href}">${heading(name)}</a>${sport ? `<span class="pl-sport">${esc(SPORTS[sport])}${free ? '<b class="pl-moves">Moves free</b>' : ''}${day ? `<b class="pl-moves pl-new" data-day="${day}">New</b>` : ''}</span>` : ''}</div>
          <p class="play-card-desc">${esc(line)}</p>
        </div>`;

// ── The six rotations of the 5-1, the 6-2 and the 4-2 ──
// The places are in volleyball-rotation.js. Front row blue, back row white, libero
// yellow: also in the share picture, so the colours stand in the drawing itself.
const ROW = { front: ['#2563eb', '#fff', '#fff'], back: ['#fff', '#60a5fa', '#1e3a8a'], libero: ['#facc15', '#fff', '#1f2937'], out: ['#64748b', '#cbd5e1', '#fff'] };
// Only on this page.
const ROTATION_STYLE = `
    .pl-rot .pl-board svg { max-height: 62vh; }
    .rot-key { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 10px; color: var(--muted); font-size: 0.85rem; }
    .rot-key span::before { content: ''; display: inline-block; width: 14px; height: 14px; margin-right: 6px; vertical-align: -2px; border-radius: 50%; border: 2px solid #fff; background: #2563eb; }
    .rot-key .back::before { background: #fff; border-color: #60a5fa; }
    .rot-key .libero::before { background: #facc15; }
    .rot-say { min-height: 4.7em; margin: 14px 0 0; color: #fff; line-height: 1.55; }
    .rot-bar { display: none; gap: 8px; margin-top: 8px; }
    .pl-rot.ready .rot-bar { display: grid; }
    .rot-two { grid-template-columns: 1fr 1fr; } .rot-six { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 5px; }
    .rot-bar button, .rot-bar + #rot-run { min-height: 46px; padding: 8px 4px; font: inherit; font-size: 0.95rem; font-weight: 700; color: var(--text); background: var(--bg3); border: 1.5px solid var(--border2); border-radius: 10px; cursor: pointer; }
    .rot-bar button[aria-pressed="true"] { background: #2563eb; border-color: #93c5fd; color: #fff; }
    #rot-run { display: none; width: 100%; margin-top: 8px; }
    .pl-rot.ready #rot-run { display: block; }
    .rot-all { padding: 48px 0 56px; }
    .rot-all h2 { font-size: 1.3rem; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 12px; }
    .rot-all p { max-width: 760px; color: #cbd5e1; line-height: 1.6; margin-bottom: 12px; }
    .rot-pictures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin: 16px 0 0; }
    .rot-pictures figure { margin: 0; }
    .rot-pictures svg { display: block; width: 100%; height: auto; border-radius: 12px; border: 1px solid var(--border2); }
    .rot-pictures figcaption { margin-top: 8px; color: #cbd5e1; font-size: 0.9rem; line-height: 1.5; }
    @media (max-width: 760px) { .rot-pictures { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; } }
    @media (max-width: 440px) { .rot-pictures { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 340px) { .pl-rot .container { padding-left: 14px; padding-right: 14px; } }`;
const ROW_STYLE = Object.entries(ROW).map(([k, [fill, ring, text]]) => `.rot [data-t].${k} circle{fill:${fill};stroke:${ring}}.rot [data-t].${k} text{fill:${text}}`).join('') + '.rot .out{opacity:.75}.rot [data-a]{visibility:hidden}.rot [data-a].on{visibility:visible}';
function rotationSvg({ labels: LABELS, rotations: ROTATIONS }, r, view, { title, own, live }) {
  const it = ROTATIONS[r], line = points => ({ type: 'dashed-arrow', color: '#93c5fd', lineWidth: 4, points }), here = LABELS.map((_, i) => i).filter(i => live || it.rows[view][i] !== 'out');
  const play = { courtId: 'volleyball', tokens: here.map(i => ({ team: 'blue', label: LABELS[i], pct: [it[view][i][0] / 1000, it[view][i][1] / 600] })), objects: (live ? ROTATIONS : view === 'receive' ? [it] : []).filter(x => x.run.length > 1).map(x => line(x.run)) };
  const drawn = ROTATIONS.map((_, i) => i).filter(i => ROTATIONS[i].run.length > 1);
  const wrap = (kind, i, svg) => (kind === 'player' ? `<g data-t="${here[i]}" class="${it.rows[view][here[i]]}">${svg}</g>` : `<g data-a="${live ? drawn[i] : i}"${live ? '' : ' class="on"'}>${svg}</g>`);
  // The numbers of the zones, painted on the floor.
  const zones = [[8.65, 8.6], [8.65, 0.65], [5.65, 0.65], [2.65, 0.65], [2.65, 8.6], [5.65, 8.6]].map(([left, net], i) => { const x = 500 + net * 430 / 9, y = 515 - left * 430 / 9; return `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" transform="rotate(-90 ${x.toFixed(0)} ${y.toFixed(0)})" text-anchor="middle" font-size="20" font-weight="700" font-family="system-ui" fill="#fff" opacity=".45">${i + 1}</text>`; }).join('');
  return uprightSvg(play, { title, className: 'rot', show: [468, 992, 64, 590], size: 1.2, order: here.map((_, i) => i), wrap }).replace(/<g data-/, `${zones}<g data-`).replace(/(\bid="|url\(#)/g, `$1${own}-`);
}
// The 5-1 is one of the two volleyball plays that are free, and the whole page is about the
// rotations. The pages of the 6-2 and the 4-2 have the same view on top, and under it their
// play, step by step, like every other page: the app takes that one from there, so what is
// on top has names of its own there.
const OWN = { board: 'pl-board', steps: 'pl-steps', go: 'pl-go' }, GUEST = { board: 'rot-board', steps: 'rot-steps', go: 'rot-go' };
const GUEST_STYLE = `
    .rot-board { border-radius: 14px; overflow: hidden; border: 1px solid var(--border2); } .rot-board svg { width: 100%; height: auto; max-height: 62vh; }
${STYLE.split('\n').filter(l => /^ {4}\.pl-steps/.test(l)).join('\n').replaceAll('.pl-steps', '.rot-steps')}
    .rot-table { width: 100%; max-width: 620px; margin: 16px 0 32px; border-collapse: collapse; color: #cbd5e1; font-size: 0.875rem; text-align: center; }
    .rot-table th, .rot-table td { padding: 8px 2px; border-bottom: 1px solid var(--border); } .rot-table th { color: var(--text); font-weight: 700; } .rot-table .sets { color: #93c5fd; font-weight: 800; }
    .rot-play { padding: 48px 0 56px; border-top: 1px solid var(--border); } .rot-play h2 { font-size: 1.3rem; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 12px; } .rot-play .pl-side h2 { font-size: 1.1rem; }
    @media (max-width: 600px) and (orientation: portrait) { .rot-play .pl-board .upright { max-height: max(58vh, var(--least)); } }`;
function rotationMain(page, play, byId) {
  const name = page.rotation, { labels: LABELS, rotations: ROTATIONS, first } = SYSTEMS[name], free = moves4all(page), c = free ? OWN : GUEST, runs = ROTATIONS.every(x => x.run.length > 1);
  const list = ROTATIONS.map((x, i) => `          <li${i ? '' : ' class="now"'}><span><strong>Rotation ${i + 1}.</strong> ${esc(x.text)}</span></li>`).join('\n');
  const table = () => `    <h2>Who Is in Which Zone</h2>
    <table class="rot-table"><thead><tr><th scope="col" aria-label="Rotation">R</th>${[1, 2, 3, 4, 5, 6].map(z => `<th scope="col" aria-label="Zone ${z}">${z}</th>`).join('')}<th scope="col">Sets</th></tr></thead><tbody>
${ROTATIONS.map((x, i) => `      <tr><th scope="row">${i + 1}</th>${first.map((_, z) => first[(z + i) % 6]).map(l => `<td${l === LABELS[x.setter] ? ' class="sets"' : ''}>${l}</td>`).join('')}<td class="sets">${LABELS[x.setter]}</td></tr>`).join('\n')}
    </tbody></table>
`;
  return `<main>
<section class="pl-top pl-rot">
  <div class="container">
    <h1>${heading(page.h1)}</h1>
    <p class="pl-when">${esc(page.when)}</p>
    <div class="pl-grid">
      <div>
        <div class="${c.board}">
          <style>${ROW_STYLE}${ROTATION_STYLE}${free ? '' : GUEST_STYLE}
          </style>
          ${rotationSvg(SYSTEMS[name], 0, 'order', { title: `Volleyball court with the six places of a ${name} rotation`, own: 'b', live: true })}
        </div>
        <p class="rot-key"><span>Front row</span><span class="back">Back row</span>${LABELS.includes('L') ? '<span class="libero">Libero</span>' : ''}</p>
        <div class="rot-bar rot-two" role="group" aria-label="What to show">
          <button type="button" data-view="order" aria-pressed="true">Rotation order</button>
          <button type="button" data-view="receive" aria-pressed="false">Serve receive</button>
        </div>
        <div class="rot-bar rot-six" role="group" aria-label="Rotation">
          ${ROTATIONS.map((_, i) => `<button type="button" data-r="${i + 1}" aria-label="Rotation ${i + 1}" aria-pressed="${!i}">${i + 1}</button>`).join('')}
        </div>
        <div class="rot-bar rot-two">
          <button type="button" id="rot-back">← Back</button>
          <button type="button" id="rot-next">Next →</button>
        </div>
        <button type="button" id="rot-run" style="display:none">${runs ? 'Setter to the net' : 'Setter to the middle'}</button>
        <p class="rot-say" id="rot-say" aria-live="polite">${esc(ROTATIONS[0].say.order)}</p>
      </div>
      <div class="pl-side">
        <h2>The Six Rotations</h2>
        <ol class="${c.steps}">
${list}
        </ol>
        <p class="pl-key">${esc(free ? page.key : page.letters)}</p>
        <div class="pl-open">
          <a href="/app?play=${page.id}" class="btn btn-primary btn-lg ${c.go}" onclick="gtag('event', 'play_page_open', { play_id: '${page.id}' })">Open Rotation 1 on the board</a>
          <p>Free, no account needed</p>
          ${free ? intoTraining(page.id) : ''}
        </div>
      </div>
    </div>
    <script type="application/json" id="pl-rotation">${JSON.stringify({ ...(!free && { id: page.id, name, ...(!runs && { to: 'Setter to the middle' }) }), labels: LABELS, rotations: ROTATIONS.map(({ order, receive, rows, run, say, setter }) => ({ order, receive, rows, run, say, setter })) })}</script>
  </div>
</section>
${free ? '' : `
<section class="rot-play" id="step-by-step">
  <div class="container">
    <h2>${esc(page.play)}</h2>
${gridOf(page, play)}
  </div>
</section>
`}
<section class="rot-all" style="background:var(--bg2);border-top:1px solid var(--border);">
  <div class="container">
${free ? '' : table()}    <h2>${free ? 'The Overlap Rule' : 'What the Rules Say'}</h2>
${page.rule.map(s => `    <p>${esc(s)}</p>`).join('\n')}
    <h2 style="margin-top:32px;">All Six Rotations in Serve Receive</h2>
    <div class="rot-pictures">
${ROTATIONS.map((x, i) => `      <figure>${rotationSvg(SYSTEMS[name], i, 'receive', { title: `Rotation ${i + 1} of the ${name} in serve receive`, own: `f${i + 1}` })}<figcaption><strong>Rotation ${i + 1}.</strong> ${esc(x.say.receive.replace(/^Rotation \d: /, '').replace(/^(.*?\.).*$/, '$1'))}</figcaption></figure>`).join('\n')}
    </div>
  </div>
</section>

${moreOf(page)}

${nextOf(page, byId)}
</main>`;
}

const moreOf = page => `<section class="pl-more">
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
</section>`;
// A play that answers another one (pair) stands first on its page, and the other one on this.
export const relatedOf = (page, pages = PLAY_PAGES) => [...new Set([...(page.pair ? [page.pair] : []), ...pages.filter(p => p.pair === page.id).map(p => p.id), ...page.related])].slice(0, page.related.length);
const nextOf = (page, byId) => `<section class="pl-next">
  <div class="container">
    <h2>${page.related.length > 1 ? `More ${esc(SPORTS[page.sport])} Plays` : `Another ${esc(SPORTS[page.sport])} Play`}</h2>
    <div class="plays-grid">
${relatedOf(page).map(id => { const other = PLAY_PAGES.find(p => p.id === id), p = byId(id); return card(pageOf(id) || `/play/${id}`, p, other ? other.name : p.name, other ? other.when : p.description); }).join('\n')}
    </div>
    <p class="pl-links"><a href="/${page.sport}-tactics-board/">${esc(SPORTS[page.sport])} tactics board</a> · <a href="/plays/">All plays, step by step</a></p>
  </div>
</section>`;

// Into a training: the builder opens with this play in it. The sport comes from the play.
const intoTraining = id => `<p class="pl-train"><a href="/app?training=1&add=${id}" onclick="gtag('event', 'button_use', { button: 'play_to_training', play_id: '${id}' })">Put this play into a training, free</a></p>`;
// The drawing, the steps and the button.
function gridOf(page, play) {
  const moves = movesOf(page, play);
  const steps = page.beats.flatMap((b, k) => b.steps.map(s => `          <li data-b="${k}">${esc(s.say)}</li>`));
  const lines = [['run', RUN[page.sport] || 'Run'], ['pass', BALL[page.sport] || 'Pass'], ['shot', SHOT[page.sport] || 'Shot']].filter(([k]) => play.objects.some(o => (o.type === 'dashed-arrow' ? 'run' : o.color === '#22c55e' ? 'shot' : 'pass') === k));
  return `    <div class="pl-grid">
      <div>
        <div class="pl-board${moves4all(page) ? `" data-play="${page.id}` : ' still'}">
          ${boards(page, play, moves)}
        </div>
        <div class="pl-bar">
          ${moves4all(page) ? `<button type="button" class="btn" id="pl-play">Play</button>
          <button type="button" class="btn btn-ghost" id="pl-step">Step</button>` : `<a class="btn" id="pl-watch" href="/app?play=${page.id}&watch=1" aria-label="Watch it move in CourtDraw, part of Pro"><span>Watch it move in CourtDraw</span><b class="pl-pro">Pro</b></a>`}
          <p class="pl-lines">${lines.map(([k, w]) => `<span class="${k}">${w}</span>`).join('')}</p>
        </div>
        ${intoTraining(page.id)}${moves4all(page) ? '' : `
        <p class="pl-free">Free to watch: ${PLAY_PAGES.filter(p => p.sport === page.sport && moves4all(p)).map(p => `<a href="${addressOf(p)}">${heading(p.name)}</a>`).join(' ')}</p>`}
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
    <script type="application/json" id="pl-moves">${JSON.stringify(moves)}</script>`;
}
function mainOf(page, play, byId) {
  if (page.rotation) return rotationMain(page, play, byId);
  return `<main>
<section class="pl-top">
  <div class="container">
    <h1>${heading(page.h1)}</h1>
    <p class="pl-when">${esc(page.when)}</p>
${gridOf(page, play)}
  </div>
</section>

${moreOf(page)}

${nextOf(page, byId)}
</main>`;
}

const LIST = {
  title: 'Coaching Plays, Explained Step by Step | CourtDraw', h1: 'Coaching Plays, Step by Step',
  description: 'Ready-made plays for every sport, at least five in each: basketball, football, hockey, tennis and more. 2 plays in each of 14 sports move, step by step.',
  line: 'Ready-made plays for every sport, at least five in each. Pick a play and read what every player does, then open it on the board, free and without an account. 2 plays in each of 14 sports move for free, with Pro all 66 plays move.',
};
// The newest plays stand over the list too, with their day; "New" is on a play for 14 days. The page
// is written once a week: what has grown old since then, it takes away by itself.
const NEW_FOR = 14, listCard = (p, byId, newest) => card(addressOf(p), byId(p.id), p.name, p.when, p.sport, moves4all(p), p.since && Date.parse(newest) - Date.parse(p.since) < NEW_FOR * 864e5 ? p.since : null);
const newest = () => PLAY_PAGES.map(p => p.since).filter(Boolean).sort().at(-1);
const freshOf = (byId, day) => !day ? '' : `    <div class="pl-fresh" data-day="${day}">
      <style>.pl-new { background: #fbbf24; color: #1c1917; } .pl-fresh { margin-bottom: 24px; } .pl-fresh[hidden] { display: none; } .pl-fresh > .pl-fresh-top { align-items: baseline; gap: 12px; } .pl-fresh h2 { margin: 12px 0 0; } .pl-fresh time { color: var(--muted); font-size: 0.95rem; font-weight: 400; white-space: nowrap; } .pl-fresh > div { display: flex; gap: 16px; overflow-x: auto; padding-bottom: 10px; } .pl-fresh .play-card { flex: 0 0 min(260px, 78%); }
        @media (max-width: 600px) { .pl-fresh .play-card:not([hidden]) { flex-basis: 88%; display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 4px 12px; padding: 12px; } .pl-fresh .play-card-board { align-self: start; margin: 0; border-radius: 10px; } .pl-fresh .play-card-name { margin: 0; line-height: 1.3; } .pl-fresh .play-card-desc { display: none; } .pl-fresh h2 { font-size: 1.2rem; } .pl-fresh time { font-size: 0.85rem; } }</style>
      <div class="pl-fresh-top"><h2>New this week</h2><time datetime="${day}">${new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time></div>
      <div>
${PLAY_PAGES.filter(p => p.since === day).map(p => listCard(p, byId, day)).join('\n')}
      </div>
    </div>
`;
const sportsOf = () => Object.keys(SPORTS).filter(s => PLAY_PAGES.some(p => p.sport === s));
const listMain = byId => `<main>
<section class="pl-top">
  <div class="container">
    <h1>${LIST.h1}</h1>
    <p class="pl-when">${LIST.line}</p>
    <p class="pl-links" style="margin-top:0">Quiz: <a style="display:inline-block;padding:12px 0" href="/what-would-you-play/">What would you play?</a></p>
${freshOf(byId, newest())}    <p class="pl-pick"><label for="pl-sport">Sport</label> <select id="pl-sport"><option value="">All sports (${PLAY_PAGES.length})</option>${sportsOf().map(s => `<option value="${s}">${SPORTS[s]} (${PLAY_PAGES.filter(p => p.sport === s).length})</option>`).join('')}</select></p>
    <script>(function () {
      var pick = document.getElementById('pl-sport'); pick.parentNode.classList.add('ready');
      function show() { [].forEach.call(document.querySelectorAll('.play-card[data-sport]'), function (c) { c.hidden = !!pick.value && c.getAttribute('data-sport') !== pick.value; });
        var row = document.querySelector('.pl-fresh'), ask = document.querySelector('main a[href^="mailto:"]'); if (row) row.hidden = !row.querySelector('.play-card:not([hidden])');
        if (ask) ask.href = 'mailto:hello@courtdraw.app?subject=' + encodeURIComponent('A play is missing' + (pick.value ? ': ' + pick.options[pick.selectedIndex].text.replace(/ \\(\\d+\\)$/, '') : '')); }
      function age(e) { return (Date.now() - Date.parse(e.getAttribute('data-day'))) / 864e5; }
      addEventListener('DOMContentLoaded', function () { [].forEach.call(document.querySelectorAll('[data-day]'), function (e) { if (age(e) >= 14) e.remove(); else if (age(e) >= 7 && e.matches('.pl-fresh')) e.querySelector('h2').textContent = 'New plays'; }); });
      // Somebody who chooses further down begins at the first card of the sport.
      pick.addEventListener('change', function () { var list = document.querySelector('.pl-list'), below = list.getBoundingClientRect().top < pick.getBoundingClientRect().top, bar = pick.closest('.pl-pick').getBoundingClientRect().bottom; show(); if (below) { list.style.scrollMarginTop = bar + 12 + 'px'; list.scrollIntoView({ block: 'start', behavior: 'instant' }); } });
      var asked = location.hash.slice(1); if ([].some.call(pick.options, function (o) { return o.value && o.value === asked; })) pick.value = asked;   // /plays/#football
      addEventListener('pageshow', show);
    })();</script>
    <div class="plays-grid pl-next pl-list" style="padding:12px 0 0;">
${sportsOf().flatMap(s => PLAY_PAGES.filter(p => p.sport === s).sort((a, b) => moves4all(b) - moves4all(a))).map(p => listCard(p, byId, newest())).join('\n')}
    </div>
    <p class="pl-links">More plays to open and draw on: <a href="/community">Community Library</a> · <a href="/sports/">All sports</a></p>
    <p class="pl-links" style="margin-top:12px">Missing a play? <a style="padding:14px 0" href="mailto:hello@courtdraw.app?subject=A%20play%20is%20missing">Tell us.</a></p>
  </div>
</section>
</main>`;

// A share picture has the drawing in its name: a changed play asks for a new one.
export const pictureOf = (page, play) => `assets/plays/share/${page.slug}-${crypto.createHash('sha1').update(pictureHtml(page, play)).digest('hex').slice(0, 8)}.jpg`;
const pictureHtml = (page, play) => { if (page.rotation) return cover(page, `<style>${ROW_STYLE}</style>${rotationSvg(SYSTEMS[page.rotation], 1, 'receive', { title: page.name, own: 's' })}`, 'All six rotations: the order and serve receive'); const looks = looksOf(play, movesOf(page, play)); return cover(page, closeSvg(play, { show: page.show, size: looks.picture, order: looks.order }), moves4all(page) ? 'Watch it move, step by step' : 'Every step explained'); };
const cover = (page, drawing, line) => `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;display:grid;grid-template-columns:1fr 660px;background:#0a1628;color:#fff;font-family:'Plus Jakarta Sans',Inter,Arial,sans-serif}
.w{padding:56px 20px 48px 56px;display:flex;flex-direction:column}.s{color:#60a5fa;font-size:27px;font-weight:700}h1{font-size:${page.name.length > 22 ? 48 : 60}px;line-height:1.1;letter-spacing:-.02em;margin:14px 0 18px}p{font-size:27px;color:#cbd5e1;line-height:1.4}.f{margin-top:auto;font-size:29px;font-weight:800}
svg{width:660px;height:630px;display:block}</style><div class="w"><div class="s">${esc(SPORTS[page.sport])}</div><h1>${esc(page.name)}</h1><p>${line}</p><div class="f">CourtDraw</div></div>${drawing}`;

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
    if (motion) h = put(h, /\n<\/body>/, `\n<script src="/src/${motion}.js" defer></script>\n</body>`);
    return put(h, /( *<\/style>)/, (_, a) => STYLE + a);
  };
  const home = ['Home', '/'], top = ['Plays', '/plays/'];
  const out = PLAY_PAGES.map(p => [`plays/${p.sport}/${p.slug}/index.html`, build({ title: p.title, description: p.description, address: addressOf(p), crumbs: [home, top, [p.name, addressOf(p)]],
    main: mainOf(p, byId(p.id), byId), picture: pictureOf(p, byId(p.id)), motion: p.rotation ? 'rotation' : moves4all(p) && 'play-motion' })]);
  out.push(['plays/index.html', build({ title: LIST.title, description: LIST.description, address: '/plays/', crumbs: [home, top], main: listMain(byId) })]);

  const pictures = new Set(PLAY_PAGES.flatMap(p => [p.id, ...p.related])); for (const id of pictures) out.push([cardFile(id), cardSvg(byId(id), PLAY_PAGES.find(p => p.id === id))]);

  const map = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').replace(/\n {2}<!-- plays:[\s\S]*?<!-- \/plays -->/, '');
  const entry = (at, much, day) => `\n  <url>\n    <loc>${SITE}${at}</loc>\n    <lastmod>${day}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${much}</priority>\n  </url>`;
  out.push(['sitemap.xml', map.replace(/\n<\/urlset>/, `\n  <!-- plays: scripts/play-pages.mjs -->${entry('/plays/', '0.8', newest() || UPDATED)}${PLAY_PAGES.map(p => entry(addressOf(p), '0.8', p.since || UPDATED)).join('')}\n  <!-- /plays -->\n</urlset>`)]);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--pictures')) {
  const plays = require('../tactics-library.js'), dir = path.join(ROOT, 'assets/plays/share'), browser = await require('playwright').chromium.launch(), tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  fs.mkdirSync(dir, { recursive: true });
  const want = new Set();
  for (const p of PLAY_PAGES) {
    const play = plays.find(x => x.id === p.id), file = pictureOf(p, play); want.add(path.basename(file)); if (fs.existsSync(path.join(ROOT, file))) continue;   // the name says what is in it
    await tab.setContent(pictureHtml(p, play)); await tab.screenshot({ path: path.join(ROOT, file), type: 'jpeg', quality: 86 });
  }
  for (const f of fs.readdirSync(dir)) if (!want.has(f)) fs.unlinkSync(path.join(dir, f));
  await browser.close(); console.log(`${want.size} pictures`);
}
