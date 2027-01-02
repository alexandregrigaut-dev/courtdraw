// Match Day: the page. What a change does is in teams.mjs; here it is shown,
// kept on this device and taken back. Names are only ever written as text.
import { possibleChanges } from './plan.mjs';
import { GAMES, MOST, MOST_MINUTES, MOST_PERIODS, SPORTS, asBefore, canChangeKeeper, chooseFor, complete, fresh, frontOf, isState, liberosOf, madeOwn, noteOf, onBoard, oldStart, onPage, parseNames, refusal, rolesOf, roomFor, setAllSets, setByLines, setFormation, setGame, setLiberos, setNote, setText, setTick, setTime, setUncontested, sportOf, spotsOf, swap, titleOf, rotatedBy, withTurns } from './teams.mjs';
import { changePlaces, chooseCount, countOf, countWords, halfOf, lineUp, otherKeeper, possibleCounts, shareWords, skatersOf, suggested } from './lines.mjs';
import { amount, backToFair, blocksOf, frontMissing, isReady, lengthOf, longTime, minutes, schedule, secondKeeper, settle, shortTime, sureOf, swapInBlock } from './schedule.mjs';
import { marksOf, rotationsOf, setsOf } from './rotations.mjs';
import { SERVE, asSvg, clubOf, drawSheet, frontLine, liberoLine, lineWords, pack, pictureScale, pictureSize, readSheet, relabel, setsWords, sheetOf, unpack, withoutNames } from './sheet.mjs';
import { markOf, packTeam, unpackTeam } from './carry.mjs';
import { PAST_LONGEST, agree, canShare, dayOf, dayWords, dropPast, farBehind, forgetPast, hasPast, isMatch, keepPast, newInStart, nextPast, nextStart, noPast, packPast, pastOf, pastTable, proposal, putPast, readPast, refuse, setPastAway, setPastMinutes, shareLast, unpackPast, wayBehind, whoGetsMore, withLast, writePast } from './past.mjs';
import { APP, askToInstall, canInstall, closeOffer, countInstall, deviceOf, isHandheld, isInstalled, isOnThisPhone, offerIsClosed, watchInstall } from './install.mjs';

const KEY = 'courtdraw_match_day', KEPT = 40;
const $ = id => document.getElementById(id);
const STEPS = ['match', 'line-up', 'plan'];
let state = fresh(), undo = [], step = 'match', chosen = null, canKeep = true;
let openBlock = null, openPlayer = null, openTurns = null;      // what is open on the plan screen
// Somebody opened a link: the first script of the page has taken the sheet out of
// the address. Then nothing here reads or changes the team kept on this device.
const isApp = document.body.hasAttribute('data-app'), HOME = isApp ? 'https://courtdraw.app' : location.origin;
const isShared = typeof window.sharedSheet === 'string', shared = isShared ? unpack(window.sharedSheet) : null;

// ── On this device ───────────────────────────────────────────────────────────
// The two sports used last have a button, the last one first; the others are one
// tap away. Kept apart from the team: "Start again" deletes that, and this stays.
let recent = ['football', 'basketball'];
const lastFirst = sport => [sport, ...recent.filter(x => x !== sport)].slice(0, 2);
try {
  for (const sport of isShared ? [] : JSON.parse(localStorage.getItem(`${KEY}_sports`) ?? '[]').reverse()) if (Object.hasOwn(SPORTS, sport)) recent = lastFirst(sport);
  state = setGame(state, SPORTS[recent[0]].first);
} catch { /* nothing there, or not ours */ }
try {
  const kept = isShared ? null : JSON.parse(localStorage.getItem(KEY));
  const mine = s => !!s && isState(complete(s)), opened = s => (kept.apart ? complete(s) : asBefore(complete(s)));
  if (kept?.v === 1 && mine(kept.state)) {
    state = opened(kept.state); step = STEPS.includes(kept.step) ? kept.step : 'match';
    undo = Array.isArray(kept.undo) ? kept.undo.filter(u => mine(u?.state) && typeof u.what === 'string').map(({ past: p, ...u }) => ({ ...u, state: opened(u.state), ...(p && (p.before === null || isMatch(p.before)) ? { past: p } : {}) })) : [];
  }
} catch { /* nothing there, or not ours */ }
recent = lastFirst(GAMES[state.game].sport);
function keep() {
  if (isShared) return;
  const { sport } = GAMES[state.game], last = JSON.stringify(lastFirst(sport));
  if (!recent.includes(sport)) recent = lastFirst(sport);
  try { if (last !== (localStorage.getItem(`${KEY}_sports`) ?? '["football","basketball"]')) localStorage.setItem(`${KEY}_sports`, last); } catch { /* said below */ }
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, state, undo, step, apart: true })); canKeep = true; }
  catch { canKeep = false; }
  $('not-kept').hidden = canKeep;
}

// The matches the coach has kept. Read again before each change: another tab may have
// kept one in the meantime.
const PAST = `${KEY}_last`;
function loadPast() { if (!isShared) try { past = readPast(localStorage.getItem(PAST)); } catch { /* storage blocked */ } }
let past = noPast(); loadPast();
const today = () => dayOf(new Date());
// Kept before this page could share, or in another tab.
if (!isShared) state = settle(state, withLast(past, state, today()));
function savePast(next) {
  try { if (next.matches.length) localStorage.setItem(PAST, writePast(next)); else localStorage.removeItem(PAST); past = next; return true; }
  catch { tell('Your browser blocks storage: nothing was kept.'); return false; }
}

// ?sport= chooses the sport while there are no players yet, and leaves the address.
// The page for one sport, /match-day/volleyball/, does the same by itself. When there
// is a team of another sport, it stays, and the coach is asked below.
const pageSport = isShared ? undefined : document.body.dataset.for; let wanted;
{
  const here = new URL(location.href), word = (pageSport ?? here.searchParams.get('sport') ?? '').toLowerCase().replace(/[\s-]+/g, '_'), game = Object.hasOwn(SPORTS, word) && SPORTS[word].first;
  if (game && !isShared && !state.names.length && GAMES[state.game].sport !== GAMES[game].sport) { state = setGame(state, game); undo = []; keep(); }
  if (game && !isShared) wanted = GAMES[game].sport;
  if (here.searchParams.has('sport')) { here.searchParams.delete('sport'); history.replaceState(history.state, '', here); }
}

// The app has another address, and the board only takes a play from its own. So
// the app sends the coach through here, with the formation and nothing else. The
// one of basketball has no name.
{
  const [, game, formation] = /^#board=(\w+),([\w-]*)$/.exec(location.hash) || [];
  if (!isApp && Object.hasOwn(GAMES, game ?? '') && Object.hasOwn(GAMES[game].formations, formation)) { queuePlay({ game, formation }); location.replace('/app?loadplay=1'); }
}

function change(next, what, { sameStep = false, say = '' } = {}) {
  // Another plan than the kept one, on another day, is the next match too.
  const was = pastOf(past, state, today()), old = startLine(state); if (was === 'kept' && what !== 'the swap' && pastOf(past, next, today()) === 'new') next = nextStart(next);
  next = settle(state, withLast(past, next, today())); hideOffer();
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  if (GAMES[next.game].sport !== GAMES[state.game].sport) askSport(false);
  if (next.remade && !state.remade) say = `${say} ${REMADE}`.trim();
  if (!sameStep) undo = [...undo, { state, what }].slice(-KEPT);
  state = next; chosen = null;
  const now = startLine(state); if (now !== old && what !== 'the swap' && what !== 'who starts') say = `${say} ${now || 'The start is as before again.'}`.trim();
  keep(); show(); tell(say);
}
const REMADE = 'The plan was made again, without your changes. Undo brings them back.';
function takeBack() {
  const last = undo.pop();
  if (!last) return;
  if (last.past) { loadPast(); savePast(putPast(past, last.past.id, last.past.before, last.past.open)); }
  state = settle(last.state, withLast(past, last.state, today())); chosen = null; typing = null; hideOffer();
  keep(); show(); tell(`Undone: ${last.what}.`);
}

// ── What the page says ───────────────────────────────────────────────────────
function hint() {
  const players = state.names.length, empty = state.court.filter(n => n === null).length;
  if (chosen) return `${nameAt(chosen) ?? 'Empty spot'}: now tap the other player.`;
  if (step === 'plan' && !wide.matches) return openBlock === null || !players ? '' : 'Tap two to swap, or drag.';
  if (!players) return 'Add your players first.';
  const front = frontMissing(state, [state.court]);
  if (front) return front.words;
  if (empty) return `${empty === 1 ? '1 spot is' : `${empty} spots are`} empty.`;
  return 'Tap two to swap, or drag.';
}
function rhythm(s) {
  if (s.units) return 'Lines and pairs change on the go, about every minute.';
  if (sportOf(s).sets) {
    const sure = (s.periods + 1) / 2, more = s.periods - sure > 1 ? `Sets ${sure + 1} and ${s.periods} go` : `Set ${s.periods} goes`;
    return `${s.allSets ? `All ${s.periods} sets are shared fairly.` : `${sure} sets are certain and shared fairly. ${more} first to those who have played least.`}${s.changes ? ' Pairs change at 13 points, in the last set at 8.' : ''}`;
  }
  if (s.changes) return `Players change every ${minutes(lengthOf(s))} minutes.`;
  return s.periods > 1 ? 'Players change only between periods.' : 'Nobody changes.';
}
function tell(words) { $('say').textContent = words || (step !== 'match' || wide.matches ? hint() : ''); }

