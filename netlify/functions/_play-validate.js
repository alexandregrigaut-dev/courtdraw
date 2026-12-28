// Checks a play before it is published to the community library.
// Import with: const { validatePlay } = require('./_play-validate');
//
// Returns { play } with only the fields that are stored, or { error } with a
// sentence the coach can read. Anything the app does not draw is refused.
//
// Only publishing goes through here. Plays that are already published are not
// re-checked: the pages that show them handle whatever they find.

const COURT_SVGS = require('../../src/court-svgs.js');

// The sport is the name of the court without its "(Full)" or "(Singles)". It
// is derived here rather than taken from the request. tests/publish-play.mjs
// compares this list with COURTS in courtdraw-app.html.
const SPORT_BY_COURT = {
  tennis_singles: 'Tennis', tennis_doubles: 'Tennis',
  padel: 'Padel', pickleball: 'Pickleball',
  badminton_singles: 'Badminton', badminton_doubles: 'Badminton',
  squash: 'Squash', table_tennis: 'Table Tennis',
  racquetball: 'Racquetball', beach_tennis: 'Beach Tennis',
  handball: 'Handball', futsal: 'Futsal',
  basketball_full: 'Basketball', basketball_half: 'Basketball',
  volleyball: 'Volleyball', floorball: 'Floorball',
  korfball: 'Korfball', netball: 'Netball',
  futsal_mini: 'Futsal Mini / 5-a-side',
  football_full: 'Football / Soccer', football_half: 'Football / Soccer',
  rugby_union: 'Rugby Union', rugby_league: 'Rugby League',
  field_hockey: 'Field Hockey', gaelic_football: 'Gaelic Football',
  hurling: 'Hurling / Camogie', american_football: 'American Football',
  australian_rules: 'Australian Rules Football',
  ice_hockey: 'Ice Hockey', roller_hockey: 'Roller Hockey',
  beach_volleyball: 'Beach Volleyball', beach_handball: 'Beach Handball',
  beach_soccer: 'Beach Soccer', padbol: 'Padbol',
  indoor_hockey: 'Indoor Hockey', lacrosse: 'Lacrosse',
  water_polo: 'Water Polo', fistball: 'Fistball', whiteboard: 'Whiteboard',
};

const TACTIC_TYPES = ['', 'offensive', 'defensive', 'set_play', 'transition', 'other'];
const AGE_GROUPS   = ['', 'U8-U10', 'U11-U12', 'U13-U14', 'U15-U16', 'U17-U18', 'Adult', 'All Ages'];

const LIMITS = {
  bytes:   250000,  // the whole play; Firestore's own ceiling is 1 MB
  name:    100,
  objects: 500,     // per phase
  tokens:  60,      // per phase, as in the app
  phases:  50,
  points:  2000,    // older freehand arrows kept every point
  text:    30,      // the app's own limit for a label on the court
  label:   4,       // and for a player
  coord:   20000,   // the court is 1000 x 600; dragging can leave it
};

const BODY_FIELDS = ['name', 'courtId', 'sport', 'tacticType', 'ageGroup',
  'objects', 'tokens', 'phases', 'currentPhase', 'authorName'];

// ── Small checks ──────────────────────────────────────────────────────────────

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has      = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const onlyHas  = (o, allowed) => Object.keys(o).every((k) => allowed.includes(k));
const num      = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const coord    = (v) => num(v, -LIMITS.coord, LIMITS.coord);
const size     = (v) => num(v, 0, LIMITS.coord * 2);
const color    = (v) => typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
// Control characters have no business in a name and break the pages it is on.
const text     = (v, min, max) => typeof v === 'string' && v.length >= min && v.length <= max
  && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(v);
const points   = (v, min) => Array.isArray(v) && v.length >= min && v.length <= LIMITS.points
  && v.every((p) => Array.isArray(p) && p.length === 2 && coord(p[0]) && coord(p[1]));

// ── Shapes ────────────────────────────────────────────────────────────────────
// Each type lists the forms it can take: drawn in the app, or from the
// ready-made library, which writes lines as points and boxes as x/y/w/h.

const ENDS = { x1: coord, y1: coord, x2: coord, y2: coord };
const LINE = [{ points: (v) => points(v, 2) }, ENDS];
const SHAPES = {
  'arrow':        LINE,
  'dashed-arrow': LINE,
  'line':         LINE,
  'arc':          [{ ...ENDS, cpx: coord, cpy: coord }, { points: (v) => points(v, 3) }],
  'circle':       [{ cx: coord, cy: coord, r: size }],
  'rect':         [ENDS, { x: coord, y: coord, w: size, h: size }],
  'text':         [{ nx: coord, ny: coord, text: (v) => text(v, 1, LIMITS.text) }],
};

