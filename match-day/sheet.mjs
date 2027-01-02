// Match Day: the sheet. One drawing for the printer and for the picture, and the
// link that carries it. A sheet is what the coach saw, not how it was made: an
// old link shows the same plan when plan.mjs has changed.
//
//   { game, formation, periods, minutes, changes, names, notes, courts }
//   courts  for each block a name or null for each spot; notes as in teams.mjs.
//           trained: who has the tick for the front row, never in a link; uncontested.
//           In sets also liberos and allSets, when they are there, and with rotations:
//           true all that is said about them: see SPORTS in teams.mjs. By lines there
//           are no courts and no notes, but lines: see lineSheet() in lines.mjs
import { GAMES, MOST, SPORTS, isTime, liberosOf, onPage, setAllSets, roomFor, sportOf, spotsOf, titleOf, rotatedBy, rolesOf } from './teams.mjs';
import { countWords, goalWords, lineBlocks, linePlayers, lineSheet, unitWords } from './lines.mjs';
import { marksOf, rotationsOf, setsOf } from './rotations.mjs';
import { blocksFrom, blocksOf, frontMissing, lengthOf, minutes, schedule, shortTime, sureOf, timeThere } from './schedule.mjs';

export function sheetOf(s) {
  if (s.units) return { game: s.game, formation: s.formation, periods: s.periods, minutes: s.minutes, changes: 0, names: s.names, notes: [], lines: lineSheet(s) };
  const { game, formation, periods, changes, names } = s, length = lengthOf(s), blocks = blocksOf(s);
  const notes = names.map(name => ({ name, ...timeThere(s, name) })).filter(x => x.from || x.to < blocks)
    .map(x => ({ name: x.name, from: x.from * length, to: x.to < blocks ? x.to * length : null, noDouble: false }));
  return { game, formation, periods, minutes: s.minutes, changes, names, notes, courts: schedule(s).blocks.map(b => b.court), ...(s.allSets ? { allSets: true } : {}), ...(s.liberos ? { liberos: s.liberos } : {}), ...(s.rotations ? { ...given(rotatedBy(s)), ...(s.bySetter ? { bySetter: true } : {}), rotations: true } : {}), ...(s.trained ? { trained: s.trained } : {}), ...(s.onlyProp ? { onlyProp: s.onlyProp } : {}), ...(s.onlyHooker ? { onlyHooker: s.onlyHooker } : {}), ...(s.uncontested ? { uncontested: true } : {}) };
}
const given = lists => Object.fromEntries(Object.entries(lists).filter(([, list]) => list.length));
// What there is to read on it: { title, blocks, players }, who is only in goal last.
export function readSheet(x) {
  if (x.lines) {
    const all = linePlayers(x, x.lines), title = `${titleOf(x)}, ${x.periods} × ${x.minutes} minutes${sportOf(x).units === 'choice' ? ', by lines' : ''}`;
    // When no period differs, the lines are there once. (On the plan each period stays, to be changed.)
    const { orders } = x.lines, once = orders.length > 1 && orders.every(o => o.join('\n') === orders[0].join('\n'));
    const blocks = once ? lineBlocks(x, { ...x.lines, orders: [orders[0]] }).map(b => ({ ...b, head: b.first ? 'All periods' : '' })) : lineBlocks(x, x.lines);
    return { title, blocks, players: [...all.filter(p => !p.keeper), ...all.filter(p => p.keeper)] };
  }
  const length = lengthOf(x), all = blocksOf(x), goal = sportOf(x).keeper, { sets } = sportOf(x), sure = x.courts.slice(0, sureOf(x));
  const players = x.names.map(name => {
    const total = sure.filter(c => c.includes(name)).length, inGoal = goal ? x.courts.filter(c => c[0] === name).length : 0, { from, to } = timeThere(x, name);
    return { name, total: total * length, goal: inGoal * length, keeper: !!inGoal && inGoal === total, notes: [from ? `from ${shortTime(x, from)}` : '', to < all ? `until ${shortTime(x, to)}` : '', rolesOf(x, name).join(' and ')].filter(Boolean), ...(liberosOf(x).includes(name) ? { libero: true } : {}) };
  }), last = p => p.keeper || !!p.libero;
  return {
    title: `${titleOf(x)}, ${!sets ? `${x.periods} × ${x.minutes} minutes` : `${x.allSets ? '' : 'best of '}${x.periods} sets`}`,
    blocks: blocksFrom(x, x.courts), players: [...players.filter(p => !last(p)), ...players.filter(last)],
  };
}