// ── Showing ──────────────────────────────────────────────────────────────────
const wide = matchMedia('(min-width: 900px)');
// A place is { on, court: 3 } or { on, bench: 0 }: on the line-up, or on the
// court of the block that is open in the plan.
const teamOn = on => (on === 'plan' ? schedule(state).blocks[openBlock] : state.units ? lineUp(state) : state);
const nameAt = at => ('court' in at ? teamOn(at.on).court[at.court] : teamOn(at.on).bench[at.bench]);
const isChosen = at => !!chosen && JSON.stringify(at) === JSON.stringify(chosen);

// As many buttons as there are players; the ones that are there stay, so that
// the keyboard does not lose its place.
function buttons(box, count, make) {
  while (box.children.length > count) box.lastChild.remove();
  while (box.children.length < count) { const b = document.createElement('button'); b.type = 'button'; box.append(b); }
  [...box.children].forEach(make);
}
function show() {
  if (isShared) return;
  const { sport, formations, size } = GAMES[state.game], { keeper, sets, units } = SPORTS[sport];
  document.body.dataset.step = step;
  for (const b of document.querySelectorAll('[data-go]')) if (b.dataset.go === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  document.querySelectorAll('[name="sport"]').forEach((r, i) => { r.value = recent[i]; r.nextSibling.textContent = SPORTS[recent[i]].name; r.checked = recent[i] === sport; });
  for (const b of document.querySelectorAll('[data-sport]:not(svg)')) b.hidden = recent.includes(b.dataset.sport);
  for (const r of document.querySelectorAll('[name="size"]')) { r.parentNode.hidden = GAMES[r.value].sport !== sport; r.checked = r.value === state.game; }
  $('sizes').hidden = !size;
  $('goal-first').hidden = !keeper;
  if ($('names').value !== state.text) $('names').value = state.text;
  const typed = parseNames(state.text).length;
  $('count').textContent = typed;
  $('too-many').hidden = typed < MOST;
  $('undo').disabled = !undo.length;

  for (const part of ['periods', 'minutes']) if ($(part) !== document.activeElement || !$(part).value || +$(part).value === state[part]) $(part).value = state[part];
  for (const b of document.querySelectorAll('[data-more]')) b.setAttribute('aria-disabled', state[b.dataset.more] === (+b.dataset.by < 0 ? 1 : b.dataset.more === 'periods' ? MOST_PERIODS : MOST_MINUTES));
  const can = possibleChanges(state.periods, state.minutes);
  for (const r of document.querySelectorAll('[name="changes"]')) { r.parentNode.hidden = !can.includes(+r.value); r.checked = +r.value === state.changes; }
  $('every').textContent = $('about-sets').textContent = rhythm(state);
  $('changes-box').hidden = !!state.units; showLines(units);
  $('time-box').hidden = !!sets; $('sets-box').hidden = $('serve').hidden = !sets;
  for (const r of document.querySelectorAll('[name="sets"]')) { r.checked = +r.value === state.periods; r.nextSibling.textContent = `${state.allSets ? '' : 'Best of '}${r.value}${state.allSets ? ' sets' : ''}`; }
  $('every-set').checked = !!state.allSets; $('pairs').checked = state.changes === 1;
  showFront();
  const liberos = liberosOf(state), nobody = ['', 'Nobody'], but = no => state.names.filter(n => n !== no).map(n => [n, n]);
  $('libero-box').hidden = !GAMES[state.game].libero || (state.names.length <= spotsOf(state).length && !liberos.length);
  options($('libero-1'), [nobody, ...but(liberos[1])], liberos[0] ?? ''); options($('libero-2'), [nobody, ...but(liberos[0])], liberos[1] ?? ''); $('libero-more').hidden = !liberos.length;
  $('keeper-box').hidden = !canChangeKeeper(state);
  for (const r of document.querySelectorAll('[name="keeper"]')) r.checked = (r.value === 'changes') === state.keeperChanges;
  const half = state.units ? halfOf(state.periods) : 'half-time';
  document.querySelector('[name="keeper"][value="changes"]').nextSibling.textContent = state.units ? 'Changes halfway through the game' : 'Changes at half-time';
  $('second-words').textContent = `In goal ${state.units ? 'from' : 'after'} ${half}`;
  $('second-box').hidden = !state.keeperChanges || state.names.length < 2;
  options($('second'), state.names.filter(n => n !== state.court[0]).map(n => [n, n]), state.units ? otherKeeper(state) : secondKeeper(state));

  $('formation-box').hidden = Object.keys(formations).length < 2;
  options($('formation'), Object.keys(formations).map(f => [f, f]), state.formation);
  for (const c of document.querySelectorAll('.court')) showCourt(c, sport);

  team('line-up', $('men'), $('bench'));
  $('nobody').hidden = !!teamOn('line-up').bench.length;
  for (const line of document.querySelectorAll('.libero-line')) { line.textContent = liberoLine(state); line.hidden = !line.textContent; }
  $('h-bench').textContent = $('h-plan-bench').textContent = state.units ? 'The other lines' : 'On the bench';
  $('out').hidden = $('to-board').hidden = !state.names.length;
  if (!state.names.length) askNames(false);
  showPlan(); showPast();
}
// The front row: two ticks for each player, prop and hooker, and only the coach sets them.
function showFront() {
  const { front } = sportOf(state), box = $('trained'); $('front-box').hidden = !front; if (!front) return;
  $('front-ticks').hidden = !!state.uncontested; $('uncontested').checked = !!state.uncontested;
  while (box.children.length > state.names.length) box.lastChild.remove();
  while (box.children.length < state.names.length) {
    const row = el('div', '', el('span')); row.setAttribute('role', 'group');
    for (const role of new Set(front)) { const tick = el('input'); tick.type = 'checkbox'; tick.dataset.role = role; row.append(el('label', '', tick, el('span', '', role[0].toUpperCase() + role.slice(1)))); }
    box.append(row);
  }
  state.names.forEach((name, i) => {
    const row = box.children[i], roles = rolesOf(state, name); row.setAttribute('aria-label', name); row.firstChild.textContent = name;
    for (const tick of row.querySelectorAll('input')) { tick.value = name; tick.checked = roles.includes(tick.dataset.role); }
  });
  $('about-front').textContent = state.names.length ? `${frontWord(state)} ${frontMissing(state, [state.court])?.todo ?? ''} Only you set a tick.`.replace('  ', ' ') : 'Add your players first, then tick who is trained.';
}
const frontWord = s => frontMissing(s, [s.court])?.words ?? `${[...new Set(sportOf(s).front)].map(role => `${s.names.filter(n => rolesOf(s, n).includes(role)).length} can play ${role}`).join(', ')}.`;
// By lines: how many, the same ones or equal time, and what that would change.
function showLines(units) {
  $('kind-box').hidden = units !== 'choice'; $('lines-box').hidden = !state.units;
  for (const r of document.querySelectorAll('[name="kind"]')) r.checked = (r.value === 'lines') === !!state.units;
  if (!state.units) return;
  const skaters = skatersOf(state).length, all = possibleCounts(skaters), now = countOf(state), fits = suggested(skaters);
  ['lines', 'defenders'].forEach((name, k) => { for (const r of document.querySelectorAll(`[name="${name}"]`)) { r.parentNode.hidden = !all.some(c => c[k] === +r.value); r.checked = +r.value === now[k]; } });
  $('count-box').hidden = all.length < 2;
  $('fit').textContent = skaters < 6 ? 'With six skaters or more you get lines that take turns.' : `${skaters} skaters: ${countWords(fits)} fit best.`;
  for (const r of document.querySelectorAll('[name="equal"]')) r.checked = (r.value === 'equal') === state.units.share;
  document.querySelector('[name="equal"][value="equal"]').nextSibling.textContent = `Share the ${sportOf(state).time ?? 'time'} equally`;
  $('share-box').hidden = $('about-share').hidden = skaters < 6; $('about-share').textContent = skaters < 6 ? '' : shareWords(state);
}
// A court that is shown from end to end is narrower, or it would not fit on a phone.
function showCourt(court, sport) {
  for (const c of court.querySelectorAll('svg')) c.toggleAttribute('hidden', c.dataset.sport !== sport);
  const { view } = SPORTS[sport]; court.classList.toggle('whole', !!view && !view.spread && view.height > 1.5 * view.width); court.classList.toggle('full', !!view?.close);
}
function options(select, all, value) {
  const of = JSON.stringify(all);
  if (select.dataset.of !== of) { select.replaceChildren(...all.map(([v, words]) => new Option(words, v))); select.dataset.of = of; }
  select.value = value;
}
// The players of one court, and its bench.
function team(on, men, benchBox) {
  const spots = spotsOf(state), { court, bench, places } = teamOn(on), turns = !!places && !state.court.includes(null);
  buttons(men, spots.length, (b, i) => {
    const at = { on, court: i }, pos = spots[i][0], name = court[i], { left, top } = onPage(state.game, spots[i]);
    paint(b, at, name, `${name ?? (turns ? 'By turns' : 'Empty spot')}, ${/^\d/.test(pos) ? 'number ' : ''}${pos}`);
    b.style.left = `${left}%`; b.style.top = `${top}%`;
    b.classList.toggle('empty', name === null); if (name === null && turns) b.lastChild.textContent = 'by turns';
    b.classList.toggle('turns', name === null && turns);
    b.style.width = `max(var(--man), ${roomFor(state, i)}%)`;
    b.firstChild.textContent = pos;
  });
  benchBox.classList.toggle('in-lines', !!places);
  buttons(benchBox, bench.length, (b, i) => {
    paint(b, { on, bench: i }, bench[i], `${bench[i]}, ${places ? places[i].place : 'on the bench'}`);
    b.firstChild.textContent = places ? places[i].place : ''; b.classList.toggle('first', !!places?.[i].first);
  });
}

// ── The plan ─────────────────────────────────────────────────────────────────
function el(tag, className, ...inside) { const e = document.createElement(tag); if (className) e.className = className; e.append(...inside); return e; }
// The rows of a list keep their buttons, so that the keyboard keeps its place.
function rows(list, count, make) {
  while (list.children.length > count) list.lastChild.remove();
  while (list.children.length < count) { const b = el('button', 'row'); b.type = 'button'; list.append(el('li', '', b)); }
  [...list.children].forEach((li, i) => make(li.firstChild, i));
}
// A panel opens under its row.
function panel(box, list, i) {
  const li = i === null || i < 0 ? null : list.children[i];
  box.hidden = !li;
  if (li && box.parentNode !== li) li.append(box);
}

let soon = 0;
function showPlan() {
  clearTimeout(soon);
  if (step !== 'plan' && !wide.matches) return;
  const none = !state.names.length;
  $('no-players').hidden = !none; $('all-plan').hidden = none;
  if (none) { $('home-of-panels').append($('block-panel'), $('player-panel'), $('turns-panel')); return; }
  // A large team takes a moment on an old phone: the page is shown first.
  $('making').hidden = isReady(state);
  if (isReady(state)) return drawPlan();
  soon = setTimeout(() => { drawPlan(); showShare(); tell($('say').textContent); }, typing ? 300 : 0);
}
// Who starts, with the place: "Amy GK, Beth GD", and a number as on the shirt: "1 Al, 2 Bob".
function startWords(s, court) {
  const all = spotsOf(s).map(([pos], i) => [pos, court[i]]).filter(([, name]) => name !== null);
  return all.flatMap(([pos, name], k) => { const place = el('small', '', pos), end = k < all.length - 1 ? ',' : ''; return [el('span', 'one', ...(/^\d+$/.test(pos) ? [place, ' ', el('b', '', name)] : [el('b', '', name), ' ', place]), end), ' ']; });
}
// sheet: whose plan it is, the one of the coach or a shared one.
function changeRow(x, i, sheet = state) {
  if (x.unit) {
    const names = (all, last) => all.flatMap((p, k) => [el('span', p.moved === false && x.period ? 'one same' : 'one', el('b', '', p.name), p.pos ? el('small', '', ` ${p.pos}`) : '', k < all.length - 1 ? ',' : last), ' ']);
    return [el('span', 'time-of', x.time[0], ...(x.time[1] ? [el('span', 'unseen', `, ${x.time[1]}`)] : [])), el('span', 'who', el('span', 'line', el('span', '', ...names(x.unit.players, ''))),
      ...x.unit.open.map(o => el('span', 'line by-turns', el('span', '', `${o.pos} by turns: ${o.by.join(', ')}${o.stays ? `. ${o.stays}` : ''}`))), ...(x.edited ? [el('span', 'edited', 'Changed by you')] : []))];
  }
  const line = (word, all, pos) => (all.length ? [el('span', `line ${word === 'BENCH' ? 'out' : word.toLowerCase()}`, el('i', '', word), el('span', '', ...all.flatMap((p, k) => [el('span', 'one', el('b', '', pos ? p.name : p), pos ? el('small', '', ` ${p.pos}`) : '', k < all.length - 1 ? ',' : ''), ' '])))] : []);
  const [large, small] = x.time, who = x.six ? [...line('ON', x.six.filter(p => p.name !== null), true), ...line('BENCH', x.bench), ...(liberoLine(sheet) ? [el('span', 'line', el('i'), el('span', '', liberoLine(sheet)))] : [])] : x.pairs ? line('IN', x.pairs.map(p => ({ name: p.name, pos: `for ${p.out ?? 'nobody'}` })), true) : i ? [...line('IN', x.in, true), ...line('OUT', x.out), ...line('MOVE', x.moves, true)] : [el('span', 'line', el('span', '', ...startWords(sheet, x.court)))];
  return [el('span', 'time-of', large, ...(small ? [' ', el('small', '', small)] : [])), el('span', 'who', ...(who.length ? who : [el('span', 'line', 'No change')]), ...(x.edited ? [el('span', 'edited', 'Changed by you')] : []))];
}
function minutesRow(p, all, notes) {
  const bar = el('span', 'bar', el('span', '')); bar.firstChild.style.width = `${p.total / all * 100}%`;
  return [el('span', 'name', p.name, ...(notes ? [el('small', '', notes)] : [])), ...(p.keeper || p.libero ? [] : [bar]), el('span', 'min', p.libero ? 'Libero' : minutes(p.total), ...(p.keeper ? [' in goal'] : p.goal ? [el('small', '', `${minutes(p.goal)} in goal`)] : []))];
}
function drawPlan() {
  if (state.names.length && !state.court.includes(null)) countOnce();
  const { blocks, players, words } = schedule(state), length = lengthOf(state), { sets } = sportOf(state), { units } = state, still = !sets && !units && blocks.length > 1 && blocks.every(b => !b.in.length && !b.out.length && !b.moves.length);
  $('making').hidden = true;
  if (openBlock >= blocks.length) openBlock = null;
  if (openTurns !== null && !blocks[openTurns]?.six) openTurns = null;
  if (openPlayer !== null && (units || !state.names.includes(openPlayer) || liberosOf(state).includes(openPlayer))) openPlayer = null;
  // The panels leave the lists before rows are taken away.
  $('home-of-panels').append(...[[$('block-panel'), openBlock], [$('player-panel'), openPlayer], [$('turns-panel'), openTurns]].filter(([, x]) => x === null).map(([box]) => box));
  $('remade').hidden = !state.remade; $('remade').textContent = REMADE;
  $('words').replaceChildren(...words.map(w => el('p', '', w)));
  $('back-to-fair').hidden = !state.edits.length && !units?.own.length;

  $('h-minutes').textContent = units ? 'Minutes, about' : sets ? setsWords(state) : 'Minutes'; $('changes').classList.toggle('in-sets', !!sets || !!units);
  $('about-minutes').textContent = units ? 'When all turns are equally long.' : 'Tap a player who comes late, leaves early or must not sit twice in a row.';
  $('nothing-changes').hidden = !!units || (blocks.length > 1 && !still);
  rows($('changes'), still ? 1 : blocks.length, (b, i) => {
    b.replaceChildren(...changeRow(blocks[i], i)); b.parentNode.dataset.head = blocks[i].head ?? '';
    b.dataset.block = i; b.setAttribute('aria-expanded', i === openBlock);
  });
  // A second button for each set: where the six stand in every rotation.
  [...$('changes').children].forEach((li, i) => {
    let b = li.querySelector('.to-turns'); if (!sets || !blocks[i].six) return b?.remove();
    if (!b) { b = el('button', 'to-turns', 'Rotations'); b.type = 'button'; li.firstChild.after(b); }
    b.dataset.turns = i; b.setAttribute('aria-label', `Rotations, ${blocks[i].time[0].toLowerCase()}`); b.setAttribute('aria-expanded', i === openTurns);
  });
  panel($('turns-panel'), $('changes'), openTurns); if (openTurns !== null) showTurns(blocks);
  if (still && openBlock) openBlock = null;
  panel($('block-panel'), $('changes'), openBlock);
  if (openBlock !== null) {
    team('plan', $('plan-men'), $('plan-bench'));
    $('plan-nobody').hidden = !!blocks[openBlock].bench.length;
    $('is-line-up').hidden = !!(units ? blocks[openBlock].period : openBlock);
  }

  const last = p => p.keeper || p.libero, apart = players.filter(last), rest = players.filter(p => !last(p)), all = units ? state.periods * state.minutes : sureOf(state) * length, order = [...rest, ...apart];
  $('late').hidden = !!units || !state.notes.some(x => x.from || x.to !== null);
  rows($('minutes-of'), order.length, (b, i) => {
    const p = order[i];
    const notes = units ? '' : [p.from ? `from ${shortTime(state, p.from)}` : '', p.to < blocks.length ? `until ${shortTime(state, p.to)}` : '', p.note.noDouble ? 'not twice in a row' : '', rolesOf(state, p.name).join(' and ')].filter(Boolean).join(', ');
    b.replaceChildren(...minutesRow(p, all, notes));
    b.classList.toggle('keeper', p.keeper); b.disabled = !!p.libero || !!units;
    b.dataset.player = p.name; b.setAttribute('aria-expanded', p.name === openPlayer);
    b.setAttribute('aria-label', `${p.name}, ${p.libero ? 'libero' : sets ? amount(state, p.total) : `${minutes(p.total)} minutes`}${p.goal ? `, ${p.keeper ? 'all' : minutes(p.goal)} in goal` : ''}${notes ? `, ${notes}` : ''}`);
  });
  panel($('player-panel'), $('minutes-of'), openPlayer === null ? null : order.findIndex(p => p.name === openPlayer));
  if (openPlayer !== null) {
    const p = players.find(x => x.name === openPlayer), at = b => [b, longTime(state, b)], inner = blocks.slice(1).map((_, b) => b + 1);
    options($('comes'), [[0, 'At the start'], ...inner.filter(b => b < p.to).map(at)], p.from);
    options($('leaves'), [...inner.filter(b => b > p.from).map(at), [blocks.length, 'At the end']], p.to);
    $('no-double').checked = p.note.noDouble;
  }
}
// ── The last matches ─────────────────────────────────────────────────────────
const signed = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`, rounded = n => Math.round(n) || 0, count1 = (n, word) => `${n} ${word}${n === 1 ? '' : word === 'match' ? 'es' : 's'}`;
let pastOpen = false, pastRow = null;
function showPast() {
  const on = hasPast(state), { sport } = GAMES[state.game], is = on ? pastOf(past, state, today()) : 'new', match = past.matches.find(m => m.id === past.open);
  $('keep-box').hidden = !on;
  $('keep-words').textContent = is === 'kept' ? `This match is kept: ${dayWords(match.day)}.` : is === 'changed' ? 'You kept this match, and then you changed the plan.' : 'After the match: the minutes stay on this device, and you see who has played less.';
  // The button stays where it is: a second tap must not meet another one.
  $('keep-match').setAttribute('aria-disabled', is === 'kept'); $('keep-match').textContent = is === 'kept' ? 'Kept' : is === 'changed' ? 'Keep the changes' : 'Keep for next match'; $('next-match').hidden = is === 'new';
  showShare();
  const { matches, count, rows } = on ? pastTable(past, sport, state.names) : { matches: [], rows: [] }, box = $('past');
  box.hidden = !rows.length; if (!rows.length) { pastOpen = false; pastRow = null; return; }
  $('open-past').textContent = 'Last matches'; $('open-past').setAttribute('aria-expanded', pastOpen); $('past-all').hidden = !pastOpen; if (!pastOpen) return;
  // The table is made new each time; the keyboard keeps its place.
  const focus = box.contains(document.activeElement) ? document.activeElement.dataset.key : null, short = m => { const [date, month] = dayWords(m.day, true); return el('th', '', el('b', '', date), el('small', '', month)); };
  if (!rows.some(r => r.name === pastRow)) pastRow = null;
  const head = el('tr', '', el('th', '', 'Player'), ...matches.map(short), el('th', '', '+/−')); for (const th of head.children) th.scope = 'col';
  $('past-table').replaceChildren(el('thead', '', head), el('tbody', '', ...rows.flatMap(r => {
    const open = r.name === pastRow, ahead = rounded(r.ahead), b = el('button', '', el('span', '', r.name), el('small', '', r.count ? `${minutes(r.total)} min in ${r.count}` : 'not there yet')), first = el('th', '', b); first.scope = 'row'; b.type = 'button'; b.dataset.key = `row ${r.name}`; b.dataset.past = r.name; b.disabled = !r.cells.some(Boolean); b.setAttribute('aria-expanded', open);
    b.setAttribute('aria-label', `${r.name}, ${minutes(r.total)} minutes in ${count1(r.count, 'match')}${r.fair ? `, ${ahead ? `${count1(Math.abs(ahead), 'minute')} ${ahead > 0 ? 'more' : 'less'} than a fair share` : 'a fair share'}` : ''}`);
    const row = el('tr', r.here ? '' : 'not-here', first, ...r.cells.map(c => el('td', c?.goal ? 'goal' : '', !c || c.away ? '–' : minutes(c.minutes))), el('td', ahead < 0 ? 'less' : '', r.fair ? signed(ahead) : '–'));
    return open ? [row, el('tr', 'fix', Object.assign(el('td', '', ...matches.flatMap((m, i) => (r.cells[i] ? [pastFix(m, r.name, r.cells[i])] : [])).reverse()), { colSpan: matches.length + 2 }))] : [row];
  })));
  $('about-past').textContent = `${count > matches.length ? `The last ${matches.length} of ${count} matches; the total and +\u2060/\u2060− count all of them. ` : ''}+ is more than a fair share, − is less. Tap a player to correct the minutes. Another spelling is another player.${rows.some(r => r.cells.some(c => c?.goal)) ? ' In goal for the whole match is not counted.' : ''}`;
  $('past-list').replaceChildren(...[...matches].reverse().map(m => { const b = el('button', '', 'Delete'); b.type = 'button'; b.dataset.key = `drop ${m.id}`; b.dataset.drop = m.id; b.setAttribute('aria-label', `Delete the match of ${dayWords(m.day)}`); return el('li', '', el('span', '', `${dayWords(m.day)}, ${count1(m.players.length, 'player')}`), b); }));
  if (focus) [...box.querySelectorAll('[data-key]')].find(e => e.dataset.key === focus && !e.disabled)?.focus({ preventScroll: true });
}
// The minutes of one player in one match, to correct.
function pastFix(m, name, c) {
  const day = dayWords(m.day), key = `${m.id} ${name}`, field = Object.assign(el('input'), { value: String(c.minutes), disabled: c.away, inputMode: 'decimal', autocomplete: 'off', maxLength: 5 }), tick = Object.assign(el('input'), { type: 'checkbox', checked: c.away });
  const by = (n, word, sign) => { const b = Object.assign(el('button', '', sign), { type: 'button', disabled: c.away }); b.dataset.key = `${word} ${key}`; b.dataset.by = n; b.setAttribute('aria-label', `One minute ${word}, ${day}`); return b; };
  field.dataset.key = `field ${key}`; tick.dataset.key = `away ${key}`; field.setAttribute('aria-label', `Minutes of ${name}, ${day}`); tick.setAttribute('aria-label', `${name} was not there, ${day}`);
  const box = el('div', '', el('b', '', day), el('div', 'stepper', by(-1, 'less', '−'), field, by(1, 'more', '+')), el('label', 'check', tick, 'Was not there')); box.dataset.id = m.id; return box;
}
// Another start than in the coach's own line-up: one sentence with the places, in the
// line-up and in the plan, with a way back.
const andList = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]), isAre = (list, one, many) => `${andList(list)} ${list.length > 1 ? many : one}`;
const placeOf = pos => (/^\d/.test(pos) ? `number ${pos}` : pos);
function startLine(s) {
  if (pastOf(past, s, today()) !== 'new') return ''; const { on, moves, off } = newInStart(s); if (!on.length && !moves.length) return '';
  const all = [...(on.length ? [`${andList(on.map(([name, pos], i) => `${name} ${i ? '' : 'starts '}as ${placeOf(pos)}`))}${moves.length ? '' : ' this time'}`] : []), ...moves.map(([name, pos]) => `${name} moves to ${placeOf(pos)}`), ...(off.length ? [`${isAre(off, 'is', 'are')} on the bench`] : [])];
  return `${all.join(', ')}.`;
}
// It can be taken back when somebody else starts than in the coach's own line-up with those who are here.
const hasOld = s => oldStart(s).court.some((name, i) => name !== s.court[i]);
let asked = null;
function showStart() {
  const line = startLine(state), inPlan = step === 'plan' || wide.matches;
  if (inPlan) $('even-box').append($('start-box')); else $('formation-box').before($('start-box'));
  $('start-box').hidden = !line && !asked; $('start-words').hidden = !line; $('start-old').hidden = !line || !hasOld(state); $('can-words').hidden = $('can-yes').hidden = $('can-no').hidden = !asked;
  $('start-words').textContent = line && inPlan ? `${line} Change it in ${wide.matches ? 'the line-up' : 'step 2'}.` : line; $('start-old').textContent = inPlan ? 'Back to my line-up' : 'My line-up';
  if (asked) $('can-words').textContent = `Can ${asked.on} start as ${placeOf(asked.place)}? Then the minutes are fairer.`;
}
const afterStart = () => $(step === 'plan' || wide.matches ? 'even-on' : 'h-line-up').focus({ preventScroll: true });
$('start-old').addEventListener('click', () => { const old = oldStart(state); change(madeOwn(old, old), 'who starts', { say: 'This is your line-up again.' }); afterStart(); });
function answer(next) { const was = startLine(state); change(next, 'the answer'); if (startLine(state) === was) tell('The start stays as it is.'); if ($('can-yes').hidden) afterStart(); }
$('can-yes').addEventListener('click', () => { if (asked) answer(agree(state, asked)); });
$('can-no').addEventListener('click', () => { if (asked) answer(refuse(state, asked)); });
// The switch stands with the minutes, as soon as there is a match to look back at.
// "More" is only said of those who get more than the others in this plan.
const some = list => (list.length > 4 ? [...list.slice(0, 3), `${list.length - 3} more`] : list);
// About those who need several matches it is enough that they catch up step by step.
function lessWords(less, slow) {
  if (!less.length) return 'So far everybody has had about a fair share.';
  const all = `Less so far: ${less.length > 4 ? some(less).join(', ').replace(/, (?=\d+ more$)/, ' and ') : less.join(', ')}.`;
  if (!isReady(state)) return all;
  const { more, same: equal, less: fewer } = whoGetsMore(state, less), same = equal.filter(name => !slow.includes(name)); if (more.length === less.length) return `${all} They get more where it fits.`;
  return [all, ...(more.length ? [`${isAre(some(more), 'gets', 'get')} more this time.`] : []), ...(same.length ? [`${isAre(some(same), 'gets', 'get')} the same as the others this time.`] : []), ...(fewer.length ? [`${isAre(some(fewer), 'gets', 'get')} less than the others this time.`] : [])].join(' ');
}
function showShare() {
  $('even-box').hidden = !canShare(past, state, today()); $('even-on').checked = !state.alone;
  // About a player who is asked about there is only the question.
  asked = proposal(past, state, today()); const less = farBehind(past, state, today()), others = less.filter(name => name !== asked?.on), slow = wayBehind(past, state, today()).filter(name => others.includes(name));
  $('even-words').textContent = state.alone ? 'Now this match is fair by itself.' : less.length && !others.length ? '' : [lessWords(others, slow), ...(slow.length ? [`${isAre(some(slow), 'catches', 'catch')} up step by step over the next matches.`] : [])].join(' '); $('even-words').hidden = !$('even-words').textContent; showStart();
}
$('even-on').addEventListener('change', e => change(shareLast(past, state, today(), e.target.checked), 'the last matches in the plan'));
// One step that undo takes back: what is kept, and the team when it changes too.
function pastStep(next, id, what, say, team = state) {
  team = settle(state, withLast(next, team, today())); if (team.remade && !state.remade) say = `${say} ${REMADE}`.trim();
  const step = { state, what, past: { id, before: past.matches.find(m => m.id === id) ?? null, open: past.open } }, last = undo.at(-1);
  if (JSON.stringify(next) === JSON.stringify(past) && team === state) return show();
  if (!savePast(next)) return;
  // Ten taps on + are one step.
  if (!(what.startsWith('the minutes of') && last?.what === what && last.past?.id === id && state === corrected)) undo = [...undo, step].slice(-KEPT);
  state = corrected = team; chosen = null; keep(); show(); tell(say);
}
let corrected = null;
$('keep-match').addEventListener('click', () => {
  loadPast(); if (pastOf(past, state, today()) === 'kept') return; const changed = pastOf(past, state, today()) === 'changed', next = keepPast(past, state, today()); pastOpen = true;
  pastStep(next, next.open, changed ? 'the changes in the kept match' : 'keeping the match', `${changed ? 'The changes are kept.' : 'Kept.'} See the last matches below.`); if (past.open) sheetIsOut();
});
// The same players with a fair plan again; who came late or left early is there from the start.
$('next-match').addEventListener('click', () => {
  loadPast(); let team = state; if (pastOf(past, state, today()) === 'kept') { for (const x of state.notes) team = setNote(team, x.name, { from: 0, to: null }); team = backToFair(team); } team = nextStart(team);
  pastStep(nextPast(past), null, 'the next match', '', team); go('match', true); tell(['The next match.', startLine(state), 'Take out who is not there.'].filter(Boolean).join(' '));
});
$('open-past').addEventListener('click', () => { pastOpen = !pastOpen; showPast(); });
$('past-table').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.past !== undefined) { pastRow = pastRow === b.dataset.past ? null : b.dataset.past; return showPast(); }
  const id = +b.closest('[data-id]').dataset.id, now = past.matches.find(m => m.id === id).players.find(p => p[0] === pastRow)[1]; correct(id, Math.min(PAST_LONGEST, Math.max(0, now + +b.dataset.by)));
});
$('past-table').addEventListener('change', e => {
  const id = +e.target.closest('[data-id]').dataset.id, name = pastRow; if (e.target.type !== 'checkbox') return correct(id, parseFloat(e.target.value.replace(',', '.')));
  loadPast(); pastStep(setPastAway(past, id, name, e.target.checked), id, `${name}, ${e.target.checked ? 'not there' : 'there'}`, e.target.checked ? `${name} was not there: the match does not count for ${name}.` : `${name} was there.`);
});
function correct(id, n) { const name = pastRow; loadPast(); const m = past.matches.find(x => x.id === id); if (m) pastStep(setPastMinutes(past, id, name, n), id, `the minutes of ${name}, ${dayWords(m.day)}`, Number.isNaN(n) ? '' : `${name}, ${dayWords(m.day)}: ${minutes(Math.round(n * 2) / 2)} minutes.`); else show(); }
$('past-list').addEventListener('click', e => {
  const id = +(e.target.closest('button')?.dataset.drop ?? 0); if (!id) return; loadPast(); const m = past.matches.find(x => x.id === id);
  if (m) pastStep(dropPast(past, id), id, 'the deleted match', `The match of ${dayWords(m.day)} is deleted. Undo brings it back.`); if ($('past').hidden) $('h-plan').focus({ preventScroll: true }); else $('open-past').focus({ preventScroll: true });
});
// All of them, for good: undo forgets them too.
function askForget(open) { $('forget-sure').hidden = !open; $('forget').hidden = open; (open ? $('forget-no') : $('forget')).focus(); }
$('forget').addEventListener('click', () => { $('forget-words').textContent = `Delete all kept matches in ${sportOf(state).name.toLowerCase()} from this device? You cannot undo this.`; askForget(true); });
$('forget-no').addEventListener('click', () => askForget(false));
$('forget-yes').addEventListener('click', () => { loadPast(); askForget(false); if (!savePast(forgetPast(past, GAMES[state.game].sport))) return; undo = undo.filter(u => !u.past); keep(); show(); tell('The last matches are deleted.'); $('h-plan').focus({ preventScroll: true }); });
// The rotations of the set that is open: who sets, for whom the libero comes in, and
// the courts. All of it is about these six; the same names count in the other sets.
const sixOpen = () => schedule(state).blocks[openTurns].court.filter(name => name !== null);
function showTurns(blocks) {
  const six = sixOpen(), set = openTurns / (state.changes + 1) + 1, one = rotationsOf({ ...state, courts: blocks.map(b => b.court) }).find(x => x.sets.includes(set)), { relieved, servedFor } = rotatedBy(state), [libero] = liberosOf(state), nobody = ['', 'Nobody'];
  options($('setter'), [nobody, ...six.map(n => [n, n])], one.setter ?? '');
  $('begin').hidden = one.setter === null; for (const r of document.querySelectorAll('[name="begin"]')) r.checked = (r.value === 'setter') === !!state.bySetter;
  $('relieved-box').hidden = !libero; $('no-libero').hidden = !!libero || !GAMES[state.game].libero || state.names.length <= six.length;
  if (libero) {
    const box = $('relieved'); $('relieved-words').textContent = `In the back row ${libero} comes in for`;
    while (box.children.length > six.length) box.lastChild.remove();
    while (box.children.length < six.length) { const tick = el('input'); tick.type = 'checkbox'; box.append(el('label', '', tick, el('span'))); }
    six.forEach((name, i) => { const [tick, words] = box.children[i].children; tick.value = name; tick.checked = relieved.includes(name); words.textContent = name; });
    $('served-box').hidden = !one.away.length; $('served-words').textContent = `${libero} serves`;
    options($('served'), [['', 'Never'], ...one.away.map(n => [n, `For ${n}`])], servedFor.find(n => six.includes(n)) ?? '');
  }
  fillTurns($('turns'), one, state.names); $('turn-words').replaceChildren(...one.words.map(w => el('p', '', w))); $('turn-marks').textContent = `${marksOf(one)} The dark place serves.`.trim();
  $('rotations').checked = !!state.rotations;
}
// Two courts beside each other on a phone only when all names of the team are short.
function fillTurns(box, { rows: places, courts }, names) {
  const long = name => [...name ?? ''].length; box.classList.toggle('large', names.some(name => long(name) > 5));
  const most = Math.max(...places.map(r => r.length)), wide = 6 / most, noted = courts.some(c => c.note), said = courts.some(c => c.said);
  box.replaceChildren(...courts.map(c => el('figure', '', el('figcaption', '', el('b', '', c.head), ...(noted ? [' ', el('small', '', c.note)] : [])), el('ol', '', ...c.spots.map(p => {
    const r = places.findIndex(row => row.includes(p.pos)), i = places[r].indexOf(p.pos), li = el('li', p.serves ? 'serves' : '', el('small', '', p.pos, ...(p.serves ? [el('span', 'unseen', ' serves')] : []), ...(p.setter ? [' ', el('i', '', 'S')] : []), ...(p.libero ? [' ', el('i', '', 'L')] : [])), ' ', el('b', long(p.name) > 8 ? 'longer' : long(p.name) > 6 ? 'long' : '', p.name ?? '–'));
    li.style.gridArea = `${r + 1} / ${1 + (6 - places[r].length * wide) / 2 + i * wide} / auto / span ${wide}`; return li;
  })), ...(said ? [el('p', '', c.said)] : []))));
}
function paint(b, at, name, label) {
  if (!b.firstChild) b.append(document.createElement('i'), document.createElement('b'));
  b.dataset.at = JSON.stringify(at);
  b.lastChild.textContent = name ?? '';
  const roles = name !== null && frontOf(state) ? rolesOf(state, name) : []; b.classList.toggle('ticked', roles.length > 0); b.dataset.roles = b.firstChild.dataset.roles = roles.map(r => r[0].toUpperCase()).join(' '); if (roles.length) label += `, ${roles.join(' and ')}`;
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-pressed', isChosen(at));
}

function go(to, focus) {
  hideOffer(); step = to; chosen = null; typing = null; openBlock = openPlayer = openTurns = null; keep(); show(); tell('');
  if (!wide.matches) scrollTo(0, 0);
  if (focus) $(`h-${to}`).focus({ preventScroll: true });
}

// ── The list of players ──────────────────────────────────────────────────────
// One undo for one go at typing. A paste, a pause, the change from writing to
// deleting, and everything deleted at once each begin a new one.
let typing = null;
$('names').addEventListener('input', e => {
  const text = $('names').value, kind = /^delete/.test(e.inputType) ? 'delete' : 'write', jump = Math.abs(text.length - state.text.length) > 1;
  const sameStep = !!typing && !jump && typing.kind === kind && Date.now() - typing.at < 2000;
  typing = jump ? null : { kind, at: Date.now() };
  const { selectionStart, selectionEnd } = $('names');
  change(setText(state, text), 'the list of players', { sameStep });
  $('names').setSelectionRange(selectionStart, selectionEnd);
});
$('names').addEventListener('blur', () => { typing = null; });

// ── Tap two, or drag ─────────────────────────────────────────────────────────
function trade(a, b) {
  const [one, two] = [nameAt(a), nameAt(b)];
  if (one === null && two === null) { chosen = null; show(); tell(''); return; }
  if (state.units && (one === null || two === null)) {
    const goal = [a, b].some(at => at.court === 0), who = one ?? two;
    if (a.on === 'plan' || !goal) { chosen = null; show(); return tell(state.court.includes(null) ? 'This spot stays empty until you have more players.' : 'Players of the other lines take this spot by turns.'); }
    return change(swap(state, { court: 0 }, { court: one === null ? state.court.indexOf(who) : state.court.findIndex((n, i) => i > 0 && (n === null || n === two)) }), 'the swap', { say: `${who} has a new spot.` });
  }
  const say = one === null || two === null ? `${one ?? two} has a new spot.` : `${one} and ${two} swapped.`;
  // Said with the reason, and nothing changes.
  const [court, bench] = [[...teamOn(a.on).court], [...teamOn(a.on).bench]], list = at => ('court' in at ? [court, at.court] : [bench, at.bench]), [la, i] = list(a), [lb, j] = list(b);
  [la[i], lb[j]] = [two, one]; const why = refusal(state, court, bench.filter(n => n !== null));
  if (why) { chosen = null; show(); return tell(why); }
  if (a.on !== 'plan') return change(state.units ? changePlaces(state, one, two) : swap(state, a, b), 'the swap', { say });
  const next = swapInBlock(state, openBlock, a, b);
  if (next === state) { chosen = null; show(); return tell(state.units ? 'Choose the goalkeeper in the line-up.' : 'Within a set nobody changes the place. Swap with the bench.'); }
  if (state.units) return change(next, 'the swap', { say });
  change(next, 'the swap', { say: [say, ...(openBlock ? schedule(next).words : ['The plan was made again.'].filter(() => !state.edits.length))].join(' ') });
}
function tap(at) {
  if (!chosen || chosen.on !== at.on || (!state.units && 'bench' in chosen && 'bench' in at)) chosen = isChosen(at) ? null : at;   // two on the bench: the second one is meant
  else if (isChosen(at)) chosen = null;
  else return trade(chosen, at);
  show(); tell('');
}

let drag = null, justDragged = false;
// The place under the finger, or the nearest one if it is close.
function placeAt(x, y, own) {
  let best = null, near = 44;
  for (const b of own.closest('[data-board]').querySelectorAll('[data-at]')) {
    if (b === own) continue;
    const r = b.getBoundingClientRect(), far = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    if (far < near) { near = far; best = b; }
  }
  return best;
}
function follow() {
  const { b, x, y, x0, y0, scroll } = drag;
  b.style.setProperty('--dx', `${x - x0}px`); b.style.setProperty('--dy', `${y - y0 + scrollY - scroll}px`);
  const over = placeAt(x, y, b);
  if (over !== drag.over) { drag.over?.classList.remove('over'); over?.classList.add('over'); drag.over = over; }
}
// On a small phone the bench may be below the screen: near the edge the page
// moves along.
function edge() {
  if (!drag?.moving) return;
  const bottom = innerHeight - $('bar').offsetHeight, by = drag.y < 70 ? -8 : drag.y > bottom - 40 ? 8 : 0;
  if (by) { scrollBy({ top: by, behavior: 'instant' }); follow(); }
  requestAnimationFrame(edge);
}
function endDrag(drop) {
  if (!drag) return;
  const { b, over, moving } = drag;
  drag = null;
  b.classList.remove('dragged'); over?.classList.remove('over');
  b.style.removeProperty('--dx'); b.style.removeProperty('--dy');
  if (!moving) return;
  justDragged = true; setTimeout(() => { justDragged = false; }, 0);      // the click that follows is not a tap
  if (drop && over) trade(JSON.parse(b.dataset.at), JSON.parse(over.dataset.at)); else tell('');
}
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-at]');
  if (!b || drag || e.button || nameAt(JSON.parse(b.dataset.at)) === null) return;
  drag = { b, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, scroll: scrollY, moving: false, over: null };
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.moving) {
    if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 8) return;
    drag.moving = true; chosen = null; show(); tell('Let go on another player to swap.');
    drag.b.classList.add('dragged'); try { drag.b.setPointerCapture(drag.id); } catch { /* the finger is gone */ }
    requestAnimationFrame(edge);
  }
  follow();
});
addEventListener('pointerup', e => { if (e.pointerId === drag?.id) endDrag(true); });
addEventListener('pointercancel', e => { if (e.pointerId === drag?.id) endDrag(false); });
document.addEventListener('click', e => { const b = e.target.closest('[data-at]'); if (b && !justDragged) tap(JSON.parse(b.dataset.at)); });

// ── The plan: open a block, open a player, and back ──────────────────────────
document.addEventListener('click', e => {
  const row = e.target.closest('.row'); if (!row) return;
  chosen = null;
  if (row.dataset.block) { openBlock = openBlock === +row.dataset.block ? null : +row.dataset.block; openTurns = null; }
  else openPlayer = openPlayer === row.dataset.player ? null : row.dataset.player;
  show(); tell('');
  const box = row.dataset.block ? $('block-panel') : $('player-panel');
  if (!box.hidden) row.parentNode.scrollIntoView({ block: row.parentNode.offsetHeight > innerHeight / 2 ? 'start' : 'nearest' });
});
document.addEventListener('click', e => {
  const b = e.target.closest('.to-turns'); if (!b) return;
  chosen = null; openTurns = openTurns === +b.dataset.turns ? null : +b.dataset.turns; openBlock = null; show(); tell('');
  if (openTurns !== null) b.scrollIntoView({ block: 'start' });
});
$('back-to-fair').addEventListener('click', () => { change(backToFair(state), 'back to the fair plan', { say: 'This is the fair plan again.' }); $('h-plan').focus({ preventScroll: true }); });
const note = (part, what) => { change(setNote(state, openPlayer, part), what); };
$('comes').addEventListener('change', e => note({ from: +e.target.value * lengthOf(state) }, 'the time a player comes'));
$('leaves').addEventListener('change', e => note({ to: +e.target.value === blocksOf(state) ? null : +e.target.value * lengthOf(state) }, 'the time a player leaves'));
$('no-double').addEventListener('change', e => note({ noDouble: e.target.checked }, 'not twice in a row'));

// ── The sheet: on paper, as a picture, as a link ─────────────────────────────
// Only counts, with the sport and nothing else, and only after "Accept".
function count(what) {
  if (window.cookieChoice?.() !== 'yes') return false;
  gtag('event', what, { sport: GAMES[state.game].sport });
  return true;
}
let planCounted = false;
function countOnce() { if (!planCounted) planCounted = count('match_day_plan'); }

const brush = document.createElement('canvas').getContext('2d');
const measure = (text, size, bold) => { brush.font = `${bold ? 700 : 400} ${size}px Helvetica, Arial, sans-serif`; return brush.measureText(text).width; };
function draw(sheet, options) {
  const svg = document.querySelector(`.court svg[data-sport="${GAMES[sheet.game].sport}"]`);
  return drawSheet(sheet, { box: svg.getAttribute('viewBox').split(' ').map(Number), inside: svg.innerHTML }, measure, options);
}
const theSheet = () => (isShared ? shared : state.names.length ? sheetOf(state) : null), called = sheet => `Match Day: ${readSheet(sheet).title}`;
// On paper a coach of a club has its name and logo. The board keeps them on this device
// (CLUB_LOOK_KEY in courtdraw-app.html) and takes them away with the club or the account.
// Here they are only read. The app has an address of its own and does not see them.
const logoReady = new Image();   // so that it is there when the print begins, and its shape is known
function myClub() {
  try {
    const club = clubOf(JSON.parse(localStorage.getItem('courtdraw_club_look')));
    if (club?.logo && logoReady.src !== club.logo) logoReady.src = club.logo;
    return club && logoReady.naturalWidth ? { ...club, ratio: logoReady.naturalWidth / logoReady.naturalHeight } : club;
  } catch { return null; }
}
myClub();
// Also when somebody prints from the menu of the browser.
const usualTitle = document.title;
addEventListener('beforeprint', () => {
  const sheet = theSheet(); if (!sheet) return;
  $('paper').innerHTML = draw(sheet, { toFill: true, club: myClub() }).map(page => asSvg([page], called(sheet))).join('');      // names are escaped in sheet.mjs
  document.body.classList.add('on-paper'); document.title = 'Match Day';
});
addEventListener('afterprint', () => { document.body.classList.remove('on-paper'); document.title = usualTitle; $('paper').replaceChildren(); if (theSheet()) sheetIsOut(); });
$('print').addEventListener('click', () => { count('match_day_print'); print(); });

async function picture() {
  const sheet = theSheet(), pages = draw(sheet), margin = 26, scale = pictureScale(pages.length, margin), image = new Image(), canvas = document.createElement('canvas');
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(asSvg(pages, called(sheet), { margin, scale }))}`;
  await image.decode();
  [canvas.width, canvas.height] = pictureSize(pages.length, margin, scale);
  canvas.getContext('2d').drawImage(image, 0, 0);
  return new Promise((done, fail) => { canvas.toBlob(blob => (blob ? done(new File([blob], 'match-day.png', { type: 'image/png' })) : fail(new Error('no picture'))), 'image/png'); });
}
$('picture').addEventListener('click', async () => {
  count('match_day_picture');
  try {
    const file = await picture();
    // On a phone the share sheet has "Save Image"; a download would hide it in Files.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return sheetIsOut(); } catch (e) { if (e.name === 'AbortError') return; }
    }
    const link = document.createElement('a'), url = URL.createObjectURL(file);
    link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    tell('The picture is saved in your downloads.'); sheetIsOut();
  } catch { tell('This browser cannot make the picture. Print the sheet instead.'); }
});

