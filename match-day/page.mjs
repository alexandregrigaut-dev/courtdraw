// Match Day: the page. What a change does is in teams.mjs; here it is shown,
// kept on this device and taken back. Names are only ever written as text.
import { possibleChanges } from './plan.mjs';
import { GAMES, MOST, MOST_MINUTES, MOST_PERIODS, canChangeKeeper, complete, fresh, isState, noteOf, onPage, parseNames, setFormation, setGame, setNote, setText, setTime, spotsOf, swap } from './teams.mjs';
import { backToFair, blocksOf, isReady, lengthOf, minutes, schedule, secondKeeper, settle, swapInBlock } from './schedule.mjs';

const KEY = 'courtdraw_match_day', KEPT = 40;
const $ = id => document.getElementById(id);
const STEPS = ['match', 'line-up', 'plan'];
let state = fresh(), undo = [], step = 'match', chosen = null, canKeep = true;
let openBlock = null, openPlayer = null;      // what is open on the plan screen

// ── On this device ───────────────────────────────────────────────────────────
try {
  const kept = JSON.parse(localStorage.getItem(KEY));
  const mine = s => !!s && isState(complete(s));
  if (kept?.v === 1 && mine(kept.state)) {
    state = complete(kept.state); step = STEPS.includes(kept.step) ? kept.step : 'match';
    undo = Array.isArray(kept.undo) ? kept.undo.filter(u => mine(u?.state) && typeof u.what === 'string').map(u => ({ ...u, state: complete(u.state) })) : [];
  }
} catch { /* nothing there, or not ours */ }
function keep() {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, state, undo, step })); canKeep = true; }
  catch { canKeep = false; }
  $('not-kept').hidden = canKeep;
}

function change(next, what, { sameStep = false, say = '' } = {}) {
  next = settle(state, next);
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  if (next.remade && !state.remade) say = `${say} ${REMADE}`.trim();
  if (!sameStep) undo = [...undo, { state, what }].slice(-KEPT);
  state = next; chosen = null;
  keep(); show(); tell(say);
}
const REMADE = 'The plan was made again, without your changes. Undo brings them back.';
function takeBack() {
  const last = undo.pop();
  if (!last) return;
  state = last.state; chosen = null; typing = null;
  keep(); show(); tell(`Undone: ${last.what}.`);
}

// ── What the page says ───────────────────────────────────────────────────────
function hint() {
  const players = state.names.length, empty = state.court.filter(n => n === null).length;
  if (chosen) return `${nameAt(chosen) ?? 'Empty spot'}: now tap the other player.`;
  if (step === 'plan' && !wide.matches) return openBlock === null || !players ? '' : 'Tap two to swap, or drag.';
  if (!players) return 'Add your players first.';
  if (empty) return `${empty === 1 ? '1 spot is' : `${empty} spots are`} empty.`;
  return 'Tap two to swap, or drag.';
}
function rhythm(s) {
  if (s.changes) return `Players change every ${minutes(lengthOf(s))} minutes.`;
  return s.periods > 1 ? 'Players change only between periods.' : 'Nobody changes.';
}
function tell(words) { $('say').textContent = words || (step !== 'match' || wide.matches ? hint() : ''); }

