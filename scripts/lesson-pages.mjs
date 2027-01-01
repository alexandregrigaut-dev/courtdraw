// The pages of the lessons, /lessons/<sport>/<lesson>/. A lesson is one file,
// lessons/data/<sport>/<lesson>.json; everything on its page is made from it: the
// drawings, the movement, the film, the class view, the blocks of a Training Session
// and the sheet to print. Styles and buttons: lessons/lesson.css and lessons/lesson.js.
//
//   node scripts/lesson-pages.mjs     checks every lesson and writes its page
//
// A part of a lesson with a drawing:
//   drawing.size      width and height of the picture, in metres; [0, 0] is the top left
//   drawing.court     [x, y, width, height] of the lines; zones: the same, filled
//   drawing.lines     { "of": "volleyball", "at": [x, y] }, a real court with its net, upright,
//                     from its top left corner; also "tennis" and "pickleball". What lies
//                     outside the picture is cut off: that makes half a court.
//   drawing.net       [x1, y1, x2, y2], a net of our own, for a small court. Nobody runs
//                     through a net; the ball goes over it.
//   drawing.cones     [x, y], or [x, y, "cone 1"] with its name; labels: words on the floor
//   drawing.players   name and place. The name is the label, without its number: X1 and
//                     X2 are both "X". Every X is red, everybody else is blue.
//   drawing.ball      who has it; ["A", "C"] when there are two balls
//   steps             text: the whole sentence; say: the short one of the film (or text)
//     moves           one after another; what is in one pair of { } happens together
//       pass          to whom, from whoever has the ball; with two balls
//                     { "A": "B", "C": "D" }, who passes to whom
//       run           who runs where: a point, or several on the way
//       shift         the same, without an arrow
//       arrow: false  no arrow for this pass
//   class             what the children read in the class view (or `words`); what does
//                     not fit there on a phone is refused
//   sheet             two or three sentences for the printed page (or `text`)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FOLLOW_ROW } from './follow-links.mjs';

const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { tokenToSvg, esc } = require('../netlify/functions/_play-render.js');

// The switch. Off: no lesson opens on courtdraw.app, only on a preview of a pull
// request, and search engines are told to stay away.
export const LIVE = false;

// Real courts, in metres: width and length, how far the posts stand outside, and the lines
// as [x1, y1, x2, y2] from the top left corner. The net is in the middle.
const tennis = { W: 10.97, L: 23.77, posts: 0.91, lines: (W, L, n) => [[1.37, 0, 1.37, L], [W - 1.37, 0, W - 1.37, L], [1.37, n - 6.4, W - 1.37, n - 6.4], [1.37, n + 6.4, W - 1.37, n + 6.4], [W / 2, n - 6.4, W / 2, n + 6.4], [W / 2, 0, W / 2, 0.3], [W / 2, L - 0.3, W / 2, L]] };
const COURTS = {
  tennis,
  volleyball: { W: 9, L: 18, posts: 0.5, lines: (W, L, n) => [[0, n - 3, W, n - 3], [0, n + 3, W, n + 3]] },
  pickleball: { W: 6.1, L: 13.41, posts: 0.3, lines: (W, L, n) => [[0, n - 2.13, W, n - 2.13], [0, n + 2.13, W, n + 2.13], [W / 2, 0, W / 2, n - 2.13], [W / 2, n + 2.13, W / 2, L]] },
};
// The rectangle, the lines in it and the net of a drawing, where they stand in the picture.
function courtOf(d) {
  if (!d.lines) return { box: d.court, lines: [], net: d.net };
  const c = COURTS[d.lines.of], [x, y] = d.lines.at; if (!c) throw new Error(`no lines for ${d.lines.of}`);
  const n = c.L / 2;
  return { box: [x, y, c.W, c.L], lines: c.lines(c.W, c.L, n).map(([a, b, e, f]) => [x + a, y + b, x + e, y + f]), net: [x - c.posts, y + n, x + c.W + c.posts, y + n] };
}
// Whether the way from a to b crosses the net.
const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
const crosses = (a, b, net) => { const p = net.slice(0, 2), q = net.slice(2); return side(a, b, p) !== side(a, b, q) && side(p, q, a) !== side(p, q, b); };