// Asked each time: the link goes to other people.
function askNames(open, focus) {
  const numbers = state.names.filter(n => /^\d{1,3}(\s|$)/.test(n)).length;
  $('no-names').textContent = numbers === 0 ? 'Initials only' : numbers === state.names.length ? 'Numbers only' : 'No names';
  $('ask-names').hidden = !open; $('ways').hidden = open; $('link-box').hidden = true;
  if (focus) (open ? $('no-names') : $('share')).focus();
}
$('share').addEventListener('click', () => { tell(''); askNames(true, true); });
$('no-share').addEventListener('click', () => askNames(false, true));
async function share(withNames) {
  const sheet = sheetOf(state), url = `${HOME}/match-day/#m=${pack(withNames ? sheet : relabel(sheet, withoutNames(sheet.names)))}`;
  count('match_day_share'); askNames(false, true);
  if (navigator.share) try { await navigator.share({ url }); return sheetIsOut(); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); tell('The link is copied.'); sheetIsOut(); }
  catch { $('link-box').hidden = false; $('link').value = url; $('link').focus(); $('link').select(); tell('Copy this link.'); }
}
$('no-names').addEventListener('click', () => share(false));
$('with-names').addEventListener('click', () => share(true));

// To the board, with positions and no names. It takes a waiting play from here.
function queuePlay(s) {
  const upright = innerHeight > innerWidth * 1.1;      // the rule of the board
  try {
    sessionStorage.setItem('courtdraw_queued_play', JSON.stringify({
      name: GAMES[s.game].play ?? titleOf(s), courtId: sportOf(s).court,
      tokens: spotsOf(s).map(spot => ({ team: 'blue', label: spot[0], pct: onBoard(s.game, spot, upright) })), objects: [], phases: [], currentPhase: 0,
    }));
  } catch { /* storage blocked: the board opens as usual */ }
}
$('to-board').addEventListener('click', e => {
  count('match_day_board');
  if (!isApp) return queuePlay(state);
  e.preventDefault(); location.assign(`${HOME}/match-day/#board=${state.game},${state.formation}`);
});

