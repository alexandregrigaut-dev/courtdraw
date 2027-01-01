// The quiz: see scripts/quiz-page.mjs, which writes this into the page. Nothing is kept:
// no answer and no score, not on the device and not in the address.
const $ = id => document.getElementById(id), { questions, results } = JSON.parse($('quiz-data').textContent);
const given = [];
let at = -1, motion = null, timers = [];

const later = (fn, ms) => timers.push(setTimeout(fn, ms));
function show(id, focus) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== id;
  document.body.dataset.at = id[0] === 'q' ? 'question' : id;
  scrollTo(0, 0); focus.focus({ preventScroll: true });
}

// ── The court ────────────────────────────────────────────────────────────────
function fit() {
  if (at < 0 || at >= questions.length) return;
  const top = Math.round($(`q${at + 1}`).getBoundingClientRect().top + scrollY); $(`q${at + 1}`).style.setProperty('--above', `${top}px`);
  // The words take as much room as the longest of their states, so the court keeps its size.
  const panel = $(`q${at + 1}`).querySelector('.panel'), rows = [...panel.querySelectorAll('[data-given]')], was = rows.map(li => [li.hidden, li.lastChild.hidden]);
  panel.style.minHeight = '';
  const heights = rows.map((_, mine) => { rows.forEach((li, i) => { li.hidden = i !== mine && i !== questions[at].right; li.lastChild.hidden = i !== mine; }); return panel.offsetHeight; });
  rows.forEach((li, i) => { [li.hidden, li.lastChild.hidden] = was[i]; });
  panel.style.minHeight = `${Math.max(...heights)}px`;
  const box = $(`q${at + 1}`).querySelector('.court'), { clientWidth: w, clientHeight } = box, h = clientHeight - 10;   // the 5px above and below, see quiz.css
  const svg = box.querySelector('.upright'), [, , x, y] = svg.getAttribute('viewBox').split(' ').map(Number), size = Math.min(w / x, h / y) * svg.querySelector('[data-ball]').dataset.size; box.style.background = svg.style.background;
  // On a small screen the players are larger, as far as there is room between them.
  box.style.setProperty('--grow', Math.min(questions[at].grow, Math.max(1, 13 / (22 * size))));
}
addEventListener('resize', fit); new ResizeObserver(fit).observe(document.body, { box: 'border-box' }); document.fonts?.ready.then(fit);

// ── One question ─────────────────────────────────────────────────────────────
function rest() { timers.forEach(clearTimeout); timers = []; if (motion && motion.playing()) motion.stop(); }
function ask(k) {
  at = k; rest();
  const q = questions[k], box = $(`q${k + 1}`), svgs = [...box.querySelectorAll('.court > svg')];
  if (k < given.length) {   // back at one that is answered: the whole play once more
    show(box.id, box.querySelector('.after')); fit(); motion = window.playMotion({ moves: q.moves, svgs, show() {} });
    if (motion.still) for (let i = 0; i < q.moves.beats.length; i++) motion.next(); else motion.play();
    return;
  }
  show(box.id, box.querySelector('h2')); fit();
  // What comes after the stop would show the answer.
  const hidden = new Set(q.moves.beats.slice(q.stop).flatMap(b => b.lines));
  for (const a of hidden) for (const s of svgs) s.querySelector(`[data-a="${a}"]`).classList.add('later');
  let stopped = false;
  const stop = () => { if (stopped) return; stopped = true; if (motion.playing()) motion.stop(); box.classList.add('stopped'); };
  motion = window.playMotion({ moves: q.moves, svgs, show: now => { if (!stopped && motion && now.playing && now.at >= q.stop) stop(); } });
  if (motion.still || !q.stop) { for (let i = 0; i < q.stop; i++) motion.next(); return stop(); }
  motion.play();
  // A page that is not drawn must not wait for the picture.
  later(stop, q.moves.beats.slice(0, q.stop).reduce((n, b) => n + b.ms + 350, 1500));
}
function answer(choice) {
  const q = questions[at], box = $(`q${at + 1}`); if (given.length > at || !box.classList.contains('stopped')) return;
  given.push(choice);
  for (const li of box.querySelectorAll('[data-given]')) { const mine = Number(li.dataset.given) === choice; if (mine) li.hidden = false; li.querySelector('em').hidden = !mine; }
  box.querySelectorAll('.later').forEach(g => g.classList.remove('later'));
  box.classList.add('answered'); box.querySelector('.after').focus({ preventScroll: true });
  if (!motion.still) return motion.play();
  // Less motion: one step after the other, without the way between them.
  q.moves.beats.slice(q.stop).forEach((_, i) => (i ? later(motion.next, i * 1500) : motion.next()));
}

// ── The result ───────────────────────────────────────────────────────────────
let line = '';
const counted = new Set();   // going back and on again is not another quiz
function count(what, more) { if (!counted.has(what)) { counted.add(what); gtag('event', what, ...(more ? [more] : [])); } }
function finish() {
  at = questions.length; rest();
  const ok = given.map((a, i) => a === questions[i].right), score = ok.filter(Boolean).length, say = text => text.replace('{score}', score), r = results.find(x => score >= x.from);
  $('h-result').textContent = say(r.head); $('result-text').textContent = r.text; line = say(r.send);
  for (const li of document.querySelectorAll('[data-of]')) li.classList.toggle('right', ok[li.dataset.of]);
  // The first one that was missed, or the last one.
  const open = ok.includes(false) ? ok.indexOf(false) : ok.length - 1;
  $('board').href = `/app?play=${questions[open].play}`; $('board').querySelector('small').textContent = document.querySelector(`[data-of="${open}"] a`).lastChild.textContent.trim();
  show('result', $('h-result')); count('quiz_finished', { right: score });
}
async function send() {
  const sent = () => gtag('event', 'quiz_sent');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) try { await navigator.share({ text: line }); return sent(); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(line); $('sent').textContent = 'Copied. Paste it into a message.'; } catch { $('sent').textContent = line; }
  sent();
}

// ── Where they are: -1 is the start, then the questions, then the result ─────
// The Back button of the phone goes one question back. The browser keeps only which one,
// in this tab; the address stays the same, and the answers stay in the page.
function go(k) { if (k < 0) { rest(); at = -1; show('start', document.querySelector('h1')); } else if (k < questions.length) ask(k); else finish(); }
function on(k) { history.pushState({ at: k }, ''); go(k); }
history.replaceState({ at: -1 }, '');
addEventListener('popstate', e => { const k = e.state?.at ?? -1; go(k <= given.length ? k : -1); });   // after a reload there are no answers

$('go').addEventListener('click', () => { count('quiz_started'); on(0); });
$('send').addEventListener('click', send);
document.querySelector('main').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.answer) answer(Number(b.dataset.answer)); else if (b.classList.contains('next')) on(at + 1);
});