// ── The link ─────────────────────────────────────────────────────────────────
// A shirt number, or initials: "7 Sam" is 7, "Mary Ann" is MA. When two would be the
// same, both show one letter more, Anna and Ali are An and Al. Never a whole name, and
// never the name of somebody else; what is still the same gets a number: An, An2.
export function withoutNames(names) {
  const taken = new Set(), words = names.map(name => (/^\d{1,3}(?=\s|$)/.test(name) ? null : name.match(/\p{L}+/gu)?.slice(0, 3) ?? null)), big = text => text.toUpperCase();
  const short = names.map((name, i) => (words[i] ? words[i].map(w => big([...w][0])).join('') : name.match(/^\d{1,3}(?=\s|$)/)?.[0] ?? '?')), known = new Set(words.flatMap(all => (all?.length === 1 ? [big(all[0])] : [])));
  return names.map((name, i) => {
    let label = short[i]; const letters = words[i] && [...words[i][0]];
    if (letters?.length > 1 && short.filter(x => x === label).length > 1) { const longer = big(letters[0]) + letters[1].toLowerCase() + label.slice(1); if (!known.has(big(longer))) label = longer; }
    let one = label; for (let k = 2; taken.has(one); k++) one = /\d$/.test(label) ? `${label} (${k})` : `${label}${k}`;
    taken.add(one);
    return one;
  });
}
export function relabel({ trained, onlyProp, onlyHooker, ...x }, labels) {
  const to = name => (name === null ? null : labels[x.names.indexOf(name)]);
  if (x.lines) return { ...x, names: labels, lines: { ...x.lines, keeper: to(x.lines.keeper), other: to(x.lines.other), orders: x.lines.orders.map(o => o.map(to)) } };
  return { ...x, names: labels, notes: x.notes.map(n => ({ ...n, name: to(n.name) })), courts: x.courts.map(c => c.map(to)), ...(x.liberos ? { liberos: x.liberos.map(to) } : {}), ...given(Object.fromEntries(Object.entries(rotatedBy(x)).map(([key, list]) => [key, list.map(to)]))) };
}

