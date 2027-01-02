// Renders a published community play as a standalone SVG, server-side.
// Import with: const { playToSvg, playHasContent } = require('./_play-render');
//
// Why this exists
// ---------------
// The 200-odd plays in the community library were reachable only from inside
// courtdraw-app.html, a single-page app that is noindex, and from /community,
// which fetches them client-side and gives none of them a URL of its own. So
// the largest body of content on the site was one page as far as a search
// engine was concerned, and could never answer the queries the plays actually
// match — "1-3-1 zone defence diagram" rather than "basketball tactics board".
//
// Rendering the diagram here, into the HTML, is what makes a play page worth
// indexing: the SVG is the content, and it has to be in the response rather
// than drawn by script after load.
//
// This is a port of renderTacticThumb/objToLibSvg from courtdraw-app.html. The
// court shapes are not copied — src/court-svgs.js is shared by both.

const COURT_SVGS = require('../../src/court-svgs.js');
const { ballSvg } = require('../../src/ball-svgs.js');

// Defaults from the app's own state.teamColorA / teamColorB. A published play
// does not carry the colours its author was using, so both render in the
// standard blue and red rather than guessing.
const TEAM_A = '#60a5fa';
const TEAM_B = '#dc2626';

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// A number that is safe to put in an SVG attribute. Play geometry comes out of
// Firestore, where it was written from a browser, so it is not to be trusted
// into markup unchecked.
const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

// The same goes for a colour: hex, which is all the app has ever drawn with.
const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null);

// Marker ids must be unique within one document or the arrowheads collide.
// The app used Math.random; a counter is used here so the same play always
// renders byte-identical, which keeps the page cacheable and diffable.
function makeIdGen(prefix) {
  let n = 0;
  return () => `${prefix}${++n}`;
}

function objToSvg(o, nextId) {
  if (!o || typeof o !== 'object') return '';
  const color = hex(o.color) || '#fff';
  const width = num(o.lineWidth, 3);

  if (o.type === 'arrow' || o.type === 'dashed-arrow' || o.type === 'line') {
    let pts = Array.isArray(o.points) ? o.points : null;
    if (!pts || pts.length < 2) {
      if (o.x1 !== undefined) pts = [[o.x1, o.y1], [o.x2, o.y2]];
      else return '';
    }
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${num(p[0])},${num(p[1])}`).join(' ');
    const dash = o.type === 'dashed-arrow' ? ' stroke-dasharray="20,12"' : '';
    if (o.type === 'line') {
      return `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none"${dash} stroke-linecap="round"/>`;
    }
    const id = nextId();
    return `<defs><marker id="${id}" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">`
         + `<path d="M0,0 L0,6 L8,3 z" fill="${color}"/></marker></defs>`
         + `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none"${dash}`
         + ` marker-end="url(#${id})" stroke-linecap="round"/>`;
  }

  if (o.type === 'circle') {
    return `<circle cx="${num(o.cx)}" cy="${num(o.cy)}" r="${num(o.r)}" stroke="${color}"`
         + ` stroke-width="${num(o.lineWidth, 2)}" fill="none"/>`;
  }

  if (o.type === 'rect') {
    // Both shapes exist in stored data: {x,y,w,h} from the library and
    // {x1,y1,x2,y2} from a freshly drawn rectangle.
    const hasXY = o.x !== undefined;
    const x = hasXY ? num(o.x) : Math.min(num(o.x1), num(o.x2));
    const y = hasXY ? num(o.y) : Math.min(num(o.y1), num(o.y2));
    const w = hasXY ? num(o.w) : Math.abs(num(o.x2) - num(o.x1));
    const h = hasXY ? num(o.h) : Math.abs(num(o.y2) - num(o.y1));
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" stroke="${color}"`
         + ` stroke-width="${num(o.lineWidth, 2)}" fill="none"/>`;
  }

  if (o.type === 'arc') {
    let x1, y1, x2, y2, cpx, cpy;
    if (Array.isArray(o.points) && o.points.length >= 3) {
      [x1, y1] = o.points[0];
      [x2, y2] = o.points[o.points.length - 1];
      [cpx, cpy] = o.points[Math.floor(o.points.length / 2)];
    } else {
      x1 = o.x1; y1 = o.y1; x2 = o.x2; y2 = o.y2; cpx = o.cpx; cpy = o.cpy;
    }
    const id = nextId();
    return `<defs><marker id="${id}" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">`
         + `<path d="M0,0 L0,6 L8,3 z" fill="${color}"/></marker></defs>`
         + `<path d="M${num(x1)},${num(y1)} Q${num(cpx)},${num(cpy)} ${num(x2)},${num(y2)}"`
         + ` stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round"`
         + ` marker-end="url(#${id})"/>`;
  }

  if (o.type === 'text') {
    return `<text x="${num(o.nx, num(o.x))}" y="${num(o.ny, num(o.y))}" fill="${color}" font-size="${num(o.fontSize, 20)}"`
         + ` font-family="system-ui" font-weight="700">${esc(o.text)}</text>`;
  }

  return '';   // unknown shape: skip it rather than emit broken markup
}