function validObject(o) {
  if (!isObject(o) || typeof o.type !== 'string' || !has(SHAPES, o.type)) return false;
  if (!color(o.color) || !num(o.lineWidth, 0.1, 100)) return false;
  const common = ['type', 'color', 'lineWidth'];
  if (o.type === 'text' && o.fontSize !== undefined) {
    if (!num(o.fontSize, 1, 5000)) return false;
    common.push('fontSize');
  }
  return SHAPES[o.type].some((form) => onlyHas(o, [...common, ...Object.keys(form)])
    && Object.entries(form).every(([k, ok]) => has(o, k) && ok(o[k])));
}

function validToken(t) {
  return isObject(t) && onlyHas(t, ['team', 'label', 'pct'])
    && ['blue', 'red', 'ball'].includes(t.team)
    && (t.label === undefined || text(t.label, 0, LIMITS.label))
    && Array.isArray(t.pct) && t.pct.length === 2 && t.pct.every((v) => num(v, -5, 5));
}

const validBoard = (b) => Array.isArray(b.objects) && b.objects.length <= LIMITS.objects
  && Array.isArray(b.tokens) && b.tokens.length <= LIMITS.tokens
  && b.objects.every(validObject) && b.tokens.every(validToken);

// Who is not on the court stays with the coach: the list of them, and the mark on
// a player the coach added, are left out of what is published.
function onlyWhoIsOn(body) {
  const tokens = (list) => (Array.isArray(list) ? list.map((t) => { if (!isObject(t)) return t; const { own, ...rest } = t; return rest; }) : list);
  const board = (b) => { if (!isObject(b)) return b; const { off, ...rest } = b; return has(rest, 'tokens') ? { ...rest, tokens: tokens(rest.tokens) } : rest; };
  return { ...board(body), ...(Array.isArray(body.phases) && { phases: body.phases.map(board) }) };
}

// ── The play ──────────────────────────────────────────────────────────────────

function validatePlay(body) {
  const bad = (error) => ({ error });
  if (!isObject(body)) return bad('This play could not be read.');
  body = onlyWhoIsOn(body);
  if (!onlyHas(body, BODY_FIELDS)) return bad('This play contains something CourtDraw does not support.');

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!text(name, 1, LIMITS.name)) return bad(`Give the play a name of 1 to ${LIMITS.name} characters.`);

  const courtId = body.courtId;
  if (typeof courtId !== 'string' || !has(COURT_SVGS, courtId) || !has(SPORT_BY_COURT, courtId)) {
    return bad('This court cannot be published.');
  }
  const sport = SPORT_BY_COURT[courtId];
  if (body.sport !== undefined && body.sport !== sport) return bad('The sport does not match the court.');

  const tacticType = body.tacticType === undefined ? '' : body.tacticType;
  if (!TACTIC_TYPES.includes(tacticType)) return bad('Choose a tactic type from the list.');
  const ageGroup = body.ageGroup === undefined ? '' : body.ageGroup;
  if (!AGE_GROUPS.includes(ageGroup)) return bad('Choose an age group from the list.');

  const phases = body.phases === undefined ? [] : body.phases;
  if (!Array.isArray(phases) || phases.length > LIMITS.phases) return bad(`A play can have up to ${LIMITS.phases} phases.`);
  const boards = [{ objects: body.objects, tokens: body.tokens }, ...phases];
  if (!boards.every((b) => isObject(b) && onlyHas(b, ['objects', 'tokens']) && validBoard(b))) {
    return bad('This play contains a drawing or player that cannot be published.');
  }

  const currentPhase = body.currentPhase === undefined ? 0 : body.currentPhase;
  if (!Number.isInteger(currentPhase) || currentPhase < 0 || currentPhase >= Math.max(1, phases.length)) {
    return bad('This play could not be read.');
  }

  const play = { name, courtId, sport, tacticType: tacticType || 'other', ageGroup,
    objects: body.objects, tokens: body.tokens, phases, currentPhase };
  if (Buffer.byteLength(JSON.stringify(play)) > LIMITS.bytes) return bad('This play is too large to publish.');
  return { play };
}

module.exports = { validatePlay, SPORT_BY_COURT, TACTIC_TYPES, AGE_GROUPS, LIMITS };