// Numbers of a few bits each, then the names, as letters that every messenger
// leaves in a link, and two at the end that show when a part is missing.
// Links are out there: the order of the games and formations stays. The first four
// games keep the link of the beginning, which has room for eight; the others have
// one with room for 64, and those in sets a third kind, with sets for minutes.
// A fourth one carries lines, and a fifth one sets with their rotations.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', NOBODY = 31, OLDEST = 4;
const sum = text => { let h = 7; for (const c of text) h = (h * 31 + c.charCodeAt(0)) % 1296; return h.toString(36).padStart(2, '0'); };
const kindOf = (game, lines, rotations) => (lines ? 4 : SPORTS[GAMES[game].sport].sets ? (rotations ? 5 : 3) : Object.keys(GAMES).indexOf(game) < OLDEST ? 1 : 2);
export function pack(x) {
  let bits = '';
  const put = (n, size) => { bits += n.toString(2).padStart(size, '0'); }, who = name => (name === null ? NOBODY : x.names.indexOf(name)), ending = () => {
    for (const byte of new TextEncoder().encode(x.names.join('\n'))) put(byte, 8);
    const text = bits.match(/.{1,6}/g).map(b => LETTERS[parseInt(b.padEnd(6, '0'), 2)]).join('');
    return text + sum(text);
  }, length = lengthOf(x), game = Object.keys(GAMES).indexOf(x.game);
  const kind = kindOf(x.game, x.lines, x.rotations), inSets = kind === 3 || kind === 5;
  put(kind, 4); put(game, kind === 1 ? 3 : 6);
  put(Object.keys(GAMES[x.game].formations).indexOf(x.formation), 4);
  if (kind === 4) {
    const { count, forwards, keeper, other, share, orders } = x.lines;
    put(x.periods, 3); put(x.minutes, 6); put(count[0], 3); put(count[1], 3); put(+share, 1); put(forwards, 5); put(who(keeper), 5); put(who(other), 5); put(x.names.length, 5); for (const name of orders.flat()) put(who(name), 5);
    return ending();
  }
  put(x.periods, 3); if (inSets) { put(x.changes, 1); put(+!!x.allSets, 1); put(liberosOf(x).length, 2); for (const name of liberosOf(x)) put(who(name), 5); } else { put(x.minutes, 6); put(x.changes, 3); }
  if (kind === 5) { put(+!!x.bySetter, 1); for (const list of Object.values(rotatedBy(x))) { put(list.length, 5); for (const name of list) put(who(name), 5); } }
  if (sportOf(x).front) put(+!!x.uncontested, 1);
  put(x.names.length, 5); put(x.notes.length, 5);
  for (const n of x.notes) { put(who(n.name), 5); put(n.from / length, 5); put(n.to === null ? blocksOf(x) : n.to / length, 5); }
  for (const name of x.courts.flat()) put(who(name), 5);
  return ending();
}
// The sheet, or null: cut short, changed, or not ours. It comes from anybody.
export function unpack(packed) {
  const text = packed.slice(0, -2);
  if (packed.length > 4000 || !/^[\w-]{8,}$/.test(packed) || sum(text) !== packed.slice(-2)) return null;
  const bits = [...text].map(c => LETTERS.indexOf(c).toString(2).padStart(6, '0')).join('');
  let at = 0; const take = size => { const n = parseInt(bits.slice(at, at + size) || '0', 2); at += size; return n; };
  const link = take(4), game = Object.keys(GAMES)[take(link === 1 ? 3 : 6)];
  if (!game || (link === 4 ? !sportOf({ game }).units : kindOf(game, null, link === 5) !== link || sportOf({ game }).units === 'always')) return null;
  const formation = Object.keys(GAMES[game].formations)[take(4)];
  if (formation === undefined) return null;
  if (link === 4) return unpackLines({ game, formation }, take, () => { const bytes = []; while (at + 8 <= bits.length) bytes.push(take(8)); return new TextDecoder().decode(new Uint8Array(bytes)).split('\n'); });
  let x = { game, formation, periods: take(3) }, liberos = [];
  if (link === 3 || link === 5) { x = setAllSets({ ...x, minutes: 1, changes: take(1) }, take(1)); liberos = Array.from({ length: take(2) }, () => take(5)); } else x = { ...x, minutes: take(6), changes: take(3) };
  const bySetter = link === 5 && take(1), turns = link === 5 ? Object.keys(rotatedBy(x)).map(key => [key, Array.from({ length: take(5) }, () => take(5))]) : [];
  if (sportOf(x).front && take(1)) x = { ...x, uncontested: true };
  const count = take(5), late = take(5);
  if (!isTime(x) || !count || count > MOST || late > count) return null;
  const blocks = blocksOf(x), length = lengthOf(x), notes = Array.from({ length: late }, () => [take(5), take(5), take(5)]);
  const courts = Array.from({ length: blocks }, () => spotsOf(x).map(() => take(5)));
  const bytes = []; while (at + 8 <= bits.length) bytes.push(take(8));
  const names = new TextDecoder().decode(new Uint8Array(bytes)).split('\n'), known = i => i < count;
  if (names.length !== count || new Set(names).size !== count || names.some(n => !n.trim() || n.length > 40)) return null;
  if (!notes.every(([p, from, to]) => known(p) && from < to && to <= blocks) || new Set(notes.map(n => n[0])).size !== late) return null;
  if (!courts.every(c => c.every(i => i === NOBODY || known(i)) && new Set(c.filter(known)).size === c.filter(known).length)) return null;
  if (liberos.length > 2 || (liberos.length && !GAMES[game].libero) || !liberos.every(i => known(i) && !courts.flat().includes(i)) || new Set(liberos).size !== liberos.length) return null;
  const [setters, relieved, servedFor] = turns.map(([, list]) => list);
  if (turns.some(([, list]) => !list.every(i => known(i) && !liberos.includes(i)) || new Set(list).size !== list.length) || (relieved?.length && !liberos.length) || servedFor?.some(i => !relieved.includes(i)) || setters?.length > count) return null;
  return { ...x, names, courts: courts.map(c => c.map(i => (i === NOBODY ? null : names[i]))), notes: notes.map(([p, from, to]) => ({ name: names[p], from: from * length, to: to === blocks ? null : to * length, noDouble: false })), ...(liberos.length ? { liberos: liberos.map(i => names[i]) } : {}), ...given(Object.fromEntries(turns.map(([key, list]) => [key, list.map(i => names[i])]))), ...(bySetter ? { bySetter: true } : {}), ...(link === 5 ? { rotations: true } : {}) };
}

function unpackLines(what, take, rest) {
  const x = { ...what, periods: take(3), minutes: take(6), changes: 0 }, count = [take(3), take(3)], share = !!take(1), forwards = take(5), keeper = take(5), other = take(5), n = take(5), skaters = n - (other === NOBODY ? 1 : 2);
  if (!isTime(x) || count.some(c => c < 1 || c > 4) || !n || n > MOST || skaters < 0 || forwards > Math.min(skaters, 3 * count[0]) || keeper >= n || (other !== NOBODY && other >= n) || other === keeper) return null;
  const orders = Array.from({ length: share ? x.periods : 1 }, () => Array.from({ length: skaters }, () => take(5))), names = rest();
  if (names.length !== n || new Set(names).size !== n || names.some(name => !name.trim() || name.length > 40)) return null;
  if (!orders.every(o => new Set([...o, keeper, ...(other === NOBODY ? [] : [other])]).size === n && o.every(i => i < n))) return null;
  return { ...x, names, notes: [], lines: { count, forwards, keeper: names[keeper], other: other === NOBODY ? null : names[other], share, orders: orders.map(o => o.map(i => names[i])) } };
}