// ── On the home screen ───────────────────────────────────────────────────────
// Offered on phones and tablets, and only while the address of the app answers
// with its icon. The card comes when a sheet is printed, saved or shared, never
// while somebody works, and never again once it is closed. The small line stays.
const mayInstall = !isShared && isHandheld() && !isInstalled(), device = deviceOf(navigator);
let installable = false, offerTimer = null;
function offerInstall(can) {
  installable = can && !isOnThisPhone(); $('install-entry').hidden = !installable;
  if (!installable) hideOffer();
}
function hideOffer() { clearTimeout(offerTimer); $('offer').hidden = true; }
function sheetIsOut() {
  clearTimeout(offerTimer);
  if (!installable || offerIsClosed()) return;
  // One question at a time: the next sheet is as good.
  offerTimer = setTimeout(() => { if ($('ask-names').hidden && $('link-box').hidden && !document.getElementById('pc-bar')) $('offer').hidden = false; }, 1500);
}
if (mayInstall) {
  const icon = $('offer-icon');
  icon.onload = () => offerInstall(true);
  // After everything else: it must not slow the page down.
  const ask = () => { icon.src = `${isApp ? '' : APP}/icons/icon-v2-192.png`; };
  if (document.readyState === 'complete') ask(); else addEventListener('load', ask);
  if (isApp) watchInstall(() => offerInstall(true), () => { offerInstall(false); tell('Match Day is on your home screen now.'); });
}
$('offer-go').textContent = device.apple ? 'Show how' : 'Install';
// The line-up comes along. Where the app reads the same storage it is there already.
async function install() {
  closeOffer(); hideOffer();
  if (isApp && canInstall()) return askToInstall();
  if (device.apple) countInstall('pwa_ios_prompt_tapped');
  const along = state.names.length && (!isApp || device.apple) ? `#t=${[packTeam(state), packPast(past, GAMES[state.game].sport)].filter(Boolean).join('.')}` : '';
  location.assign(`${isApp ? '' : APP}/install${along}`);
}
$('offer-go').addEventListener('click', install);
$('offer-no').addEventListener('click', () => { closeOffer(); hideOffer(); $('print').focus(); });
// The address in the link itself has no line-up in it: only the way there has.
$('install-entry').addEventListener('click', e => { if (e.target.closest('a')) { e.preventDefault(); install(); } });

