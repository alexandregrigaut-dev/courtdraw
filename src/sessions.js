// Training Sessions, second version: put a session together from plays (the coach's
// own and ready-made ones) and blocks without a drawing. Loaded by the board when the
// window opens, see withSessionScript() there. It uses the board's own functions and keeps
// a session where it was always kept; a block is one of
//   { tacticId, duration, note? }    a play of the coach
//   { libraryId, duration, note? }   a ready-made play
//   { kind, name, duration, note? }  without a drawing
(() => {
  if (window.sessionBuilder) return;   // two quick taps load it twice
  const COPY = 'This is a copy of the example. Change what you like.', KINDS = [['warmup', 'Warm-up', 10, '🔥'], ['water', 'Water break', 2, '💧'], ['game', 'Game', 10, '🏆'], ['talk', 'Talk', 3, '💬'], ['cooldown', 'Cool-down', 5, '🧘'], ['own', 'Own block', 10, '✏️']];
  const TARGETS = [30, 45, 60, 75, 90, 120], MOST = 20, e = escHtml;
  const box = document.getElementById('modal-session'), $ = q => view.querySelector(q);
  // What is being built: id of the saved session or null, name, target, plays.
  let now = null, copied = '', first = '', noteOpen = new Set(), sport = null, wanted = null;   // wanted: the sport they come from

  document.head.insertAdjacentHTML('beforeend', `<style>
#modal-session.sb .session-row .spi-move, #modal-session.sb .session-row .spi-remove { width: 44px; height: 44px; padding: 0; font-size: 15px; border-radius: 9px; }
#modal-session.sb .session-row { gap: 6px; flex-wrap: wrap; } #modal-session.sb .session-row-info { flex: 1 0 100%; } #modal-session.sb .session-row-name { font-size: 16px; } #modal-session.sb .session-row-meta { font-size: 13px; }
#modal-session.sb .session-row .sb-start { flex: 1 0 96px; font-size: 16px; background: var(--accent); color: var(--on-accent); } #modal-session.sb .btn-accent { min-height: 44px; }
#modal-session.sb .session-row .sb-start.on { flex: 1 0 100%; font-size: 16px; }
@media (max-width: 359px) { #modal-session.sb .session-row { gap: 3px; padding-left: 8px; padding-right: 8px; } #modal-session.sb .session-row .sb-start { flex-basis: 60px; padding: 0; font-size: 14px; white-space: nowrap; } }
#modal-session.building .modal-sheet { height: 100vh; height: 100dvh; max-height: 100%; border-radius: 0; max-width: none; padding-top: env(safe-area-inset-top); }
#modal-session.building .modal-header { padding: 4px 8px 4px 16px; }
#session-build-view { display: flex; flex-direction: column; flex: 1; min-height: 0; }
#session-build-view button { min-height: 44px; min-width: 44px; border-radius: 9px; font-weight: 700; color: var(--text); }
#session-build-view button:disabled { opacity: 0.35; cursor: default; }
#session-build-view input, #session-build-view select, #session-build-view textarea {
  min-height: 44px; border-radius: 9px; background: var(--surface2); border: 1px solid var(--border); color: var(--text); font: 600 16px system-ui, sans-serif; outline: none; min-width: 0; }
#session-build-view :is(input, select, textarea):focus { border-color: var(--accent); }
#session-build-view ::placeholder { color: var(--text2); opacity: 1; font-weight: 400; }
.sb-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 8px 12px; border-bottom: 1px solid var(--border); flex-shrink: 0; }
.sb-title { flex: 1 1 170px; padding: 0 12px; }
.sb-total { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 600; white-space: nowrap; }
.sb-sum { font-size: 22px; font-weight: 800; font-variant-numeric: tabular-nums; }
.sb-target { padding: 0 6px; }
.sb-left { min-width: 82px; font-size: 13px; }
.sb-total.over .sb-left { font-weight: 800; text-decoration: underline; text-underline-offset: 3px; }
.sb-line { flex: 1 0 100%; height: 5px; border-radius: 3px; background: var(--surface2); overflow: hidden; }
.sb-line i { display: block; height: 100%; width: 0; background: var(--accent); transition: width 0.2s; }
.sb-body { flex: 1; min-height: 0; display: flex; }
.sb-plan, .sb-add { flex: 1; min-width: 0; overflow-y: auto; padding: 10px 12px; -webkit-overflow-scrolling: touch; }
.sb-plan { position: relative; }
.sb-plan ol { list-style: none; margin: 0; padding: 0; }
.sb-block { background: var(--surface2); border: 1px solid var(--border); border-radius: 12px; padding: 5px; margin-bottom: 8px; }
#session-build-view .sb-block input, #session-build-view .sb-block textarea { background: var(--surface); }
.sb-block.held { position: relative; z-index: 2; border-color: var(--accent); box-shadow: 0 8px 24px rgba(0,0,0,0.45); }
.sb-moving .sb-block:not(.held) { transition: transform 0.15s; }
.sb-row { display: flex; align-items: center; gap: 4px; }
.sb-row + .sb-row { margin-top: 4px; }
.sb-grip { width: 44px; height: 44px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 20px; color: var(--text2); cursor: grab; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.sb-pic { width: 60px; height: 36px; flex-shrink: 0; border-radius: 6px; overflow: hidden; background: var(--surface); display: flex; align-items: center; justify-content: center; font-size: 20px; }
.sb-pic svg { width: 100%; height: 100%; display: block; }
.sb-name { flex: 1; min-width: 0; font-size: 15px; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }
#session-build-view input.sb-name { padding: 0 10px; width: 100%; }
span.sb-name { padding: 0 4px; }
.sb-row > button { flex-shrink: 0; font-size: 16px; border: 1px solid var(--border); background: var(--surface); }
.sb-row > button.on { border-color: var(--accent); }
.sb-time { position: relative; flex-shrink: 0; }
.sb-row > .sb-plusmin { margin-right: auto; }
#session-build-view .sb-min { width: 54px; padding: 0 2px 13px; text-align: center; font-weight: 700; -moz-appearance: textfield; appearance: textfield; }
.sb-min::-webkit-inner-spin-button, .sb-min::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.sb-time span { position: absolute; left: 0; right: 0; bottom: 3px; text-align: center; font-size: 11px; line-height: 1.1; pointer-events: none; }
#session-build-view .sb-note { display: block; width: 100%; margin-top: 5px; padding: 8px 10px; font-weight: 400; line-height: 1.35; resize: none; }
.sb-none { padding: 26px 12px; text-align: center; font-size: 15px; line-height: 1.5; } .sb-none p { margin: 10px 0 0; font-weight: 700; }
.sb-own { margin: 5px 5px 2px; font-size: 13px; line-height: 1.35; color: var(--text2); overflow-wrap: anywhere; }
.sb-copy { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 12px; margin: 0 0 6px; font-size: 14px; } .sb-copy[hidden], .sb-own[hidden] { display: none; }
#session-build-view .sb-copy button { padding: 0; font-size: 14px; background: none; border: 0; text-decoration: underline; text-underline-offset: 3px; }
#session-build-view .sb-try { display: block; margin: 16px auto 0; padding: 0 18px; font-size: 16px; border: 1px solid var(--accent); background: none; }
.sb-kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); gap: 6px; margin-bottom: 14px; }
.sb-kinds button { display: flex; align-items: center; gap: 8px; padding: 0 10px; font-size: 14px; background: var(--surface2); border: 1px solid var(--border); text-align: left; }
.sb-label { font-size: 13px; font-weight: 700; margin: 0 0 6px; }
.sb-find { display: flex; gap: 6px; margin-bottom: 8px; }
.sb-find > * { flex: 1 1 0; padding: 0 10px; }
#session-build-view .sb-play { display: flex; align-items: center; gap: 10px; width: 100%; padding: 5px 10px 5px 5px; margin-bottom: 6px; background: var(--surface2); border: 1px solid var(--border); text-align: left; }
.sb-play .sb-pic { width: 84px; height: 50px; }
.sb-play .sb-what { flex: 1; min-width: 0; }
.sb-play b { display: block; font-size: 15px; line-height: 1.25; overflow-wrap: anywhere; }
.sb-play small { display: block; font-size: 12px; font-weight: 500; margin-top: 2px; }
.sb-play small i { display: inline-block; margin-left: 6px; padding: 0 6px; border-radius: 8px; background: #14532d; color: #dcfce7; font-style: normal; font-size: 11px; font-weight: 700; line-height: 18px; white-space: nowrap; } .sb-play small i.pro { background: #1d4ed8; color: #fff; }
.sb-play .sb-plus { font-size: 20px; min-width: 28px; text-align: center; white-space: nowrap; }
.sb-play.in { border-color: var(--accent) !important; }
.sb-play.in .sb-plus { font-size: 14px; }
.sb-foot { display: flex; gap: 8px; padding: 8px 12px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); flex-shrink: 0; }
#session-build-view .sb-foot button { padding: 0 14px; font-size: 15px; border: 1px solid var(--border); background: var(--surface2); }
#session-build-view .sb-foot .sb-go { flex: 1; background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
#session-build-view .sb-foot .sb-more { flex: 1; border-color: var(--accent); }
@media (max-width: 759px) {
  #session-build-view:not(.adding) .sb-add, #session-build-view.adding .sb-plan { display: none; }
  #session-build-view:not(.adding) .sb-done, #session-build-view.adding .sb-foot > :not(.sb-done) { display: none; }
}
@media (min-width: 760px) {
  #modal-session.building .modal-sheet { width: calc(100% - 32px); max-width: 1080px; height: calc(100vh - 32px); height: calc(100dvh - 32px); border-radius: 18px; padding-top: 0; }
  .sb-more, .sb-done { display: none; }
  .sb-add { border-left: 1px solid var(--border); }
  #session-build-view .sb-foot .sb-go { flex: 0 1 260px; margin-left: auto; }
}
@media (max-height: 500px) {
  #modal-session.building .modal-sheet { height: 100vh; height: 100dvh; width: 100%; max-width: none; border-radius: 0; }
  #modal-session.building .modal-header { padding: 0 8px 0 16px; }
  .sb-head { padding: 3px 12px; row-gap: 3px; } .sb-foot { padding-top: 3px; padding-bottom: calc(3px + env(safe-area-inset-bottom)); } .sb-line { display: none; }
}
@media (max-width: 359px) { .sb-row { gap: 2px; } .sb-block { padding: 4px 3px; } .sb-pic { width: 50px; } .sb-plan { padding: 10px 8px; } }
/* A phone on its side has the width for a block on one line. */
@media (max-height: 500px) and (min-width: 560px) and (max-width: 759px) {
  .sb-block { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; } .sb-row { display: contents; }
  .sb-name { flex: 1 1 60px; } .sb-row > .sb-plusmin { margin-right: 0; } .sb-out { order: 1; } .sb-own { order: 2; flex: 1 0 100%; margin: 0 5px; } #session-build-view .sb-note { order: 2; margin-top: 0; }
}
@media (prefers-reduced-motion: reduce) { .sb-line i, .sb-moving .sb-block:not(.held) { transition: none; } }
</style>`);
  document.getElementById('session-edit-view').insertAdjacentHTML('afterend', `<div id="session-build-view" style="display:none">
    <div class="sb-head">
      <input type="text" class="sb-title" maxlength="50" aria-label="Name of the training" autocomplete="off">
      <div class="sb-total"><span class="sb-sum">0</span><span class="sb-of"></span><select class="sb-target" aria-label="Length of the training"></select><span class="sb-left" role="status"></span></div>
      <div class="sb-line" aria-hidden="true"><i></i></div>
    </div>
    <div class="sb-body">
      <div class="sb-plan"><p class="sb-copy" hidden><span></span> <button>Start empty</button></p><ol></ol></div>
      <div class="sb-add">
        <p class="sb-label">Blocks without a drawing</p>
        <div class="sb-kinds">${KINDS.map(([k, name, , icon]) => `<button data-kind="${k}" aria-label="Add ${name}"><span aria-hidden="true">${icon}</span>${name}</button>`).join('')}</div>
        <p class="sb-label">Plays</p>
        <div class="sb-find"><select class="sb-sport" aria-label="Sport"></select><input type="search" class="sb-search" placeholder="Search" aria-label="Search plays by name" autocomplete="off"></div>
        <div class="sb-found"></div>
      </div>
    </div>
    <div class="sb-foot"><button class="sb-back">Back</button><button class="sb-more">＋ Add</button><button class="sb-save sb-go">Save</button><button class="sb-done sb-go">Done</button></div>
  </div>`);
  const view = document.getElementById('session-build-view'), plan = $('.sb-plan'), list = $('ol'), found = $('.sb-found');

  // ── What is not saved yet stays on this device, for this account ──
  const draftKey = () => sessionsKey().replace('sessions', 'session_draft');
  const readDraft = () => { try { const d = JSON.parse(localStorage.getItem(draftKey())); return d && Array.isArray(d.plays) ? d : null; } catch { return null; } };
  const dropDraft = () => { try { localStorage.removeItem(draftKey()); } catch {} };
  const same = d => JSON.stringify({ ...d, day: undefined }), changed = () => same(now) !== first;   // the day alone is no change
  function keep() {
    total();
    if (!changed()) return dropDraft();
    try { localStorage.setItem(draftKey(), JSON.stringify(now)); } catch {}
  }

  const today = () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const minutes = v => { const n = parseInt(v, 10); return n > 0 ? Math.min(n, 999) : 0; };
  const thumb = t => renderTacticThumb(t.phases?.[0] ? { ...t, ...t.phases[0], courtId: t.courtId } : t);

  // A copy that is open and not changed is no draft; the tab keeps it, for a
  // reload or a way over the page of a play.
  const readCopy = () => { try { const d = sessionStorage.getItem('cd_building') === 'new' && !readDraft()?.plays.length && JSON.parse(sessionStorage.getItem('cd_copy')); return Array.isArray(d?.plays) ? d : null; } catch { return null; } };
  function total() {
    const copy = copied && !changed(); $('.sb-copy').hidden = !copy; $('.sb-copy span').textContent = copied;
    try { copy ? sessionStorage.setItem('cd_copy', JSON.stringify({ name: now.name, target: now.target, plays: now.plays, sport, line: copied })) : sessionStorage.removeItem('cd_copy'); } catch {}
    const sum = now.plays.reduce((n, p) => n + (p.duration || 0), 0), left = now.target - sum;
    $('.sb-sum').textContent = sum;
    $('.sb-of').textContent = now.target ? 'of' : 'min,';
    $('.sb-left').textContent = !now.target ? '' : left > 0 ? `${left} min left` : left ? `${-left} min over` : 'Full';
    $('.sb-total').classList.toggle('over', !!now.target && left < 0);
    $('.sb-line i').style.width = now.target ? Math.min(100, sum / now.target * 100) + '%' : '0';
  }

  // ── The blocks ──
  // The first session of a coach without Pro: they can see one run before they make it.
  const isFirst = () => !state.isPro && !state.isClub && !state.savedSessions.length;
  function render(focus) {
    list.innerHTML = now.plays.length ? '' : '<li class="sb-none">Nothing in this training yet.<br>Add a warm-up, plays and breaks.</li>';
    if (!now.plays.length && isFirst()) { list.firstChild.insertAdjacentHTML('beforeend', `<p>Your first training is free${window.__currentUser ? '' : ', no account needed'}.</p><button class="sb-try">▶ Try an example</button>`); list.querySelector('.sb-try').onclick = tryExample; }
    now.plays.forEach((p, i) => list.append(block(p, i)));
    total(); marks();
    if (!focus) return;
    const el = list.children[focus.at], b = el?.querySelector(focus.on);
    (b && !b.disabled ? b : el?.querySelector('.sb-up:not(:disabled), .sb-down:not(:disabled), .sb-min'))?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
  }
  function block(p, i) {
    const li = document.createElement('li'), play = blockPlay(p), hasNote = !!p.note || noteOpen.has(p), last = now.plays.length - 1;
    li.className = 'sb-block';
    li.innerHTML = `<div class="sb-row"><span class="sb-grip" aria-hidden="true">⠿</span>
      <span class="sb-pic" aria-hidden="true">${p.kind ? sessionBuilder.iconOf(p.kind) : play ? thumb(play) : '?'}</span>
      ${p.kind ? '<input type="text" class="sb-name" maxlength="50" placeholder="Name of the block" aria-label="Name of the block" autocomplete="off">' : `<span class="sb-name">${e(blockName(p))}</span>`}
      <button class="sb-out">✕</button></div>
      <div class="sb-row"><button class="sb-less">−</button><span class="sb-time"><input type="number" class="sb-min" inputmode="numeric" min="1" max="999" placeholder="–"><span aria-hidden="true">min</span></span><button class="sb-plusmin">+</button>
      <button class="sb-write${hasNote ? ' on' : ''}" aria-expanded="${hasNote}">📝</button><button class="sb-up"${i ? '' : ' disabled'}>↑</button><button class="sb-down"${i < last ? '' : ' disabled'}>↓</button></div>
      ${p.libraryId && play ? `<p class="sb-own"${p.note ? ' hidden' : ''}>${e(play.description)}</p>` : ''}${hasNote ? '<textarea class="sb-note" rows="2" maxlength="300" placeholder="Short note"></textarea>' : ''}`;
    const q = s => li.querySelector(s), min = q('.sb-min'), name = q('input.sb-name'), note = q('.sb-note');
    const label = () => { const n = blockName(p); for (const [s, words] of [['.sb-out', `Remove ${n}`], ['.sb-less', `Fewer minutes for ${n}`], ['.sb-plusmin', `More minutes for ${n}`], ['.sb-min', `Minutes for ${n}`], ['.sb-write', `Note for ${n}`], ['.sb-up', `Move ${n} up`], ['.sb-down', `Move ${n} down`], ['.sb-note', `Note for ${n}, text`]]) q(s)?.setAttribute('aria-label', words); };
    label();
    min.value = p.duration || '';
    min.oninput = () => { p.duration = minutes(min.value); keep(); };
    min.onchange = () => { min.value = p.duration || ''; };
    const step = to => { p.duration = to(p.duration || 0); min.value = p.duration; keep(); };
    q('.sb-less').onclick = () => step(n => (n > 5 ? Math.ceil(n / 5) * 5 - 5 : Math.max(1, n - 1)));
    q('.sb-plusmin').onclick = () => step(n => (!n ? 5 : n < 5 ? n + 1 : Math.min(999, Math.floor(n / 5) * 5 + 5)));
    if (name) { name.value = p.name; name.oninput = () => { p.name = name.value; label(); keep(); }; }
    if (note) { note.value = p.note || ''; note.oninput = () => { if (note.value) p.note = note.value; else delete p.note; const own = q('.sb-own'); if (own) own.hidden = !!p.note; keep(); }; }
    q('.sb-write').onclick = () => { if (!note) noteOpen.add(p); if (note && !p.note) { noteOpen.delete(p); render({ at: i, on: '.sb-write' }); } else if (note) note.focus(); else render({ at: i, on: '.sb-note' }); };
    q('.sb-out').onclick = () => { now.plays.splice(i, 1); render({ at: Math.min(i, now.plays.length - 1), on: '.sb-out' }); keep(); };
    q('.sb-up').onclick = () => move(i, i - 1, '.sb-up');
    q('.sb-down').onclick = () => move(i, i + 1, '.sb-down');
    q('.sb-grip').onpointerdown = ev => drag(ev, li, i);
    return li;
  }
  function move(from, to, on) {
    now.plays.splice(to, 0, ...now.plays.splice(from, 1));
    render(on && { at: to, on }); keep();
  }

  // The block follows the finger, the others make room, the list scrolls at its edges.
  // The order changes when the finger is lifted, not when the phone takes the drag away.
  function drag(ev, li, from) {
    if (ev.button || now.plays.length < 2) return;
    ev.preventDefault();
    const grip = li.querySelector('.sb-grip'), all = [...list.children], y0 = ev.clientY, s0 = plan.scrollTop, step = li.offsetHeight + 8;
    const spot = all.map(b => ({ top: b.offsetTop, mid: b.offsetTop + b.offsetHeight / 2, end: b.offsetTop + b.offsetHeight })), room = spot[spot.length - 1].end;
    let y = y0, to = from, frame = 0;
    try { grip.setPointerCapture(ev.pointerId); } catch {}
    li.classList.add('held'); list.classList.add('sb-moving');
    const place = () => {
      const by = Math.max(-spot[from].top, Math.min(room - spot[from].end, y - y0 + plan.scrollTop - s0));
      li.style.transform = `translateY(${by}px)`;
      to = from;
      for (let i = from + 1; i < all.length && spot[from].end + by > spot[i].mid; i++) to = i;
      for (let i = from - 1; i >= 0 && spot[from].top + by < spot[i].mid; i--) to = i;
      all.forEach((b, i) => { if (b !== li) b.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
    };
    let last = performance.now();
    const roll = now => {   // as far as the time that went by, so that a slow device is as quick
      const b = plan.getBoundingClientRect(), before = plan.scrollTop, by = Math.min(100, Math.max(1, (now - last) / 2)); last = now;
      plan.scrollTop += y < b.top + 50 ? -by : y > b.bottom - 50 ? by : 0;
      if (plan.scrollTop !== before) place();
      frame = requestAnimationFrame(roll);
    };
    const end = moved => {
      cancelAnimationFrame(frame); list.classList.remove('sb-moving');
      grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
      if (moved && to !== from) return move(from, to);
      li.classList.remove('held'); all.forEach(b => { b.style.transform = ''; });
    };
    grip.onpointermove = m => { y = m.clientY; place(); };
    grip.onpointerup = () => end(true);
    grip.onpointercancel = () => end(false);
    frame = requestAnimationFrame(roll);
  }

  // ── Adding ──
  function add(p) {
    if (now.plays.length >= MOST) return showToast(`Up to ${MOST} blocks in a training.`);
    now.plays.push(p); render(); keep();
    plan.scrollTop = plan.scrollHeight;
    if (p.kind === 'own') { view.classList.remove('adding'); render({ at: now.plays.length - 1, on: '.sb-name' }); }
  }
  const sports = () => [...new Set(_libraryPlays().map(p => p.sport))];
  const sportOf = courtId => {
    const name = COURTS.find(c => c.id === courtId)?.name || '';
    return _libraryPlays().find(p => p.courtId === courtId)?.sport || sports().find(s => name.startsWith(s)) || name.replace(/ \(.*/, '');
  };
  const own = () => [...state.savedTactics].reverse().map(t => ({ key: 'tacticId', t: asOwnerSawIt(t), sport: sportOf(t.courtId), what: 'My play' }));
  const ready = () => _libraryPlays().map(t => ({ key: 'libraryId', t, sport: t.sport, what: `${t.sport} · ${t.category}` }));
  // Without Pro: which ones move on court, in the words and colours of the list of plays.
  // Nothing while the plan is not known, and for one that has no steps here.
  const moving = (p, mark) => (p.key === 'tacticId' ? mark(p.t) : p.key !== 'libraryId' || state.isPro || state.isClub || planUnknown() || !window.stepsOf?.(p.t.id)?.inApp ? '' : stepsOf(p.t.id).free ? 'Moves, free' : 'Moves with Pro');
  const seen = 'IntersectionObserver' in window ? new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { seen.unobserve(x.target); x.target.draw(); } }), { root: $('.sb-add'), rootMargin: '300px' }) : null;
  function fillSports() {
    const all = [...new Set([...sports(), ...own().map(p => p.sport)])].filter(Boolean);
    if (sport === null || (sport && !all.includes(sport))) { const here = sportOf(state.courtId); sport = all.includes(here) ? here : ''; }
    $('.sb-sport').innerHTML = `<option value="">All sports</option>${all.map(s => `<option>${e(s)}</option>`).join('')}`;
    $('.sb-sport').value = sport;
  }
  function find() {
    const words = $('.sb-search').value.trim().toLowerCase(), named = [...own(), ...ready()].filter(p => `${p.t.name} ${p.t.tags || ''}`.toLowerCase().includes(words)), hits = named.filter(p => !sport || p.sport === sport);
    seen?.disconnect(); found.innerHTML = '';
    const mark = moveMarks();
    for (const p of hits) {
      const b = document.createElement('button');
      const m = moving(p, mark);
      b.className = 'sb-play'; b.entry = p; b.setAttribute('aria-label', `Add ${p.t.name}${m ? `. ${m}` : ''}`);
      b.innerHTML = `<span class="sb-pic" aria-hidden="true"></span><span class="sb-what"><b>${e(p.t.name)}</b><small>${e(p.what)}${m ? `<i${m === 'Moves, free' ? '' : ' class="pro"'}>${m}</i>` : ''}</small></span><span class="sb-plus" aria-hidden="true"></span>`;
      const pic = b.firstChild; pic.draw = () => { pic.innerHTML = thumb(p.t); };
      seen ? seen.observe(pic) : pic.draw();
      b.onclick = () => add({ [p.key]: p.t.id, duration: 10 });
      found.append(b);
    }
    if (!hits.length) {
      found.insertAdjacentHTML('beforeend', `<p class="sb-none">No plays${sport ? ` in ${e(sport)}` : ''}${words ? ' with this name' : ''}.${named.length ? '<br><button class="sb-all">Search all sports</button>' : ''}</p>`);
      const all = found.querySelector('.sb-all'); if (all) all.onclick = () => { sport = ''; $('.sb-sport').value = ''; find(); };
    }
    if (!_libraryPlays().length) {
      found.insertAdjacentHTML('beforeend', '<p class="sb-none">The ready-made plays did not load.<br><button class="sb-again">Try again</button></p>');
      found.querySelector('.sb-again').onclick = async () => { await loadOwnPlays(); fillSports(); find(); render(); };
    }
    marks();
  }
  // A play that is in the session says so, and how often.
  function marks() {
    for (const b of found.querySelectorAll('.sb-play')) {
      const n = now.plays.filter(p => p[b.entry.key] === b.entry.t.id).length;
      b.classList.toggle('in', n > 0); b.querySelector('.sb-plus').textContent = n ? `✓ ${n > 1 ? n + '×' : ''}` : '＋';
    }
  }

  // ── A session in the list: Start is the large one ──
  const waiting = [];   // the links of the first list, until the script is there
  function row(el, s) {
    const old = el.querySelector('[title="Present training"]'), start = document.createElement('button'), link = document.createElement('button'), pdf = document.createElement('button');
    start.className = 'spi-move sb-start'; start.title = 'Start training'; start.textContent = `▶ ${onCourtAt(s) || 'Start'}`; start.classList.toggle('on', !!onCourtAt(s));
    start.onclick = () => { if (!window.sessionRun) return showToast('One moment, still loading.'); closeSessionModal(); sessionRun.start(s); };
    link.className = 'spi-move'; link.title = 'Share by link'; link.textContent = '🔗';
    link.onclick = () => showToast('One moment, still loading.');
    pdf.className = 'spi-move'; pdf.title = 'Print or PDF'; pdf.textContent = '🖨';
    pdf.onclick = () => exportSessionPDF(s);
    old.replaceWith(start, link, pdf);
    for (const [b, words] of [[link, `Share ${s.name} by link`], [pdf, `Print ${s.name} or save it as a PDF`], [el.querySelector('[title^="Edit"]'), `Edit ${s.name}`], [el.querySelector('.spi-remove'), `Delete ${s.name}`]]) b.setAttribute('aria-label', words);
    if (window.sessionShare) sessionShare.prepare(link, s); else waiting.push([link, s]);
  }
  for (const part of ['run', 'share', 'print']) {
    const more = document.createElement('script');
    more.src = `/src/session-${part}.js`;
    if (part === 'share') more.onload = () => { for (const [b, s] of waiting.splice(0)) sessionShare.prepare(b, s); };
    document.head.append(more);
  }

  // ── The window ──
  function show(draft) {
    now = draft; noteOpen = new Set(); sport = wanted; wanted = null;
    sessionIsOpen(now.id === null ? 'new' : String(now.id));
    document.getElementById('session-list-view').style.display = 'none';
    document.getElementById('session-edit-view').style.display = 'none';
    view.style.display = ''; view.classList.remove('adding'); box.classList.add('building');
    document.getElementById('session-modal-title').textContent = now.id === null ? 'New training' : 'Edit training';
    $('.sb-title').value = now.name; $('.sb-title').placeholder = now.day || today(); $('.sb-search').value = '';
    const targets = [...new Set([...TARGETS, now.target])].filter(Boolean).sort((a, b) => a - b);
    $('.sb-target').innerHTML = `<option value="0">no target</option>${targets.map(t => `<option value="${t}">${t} min</option>`).join('')}`;
    $('.sb-target').value = now.target;
    fillSports(); find(); render(); plan.scrollTop = 0;
  }
  const showList = () => { view.style.display = 'none'; showSessionListView(); };
  const asDraft = s => (s ? { id: s.id, name: s.name || '', target: s.target || 0, plays: JSON.parse(JSON.stringify(s.plays || [])) } : { id: null, name: '', target: 60, plays: [], day: today() });   // without a name it keeps the one of the day it was begun
  const edit = s => { const d = asDraft(s); first = same(d); copied = ''; show(d); };
  const showCopy = ({ name, target, plays, sport, line }) => { const d = { ...asDraft(null), name, target, plays }; first = same(d); copied = line || COPY; wanted = sport || null; show(d); };
  // A new training with these blocks in it, as they are stored: { name, target, plays, sport }.
  // `line` stands above them until the first change. Nothing is kept before that, only a
  // reload of this page brings them back. What the coach has is never replaced: true when it
  // is open, 'saved' when they have their free one already, 'draft' when one is not finished
  // (with `instead` they have said that this one takes its place).
  function openWith({ name = '', target, plays, sport = null, line = COPY }, { instead } = {}) {
    if (!mayAddSession()) return 'saved';
    if (readDraft()?.plays.length && !instead) return 'draft';
    showCopy({ name, target: target || plays.reduce((n, p) => n + (p.duration || 0), 0), plays: plays.map(p => { const b = { ...p }; if (!b.note) delete b.note; return b; }), sport, line });
    openModal('modal-session');
    return true;
  }
  // Ready-made plays from their pages. They go into what is not finished, or into the free
  // training, when that has their sport and room; else into a new one. Where no new one may be
  // made, the window about a second training comes. Nothing that is there is taken out.
  function put(ids) {
    const plays = ids.map(id => _libraryPlays().find(t => t.id === id)).filter(Boolean);
    if (!plays.length) return open(true);
    const sportsIn = s => s.plays.map(p => (p.libraryId ? _libraryPlays().find(t => t.id === p.libraryId)?.sport : p.tacticId ? sportOf(blockPlay(p)?.courtId) : null)).filter(Boolean);
    const missing = s => plays.filter(t => !s.plays.some(p => p.libraryId === t.id)), takes = s => (!sportsIn(s).length || plays.every(t => sportsIn(s).includes(t.sport))) && s.plays.length + missing(s).length <= MOST;
    const called = plays.length > 1 ? 'These plays' : `“${plays[0].name}”`, fill = old => {
      if (!old) { const d = readDraft(), name = d?.id === null && d.name; edit(null); if (name) $('.sb-title').value = now.name = name; }   // a name alone is kept too
      sport = plays[0].sport;
      const more = missing(now); now.plays.push(...more.map(t => ({ libraryId: t.id, duration: 10 })));
      fillSports(); find(); render(); keep(); openModal('modal-session');
      plan.scrollTop = plan.scrollHeight;
      if (old) showToast(`${called} ${plays.length > 1 ? 'are' : 'is'} in your training.`);
    };
    const copy = readCopy(), draft = copy || readDraft(), may = mayAddSession(), old = !draft?.plays.length && !may && [...state.savedSessions].sort((a, b) => playTime(b) - playTime(a)).find(takes);
    if (draft?.plays.length) {
      const back = () => (copy ? (showCopy(copy), openModal('modal-session')) : open(true));
      if (takes(draft)) { back(); return fill(true); }
      if (!may) return showFeaturePreview('session');
      back(); return showToast(`Save this training first. Then ${called.replace('These', 'these')} can go into a new one.`, 6000);
    }
    if (old) { edit(old); return fill(true); }
    return may ? fill() : showFeaturePreview('session');
  }
  // After the example: its blocks, to change. What its first note says about notes stays there.
  const openCopy = example => openWith({ name: readDraft()?.name || '', plays: example.plays.map(p => ({ ...p, note: p.note.replace(/ Your notes .*/, '') })) }, { instead: true });
  function open(own, how = {}) {
    if (how?.put) return put(how.put);
    const draft = readDraft(), again = how.again && state.savedSessions.find(s => String(s.id) === how.again);
    wanted = how.sport || null;
    const copy = how.again === 'new' && readCopy();
    if (copy) showCopy(copy);
    else if (draft) {
      const from = state.savedSessions.find(s => s.id === draft.id);
      first = same(asDraft(from)); copied = ''; show({ ...asDraft(from), ...draft, id: from ? from.id : null });
    } else if (again) edit(again);
    else if (own && isFirst() || (how.fresh || how.again === 'new') && mayAddSession()) edit(null);
    else showList();
    openModal('modal-session');
  }
  function save() {
    if (!now.plays.length) return showToast('Add a play or a block first.');
    const i = state.savedSessions.findIndex(s => s.id === now.id);
    if (i < 0 && !mayAddSession()) return openPaywall(SECOND_SESSION, 'session_second');   // it stays here, not saved
    _sessionEditIdx = i < 0 ? null : i;
    _sessionDraft = { name: now.name, plays: now.plays.map(p => (p.kind ? { ...p, name: p.name.trim() || 'Block' } : p)) };
    dropDraft(); view.style.display = 'none';
    // Its ready-made plays are kept with the board (sw.js), so that they move without internet too.
    for (const p of now.plays) { const steps = p.libraryId && stepsOf(p.libraryId); if (steps?.inApp) fetch(steps.href).catch(() => {}); }
    storeSession(now.name.trim() || now.day || today(), now.target ? { target: now.target } : undefined);
  }

  $('.sb-title').oninput = ev => { now.name = ev.target.value; keep(); };
  $('.sb-target').onchange = ev => { now.target = Number(ev.target.value); keep(); };
  $('.sb-sport').onchange = ev => { sport = ev.target.value; find(); };
  $('.sb-search').oninput = find;
  $('.sb-kinds').onclick = ev => { const k = KINDS.find(k => k[0] === ev.target.closest('button')?.dataset.kind); if (k) add({ kind: k[0], name: k[0] === 'own' ? '' : k[1], duration: k[2] }); };
  $('.sb-more').onclick = () => { view.classList.add('adding'); $('.sb-add').scrollTop = 0; };
  $('.sb-done').onclick = () => { view.classList.remove('adding'); plan.scrollTop = plan.scrollHeight; };
  $('.sb-save').onclick = save;
  $('.sb-copy button').onclick = () => { open(true, { fresh: true, sport }); list.querySelector('button')?.focus(); };   // as it was before the example
  $('.sb-back').onclick = () => { if (changed() && !confirm('Leave without saving? Your changes are lost.')) return; dropDraft(); showList(); };

  box.classList.add('sb');
  window.sessionBuilder = { open, openWith, openCopy, edit, row, sportOf, iconOf: kind => KINDS.find(k => k[0] === kind)?.[3] || '✏️' };
})();