const TEST = 'test';   // lessons/data/test: pages to look at while we build; they never open
const SPORTS = { [TEST]: ['Test', 'whiteboard'], basketball: ['Basketball', 'basketball_full'], football: ['Football', 'football_full'], pickleball: ['Pickleball', 'pickleball'], tennis: ['Tennis', 'tennis_singles'], volleyball: ['Volleyball', 'volleyball'] };
// Units in a metre, and half a player with the white edge, in metres. In a picture of a
// large place the players are drawn larger, so that a phone shows their letters.
const sizeOf = d => { const grow = Math.max(1, Math.max(...d.size) / 11); return { M: 50 / grow, DISC: 0.48 * grow, grow }; };
const BESIDE = [28, 17];   // the ball, from the middle of who has it
const RUN = 2.7, PASS = 5.5, GAP = 350;   // metres in a second; GAP as in src/play-motion.js
const r1 = v => Math.round(v * 10) / 10, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const list = v => (Array.isArray(v[0]) ? v : [v]);
const balls = d => [d.ball].flat(), isX = name => name[0] === 'X', long = pts => pts.slice(1).reduce((n, p, i) => n + far(pts[i], p), 0);
// How near a point is to the way from a to b.
const near = (p, a, b) => { const [x, y] = [b[0] - a[0], b[1] - a[1]], q = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return far(p, [a[0] + x * q, a[1] + y * q]); };

// A run with a point on the way is a curve, for the arrow and for the runner.
function curve(pts) {
  if (pts.length < 3) return pts;
  const at = i => pts[Math.max(0, Math.min(pts.length - 1, i))], out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 1; k <= 8; k++) {
    const t = k / 8, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map(n => (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t) / 2));
  }
  return out;
}

// ── What moves ── for src/play-motion.js, and the arrows that belong to it.
export function movesOf(part) {
  const { M, DISC } = sizeOf(part.drawing), names = Object.keys(part.drawing.players), at = { ...part.drawing.players }, beats = [], lines = [], says = [], units = pts => pts.map(p => p.map(v => r1(v * M)));
  const holders = balls(part.drawing), { net } = courtOf(part.drawing); const bad = text => { throw new Error(`${part.name}: ${text}`); };
  const known = name => names.includes(name) || bad(`nobody is called ${name}`), inside = p => Array.isArray(p) && p.length === 2 && p.every((v, i) => v >= DISC && v <= part.drawing.size[i] - DISC);
  for (const [name, p] of Object.entries(at)) if (!inside(p)) bad(`${name} stands outside the picture`);
  holders.forEach(known);
  part.steps.forEach((step, n) => {
    const say = step.say || step.text, first = beats.length; let badge = true;
    for (const m of step.moves) {
      const from = { ...at }, run = [], beat = { ms: 0, run, lines: [] }, mark = (kind, points) => { beat.lines.push(lines.length); lines.push({ kind, points, no: badge ? n + 1 : 0 }); badge = false; };
      // Who passes, with which ball, to whom; the passes of one moment have one number.
      const carriers = [...holders], passes = !m.pass ? [] : typeof m.pass === 'string' ? (holders.length > 1 && bad(`step ${n + 1}: two balls: say who passes to whom`), [[0, m.pass]]) : Object.entries(m.pass).map(([name, to]) => [holders.indexOf(known(name) && name), to, name]);
      for (const [k, to, name] of passes) { known(to); if (k < 0) bad(`step ${n + 1}: ${name} has no ball`); if (to === holders[k]) bad(`step ${n + 1}: ${to} passes to ${to}`); }
      const runs = ['run', 'shift'].flatMap(kind => Object.entries(m[kind] || {}).map(([name, to]) => {
        known(name); for (const p of list(to)) if (!inside(p)) bad(`step ${n + 1}: ${name} leaves the picture`);
        const points = curve([from[name], ...list(to)]); at[name] = points.at(-1);
        if (net && points.slice(1).some((p, i) => crosses(points[i], p, net))) bad(`step ${n + 1}: ${name} runs through the net`);
        run.push([names.indexOf(name), units(points)]);
        return [kind, name, points];
      }));
      const ways = carriers.map(carrier => runs.find(([, name]) => name === carrier)?.[2]), first = badge;
      for (const [k, to] of passes) {
        ways[k] = [from[carriers[k]], at[to]]; holders[k] = to;
        for (const name of names) if (isX(name) && name !== to && !isX(carriers[k]) && near(from[name], ...ways[k]) < DISC + 0.1) bad(`step ${n + 1}: the pass goes through ${name}`);
        if (m.arrow !== false) { badge = first; mark('pass', ways[k]); }
      }
      if (new Set(holders).size < holders.length) bad(`step ${n + 1}: one child has two balls`);
      for (const [kind, name, points] of runs) if (kind === 'run') mark(isX(name) ? 'runx' : 'run', points);
      // src/play-motion.js knows one ball; a second one moves like a player.
      ways.forEach((way, k) => { if (way && k) run.push([names.length + k - 1, units(way)]); else if (way) { beat.ball = units(way); beat.held = [1, 1]; } });
      beat.ms = Math.round(Math.min(2600, Math.max(800, ...runs.map(([, , p]) => long(p) / RUN * 1000), ...passes.map(([k]) => long(ways[k]) / PASS * 1000))));
      names.forEach((a, i) => { for (const b of names.slice(i + 1)) if (far(at[a], at[b]) < DISC * 1.9) bad(`step ${n + 1}: ${a} and ${b} stand on each other`); });
      beats.push(beat);
    }
    says.push({ beat: first, last: beats.length - 1, say });
  });
  // As long as it takes to read the sentence: what the moves leave over, the last one waits.
  const read = beats.map(b => b.ms + GAP);
  for (const s of says) { const all = read.slice(s.beat, s.last + 1).reduce((a, b) => a + b, 0); read[s.last] += Math.max(0, 1400 + s.say.length * 52 - all); }
  return { moves: { ball: units([part.drawing.players[balls(part.drawing)[0]]])[0], beside: BESIDE, beats }, lines, says, read };
}