// In the app: a line-up that came along is offered once. An iPhone starts the app
// with the same address every time (/install, see app/install-start.mjs), so the answer is remembered.
const CARRIED = `${KEY}_carried`, ANSWERED = `${KEY}_answered`;
function forgetCarried(text) { try { localStorage.removeItem(CARRIED); if (text) localStorage.setItem(ANSWERED, markOf(text)); } catch { /* storage blocked */ } }
if (isApp && !isShared) {
  let text = null, known = null;
  try { text = window.carriedTeam ?? localStorage.getItem(CARRIED); known = localStorage.getItem(ANSWERED); } catch { text = window.carriedTeam ?? null; }
  const [line, matches] = (text ?? '').split('.'), team = text && markOf(text) !== known ? unpackTeam(line) : null, along = matches ? unpackPast(matches) : noPast(), emptyHere = !past.matches.length && along.matches.length > 0;
  if (team?.names.length && (emptyHere || packTeam(team) !== packTeam(state))) {
    const { names, game } = team, first = names.slice(0, 3).join(', '), own = state.names.length;
    $('carried-words').textContent = `Keep the line-up from your browser? ${GAMES[game].title}, ${names.length} ${names.length === 1 ? 'player' : 'players'}: ${first}${names.length > 3 ? '…' : ''}${own ? ' It takes the place of the one here.' : ''}`;
    $('carried').hidden = false;
    const answer = yes => {
      forgetCarried(text); $('carried').hidden = true;
      if (yes) { undo = [...undo, { state, what: 'the line-up from the browser' }].slice(-KEPT); state = team; if (emptyHere) savePast(along); state = settle(state, withLast(past, state, today())); chosen = null; typing = null; go('plan', true); tell('Your line-up is here.'); }
      else $(`h-${step}`).focus({ preventScroll: true });
    };
    $('carried-yes').addEventListener('click', () => answer(true)); $('carried-no').addEventListener('click', () => answer(false));
  } else if (text) forgetCarried(text);
}

