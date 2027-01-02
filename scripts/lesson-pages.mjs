// The pages of the lessons, /lessons/<sport>/<lesson>/, and the list of them, /lessons/.
// A lesson is one file,
// lessons/data/<sport>/<lesson>.json; everything on its page is made from it: the
// drawings, the movement, the film, the class view, the blocks of a Training Session
// and the sheet to print. Styles and buttons: lessons/lesson.css and lessons/lesson.js.
//
//   node scripts/lesson-pages.mjs     checks every lesson and writes its page
//
// no: its place among the lessons of its sport, 1 is the first one.
// A part of a lesson with a drawing:
//   drawing.size      width and height of the picture, in metres; [0, 0] is the top left
//   drawing.court     [x, y, width, height] of the lines; zones: the same, filled
//   drawing.lines     { "of": "volleyball", "at": [x, y] }, a real court with its net, upright,
//                     from its top left corner; also "tennis" and "pickleball". What lies
//                     outside the picture is cut off: that makes half a court.
//   drawing.net       [x1, y1, x2, y2], a net of our own, for a small court. Nobody runs
//                     through a net; the ball goes over it.
//   tight             true for a whole lesson with much to say about safety: on the printed page
//                     the drawings are smaller, and no word is left out
//   drawing.cones     [x, y], or [x, y, "cone 1"] with its name; labels: words on the floor,
//                     "along": true beside a court that is too narrow for them
//                     "across": true at a wall: they lie along it also when the court is turned
//   drawing.players   name and place. The name is the label, without its number: X1 and
//                     X2 are both "X". Every X is red, everybody else is blue.
//   drawing.ball      who has it; ["A", "C"] when there are two balls
//   steps             text: the whole sentence; say: the short one of the film (or text)
//     moves           one after another; what is in one pair of { } happens together
//       pass          to whom, from whoever has the ball; with two balls
//                     { "A": "B", "C": "D" }, who passes to whom
//       off           [x, y], the place on a wall or a target: the ball goes there first and
//                     comes back from it to whoever catches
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
import { MOVING_SCRIPT } from './moving-picture.mjs';
import { COUNTRIES, proPrices } from './visitor-price.mjs';

const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { tokenToSvg, esc } = require('../netlify/functions/_play-render.js');