function tokenToSvg(tk, courtId, turned, size = 1, small = 14) {
  if (!tk || !Array.isArray(tk.pct) || tk.pct.length < 2) return '';
  const cx = num(tk.pct[0]) * 1000;
  const cy = num(tk.pct[1]) * 600;

  // The ball of the sport, as in the app; it never has a label.
  if (tk.team === 'ball') {
    return `<g class="ball" transform="translate(${cx} ${cy})${turned ? ' rotate(-90)' : ''}${size !== 1 ? ` scale(${size})` : ''}">`
         + `${ballSvg(courtId).replace('<svg ', '<svg x="-15" y="-15" width="30" height="30" ')}</g>`;
  }

  const fill = tk.team === 'red' ? TEAM_B : TEAM_A;
  if (turned) {
    // On a phone the board is small: the players are drawn a little larger.
    return `<g class="player" transform="translate(${cx} ${cy}) rotate(-90) scale(${turned})">`
         + `<circle r="22" fill="${fill}" stroke="#fff" stroke-width="4"/>`
         + `<text y="7" text-anchor="middle" fill="#fff" font-size="${String(tk.label || '').length > 2 ? small : 20}"`
         + ` font-weight="700" font-family="system-ui">${esc(tk.label)}</text></g>`;
  }
  if (size !== 1) return `<g transform="translate(${cx} ${cy}) scale(${size})">${tokenToSvg({ ...tk, pct: [0, 0] }, courtId).replace('font-size="18"', String(tk.label || '').length > 2 ? 'font-size="15"' : 'font-size="18"')}</g>`;
  return `<circle cx="${cx}" cy="${cy}" r="22" fill="${fill}" stroke="#fff" stroke-width="4"/>`
       + `<text x="${cx}" y="${cy + 8}" text-anchor="middle" fill="#fff" font-size="18"`
       + ` font-weight="700" font-family="system-ui">${esc(tk.label)}</text>`;
}

// True when there is an actual diagram here rather than an empty court. Used
// to decide whether a play is worth putting in front of a search engine: a
// page showing a bare pitch is the thin content that gets a whole section
// discounted, so those render but are not indexed or listed in the sitemap.
function playHasContent(play) {
  const objects = Array.isArray(play && play.objects) ? play.objects : [];
  const tokens  = Array.isArray(play && play.tokens)  ? play.tokens  : [];
  return objects.length + tokens.length >= 2;
}

const courtOf = (id) => (Object.prototype.hasOwnProperty.call(COURT_SVGS, id) && COURT_SVGS[id]) || COURT_SVGS.whiteboard || '';