// A team of another sport stays as it is until the coach says so.
function askSport(open) { $('other-sport').hidden = !open; }
if (wanted && state.names.length && GAMES[state.game].sport !== wanted) {
  $('other-yes').textContent = `Change to ${SPORTS[wanted].name.toLowerCase()}`;
  $('other-words').textContent = `Your team here is set up for ${sportOf(state).name}. Change it to ${SPORTS[wanted].name.toLowerCase()}? The players stay. Undo brings the old line-up back.`;
  $('other-yes').addEventListener('click', () => { change(setGame(state, SPORTS[wanted].first), 'the sport'); go('match', true); });
  $('other-no').addEventListener('click', () => { askSport(false); $(`h-${step}`).focus({ preventScroll: true }); });
  askSport(true);
}

// Who opens the link reads the sheet, and can go on to a page of their own.
function showShared() {
  document.body.dataset.shared = shared ? 'sheet' : 'broken'; delete document.body.dataset.step;
  $('shared').hidden = false; $('broken').hidden = !!shared; $('shared-sheet').hidden = !shared;
  if (!shared) return;
  const { title, blocks, players } = readSheet(shared), { lines } = shared, all = lines ? shared.periods * shared.minutes : sureOf(shared) * lengthOf(shared), { sets } = sportOf(shared), spots = spotsOf(shared), item = (className, inside) => el('li', '', el('div', className, ...inside));
  $('shared-title').textContent = title;
  showCourt($('shared-court'), GAMES[shared.game].sport);
  $('shared-men').replaceChildren(...spots.map((spot, i) => {
    const name = blocks[0].court[i], man = el('div', name === null ? 'empty' : '', el('i', '', spot[0]), ' ', el('b', '', name ?? '')), { left, top } = onPage(shared.game, spot);
    man.style.left = `${left}%`; man.style.top = `${top}%`; man.style.width = `max(var(--man), ${roomFor(shared, i)}%)`;
    return man;
  }));
  $('shared-bench').textContent = lines ? lineWords(shared).join(' ') : sets ? [...SERVE, ...(liberoLine(shared) ? [`${liberoLine(shared)}.`] : [])].join(' ') : `${frontLine(shared) ? `${frontLine(shared)} ` : ''}Bench: ${blocks[0].bench.join(', ') || 'nobody'}`;
  if (sets) { $('h-shared-start').textContent = 'Set 1'; $('h-shared-changes').textContent = 'Sets'; $('h-shared-minutes').textContent = setsWords(shared); $('shared-changes').className = 'in-sets'; }
  if (lines) { $('h-shared-start').textContent = 'Line 1 and pair 1'; $('h-shared-changes').textContent = 'Lines'; $('h-shared-minutes').textContent = 'Minutes, about'; $('shared-changes').className = 'in-sets'; }
  const still = !sets && !lines && blocks.every(b => !b.in.length && !b.out.length && !b.moves.length);
  $('shared-changes').replaceChildren(...(still ? [] : blocks.slice(sets || lines ? 0 : 1).map((b, i) => { const li = item('row', changeRow(b, i + 1, shared)); if (lines) li.dataset.head = b.head; return li; })));
  $('shared-still').hidden = !still;
  if (shared.rotations) $('shared-turns').replaceChildren(...rotationsOf(shared).flatMap(one => { const box = el('div', 'turns'); fillTurns(box, one, shared.names); return [el('h3', '', `Rotations, ${setsOf(one)}`), el('p', 'note', `${marksOf(one)} The dark place serves.`.trim()), box, ...one.words.map(w => el('p', 'note', w))]; }));
  $('shared-minutes').replaceChildren(...players.map(p => item(p.keeper ? 'row keeper' : 'row', minutesRow(p, all, p.notes.join(', ')))));
}