// The switch. Off: no lesson opens on courtdraw.app, only on a preview of a pull
// request, and search engines are told to stay away.
export const LIVE = true;
// What is free. Off: every lesson is complete for everybody. On: the first lesson of every
// sport is complete; of the others everybody gets the overview and the warm-up. The rest
// stands in rest.html beside the page, and lessons/lesson.js takes it from there for who
// has Pro or Club (lessons/plan.js).
export const PRO = true;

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
const SPORTS = { [TEST]: ['Test', 'whiteboard'], basketball: ['Basketball', 'basketball_full'], football: ['Football (soccer)', 'football_full'], handball: ['Handball', 'handball'], badminton: ['Badminton', 'badminton'], pickleball: ['Pickleball', 'pickleball'], tennis: ['Tennis', 'tennis_singles'], volleyball: ['Volleyball', 'volleyball'] };
// Units in a metre, and half a player with the white edge, in metres. In a picture of a
// large place the players are drawn larger, so that a phone shows their letters.
// What the yellow arrow is: nobody passes in a rally.
const ballWord = sport => (sport === 'badminton' ? 'shuttle' : ['pickleball', 'tennis', 'volleyball'].includes(sport) ? 'ball' : 'pass');
const sizeOf = d => { const grow = Math.max(1, Math.max(...d.size) / 11); return { M: 50 / grow, DISC: 0.48 * grow, grow }; };
// The balls are the ones of the app; only three are drawn here: the pickleball, yellow, with
// holes, the handball, smaller, in two colours: that of the app is too much like a football,
// and the shuttle.
const PICKLEBALL = '<circle cx="12" cy="12" r="11" fill="#F7E32C" stroke="#333" stroke-width="1.5"/>' + [[12, 12], [12, 5.6], [17.6, 8.8], [17.6, 15.2], [12, 18.4], [6.4, 15.2], [6.4, 8.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.55" fill="#333"/>`).join('');
const HANDBALL = '<circle cx="12" cy="12" r="9.5" fill="#FFC83D"/><path d="M12,2.5 C15.6,5.4 15.6,9 12,12 C7.7,13.4 4.6,12 3.1,8.6 A9.5,9.5 0 0 1 12,2.5z M20.9,15.4 C16.6,16.6 13.4,15.6 12,12 C11,16.400 8.200,18.600 4.400,17.700 A9.5,9.5 0 0 0 20.9,15.4z" fill="#1F6FD6"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="#fff" stroke-width="1.2"/>';
const SHUTTLE = '<path d="M8.2 14.2 L3.6 2.6 Q12 -0.6 20.4 2.6 L15.8 14.2z" fill="#fff" stroke="#333" stroke-width="1.4" stroke-linejoin="round"/><path d="M10.4 14 L8.4 1.6 M13.6 14 L15.6 1.6 M6 8.4 Q12 6.6 18 8.4" stroke="#333" stroke-width="1.1" fill="none"/><path d="M7.6 14.2 H16.4 V17.4 A4.4 4.6 0 0 1 7.6 17.4z" fill="#E4573D" stroke="#333" stroke-width="1.4"/>';
const OWN = { pickleball: PICKLEBALL, handball: HANDBALL, badminton: SHUTTLE };
const ballOf = (court, turned) => { const svg = tokenToSvg({ team: 'ball', pct: [0, 0] }, court, turned ? 1 : 0); return OWN[court] ? svg.replace(/(<svg [^>]*>)[\s\S]*(?=<\/svg>)/, `$1${OWN[court]}`) : svg; };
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
      const from = { ...at }, run = [], beat = { ms: 0, run, lines: [] }, mark = (kind, points, free) => { beat.lines.push(lines.length); lines.push({ kind, points, no: badge ? n + 1 : 0, free }); badge = false; };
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
      if (m.off && (passes.length !== 1 || !m.off.every((v, i) => v >= 0 && v <= part.drawing.size[i]))) bad(`step ${n + 1}: off needs one pass, and a place in the picture`);
      const ways = carriers.map(carrier => runs.find(([, name]) => name === carrier)?.[2]), first = badge;
      for (const [k, to] of passes) {
        const start = from[carriers[k]], legs = m.off ? [[start, m.off], [m.off, at[to]]] : [[start, at[to]]];
        // The ball is drawn beside who has it; at the wall it is the ball that touches.
        ways[k] = m.off ? [start, m.off.map((v, i) => v - BESIDE[i] / M), at[to]] : legs[0]; holders[k] = to;
        for (const name of names) if (isX(name) && name !== to && !isX(carriers[k]) && legs.some(leg => near(from[name], ...leg) < DISC + 0.1)) bad(`step ${n + 1}: the pass goes through ${name}`);
        if (m.arrow !== false) { badge = first; legs.forEach((leg, i) => mark('pass', leg, m.off && (i ? 'start' : 'end'))); }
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
  // How much room there is around a number: none on another one, a player, a ball or the edge.
  const held = balls(d).map(name => d.players[name].map((v, n) => v + BESIDE[n] / M)), half = 0.27 * grow;
  // Another arrow does not go through it either: later arrows are drawn on top.
  const room = (p, i) => Math.min(p[0], p[1], d.size[0] - p[0], d.size[1] - p[1], ...Object.values(d.players).map(o => far(o, p) - DISC), ...[...numbers, ...held].map(o => far(o, p) - half),
    ...lines.flatMap(({ points }, k) => (k === i ? [] : points.slice(1).map((b, n) => near(p, points[n], b)))));
  const arrow = ({ kind, points, no, free }, i) => {
    // From the edge of whoever starts, a pass also to the edge of whoever catches; at a wall
    // (`free`) there is nobody.
    const cut = (pts, by) => { let left = by; for (let k = 1; k < pts.length; k++) { const l = far(pts[k - 1], pts[k]); if (l > left) { const q = left / l; return [[pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * q, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * q], ...pts.slice(k)]; } left -= l; } return pts.slice(-2); };
    let way = free === 'start' ? points : cut(points, DISC + 0.06); if (kind === 'pass' && free !== 'end') way = cut([...way].reverse(), DISC + 0.08).reverse();
    const [tip, before] = [way.at(-1), cut([...way].reverse(), 0.3 * grow)[0]], l = far(tip, before), [x, y] = [(tip[0] - before[0]) / l, (tip[1] - before[1]) / l], p = v => v.map(n => r1(n * M)).join(',');
    const stem = [...cut([...way].reverse(), 0.24 * grow).reverse()], head = [tip, [before[0] - y * 0.15 * grow, before[1] + x * 0.15 * grow], [before[0] + y * 0.15 * grow, before[1] - x * 0.15 * grow]];
    // On the arrow, if the figure itself is free; a short arrow would be hidden, there the
    // number stands beside it.
    const on = [0.48, 0.4, 0.56, 0.3, 0.66, 0.22, 0.75, 0.15, 0.85].map(q => cut(way, long(way) * q)[0]), by = [0.45, -0.45, 0.8, -0.8].map(s => [on[0][0] - y * s * grow, on[0][1] + x * s * grow]), spots = long(way) > 1.1 * grow ? [...on, ...by] : by, best = all => [...all].sort((a, b) => room(b, i) - room(a, i))[0];
    const middle = spots.find((p, k) => room(p, i) > half && (spots === by || k < on.length)) || (spots !== by && room(best(on), i) > 0.15 * grow ? best(on) : best(spots));
    if (no) numbers.push(middle);
    // Of a very small step only the point would be seen: it moves, without an arrow.
    const tiny = long(way) * M < 16.5;
    return `<g data-a="${i}" class="${kind}">${tiny ? '' : `<path class="way" d="M${stem.map(p).join(' L')}"/><path class="head" d="M${head.map(p).join(' L')}z"/>`}${no ? stand(...middle, `<circle class="no" r="11"/><text class="no-t" y="5" text-anchor="middle">${no}</text>`) : ''}</g>`;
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
    ...(d.labels || []).map(l => (l.along || l.across ? `<g transform="translate(${l.at.map(v => r1(v * M)).join(' ')})${l.along ? ' rotate(-90)' : ''}">` : stand(...l.at, '').slice(0, -4)) + `<text class="label" y="5" text-anchor="middle">${esc(l.text)}</text></g>`),
    ...(d.cones || []).map(c => stand(c[0], c[1], '<path class="cone" d="M-12,10 L-9,6 L-3,-11 L3,-11 L9,6 L12,10z"/><path class="cone-b" d="M-6.6,-1 L-4.8,-6 L4.8,-6 L6.6,-1z"/>' + (c[2] ? beside(c) : ''))),
    ...lines.map(arrow),
    ...balls(d).map((name, k) => {
      const place = `transform="translate(${d.players[name].map((v, n) => r1(r1(v * M) + BESIDE[n])).join(' ')})"`, ball = ballOf(court, turned);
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
  // Six groups do a drill at the same time, a game is on three courts; the drawing of a
  // warm-up is a piece of the hall. A hall may have lines for the corners and the end zones,
  // so the list may say "36 cones (24 are enough if the hall has lines)". Where there is tape
  // or chalk, that marks the zones; a zone with a cone in it needs no more, a narrow one is a line.
  const list = lesson.equipment?.find(e => /^\d+ cones/.test(e)) || '', cones = Number(list.match(/^\d+/)?.[0]), enough = Number(list.match(/\((\d+) are enough if the hall has lines\)/)?.[1]) || cones, notes = [], tape = /tape|chalk/i.test(lesson.equipment?.join());
  for (const { name, kind, drawing: d } of lesson.parts) {
    if (!d || kind === 'warmup') continue;
    const times = { drill: 6, game: 3 }[kind] || 1, own = d.cones || [], spots = [];
    for (const [x, y, w, h] of [...(d.court ? [d.court] : []), ...(tape ? [] : d.zones || []).filter(([x, y, w, h]) => !own.some(([a, b]) => a > x - 0.1 && a < x + w + 0.1 && b > y - 0.1 && b < y + h + 0.1))]) for (const c of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) if (![...own, ...spots].some(o => far(o, c) < 0.7)) spots.push(c);
    const say = (n, has) => `${name}: ${times} × ${n} = ${times * n} cones, the list has ${has || 'none'}`;
    if (own.length && !(times * own.length <= enough) && lesson.sport !== TEST) wrong.push(say(own.length, enough)); else if (own.length + spots.length && !(times * (own.length + spots.length) <= cones)) notes.push(`with every corner, ${say(own.length + spots.length, cones)}`);
  }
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
  return { ...lesson, sportName: sport, parts, notes };
}
// As it will stand in Training Sessions: the blocks of src/sessions.js.
export const sessionOf = lesson => ({ name: lesson.name, target: lesson.minutes, plays: lesson.parts.map(p => ({ kind: { warmup: 'warmup', game: 'game', finish: 'talk' }[p.kind] || 'own', name: p.title, duration: p.minutes, note: p.class })) });

// ── The page ──
const METRE = '1 metre = one big step (about 3 feet)';
const quoted = text => `“${esc(text)}”`;
function partHtml(p, no, ball, key) {
  const more = MORE.filter(([k]) => p[k]).map(([k, n]) => [k, ball === 'shuttle' ? n.replace('balls', 'shuttles') : n]);
  return `<section class="part" id="${p.id}" data-part="${no}">
  <header>${p.what === p.name ? '' : `<p class="what">${p.what}</p>`}<h2>${esc(p.name)}</h2><span class="min">${p.minutes} min</span></header>
${p.svgs ? `  <div class="board" data-board="${no}">${p.svgs.join('')}</div>
  <div class="bar"><button type="button" class="btn play" data-play="${no}">▶ Play</button><button type="button" class="btn" data-step="${no}" aria-label="Next step of ${esc(p.name)}">Next step</button>
    <p class="legend" aria-hidden="true"><span class="l-pass">${ball}</span><span class="l-run">run</span></p></div>${key ? `\n  <p class="key">${key}</p>` : ''}` : ''}
  <div class="say">
    <p>${esc(p.text)}</p>
${p.steps ? `    <ol class="steps">${p.steps.map((s, i) => `<li data-from="${p.says[i].beat}" data-to="${p.says[i].last}"><span>${esc(s.text)}</span></li>`).join('')}</ol>\n` : ''}${p.rules ? `    <ul class="rules">${p.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>\n` : ''}${p.words ? `    <p class="words"><b>Words for the children</b>${quoted(p.words)}</p>\n` : ''}${more.length ? `    <details><summary>${more.map(([, n], i) => (i ? n.toLowerCase() : n)).join(', ')}</summary><dl>${more.map(([k, n]) => `<div><dt>${n}</dt><dd>${esc(p[k])}</dd></div>`).join('')}</dl></details>\n` : ''}${p.safety ? `    <p class="safety"><b>Safety</b> ${esc(p.safety)}</p>\n` : ''}  </div>
</section>`;
}
function sheet(l) {
  const line = (k, n, p) => (p[k] ? `<b>${n}:</b> ${esc(p[k])} ` : ''), short = p => `<p>${esc(p.sheet || p.text)}</p>${p.easier ? `<p class="eh">${line('easier', 'Easier', p)}${line('harder', 'Harder', p)}${line('five', 'Group of five', p)}</p>` : ''}`;
  const head = p => `<h2>${esc(p.title)} <span>${p.minutes} min</span></h2>`, plain = p => `<section class="s-plain${p.svgs ? ' s-small' : ''}">${p.svgs ? p.svgs[0] : ''}<div>${head(p)}${short(p)}</div></section>`, drawn = l.parts.filter(p => p.svgs && p.kind !== 'warmup'), at = l.parts.indexOf(drawn[0]);
  return `<div class="sheet"${l.tight ? ' data-tight' : ''} aria-hidden="true">
  <header><div><h1>${esc(l.name)}</h1><p>${l.sportName} · age ${esc(l.age)} · ${esc(l.group)} · ${l.minutes} minutes</p></div><p class="s-brand">courtdraw.app</p></header>
  <p class="s-goal"><b>Goal:</b> ${quoted(l.goal)}</p>
  <p><b>Space:</b> ${esc(l.space)} <b>Equipment:</b> ${esc(l.equipment.map((e, i) => (i ? e[0].toLowerCase() + e.slice(1) : e)).join(', '))}. <b>${METRE}.</b>${l.groups ? ` <b>Groups:</b> ${esc(l.groups)}` : ''}</p>
  ${l.parts.slice(0, at).map(plain).join('')}
  <div class="s-drills">${drawn.map(p => `<section>${p.svgs[p.drawing.size[1] > p.drawing.size[0] * 1.2 ? 1 : 0]}<div>${head(p)}${short(p)}${p.words ? `<p class="eh">${quoted(p.words)}</p>` : ''}</div></section>`).join('')}</div>
  ${l.parts.slice(at).filter(p => !p.svgs).map(plain).join('')}
  <p class="s-safety"><b>Safety.</b> ${l.parts.filter(p => p.safety).map(p => `<b>${p.what}:</b> ${esc(p.safety)}`).join(' ')}</p>
  <p class="s-key"><span class="l-pass">${ballWord(l.sport)}</span> <span class="l-run">run</span> The numbers on the arrows are the order. ${key(l)}</p>
</div>`;
}
// The same for every page here: the switch, the cookie choice, name and picture.
const top = right => `<header class="top"><a href="/" class="brand"><img src="/assets/icons/icon.svg" width="28" height="28" alt="" />CourtDraw</a>${right}</header>`;
const FOOT = `<footer class="foot">${FOLLOW_ROW}<a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/withdraw">Withdraw from contract</a><a href="/privacy.html#cookies" data-cookie-settings>Cookie settings</a><a href="mailto:hello@courtdraw.app">Contact</a></footer>`;
const head = ({ live, address, title, about, from, away }) => `<!DOCTYPE html>
<!-- Made by scripts/lesson-pages.mjs from ${from}: change it there. -->
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
${live ? '' : `  <meta name="robots" content="noindex, nofollow" />
  <script>${away ? `location.replace('${away}');` : `if (/(^|\\.)courtdraw\\.app$/.test(location.hostname)) { document.documentElement.style.display = 'none'; location.replace('/404.html'); }`}</script>
`}  <!-- Google Analytics and Meta load only after "Accept": see src/privacy-choice.js -->
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}</script>
  <script src="/src/privacy-choice.js"></script>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(about)}" />
${live ? `  <link rel="canonical" href="${address}" />\n` : ''}  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(about)}" />
  <meta property="og:image" content="https://courtdraw.app/assets/og-image.png" />
  <link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml" />
  <meta name="theme-color" content="#0a1628" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" media="print" onload="this.media='all'" />
  <link rel="stylesheet" href="/lessons/lesson.css" />
</head>
`;
// What stands on a page of Pro after the warm-up. The plan itself is on the page for PE teachers.
const PRO_PLAN = '/pe-teachers/#pro-plan', trialLine = (today, month, when) => `${today} today, then ${month} every month ${when}.`;
function proBox(l, at, free) {
  const price = proPrices(ROOT), rest = l.parts.filter(p => p.svgs && p.kind !== 'warmup'), drills = rest.filter(p => p.kind === 'drill').length;
  return `<section class="pro-box" id="pro">
    <h2 tabindex="-1">The rest of this lesson comes with Pro</h2>
    <ul class="rules"><li>The whole lesson as a film of one minute</li><li>${drills} drills and the small game, step by step, with words for the children</li><li>The class view: large drawings with a clock</li><li>One page to print</li></ul>
    <div><a class="btn main" href="/login.html?checkout=proMonthly">Start 7 Days Free</a>
    <p class="pro-price">You need a card. <span>${trialLine(...price.euro, 'after 7 days')}</span> Cancel anytime. We e-mail you 3 days before.</p></div>
    <script>
    // In the currency of the visitor: the time zone tells it well enough for "about £5". The
    // day is the one of the page that follows: seven days from now.
    (() => {
      let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* euro */ }
      const country = ${COUNTRIES}.find(c => c[1].test(zone)), prices = ${JSON.stringify(price.of)}, [today, month] = country ? prices[country[0]] : ${JSON.stringify(price.euro)};
      const when = 'from ' + new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      document.querySelector('.pro-price span').textContent = \`${trialLine('${today}', '${month}', '${when}')}\`;
    })();
    </script>
    <p class="pro-more"><a href="${PRO_PLAN}">See everything in Pro</a><a href="/login.html?next=${encodeURIComponent(at)}">I have Pro: sign in</a></p>
    ${free ? `<p>Free and complete: <a class="free" href="/lessons/${l.sport}/${free.slug}/">${esc(free.l.name)}</a></p>` : ''}
  </section>`;
}
// Where the page leads after the last block: the next lesson of the sport, then the next sport.
function nextLink({ to, of, pro, free }, l, kind) {
  const at = to && `/lessons/${to.l.sport}/${to.slug}/`, words = !to ? 'All lessons' : `Next: ${to.l.sport === l.sport ? '' : `${to.l.sport}, `}lesson ${to.l.no}, ${to.l.name}`;
  return `<nav class="next" aria-label="Next lesson"><a class="btn" href="${at || '/lessons/'}">${esc(words)}${pro && kind !== 'rest' && to && !isFree(to.l) ? ' <span class="pro">Pro</span>' : ''}</a>${pro && isFree(l) ? `<a class="btn" href="/lessons/#free">${free - 1} more free lessons</a><p class="small">This lesson is free. Lessons 2 to ${of} of every sport come with <a href="${PRO_PLAN}">Pro</a>.</p>` : ''}</nav>`;
}
// Who the letters are, said once under the first drawing and on the sheet.
const key = l => `A, B, C, D = the players of one group. X = the other team or the defender.${l.groups ? ' From drill 1 on, all six groups play at the same time.' : ''}`;
export function page(l, slug, kind = 'open', free = null, more = {}) {
  const live = LIVE && l.sport !== TEST, address = `https://courtdraw.app/lessons/${l.sport}/${slug}/`, title = `${l.name}: ${l.sportName} Lesson, Age ${l.age} | CourtDraw`, about = `${l.name}: a ${l.minutes}-minute ${l.sportName.toLowerCase()} lesson for ${l.group}, age ${l.age}, with moving drawings and a page to print.`;
  const film = l.parts.filter(p => p.svgs).reduce((n, p) => n + p.read.reduce((a, b) => a + b, 0) + FILM_TITLE + FILM_END, 0), cover = l.parts.filter(p => p.svgs).at(-1);
  const data = { name: l.name, minutes: l.minutes, titleMs: FILM_TITLE, endMs: FILM_END, filmMs: film, session: sessionOf(l), parts: l.parts.map(p => ({ kind: p.kind, title: p.title, minutes: p.minutes, class: p.class, ...(p.svgs && { moves: p.moves, read: p.read, says: p.says }) })) };
  const total = l.minutes;
  const locked = kind === 'locked', pro = locked ? ' <span class="pro">Pro</span>' : '', from = `lessons/data/${l.sport}/${slug}.json`, shown = locked ? l.parts.filter(p => p.kind === 'warmup') : l.parts;
  if (locked) Object.assign(data, { locked: true, parts: data.parts.slice(0, shown.length), session: undefined });
  return `${kind === 'rest' ? head({ live: false, title, about, from, away: './' }) : head({ live, address, title, about, from })}<body>
<div class="screen">
${top(`<a href="/lessons/#${l.sport}">All lessons</a>`)}
<main>
  <div class="intro">
    <div class="intro-words">
      <p class="kicker">${l.sportName}${more.of ? `, lesson ${l.no} of ${more.of}` : ' lesson'}</p>
      <h1>${esc(l.name)}</h1>
      <p class="goal">${quoted(l.goal)}</p>
      <ul class="facts"><li><b>${l.minutes}</b> minutes</li><li>Age <b>${esc(l.age)}</b></li><li><b>${esc(l.group.replace(/ \D+$/, ''))}</b>${esc(l.group.match(/ \D+$/)?.[0] || '')}</li></ul>
    </div>
    <button type="button" class="cover" id="watch" aria-label="Watch the lesson, ${film < 75e3 ? 'about one minute' : `about ${Math.round(film / 6e4)} minutes`}">${cover.svgs[1].replace('role="img"', 'aria-hidden="true"').replace(/ aria-label="[^"]*"/, '').replace('<svg ', '<svg preserveAspectRatio="xMidYMin meet" ')}<span class="cover-go"><i></i><span>Watch the lesson<small>about ${film < 75e3 ? 'one minute' : `${Math.round(film / 6e4)} minutes`}</small></span>${pro}</span></button>
    <div class="do">
      <button type="button" class="btn main" id="show">Show to the class${pro}</button>
      <button type="button" class="btn" id="print">Print${pro}</button>
    </div>${locked ? '\n    <p class="plan-says" role="status"></p>' : ''}
  </div>
  <section class="plan">
    <div>
      <h2>The order</h2>
      <ol class="order">${l.parts.map(p => `<li style="--share:${Math.round(p.minutes / total * 100)}%"><a href="#${shown.includes(p) ? p.id : 'pro'}"><span>${esc(p.title)}</span><b>${p.minutes} min</b></a></li>`).join('')}</ol>
      ${l.times ? `<p class="small">${esc(l.times)}</p>` : ''}
    </div>
    <div>
      <h2>You need</h2>
      <dl class="need"><div><dt>Space</dt><dd>${esc(l.space)}</dd></div><div><dt>Equipment</dt><dd><ul>${l.equipment.map(e => `<li>${esc(e)}</li>`).join('')}</ul></dd></div>${l.groups ? `<div><dt>Groups</dt><dd>${esc(l.groups)}</dd></div>` : ''}<div><dt>Measuring</dt><dd>${METRE}</dd></div></dl>
    </div>
  </section>
  ${shown.map((p, i) => partHtml(p, i, ballWord(p.sport || l.sport), p === l.parts.find(p => p.svgs) && key(l))).join('\n  ')}${locked ? `\n  ${proBox(l, `/lessons/${l.sport}/${slug}/`, free)}` : ''}${more.of ? `\n  ${nextLink(more, l, kind)}` : ''}
</main>
${FOOT}
</div>
${locked ? `<div class="sheet"><h1>${esc(l.name)}</h1><p>The page to print comes with Pro: courtdraw.app</p></div>` : `<dialog id="film" aria-label="Watch the lesson">
  <div class="f-head"><div class="f-marks" aria-hidden="true">${l.parts.filter(p => p.svgs).map(() => '<i><b></b></i>').join('')}</div><p class="f-title" role="status"></p><button type="button" class="btn f-close" aria-label="Close">✕</button></div>
  <div class="f-stage"></div>
  <p class="f-say"></p>
  <div class="f-bar"><button type="button" class="btn f-back">Back</button><button type="button" class="btn main f-play">❚❚ Pause</button><button type="button" class="btn f-next">Next</button></div>
</dialog>
${sheet(l)}`}
<script type="application/json" id="lesson">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="/src/play-motion.js"></script>
<script src="/src/send-link.js"></script>
${locked ? `<script type="importmap">{"imports":{"firebase/app":"${FIREBASE}-app.js","firebase/auth":"${FIREBASE}-auth.js","firebase/firestore":"${FIREBASE}-firestore.js"}}</script>
<script src="/src/kept-session.js"></script>
<script src="/lessons/plan.js"></script>
` : ''}<script src="/lessons/lesson.js"></script>
</body>
</html>
`;
}
const FIREBASE = 'https://www.gstatic.com/firebasejs/10.12.2/firebase';   // the version of the app: a browser that knows the app has it
const FILM_TITLE = 900, FILM_END = 900;   // how long the first picture of a drill stands, and the last one

// ── The list ── every lesson of every sport in its order. The links above it show one
// sport, or the free lessons; without the script they lead to the sport.
const ORDER = ['basketball', 'football', 'volleyball', 'handball', 'badminton', 'tennis', 'pickleball'];
const first = text => text.split(/\. (?=[A-Z])/)[0].replace(/\.$/, ''), and = all => `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
function card({ l, slug }, pro) {
  const p = l.parts.find(p => p.svgs && p.kind === 'drill');
  return `<li${pro && isFree(l) ? ' data-free' : ''}><a class="card" href="/lessons/${l.sport}/${slug}/"><span class="c-pic">${p.svgs.map(plainSvg).join('')}</span>
      <div><p class="what">Lesson ${l.no}${pro ? (isFree(l) ? ' <span class="pro free-tag">Free</span>' : ' <span class="pro">Pro</span>') : ''}</p><h3>${esc(l.name)}</h3><p class="c-goal">${quoted(l.goal)}</p><p class="c-facts"><span>Age ${esc(l.age)}</span><span>${l.minutes} minutes</span><span>${esc(first(l.space).replace(/ \([^)]*\)/g, ''))}</span></p></div></a></li>`;
}
const isFree = l => l.no === 1 || l.sport === TEST;
export function listPage(all, pro = PRO) {
  const first = pro && movingDrill(all.find(x => x.l.sport === ORDER[0] && isFree(x.l))), sports = ORDER.map(s => [s, all.filter(x => x.l.sport === s).sort((a, b) => a.l.no - b.l.no)]).filter(([, x]) => x.length), n = sports.reduce((n, [, x]) => n + x.length, 0);
  const words = and(sports.map(([s]) => SPORTS[s][0].toLowerCase())), title = 'PE Lesson Plans with Moving Drills | CourtDraw', about = `${n} ready-made PE lesson plans for ${words}. Every drill moves, with words for the children, a class view and a page to print.`;
  return `${head({ live: LIVE, address: 'https://courtdraw.app/lessons/', title, about, from: 'the files in lessons/data' })}<body>
<div class="screen">
${top('')}
<main class="all">
  <div class="hello"><div>
    <h1>PE lesson plans with moving drills</h1>
    <p class="goal">${n} ready-made lessons for ${words}. Watch one in a minute, then show it to your class.${pro ? ' The first lesson of every sport is free.' : ''}</p>${pro ? `
    <p class="goal for-free">${PROMISE}</p>
    <div class="do for-free"><a class="btn main" href="${first.at}">Open a free lesson</a><a class="btn" href="#all">All ${n} lessons</a></div>
  </div>
  ${first.html}` : '\n  </div>'}</div>
  <nav class="sports" aria-label="Sport"><a href="#all" aria-current="true">All</a>${pro ? '<a href="#free">Free</a>' : ''}${sports.map(([s]) => `<a href="#${s}">${SPORTS[s][0]}</a>`).join('')}</nav>
${sports.map(([s, x]) => `  <section id="${s}"><h2>${SPORTS[s][0]}</h2>
    <ol class="cards">${x.map(c => card(c, pro)).join('\n    ')}</ol></section>`).join('\n')}
</main>
${FOOT}
</div>
<script>
(() => {
  const links = [...document.querySelectorAll('.sports a, .hello a[href^="#"]')], parts = [...document.querySelectorAll('main > section')];
  const show = () => {
    const free = location.hash === '#free' && !!document.querySelector('[data-free]'), want = free ? 'free' : parts.find(p => '#' + p.id === location.hash)?.id || 'all';
    for (const p of parts) p.hidden = !free && want !== 'all' && p.id !== want;
    document.querySelector('main').classList.toggle('only-free', free);
    for (const a of links) if (a.hash === '#' + want) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  };
  for (const a of links) a.onclick = e => { e.preventDefault(); history.replaceState(null, '', a.hash); show(); };
  addEventListener('hashchange', show);
  show(); if (location.hash) scrollTo(0, 0);
})();
</script>${pro ? `
${DRILL_SCRIPT}` : ''}
</body>
</html>
`;
}

// ── The drill that moves at the top ── of the free lessons here, and of the page for PE
// teachers: for who comes from an ad and has not seen a lesson yet. A tap opens the lesson.
// The numbers, for every page that names them: one lesson of every sport is free.
export const inWords = n => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] || String(n);
export const FREE = ORDER.length;
export const PROMISE = `Every drill moves. Watch a lesson in one minute, show it to your class, print it. ${inWords(FREE)} are free.`;
export function movingDrill({ l, slug }) {
  const p = l.parts.find(p => p.svgs && p.kind === 'drill'), at = `/lessons/${l.sport}/${slug}/`;
  const html = `<div class="picture">
    <div class="stage"><a class="device drill" href="${at}" aria-label="Open the lesson ${esc(l.name)}">${plainSvg(p.svgs[0]).replace('<svg class="upright" ', '<svg data-moves="" ')}</a><button type="button" id="hero-again">▶ Play again</button></div>
    <div class="says"><div class="hero-say">${p.says.map(s => `<p data-from="${s.beat}" data-to="${s.last}">${esc(s.say)}</p>`).join('')}</div></div>
    <script type="application/json" id="hero-moves">${JSON.stringify({ play: `${l.sport}/${slug}`, ...p.moves, read: p.read })}</script>
  </div>`;
  return { at, html };
}
const plainSvg = s => s.replace('role="img"', 'aria-hidden="true"').replace(/ aria-label="[^"]*"/, '');
// As on the homepage, but one sentence here is a pass and the run after it; what is watched
// is the drawing alone.
export const DRILL_SCRIPT = [["i === now.at", "now.at >= p.dataset.from && now.at <= p.dataset.to"], ['{ threshold: 0.5 }).observe(picture)', "{ threshold: 0.35 }).observe(picture.querySelector('.device'))"]].reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error('lesson-pages: the script of the moving play has changed'); return s.replace(a, () => b); }, MOVING_SCRIPT);
// The free lesson of every sport, for the page for PE teachers: its sport, where it stands,
// its name, and its first drill as a picture, the flatter one of the two.
export const freeLessons = root => { const all = lessonsOf(root); return ORDER.map(s => { const x = all.find(({ l }) => l.sport === s && l.no === 1), p = x.l.parts.find(p => p.svgs && p.kind === 'drill'), box = s => s.match(/viewBox="0 0 (\S+) (\S+)"/), flat = s => box(s)[1] / box(s)[2]; return { ...x, at: `/lessons/${s}/${x.slug}/`, svg: plainSvg(p.svgs.reduce((a, b) => (flat(b) > flat(a) ? b : a))) }; }); };
// How the drawings look, for a page that has not lesson.css.
export const drawingStyle = (root, under) => { const css = fs.readFileSync(path.join(root, 'lessons/lesson.css'), 'utf8').match(/\/\* ── The drawing[^\n]*\n([\s\S]*?)\n\/\* ── /)[1]; return css.replace(/\/\*[\s\S]*?\*\/\n?/g, '').replace(/([^{}]+)(\{[^}]*\})/g, (_, names, rule) => `${names.split(',').map(n => `${under} ${n.trim()}`).join(', ')} ${rule}\n`).trim(); };

function lessonsOf(root, note = () => {}) {
  const at = path.join(root, 'lessons/data');
  return fs.readdirSync(at).sort().flatMap(sport => fs.readdirSync(path.join(at, sport)).filter(f => f.endsWith('.json')).sort().map(f => {
    const slug = f.slice(0, -5), lesson = JSON.parse(fs.readFileSync(path.join(at, sport, f), 'utf8'));
    if (lesson.sport !== sport) throw new Error(`${sport}/${f} says it is ${lesson.sport}`);
    const l = build(lesson); l.notes.forEach(n => note(`${sport}/${slug}: ${n}`));
    return { l, slug };
  }));
}
export function files(root = ROOT, note = () => {}, pro = PRO) {
  const all = lessonsOf(root, note), listed = all.filter(({ l }) => l.sport !== TEST);
  for (const sport of new Set(listed.map(({ l }) => l.sport))) {
    const no = listed.filter(({ l }) => l.sport === sport).map(({ l }) => l.no).sort();
    if (no.some((n, i) => n !== i + 1)) throw new Error(`the lessons of ${sport} are not numbered 1 to ${no.length}: ${no}`);
  }
  const row = ORDER.flatMap(s => listed.filter(x => x.l.sport === s).sort((a, b) => a.l.no - b.l.no));
  return [['lessons/index.html', listPage(listed, pro)], ...all.flatMap(({ l, slug }) => {
    const at = `lessons/${l.sport}/${slug}/`, more = l.sport === TEST ? {} : { to: row[row.findIndex(x => x.l === l) + 1], of: row.filter(x => x.l.sport === l.sport).length, pro, free: row.filter(x => isFree(x.l)).length };
    if (!pro || isFree(l)) return [[`${at}index.html`, page(l, slug, 'open', null, more)]];
    return [[`${at}index.html`, page(l, slug, 'locked', listed.find(x => x.l.sport === l.sport && isFree(x.l)), more)], [`${at}rest.html`, page(l, slug, 'rest', null, more)]];
  })];
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const [f, text] of files(ROOT, n => console.log(`note: ${n}`))) {
  fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, f), text);
  console.log(f);
}
