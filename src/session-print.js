// A training session on paper: one upright page for a normal training, A4 or Letter. Loaded
// with the sessions window (src/sessions.js); exportSessionPDF() in the board calls it.
//
// The pictures are made for a printer: white ground, thin grey lines. One team is a ring,
// the other one is full, and a run is dashed, so it can be read without colours too.
(() => {
  const e = escHtml, INK = '#0a1628';
  // Sizes in mm. HIGH is what Letter, the shorter paper, has between its margins, less what
  // Safari takes for its own; a play needs at least LOW, and more than TALL is a poster.
  const HIGH = 250, HEAD = 21, FOOT = 7, LINE = 8.5, LOW = 35, TALL = 58, CALM = 40;

  // ── The picture ──
  const ns = 'http://www.w3.org/2000/svg', courts = {};
  const clear = c => { const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(c || ''); return m ? Number(m[1]) : 1; };
  const bright = c => /^(white|#fff(fff)?)$/i.test(c || '') || /rgba\(255,\s*255,\s*255/.test(c || '');
  // The court of the board, its colours taken out. Its lines are measured, so it has to be in the page for a moment.
  function courtOf(id) {
    if (courts[id]) return courts[id];
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 1000 600'); svg.style.cssText = 'position:fixed;left:-2000px;top:0;width:1000px;height:600px;visibility:hidden';
    svg.innerHTML = COURTS.find(c => c.id === id)?.svg() || '';
    document.body.append(svg);
    const box = linesOf(svg, id);
    for (const el of svg.querySelectorAll('rect, line, circle, ellipse, path, polygon, polyline, text')) {
      if (el.closest('defs, clipPath')) continue;
      const fill = el.getAttribute('fill'), stroke = el.getAttribute('stroke'), b = el.getBBox();
      if (el.tagName === 'text' ? Number(el.getAttribute('font-size')) < 15 : b.width >= 1000) { el.remove(); continue; }   // the name of the court, and the ground around it
      if (stroke && stroke !== 'none') {
        if (clear(stroke) < 0.1) el.removeAttribute('stroke'); else { el.setAttribute('stroke', clear(stroke) < 0.45 ? '#b6c0cd' : '#7f8da0'); el.setAttribute('stroke-width', Math.max(2.5, Math.min(4, Number(el.getAttribute('stroke-width')) || 2))); }
      }
      if (fill !== 'none' && !['line', 'polyline'].includes(el.tagName)) el.setAttribute('fill', el.tagName === 'text' || (clear(fill) > 0.5 && (bright(fill) ? b.width * b.height < 3000 : b.width * b.height < 300)) ? '#7f8da0' : clear(fill) < 1 ? 'none' : '#fff');
    }
    courts[id] = { box, art: svg.innerHTML };
    svg.remove();
    return courts[id];
  }
  // A colour of the board on white paper: as dark as it has to be.
  function onPaper(color) {
    const hex = safeColor(color, '#ffffff').slice(1), full = hex.length < 6 ? [...hex].map(c => c + c).join('') : hex;
    let rgb = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
    if (Math.min(...rgb) > 200) return INK;
    const light = () => rgb.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    while (light() > 0.13) rgb = rgb.map(v => v * 0.92);
    return `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  }
  // ── The lines ── A pass is a line, a run is dashed, a shot is thick.
  const isBall = o => o?.type === 'arrow', wayOf = o => (o.points?.length > 1 ? o.points : o.x1 !== undefined ? [[o.x1, o.y1], [o.x2, o.y2]] : []);
  // The plays of the library draw a shot green. A coach's own one is a shot when it is thicker than the other ways of the ball.
  const isShot = (o, all) => isBall(o) && (o.color === '#22c55e' || (Number(o.lineWidth) >= 5 && all.some(a => isBall(a) && (Number(a.lineWidth) || 3) < 5)));
  const keyOf = o => JSON.stringify([o.type, o.points, o.x1, o.y1, o.x2, o.y2, o.nx, o.ny, o.text]);
  // Passes and shots in the order of the steps: they stand so in a play. One alone needs no number.
  function numbersOf(steps) {
    const keys = [...new Set(steps.flatMap(s => (s.objects || []).filter(o => isBall(o) && wayOf(o).length)).map(keyOf))];
    return new Map(keys.length > 1 ? keys.map((k, i) => [k, i + 1]) : []);
  }
  // The place of a number: on its line near the start, or close beside it, clear of the players and of the other numbers.
  function onLine(way, r, n, taken) {
    const long = way.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - way[i][0], p[1] - way[i][1]), 0), at = s => { for (let i = 1; i < way.length; i++) { const [a, b] = [way[i - 1], way[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= l || i === way.length - 1) return [a[0] + (b[0] - a[0]) * s / (l || 1), a[1] + (b[1] - a[1]) * s / (l || 1)]; s -= l; } };
    let best = null; const free = p => Math.min(...taken.map(t => Math.hypot(t[0] - p[0], t[1] - p[1]) - t[2] - n), 99);
    for (const beside of [0, n + 4, -n - 4, n + 12, -n - 12]) for (let s = Math.min(n, long / 2); s <= Math.max(long * 0.45, Math.min(n, long / 2)); s += 4) {
      const a = at(Math.max(0, s - 2)), b = at(s + 2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, c = at(s), p = [c[0] - (b[1] - a[1]) / l * beside, c[1] + (b[0] - a[0]) / l * beside], room = free(p);
      if (!best || room > best.room) best = { p, room }; if (room >= 0) return p;
    }
    return best.p;
  }
  const places = tokens => (Array.isArray(tokens) ? tokens : []).filter(t => t && Array.isArray(t.pct) && t.pct.every(Number.isFinite));
  function picture({ courtId, objects, tokens }, number, order = new Map()) {
    const { box, art } = courtOf(courtId), at = places(tokens).map(t => ({ ...t, x: t.pct[0] * 1000, y: t.pct[1] * 600 })), men = at.filter(t => t.team !== 'ball');
    // As large as it can be read, and smaller where two players stand close.
    let near = Infinity; men.forEach((a, i) => { for (const b of men.slice(i + 1)) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); });
    const wide = Math.max(box[2] - box[0], (box[3] - box[1]) * 1.6), r = Math.max(17, Math.min(wide * 0.037, 34, near / 2 - 1));
    const drawn = (objects || []).filter(o => o && typeof o === 'object');
    const lines = drawn.map(o => objToLibSvg({ ...o, color: onPaper(o.color), ...(o.type !== 'text' && { lineWidth: isShot(o, drawn) ? 7.5 : 4.5 }) })).join('');
    const n = r * 0.62, taken = at.map(t => [t.x, t.y, t.team === 'ball' ? r * 0.42 : r]);
    const numbers = drawn.filter(o => isBall(o) && order.has(keyOf(o))).map(o => { const [x, y] = onLine(wayOf(o), r, n, taken).map(v => Math.round(v * 10) / 10); taken.push([x, y, n]); return `<g class="no"><circle cx="${x}" cy="${y}" r="${n}" fill="#fff"/><text x="${x}" y="${y + n * 0.58}" text-anchor="middle" font-size="${n * 1.65}" font-weight="800" fill="${INK}">${order.get(keyOf(o))}</text></g>`; }).join('');
    const team = at.sort((a, b) => (a.team === 'ball') - (b.team === 'ball')).map(t => {
      if (t.team === 'ball') return `<circle cx="${t.x}" cy="${t.y}" r="${r * 0.42}" fill="${INK}" stroke="#fff" stroke-width="3"/>`;
      const full = t.team === 'red', label = String(t.label ?? ''), size = r * (label.length > 2 ? 0.86 : 1.12);
      return `<circle cx="${t.x}" cy="${t.y}" r="${r}" fill="${full ? '#9f1d1d' : '#fff'}" stroke="${full ? '#fff' : '#1e3a8a'}" stroke-width="${full ? 2 : 4.5}"/><text x="${t.x}" y="${t.y + size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="800" fill="${full ? '#fff' : INK}">${e(label)}</text>`;
    }).join('');
    // The court, and whatever stands beside it, but not the empty ground around.
    const all = [[...box, 10], ...thingsIn([{ tokens, objects }]).map(b => [b[0], b[1], b[2], b[3], b[5] ? r + 4 : 8])];
    const [x1, y1] = [0, 1].map(i => Math.min(...all.map(b => b[i] - b[4]))), [x2, y2] = [2, 3].map(i => Math.max(...all.map(b => b[i] + b[4])));
    return `<figure>${number ? `<figcaption>${number}</figcaption>` : ''}<svg xmlns="${ns}" viewBox="${[x1, y1, x2 - x1, y2 - y1].map(v => Math.round(v * 10) / 10).join(' ')}" aria-hidden="true">${art}${lines}${numbers}${team}</svg></figure>`;
  }
  // A play in steps: two of them stand side by side. Of more there is one picture of all: the
  // players where they begin, with the lines of every step.
  function pictures(play) {
    const steps = (play.phases || []).filter(Boolean), order = numbersOf(steps.length ? steps : [play]);
    if (steps.length === 2) return steps.map((s, i) => picture({ courtId: play.courtId, ...s }, `Step ${i + 1}`, order));
    if (steps.length < 2) { const s = steps[0] || play; return [picture({ courtId: play.courtId, objects: s.objects, tokens: s.tokens?.length ? s.tokens : getDefaultTokensForCourt(play.courtId) }, '', order)]; }
    const seen = new Set(), who = t => `${t.team} ${t.label}`, tokens = [...steps[0].tokens || []], objects = [], last = {};
    for (const [i, s] of steps.entries()) {
      for (const o of s.objects || []) { const key = keyOf(o); if (!seen.has(key)) { seen.add(key); objects.push(o); } }
      for (const t of places(s.tokens)) if (i && !tokens.some(o => who(o) === who(t))) tokens.push(t);
    }
    // Who walks without a line gets one.
    const ends = objects.flatMap(o => (o.points?.length ? [o.points.at(-1)] : o.x2 !== undefined ? [[o.x2, o.y2]] : []));
    for (const s of steps) for (const t of places(s.tokens)) {
      const to = [t.pct[0] * 1000, t.pct[1] * 600], from = last[who(t)]; last[who(t)] = to;
      if (from && t.team !== 'ball' && Math.hypot(to[0] - from[0], to[1] - from[1]) > 30 && !ends.some(p => Math.hypot(p[0] - to[0], p[1] - to[1]) < 40)) objects.push({ type: 'dashed-arrow', color: '#64748b', lineWidth: 3, points: [from, to] });
    }
    return [picture({ courtId: play.courtId, objects, tokens }, '', order)];
  }
  // What the lines and the players mean: only what stands on this page.
  const BALL = { tennis: 'Ball', padel: 'Ball', pickleball: 'Ball', badminton: 'Ball', volleyball: 'Ball', beach: 'Ball' }, SHOT = { volleyball: 'Attack', badminton: 'Smash' };
  function legend(plays) {
    const found = { pass: new Set(), run: new Set(), shot: new Set(), ring: new Set(), full: new Set() };
    for (const play of plays) {
      const sport = String(play.courtId).split('_')[0], steps = play.phases?.filter(Boolean).length ? play.phases.filter(Boolean) : [play];
      for (const s of steps) {
        const all = (s.objects || []).filter(o => o && typeof o === 'object');
        for (const o of all) { if (o.type === 'dashed-arrow') found.run.add('Run'); else if (isShot(o, all)) found.shot.add(SHOT[sport] || 'Shot'); else if (isBall(o)) found.pass.add(BALL[sport] || 'Pass'); }
        for (const t of places(s.tokens?.length ? s.tokens : getDefaultTokensForCourt(play.courtId))) if (t.team === 'red') found.full.add('The others'); else if (t.team !== 'ball') found.ring.add('Your team');
      }
      if (steps.length > 2) found.run.add('Run');
    }
    const line = more => `<line x1="2" y1="10" x2="34" y2="10" stroke="${INK}" ${more}/><path d="M33,3 L46,10 L33,17 z" fill="${INK}"/>`;
    const art = { pass: line('stroke-width="3"'), run: line('stroke-width="3" stroke-dasharray="9,6"'), shot: line('stroke-width="7"'), ring: '<circle cx="36" cy="10" r="8" fill="#fff" stroke="#1e3a8a" stroke-width="3"/>', full: '<circle cx="36" cy="10" r="9" fill="#9f1d1d"/>' };
    return Object.keys(found).filter(k => found[k].size).map(k => `<span class="k"><svg viewBox="0 0 48 20" aria-hidden="true">${art[k]}</svg>${[...found[k]].join(' / ')}</span>`).join('');
  }

  // ── The page ──
  // What is said about a play: the note of the coach, else its own words, and of long ones the beginning.
  function words(p, play) {
    if (p.note?.trim()) return p.note.trim();
    const own = String(play?.notes || play?.description || '').replace(/\s+/g, ' ').trim();
    return own.length <= 220 ? own : (/^.{60,219}[.!?](?= )/.exec(own)?.[0] || `${own.slice(0, 200).replace(/\s+\S*$/, '')} …`);
  }
  const dateOf = day => day.toLocaleDateString(/^en\b/.test(navigator.language) ? navigator.language : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  function sheetOf(session) {
    let from = 0, lines = 0, plays = 0; const high = [], drawnPlays = [];
    const blocks = session.plays.map(p => {
      const play = blockPlay(p), name = blockName(p), said = words(p, play), start = from; from += p.duration || 0;
      let drawn = null; if (play) try { drawn = pictures(play); } catch (err) { console.warn('[CourtDraw] print:', play.name, err); }
      const more = drawn ? 0 : 1 + Math.floor((name.length + said.length) / 88) * 0.55; high.push(drawn ? 0 : more * LINE);
      if (drawn) { plays++; drawnPlays.push(play); } else lines += more;
      const time = `<p class="t"><b>${start}′</b>${p.duration ? `<span>${p.duration} min</span>` : ''}</p>`;
      return drawn ? `<li class="play${drawn.length > 1 ? ' two' : ''}">${time}<div class="pics">${drawn.join('')}</div><div class="say"><h2>${e(name)}</h2>${said ? `<p${said.length > 220 ? ' class="long"' : ''}>${e(said)}</p>` : ''}<div class="room" aria-hidden="true">${'<i></i>'.repeat(7)}</div></div></li>`
        : `<li>${time}<p class="say"><strong>${e(name)}</strong>${said ? ` ${e(said)}` : ''}</p></li>`;
    });
    // One page when it can be one; on two pages nothing has to be small.
    const each = plays ? (HIGH - HEAD - FOOT - lines * LINE) / plays : 0;
    const tall = Math.floor(each < LOW ? CALM : Math.min(TALL, each));
    // How much of the last page stays empty. Where a page ends is not known to the millimetre: on
    // more than one page the lines come only when they have room with low and with high blocks.
    const empty = more => { let left = HIGH - HEAD; for (const h of high) { const needs = h || tall + more; if (needs > left && each < LOW) left = HIGH + 8; left -= needs; } return left - FOOT; };
    return { blocks, total: from, high: tall, key: legend(drawnPlays), write: Math.min(empty(0), each < LOW ? empty(4) : HIGH) >= HIGH / 4 };
  }
  window.printSession = session => {
    const win = window.open('', '_blank');   // at the click: a browser stops a window that comes later
    if (!win) return showToast('Allow pop-ups to use Print / PDF');
    const name = session.name || 'Training session', { blocks, total, high, key, write } = sheetOf(session), today = new Date(), two = n => String(n).padStart(2, '0');
    const free = !state.isPro && !state.isClub && !planUnknown();
    win.document.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(name)}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#fff;color:${INK};font:10.5pt/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.bar{display:flex;flex-wrap:wrap;gap:8px;padding:10px 12px;background:#1d4ed8;color:#fff;align-items:center;justify-content:flex-end;position:sticky;top:0;font-size:14px;font-weight:700}
.bar label{display:flex;align-items:center;gap:8px;margin-right:auto}
.bar input,.bar button{min-height:44px;padding:8px 12px;border:1.5px solid #fff;border-radius:8px;font:700 16px system-ui,sans-serif;background:#fff;color:#1d4ed8}
.bar button{cursor:pointer;font-size:15px}
main{width:190mm;max-width:100%;margin:0 auto;padding:6mm 0}
header{border-bottom:.6mm solid ${INK};padding-bottom:2mm}
h1{font-size:18pt;line-height:1.2;overflow-wrap:anywhere} header p{font-size:11.5pt;margin-top:.5mm}
ol{list-style:none}
li{display:grid;grid-template-columns:17mm minmax(0,1fr);gap:0 3mm;padding:1.4mm 0;border-bottom:.25mm solid #94a3b8;break-inside:avoid;page-break-inside:avoid}
.t b{display:block;font-size:14pt;line-height:1.15} .t span{font-size:10pt;white-space:nowrap}
.say{overflow-wrap:anywhere} li>.say{align-self:center} .say p,p.say{white-space:pre-line}
h2{font-size:12pt;line-height:1.25} strong{font-size:12pt;line-height:1;margin-right:1.5mm}
li:not(.play) .t{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 1.5mm}
li:not(.play){grid-template-columns:29mm minmax(0,1fr)}
.play{grid-template-columns:17mm ${Math.round(Math.max(64, Math.min(82, high * 1.6)))}mm minmax(0,1fr);min-height:${high}mm}
.play.two{grid-template-columns:17mm 84mm minmax(0,1fr)}
.play>.say{align-self:stretch;display:flex;flex-direction:column}
.pics{display:flex;gap:2mm;align-items:flex-start;justify-content:center} figure{flex:1;min-width:0;position:relative}
figure svg{display:block;width:100%;max-height:${high - 3.6}mm} .two svg{max-height:${high - 8}mm}
figcaption{font-size:10pt;font-weight:800;line-height:1.1}
.say .long{font-size:9pt}
.room{flex:1 1 0px;min-height:7.5mm;overflow:hidden} .room i{display:block;height:7.5mm;border-bottom:.2mm solid #b6c0cd}
footer{display:flex;flex-wrap:wrap;gap:0 4.5mm;font-size:9pt;line-height:4.5mm;color:#475569;padding-top:1.5mm;break-inside:avoid}
.k{display:inline-flex;align-items:center;gap:1.2mm;white-space:nowrap;color:${INK}} .k svg{width:8.6mm;height:3.6mm} .by{margin-left:auto}
.write{break-inside:avoid;padding-top:3mm} .write p{display:flex;align-items:flex-end;gap:3mm;height:14mm;font-size:12pt;font-weight:700;line-height:1} .write i{flex:1;border-bottom:.2mm solid #7f8da0}
@page{size:portrait;margin:10mm}
@media print{.bar{display:none} main{width:auto;padding:0}}
@media screen and (max-width:760px){
main{padding:14px} li,li:not(.play),.play,.play.two{grid-template-columns:minmax(0,1fr)} .play{min-height:0} .t,li:not(.play) .t{display:flex;align-items:baseline;gap:8px}
figure svg,.two svg{height:auto;max-height:60vh} .write{display:none} .room{display:none}
}
</style></head><body>
<div class="bar"><label>Date <input type="date" value="${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}"></label><button type="button">🖨 Print / Save PDF</button></div>
<main><header><h1>${e(name)}</h1><p><span class="day">${e(dateOf(today))}</span>${total ? ` · ${total} min` : ''}</p></header>
<ol>
${blocks.join('\n')}
</ol>${write ? '\n<div class="write"><p>Who was there<i></i></p><p>Next time<i></i></p></div>' : ''}${key || free ? `\n<footer>${key}${free ? '<span class="by">Made with CourtDraw · courtdraw.app</span>' : ''}</footer>` : ''}</main>
</body></html>`);
    win.document.close();
    const $ = q => win.document.querySelector(q);
    $('.bar button').onclick = () => win.print();
    // The evening before, the day of the training is not today.
    $('.bar input').onchange = ev => { const [y, m, d] = ev.target.value.split('-').map(Number); $('.day').textContent = y ? dateOf(new Date(y, m - 1, d)) : ''; };
    win.focus();
    followLineSoon('after_export');
  };
})();