// ── The rest ─────────────────────────────────────────────────────────────────
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, true); });
document.addEventListener('change', e => {
  if (e.target.name === 'sport') { moreSports(false); change(setGame(state, SPORTS[e.target.value].first), 'the sport'); }
  if (e.target.name === 'size') change(setGame(state, e.target.value), 'the number of players');
  if (e.target.name === 'changes') change({ ...state, changes: +e.target.value }, 'the number of changes');
  if (e.target.name === 'kind') { const next = setByLines(state, e.target.value === 'lines'); change(next, 'the kind of plan', { say: rhythm(next) }); }
  if (e.target.name === 'lines' || e.target.name === 'defenders') { const next = chooseCount(state, +(e.target.name !== 'lines'), +e.target.value); change(next, 'the number of lines', { say: `${countWords(countOf(next))}.` }); }
  if (e.target.name === 'equal') { const next = { ...state, units: { ...state.units, share: e.target.value === 'equal' } }; change(next, 'equal time', { say: shareWords(next) }); }
  if (e.target.closest('#trained')) { const { value, checked, dataset: { role } } = e.target, next = setTick(state, value, role, checked); change(next, 'the tick for the front row', { say: `${value}: ${checked ? role : `no ${role}`}. ${frontWord(next)}` }); }
  if (e.target.id === 'uncontested') change(setUncontested(state, e.target.checked), 'uncontested scrums', { say: e.target.checked ? 'Uncontested scrums: anybody may stand in the front row.' : 'Only ticked players stand in the front row.' });
  if (e.target.name === 'sets') sets(setTime(state, { periods: +e.target.value }));
  if (e.target.id === 'every-set') sets(setAllSets(state, e.target.checked));
  if (e.target.id === 'pairs') sets(setTime(state, { changes: +e.target.checked }));
  if (/^libero-/.test(e.target.id)) { const now = [$('libero-1').value, $('libero-2').value].filter(Boolean); change(setLiberos(state, now), 'the libero', { say: now.length ? `Libero: ${now.join(', ')}.` : 'No libero.' }); }
  if (e.target.id === 'setter') { const name = e.target.value || null; change(chooseFor(state, 'setters', sixOpen(), name), 'the setter', { say: name ? `${name} is the setter.` : 'No setter in this set.' }); }
  if (e.target.name === 'begin') change(withTurns(state, { bySetter: e.target.value === 'setter' }), 'the first rotation');
  if (e.target.closest('#relieved')) { const { value, checked } = e.target, [libero] = liberosOf(state); change(withTurns(state, { relieved: [...rotatedBy(state).relieved.filter(n => n !== value), ...(checked ? [value] : [])] }), 'the libero in the back row', { say: `${libero} ${checked ? 'comes' : 'does not come'} in for ${value}.` }); }
  if (e.target.id === 'served') { const name = e.target.value || null, [libero] = liberosOf(state); change(chooseFor(state, 'servedFor', sixOpen(), name), 'the serve of the libero', { say: name ? `${libero} serves for ${name}.` : `${libero} does not serve.` }); }
  if (e.target.id === 'rotations') change(withTurns(state, { rotations: e.target.checked }), 'the rotations on the sheet', { say: e.target.checked ? 'The sheet has a page with the rotations of each set.' : 'The sheet is without the rotations.' });
  if (e.target.name === 'keeper') change({ ...state, keeperChanges: e.target.value === 'changes' }, 'the goalkeeper');
  if (e.target.id === 'periods' || e.target.id === 'minutes') { const n = parseInt(e.target.value, 10); e.target.value = ''; if (n > 0) time(e.target.id, n); show(); }
  if (e.target.id === 'second') change({ ...state, second: e.target.value }, 'the goalkeeper');
  if (e.target.id === 'formation') change(setFormation(state, e.target.value), 'the formation');
});
// The other sports open below the two, and close again with the choice.
function moreSports(open) { $('all-sports').hidden = !open; $('more-sports').setAttribute('aria-expanded', open); }
$('more-sports').addEventListener('click', () => moreSports($('all-sports').hidden));
$('all-sports').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  recent = [b.dataset.sport, GAMES[state.game].sport]; moreSports(false);
  change(setGame(state, SPORTS[b.dataset.sport].first), 'the sport'); document.querySelector('[name="sport"]').focus({ preventScroll: true });
});
const sets = next => change(next, 'the sets', { say: rhythm(next) });
const time = (part, n) => { const next = setTime(state, { [part]: n }); change(next, 'the time', { say: `${next[part]} ${part}. ${rhythm(next)}` }); };
// Minutes go up and down by five or by one: see SPORTS.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-more]'); if (!b) return;
  const part = b.dataset.more, by = +b.dataset.by, step = part === 'minutes' ? sportOf(state).step : 1;
  time(part, Math.max(1, by > 0 ? (Math.floor(state[part] / step) + 1) * step : (Math.ceil(state[part] / step) - 1) * step));
});
$('undo').addEventListener('click', takeBack);
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); takeBack(); }
  if (e.key !== 'Escape') return;
  if (!$('all-sports').hidden) { moreSports(false); $('more-sports').focus(); } else if (!$('ask-names').hidden) askNames(false, true); else if (drag) endDrag(false); else if (chosen) { chosen = null; show(); tell(''); }
});
$('names').addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo') { e.preventDefault(); takeBack(); } });