// Of the front row, below the drawing: nothing for sports without one.
export const frontLine = x => (x.uncontested ? 'Uncontested scrums.' : sportOf(x).front ? frontMissing(x, x.courts)?.words ?? '' : '');
// Who serves first is decided at the net, and changes with every set.
export const SERVE = ['We serve first: P1 serves.', 'They serve first: P2 serves.'];
export const lineWords = x => [...goalWords(x, x.lines), `${countWords(x.lines.count)} take turns.`, ...(readSheet(x).blocks[0]?.over.length ? [`In no line: ${readSheet(x).blocks[0].over.join(', ')}`] : []), ...turnWords(x)];
// Who fills an open place, for the whole sheet at once.
function turnWords(x) {
  const stays = readSheet(x).blocks.flatMap(b => b.unit.open.map(o => o.stays)); if (!stays.some(Boolean)) return [];
  return [`By turns: ${stays.every(t => /^(Each|Stays)/.test(t)) ? 'who comes in stays' : 'most who come in stay'} on for a second turn.`];
}
export const liberoLine = x => (x.liberos?.length ? `Libero: ${x.liberos.join(', ')}` : '');
export const setsWords = x => (x.allSets ? 'Sets' : `Sets (${(x.periods + 1) / 2} of ${x.periods} are certain)`);

