// The plays of a week, from the document their texts are written in to the live pages:
//
//   node scripts/new-plays.mjs --day 2027-01-14 <file>...
//
// A file is one tab of the document: as the docs give it (the answer of the tool, in
// XML), as Markdown or as plain text. The command
//   1. reads the plays and says what is wrong in them, with the name of the play;
//   2. writes scripts/library-plays.txt and scripts/play-pages-data.js;
//   3. runs the scripts that write the library, the pages, the numbers and the pictures;
//   4. draws the picture sheets of the movements, next to the first file (or --sheets <folder>);
//   5. runs the tests that know the rules of the plays and of their texts.
// It can run again for the same day as often as needed: the plays of that day are
// written anew. --text shows the plain text of a file, --sheet-only draws the sheets again.
//
// For whoever writes the plays: --check --day 2027-01-14 <file>... only reads and measures, and writes nothing. It
// says which step has too many letters for a small phone, and how many fit. To start with: a name has up to 24
// letters; a step up to 115 where the play needs the whole court, up to 250 where half a court is enough.
//
// What only the builder decides stands in the document too, one line for a play. All of it is optional:
//   16. For the builder: address far-wing; show 60-540; ball 22,-22; soon 2; move 250,420 > 252,410
//     address  the end of the address, if not the words of the name      show    the part of the court
//     ball     where it lies beside its player                          soon    steps that start during the one before
//     larger   players drawn larger, by this factor                     move    a point, everywhere in this play
//     pair     the address of a play it answers: the two pages link to each other first
//     sport, court   where neither "Sport: Basketball. Court: basketball_half" stands under the name
//                    nor a line of library-plays.txt at the end
import fs from 'node:fs';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { looksOf, movesOf } = await import('./play-pages.mjs');
const { closeSvg } = require('../netlify/functions/_play-render.js'), KINDS = ['Offense', 'Defense', 'Set Piece', 'Drill'];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), xy = s => s.split(',').map(Number);