// ── Showing ──────────────────────────────────────────────────────────────────
const wide = matchMedia('(min-width: 900px)');
// A place is { on, court: 3 } or { on, bench: 0 }: on the line-up, or on the
// court of the block that is open in the plan.
const teamOn = on => (on === 'plan' ? schedule(state).blocks[openBlock] : state);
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
  const { sport, formations } = GAMES[state.game], football = sport === 'football';
  document.body.dataset.step = step;
  for (const b of document.querySelectorAll('[data-go]')) if (b.dataset.go === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  for (const r of document.querySelectorAll('[name="sport"]')) r.checked = r.value === sport;
  for (const r of document.querySelectorAll('[name="size"]')) r.checked = r.value === state.game;
  $('sizes').hidden = !football;
  $('goal-first').hidden = !football;
  if ($('names').value !== state.text) $('names').value = state.text;
  const typed = parseNames(state.text).length;
  $('count').textContent = typed;
  $('too-many').hidden = typed < MOST;
  $('undo').disabled = !undo.length;

  for (const part of ['periods', 'minutes']) if ($(part) !== document.activeElement || !$(part).value || +$(part).value === state[part]) $(part).value = state[part];
  for (const b of document.querySelectorAll('[data-more]')) b.setAttribute('aria-disabled', state[b.dataset.more] === (+b.dataset.by < 0 ? 1 : b.dataset.more === 'periods' ? MOST_PERIODS : MOST_MINUTES));
  const can = possibleChanges(state.periods, state.minutes);
  for (const r of document.querySelectorAll('[name="changes"]')) { r.parentNode.hidden = !can.includes(+r.value); r.checked = +r.value === state.changes; }
  $('every').textContent = rhythm(state);
  $('keeper-box').hidden = !canChangeKeeper(state);
  for (const r of document.querySelectorAll('[name="keeper"]')) r.checked = (r.value === 'changes') === state.keeperChanges;
  $('second-box').hidden = !state.keeperChanges || state.names.length < 2;
  options($('second'), state.names.filter(n => n !== state.court[0]).map(n => [n, n]), secondKeeper(state));

  $('formation-box').hidden = !football;
  options($('formation'), Object.keys(formations).map(f => [f, f]), state.formation);
  for (const c of document.querySelectorAll('.court svg')) c.toggleAttribute('hidden', c.dataset.sport !== sport);

  team('line-up', $('men'), $('bench'));
  $('nobody').hidden = !!state.bench.length;
  showPlan();
}
function options(select, all, value) {
  const of = JSON.stringify(all);
  if (select.dataset.of !== of) { select.replaceChildren(...all.map(([v, words]) => new Option(words, v))); select.dataset.of = of; }
  select.value = value;
}
// The players of one court, and its bench.
function team(on, men, benchBox) {
  const spots = spotsOf(state), { court, bench } = teamOn(on);
  buttons(men, spots.length, (b, i) => {
    const at = { on, court: i }, pos = spots[i][0], name = court[i], { left, top } = onPage(state.game, spots[i]);
    paint(b, at, name, `${name ?? 'Empty spot'}, ${pos}`);
    b.style.left = `${left}%`; b.style.top = `${top}%`;
    b.classList.toggle('empty', name === null);
    b.style.width = `max(var(--man), ${roomFor(spots, i)}%)`;
    b.firstChild.textContent = pos;
  });
  buttons(benchBox, bench.length, (b, i) => paint(b, { on, bench: i }, bench[i], `${bench[i]}, on the bench`));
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
  if (none) { $('home-of-panels').append($('block-panel'), $('player-panel')); return; }
  // A large team takes a moment on an old phone: the page is shown first.
  $('making').hidden = isReady(state);
  if (isReady(state)) return drawPlan();
  soon = setTimeout(() => { drawPlan(); tell($('say').textContent); }, typing ? 300 : 0);
}
function drawPlan() {
  const { blocks, players, words } = schedule(state), length = lengthOf(state), still = blocks.length > 1 && blocks.every(b => !b.in.length && !b.out.length && !b.moves.length);
  $('making').hidden = true;
  if (openBlock >= blocks.length) openBlock = null;
  if (openPlayer !== null && !state.names.includes(openPlayer)) openPlayer = null;
  // The panels leave the lists before rows are taken away.
  $('home-of-panels').append(...[[$('block-panel'), openBlock], [$('player-panel'), openPlayer]].filter(([, x]) => x === null).map(([box]) => box));
  $('remade').hidden = !state.remade; $('remade').textContent = REMADE;
  $('words').replaceChildren(...words.map(w => el('p', '', w)));
  $('back-to-fair').hidden = !state.edits.length;

  $('nothing-changes').hidden = blocks.length > 1 && !still;
  rows($('changes'), still ? 1 : blocks.length, (b, i) => {
    const x = blocks[i], line = (word, all, pos) => (all.length ? [el('span', `line ${word.toLowerCase()}`, el('i', '', word), el('span', '', ...all.flatMap((p, k) => [el('span', 'one', el('b', '', pos ? p.name : p), pos ? el('small', '', ` ${p.pos}`) : '', k < all.length - 1 ? ',' : ''), ' '])))] : []);
    const time = el('span', 'time-of', i ? `${minutes(x.minute)}'` : 'Start', ...(x.when ? [el('small', '', x.when)] : []));
    const who = i ? [...line('IN', x.in, true), ...line('OUT', x.out), ...line('MOVE', x.moves, true)] : [el('span', 'line', el('span', '', x.court.filter(Boolean).join(', ')))];
    b.replaceChildren(time, el('span', 'who', ...(who.length ? who : [el('span', 'line', 'No change')]), ...(x.edited ? [el('span', 'edited', 'Changed by you')] : [])));
    b.dataset.block = i; b.setAttribute('aria-expanded', i === openBlock);
  });
  if (still && openBlock) openBlock = null;
  panel($('block-panel'), $('changes'), openBlock);
  if (openBlock !== null) {
    team('plan', $('plan-men'), $('plan-bench'));
    $('plan-nobody').hidden = !!blocks[openBlock].bench.length;
    $('is-line-up').hidden = openBlock !== 0;
  }

  const apart = players.filter(p => p.keeper), rest = players.filter(p => !p.keeper), all = blocks.length * length, order = [...rest, ...apart];
  $('late').hidden = !state.notes.some(x => x.from || x.to !== null);
  rows($('minutes-of'), order.length, (b, i) => {
    const p = order[i], bar = el('span', 'bar', el('span', '')); bar.firstChild.style.width = `${p.total / all * 100}%`;
    const notes = [p.from ? `from ${minutes(p.from * length)}'` : '', p.to < blocks.length ? `until ${minutes(p.to * length)}'` : '', p.note.noDouble ? 'not twice in a row' : ''].filter(Boolean).join(', ');
    b.replaceChildren(el('span', 'name', p.name, ...(notes ? [el('small', '', notes)] : [])), ...(p.keeper ? [] : [bar]), el('span', 'min', minutes(p.total), ...(p.keeper ? [' in goal'] : p.goal ? [el('small', '', `${minutes(p.goal)} in goal`)] : [])));
    b.classList.toggle('keeper', p.keeper);
    b.dataset.player = p.name; b.setAttribute('aria-expanded', p.name === openPlayer);
    b.setAttribute('aria-label', `${p.name}, ${minutes(p.total)} minutes${p.goal ? `, ${p.keeper ? 'all' : minutes(p.goal)} in goal` : ''}${notes ? `, ${notes}` : ''}`);
  });
  panel($('player-panel'), $('minutes-of'), openPlayer === null ? null : order.findIndex(p => p.name === openPlayer));
  if (openPlayer !== null) {
    const p = players.find(x => x.name === openPlayer), at = b => [b, `${minutes(b * length)}'`], inner = blocks.slice(1).map((_, b) => b + 1);
    options($('comes'), [[0, 'At the start'], ...inner.filter(b => b < p.to).map(at)], p.from);
    options($('leaves'), [...inner.filter(b => b > p.from).map(at), [blocks.length, 'At the end']], p.to);
    $('no-double').checked = p.note.noDouble;
  }
}
// A long name may be as wide as the next player on its height allows.
function roomFor(spots, i) {
  const all = spots.map(s => onPage(state.game, s)), me = all[i];
  return Math.min(34, 2 * me.left, 2 * (100 - me.left), ...all.filter(o => o !== me && Math.abs(o.top - me.top) < 17).map(o => Math.abs(o.left - me.left) - 1));
}
function paint(b, at, name, label) {
  if (!b.firstChild) b.append(document.createElement('i'), document.createElement('b'));
  b.dataset.at = JSON.stringify(at);
  b.lastChild.textContent = name ?? '';
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-pressed', isChosen(at));
}