// ── The drawing ──────────────────────────────────────────────────────────────
// In points. It fits on A4 and on US Letter, so nobody has to choose, also with the
// wide margins of an iPhone: on A4 they leave 509 of the width, and on Letter 657 of
// the height for a sheet that Safari draws 1.026 times as large. So 600 leaves clear
// room. Times and names in the changes never have less than 14 points; with very many
// changes they go on on a second page.
export const PAPER = { width: 506, height: 600 };
// Sizes to try, with the room between two rows. COURT: how high the court may be, for
// one that is shown from end to end.
const SIDE = 190, COURT = 236, GAP = 16, FOOT = 18, FONT = 'Helvetica, Arial, sans-serif', SIZES = [[21, 16], [19.5, 14], [18, 13], [16.5, 12], [15, 11], [14, 10], [14, 6]];
const clean = text => String(text).replace(/[\p{Cc}\p{Cs}\ufffe\uffff]/gu, '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// court: the drawing of the page, { box, inside }; measure(text, size, bold): its width.
// The minutes stand beside the changes, below the court. With many players they would
// be too small there: then they stand in two columns, or below everything in two to
// four. The best sheet has the fewest pages, then no name cut for want of columns, and
// then the largest changes.
// toFill: empty lines for the team, the opponent and the date, if there is room.
// club: { name, logo, ratio } of a coach whose club is known on this device. It has a band along
// the lower edge, as on a picture of the board; the sheet above it is a little lower.
const LEAST = 9, FILL = 26, BAND = 26;
const isLogo = logo => /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml);base64,[a-z\d+/=]+$/i.test(logo ?? '');   // nothing is fetched for a sheet
export function clubOf(look) {
  const name = typeof look?.clubName === 'string' ? look.clubName.trim() : '', logo = isLogo(look?.logoUrl) ? look.logoUrl : '';
  return look?.uid && (name || logo) ? { name, logo } : null;
}
function bandOf({ name, logo, ratio = 99 }, measure) {
  const { write, cut } = penOf(measure), { width: W, height: H } = PAPER, top = H - BAND, high = BAND * 0.7, wide = logo ? Math.min(BAND * 5, high * ratio) : 0;
  return `<g class="club"><rect x="0" y="${top}" width="${W}" height="${BAND}" fill="#737373"/>${logo ? `<image x="${round(BAND / 3)}" y="${round(top + BAND * 0.15)}" width="${round(wide)}" height="${round(high)}" preserveAspectRatio="xMinYMid meet" href="${logo}"/>` : ''}${write(W - BAND / 3, top + BAND / 2 + 4.2, cut(name, 12, true, W - wide - BAND), 12, { bold: true, end: 'end', white: true })}</g>`;
}
export function drawSheet(x, court, measure, { toFill = false, club = null } = {}) {
  const H = PAPER.height - (club ? BAND + 2 : 0), best = down => [[1, true], [2, true], [2], [3], [4]].map(([columns, beside]) => drawWith(x, court, measure, columns, !!beside, down, H)).filter(Boolean).reduce((a, b) => ((b.pages.length - a.pages.length || b.cramped - a.cramped || a.size - b.size) < 0 ? b : a));
  const plain = best(0), filled = toFill && plain.pages.length === 1 ? best(FILL) : null;
  const pages = [...(filled?.pages.length === 1 ? filled : plain).pages, ...(x.rotations ? rotationsOf(x).map(one => drawRotations(x, one, measure, H)) : [])];
  return club ? pages.map(page => page + bandOf(club, measure)) : pages;
}
// To write, to cut what is too long, and lines.
const round = v => Math.round(v * 100) / 100;
function penOf(measure) {
  const write = (px, y, text, size, { bold = false, end = '', white = false } = {}) => (text === '' ? '' : `<text x="${round(px)}" y="${round(y)}" font-size="${size}"${bold ? ' font-weight="700"' : ''}${end ? ` text-anchor="${end}"` : ''}${white ? ' fill="#fff"' : ''}>${clean(text)}</text>`);
  const rule = (x1, y, x2, wide) => `<path d="M${round(x1)} ${round(y)}H${round(x2)}" stroke="#000" stroke-width="${wide}"/>`;
  const cut = (text, size, bold, room) => {
    if (measure(text, size, bold) <= room) return text;
    let all = [...text]; while (all.length > 1 && measure(`${all.join('').trim()}…`, size, bold) > room) all.pop();
    return `${all.join('').trim()}…`;
  };
  return { write, rule, cut };
}
// A sheet with the rotations of one set: two courts beside each other, the net on top.
// Who serves has a black mark, the setter an S and the libero an L.
function drawRotations(x, one, measure, H) {
  const { write, rule, cut } = penOf(measure), { width: W } = PAPER, page = [], { rows, courts, words } = one, apart = 26, wide = (W - apart) / 2, lines = [];
  for (const w of words) for (const word of w.split(' ')) { const line = `${lines.at(-1) ?? ''} ${word}`.trim(); if (!lines.length || word === w.split(' ')[0] || measure(line, 11, false) > W) lines.push(word); else lines[lines.length - 1] = line; }
  const top = 60, foot = H - FOOT - 14 * lines.length, step = (foot - top) / Math.ceil(courts.length / 2), high = Math.min(120, step - 42);
  const who = marksOf(one), title = `Rotations, ${setsOf(one)}`;
  page.push(write(0, 20, 'Match Day', 22, { bold: true }), write(W, 20, readSheet(x).title, 12, { bold: true, end: 'end' }), rule(0, 29, W, 1.5), write(0, 47, title, 14, { bold: true }), write(W, 47, cut(who, 12, false, W - measure(title, 14, true) - 20), 12, { end: 'end' }));
  courts.forEach((c, k) => {
    const x0 = (k % 2) * (wide + apart), y0 = top + Math.floor(k / 2) * step, y1 = y0 + 21, cell = wide / Math.max(...rows.map(r => r.length)), half = high / 2;
    page.push(write(x0, y0 + 14, c.head, 14, { bold: true }), write(x0 + wide, y0 + 14, c.note, 11, { end: 'end' }), `<rect x="${round(x0)}" y="${round(y1)}" width="${round(wide)}" height="${round(high)}" fill="none" stroke="#000"/>`, rule(x0 - 5, y1, x0 + wide + 5, 4), `<path d="M${round(x0)} ${round(y1 + half)}H${round(x0 + wide)}" stroke="#000" stroke-width="0.75" stroke-dasharray="4 3"/>`);
    rows.forEach((row, r) => row.forEach((pos, i) => {
      const p = c.spots.find(s => s.pos === pos), mid = x0 + wide / 2 + (i - (row.length - 1) / 2) * cell, y = y1 + r * half + half / 2, tag = [pos, p.serves ? 'serves' : '', p.setter ? 'S' : '', p.libero ? 'L' : ''].filter(Boolean).join(' '), long = measure(tag, 10, true) + 8; let size = 18;
      while (size > 10 && measure(p.name ?? '', size, true) > cell - 6) size -= 0.5;
      if (p.serves) page.push(`<rect x="${round(mid - long / 2)}" y="${round(y - 19)}" width="${round(long)}" height="14" rx="3" fill="#000"/>`);
      page.push(write(mid, y - 8.4, tag, 10, { bold: p.serves, end: 'middle', white: p.serves }), write(mid, y + 12, p.name === null ? '–' : cut(p.name, size, true, cell - 6), size, { bold: true, end: 'middle' }));
    }));
    page.push(write(x0, y1 + high + 13, cut(c.said, 11, false, wide), 11));
  });
  lines.forEach((line, i) => page.push(write(0, foot + 10 + i * 14, line, 11)));
  page.push(write(W, H - 3, 'courtdraw.app/match-day', 9, { end: 'end' }));
  return page.join('');
}
// { pages, size, cramped } with the size of the changes, or null when it does not work like that.
function drawWith(x, court, measure, columns, beside, lower, H) {
  const { title, blocks, players } = readSheet(x), { width: W } = PAPER, n = round, { write, rule, cut } = penOf(measure);

  // The changes, in one size: rows with their height. In sets the first one is a row
  // too: who starts each set and who is on the bench, and in the middle who comes for whom.
  const { sets } = sportOf(x), { lines } = x, listed = sets ? blocks : blocks.slice(1);
  // Lines and pairs, one period below the other. When that is too much, those that
  // stay as they were share one row.
  const lineRows = short => blocks.flatMap((b, i) => {
    const before = blocks.find(o => o.period === b.period - 1 && o.time[0] === b.time[0]), as = o => JSON.stringify(o.unit.players.map(p => p.name).concat(...o.unit.open.map(h => h.by))), stays = q => { const o = blocks.find(r => r.period === q.period - 1 && r.time[0] === q.time[0]); return !!o && as(o) === as(q); };
    const starts = i === 0 || blocks[i - 1].period !== b.period, still_ = starts && short ? blocks.filter(q => q.period === b.period && stays(q)) : [];
    return [...(starts && lines.orders.length > 1 ? [{ heading: b.head }] : []), ...(still_.length && b.moved ? [{ heading: `As before: ${unitWords(still_.map(q => q.unit))}`, small: true }] : []), ...(short && before && stays(b) ? [] : [{ ...b, time: [b.time[0], ''] }])];
  });
  const kindsOf = (b, size, room) => (lines ? [['', b.unit.players.map(p => ({ name: p.name, pos: p.pos, bold: !b.period || p.moved }))], ...b.unit.open.map(o => ['', [{ name: `${o.pos} by turns:`, end: true }, ...o.by.map(name => ({ name }))]])]
    : !sets ? [['IN', b.in], ['OUT', b.out.map(name => ({ name }))], ['MOVE', b.moves]]
    : b.six ? [['ON', b.six.filter(p => p.name !== null)], ['BENCH', b.bench.map(name => ({ name }))], ...(x.liberos?.length ? [['', [{ name: 'Libero:', end: true }, ...x.liberos.map(name => ({ name }))]]] : [])] : [['IN', b.pairs.map(p => ({ name: p.name, pos: `for ${p.out === null ? 'nobody' : cut(p.out, size, false, room * 0.4)}` }))]]);
  const changesIn = (size, apart, width, list = listed) => {
    const second = Math.max(14, size * 0.8), high = size * 1.24, big = size * 1.3, times = Math.max(...list.filter(b => !b.heading).map(b => Math.max(measure(b.time[0], big, true), measure(b.time[1], second, true)))) + 12;
    const word = lines ? 0 : measure(sets ? 'BENCH' : 'MOVE', size * 0.7, true) + 8, room = width - times - word, small = size * 0.72;
    return list.map(b => {
      if (b.heading) return { height: b.small ? size + apart : size + apart + 6, draw: (x0, y) => write(x0, y + size + (b.small ? 0 : 3), cut(b.heading, b.small ? 14 : size, !b.small, width), b.small ? 14 : size, { bold: !b.small }) };
      const lines = [];
      for (const [kind, all] of kindsOf(b, size, room)) {
        const after = b.pairs?.length ? size : small; let left = room, first = true, line = null;
        all.forEach((p, i) => {
          const bold = p.bold ?? (kind === 'IN' || kind === 'ON'), pos = p.pos ? ` ${p.pos}` : '', tail = `${pos}${i < all.length - 1 && !p.end ? ',' : ''}`, wide = measure(tail, after, false), name = cut(p.name, size, bold, room - wide - 4), all_ = measure(name, size, bold) + wide;
          if (!line || all_ > left) { line = { kind: first ? kind : '', parts: [] }; lines.push(line); left = room; first = false; }
          line.parts.push({ at: room - left, name, bold, tail, tailSize: after, after: measure(name, size, bold) });
          left -= all_ + size * 0.35;
        });
      }
      const timeHigh = big + (b.time[1] ? second * 1.3 : 0), height = Math.max(timeHigh, (lines.length || 1) * high) + apart;
      const draw = (x0, y) => [
        write(x0, y + big * 0.98, b.time[0], big, { bold: true }), b.time[1] ? write(x0, y + big + second * 1.13, b.time[1], second, { bold: true }) : '',
        ...(lines.length ? lines.map((l, i) => { const base = y + size + i * high; return [l.kind ? write(x0 + times, base, l.kind, size * 0.7, { bold: true }) : '', ...l.parts.map(p => write(x0 + times + word + p.at, base, p.name, size, { bold: p.bold }) + write(x0 + times + word + p.at + p.after, base, p.tail, p.tailSize).replace('<text ', '<text xml:space="preserve" '))].join(''); }) : [write(x0 + times, y + size, 'No change', size)]),
        rule(x0, y + height - apart * 0.42, x0 + width, 0.75),
      ].join('');
      return { height, draw };
    });
  };

  const top = 58 + lower, left = W - SIDE - GAP, end = H - FOOT, still = !sets && !lines && (blocks.length < 2 || blocks.slice(1).every(b => !b.in.length && !b.out.length && !b.moves.length));
  const high = rows => rows.reduce((sum_, r) => sum_ + r.height, 0);
  // Below everything: as many rows of minutes as the columns ask for.
  const perColumn = Math.ceil(players.length / columns), LOW = LEAST / 0.74, floor = beside ? end : end - 22 - perColumn * LOW;
  let rows = [], list = listed, type = SIZES[0][0];
  if (!still) for (const all of lines ? [lineRows(false), lineRows(true)] : [listed]) { list = all; for (const [size, apart] of SIZES) { type = size; rows = changesIn(size, apart, left, list); if (high(rows) <= floor - top) break; } if (high(rows) <= floor - top) break; }
  const page = [], pages = [page];
  const head = (to, more) => to.push(write(0, 20, 'Match Day', 22, { bold: true }), write(W, 20, title, 12, { bold: true, end: 'end' }), rule(0, 29, W, 1.5), write(0, 46 + lower, more, 12, { bold: true }));
  if (lower) for (const [word, from, to] of [['Team', 0, 190], ['Opponent', 200, 390], ['Date', 400, W]]) page.push(write(from, 49, word, 10), rule(from + measure(word, 10, false) + 5, 50, to, 0.5));
  head(page, lines ? 'Lines' : sets ? 'Sets' : 'Changes');
  let y = top, to = page;
  if (still) page.push(write(0, y + 14, 'Nobody changes.', 14));
  const fits = high(rows) <= floor - top;
  if (fits) for (const r of rows) { page.push(r.draw(0, y)); y += r.height; }
  else {
    const wide = changesIn(14, 10, W, list);
    rows.forEach((r, i) => {
      let use = to === page ? r : wide[i];
      if (y + use.height > (to === page ? floor : end)) { to = []; pages.push(to); head(to, `${lines ? 'Lines' : sets ? 'Sets' : 'Changes'}, page ${pages.length}`); y = 58; use = wide[i]; }
      to.push(use.draw(0, y)); y += use.height;
    });
    page.push(write(0, H - 3, lines ? 'The other periods are on page 2.' : sets ? 'The other sets are on page 2.' : 'The changes go on on page 2.', 10, { bold: true }));
  }

  // On the right: the start on the court, the bench, and the minutes.
  const x0 = W - SIDE, spots = spotsOf(x), start = blocks[0], courtWide = Math.min(SIDE, COURT * court.box[2] / court.box[3]), courtHigh = courtWide * court.box[3] / court.box[2], x1 = x0 + (SIDE - courtWide) / 2;
  page.push(write(x0, 46 + lower, lines ? 'Line 1 and pair 1' : sets ? 'Set 1' : 'Start', 12, { bold: true }), `<svg x="${n(x1)}" y="${54 + lower}" width="${n(courtWide)}" height="${n(courtHigh)}" viewBox="${court.box.join(' ')}">${court.inside.replace(/<rect width="1000"[^>]*>(<\/rect>)?/, '').replace(/fill="(?!none|white)[^"]*"/g, 'fill="none"').replace(/"white"/g, '"#000"')}</svg>`);
  spots.forEach((spot, i) => {
    const at = onPage(x.game, spot), cx = x1 + courtWide * at.left / 100, cy = 54 + lower + courtHigh * at.top / 100 - 3, name = start.court[i], shown = name === null ? '' : cut(name, 9.5, true, roomFor(x, i) / 100 * courtWide), wide = measure(shown, 9.5, true) + 4;
    page.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="10" fill="#fff" stroke="#000" stroke-width="1.5"${name === null ? ' stroke-dasharray="3 2"' : ''}/>`, write(cx, cy + 2.8, spot[0], 8, { bold: true, end: 'middle' }));
    if (shown) page.push(`<rect x="${n(cx - wide / 2)}" y="${n(cy + 10.5)}" width="${n(wide)}" height="11" fill="#fff"/>`, write(cx, cy + 19.5, shown, 9.5, { bold: true, end: 'middle' }));
  });
  let down = 54 + lower + courtHigh + 16;
  // Never more than five lines, so that the minutes below keep their room.
  const each = SIDE / Math.ceil(start.bench.length / 5) - 8, bench = [[]];
  for (const name of start.bench) { const text = start.bench.length < 6 || measure(start.bench.join(', '), 11, false) < 4 * SIDE ? cut(name, 11, false, SIDE - 8) : cut(name, 11, false, each); if (measure([...bench.at(-1), text].join(', '), 11, false) > SIDE - 6) bench.push([]); bench.at(-1).push(text); }
  // A long name goes to the next row, and is not cut.
  const wrapped = (line, bold = false) => line.split(' ').reduce((all, w) => { const longer = `${all.at(-1)} ${w}`.trim(); return measure(longer, 11, bold) <= SIDE ? [...all.slice(0, -1), longer] : [...all, w]; }, ['']);
  if (sets || lines) for (const line of lines ? lineWords(x).flatMap(l => wrapped(l)) : [...SERVE, ...(liberoLine(x) ? [liberoLine(x)] : [])]) { page.push(write(x0, down, cut(line, 11, false, SIDE), 11)); down += 14; }
  else {
    if (frontLine(x)) { for (const line of wrapped(frontLine(x), !x.uncontested)) { page.push(write(x0, down, line, 11, { bold: !x.uncontested })); down += 14; } down += 2; }
    page.push(write(x0, down, 'Bench', 12, { bold: true })); down += 14;
    (start.bench.length ? bench : [['Nobody']]).forEach((l, i) => { page.push(write(x0, down, l.join(', ') + (i < bench.length - 1 ? ',' : ''), 11)); down += 13; });
  }
  // The minutes, with what there is to know about a player before the number.
  if (!beside && down - 8 > floor) return null;
  const word = lines ? 'Minutes, about' : sets ? setsWords(x) : 'Minutes', from = beside ? down + 9 : floor + 12, across = beside ? 12 : 18, all_ = beside ? SIDE : W, column = (all_ - (columns - 1) * across) / columns;
  // What is left of the page below the changes and the bench makes the rows higher.
  const free = beside || pages.length > 1 ? from : Math.min(from, Math.max(down - 8, y, end - 22 - perColumn * 16) + 12), step = Math.min(16, (end - free - 5) / perColumn), size = Math.min(11.5, n(step * 0.74));
  if (beside && size < LEAST) return null;
  const narrow = beside && columns > 1, rowsIn = type_ => players.map(p => {
    const note = [p.goal ? (p.keeper ? 'in goal' : `${minutes(p.goal)} in goal`) : '', ...p.notes].filter(Boolean).join(', '), small = Math.max(LEAST, type_ * 0.8), room = column - (p.libero ? 48 : 28);
    const fits_ = !note || measure(p.name, type_, false) + measure(note, small, false) + 8 <= room, told = !note || (narrow && !fits_ && !p.notes.length) ? '' : cut(note, small, false, Math.max(room * 0.72, room - 8 - Math.min(14, measure(p.name, type_, false))));
    const name = cut(p.name, type_, false, room - (told ? measure(told, small, false) + 8 : 0)); return { p, name, told, small, whole: name === p.name && told === note };
  });
  // In narrow columns rather a smaller name than half a name.
  let letters = size, all = rowsIn(size); if (narrow) while (letters - 0.5 >= LEAST && all.some(r => !r.whole)) { letters = n(letters - 0.5); all = rowsIn(letters); }
  page.push(write(W - all_, free, word, 12, { bold: true }));
  all.forEach(({ p, name, told, small }, i) => {
    const at = W - all_ + Math.floor(i / perColumn) * (column + across), to_ = at + column, line = free + 5 + (i % perColumn) * step, base = line + step * 0.74;
    page.push(rule(at, line, to_, 0.4), write(at, base, name, letters), told ? write(to_ - 26, base, told, small, { end: 'end' }) : '', write(to_, base, p.libero ? 'Libero' : minutes(p.total), letters, { bold: true, end: 'end' }));
  });
  for (const p of pages) p.push(write(W, H - 3, 'courtdraw.app/match-day', 9, { end: 'end' }));
  return { pages: pages.map(p => p.join('')), size: still ? 0 : fits ? type : 13, cramped: +(narrow && all.some(r => !r.whole)) };
}
// One page, or all of them below each other with a margin, for a picture.
export function asSvg(pages, title, { margin = 0, scale = 0 } = {}) {
  const w = PAPER.width + 2 * margin, h = (PAPER.height + margin) * pages.length + margin;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${scale ? ` width="${w * scale}" height="${h * scale}"` : ''} role="img" aria-label="${clean(title)}" font-family="${FONT}" fill="#000"><rect width="${w}" height="${h}" fill="#fff"/>${pages.map((p, i) => `<g transform="translate(${margin} ${margin + i * (PAPER.height + margin)})">${p}</g>`).join('')}</svg>`;
}
// Several pages in one picture are drawn a little smaller: an iPhone has a limit.
export const pictureScale = (pages, margin) => { let scale = 3; while (pictureSize(pages, margin, scale).reduce((a, b) => a * b) > 16e6) scale -= 0.25; return scale; };
export const pictureSize = (pages, margin, scale) => [(PAPER.width + 2 * margin) * scale, ((PAPER.height + margin) * pages + margin) * scale];