// ── The drawing ── upright as in the data, and lying, a quarter turn.
function drawing(part, { lines, moves }, court, turned, title) {
  const d = part.drawing, real = courtOf(d), { M, DISC, grow } = sizeOf(d), [W, H] = d.size.map(v => r1(v * M)), stand = (x, y, svg, own = '') => `<g${own} transform="translate(${r1(x * M)} ${r1(y * M)})${turned ? ' rotate(-90)' : ''}">${svg}</g>`;
  const box = (b, name) => `<rect class="${name}" x="${r1(b[0] * M)}" y="${r1(b[1] * M)}" width="${r1(b[2] * M)}" height="${r1(b[3] * M)}"/>`;
  const numbers = [];   // where the numbers stand: none on top of another one, as in a rally
  const arrow = ({ kind, points, no }, i) => {
    // From the edge of whoever starts, a pass also to the edge of whoever catches.
    const cut = (pts, by) => { let left = by; for (let k = 1; k < pts.length; k++) { const l = far(pts[k - 1], pts[k]); if (l > left) { const q = left / l; return [[pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * q, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * q], ...pts.slice(k)]; } left -= l; } return pts.slice(-2); };
    let way = cut(points, DISC + 0.06); if (kind === 'pass') way = cut([...way].reverse(), DISC + 0.08).reverse();
    const [tip, before] = [way.at(-1), cut([...way].reverse(), 0.3 * grow)[0]], l = far(tip, before), [x, y] = [(tip[0] - before[0]) / l, (tip[1] - before[1]) / l], p = v => v.map(n => r1(n * M)).join(',');
    const stem = [...cut([...way].reverse(), 0.24 * grow).reverse()], head = [tip, [before[0] - y * 0.15 * grow, before[1] + x * 0.15 * grow], [before[0] + y * 0.15 * grow, before[1] - x * 0.15 * grow]], spots = [0.48, 0.3, 0.66, 0.2, 0.8].map(q => cut(way, long(way) * q)[0]), middle = spots.find(p => numbers.every(o => far(o, p) > 0.5 * grow)) || spots[0];
    if (no) numbers.push(middle);
    return `<g data-a="${i}" class="${kind}"><path class="way" d="M${stem.map(p).join(' L')}"/><path class="head" d="M${head.map(p).join(' L')}z"/>${no ? stand(...middle, `<circle class="no" r="11"/><text class="no-t" y="5" text-anchor="middle">${no}</text>`) : ''}</g>`;
  };
  // The name of a cone stands on the side where it is furthest from everybody and every arrow.
  const busy = [...Object.values(d.players).flatMap(([x, y]) => Array.from({ length: 12 }, (_, i) => [x + DISC * Math.cos(i * Math.PI / 6), y + DISC * Math.sin(i * Math.PI / 6)])),
    ...lines.flatMap(({ points }) => points.slice(1).flatMap((b, i) => Array.from({ length: 9 }, (_, k) => [0, 1].map(n => points[i][n] + (b[n] - points[i][n]) * k / 8))))];
  const beside = ([x, y, name]) => {
    const half = name.length * 4.1 / M, turn = (a, b) => (turned ? [x + b, y - a] : [x + a, y + b]), edge = ([u, v]) => Math.min(u, v, d.size[0] - u, d.size[1] - v);
    const room = ([a, b]) => Math.min(...[-1, -0.5, 0, 0.5, 1].map(q => turn(a + half * q, b)).flatMap(p => [edge(p), ...busy.map(o => far(o, p))]));
    const [a, b] = [[0, -0.42 * grow], [0, 0.42 * grow], [half + 0.36 * grow, 0], [-half - 0.36 * grow, 0]].sort((p, q) => room(q) - room(p))[0];
    return `<text class="label" x="${r1(a * M)}" y="${r1(b * M + 5)}" text-anchor="middle">${esc(name)}</text>`;
  };
  const inner = [
    real.box ? box(real.box, 'court') : '', ...(d.zones || []).map(b => box(b, 'zone')),
    real.lines.length ? `<path class="line" d="${real.lines.map(l => { const [a, b, e, f] = l.map(v => r1(v * M)); return `M${a},${b} L${e},${f}`; }).join(' ')}"/>` : '',
    real.net ? (([a, b, e, f]) => `<path class="net" d="M${a},${b} L${e},${f}"/><path class="net-b" d="M${a},${b} L${e},${f}"/><circle class="post" cx="${a}" cy="${b}" r="6"/><circle class="post" cx="${e}" cy="${f}" r="6"/>`)(real.net.map(v => r1(v * M))) : '',
    ...(d.labels || []).map(l => stand(...l.at, `<text class="label" y="5" text-anchor="middle">${esc(l.text)}</text>`)),
    ...(d.cones || []).map(c => stand(c[0], c[1], '<path class="cone" d="M-12,10 L-9,6 L-3,-11 L3,-11 L9,6 L12,10z"/><path class="cone-b" d="M-6.6,-1 L-4.8,-6 L4.8,-6 L6.6,-1z"/>' + (c[2] ? beside(c) : ''))),
    ...lines.map(arrow),
    ...balls(d).map((name, k) => {
      const place = `transform="translate(${d.players[name].map((v, n) => r1(r1(v * M) + BESIDE[n])).join(' ')})"`, ball = tokenToSvg({ team: 'ball', pct: [0, 0] }, court, turned ? 1 : 0);
      return k ? `<g data-t="${Object.keys(d.players).length + k - 1}"><g ${place}>${ball}</g></g>` : `<g data-ball="" data-size="1" ${place}>${ball}</g>`;
    }),
    ...Object.entries(d.players).map(([name, p], i) => `<g data-t="${i}">${stand(...p, tokenToSvg({ team: isX(name) ? 'red' : 'blue', label: name.replace(/\d+$/, ''), pct: [0, 0] }, court))}</g>`)].join('');
  return `<svg class="${turned ? 'lying' : 'upright'}" viewBox="0 0 ${turned ? `${H} ${W}` : `${W} ${H}`}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}"><rect class="floor" width="100%" height="100%"/>${turned ? `<g transform="translate(${H} 0) rotate(90)">${inner}</g>` : inner}</svg>`;
}