// ── The document ──
const unescaped = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;|&#x27;/g, "'").replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&');
export function plain(text) {
  const json = text.slice(text.search(/\{"(?:data|verdict|notesForClaude)"/)); let xml = /^\s*<doc\b/.test(text) ? text : null;
  if (!xml && json.startsWith('{')) { const find = o => (typeof o === 'string' ? (/^\s*<doc\b/.test(o) ? o : null) : o && typeof o === 'object' ? Object.values(o).map(find).find(Boolean) : null); xml = find(JSON.parse(json.slice(0, json.lastIndexOf('}') + 1))); }
  if (xml) return unescaped(xml.replace(/<br\s*\/?>/g, '\n').replace(/<\/(?:paragraph|codeBlock|heading|listItem|title)>/g, '\n').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')).replace(/<[^>]+>/g, ''));
  return text.replace(/\\([.>\-()|*_#&+!])/g, '$1').replace(/\*\*/g, '').replace(/^[ \t]*(?:#+|[-*•])[ \t]+/gm, '');
}

// What is said in the document, without looking at the library.
export function read(text) {
  const lines = text.replace(/[‘’]/g, "'").replace(/\u00a0/g, ' ').split('\n').map(l => l.trim()).filter(Boolean), starts = lines.flatMap((l, i) => (/^\d+\. /.test(l) && /^2\. Kind:/.test(lines[i + (/^Sport:/.test(lines[i + 1]) ? 2 : 1)] || '') ? [i] : []));
  if (!starts.length) throw new Error('no play found: a play begins with its number and name, and the next line is "2. Kind:"');
  const rows = lines.filter(l => (l.match(/ \| /g) || []).length >= 6).map(l => l.split(' | ')).map(r => (r.length > 7 ? r.slice(1) : r));
  return starts.map((from, n) => {
    const part = lines.slice(from, starts[n + 1]), name = part[0].replace(/^\d+\. /, ''), stop = why => { throw new Error(`${name}: ${why}`); };
    const where = label => part.findIndex(l => l.replace(/^\d+\. /, '').startsWith(label));
    const say = label => { const i = where(label); if (i < 0) stop(`"${label}" is missing`); const s = part[i].replace(/^\d+\. /, '').slice(label.length).replace(/^:/, '').trim(); return s || stop(`"${label}" is empty`); };
    const between = (a, b) => { const [i, j] = [where(a), where(b)]; if (i < 0 || j < i) stop(`"${i < 0 ? a : b}" is missing`); return part.slice(i + 1, j); };

    const choice = {}, moved = [], at = where('For the builder:'), said = at > 0 && !/^For the builder: .*lines of library-plays/.test(part[at]) ? say('For the builder:').replace(/\.$/, '').split(';').map(s => s.trim()).filter(Boolean) : [];
    for (const s of said) {
      const [, key, v] = s.match(/^(\w+) (.+)$/) || stop(`for the builder: "${s}"`);
      if (key === 'move') moved.push(v.replace(/ /g, '').split('>')); else if (key === 'address') choice.slug = v; else if (key === 'show') choice.show = v.split(/[-,]/).map(Number); else if (key === 'ball') choice.beside = xy(v);
      else if (key === 'soon') choice.soon = v.split(',').map(Number); else if (key === 'larger') choice.larger = Number(v); else if (key === 'pair') choice.pair = v; else if (key === 'sport' || key === 'court') choice[key] = v; else stop(`for the builder: I do not know "${key}"`);
    }
    if (/^Sport:/.test(part[1])) {   // Sport: Basketball. Court: basketball_half
      const [, sport, court] = part[1].match(/^Sport: ([^.]+)\. Court: ([a-z0-9_]+)(?:[.,;] ?.*)?$/) || stop(`the line looks like this, Sport: Basketball. Court: basketball_half, and not "${part[1]}"`), row = rows.find(r => r[2] === name);
      if (row && (row[0] !== sport || row[1] !== court)) stop(`${sport}, ${court} under the name, and ${row[0]}, ${row[1]} in the line of the library`); choice.sport ||= sport; choice.court ||= court;
    }
    const used = new Set(), points = s => s.replace(/ /g, '').split('>').map(p => { if (!/^\d+(\.\d+)?,\d+(\.\d+)?$/.test(p)) stop(`this is no point of the drawing: "${p}"`); const m = moved.find(([a]) => a === p); if (m) used.add(m); return m ? m[1] : p; }).join('>');

    const players = between('Players and places', 'Movements').map(l => { const m = l.match(/^(Blue|Red) ([^:]+):.*\(([\d., ]+)\)$/) || stop(`I cannot read this player: "${l}"`); return [m[1][0].toLowerCase(), m[2].trim(), points(m[3])]; });
    const beats = [];
    for (const l of between('Movements', 'Coaching points')) {
      if (/^Step \d+/.test(l)) { beats.push([]); continue; }
      const m = l.match(/^(Pass|Run|Shot|Move): (.*?) ?\((\d[\d., >]*>[\d., ]+)\)$/) || stop(`I cannot read this movement: "${l}"`); if (!beats.length) stop(`"Step 1" is missing before "${l}"`);
      beats.at(-1).push({ kind: m[1].toLowerCase(), say: m[2].trim(), way: points(m[3]) });
    }
    if (beats.some(b => !b.length) || !beats.length) stop('a step without a movement');

    // The colour of a line is the one of the player it starts at, now.
    const now = players.map(([team, , p]) => [team, xy(p)]), all = beats.flat();
    for (const m of all) {
      const way = m.way.split('>').map(xy), who = now.map(([team, p]) => [far(p, way[0]), team, p]).sort((a, b) => a[0] - b[0])[0], run = m.kind === 'run' || m.kind === 'move';
      if (run && !(who[0] < 1)) stop(`nobody stands at ${m.way.split('>')[0]}: "${m.say}"`);
      m.team = who[1]; if (run) now.find(([, p]) => p === who[2])[1] = way.at(-1);
    }
    const row = rows.find(r => r[2] === name);
    if (row) {   // the line for the builder says the same once more
      const list = s => s.split(';').map(x => x.trim().split(':')), [told, drawn] = [list(row[5]).map(x => [...x.slice(0, 2), points(x[2])]), list(row[6]).map(x => [...x.slice(0, 2), points(x[2])])];
      if (JSON.stringify(told) !== JSON.stringify(players)) stop('the players of the text and of the line are not the same');
      const no = all.findIndex((m, i) => !drawn[i] || drawn[i][0] !== m.kind || drawn[i][2] !== m.way); if (no >= 0 || drawn.length !== all.length) stop(`the movements of the text and of the line are not the same, from "${(all[no] || all.at(-1)).say}"`);
      all.forEach((m, i) => { m.team = drawn[i][1]; });
    }
    for (const m of moved) if (!used.has(m)) stop(`for the builder: no point ${m[0]} to move`);
    return {
      name, sport: choice.sport || (row && row[0]) || stop('which sport? There is no line of library-plays.txt for it'), court: choice.court || (row && row[1]) || stop('which court?'), choice,
      kind: say('Kind'), free: /^yes/i.test(say('Free')), words: say('List text'), title: say('Page title'), about: say('Google text'), h1: say('Heading'), when: say('When to use it'), key: say('Who is who'),
      players, beats, tips: between('Coaching points', 'Mistakes'), mistakes: between('Mistakes', 'Easier').map(l => { const m = l.split(' Better: '); return m.length === 2 ? m : stop(`a mistake without "Better:": "${l}"`); }), easier: say('Easier'), harder: say('Harder'),
    };
  });
}

// ── The two data files ──
const SMALL = /^(a|an|the|to|of|for|with|from|in|on|at|by)$/;
export const slugOf = name => name.toLowerCase().replace(/'/g, '').split(/[^a-z0-9-]+/).filter(w => w && !SMALL.test(w)).join('-');
// Two scripts have the number of the plays in their own texts.
export const NUMBERS = ['scripts/ad-pages.mjs', 'scripts/pe-page.mjs'];
const quoted = s => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const dataOf = text => { const m = { exports: {} }; new Function('module', 'exports', 'require', text)(m, m.exports, require); return m.exports; };

// Where the ball lies beside its player: the usual place, or the first one where it lies
// at least 28 away (nearer, more than a third of it is under the player),
// on nobody and passes by everybody who stands still.
const aside = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = d[0] ** 2 + d[1] ** 2, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l)) : 0; return far(p, [a[0] + t * d[0], a[1] + t * d[1]]); };
export function ballBeside(play, moves, size = 1, [x1, y1, x2, y2] = [-Infinity, -Infinity, Infinity, Infinity]) {
  const at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]), places = [[22, 22], [22, -22], [-22, 22], [-22, -22], [0, 31], [0, -31], [31, 0], [-31, 0], ...[31, 28].flatMap(r => Array.from({ length: 24 }, (_, i) => [r * Math.cos(i * Math.PI / 12), r * Math.sin(i * Math.PI / 12)].map(Math.round)))], room = places.map(() => [Infinity, Infinity]); let ball = moves.ball, held = 1;   // at rest, and on the way
  const keep = (i, k, d) => { room[i][k] = Math.min(room[i][k], d / size); };
  for (const b of [{ run: [] }, ...moves.beats]) {
    const runs = new Set(b.run.map(([t]) => t)), from = b.ball && b.held[0] ? at.map((a, t) => [far(a, b.ball[0]), t]).sort((a, c) => a[0] - c[0])[0][1] : -1;
    const meant = t => b.held && ((!b.held[1] && /^GK?$/.test(play.tokens[t].label)) || (b.held[1] && far(at[t], b.ball.at(-1)) < 16));   // a shot at the keeper, a ball over the net to its receiver
    if (from >= 0 && !(runs.has(from))) places.forEach(([x, y], i) => { const way = b.ball.map(p => [p[0] + x * size, p[1] + y * size]); at.forEach((a, t) => { if (!runs.has(t) && play.tokens[t].team !== play.tokens[from].team && !meant(t)) keep(i, 1, Math.min(...way.slice(1).map((q, k) => aside(a, way[k], q)))); }); });
    for (const [t, way] of b.run) at[t] = way.at(-1);
    if (b.ball) { ball = b.ball.at(-1); held = b.held[1]; } if (!held) continue;
    const owner = at.map((a, t) => [far(a, ball), t]).sort((a, b) => a[0] - b[0])[0][1];
    places.forEach(([x, y], i) => { const [bx, by] = [ball[0] + x * size, ball[1] + y * size]; const r = 15 * size; if (bx < x1 + r || bx > x2 - r || by < y1 + r || by > y2 - r) keep(i, 0, 0); at.forEach((a, t) => { if (t !== owner) keep(i, 0, far(a, [ball[0] + x * size, ball[1] + y * size])); }); });
  }
  // Much room at rest, or as much as the ball needs, or the best there is: nobody on the way comes first.
  const good = rest => room.findIndex(([r, w]) => r > rest && w > 34), best = [44, 36].map(good).find(i => i >= 0) ?? room.map(([r, w], i) => [w > 34 ? 1000 + r : w, i]).sort((a, b) => b[0] - a[0])[0][1]; return best ? places[best] : null;
}

// The half where everything happens, or the whole court.
function partOf(play) {
  const xs = [...play.tokens.map(t => t.pct[0] * 1000), ...play.objects.flatMap(o => o.points.map(p => p[0]))], [from, to] = [Math.min(...xs), Math.max(...xs)], ten = v => Math.round(v / 10) * 10;
  return to < 560 ? [40, Math.max(500, ten(to + 75))] : from > 440 ? [Math.min(500, ten(from - 75)), 960] : null;
}

// The same, or closer where the labels would be too small on a phone; and who stands too close if that is not enough.
// Room for the board [width, height] and the smallest label: the page, as in "nobody covers anybody" of tests/plays.mjs,
// and the window of the app, as in "every play is on one screen" of tests/watch-window.mjs. There the words of the
// longest step and a name on two lines take their room from the court: measured over every play of the library,
// and a little less than the 9 and 10 px asked for, because a line of words is not always full.
const BOARDS = [[270, 329, 9, 1], [341, 385, 10.5, 1], [555, 420, 11, 0]], NAME = 24;
const words = (letters, ...lines) => letters > 130 ? 18.8 * Math.ceil(letters / lines[2]) : letters > lines[1] ? 84 : letters > lines[0] ? 63 : 42;
const boards = (letters, name) => { const two = name > NAME ? 14 : 0; return [...BOARDS, [296, 396 - two - words(letters, 55, 95, 40), 8.87, 1], [351, 419 - two - words(letters, 70, 115, 44), 9.85, 1]]; };
export function cutOf(play, page) {
  const moves = movesOf(page, play), looks = looksOf(play, moves), at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]), all = [...at, ...play.objects.flatMap(o => o.points)], ten = v => Math.round(v / 10) * 10;
  const long = Math.max(...play.tokens.map(t => t.label.length)), steps = page.beats.map(b => b.steps.reduce((n, s) => n + (s.say || '').length + 3, 0)), most = Math.max(...steps), name = (page.name || '').length, least = (show, letters = most, title = name) => { const [, , w, h] = closeSvg(play, { show }).match(/viewBox="([^"]*)"/)[1].split(' ').map(Number); return Math.min(...boards(letters, title).map(([W, H, px, phone]) => (long > 2 ? 16 : 20) * (phone ? looks.upright : looks.lying) * (phone ? Math.min(W / h, H / w) : Math.min(W / w, H / h)) / px)); };
  const [x, y] = [0, 1].map(k => [Math.max(k ? 30 : 40, ten(Math.min(...all.map(p => p[k])) - 75)), Math.min(k ? 570 : 960, ten(Math.max(...all.map(p => p[k])) + 75))]), cuts = [partOf(play), x, [...x, ...y]], show = page.show || [...cuts.filter(c => least(c) >= 1.005), ...cuts.sort((a, b) => least(b) - least(a))][0];
  if (least(show) >= 1) return { show, small: '' };
  // What the writer can do: fewer letters in a step, or a shorter name. What the builder can do: players further apart.
  const fit = title => { let n = 40; while (n < most && least(show, n + 1, title) >= 1) n++; return least(show, n, title) >= 1 ? n : 0; }, tell = [];
  if (name > NAME && fit(NAME) > fit(name)) tell.push(`the name has ${name} letters, ${NAME} fit on one line`);
  const room = fit(NAME); if (room) steps.forEach((n, i) => { if (n > room && least(show, n, NAME) < 1) tell.push(`step ${i + 1} has ${n} letters, ${room} fit`); });
  if (room > 130) return { show, small: `the labels are too small on a phone: ${tell.join(', ')}` };   // with more letters than that no distance helps
  const close = {}, who = t => `${play.tokens[t].team} ${play.tokens[t].label}`; for (const b of [{ run: [] }, ...moves.beats]) { for (const [t, way] of b.run) at[t] = way.at(-1); at.forEach((a, i) => at.forEach((c, j) => { if (i < j) close[`${who(i)} and ${who(j)}`] = Math.min(close[`${who(i)} and ${who(j)}`] ?? Infinity, far(a, c)); })); }
  const need = Math.ceil(48 * looks.upright / least(show, room ? 110 : 40, NAME)), last = moves.beats.filter(b => b.ball).at(-1), end = last && !last.held[1] ? at.map((a, t) => [far(a, last.ball.at(-1)), who(t)]).sort((a, b) => a[0] - b[0])[0] : [99], free = Math.ceil(27 * looks.upright / least(show, room ? 110 : 40, NAME));   // looksOf keeps the ball of a shot off the label of whoever stands there
  if (end[0] < free) close[`the shot ends ${Math.floor(end[0])} from ${end[1]}, ${free} is enough`] = 0;
  const apart = `${need} apart is enough: ${Object.entries(close).filter(([, d]) => d < need).sort((a, b) => a[1] - b[1]).map(([w, d]) => d ? `${w} ${Math.floor(d)}` : w).join(', ') || 'use a shorter part of the court'}`;
  return { show, small: tell.length ? `the labels are too small on a phone: ${tell.join(', ')}${need < 66 && Object.values(close).some(d => d < need) ? `, or ${apart}` : ''}` : `the labels are too small on a phone, ${apart}` };
}