function go(to, focus) {
  step = to; chosen = null; typing = null; openBlock = openPlayer = null; keep(); show(); tell('');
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
  const say = one === null || two === null ? `${one ?? two} has a new spot.` : `${one} and ${two} swapped.`;
  if (a.on !== 'plan') return change(swap(state, a, b), 'the swap', { say });
  const next = swapInBlock(state, openBlock, a, b);
  change(next, 'the swap', { say: [say, ...(openBlock ? schedule(next).words : ['The plan was made again.'].filter(() => !state.edits.length))].join(' ') });
}
function tap(at) {
  if (!chosen || chosen.on !== at.on || ('bench' in chosen && 'bench' in at)) chosen = isChosen(at) ? null : at;   // two on the bench: the second one is meant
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
  if (row.dataset.block) openBlock = openBlock === +row.dataset.block ? null : +row.dataset.block;
  else openPlayer = openPlayer === row.dataset.player ? null : row.dataset.player;
  show(); tell('');
  const box = row.dataset.block ? $('block-panel') : $('player-panel');
  if (!box.hidden) row.parentNode.scrollIntoView({ block: row.parentNode.offsetHeight > innerHeight / 2 ? 'start' : 'nearest' });
});
$('back-to-fair').addEventListener('click', () => { change(backToFair(state), 'back to the fair plan', { say: 'This is the fair plan again.' }); $('h-plan').focus({ preventScroll: true }); });
const note = (part, what) => { change(setNote(state, openPlayer, part), what); };
$('comes').addEventListener('change', e => note({ from: +e.target.value * lengthOf(state) }, 'the time a player comes'));
$('leaves').addEventListener('change', e => note({ to: +e.target.value === blocksOf(state) ? null : +e.target.value * lengthOf(state) }, 'the time a player leaves'));
$('no-double').addEventListener('change', e => note({ noDouble: e.target.checked }, 'not twice in a row'));