// ── The words in the class view ── src/session-run.js, on a phone 390 wide: beside the
// clock, under a name of one or two lines; without a drawing there is more room. There is
// no browser here, so the letters are counted a little wider than they are.
const LETTER = c => (/[iIjl.,:;'|!’ ]/.test(c) ? 0.3 : /[frt()“”-]/.test(c) ? 0.4 : /[mwMW—]/.test(c) ? 0.9 : /[A-Z]/.test(c) ? 0.7 : 0.57);
const linesOf = (text, size, width) => text.split(/\s+/).reduce(([n, x], word) => { const w = [...word].reduce((a, c) => a + LETTER(c), 0) * size, space = x ? 0.3 * size : 0; return x + space + w > width && x ? [n + 1, w] : [n, x + space + w]; }, [1, 0])[0];
export const classFits = p => (p.drawing ? linesOf(p.class, 16, 250) <= (98 - 2 - Math.min(2, linesOf(p.title, 21 * 1.08, 250)) * 25.2) / 21.6 : linesOf(p.class, 19, 350) <= 4);

// ── A lesson with everything that is made from it ──
const KINDS = { warmup: 'Warm-up', drill: 'Drill', game: 'Small game', finish: 'Finish' };
const MORE = [['easier', 'Easier'], ['harder', 'Harder'], ['five', 'Group of five'], ['fewerBalls', 'With fewer balls']];
export function build(lesson) {
  const wrong = [], [sport, court] = SPORTS[lesson.sport] || (wrong.push(`no such sport: ${lesson.sport}`), []);
  for (const k of ['name', 'age', 'group', 'minutes', 'goal', 'space', 'equipment', 'parts']) if (!lesson[k]) wrong.push(`${k} is missing`);
  const sum = lesson.parts.reduce((n, p) => n + p.minutes, 0); if (sum !== lesson.minutes) wrong.push(`the parts take ${sum} minutes, not ${lesson.minutes}`);
  if (/tested on (the )?court/i.test(JSON.stringify(lesson))) wrong.push('says that it was tested on court');
  let drills = 0;
  const parts = lesson.parts.map(p => {
    if (!KINDS[p.kind]) wrong.push(`${p.name}: no such kind: ${p.kind}`);
    const look = p.sport ? SPORTS[p.sport]?.[1] || (wrong.push(`no such sport: ${p.sport}`), '') : court;
    const what = p.kind === 'drill' ? `Drill ${++drills}` : KINDS[p.kind], title = what === p.name ? what : `${what}: ${p.name}`, out = { ...p, what, title, class: p.class || p.words || p.text, id: p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') };
    if (p.drawing) { Object.assign(out, movesOf(p)); out.svgs = [false, true].map(turned => drawing(p, out, look, turned, `Drawing of ${title}`)); }
    if (!classFits(out)) wrong.push(`${p.name}: too long for the class view on a phone: “${out.class}”`);
    return out;
  });
  if (wrong.length) throw new Error(`${lesson.name}: ${wrong.join('\n')}`);
  return { ...lesson, sportName: sport, parts };
}
// As it will stand in Training Sessions: the blocks of src/sessions.js.
export const sessionOf = lesson => ({ name: lesson.name, target: lesson.minutes, plays: lesson.parts.map(p => ({ name: p.title, duration: p.minutes, note: p.class })) });

// ── The page ──
const quoted = text => `“${esc(text)}”`;
function partHtml(p, no) {
  const more = MORE.filter(([k]) => p[k]);
  return `<section class="part" id="${p.id}" data-part="${no}">
  <header>${p.what === p.name ? '' : `<p class="what">${p.what}</p>`}<h2>${esc(p.name)}</h2><span class="min">${p.minutes} min</span></header>
${p.svgs ? `  <div class="board" data-board="${no}">${p.svgs.join('')}</div>
  <div class="bar"><button type="button" class="btn play" data-play="${no}">▶ Play</button><button type="button" class="btn" data-step="${no}" aria-label="Next step of ${esc(p.name)}">Next step</button>
    <p class="legend" aria-hidden="true"><span class="l-pass">pass</span><span class="l-run">run</span></p></div>` : ''}
  <div class="say">
    <p>${esc(p.text)}</p>
${p.steps ? `    <ol class="steps">${p.steps.map((s, i) => `<li data-from="${p.says[i].beat}" data-to="${p.says[i].last}"><span>${esc(s.text)}</span></li>`).join('')}</ol>\n` : ''}${p.rules ? `    <ul class="rules">${p.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>\n` : ''}${p.words ? `    <p class="words"><b>Words for the children</b>${quoted(p.words)}</p>\n` : ''}${more.length ? `    <details><summary>${more.map(([, n], i) => (i ? n.toLowerCase() : n)).join(', ')}</summary><dl>${more.map(([k, n]) => `<div><dt>${n}</dt><dd>${esc(p[k])}</dd></div>`).join('')}</dl></details>\n` : ''}${p.safety ? `    <p class="safety"><b>Safety</b> ${esc(p.safety)}</p>\n` : ''}  </div>
</section>`;
}
function sheet(l) {
  const line = (k, n, p) => (p[k] ? `<b>${n}:</b> ${esc(p[k])} ` : ''), short = p => `<p>${esc(p.sheet || p.text)}</p>${p.easier ? `<p class="eh">${line('easier', 'Easier', p)}${line('harder', 'Harder', p)}</p>` : ''}`;
  const head = p => `<h2>${esc(p.title)} <span>${p.minutes} min</span></h2>`, plain = p => `<section class="s-plain${p.svgs ? ' s-small' : ''}">${p.svgs ? p.svgs[0] : ''}<div>${head(p)}${short(p)}</div></section>`, drawn = l.parts.filter(p => p.svgs && p.kind !== 'warmup'), at = l.parts.indexOf(drawn[0]);
  return `<div class="sheet" aria-hidden="true">
  <header><div><h1>${esc(l.name)}</h1><p>${l.sportName} · age ${esc(l.age)} · ${esc(l.group)} · ${l.minutes} minutes</p></div><p class="s-brand">courtdraw.app</p></header>
  <p class="s-goal"><b>Goal:</b> ${quoted(l.goal)}</p>
  <p><b>Space:</b> ${esc(l.space)} <b>Equipment:</b> ${esc(l.equipment.map((e, i) => (i ? e[0].toLowerCase() + e.slice(1) : e)).join(', '))}.</p>
  ${l.parts.slice(0, at).map(plain).join('')}
  <div class="s-drills">${drawn.map(p => `<section>${p.svgs[p.drawing.size[1] > p.drawing.size[0] * 1.2 ? 1 : 0]}<div>${head(p)}${short(p)}${p.words ? `<p class="eh">${quoted(p.words)}</p>` : ''}</div></section>`).join('')}</div>
  ${l.parts.slice(at).filter(p => !p.svgs).map(plain).join('')}
  <p class="s-safety"><b>Safety.</b> ${l.parts.filter(p => p.safety).map(p => `<b>${p.what}:</b> ${esc(p.safety)}`).join(' ')}</p>
  <p class="s-key"><span class="l-pass">pass</span> <span class="l-run">run</span> The numbers on the arrows are the order.</p>
</div>`;
}
export function page(l, slug) {
  const live = LIVE && l.sport !== TEST, address = `https://courtdraw.app/lessons/${l.sport}/${slug}/`, title = `${l.name}: ${l.sportName} Lesson, Age ${l.age} | CourtDraw`, about = `A ${l.minutes}-minute ${l.sportName.toLowerCase()} lesson for ${l.group}, age ${l.age}, with moving drawings and a page to print.`;
  const film = l.parts.filter(p => p.svgs).reduce((n, p) => n + p.read.reduce((a, b) => a + b, 0) + FILM_TITLE + FILM_END, 0), cover = l.parts.filter(p => p.svgs).at(-1);
  const data = { name: l.name, minutes: l.minutes, titleMs: FILM_TITLE, endMs: FILM_END, filmMs: film, session: sessionOf(l), parts: l.parts.map(p => ({ kind: p.kind, title: p.title, minutes: p.minutes, class: p.class, ...(p.svgs && { moves: p.moves, read: p.read, says: p.says }) })) };
  const total = l.minutes;
  return `<!DOCTYPE html>
<!-- Made by scripts/lesson-pages.mjs from lessons/data/${l.sport}/${slug}.json: change it there. -->
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
${live ? '' : `  <meta name="robots" content="noindex, nofollow" />
  <script>if (/(^|\\.)courtdraw\\.app$/.test(location.hostname)) { document.documentElement.style.display = 'none'; location.replace('/404.html'); }</script>
`}  <!-- Google Analytics and Meta load only after "Accept": see src/privacy-choice.js -->
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}</script>
  <script src="/src/privacy-choice.js"></script>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(about)}" />
${live ? `  <link rel="canonical" href="${address}" />\n` : ''}  <link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml" />
  <meta name="theme-color" content="#0a1628" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" media="print" onload="this.media='all'" />
  <link rel="stylesheet" href="/lessons/lesson.css" />
</head>
<body>
<div class="screen">
<header class="top"><a href="/" class="brand"><img src="/assets/icons/icon.svg" width="28" height="28" alt="" />CourtDraw</a><span>Lessons</span></header>
<main>
  <div class="intro">
    <div class="intro-words">
      <p class="kicker">${l.sportName} lesson</p>
      <h1>${esc(l.name)}</h1>
      <p class="goal">${quoted(l.goal)}</p>
      <ul class="facts"><li><b>${l.minutes}</b> minutes</li><li>Age <b>${esc(l.age)}</b></li><li><b>${esc(l.group.replace(/ \D+$/, ''))}</b>${esc(l.group.match(/ \D+$/)?.[0] || '')}</li></ul>
    </div>
    <button type="button" class="cover" id="watch" aria-label="Watch the lesson, ${film < 75e3 ? 'about one minute' : `about ${Math.round(film / 6e4)} minutes`}">${cover.svgs[1].replace('role="img"', 'aria-hidden="true"').replace(/ aria-label="[^"]*"/, '').replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ')}<span class="cover-go"><i></i><span>Watch the lesson<small>about ${film < 75e3 ? 'one minute' : `${Math.round(film / 6e4)} minutes`}</small></span></span></button>
    <div class="do">
      <button type="button" class="btn main" id="show">Show to the class</button>
      <button type="button" class="btn" id="use">Use this lesson <span class="pro">Pro</span></button>
      <button type="button" class="btn" id="print">Print</button>
    </div>
  </div>
  <section class="plan">
    <div>
      <h2>The order</h2>
      <ol class="order">${l.parts.map(p => `<li style="--share:${Math.round(p.minutes / total * 100)}%"><a href="#${p.id}"><span>${esc(p.title)}</span><b>${p.minutes} min</b></a></li>`).join('')}</ol>
      ${l.times ? `<p class="small">${esc(l.times)}</p>` : ''}
    </div>
    <div>
      <h2>You need</h2>
      <dl class="need"><div><dt>Space</dt><dd>${esc(l.space)}</dd></div><div><dt>Equipment</dt><dd><ul>${l.equipment.map(e => `<li>${esc(e)}</li>`).join('')}</ul></dd></div>${l.groups ? `<div><dt>Groups</dt><dd>${esc(l.groups)}</dd></div>` : ''}</dl>
    </div>
  </section>
  ${l.parts.map(partHtml).join('\n  ')}
</main>
<footer class="foot">${FOLLOW_ROW}<a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/withdraw">Withdraw from contract</a><a href="/privacy.html#cookies" data-cookie-settings>Cookie settings</a><a href="mailto:hello@courtdraw.app">Contact</a></footer>
</div>
<dialog id="film" aria-label="Watch the lesson">
  <div class="f-head"><div class="f-marks" aria-hidden="true">${l.parts.filter(p => p.svgs).map(() => '<i><b></b></i>').join('')}</div><p class="f-title" role="status"></p><button type="button" class="btn f-close" aria-label="Close">✕</button></div>
  <div class="f-stage"></div>
  <p class="f-say"></p>
  <div class="f-bar"><button type="button" class="btn f-back">Back</button><button type="button" class="btn main f-play">❚❚ Pause</button><button type="button" class="btn f-next">Next</button></div>
</dialog>
<dialog id="use-box" aria-labelledby="use-h">
  <h2 id="use-h" tabindex="-1" autofocus>This lesson as a Training Session</h2>
  <p>With Pro, these ${l.parts.length} blocks go into your Training Sessions. There you change the minutes, move or remove blocks, write your own notes and start the session on court.</p>
  <ol>${sessionOf(l).plays.map(p => `<li><span>${esc(p.name)}</span><b>${p.duration} min</b></li>`).join('')}<li class="sum"><span>Together</span><b>${l.minutes} min</b></li></ol>
  <p class="small">This is a sample: nothing is saved yet.</p>
  <button type="button" class="btn main">Close</button>
</dialog>
${sheet(l)}
<script type="application/json" id="lesson">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="/src/play-motion.js"></script>
<script src="/lessons/lesson.js"></script>
</body>
</html>
`;
}
const FILM_TITLE = 900, FILM_END = 900;   // how long the first picture of a drill stands, and the last one

export function files(root = ROOT) {
  const at = path.join(root, 'lessons/data');
  return fs.readdirSync(at).sort().flatMap(sport => fs.readdirSync(path.join(at, sport)).filter(f => f.endsWith('.json')).sort().map(f => {
    const slug = f.slice(0, -5), lesson = JSON.parse(fs.readFileSync(path.join(at, sport, f), 'utf8'));
    if (lesson.sport !== sport) throw new Error(`${sport}/${f} says it is ${lesson.sport}`);
    return [`lessons/${sport}/${slug}/index.html`, page(build(lesson), slug)];
  }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const [f, text] of files()) {
  fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, f), text);
  console.log(f);
}