export function write({ library, data }, plays, day) {
  if (!/^20\d\d-\d\d-\d\d$/.test(day || '')) throw new Error(`the day looks like this: --day 2027-01-14, not "${day}"`);
  const { PLAY_PAGES, SPORTS } = dataOf(data), COURTS = require('../src/court-svgs.js'), old = PLAY_PAGES.filter(p => p.since === day);
  let rows = library.trimEnd().split('\n').filter(l => !old.some(p => l.startsWith(`${p.id} | `))), text = data;
  for (const p of old) { const from = text.indexOf(`\n  {\n    id: '${p.id}',`), to = text.indexOf('\n  },', from); if (from < 0 || to < 0) throw new Error(`I do not find ${p.id} in the data`); text = text.slice(0, from) + text.slice(to + 5); }
  const kept = PLAY_PAGES.filter(p => p.since !== day), head = plays.map(p => {
    const stop = why => { throw new Error(`${p.name}: ${why}`); }, [sport, name] = Object.entries(SPORTS).find(([, s]) => s.toLowerCase() === p.sport.toLowerCase()) || stop(`there is no sport "${p.sport}"`);
    if (!Object.hasOwn(COURTS, p.court)) stop(`there is no court "${p.court}"`); if (!KINDS.includes(p.kind)) stop(`the kind is ${KINDS.join(', ')}, not "${p.kind}"`);
    if (p.free) stop('it says free, and a sport has two free plays already');
    const slug = p.choice.slug || slugOf(p.name), prefix = kept.find(x => x.sport === sport).id.split('_')[0]; if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) stop(`this is no address: ${slug}`);
    const id = `${prefix}_${slug.replace(/-/g, '_')}`, twin = kept.find(x => x.id === id || (x.sport === sport && (x.slug === slug || x.name === p.name))); if (twin) stop(`${twin.name} is already there, /plays/${twin.sport}/${twin.slug}/`);
    return { ...p, sport, sportName: name, slug, id };
  });
  for (const k of ['id', 'name']) { const seen = {}; for (const p of head) { const v = `${p.sport} ${p[k]}`; if (seen[v]) throw new Error(`${p.name}: it stands twice in the document`); seen[v] = 1; } }

  const { build } = BUILD, notes = [], made = head.map(p => {
    const row = [p.id, p.sportName, p.court, p.name, p.kind, p.words, p.players.map(x => x.join(':')).join('; '), p.beats.flat().map(m => `${m.kind}:${m.team}:${m.way}`).join('; ')].join(' | '); rows.push(row);
    const play = JSON.parse(build(row, [], []).match(/^(\{.*\})$/m)[1]); let n = 0;
    const beats = p.beats.map((b, i) => ({ ...(p.choice.soon?.includes(i + 1) && { soon: true }), steps: b.map(m => ({ do: [n++], say: m.say })) })), { show, small } = cutOf(play, { id: p.id, name: p.name, sport: p.sport, beats, show: p.choice.show, larger: p.choice.larger }), page = { id: p.id, sport: p.sport, beats, ...(show && { show }) }; if (small) notes.push(`${p.id}: ${small}`);
    const pair = p.choice.pair && ([...kept, ...head].find(x => x.sport === p.sport && x.slug === p.choice.pair && x.id !== p.id) || (() => { throw new Error(`${p.name}: there is no other play /plays/${p.sport}/${p.choice.pair}/`); })());
    const moves = movesOf({ ...page, larger: p.choice.larger }, play), [x, y, w, h] = closeSvg(play, { show }).match(/viewBox="([^"]*)"/)[1].split(' ').map(Number);
    const beside = p.choice.beside || ballBeside(play, moves, looksOf(play, moves).upright, [x, y, x + w, y + h]), mates = [...kept, ...head].filter(x => x.sport === p.sport && x.id !== p.id), from = head.indexOf(p) % mates.length, related = [...mates.slice(from), ...mates.slice(0, from)].slice(0, 3);
    return `
  {
    id: '${p.id}', sport: '${p.sport}', slug: '${p.slug}', name: ${quoted(p.name)},
    since: '${day}',
${pair ? `    pair: '${pair.id}',
` : ''}${show ? `    show: [${show.join(', ')}],\n` : ''}${beside ? `    beside: [${beside.join(', ')}],\n` : ''}${p.choice.larger ? `    larger: ${p.choice.larger},\n` : ''}    title: ${quoted(`${p.title} | CourtDraw`)},
    description: ${quoted(p.about)},
    h1: ${quoted(p.h1)},
    when: ${quoted(p.when)},
    key: ${quoted(p.key)},
    beats: [
${beats.map(b => `      { ${b.soon ? 'soon: true, ' : ''}steps: [${b.steps.map(s => `{ do: [${s.do}], say: ${quoted(s.say)} }`).join(', ')}] }`).join(',\n')}],
    points: [
${p.tips.map(t => `      ${quoted(t)}`).join(',\n')}],
    mistakes: [
${p.mistakes.map(([wrong, fix]) => `      { wrong: ${quoted(wrong)}, fix: ${quoted(fix)} }`).join(',\n')}],
    easier: ${quoted(p.easier)},
    harder: ${quoted(p.harder)},
    related: [${related.map(x => `'${x.id}'`).join(', ')}],
  },`;
  });
  const end = text.indexOf('\n];', text.indexOf('const PLAY_PAGES = [')); text = text.slice(0, end) + made.join('') + text.slice(end);
  return { notes, library: rows.join('\n') + '\n', data: text, ids: head.map(p => p.id), gone: old.filter(p => !head.some(x => x.id === p.id && x.slug === p.slug)) };
}
const BUILD = await import('./build-library.mjs');