function ask(open) { $('sure').hidden = !open; $('again').hidden = open; (open ? $('no') : $('again')).focus(); }
$('again').addEventListener('click', () => { loadPast(); $('sure-words').textContent = `Delete the players and the line-up from this device? You cannot undo this.${past.matches.length ? ' The last matches stay: you delete them in step 3.' : ''}`; ask(true); });
$('no').addEventListener('click', () => ask(false));
$('yes').addEventListener('click', () => {
  state = setGame(fresh(), state.game); undo = []; step = 'match'; chosen = null; typing = null; openBlock = openPlayer = openTurns = pastRow = null; pastOpen = false;
  hideOffer(); askSport(false); forgetCarried(); show(); try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  if (past.open) { savePast(nextPast(past)); show(); }
  ask(false); tell(past.matches.length ? 'The team is deleted. The last matches are still in step 3.' : 'Everything is deleted.'); $('names').focus();
});

for (const c of document.querySelectorAll('#line-up .court svg')) { $('plan-court').prepend(c.cloneNode(true)); $('shared-court').prepend(c.cloneNode(true)); }
wide.addEventListener?.('change', () => { if (isShared) return; show(); tell($('say').textContent); });
if (isShared) showShared(); else { show(); tell(''); }
// Another link in the same tab changes only the end of the address, and the way
// to a page of one's own not even that: a new entry in the history, so that
// "back" shows the sheet again.
addEventListener('hashchange', () => { if (location.hash.startsWith('#m=')) location.reload(); });
addEventListener('popstate', e => { if (!location.hash && (typeof e.state?.sheet === 'string') !== isShared) location.reload(); });
$('own').addEventListener('click', e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault(); history.pushState(null, '', $('own').href); location.reload();
});
try { localStorage.setItem(`${KEY}_try`, '1'); localStorage.removeItem(`${KEY}_try`); } catch { $('not-kept').hidden = false; }
// Opens without a connection from the second visit on: sw.js keeps every page.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
