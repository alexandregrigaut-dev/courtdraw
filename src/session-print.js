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
  const places = tokens => (Array.isArray(tokens) ? tokens : []).filter(t => t && Array.isArray(t.pct) && t.pct.every(Number.isFinite));
  function picture({ courtId, objects, tokens }, number) {
    const { box, art } = courtOf(courtId), at = places(tokens).map(t => ({ ...t, x: t.pct[0] * 1000, y: t.pct[1] * 600 })), men = at.filter(t => t.team !== 'ball');
    // As large as it can be read, and smaller where two players stand close.
    let near = Infinity; men.forEach((a, i) => { for (const b of men.slice(i + 1)) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); });
    const wide = Math.max(box[2] - box[0], (box[3] - box[1]) * 1.6), r = Math.max(17, Math.min(wide * 0.037, 34, near / 2 - 1));
    const lines = (objects || []).filter(o => o && typeof o === 'object').map(o => objToLibSvg({ ...o, color: onPaper(o.color), ...(o.type !== 'text' && { lineWidth: Math.max(4, Math.min(8, (Number(o.lineWidth) || 3) * 1.2)) }) })).join('');
    const team = at.sort((a, b) => (a.team === 'ball') - (b.team === 'ball')).map(t => {
      if (t.team === 'ball') return `<circle cx="${t.x}" cy="${t.y}" r="${r * 0.42}" fill="${INK}" stroke="#fff" stroke-width="3"/>`;
      const full = t.team === 'red', label = String(t.label ?? ''), size = r * (label.length > 2 ? 0.86 : 1.12);
      return `<circle cx="${t.x}" cy="${t.y}" r="${r}" fill="${full ? '#9f1d1d' : '#fff'}" stroke="${full ? '#fff' : '#1e3a8a'}" stroke-width="${full ? 2 : 4.5}"/><text x="${t.x}" y="${t.y + size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="800" fill="${full ? '#fff' : INK}">${e(label)}</text>`;
    }).join('');
    // The court, and whatever stands beside it, but not the empty ground around.
    const all = [[...box, 10], ...thingsIn([{ tokens, objects }]).map(b => [b[0], b[1], b[2], b[3], b[5] ? r + 4 : 8])];
    const [x1, y1] = [0, 1].map(i => Math.min(...all.map(b => b[i] - b[4]))), [x2, y2] = [2, 3].map(i => Math.max(...all.map(b => b[i] + b[4])));
    return `<figure>${number ? `<figcaption>${number}</figcaption>` : ''}<svg xmlns="${ns}" viewBox="${[x1, y1, x2 - x1, y2 - y1].map(v => Math.round(v * 10) / 10).join(' ')}" aria-hidden="true">${art}${lines}${team}</svg></figure>`;
  }
  // A play in steps: two of them stand side by side. Of more there is one picture of all: the
  // players where they begin, with the lines of every step.
  function pictures(play) {
    const steps = (play.phases || []).filter(Boolean);
    if (steps.length === 2) return steps.map((s, i) => picture({ courtId: play.courtId, ...s }, i + 1));
    if (steps.length < 2) { const s = steps[0] || play; return [picture({ courtId: play.courtId, objects: s.objects, tokens: s.tokens?.length ? s.tokens : getDefaultTokensForCourt(play.courtId) })]; }
    const seen = new Set(), who = t => `${t.team} ${t.label}`, tokens = [...steps[0].tokens || []], objects = [], last = {};
    for (const [i, s] of steps.entries()) {
      for (const o of s.objects || []) { const key = JSON.stringify([o.type, o.points, o.x1, o.y1, o.x2, o.y2, o.nx, o.ny, o.text]); if (!seen.has(key)) { seen.add(key); objects.push(o); } }
      for (const t of places(s.tokens)) if (i && !tokens.some(o => who(o) === who(t))) tokens.push(t);
    }
    // Who walks without a line gets one.
    const ends = objects.flatMap(o => (o.points?.length ? [o.points.at(-1)] : o.x2 !== undefined ? [[o.x2, o.y2]] : []));
    for (const s of steps) for (const t of places(s.tokens)) {
      const to = [t.pct[0] * 1000, t.pct[1] * 600], from = last[who(t)]; last[who(t)] = to;
      if (from && t.team !== 'ball' && Math.hypot(to[0] - from[0], to[1] - from[1]) > 30 && !ends.some(p => Math.hypot(p[0] - to[0], p[1] - to[1]) < 40)) objects.push({ type: 'dashed-arrow', color: '#64748b', lineWidth: 3, points: [from, to] });
    }
    return [picture({ courtId: play.courtId, objects, tokens })];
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
    let from = 0, lines = 0, plays = 0;
    const blocks = session.plays.map(p => {
      const play = blockPlay(p), name = blockName(p), said = words(p, play), start = from; from += p.duration || 0;
      let drawn = null; if (play) try { drawn = pictures(play); } catch (err) { console.warn('[CourtDraw] print:', play.name, err); }
      if (drawn) plays++; else lines += 1 + Math.floor((name.length + said.length) / 88) * 0.55;
      const time = `<p class="t"><b>${start}′</b>${p.duration ? `<span>${p.duration} min</span>` : ''}</p>`;
      return drawn ? `<li class="play${drawn.length > 1 ? ' two' : ''}">${time}<div class="pics">${drawn.join('')}</div><div class="say"><h2>${e(name)}</h2>${said ? `<p${said.length > 220 ? ' class="long"' : ''}>${e(said)}</p>` : ''}<div class="room" aria-hidden="true">${'<i></i>'.repeat(7)}</div></div></li>`
        : `<li>${time}<p class="say"><strong>${e(name)}</strong>${said ? ` ${e(said)}` : ''}</p></li>`;
    });
    // One page when it can be one; on two pages nothing has to be small.
    const each = plays ? (HIGH - HEAD - FOOT - lines * LINE) / plays : 0;
    return { blocks, total: from, high: Math.floor(each < LOW ? CALM : Math.min(TALL, each)) };
  }
  window.printSession = session => {
    const win = window.open('', '_blank');   // at the click: a browser stops a window that comes later
    if (!win) return showToast('Allow pop-ups to use Print / PDF');
    const name = session.name || 'Training session', { blocks, total, high } = sheetOf(session), today = new Date(), two = n => String(n).padStart(2, '0');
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
svg{display:block;width:100%;max-height:${high - 3.6}mm} .two svg{max-height:${high - 8}mm}
figcaption{font-size:10pt;font-weight:800;line-height:1.1}
.say .long{font-size:9pt}
.room{flex:1 1 0px;min-height:7.5mm;overflow:hidden} .room i{display:block;height:7.5mm;border-bottom:.2mm solid #b6c0cd}
footer{font-size:9pt;color:#475569;padding-top:1.5mm;text-align:right}
@page{size:portrait;margin:10mm}
@media print{.bar{display:none} main{width:auto;padding:0}}
@media screen and (max-width:760px){
main{padding:14px} li,li:not(.play),.play,.play.two{grid-template-columns:minmax(0,1fr)} .play{min-height:0} .t,li:not(.play) .t{display:flex;align-items:baseline;gap:8px}
svg,.two svg{height:auto;max-height:60vh} .room{display:none}
}
</style></head><body>
<div class="bar"><label>Date <input type="date" value="${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}"></label><button type="button">🖨 Print / Save PDF</button></div>
<main><header><h1>${e(name)}</h1><p><span class="day">${e(dateOf(today))}</span>${total ? ` · ${total} min` : ''}</p></header>
<ol>
${blocks.join('\n')}
</ol>${free ? '\n<footer>Made with CourtDraw · courtdraw.app</footer>' : ''}</main>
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