// ── The picture sheets: every play whole, and every step for itself ──
export async function sheets(ids, folder, name, size = 5) {
  const fresh = f => { delete require.cache[require.resolve(f)]; return require(f); }, { PLAY_PAGES, SPORTS } = fresh('./play-pages-data.js'), library = fresh('../tactics-library.js'), { tokenToSvg, esc } = require('../netlify/functions/_play-render.js');
  const own = (svg, k) => svg.replace(/(\bid="|url\(#)/g, `$1s${k}-`); let k = 0;
  const cell = (play, page, ball, words) => `<figure>${own(closeSvg(play, { show: page.show }), ++k).replace('</svg>', ball ? `<g transform="translate(${ball[0] + (page.beside || [22, 22])[0]} ${ball[1] + (page.beside || [22, 22])[1]})">${tokenToSvg({ team: 'ball', pct: [0, 0] }, play.courtId)}</g></svg>` : '</svg>')}<figcaption>${words}</figcaption></figure>`;
  const rows = ids.map(id => {
    const page = PLAY_PAGES.find(p => p.id === id), play = library.find(p => p.id === id), moves = movesOf(page, play), at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]); let ball = moves.ball;
    const steps = moves.beats.map((b, i) => {
      const now = { ...play, tokens: play.tokens.map((t, j) => ({ ...t, pct: [at[j][0] / 1000, at[j][1] / 600] })), objects: b.lines.map(n => play.objects[n]) }, out = cell(now, page, ball, `<b>${i + 1}${b.soon ? ', during the step before' : ''}</b> ${page.beats[i].steps.map(s => esc(s.say)).join('<br>')}`);
      for (const [t, way] of b.run) at[t] = way.at(-1); if (b.ball) ball = b.ball.at(-1); return out;
    });
    return `<section><h2>${esc(SPORTS[page.sport])}: ${esc(page.name)} <i>${esc(play.category)}</i></h2><p>${esc(page.when)} ${esc(page.key)}</p><div>${cell(play, page, moves.ball, '<b>All</b> the whole play')}${steps.join('')}</div></section>`;
  });
  const html = part => `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{width:2200px;padding:16px;font:17px/1.35 Arial,sans-serif;color:#0f172a;background:#fff}section{padding:14px 0 18px;border-bottom:3px solid #0f172a}h2{font-size:26px}i{font-size:18px;color:#475569}p{margin:4px 0 10px}div{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:12px}svg{display:block;width:100%;height:auto;max-height:420px}figcaption{padding:6px 2px}</style>${part.join('')}`;
  const browser = await require('playwright').chromium.launch(), tab = await browser.newPage({ viewport: { width: 2200, height: 900 } }), made = [];
  for (let i = 0; i < rows.length; i += size) { const file = path.join(folder, `${name}-${i / size + 1}.png`); await tab.setContent(html(rows.slice(i, i + size))); await tab.screenshot({ path: file, fullPage: true }); made.push(file); }
  await browser.close(); return made;
}