// Where the lines of a court are: every shape but the ground around it.
function courtBox(svg) {
  const xs = [], ys = [], add = (x, y) => { xs.push(x); ys.push(y); };
  for (const [tag, name] of svg.matchAll(/<(rect|line|circle|ellipse|path)\b[^>]*>/g)) {
    const n = (k) => Number((tag.match(new RegExp(`\\s${k}="([-\\d.]+)"`)) || [])[1] || 0);
    if (name === 'rect') { if (n('width') < 1000) { add(n('x'), n('y')); add(n('x') + n('width'), n('y') + n('height')); } }
    else if (name === 'line') { add(n('x1'), n('y1')); add(n('x2'), n('y2')); }
    else if (name !== 'path') { const rx = n('rx') || n('r'), ry = n('ry') || n('r'); add(n('cx') - rx, n('cy') - ry); add(n('cx') + rx, n('cy') + ry); }
  }
  return xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 1000, 600];
}

const ROOM = 30, UPRIGHT_PLAYER = 1.35;

// The board as the app shows it on an upright phone: a quarter turn, cut close to
// the court and to everything drawn, with every word standing upright.
// `show` is the part of the court to draw, [x, x] or [x, x, y, y]; `size` how large
// the players are; `order` who is drawn first; `wrap` may put every line and player
// in a group of its own, for the pages where the play moves.
const asIs = (kind, i, svg) => svg;
const inOrder = (tokens, order) => order || tokens.map((_, i) => i);
function roomFor(play, show, size = UPRIGHT_PLAYER) {
  const objects = Array.isArray(play.objects) ? play.objects : [], tokens = Array.isArray(play.tokens) ? play.tokens : [];
  let [x1, y1, x2, y2] = courtBox(courtOf(play.courtId));
  if (show) { x1 = Math.max(x1, show[0] + ROOM); x2 = Math.min(x2, show[1] - ROOM); if (show.length > 2) { y1 = Math.max(y1, show[2] + ROOM); y2 = Math.min(y2, show[3] - ROOM); } }
  const reach = (x, y, left, right = left, up = left, down = left) => { x1 = Math.min(x1, x - up); x2 = Math.max(x2, x + down); y1 = Math.min(y1, y - right); y2 = Math.max(y2, y + left); };
  for (const o of objects.filter(o => o && typeof o === 'object')) {
    if (o.type === 'text') { reach(num(o.nx, num(o.x)), num(o.ny, num(o.y)), 0, String(o.text == null ? '' : o.text).length * num(o.fontSize, 20) * 0.62, num(o.fontSize, 20), 6); continue; }
    if (o.type === 'circle') { reach(num(o.cx), num(o.cy), num(o.r)); continue; }
    for (const p of [...(Array.isArray(o.points) ? o.points : []), [o.x1, o.y1], [o.x2, o.y2], [o.cpx, o.cpy], [o.x, o.y], [num(o.x) + num(o.w), num(o.y) + num(o.h)]])
      if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && (p[0] || p[1])) reach(p[0], p[1], 6);
  }
  for (const t of tokens) if (t && Array.isArray(t.pct)) reach(num(t.pct[0]) * 1000, num(t.pct[1]) * 600, 24 * size - ROOM + 4);
  return [Math.max(-40, x1 - ROOM), Math.max(-40, y1 - ROOM), Math.min(1040, x2 + ROOM), Math.min(640, y2 + ROOM)];
}
// The name of the court stands beside the lines; the page says it already. The same
// for a word outside the lines (service zone, 25m): the close cut would go through it.
const withoutName = (court) => {
  const [x1, y1, x2, y2] = courtBox(court), at = (t, k) => Number((t.match(new RegExp(`\\s${k}="([-\\d.]+)"`)) || [])[1] || 0);
  return court.replace(/<text\b[^>]*>[^<]*<\/text>/g, (t) => (/transform=/.test(t) || (!/font-size="1[23]"/.test(t) && at(t, 'x') >= x1 && at(t, 'x') <= x2 && at(t, 'y') >= y1 && at(t, 'y') <= y2) ? t : ''));
};
const groundOf = (court) => (court.match(/<rect width="1000"[^>]*fill="(#[0-9a-fA-F]{3,8})"/) || [])[1] || '#0b1120';

