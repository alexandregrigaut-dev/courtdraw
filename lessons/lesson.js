// The page of a lesson: the drawings that move, the film, the class view, the sheet to
// print. What it shows stands in the page, written there by scripts/lesson-pages.mjs.
// src/play-motion.js moves the drawings; the class view is the one of Training
// Sessions, src/session-run.js.
//
// A lesson of Pro has only its overview and the warm-up in the page. For who has Pro or
// Club, unlock() takes the rest from rest.html, and the page starts again as a whole one.
(function start() {
  const $ = (q, on = document) => on.querySelector(q), $$ = (q, on = document) => [...on.querySelectorAll(q)];
  const lesson = JSON.parse($('#lesson').textContent), parts = lesson.parts, film = $('#film');
  const boardOf = i => $(`[data-board="${i}"]`), moving = parts.map((p, i) => (p.moves ? i : -1)).filter(i => i >= 0);
  const sayAt = (p, beat) => p.says.find(s => beat <= s.last) || p.says.at(-1);

  // ── The drawings on the page ──
  // One moves at a time. It starts when it is seen, rests out of sight, and leaves the
  // buttons to whoever has pressed one.
  const motions = {}, asked = new Set();
  const rest = but => { for (const i of moving) if (i !== but) { clearTimeout(motions[i].more); if (motions[i].playing()) motions[i].stop(); } };
  for (const i of moving) {
    const p = parts[i], play = $(`[data-play="${i}"]`), steps = $$('.steps li', play.closest('.part')); let at = -1;
    const m = motions[i] = playMotion({ moves: p.moves, read: p.read, svgs: [...boardOf(i).children], show: s => {
      at = s.at;
      const text = s.playing ? '❚❚ Pause' : s.over ? '▶ Play again' : '▶ Play', now = s.at < 0 || s.finished ? null : sayAt(p, s.at);
      if (play.textContent !== text) { play.textContent = text; play.setAttribute('aria-label', `${text.slice(text.indexOf(' ') + 1)}: ${p.title}`); }
      steps.forEach((li, n) => li.classList.toggle('now', p.says[n] === now));
    } });
    play.onclick = () => { asked.add(i); clearTimeout(m.more); if (m.playing()) return m.stop(); rest(i); m.play(); };
    // A step is a pass and the run after it: the page goes on until the sentence is done.
    const step = () => { m.next(); const s = sayAt(p, at); if (at < s.last) m.more = setTimeout(step, p.moves.beats[at].ms + 250); };
    $(`[data-step="${i}"]`).onclick = () => { asked.add(i); clearTimeout(m.more); rest(i); step(); };
  }
  const busy = () => film?.open || !!$('#session-run.open');
  if (window.IntersectionObserver) {
    const seen = new IntersectionObserver(all => {
      for (const { target, isIntersecting } of all) {
        const i = Number(target.dataset.board), m = motions[i];
        if (!isIntersecting) { clearTimeout(m.more); if (m.playing()) m.stop(); } else if (!m.still && !asked.has(i) && !m.over() && !busy()) { rest(i); m.play(); }
      }
    }, { threshold: 0.75 });
    for (const i of moving) seen.observe(boardOf(i));
  }

  // In the browser inside Facebook or Instagram "Print" may do nothing: there the lesson goes
  // to the computer first.
  if (window.sendLink?.inApp) { const word = $('#print').firstChild; word.data = word.data.replace('Print', 'Send to my computer to print'); }
  if (lesson.locked) return locked();
  // For who has no Pro the buttons lead to what Pro gives. Nobody is told to pay before it
  // is known what they have, or when it could not be found out.
  function locked() {
    const says = $('.plan-says'), all = ['#watch', '#show', '#print'];
    let opening = null;
    const unlock = () => opening ||= fetch('rest.html').then(r => (r.ok ? r.text() : Promise.reject())).then(text => {
      const whole = new DOMParser().parseFromString(text, 'text/html');
      rest(); for (const i of moving) { clearTimeout(motions[i].more); if (motions[i].playing()) motions[i].stop(); }
      for (const q of ['.sheet', '#lesson', 'main']) $(q).replaceWith(document.importNode($(q, whole), true));
      $('.screen').after(document.importNode($('#film', whole), true));
      start(); return true;
    }).catch(() => { opening = null; return false; });
    for (const q of all) $(q).onclick = async () => {
      const wait = setTimeout(() => { says.textContent = 'One moment, we are checking your plan.'; }, 300), plan = await lessonPlan(); clearTimeout(wait); says.textContent = '';
      if (plan === 'free') { const box = $('#pro'); box.scrollIntoView(); return $('h2', box).focus({ preventScroll: true }); }
      if (plan === 'pro' && await unlock()) return $(q).click();
      says.textContent = 'This did not load. Check your connection and try again.';
    };
    lessonPlan().then(plan => plan === 'pro' && unlock());
  }

  // The upright drawing, as on the page, or the lying one where that is much larger.
  function fitDrawing(on, stage) {
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    const scale = s => { const [, , w, h] = s.getAttribute('viewBox').split(' ').map(Number); return [Math.min(W / w, H / h), w, h]; };
    const [up, lying] = on.drawings, s = scale(lying)[0] > scale(up)[0] * 1.2 ? lying : up, [k, w, h] = scale(s);
    s.style.cssText = `width:${Math.floor(w * k)}px;height:${Math.floor(h * k)}px`;
    if (on.drawing !== s) { stage.replaceChildren(s); on.drawing = s; on.motion?.use([s]); }
  }
  const copies = i => [...boardOf(i).children].map(s => { const c = s.cloneNode(true); for (const g of c.querySelectorAll('[data-a]')) g.style.opacity = ''; return c; });

  // ── The film: every drawing of the lesson, one after another ──
  const stage = $('.f-stage'), playButton = $('.f-play'), marks = $$('.f-marks b');
  let now = null, k = 0, wait = null, runs = false;
  const later = (ms, then) => { wait = { left: ms, then, since: 0, timer: 0 }; if (runs) goOn(); };
  function goOn() { wait.since = Date.now(); wait.timer = setTimeout(() => { const { then } = wait; wait = null; then(); }, wait.left); }
  function button() { const ended = now.ended && k === moving.length - 1 && !wait; playButton.textContent = runs ? '❚❚ Pause' : ended ? '▶ Watch again' : '▶ Play'; }
  function enter(to) {
    clearTimeout(wait?.timer); wait = null; now?.motion.stop();
    k = to;
    const i = moving[k], p = parts[i], me = now = { drawings: copies(i), ended: false }, last = p.moves.beats.length - 1;
    $('.f-title').textContent = p.title; $('.f-back').disabled = !k; $('.f-next').disabled = k === moving.length - 1;
    marks.forEach((m, n) => { m.style.width = n < k ? '100%' : '0'; });
    fitDrawing(me, stage);
    me.motion = playMotion({ moves: p.moves, read: p.read, svgs: [me.drawing], show: s => {
      if (now !== me) return;
      $('.f-say').textContent = sayAt(p, Math.max(0, s.at)).say;
      marks[k].style.width = `${(s.at + 1) / (last + 1) * 100}%`;
      if (!s.over || me.ended) return;
      me.ended = true;
      later(p.read[last] - p.moves.beats[last].ms + lesson.endMs, () => { if (k < moving.length - 1) enter(k + 1); else { runs = false; button(); } });
    } });
    later(lesson.titleMs, () => me.motion.play());
    button();
  }
  function pause() {
    if (!runs) return;
    runs = false;
    if (wait) { clearTimeout(wait.timer); wait.left = Math.max(0, wait.left - (Date.now() - wait.since)); } else now.motion.stop();
    button();
  }
  function play() {
    runs = true;
    if (wait) goOn(); else if (now.ended) enter(0); else now.motion.play();
    button();
  }
  const jump = to => { if (to < 0 || to >= moving.length) return; runs = true; enter(to); };
  $('#watch').onclick = () => {
    rest(); film.showModal(); history.pushState({ film: true }, '');   // the back gesture leads to the page
    runs = true; enter(0); playButton.focus({ preventScroll: true });
  };
  playButton.onclick = () => (runs ? pause() : play());
  stage.onclick = () => playButton.click();
  $('.f-back').onclick = () => jump(k - 1);
  $('.f-next').onclick = () => jump(k + 1);
  $('.f-close').onclick = () => film.close();
  film.addEventListener('keydown', e => { if (e.key === 'ArrowRight') jump(k + 1); else if (e.key === 'ArrowLeft') jump(k - 1); });
  film.addEventListener('close', () => {
    runs = false; clearTimeout(wait?.timer); wait = null; now?.motion.stop(); now = null; stage.textContent = '';
    if (history.state?.film) history.back();
  });
  window.addEventListener('popstate', () => { if (film.open && !history.state?.film) film.close(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && film.open) pause(); });
  new ResizeObserver(() => requestAnimationFrame(() => { if (now) fitDrawing(now, stage); })).observe(stage);

  // ── The class view ──
  // src/session-run.js belongs to the board and uses some of its functions. Here they
  // answer with this lesson: a drawing counts as a ready-made play that moves.
  const ICONS = { warmup: '🔥', finish: '💬' };
  const board = {
    escHtml: v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), sessionsKey: () => 'courtdraw_lesson_sessions',
    blockPlay: p => (p.libraryId ? p : null), blockName: p => p.name, blockWords: p => p.note || '', mayWatch: () => true, planUnknown: () => false,
    stepsOf: id => ({ inApp: true, free: true, href: id }), _stepsPage: async id => Number(id.slice(7)), stepsFrom: i => ({ moves: parts[i].moves, read: parts[i].read, drawings: copies(i) }),
    fitDrawing, showToast: () => {}, screenOf: () => document.fullscreenElement || document.webkitFullscreenElement, sessionBuilder: { iconOf: kind => ICONS[kind] || '' },
    setPageColor: () => {},   // this page has the color of the class view
    countSession: () => {},   // a lesson is not one of their training sessions
  };
  // On a large screen the sentence of the step that moves stands beside the drawing, as in the film.
  let view = null;
  const sayStep = o => {
    const i = parts.findIndex(p => p.moves === o.moves), step = $('#session-run .sr-step');
    return { ...o, show: s => { o.show(s); step.textContent = sayAt(parts[i], Math.max(0, s.at)).say; } };
  };
  const classView = () => view ||= new Promise((done, failed) => {
    for (const [name, fn] of Object.entries(board)) window[name] ??= fn;
    const s = document.createElement('script');
    s.src = '/src/session-run.js'; s.onload = () => {
      const move = window.playMotion; window.playMotion = o => move(o.svgs[0].closest('.sr-stage') ? sayStep(o) : o);
      $('#session-run .sr-name').insertAdjacentHTML('afterend', '<p class="sr-step"></p>');
      // However it closes, the button that opened it has the focus again.
      const box = $('#session-run'); let open = false;
      new MutationObserver(() => { const was = open; open = box.classList.contains('open'); if (was && !open) $('#show').focus(); }).observe(box, { attributes: true, attributeFilter: ['class'] });
      done();
    }; s.onerror = () => { view = null; s.remove(); failed(); };
    document.body.append(s);
  });
  $('#show').onclick = async () => {
    rest();
    try { if (!window.sessionRun) await classView(); } catch { return alert('The class view did not load. Check your connection.'); }
    const plays = parts.map((p, i) => ({ kind: p.kind, name: p.title, duration: p.minutes, note: p.class, ...(p.moves && { kind: '', libraryId: `lesson-${i}` }) }));
    sessionRun.start({ id: 'lesson', ts: 0, name: lesson.name, plays }, false, {});   // not a training of theirs: nothing is kept, and the last button closes it
  };
  // Loaded before it is asked for: the whole screen opens only right after a tap.
  const early = () => setTimeout(() => classView().catch(() => {}), 300);
  if (document.readyState === 'complete') early(); else window.addEventListener('load', early);

  // ── Print ──
  const print = $('#print');
  print.onclick = () => { rest(); window.print(); };
  if (window.sendLink?.inApp) sendLink({ button: print, url: `https://courtdraw.app${location.pathname}`, title: lesson.name, say: text => {
    if (!$('.plan-says')) $('.do').insertAdjacentHTML('afterend', '<p class="plan-says" role="status"></p>');
    $('.plan-says').textContent = text;
  } });
})();
