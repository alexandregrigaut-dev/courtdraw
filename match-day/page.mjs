// Match Day: the page. What a change does is in teams.mjs; here it is shown,
// kept on this device and taken back. Names are only ever written as text.
import { possibleChanges } from './plan.mjs';
import { GAMES, MOST, MOST_MINUTES, MOST_PERIODS, canChangeKeeper, fresh, isState, onPage, parseNames, setFormation, setGame, setText, setTime, spotsOf, swap } from './teams.mjs';

const KEY = 'courtdraw_match_day', KEPT = 40;
const $ = id => document.getElementById(id);
let state = fresh(), undo = [], step = 'match', chosen = null, canKeep = true;

// ── On this device ───────────────────────────────────────────────────────────
try {
  const kept = JSON.parse(localStorage.getItem(KEY));
  if (kept?.v === 1 && isState(kept.state)) {
    state = kept.state; step = kept.step === 'line-up' ? 'line-up' : 'match';
    undo = Array.isArray(kept.undo) ? kept.undo.filter(u => isState(u?.state) && typeof u.what === 'string') : [];
  }
} catch { /* nothing there, or not ours */ }
function keep() {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, state, undo, step })); canKeep = true; }
  catch { canKeep = false; }
  $('not-kept').hidden = canKeep;
}

function change(next, what, { sameStep = false, say = '' } = {}) {
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  if (!sameStep) undo = [...undo, { state, what }].slice(-KEPT);
  state = next; chosen = null;
  keep(); show(); tell(say);
}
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
  if (!players) return 'Add your players first.';
  if (empty) return `${empty === 1 ? '1 spot is' : `${empty} spots are`} empty.`;
  return 'Tap two to swap, or drag.';
}
function rhythm() {
  const every = state.minutes / (state.changes + 1);
  if (state.changes) return `Players change every ${Math.floor(every) || ''}${every % 1 ? '½' : ''} minutes.`;
  return state.periods > 1 ? 'Players change only between periods.' : 'Nobody changes.';
}
function tell(words) { $('say').textContent = words || (step === 'line-up' || wide.matches ? hint() : ''); }

// ── Showing ──────────────────────────────────────────────────────────────────
const wide = matchMedia('(min-width: 900px)');
const nameAt = at => ('court' in at ? state.court[at.court] : state.bench[at.bench]);
const isChosen = at => !!chosen && JSON.stringify(at) === JSON.stringify(chosen);

// As many buttons as there are players; the ones that are there stay, so that
// the keyboard does not lose its place.
function buttons(box, count, make) {
  while (box.children.length > count) box.lastChild.remove();
  while (box.children.length < count) { const b = document.createElement('button'); b.type = 'button'; box.append(b); }
  [...box.children].forEach(make);
}
function show() {
  const { sport, formations } = GAMES[state.game], football = sport === 'football', spots = spotsOf(state);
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
  $('every').textContent = rhythm();
  $('keeper-box').hidden = !canChangeKeeper(state);
  for (const r of document.querySelectorAll('[name="keeper"]')) r.checked = (r.value === 'changes') === state.keeperChanges;

  $('formation-box').hidden = !football;
  if ($('formation').dataset.of !== state.game) {
    $('formation').replaceChildren(...Object.keys(formations).map(f => new Option(f, f)));
    $('formation').dataset.of = state.game;
  }
  $('formation').value = state.formation;
  for (const c of document.querySelectorAll('.court svg')) c.toggleAttribute('hidden', c.dataset.sport !== sport);

  buttons($('men'), spots.length, (b, i) => {
    const at = { court: i }, pos = spots[i][0], name = state.court[i], { left, top } = onPage(state.game, spots[i]);
    paint(b, at, name, `${name ?? 'Empty spot'}, ${pos}`);
    b.style.left = `${left}%`; b.style.top = `${top}%`;
    b.classList.toggle('empty', name === null);
    b.style.width = `max(var(--man), ${roomFor(spots, i)}%)`;
    b.firstChild.textContent = pos;
  });
  buttons($('bench'), state.bench.length, (b, i) => paint(b, { bench: i }, state.bench[i], `${state.bench[i]}, on the bench`));
  $('nobody').hidden = !!state.bench.length;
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
  step = to; chosen = null; typing = null; keep(); show(); tell('');
  if (!wide.matches) scrollTo(0, 0);
  if (focus) $(to === 'match' ? 'h-match' : 'h-line-up').focus({ preventScroll: true });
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
  change(swap(state, a, b), 'the swap', { say });
}
function tap(at) {
  if (!chosen || ('bench' in chosen && 'bench' in at)) chosen = isChosen(at) ? null : at;   // two on the bench: the second one is meant
  else if (isChosen(at)) chosen = null;
  else return trade(chosen, at);
  show(); tell('');
}

let drag = null, justDragged = false;
const places = () => [...$('men').children, ...$('bench').children];
// The place under the finger, or the nearest one if it is close.
function placeAt(x, y, own) {
  let best = null, near = 44;
  for (const b of places()) {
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
$('line-up').addEventListener('pointerdown', e => {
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
$('line-up').addEventListener('click', e => { const b = e.target.closest('[data-at]'); if (b && !justDragged) tap(JSON.parse(b.dataset.at)); });

// ── The rest ─────────────────────────────────────────────────────────────────
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, true); });
document.addEventListener('change', e => {
  if (e.target.name === 'sport') change(setGame(state, e.target.value === 'basketball' ? '5v5' : '9v9'), 'the sport');
  if (e.target.name === 'size') change(setGame(state, e.target.value), 'the number of players');
  if (e.target.name === 'changes') change({ ...state, changes: +e.target.value }, 'the number of changes');
  if (e.target.name === 'keeper') change({ ...state, keeperChanges: e.target.value === 'changes' }, 'the goalkeeper');
  if (e.target.id === 'periods' || e.target.id === 'minutes') { const n = parseInt(e.target.value, 10); e.target.value = ''; if (n > 0) time(e.target.id, n); show(); }
  if (e.target.id === 'formation') change(setFormation(state, e.target.value), 'the formation');
});
const time = (part, n) => change(setTime(state, { [part]: n }), 'the time');
// Minutes go up and down by five in football, by one in basketball.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-more]'); if (!b) return;
  const part = b.dataset.more, by = +b.dataset.by, step = part === 'minutes' && GAMES[state.game].sport === 'football' ? 5 : 1;
  time(part, Math.max(1, by > 0 ? (Math.floor(state[part] / step) + 1) * step : (Math.ceil(state[part] / step) - 1) * step));
  tell(`${state[part]} ${part}. ${rhythm()}`);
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
  state = fresh(); undo = []; step = 'match'; chosen = null; typing = null;
  show(); try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  ask(false); tell('Everything is deleted.'); $('names').focus();
});

wide.addEventListener?.('change', () => tell(''));
show(); tell('');
try { localStorage.setItem(`${KEY}_try`, '1'); localStorage.removeItem(`${KEY}_try`); } catch { $('not-kept').hidden = false; }
// Opens without a connection from the second visit on: sw.js keeps every page.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