function uprightSvg(play, { title = '', className = 'upright', show = null, size = UPRIGHT_PLAYER, order = null, wrap = asIs } = {}) {
  const court = courtOf(play.courtId), nextId = makeIdGen('u');
  const objects = Array.isArray(play.objects) ? play.objects : [], tokens = Array.isArray(play.tokens) ? play.tokens : [];
  const [x1, y1, x2, y2] = roomFor(play, show, size);
  // Not the yard numbers, which are painted on the field and turn with it.
  const words = (s) => s.replace(/<text\b(?![^>]*transform=)(?=[^>]*font-size=)[^>]*>/g, (t) => {
    const [x, y] = ['x', 'y'].map(k => (t.match(new RegExp(`\\s${k}="([-\\d.]+)"`)) || [])[1] || 0);
    return t.replace('<text', `<text transform="rotate(-90 ${x} ${y})"`);
  });
  const box = [600 - y2, x1, y2 - y1, x2 - x1].map(v => Number(v.toFixed(1)));
  return `<svg class="${className}" viewBox="${box.join(' ')}" style="background:${groundOf(court)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}">`
       + `<title>${esc(title)}</title><g transform="translate(600 0) rotate(90)">${words(withoutName(court))}${words(objects.map((o, i) => wrap('line', i, objToSvg(o, nextId))).join(''))}`
       + `${inOrder(tokens, order).map(i => wrap('player', i, tokenToSvg(tokens[i], play.courtId, size, 1, order ? 16 : 14))).join('')}</g></svg>`;
}

// The same part of the court, lying as on a tablet or a computer.
function closeSvg(play, { title = '', className = 'lying', show = null, size = 1, order = null, wrap = asIs } = {}) {
  const court = courtOf(play.courtId), nextId = makeIdGen('c'), [x1, y1, x2, y2] = roomFor(play, show);
  return `<svg class="${className}" viewBox="${[x1, y1, x2 - x1, y2 - y1].map(v => Number(v.toFixed(1))).join(' ')}" style="background:${groundOf(court)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}">`
       + `<title>${esc(title)}</title>${withoutName(court)}${play.objects.map((o, i) => wrap('line', i, objToSvg(o, nextId))).join('')}`
       + `${inOrder(play.tokens, order).map(i => wrap('player', i, tokenToSvg(play.tokens[i], play.courtId, 0, size))).join('')}</svg>`;
}

// Both boards for a page; UPRIGHT_CSS shows the one that fits the screen.
const bothSvgs = (play, { title = '' } = {}) => playToSvg(play, { title }).replace('<svg ', '<svg class="lying" ') + uprightSvg(play, { title });
const UPRIGHT_CSS = `.board .upright { display:none; }
  @media (max-width:600px) and (orientation:portrait) {
    .board { padding:0; border:0; background:none; }
    .board .lying { display:none; }
    .board .upright { display:block; width:100%; height:auto; max-height:72vh; }
  }`;

function playToSvg(play, { title = '' } = {}) {
  const courtId = play && play.courtId;
  const courtSvg = courtOf(courtId);
  const nextId = makeIdGen('m');
  const objects = (Array.isArray(play.objects) ? play.objects : [])
    .map(o => objToSvg(o, nextId)).join('');
  const tokens = (Array.isArray(play.tokens) ? play.tokens : [])
    .map(t => tokenToSvg(t, courtId)).join('');
  // role="img" plus a title is what a screen reader and an image crawler read;
  // without it this is a decorative blob to both.
  return `<svg viewBox="0 0 1000 600" xmlns="http://www.w3.org/2000/svg" role="img"`
       + ` aria-label="${esc(title)}" width="100%" height="auto">`
       + `<title>${esc(title)}</title>${courtSvg}${objects}${tokens}</svg>`;
}

module.exports = { courtBox, playToSvg, uprightSvg, closeSvg, tokenToSvg, bothSvgs, UPRIGHT_CSS, playHasContent, esc, COURT_SVGS };
