// A training session by link. The whole session is in the link, behind the #, which
// no browser sends to a server: whoever has the link reads and runs the session,
// without an account. Loaded with the sessions window, and by a page that was opened
// with such a link (window.sharedSession).
(() => {
  if (window.sessionShare) return;
  const e = escHtml, LONGEST = 8000;   // a link has to survive chats and mail, as the link of a play

  // ── Into the link and out of it ──
  const to64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  // What is seen of a session, and nothing else. A place on the court needs no ten decimals.
  function packed(session) {
    const plays = session.plays.map(p => {
      const block = { duration: p.duration || undefined, note: p.note || undefined };
      if (p.kind) return { kind: p.kind, name: p.name, ...block };
      if (p.libraryId) return { libraryId: p.libraryId, ...block };
      const t = p.play || state.savedTactics.find(t => t.id === p.tacticId);
      if (!t) return null;   // deleted since
      const steps = t.phases?.length > 1 && (p.play || state.isPro || state.isClub || planUnknown() || movesForFree(t.id)), phase = ({ objects, tokens }) => ({ objects, tokens });
      return { play: { name: t.name, courtId: t.courtId, positions: t.positions, ...(steps ? { phases: t.phases.map(phase) } : phase(t.phases?.[0] || t)) }, ...block };
    }).filter(Boolean);
    return JSON.stringify({ id: session.id, ts: session.ts, name: session.name, target: session.target, plays },
      (k, v) => (typeof v === 'number' && v % 1 ? Math.round(v * (Math.abs(v) < 2 ? 1e4 : 10)) / (Math.abs(v) < 2 ? 1e4 : 10) : v));
  }
  async function linkTo(session) {
    const bytes = new TextEncoder().encode(packed(session));
    return `${location.origin}/app#session=${window.CompressionStream ? 'z' + to64(await through(bytes, new CompressionStream('deflate-raw'))) : 'j' + to64(bytes)}`;
  }
  // Anybody can write a link: only what a session is made of comes through.
  async function read(hash) {
    const data = decodeURIComponent(hash.slice(9));
    if (data[0] === 'z' && !window.DecompressionStream) throw new Error('old');
    const bytes = from64(data.slice(1)), s = JSON.parse(new TextDecoder().decode(data[0] === 'z' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes));
    const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''), number = (v, n) => (Number.isFinite(v) ? Math.max(0, Math.min(n, v)) : 0);
    const point = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]), list = v => (Array.isArray(v) ? v : []);
    const phase = p => ({ tokens: list(p?.tokens).filter(t => t && point(t.pct)).slice(0, 60).map(t => ({ team: text(t.team, 8), label: text(t.label, 8), pct: [t.pct[0], t.pct[1]] })),
      objects: list(p?.objects).filter(o => o && typeof o.type === 'string' && (!o.points || list(o.points).length > 1 && o.points.every(point))).slice(0, 300).map(o => ({ color: '#ffffff', lineWidth: 4, ...o })) });
    const plays = list(s?.plays).slice(0, 40).map(p => {
      if (!p || typeof p !== 'object') return null;
      const block = { duration: Math.round(number(p.duration, 600)), note: text(p.note, 2000) }, t = p.play;
      if (t && typeof t === 'object') return { play: { name: text(t.name, 80) || 'Play', courtId: COURTS.some(c => c.id === t.courtId) ? t.courtId : 'whiteboard', positions: t.positions, ...phase(t), phases: list(t.phases).length > 1 ? t.phases.slice(0, 40).map(phase) : null }, ...block };
      if (typeof p.libraryId === 'string') return _libraryPlays().some(l => l.id === p.libraryId) ? { libraryId: p.libraryId, ...block } : null;
      return typeof p.kind === 'string' ? { kind: text(p.kind, 20), name: text(p.name, 80) || 'Block', ...block } : null;
    }).filter(Boolean);
    if (!plays.length) throw new Error('empty');
    return { id: `link-${text(String(s.id), 40)}`, ts: number(s.ts, 1e15), name: text(s.name, 80) || 'Training session', target: number(s.target, 600), plays };
  }

  // ── Sending ──
  // The link is made before the tap: Safari opens the share sheet only within it.
  function prepare(b, session) {
    let link = null; const ready = linkTo(session).then(l => { link = l; }, () => { link = ''; });
    b.onclick = () => (link === null ? ready.then(() => send(session, link)) : send(session, link));
  }
  async function send(session, link) {
    if (!link) return showToast('Could not make a link.');
    if (link.length > LONGEST) return showToast('This session is too long for a link. Print it or save it as a PDF, or leave out some of your own plays in steps.', 7000);
    const told = () => { try { gtag('event', 'button_use', { button: 'session_link', event_category: 'engagement' }); } catch {} };
    if (navigator.share && Math.min(screen.width, screen.height) < 600) {
      try { await navigator.share({ title: `${session.name}, training session`, url: link }); return told(); }
      catch (err) { if (err?.name === 'AbortError') return; }   // they closed it
    }
    try { await navigator.clipboard.writeText(link); showToast('Link copied. Whoever has it can open the session, without an account.', 5000); }
    catch { window.prompt('Copy this link:', link); }
    told();
  }

  // ── The session that came by link ──
  // The last one is kept in this browser, for the window of the sessions: see coachSession().
  function keepIt(link, session) {
    if (link.length > 2 * LONGEST) return;
    try { localStorage.setItem(COACH_SESSION, JSON.stringify({ link, id: session.id, name: session.name, blocks: session.plays.length, min: minutesOf(session) })); } catch {}
  }
  const minutesOf = session => session.plays.reduce((n, p) => n + (p.duration || 0), 0);
  function cover(session) {
    document.getElementById('session-cover')?.remove();   // opened again from the list
    if (!document.getElementById('sc-style')) document.head.insertAdjacentHTML('beforeend', `<style id="sc-style">
#session-cover { display: none; position: fixed; inset: 0; z-index: 9100; background: #0a1628; color: #fff; justify-content: center; overflow: hidden; outline: none; }
#session-cover.open { display: flex; }
.sc-in { width: 100%; max-width: 720px; min-height: 0; display: grid; grid-template: "head" auto "list" minmax(0, 1fr) "foot" auto / minmax(0, 1fr); gap: 12px;
  padding: calc(12px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left)); }
.sc-head { grid-area: head; display: flex; align-items: flex-start; gap: 12px; } .sc-head div { flex: 1; min-width: 0; }
.sc-head h2 { margin: 0; font: 800 24px/1.2 'Cabinet Grotesk', system-ui, sans-serif; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.sc-from { margin: 0 0 4px; font-size: 15px; font-weight: 700; color: #93c5fd; } .sc-sum { margin: 4px 0 0; font-size: 15px; color: #cbd5e1; }
.sc-close { width: 44px; height: 44px; flex-shrink: 0; border-radius: 12px; border: 1px solid #475569; background: #1e293b; color: #fff; font-size: 16px; }
.sc-list { grid-area: list; margin: 0; padding: 0; list-style: none; overflow-y: auto; border: 1px solid #334155; border-radius: 14px; align-self: start; max-height: 100%; -webkit-overflow-scrolling: touch; }
.sc-list li { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; gap: 2px 8px; padding: 11px 14px; font-size: 16px; } .sc-list li + li { border-top: 1px solid #1e293b; }
.sc-no { color: #94a3b8; } .sc-name { font-weight: 700; overflow-wrap: anywhere; } .sc-min { color: #cbd5e1; white-space: nowrap; } .sc-note { grid-column: 2 / 4; font-size: 14px; color: #cbd5e1; white-space: pre-wrap; overflow-wrap: anywhere; }
.sc-foot { grid-area: foot; display: grid; gap: 10px; } .sc-foot[hidden], .sc-foot [hidden] { display: none; }
.sc-start { min-height: 64px; border: 0; border-radius: 16px; background: #fff; color: #0a1628; font: 800 19px system-ui, sans-serif; }
.sc-more { min-height: 50px; border: 1px solid #93c5fd; border-radius: 14px; background: none; color: #fff; font: 700 17px system-ui, sans-serif; } .sc-head .sc-print { background: none; }
.sc-ask { padding: 12px 14px; border: 1px solid #334155; border-radius: 14px; background: #122440; outline: none; } .sc-ask p { margin: 0 0 10px; font-size: 15px; line-height: 1.45; } .sc-ask div { display: flex; gap: 8px; } .sc-ask .sc-more { flex: 1 1 0; min-width: 0; padding: 4px 8px; font-size: 15px; } .sc-ask .sc-more:first-child { background: #fff; border-color: #fff; color: #0a1628; }
#session-cover button:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; }
@media (max-height: 480px) and (min-aspect-ratio: 5/4) { .sc-in { max-width: none; grid-template: "head list" minmax(0, 1fr) "foot list" auto / minmax(0, 2fr) minmax(0, 3fr); } .sc-foot { gap: 8px; } .sc-foot:has(.sc-more) .sc-start { min-height: 52px; } .sc-more { min-height: 44px; } .sc-ask { padding: 8px 10px; } .sc-ask p { margin-bottom: 6px; font-size: 14px; line-height: 1.3; } }
@media (min-width: 700px) and (min-height: 700px) { .sc-in { padding-top: 40px; padding-bottom: 32px; gap: 20px; } .sc-head h2 { font-size: 32px; } .sc-list li { font-size: 18px; padding: 14px 18px; } .sc-note { font-size: 16px; } .sc-start { min-height: 76px; font-size: 22px; } }
</style>`);
    const min = minutesOf(session), n = session.plays.length;
    document.body.insertAdjacentHTML('beforeend', `<div id="session-cover" role="dialog" aria-modal="true" aria-labelledby="sc-name" tabindex="-1"><div class="sc-in">
  <div class="sc-head"><div><p class="sc-from">${session.ours ? 'Example training from CourtDraw' : 'Your coach sent you this training'}</p><h2 id="sc-name">${e(session.name)}</h2><p class="sc-sum">${n} block${n > 1 ? 's' : ''}${min ? ` · ${min} min` : ''}</p></div>${session.ours ? '<button type="button" class="sc-close sc-print" aria-label="Print or PDF" title="Print or PDF">🖨</button>' : ''}<button type="button" class="sc-close" aria-label="Close and go to the board">✕</button></div>
  <ol class="sc-list" tabindex="0" aria-label="Blocks">${session.plays.map((p, i) => `<li><span class="sc-no">${i + 1}</span><span class="sc-name">${e(blockName(p))}</span><span class="sc-min">${p.duration ? `${p.duration} min` : ''}</span>${blockWords(p) ? `<span class="sc-note">${e(blockWords(p))}</span>` : ''}</li>`).join('')}</ol>
  <div class="sc-foot"><button type="button" class="sc-start">▶ Start session</button>${session.ours ? '<button type="button" class="sc-more sc-change">Change this training</button><div class="sc-ask" role="group" tabindex="-1" hidden></div>' : ''}</div></div></div>`);
    const box = document.getElementById('session-cover');
    if (session.ours) { box.querySelector('.sc-print').onclick = () => exportSessionPDF(session); box.querySelector('.sc-change').onclick = session.change = () => change(session); }
    box.querySelector('.sc-close:not(.sc-print)').onclick = () => {
      const byLink = window.sharedSession;
      leave(session);
      if (byLink && coachSession()?.id === session.id) showToast('You find this session again under Sessions, on this device.', 5000);
    };
    box.querySelector('.sc-start').onclick = () => (window.sessionRun ? sessionRun.start(session, true) : showToast('One moment, still loading.'));
    box.classList.add('open'); setPageColor('#0a1628'); box.focus({ preventScroll: true });
  }
  // One of ours goes on as their own: a copy in the builder. Who has a training keeps it.
  async function change(session) {
    count('example_change', session);
    const box = document.getElementById('session-cover'), b = box.querySelector('.sc-change'); b.disabled = true;
    await planKnown(); b.disabled = false;
    if (!box.classList.contains('open')) return;   // closed since
    const open = () => { leave(session); openSessionBuilder('plan'); }, court = courtOfSession(session);
    const copy = how => sessionBuilder.openWith({ name: session.name, target: session.target, plays: session.plays, sport: court && sessionBuilder.sportOf(court) }, how);
    const got = copy();
    if (got === true) return leave(session);
    if (got === 'saved') return ask('You have your free training. With Pro you keep as many as you like.', [['Open my training', open],
      ['See Pro', () => { box.style.zIndex = 390; openPaywall(SECOND_SESSION, 'session_example'); }]]);   // under the windows of the board
    ask('You have a training that is not finished. If you change this one instead, the other one is gone.', [['Go on with mine', open], ['Change this one', () => { copy({ instead: true }); leave(session); }]]);
    function ask(words, answers) {
      const a = box.querySelector('.sc-ask'); b.hidden = true; a.hidden = false;
      a.innerHTML = `<p>${e(words)}</p><div>${answers.map(([w]) => `<button type="button" class="sc-more">${e(w)}</button>`).join('')}</div>`;
      a.setAttribute('aria-label', words);
      a.querySelectorAll('button').forEach((x, i) => { x.onclick = answers[i][1]; });
      a.focus({ preventScroll: true });
    }
  }
  const count = (button, session) => { try { gtag('event', 'button_use', { button, training: session.ours, event_category: 'engagement' }); } catch {} };
  // To the board, and from a link to the court of its sport: not when there is a drawing, a
  // court of their own or one they asked for.
  function leave(session) {
    const byLink = window.sharedSession, court = courtOfSession(session);
    document.getElementById('session-cover')?.classList.remove('open'); window.sharedSession = null; setPageColor('#1d4ed8');
    try { sessionStorage.removeItem('courtdraw_shared'); } catch {}   // a reload shows the board
    if (session.ours) history.replaceState(history.state, '', adKept(location.pathname));
    if (byLink && court && court !== state.courtId && !state.courtChosen && !state.freeCourt && boardIsUntouched()) switchCourt(court);
  }
  // One of our own, by its name. It is nobody's, so it is not kept as the training of a coach.
  async function ours(name) {
    const res = await fetch('/src/example-trainings.json'), t = res.ok && (await res.json())[name];
    if (!t) throw new Error('ours');
    return { id: `example-${name}`, ts: 0, ours: name, ...t, plays: t.plays.filter(p => p.kind || _libraryPlays().some(l => l.id === p.libraryId)) };
  }
  async function open(hash) {
    const own = /^training=(.+)/.exec(hash);
    try { const s = window.sharedSessionData = own ? await ours(own[1]) : await read(hash); if (window.sharedSession && !own) keepIt(hash, s); cover(s); if (own) count('example_open', s); }
    catch (err) {
      if (own) { window.sharedSession = null; history.replaceState(null, '', adKept(location.pathname)); return showToast('This training did not open. Check your connection and try again.', 6000); }
      window.sharedSession = null; try { sessionStorage.removeItem('courtdraw_shared'); } catch {}
      showTrouble(err?.message === 'old' ? 'This browser is too old for the link of a session. Update it, or open the link on another phone.' : 'This link did not open. Chats sometimes cut long links: ask for it again.', 8000);
    }
  }

  window.sessionShare = { prepare, open, leave };
  if (window.sharedSession) open(window.sharedSession);
})();
