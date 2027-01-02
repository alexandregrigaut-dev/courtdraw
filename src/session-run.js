// A training session on the court: one block at a time on the whole screen, with the
// play that moves. Loaded with the sessions window (src/sessions.js). The board under it
// is not touched. Ready-made plays move as in the play window (stepsFrom() and
// src/play-motion.js), the coach's own steps as on the board (frameAt()).
(() => {
  if (window.sessionRun) return;
  const AGAIN = 4 * 3600e3, e = escHtml;   // how long an interrupted session is kept
  document.head.insertAdjacentHTML('beforeend', `<style>
#session-run { display: none; position: fixed; inset: 0; z-index: 9200; background: #0a1628; color: #fff; overflow: hidden; -webkit-user-select: none; user-select: none; outline: none; }
#session-run.open { display: grid; }
#session-run { gap: 8px; grid-template: "head" auto "stage" minmax(0, 1fr) "text" auto "bar" auto / minmax(0, 1fr);
  padding: calc(4px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) calc(10px + env(safe-area-inset-left)); }
.sr-head { grid-area: head; display: flex; align-items: center; gap: 10px; min-width: 0; height: 44px; }
.sr-at { font-size: 16px; font-weight: 700; white-space: nowrap; }
.sr-of { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; color: #cbd5e1; }
#session-run button { color: #fff; font: 700 16px system-ui, sans-serif; border-radius: 12px; border: 1px solid #475569; background: #1e293b; min-height: 44px; padding: 0 14px; }
#session-run button:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
#session-run .sr-exit { flex-shrink: 0; white-space: nowrap; }
.sr-pro { flex: 0 0 98px; font-size: 13px; line-height: 1.25; text-align: right; color: #cbd5e1; } .sr-pro[hidden], .sr-pro:not([hidden]) + .sr-play { display: none; }
#session-run .sr-anew { font-size: 13px; padding: 0 8px; white-space: nowrap; }
.sr-stage { grid-area: stage; min-height: 0; min-width: 0; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.sr-stage svg, .sr-stage canvas { display: block; flex-shrink: 0; border-radius: 10px; }
.sr-words { width: 100%; max-height: 100%; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
.sr-icon { font-size: clamp(48px, 13vmin, 110px); line-height: 1.25; flex-shrink: 0; }
.sr-text { grid-area: text; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr) auto; gap: 10px; height: 98px; }
.sr-say { display: flex; flex-direction: column; min-height: 0; gap: 2px; }
.sr-name { margin: 0; font: 800 21px/1.2 'Cabinet Grotesk', system-ui, sans-serif; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; flex-shrink: 0; }
.sr-note { margin: 0; font-size: 16px; line-height: 1.35; color: #e2e8f0; overflow-y: auto; white-space: pre-wrap; overflow-wrap: anywhere; min-height: 0; -webkit-overflow-scrolling: touch; }
.sr-words .sr-note { font-size: clamp(19px, 4.6vmin, 32px); padding: 0 8px; width: 100%; }
.sr-side { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
#session-run .sr-clock { font-size: 24px; font-variant-numeric: tabular-nums; min-width: 104px; padding: 0 8px; background: none; border-color: #334155; }
/* A tap on the minutes stops them: the words under them say so, and that it is not the play. */
#session-run .sr-side .sr-clock { display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; gap: 2px; padding: 3px 8px 5px; min-height: 48px; white-space: nowrap; }
.sr-clock::before { content: '❚❚ Pause clock'; order: 1; font-size: 12px; font-weight: 700; color: #cbd5e1; } .sr-clock.rests::before { content: '▶ Start clock'; }
#session-run .sr-clock.over { color: #fcd34d; }
#session-run .sr-clock.rests { color: #94a3b8; border-color: #475569; border-style: dashed; }
/* Without a drawing the minutes are what is read from the court: size() makes them as large as the room. */
#session-run .sr-words .sr-clock { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; min-width: 0; max-width: 100%; padding: 0 0 6px; border-color: transparent; font-weight: 800; line-height: 1; white-space: nowrap; }
#session-run .sr-words .sr-clock.rests { border-color: #475569; }
.sr-words .sr-clock::before { margin: 4px 0 0; font-size: 16px; line-height: 1.3; }
.sr-done { margin: 0; font: 800 clamp(24px, 6vmin, 44px)/1.25 'Cabinet Grotesk', system-ui, sans-serif; padding: 0 12px; }
#session-run .sr-play { font-size: 14px; min-width: 122px; padding: 0 8px; white-space: nowrap; }
.sr-bar { grid-area: bar; display: grid; grid-template-columns: minmax(76px, 1fr) 2fr; gap: 10px; }
#session-run .sr-bar button { min-height: 72px; font-size: 19px; border-radius: 16px; min-width: 0; }
#session-run .sr-next { background: #fff; color: #0a1628; border-color: #fff; }
.sr-next small { display: block; font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* At the end for who may make one now: that is the large button, and Close stands beside it. */
.sr-close { display: none; } .sr-bar.makes .sr-close { display: block; } .sr-bar.makes { grid-template-columns: minmax(62px, 1fr) minmax(62px, 1fr) minmax(0, 2.4fr); }
#session-run .sr-bar.makes .sr-back, #session-run .sr-bar .sr-close { padding: 0 4px; font-size: 16px; background: none; }
#session-run button:disabled { opacity: 0.35; }
@media (min-width: 700px) and (min-height: 701px) {
  #session-run { gap: 14px; padding-left: calc(24px + env(safe-area-inset-left)); padding-right: calc(24px + env(safe-area-inset-right)); padding-bottom: calc(20px + env(safe-area-inset-bottom)); }
  .sr-text { height: 112px; } .sr-name { font-size: 30px; } .sr-note { font-size: 20px; } #session-run .sr-clock { font-size: 36px; min-width: 160px; } #session-run .sr-play { font-size: 16px; min-width: 144px; } .sr-side .sr-clock::before { font-size: 14px; } .sr-words .sr-clock::before { font-size: 20px; }
  #session-run .sr-bar button { min-height: 84px; font-size: 23px; } .sr-next small { font-size: 15px; }
}
/* Wider than high: the words and the buttons stand beside the court, so that it is as high as the screen. */
@media (min-aspect-ratio: 5/4) {
  #session-run { column-gap: 14px; grid-template: "stage head" auto "stage text" minmax(0, 1fr) "stage bar" auto / minmax(0, 1fr) clamp(236px, 33vw, 400px); }
  .sr-of { display: none; } .sr-at { flex: 1; } .sr-text { height: auto; grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); gap: 6px; }
  .sr-side { flex-direction: row; justify-content: space-between; }
}
/* The own sentence of a play is longer than most notes. On an upright phone the words of such a
   session go under the clock, over the whole width, and that in every block: nothing jumps. */
.sr-text .sr-note.own { font-size: 14px; line-height: 1.3; }
@media (min-width: 700px) and (min-height: 701px) { .sr-text .sr-note.own { font-size: 17px; } }
@media (min-aspect-ratio: 5/4) and (max-height: 350px) { .sr-text .sr-note.own { font-size: 13px; line-height: 1.25; } }   /* also with wider letters than ours */
@media (max-width: 359px), (max-height: 330px) { .sr-text .sr-note.own { font-size: 13px; line-height: 1.2; } .sr-say { gap: 0; } }
@media (min-aspect-ratio: 5/4) and (max-height: 330px) { #session-run .sr-name { font-size: 17px; } }   /* one line for most names, so that the sentence has room */
@media (max-width: 699px) and (max-aspect-ratio: 5/4) {
  #session-run.says .sr-text { height: 130px; gap: 2px 10px; grid-template: "name clock" auto "note note" minmax(0, 1fr) / minmax(0, 1fr) auto; }
  #session-run.says .sr-say { display: contents; } #session-run.says .sr-side { grid-area: clock; } #session-run.says .sr-text .sr-note { grid-area: note; }
}
@media (min-aspect-ratio: 5/4) and (max-height: 480px) { .sr-text .sr-note.own { line-height: 1.2; } .sr-say { gap: 0; } .sr-head { gap: 6px; } .sr-at { font-size: 15px; } #session-run .sr-exit { padding: 0 8px; font-size: 14px; } #session-run .sr-play { min-width: 104px; padding: 0 4px; font-size: 12.5px; } }
@media (min-aspect-ratio: 5/4) { .sr-bar.makes { grid-template-columns: 1fr 1fr; } .sr-bar.makes .sr-next { grid-column: 1 / -1; order: -1; } #session-run .sr-bar.makes .sr-back, #session-run .sr-bar .sr-close { min-height: 48px; } }
@media (min-aspect-ratio: 5/4) and (max-height: 700px) { #session-run .sr-bar button { min-height: 64px; font-size: 17px; padding: 0 8px; } #session-run .sr-bar.makes .sr-back, #session-run .sr-bar .sr-close { min-height: 44px; } }
</style>`);
  document.body.insertAdjacentHTML('beforeend', `<div id="session-run" role="dialog" aria-modal="true" aria-label="Training" tabindex="-1">
  <div class="sr-head"><button type="button" class="sr-exit">✕ Exit</button><span class="sr-at" role="status"></span><span class="sr-of"></span><span class="sr-pro" hidden>This play moves with Pro</span><button type="button" class="sr-play"></button></div>
  <div class="sr-stage"></div>
  <div class="sr-text"><div class="sr-say"><h2 class="sr-name"></h2><p class="sr-note"></p></div><div class="sr-side"><button type="button" class="sr-clock"></button><button type="button" class="sr-anew" hidden>From the start</button></div></div>
  <div class="sr-bar"><button type="button" class="sr-back">Back</button><button type="button" class="sr-close">Close</button><button type="button" class="sr-next"><span></span><small></small></button></div>
</div>`);
  const box = document.getElementById('session-run'), $ = q => box.querySelector(q), stage = $('.sr-stage'), note = $('.sr-note');
  // The session, the block, the time that each block has had, and since when the one
  // on the screen runs (null while it rests).
  let run = null, mover = null, pages = null, lock = null, ticks = 0, whole = false;

  // ── Where it was, for a phone that closes the page in between ──
  const runKey = () => sessionsKey().replace('sessions', 'session_run');
  function keep() {
    if (run.after) return;   // the example is not kept
    const { session, at, spent, since } = run;
    try { localStorage.setItem(runKey(), JSON.stringify({ id: session.id, ts: session.ts, at, spent, since, t: Date.now() })); } catch {}
  }
  function interrupted(session) {
    try { const r = JSON.parse(localStorage.getItem(runKey())); return r && r.id === session.id && r.ts === session.ts && Date.now() - r.t < AGAIN && session.plays[r.at] && Array.isArray(r.spent) ? r : null; } catch { return null; }
  }

  // ── The minutes ──
  const had = () => (run.spent[run.at] || 0) + (run.since ? Date.now() - run.since : 0);
  function rest() { if (run.since) { run.spent[run.at] = had(); run.since = null; } }
  function clock() {
    const p = run.session.plays[run.at];
    if (!p) return;   // at the end
    $('.sr-pro').hidden = !forPro(p);
    const c = $('.sr-clock'), min = p.duration;
    c.style.visibility = min ? '' : 'hidden';
    if (!min) { c.textContent = ''; return; }
    const left = min * 60 - Math.floor(had() / 1000), s = Math.abs(left), text = `${left < 0 ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (c.textContent !== text) { const longer = text.length > c.textContent.length; c.textContent = text; if (longer) size(); }
    c.classList.toggle('over', left < 0); c.classList.toggle('rests', !run.since);
    c.setAttribute('aria-label', `${run.since ? 'Pause' : 'Start'} clock, ${left < 0 ? 'over time' : 'time left'} ${text.replace('+', '')}`);
  }

  // The large minutes: as wide as the room, and never so high that the note has no place.
  // Measured for the longest time of the block, so that 10:00 and 9:59 have one size.
  const ruler = document.createElement('canvas').getContext('2d');
  function size() {
    const c = $('.sr-words .sr-clock');
    if (!c) return;
    const min = run.session.plays[run.at]?.duration, longest = [`${min}:00`, c.textContent].map(t => { ruler.font = '800 100px system-ui, sans-serif'; return ruler.measureText(t.replace(/\d/g, '0')).width / 100; });
    c.style.fontSize = Math.floor(Math.min(stage.clientWidth * 0.94 / Math.max(...longest), stage.clientHeight * 0.4)) + 'px';
  }

  // ── The drawing ──
  // A ready-made play: the drawings and movements of its page, asked for at the start
  // for the whole session, because on a court the internet comes and goes.
  function readyMade(id) {
    const steps = window.stepsOf?.(id);
    if (!steps?.inApp || !mayWatch(id)) return null;   // without Pro, a play of Pro is its drawing
    return pages[id] ||= _stepsPage(steps.href).then(stepsFrom).catch(() => null);
  }
  // Without Pro a play of Pro stands still, and so does an own one in steps, except the
  // one that moves for free. One that a coach sent by link moves. Why it stands is said once it is known who is looking.
  const stands = p => (p.libraryId ? !!window.stepsOf?.(p.libraryId)?.inApp && !mayWatch(p.libraryId) : !run.shared && blockPlay(p)?.phases?.length > 1 && !state.isPro && !state.isClub && !movesForFree(p.tacticId));
  const forPro = p => !!(window.__signInKnown && !planUnknown() && stands(p));
  function moving(steps) {
    const me = { ...steps, drawing: null };
    me.drawings = steps.drawings.map(s => s.cloneNode(true));
    me.fit = () => fitDrawing(me, stage);
    me.fit();
    me.motion = window.playMotion({ moves: steps.moves, svgs: [me.drawing], read: steps.read, show: s => button(s.playing, s.over) });
    return { fit: me.fit, stop: () => me.motion.stop(), play: () => me.motion.play(), playing: () => me.motion.playing(), still: me.motion.still };
  }
  // The page of the 5-1 Rotation shows six rotations and has no steps to take from it.
  // What moves in the play is drawn in it: the player at the start of a dashed line runs along it.
  function waysOf(play) {
    const near = (t, [x, y]) => Math.hypot(t.pct[0] * 1000 - x, t.pct[1] * 600 - y) < 30;
    const ways = play.objects.filter(o => o.type === 'dashed-arrow').map(o => [play.tokens.findIndex(t => near(t, o.points[0])), o.points]).filter(([i]) => i >= 0);
    return ways.length ? ways : null;
  }
  function along({ objects, tokens }, ways, time) {
    const k = time * time * (3 - 2 * time), at = new Map(ways.map(([i, points]) => {
      const long = points.slice(1).map((p, n) => Math.hypot(p[0] - points[n][0], p[1] - points[n][1]));
      let left = k * long.reduce((a, b) => a + b), n = 0;
      while (n < long.length - 1 && left > long[n]) left -= long[n++];
      const [a, b] = [points[n], points[n + 1]], part = Math.min(1, left / long[n]);
      return [i, [(a[0] + (b[0] - a[0]) * part) / 1000, (a[1] + (b[1] - a[1]) * part) / 600]];
    }));
    return { objects, tokens: tokens.map((t, i) => (at.has(i) ? { ...t, pct: at.get(i) } : t)) };
  }
  // A play of the coach, or a ready-made one without its page: painted like the board,
  // with the court as large as the room allows. Upright on an upright phone, as the
  // board stands there, and where it is larger.
  async function painted(play, ways) {
    const phases = play.phases?.length ? play.phases : [{ objects: play.objects, tokens: play.tokens?.length ? play.tokens : getDefaultTokensForCourt(play.courtId) }];
    const c = document.createElement('canvas'), last = ways ? 1 : phases.length - 1, still = matchMedia('(prefers-reduced-motion: reduce)').matches, [x1, y1, x2, y2] = room(play.courtId, phases);
    let art = null, k = 0, up = false, time = 0, before = 0, frame = 0, asked = 0;
    const paint = () => {
      if (!art) return;
      const f = ways ? along(phases[0], ways, still ? Math.floor(time) : time) : frameAt(phases, time, !still), oc = c.getContext('2d'), dot = c.width / parseFloat(c.style.width);
      oc.setTransform(1, 0, 0, 1, 0, 0);
      if (up) oc.setTransform(0, 1, -1, 0, y2 * k, -x1 * k); else oc.translate(-x1 * k, -y1 * k);
      oc.drawImage(art.ground, 0, 0, 1000 * k, 600 * k);
      const screen = [canvasW, canvasH, state.portraitRotated];   // drawObject works in the size and direction of the board on screen
      canvasW = 1000 * k; canvasH = 600 * k; state.portraitRotated = up;
      try { for (const o of f.objects || []) drawObject(oc, o); } finally { [canvasW, canvasH, state.portraitRotated] = screen; }
      oc.setTransform(1, 0, 0, 1, 0, 0);
      const size = Math.max(PICTURE_PLAYER * 600 * k, Math.min(32 * dot, 60 * k));
      oc.textAlign = 'center'; oc.textBaseline = 'middle'; oc.font = `bold ${size * 0.38}px system-ui`; oc.lineWidth = size / 16;
      for (const t of [...f.tokens].sort((a, b) => (a.team === 'ball') - (b.team === 'ball'))) {
        const X = t.pct[0] * 1000, Y = t.pct[1] * 600, [x, y] = up ? [(y2 - Y) * k, (X - x1) * k] : [(X - x1) * k, (Y - y1) * k];
        oc.globalAlpha = t.see ?? 1;
        if (t.team === 'ball') { if (art.ball) oc.drawImage(art.ball, x - size / 3.4, y - size / 3.4, size / 1.7, size / 1.7); continue; }
        oc.beginPath(); oc.arc(x, y, size / 2, 0, Math.PI * 2);
        oc.fillStyle = teamFill(t.team); oc.fill(); oc.strokeStyle = 'rgba(255,255,255,0.7)'; oc.stroke();
        oc.fillStyle = labelInk(teamFill(t.team)); oc.fillText(t.label, x, y);
      }
      oc.globalAlpha = 1;
    };
    const fit = async () => {
      const W = stage.clientWidth, H = stage.clientHeight, w = x2 - x1, h = y2 - y1, lying = Math.min(W / w, H / h), stands = Math.min(W / h, H / w), dot = Math.min(3, devicePixelRatio || 1), mine = ++asked;
      if (!W || !H) return;
      const turned = stands > lying || innerHeight > innerWidth && innerWidth < 600, to = turned ? stands : lying, picture = await boardArt(play.courtId, Math.round(1000 * to * dot), Math.round(600 * to * dot));
      if (mine !== asked) return;
      art = picture; up = turned; k = to * dot;
      c.width = Math.floor((up ? h : w) * k); c.height = Math.floor((up ? w : h) * k);
      c.style.width = c.width / dot + 'px'; c.style.height = c.height / dot + 'px';
      paint();
    };
    await fit();
    stage.replaceChildren(c);
    const stop = () => { cancelAnimationFrame(frame); frame = 0; button(false, time >= last); };
    const tick = now => { time = Math.min(last, time + Math.max(0, Math.min(60, now - before)) / animSpeedMs); before = now; paint(); if (time >= last) return stop(); frame = requestAnimationFrame(tick); };
    return { fit, stop, playing: () => !!frame, still, play: last && (() => { if (time >= last) time = 0; before = performance.now(); frame = requestAnimationFrame(tick); button(true); }) };
  }
  // The lines of the court with room for a player behind them, and whatever stands or
  // is drawn further out in any phase.
  function room(courtId, phases) {
    const court = COURTS.find(c => c.id === courtId) || COURTS[0], svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 1000 600'); svg.style.cssText = 'position:absolute;width:1000px;height:600px;visibility:hidden'; svg.innerHTML = court.svg();
    box.append(svg);
    let [x1, y1, x2, y2] = linesOf(svg, court.id);
    svg.remove();
    x1 -= 24; y1 -= 24; x2 += 24; y2 += 24;
    for (const [a, b, c, d, r] of thingsIn(phases)) { x1 = Math.min(x1, a - r - 8); y1 = Math.min(y1, b - r - 8); x2 = Math.max(x2, c + r + 8); y2 = Math.max(y2, d + r + 8); }
    return [Math.max(0, x1), Math.max(0, y1), Math.min(1000, x2), Math.min(600, y2)];
  }
  function button(playing, over) {
    const b = $('.sr-play'), word = playing ? 'Pause play' : over ? 'Play again' : 'Play';
    if (b.dataset.word !== word) { b.dataset.word = word; b.textContent = (playing ? '❚❚ ' : '▶ ') + word; }
  }

  // ── One block ──
  async function show() {
    const mine = run, at = run.at, p = run.session.plays[at], all = run.session.plays, play = blockPlay(p), after = all[at + 1];
    mover?.stop(); mover = null;
    $('.sr-at').textContent = `${at + 1} of ${all.length}`;
    $('.sr-of').textContent = run.session.name;
    $('.sr-name').textContent = blockName(p);
    note.textContent = blockWords(p); note.classList.toggle('own', !p.note); box.classList.toggle('says', all.some(b => !b.note && blockWords(b))); note.scrollTop = 0;
    $('.sr-back').disabled = !at;
    $('.sr-bar').classList.remove('makes');
    $('.sr-next span').textContent = after ? 'Next' : 'Finish';
    $('.sr-next small').textContent = after ? blockName(after) : '';
    $('.sr-play').style.visibility = 'hidden';
    run.since = Date.now(); clock(); keep();
    $('.sr-say').append(note); $('.sr-side').prepend($('.sr-clock')); $('.sr-clock').style.fontSize = '';
    stage.textContent = '';
    if (!play) {   // words only: they get the room of the drawing
      stage.innerHTML = `<div class="sr-words"><div class="sr-icon" aria-hidden="true">${p.kind ? e(window.sessionBuilder.iconOf(p.kind)) : '🗑'}</div></div>`;
      if (p.duration) stage.firstChild.append($('.sr-clock'));
      stage.firstChild.append(note);
      size();
      return;
    }
    // A page that does not come soon is not waited for: the drawing is there at once.
    const still = () => run === mine && run.at === at, page = p.libraryId && readyMade(p.libraryId);
    const steps = page && await Promise.race([page, new Promise(r => setTimeout(r, 1500, null))]);
    if (!still()) return;
    let next = null;
    try { next = steps ? moving(steps) : await painted(stands(p) && play.phases?.length ? { ...play, phases: play.phases.slice(0, 1) } : play, p.libraryId && window.stepsOf?.(p.libraryId)?.inApp === false && waysOf(play)); } catch (err) { console.warn('[CourtDraw] session:', err); }
    if (!still()) { next?.stop(); return; }
    mover = next;
    if (page && !steps) page.then(s => { if (s && still() && mover === next) { next?.stop(); mover = moving(s); begin(at); } });
    begin(at);
  }
  function begin(at) {
    if (!mover?.play) return;
    const mine = mover;
    $('.sr-play').style.visibility = '';
    button(false, false);
    if (!mine.still) setTimeout(() => { if (run?.at === at && mover === mine && !mine.playing() && $('.sr-play').dataset.word === 'Play') mine.play(); }, 500);
  }
  function go(to) {
    if (to < 0) return;
    rest(); $('.sr-anew').hidden = true;
    if (to >= run.session.plays.length) {
      if (run.at < run.session.plays.length) return end();
      const { make } = run;
      close();
      return make?.();
    }
    if (run.at === run.session.plays.length) stayAwake();
    run.at = to; show();
  }

  // After the last block: what was done, in one line. The minutes are the ones that ran;
  // of the example the ones it is made of.
  function end() {
    const all = run.session.plays, n = all.length, min = Math.round(run.after ? all.reduce((m, p) => m + p.duration, 0) : run.spent.reduce((m, t) => m + (t || 0), 0) / 60000);
    if (!run.after) try { localStorage.removeItem(runKey()); } catch {}
    mover?.stop(); mover = null; run.at = n;
    letSleep();
    $('.sr-at').textContent = $('.sr-name').textContent = note.textContent = $('.sr-next small').textContent = '';
    $('.sr-back').disabled = false; $('.sr-pro').hidden = true;
    $('.sr-play').style.visibility = 'hidden';
    $('.sr-side').prepend($('.sr-clock')); $('.sr-clock').style.visibility = 'hidden'; $('.sr-clock').style.fontSize = '';
    stage.innerHTML = `<div class="sr-words" role="status"><div class="sr-icon" aria-hidden="true">✅</div><p class="sr-done">Done: ${n} block${n > 1 ? 's' : ''}${min ? `, ${min} minute${min > 1 ? 's' : ''}` : ''}</p></div>`;
    // After the example they make their own. Who got this training from a coach can make
    // one too: an empty one, in the same sport. One of ours goes on as their own.
    const session = run.session, change = run.shared && session.change;
    run.make = run.after?.act || (change ? () => session.change() : run.shared && mayAddSession() ? () => {
      try { gtag('event', 'button_use', { button: 'session_make_own', event_category: 'engagement' }); } catch {}
      window.sessionShare.leave(session);
      const court = courtOfSession(session);
      openSessionBuilder('plan', { fresh: true, sport: court ? window.sessionBuilder.sportOf(court) : undefined });
    } : null);
    $('.sr-bar').classList.toggle('makes', !!run.make);
    $('.sr-next span').textContent = !run.after && change ? 'Change this training' : run.make ? `Make your own training${state.isPro || state.isClub || planUnknown() ? '' : ', free'}` : 'Close';
  }

  // ── The screen ──
  async function stayAwake() {
    if (!run || lock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      const l = lock = await navigator.wakeLock.request('screen');
      l.addEventListener('release', () => { if (lock === l) lock = null; });   // another app came to the front
      if (!run) letSleep();
    } catch { lock = null; }   // low battery: the phone decides
  }
  function letSleep() { lock?.release?.().catch(() => {}); lock = null; }
  document.addEventListener('visibilitychange', stayAwake);

  // shared: it came by link, and nobody has to have Pro here. after: the example, and
  // what its last button does ({ act }).
  function start(session, shared, after) {
    if (!session?.plays?.length) return showToast('This training is empty.');
    const r = after ? null : interrupted(session);
    run = { session, at: r ? r.at : 0, spent: r ? r.spent : [], since: null, shared, after };
    // What ran when the phone closed the page went on running on the court.
    if (r?.since) run.spent[r.at] = (r.spent[r.at] || 0) + Date.now() - r.since;
    $('.sr-anew').hidden = !run.at;
    pages = {};
    box.classList.add('open');
    for (const p of session.plays) if (p.libraryId) readyMade(p.libraryId);
    history.pushState({ ...history.state, sessionRun: true }, '');   // so that the back gesture leads to the board
    if (matchMedia('(pointer: coarse)').matches) {
      const el = document.documentElement, ask = el.requestFullscreen || el.webkitRequestFullscreen;
      try { Promise.resolve(ask?.call(el)).then(() => { whole = !!screenOf(); }, () => {}); } catch {}
    }
    setPageColor('#0a1628');
    if (!shared) countSession('session_started', session);
    ticks = setInterval(clock, 250);
    stayAwake(); show();
  }
  function close() {
    if (!run) return;
    rest(); if (localStorageHas()) keep();
    clearInterval(ticks); mover?.stop();
    run = mover = pages = null;
    letSleep();
    box.classList.remove('open'); stage.textContent = '';
    setPageColor(document.querySelector('#session-cover.open') ? '#0a1628' : '#1d4ed8');
    if (whole && screenOf()) (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {});
    whole = false;
    if (history.state?.sessionRun) history.back();
  }
  // After Finish nothing is kept.
  const localStorageHas = () => { try { return localStorage.getItem(runKey()) !== null; } catch { return false; } };

  window.addEventListener('popstate', () => { if (!history.state?.sessionRun) close(); });
  // On Android the back gesture ends the full screen first: that is Exit. A call or
  // another app ends it too, and the session has to be there afterwards.
  let back = 0;
  document.addEventListener('visibilitychange', () => { back = Date.now(); });
  for (const change of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(change, () => {
    if (!whole || screenOf()) return;
    whole = false;
    if (document.visibilityState === 'visible' && Date.now() - back > 1500) close();
  });
  document.addEventListener('keydown', ev => {
    if (!run || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === 'Escape') close(); else if (ev.key === 'ArrowRight') { if (run.at < run.session.plays.length - 1) go(run.at + 1); } else if (ev.key === 'ArrowLeft') go(run.at - 1); else return;
    ev.preventDefault(); ev.stopImmediatePropagation();
  }, true);
  // In the next frame: from inside the observer the browser reports a "ResizeObserver loop".
  new ResizeObserver(() => requestAnimationFrame(() => { mover?.fit(); if (run) size(); })).observe(stage);

  $('.sr-exit').onclick = close;
  $('.sr-back').onclick = () => go(run.at - 1);
  $('.sr-close').onclick = () => close();
  $('.sr-next').onclick = () => go(run.at + 1);
  $('.sr-anew').onclick = () => { run.spent = []; run.since = null; go(0); };
  $('.sr-play').onclick = () => (mover.playing() ? mover.stop() : mover.play());
  $('.sr-clock').onclick = () => { if (run.since) rest(); else run.since = Date.now(); clock(); keep(); };

  // A training to try without Pro: plays that move for free, of the sport of the court
  // where there are any.
  window.sessionExample = () => {
    const free = _libraryPlays().filter(p => window.stepsOf?.(p.id)?.free), here = window.sessionBuilder.sportOf(state.courtId), sport = free.some(p => p.sport === here) ? here : 'Basketball';
    const notes = ['Walk through it first, then at match speed.', 'Change roles after a few turns.'];
    return { id: 'example', ts: 0, name: `${sport} training, an example`, plays: [
      { kind: 'warmup', name: 'Warm-up', duration: 10, note: 'Easy pace to start. Your notes for each block stand here.' },
      ...free.filter(p => p.sport === sport).slice(0, 2).map((p, i) => ({ libraryId: p.id, duration: 10, note: notes[i] })),
      { kind: 'game', name: 'Game', duration: 15, note: 'Play for points. Use what you just practised.' }] };
  };
  window.sessionRun = { start };
})();
