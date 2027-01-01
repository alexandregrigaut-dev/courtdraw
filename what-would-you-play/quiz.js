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

// ── The court: lying or upright, whichever shows the players larger ──────────
function fit() {
  if (at < 0 || at >= questions.length) return;
  const top = Math.round($(`q${at + 1}`).getBoundingClientRect().top + scrollY); $(`q${at + 1}`).style.setProperty('--above', `${top}px`);
  // The words take as much room as the longest of their states, so the court keeps its size.
  const panel = $(`q${at + 1}`).querySelector('.panel'), rows = [...panel.querySelectorAll('[data-given]')], was = rows.map(li => [li.hidden, li.lastChild.hidden]);
  panel.style.minHeight = '';
  const heights = rows.map((_, mine) => { rows.forEach((li, i) => { li.hidden = i !== mine && i !== questions[at].right; li.lastChild.hidden = i !== mine; }); return panel.offsetHeight; });
  rows.forEach((li, i) => { [li.hidden, li.lastChild.hidden] = was[i]; });
  panel.style.minHeight = `${Math.max(...heights)}px`;
  const box = $(`q${at + 1}`).querySelector('.court'), { clientWidth: w, clientHeight: h } = box;
  const size = s => { const [, , x, y] = s.getAttribute('viewBox').split(' ').map(Number); return Math.min(w / x, h / y) * s.querySelector('[data-ball]').dataset.size; };
  const [lying, upright] = box.querySelectorAll('svg.lying, svg.upright'), turned = size(upright) > size(lying);
  lying.classList.toggle('off', turned); upright.classList.toggle('off', !turned); box.style.background = lying.style.background;
  // On a small screen the players are larger, as far as there is room between them.
  box.style.setProperty('--grow', Math.min(questions[at].grow, Math.max(1, 13 / (22 * Math.max(size(lying), size(upright))))));
}
addEventListener('resize', fit); new ResizeObserver(fit).observe(document.body, { box: 'border-box' }); document.fonts?.ready.then(fit);

// ── One question ─────────────────────────────────────────────────────────────
function ask(k) {
  at = k; timers.forEach(clearTimeout); timers = []; if (motion && motion.playing()) motion.stop();
  const q = questions[k], box = $(`q${k + 1}`), svgs = [...box.querySelectorAll('.court > svg')];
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
function finish() {
  at = questions.length; timers.forEach(clearTimeout); if (motion.playing()) motion.stop();
  const ok = given.map((a, i) => a === questions[i].right), score = ok.filter(Boolean).length, say = text => text.replace('{score}', score), r = results.find(x => score >= x.from);
  $('h-result').textContent = say(r.head); $('result-text').textContent = r.text; line = say(r.send);
  for (const li of document.querySelectorAll('[data-of]')) li.classList.toggle('right', ok[li.dataset.of]);
  // The first one that was missed, or the last one.
  const open = ok.includes(false) ? ok.indexOf(false) : ok.length - 1;
  $('board').href = `/app?play=${questions[open].play}`; $('board').querySelector('small').textContent = document.querySelector(`[data-of="${open}"] a`).lastChild.textContent.trim();
  show('result', $('h-result')); gtag('event', 'quiz_finished', { right: score });
}
async function send() {
  const sent = () => gtag('event', 'quiz_sent');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) try { await navigator.share({ text: line }); return sent(); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(line); $('sent').textContent = 'Copied. Paste it into a message.'; } catch { $('sent').textContent = line; }
  sent();
}

$('go').addEventListener('click', () => { gtag('event', 'quiz_started'); ask(0); });
$('send').addEventListener('click', send);
document.querySelector('main').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.answer) answer(Number(b.dataset.answer)); else if (b.classList.contains('next')) { if (at + 1 < questions.length) ask(at + 1); else finish(); }
});