// ── The rest ─────────────────────────────────────────────────────────────────
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, true); });
document.addEventListener('change', e => {
  if (e.target.name === 'sport') change(setGame(state, e.target.value === 'basketball' ? '5v5' : '9v9'), 'the sport');
  if (e.target.name === 'size') change(setGame(state, e.target.value), 'the number of players');
  if (e.target.name === 'changes') change({ ...state, changes: +e.target.value }, 'the number of changes');
  if (e.target.name === 'keeper') change({ ...state, keeperChanges: e.target.value === 'changes' }, 'the goalkeeper');
  if (e.target.id === 'periods' || e.target.id === 'minutes') { const n = parseInt(e.target.value, 10); e.target.value = ''; if (n > 0) time(e.target.id, n); show(); }
  if (e.target.id === 'second') change({ ...state, second: e.target.value }, 'the goalkeeper');
  if (e.target.id === 'formation') change(setFormation(state, e.target.value), 'the formation');
});
const time = (part, n) => { const next = setTime(state, { [part]: n }); change(next, 'the time', { say: `${next[part]} ${part}. ${rhythm(next)}` }); };
// Minutes go up and down by five in football, by one in basketball.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-more]'); if (!b) return;
  const part = b.dataset.more, by = +b.dataset.by, step = part === 'minutes' && GAMES[state.game].sport === 'football' ? 5 : 1;
  time(part, Math.max(1, by > 0 ? (Math.floor(state[part] / step) + 1) * step : (Math.ceil(state[part] / step) - 1) * step));
});
$('undo').addEventListener('click', takeBack);
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); takeBack(); }
  if (e.key !== 'Escape') return;
  if (drag) endDrag(false); else if (chosen) { chosen = null; show(); tell(''); }
});
$('names').addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo') { e.preventDefault(); takeBack(); } });

function ask(open) { $('sure').hidden = !open; $('again').hidden = open; (open ? $('no') : $('again')).focus(); }
$('again').addEventListener('click', () => ask(true));
$('no').addEventListener('click', () => ask(false));
$('yes').addEventListener('click', () => {
  state = fresh(); undo = []; step = 'match'; chosen = null; typing = null; openBlock = openPlayer = null;
  show(); try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  ask(false); tell('Everything is deleted.'); $('names').focus();
});

for (const c of document.querySelectorAll('.court svg')) $('plan-court').prepend(c.cloneNode(true));
wide.addEventListener?.('change', () => { show(); tell($('say').textContent); });
show(); tell('');
try { localStorage.setItem(`${KEY}_try`, '1'); localStorage.removeItem(`${KEY}_try`); } catch { $('not-kept').hidden = false; }
// Opens without a connection from the second visit on: sw.js keeps every page.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