// ── The command ──
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), take = k => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; }, flag = k => { const i = args.indexOf(k); return i >= 0 && !!args.splice(i, 1); };
  const day = take('--day'), folder = take('--sheets'), only = flag('--sheet-only'), show = flag('--text'), check = flag('--check'), files = args;
  try {
    if (!files.length && !only) throw new Error('which file? node scripts/new-plays.mjs --day 2027-01-14 <file>...');
    if (show) { for (const f of files) console.log(plain(fs.readFileSync(f, 'utf8'))); process.exit(0); }
    const at = f => path.join(ROOT, f), L = at('scripts/library-plays.txt'), D = at('scripts/play-pages-data.js'), started = Date.now();
    let ids;
    if (only) ids = dataOf(fs.readFileSync(D, 'utf8')).PLAY_PAGES.filter(p => p.since === day).map(p => p.id);
    else {
      const plays = files.flatMap(f => { try { return read(plain(fs.readFileSync(f, 'utf8'))); } catch (e) { throw new Error(`${path.basename(f)}: ${e.message}`); } }), out = write({ library: fs.readFileSync(L, 'utf8'), data: fs.readFileSync(D, 'utf8') }, plays, day); ids = out.ids;
      if (check) { console.log(`${ids.length} plays read, nothing written${out.notes.map(n => `\n  ! ${n}`).join('') || '\nevery name and every step fits'}`); process.exit(0); }
      fs.writeFileSync(L, out.library); fs.writeFileSync(D, out.data);
      for (const p of out.gone) { fs.rmSync(at(`plays/${p.sport}/${p.slug}`), { recursive: true, force: true }); fs.rmSync(at(`assets/plays/cards/${p.id}.svg`), { force: true }); }
      console.log(`${ids.length} plays for ${day}:\n${ids.map(i => `  ${i}`).join('\n')}${out.gone.length ? `\nno longer there: ${out.gone.map(p => p.id).join(', ')}` : ''}${out.notes.map(n => `\n  ! ${n}`).join('')}`);
      const { counted } = await import('./sync-plays.mjs'), { PLAY_PAGES, FREE_MOVES, SPORTS } = dataOf(out.data), all = PLAY_PAGES.map(p => ({ id: p.id, sport: SPORTS[p.sport] }));
      for (const f of NUMBERS) fs.writeFileSync(at(f), counted(fs.readFileSync(at(f), 'utf8'), all, FREE_MOVES));
      for (const [f, ...a] of [['build-library.mjs'], ['sync-plays.mjs'], ['play-pages.mjs', '--pictures'], ['guide-compare.mjs'], ['guides-design.mjs']]) execFileSync(process.execPath, [at(`scripts/${f}`), ...a], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
    }
    if (!ids.length) throw new Error(`no plays of ${day}`);
    console.log(`the sheets:\n${(await sheets(ids, folder || path.dirname(path.resolve(files[0] || '.')), `new-plays-${day}`)).map(f => `  ${f}`).join('\n')}`);
    let red = 0;
    // Two at a time. Safari breaks the lines of words a little differently: where its browser is installed, the window is looked at there too.
    const safari = fs.existsSync(require('playwright').webkit.executablePath()), look = ([t, part, ENGINES = 'none']) => new Promise(done => execFile(process.execPath, [at(`tests/${t}.mjs`), ...(part ? [part] : [])], { cwd: ROOT, env: { ...process.env, ENGINES, SINCE: day }, encoding: 'utf8', maxBuffer: 1e8 }, (e, out) => {
      if (e) red++; console.log(`tests/${t}.mjs:${e ? `\n${out.split('\n').filter((l, i, a) => /^ {2}✗/.test(l) || /^ {2}✗/.test(a[i - 1] || '')).join('\n')}` : ' all right'}`); done(); }));
    if (!only) await Promise.all([[['watch-window', 'every play is on one screen', safari ? 'chromium,webkit' : 'chromium']], [['library-plays'], ['plays'], ['new-plays'], ['session-example', 'on court the sentence of every play', 'chromium'], ['session-print', 'small numbers in the order of the steps', 'chromium']]].map(async tests => { for (const t of tests) await look(t); }));
    if (!only && !safari) console.log('without WebKit here: GitHub looks at the window in Safari');
    console.log(`${Math.round((Date.now() - started) / 1000)} s${red ? ', but there is something to repair' : ''}`); process.exit(red ? 1 : 0);
  } catch (e) { console.error(e.message); process.exit(1); }
}
