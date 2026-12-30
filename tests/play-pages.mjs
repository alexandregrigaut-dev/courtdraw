// Tests for the per-play pages: /play/:id and /sitemap-plays.xml
//
// These pages exist for one reason: the ~210 community plays were reachable
// only from inside a noindex app and from /community, which loads them all
// client-side and gives none of them a URL. So the largest body of content on
// the site was a single page to a search engine.
//
// That makes the things worth testing unusual. It is not enough that the page
// returns 200 — the diagram has to be IN the response rather than drawn later,
// an id that does not exist has to be a real 404 rather than a friendly empty
// page, and a play with nothing on it must not be offered for indexing. Each
// of those failures is invisible in a browser and fatal to the point.
//
// Run: node tests/play-pages.mjs

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function assertIncludes(h, n, msg) { if (!String(h).includes(n)) throw new Error(`${msg}\n    missing: ${n}`); }

// ── Firestore stub ────────────────────────────────────────────────────────────
let playDocs = {};
let dbReads = 0;   // how many times Firestore was actually consulted

function makePlay(over = {}) {
  return {
    name: '1-3-1 Zone Defence',
    courtId: 'basketball_full',
    sport: 'basketball',
    tacticType: 'defensive',
    ageGroup: 'u16',
    authorName: 'CourtDraw Team',
    saveCount: 37,
    currentPhase: 0,
    objectsJson: JSON.stringify([{ type: 'arrow', points: [[100, 100], [400, 300]], color: '#fff' }]),
    tokensJson:  JSON.stringify([{ pct: [0.3, 0.5], team: 'blue', label: '1' }]),
    phasesJson:  JSON.stringify([]),
    publishedAt: { toDate: () => new Date('2026-09-01T10:00:00Z') },
    ...over,
  };
}

const Module = require('module');
const realLoad = Module._load;
Module._load = function (request) {
  if (request === 'firebase-admin') {
    return {
      apps: [{}],
      initializeApp() {},
      credential: { cert: () => ({}) },
      firestore: () => ({
        collection: () => ({
          doc: (id) => ({
            async get() {
              dbReads++;
              return { exists: !!playDocs[id], id, data: () => playDocs[id] };
            },
          }),
          orderBy: () => ({ limit: () => ({ async get() { return { docs: Object.entries(playDocs).map(([id, d]) => ({ id, data: () => d })) }; } }) }),
          limit: () => ({
            async get() {
              return { docs: Object.entries(playDocs).map(([id, d]) => ({ id, data: () => d })) };
            },
          }),
        }),
      }),
    };
  }
  return realLoad.apply(this, arguments);
};

process.env.PUBLIC_URL = 'https://courtdraw.app';
process.env.FIREBASE_PRIVATE_KEY = 'x';

const playPageModule = require(path.join(ROOT, 'netlify/functions/play-page.js'));
const playPage = playPageModule.handler;
const { playIdFromEvent } = playPageModule;
const { PLAY_PAGES, pageOf } = require(path.join(ROOT, 'scripts/play-pages-data.js'));
const { handler: playSitemap } = require(path.join(ROOT, 'netlify/functions/sitemap-plays.js'));

const { handler: playList } = require(path.join(ROOT, 'netlify/functions/get-community-plays.js'));
const LIBRARY = require(path.join(ROOT, 'tactics-library.js'));

const get = (id) => playPage({ queryStringParameters: { id } });

// ── Tests: the id has to survive the rewrite ─────────────────────────────────
// This is where it broke in production. Every play 404'd while the sitemap,
// reading the same collection with the same credentials, listed all 210 — so
// the id was never reaching the lookup. The tests passed throughout, because
// they handed the handler the one event shape the handler already assumed:
// they verified an assumption against itself.
//
// These drive the shapes Netlify actually produces instead. A rewrite
// preserves the original request path, so /play/<id> is in event.path whether
// or not the query placeholder is substituted.

const REAL_ID = 'E5FkXMW5TkXxv0YqE0nj';      // a user-published play
const SEED_ID = 'my_4-4-2_press';     // a readable one

test('the id is found however the platform passes it through', async () => {
  const shapes = [
    ['query param substituted',  { queryStringParameters: { id: REAL_ID }, path: `/play/${REAL_ID}` }],
    ['query param NOT substituted, path preserved',
                                 { queryStringParameters: {}, path: `/play/${REAL_ID}` }],
    ['queryStringParameters null', { queryStringParameters: null, path: `/play/${REAL_ID}` }],
    ['trailing slash',           { path: `/play/${REAL_ID}/` }],
    ['function path form',       { path: `/.netlify/functions/play-page/${REAL_ID}` }],
    ['rawQuery only',            { rawQuery: `id=${REAL_ID}`, path: '/.netlify/functions/play-page' }],
    ['rawUrl fallback',          { rawUrl: `https://courtdraw.app/play/${REAL_ID}` }],
  ];
  for (const [label, event] of shapes) {
    assert(playIdFromEvent(event) === REAL_ID,
      `${label}: expected ${REAL_ID}, got ${JSON.stringify(playIdFromEvent(event))}`);
  }
});

test('a readable seeded id survives too, underscores and all', async () => {
  // The sitemap lists 206 of these. A pattern that only matched the
  // twenty-character generated form would 404 the bulk of the library.
  assert(playIdFromEvent({ path: `/play/${SEED_ID}` }) === SEED_ID, 'path form');
  assert(playIdFromEvent({ queryStringParameters: { id: SEED_ID } }) === SEED_ID, 'query form');
  assert(/^[A-Za-z0-9_-]{6,64}$/.test(SEED_ID), 'and it must pass validation');
});

test('a real play renders from a path-only event, as Netlify sends it', async () => {
  // The end-to-end version of the above: not just that the id is extracted,
  // but that the page actually comes back with the diagram in it.
  playDocs = { [SEED_ID]: makePlay({ name: '4-4-2 Formation' }) };
  const res = await playPage({ queryStringParameters: {}, path: `/play/${SEED_ID}` });
  assert(res.statusCode === 200, `expected 200 from a path-only event, got ${res.statusCode}`);
  assertIncludes(res.body, '<svg', 'and the diagram must be in it');
  assertIncludes(res.body, '4-4-2 Formation', 'and the name');
});

test('nothing usable anywhere still refuses, without a read', async () => {
  playDocs = {};
  dbReads = 0;
  for (const event of [{}, { path: '/play/' }, { path: '/play' }, { queryStringParameters: {} }]) {
    assert((await playPage(event)).statusCode === 404, `${JSON.stringify(event)} should 404`);
  }
  assert(dbReads === 0, `an unusable id must not reach Firestore, got ${dbReads} reads`);
});

// ── Tests: the page is worth indexing ─────────────────────────────────────────

test('the diagram is in the HTML, not fetched afterwards', async () => {
  // The entire point. A page whose content arrives after a fetch is the
  // weakest case for a crawler, and the diagram IS the content here.
  playDocs = { abc123xyz789: makePlay() };
  const res = await get('abc123xyz789');
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}`);
  assertIncludes(res.body, '<svg', 'the SVG must be in the response');
  assertIncludes(res.body, 'marker-end', 'the arrow should be drawn');
  assertIncludes(res.body, '<circle', 'the player token should be drawn');
  assert(!/fetch\(|XMLHttpRequest/.test(res.body),
    'the page must not depend on a request to render its content');
});

test('the title and description describe the play, not the site', async () => {
  // A page titled "CourtDraw" 210 times over is 210 duplicate titles. These
  // have to carry the play, the sport and the kind of tactic to match the
  // long-tail queries the whole exercise is aimed at.
  playDocs = { abc123xyz789: makePlay() };
  const body = (await get('abc123xyz789')).body;
  const title = (body.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  assertIncludes(title, '1-3-1 Zone Defence', 'the play name belongs in the title');
  assertIncludes(title.toLowerCase(), 'basketball', 'so does the sport');
  assertIncludes(title.toLowerCase(), 'defensive', 'and the kind of tactic');
  assertIncludes(body, '<link rel="canonical" href="https://courtdraw.app/play/abc123xyz789">',
    'it needs a canonical url');
});

test('two plays of the same kind get different descriptions', async () => {
  // The title always carried the play name, so it was unique. The description
  // did not: it was (tacticType x sport x ageGroup) and nothing else, across
  // five tactic types and a library that is 206/210 seeded content. Hundreds
  // of pages shipped a byte-identical <meta description> while the only test
  // here checked the title. Indexability is granted by playHasContent, which
  // asks whether a drawing exists — not whether the page says anything new.
  playDocs = { playaaa11111: makePlay({ name: '1-3-1 Zone Defence' }) };
  const a = (await get('playaaa11111')).body;
  playDocs = { playbbb22222: makePlay({ name: '2-3 Zone Trap' }) };
  const b = (await get('playbbb22222')).body;

  const desc = (html) => (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const da = desc(a), db = desc(b);

  assert(da && db, 'both pages need a description');
  assert(da !== db,
    `same sport and tactic produced an identical description:\n      ${da}`);
  assertIncludes(da, '1-3-1 Zone Defence', 'the play name belongs in the description');
  assertIncludes(db, '2-3 Zone Trap', 'the play name belongs in the description');
});

test('an empty board is served but never offered for indexing', async () => {
  // A wall of near-identical thin pages is how a whole section gets
  // discounted. These stay reachable — someone may hold the link — but they
  // are kept out of the index and out of the sitemap.
  playDocs = { emptyplay123: makePlay({ objectsJson: '[]', tokensJson: '[]' }) };
  const res = await get('emptyplay123');
  assert(res.statusCode === 200, 'it should still be reachable');
  assertIncludes(res.body, 'name="robots" content="noindex"', 'but must not be indexed');

  playDocs = { realplay12345: makePlay() };
  assert(!(await get('realplay12345')).body.includes('content="noindex"'),
    'a real play must NOT be noindexed');
});

test('an id that does not exist is a hard 404', async () => {
  // A friendly 200 for a missing play is a soft 404, and a crawler will index
  // it and then distrust the rest.
  playDocs = {};
  const res = await get('doesnotexist1');
  assert(res.statusCode === 404, `expected 404, got ${res.statusCode}`);
  assertIncludes(res.body, 'noindex', 'and it must not invite indexing');
});

test('a malformed id is refused without touching the database', async () => {
  // Refusing these only because the lookup misses would still be a 404, so
  // the status code alone proves nothing. What matters is that a probe costs
  // no read: these pages are public and a crawler or a scanner will try.
  playDocs = {};
  dbReads = 0;
  for (const bad of ['', '..', 'a', '<script>', 'x'.repeat(200), '../../etc/passwd', 'id with spaces']) {
    assert((await playPage({ queryStringParameters: { id: bad } })).statusCode === 404,
      `${JSON.stringify(bad)} should be refused`);
  }
  assert(dbReads === 0, `a malformed id must never reach Firestore, got ${dbReads} reads`);

  // ...and a well-formed one still does, or the guard is simply blocking all.
  playDocs = { abc123xyz789: makePlay() };
  dbReads = 0;
  await get('abc123xyz789');
  assert(dbReads === 1, `a valid id should be looked up exactly once, got ${dbReads}`);
});

test('play content cannot break out of the markup', async () => {
  // Names and geometry come from a browser via Firestore, so they are not to
  // be trusted into HTML unchecked.
  playDocs = {
    xssplay12345: makePlay({
      name: '<script>alert(1)</script>',
      authorName: '"><img src=x onerror=alert(1)>',
      objectsJson: JSON.stringify([{ type: 'circle', cx: 10, cy: 10, r: 5, color: '"><script>bad()</script>' }]),
    }),
  };
  const body = (await get('xssplay12345')).body;
  // Checked as raw tags rather than by substring: an escaped payload still
  // contains the words, as visible text, and that is the correct outcome
  // rather than a leak — &lt;img src=x onerror=alert(1)&gt; is a safe string.
  assert(!body.includes('<script>alert(1)</script>'), 'the name must not become a tag');
  assert(!body.includes('<img '), 'the author must not become a tag');
  assert(!body.includes('<script>bad()</script>'), 'a colour must not become a tag');
  assert(body.includes('&lt;img src=x onerror=alert(1)&gt;'),
    'it should still be shown, escaped, rather than silently dropped');
});

test('the CTA hands the play to the app through the path the app expects', async () => {
  // /community has always queued a play in sessionStorage and sent the user
  // to /app?loadplay=1. This page reuses that rather than inventing a second
  // mechanism the app does not implement.
  playDocs = { abc123xyz789: makePlay() };
  const body = (await get('abc123xyz789')).body;
  assertIncludes(body, 'href="/app?loadplay=1"', 'the link must reach the app');
  assertIncludes(body, 'courtdraw_queued_play', 'and queue the play under the key the app reads');
  assert(!body.includes('?play='), 'it must not use a parameter the app does not handle');
});

test('the play is queued before the link it belongs to exists', async () => {
  // It used to be queued by a click handler in a script at the end of the
  // body: a click landing before that parsed navigated to the app with
  // nothing queued and opened an empty board. Ordering in the document is
  // what removes the race, so ordering is what is asserted.
  playDocs = { abc123xyz789: makePlay() };
  const body = (await get('abc123xyz789')).body;
  const queuedAt = body.indexOf('courtdraw_queued_play');
  const linkAt   = body.indexOf('href="/app?loadplay=1"');
  assert(queuedAt !== -1 && linkAt !== -1, 'both must be present');
  assert(queuedAt < linkAt,
    `the queue must come first in the document (queue at ${queuedAt}, link at ${linkAt})`);
});

test('the CTA is a plain link with nothing attached to it', async () => {
  // Two separate browser checks reported the first click doing nothing. The
  // markup is an ordinary anchor, so nothing in it can block navigation —
  // but a listener on the one button that matters is a dependency it does
  // not need, and removing it removes the only candidate explanation.
  playDocs = { abc123xyz789: makePlay() };
  const body = (await get('abc123xyz789')).body;
  assert(!/addEventListener/.test(body), 'no listener should be wired to the CTA');
  assert(!/onclick=/i.test(body), 'and no inline handler either');
  assert(!/id="open-play"/.test(body), 'the element needs no id now that nothing targets it');
});

test('every inline script on the page is valid JavaScript', async () => {
  // The play name and its geometry are interpolated into a script block. A
  // quote or a line separator in the wrong place makes the whole block a
  // syntax error, which fails silently: the page renders, and only the thing
  // the script was for stops working. Parsed rather than eyeballed.
  playDocs = {
    trickyplay123: makePlay({
      name: `O'Sullivan's "4-4-2" \u2028 — pressing`,
      authorName: "Coach O'Brien",
      objectsJson: JSON.stringify([
        { type: 'arrow', points: [[100, 100], [400, 300]], color: '#fff' },
        { type: 'text', x: 50, y: 60, text: 'don\'t drop deep' },
      ]),
    }),
  };
  const body = (await get('trickyplay123')).body;
  let found = 0;
  for (const m of body.matchAll(/<script(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
    found++;
    try { new Function(m[1]); }
    catch (e) { assert(false, `inline script ${found} is a syntax error: ${e.message}`); }
  }
  assert(found >= 1, 'there should be an inline script to check');

  // And the JSON-LD must still be parseable JSON, for the same reason.
  const ld = body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert(ld, 'the JSON-LD block should be present');
  try { JSON.parse(ld[1].replace(/\\u003c/g, '<')); }
  catch (e) { assert(false, `JSON-LD is not valid JSON: ${e.message}`); }
});

test('nothing a user typed can close a script block early', async () => {
  // Two blocks on this page are scripts: the JSON-LD and the CTA's queue.
  // Neither JSON.stringify nor HTML escaping protects a </script> sequence
  // inside them, and both carry the play's name. Counted rather than pattern
  // matched, so a third block added later is covered too.
  playDocs = { breakout12345: makePlay({ name: '</script><script>alert(1)</script>' }) };
  const body = (await get('breakout12345')).body;
  const opens  = (body.match(/<script\b/g)  || []).length;
  const closes = (body.match(/<\/script>/g) || []).length;
  assert(opens === closes, `unbalanced script tags: ${opens} open, ${closes} close`);
  assert(opens === 2, `expected exactly the two intended blocks, found ${opens}`);
  assert(!body.includes('<script>alert(1)</script>'), 'and nothing executable got through');
});

// ── Tests: the plays of the library, and those it had before ─────────────────

test('a play of the library has a page of its own, from the file and not from the database', async () => {
  // The database still holds an older play under this id.
  playDocs = { football_high_press: makePlay({ name: 'The old one' }) };
  dbReads = 0;
  for (const p of LIBRARY.filter(p => !pageOf(p.id))) {
    const res = await get(p.id);
    assert(res.statusCode === 200, `${p.id}: ${res.statusCode}`);
    assertIncludes(res.body, `<h1>${p.name}</h1>`, `${p.id}: its name`);
    assertIncludes(res.body, p.description.replace(/'/g, '&#39;'), `${p.id}: its description`);
    assertIncludes(res.body, `href="/app?play=${p.id}"`, `${p.id}: the link that opens it`);
    assertIncludes(res.body, `<link rel="canonical" href="https://courtdraw.app/play/${p.id}">`, `${p.id}: its address`);
    assert(!/noindex|The old one|Shared by/.test(res.body), `${p.id}: hidden, or the old play`);
    assert((res.body.match(/marker-end/g) || []).length === 2 * p.objects.length, `${p.id}: arrows`);
  }
  assert(dbReads === 0, `${dbReads} reads`);
});

test('a play with a page under /plays/ has only that one', async () => {
  assert(PLAY_PAGES.length >= 10, 'no such plays');
  for (const { id } of PLAY_PAGES) {
    const res = await get(id);
    assert(res.statusCode === 301 && res.headers.Location === pageOf(id) && fs.existsSync(path.join(ROOT, pageOf(id), 'index.html')), `${id}: ${res.statusCode} ${(res.headers || {}).Location}`);
  }
});

test('an old address goes to the new play with the same idea, or to the library', async () => {
  playDocs = { tennis_net_approach: makePlay(), padel_rulo: makePlay() };
  for (const [id, to] of [['tennis_net_approach', '/play/tennis_approach_volley'], ['padel_rulo', '/community']]) {
    const res = await get(id);
    assert(res.statusCode === 301 && res.headers.Location === to, `${id}: ${res.statusCode} ${(res.headers || {}).Location}`);
  }
});

test('the list and the sitemap have the plays of coaches, and none of the old ones', async () => {
  playDocs = { padel_rulo: makePlay(), football_high_press: makePlay({ name: 'The old one' }), coachplay1234: makePlay({ name: 'Mine', authorName: 'anna' }) };
  const list = JSON.parse((await playList({ httpMethod: 'GET' })).body);
  assert(list.plays.map(p => p.id).join() === 'coachplay1234' && list.total === 1, list.plays.map(p => p.id).join());
  const urls = [...(await playSitemap()).body.matchAll(/<loc>.*\/play\/(.*?)<\/loc>/g)].map(m => m[1]);
  assert(urls.length === require(path.join(ROOT, 'tactics-library.js')).length + 1 - PLAY_PAGES.length && new Set(urls).size === urls.length && !urls.includes('padel_rulo'), `${urls.length} addresses`);
  assert(LIBRARY.every(p => urls.includes(p.id) === !pageOf(p.id)) && urls.includes('coachplay1234'), 'one is missing');
});

test('a database that does not answer hides no play of the library', async () => {
  const saved = playDocs;
  playDocs = new Proxy({}, { ownKeys() { throw new Error('simulated outage'); } });
  const { body } = await playSitemap();
  assert(LIBRARY.every(p => body.includes(`/play/${p.id}<`) === !pageOf(p.id)), 'one is missing');
  playDocs = saved;
});

// ── Tests: the sitemap ────────────────────────────────────────────────────────

test('the sitemap lists real plays and omits empty ones', async () => {
  playDocs = {
    goodplay11111: makePlay(),
    goodplay22222: makePlay({ name: 'Press Break' }),
    emptyplay3333: makePlay({ objectsJson: '[]', tokensJson: '[]' }),
  };
  const res = await playSitemap();
  assert(res.statusCode === 200, `expected 200, got ${res.statusCode}`);
  assertIncludes(res.body, 'https://courtdraw.app/play/goodplay11111', 'a real play belongs here');
  assertIncludes(res.body, 'https://courtdraw.app/play/goodplay22222', 'so does the second');
  assert(!res.body.includes('emptyplay3333'),
    'an empty board must not be offered — it is noindex, so listing it contradicts the page');
  assertIncludes(res.body, '<lastmod>2026-09-01</lastmod>', 'a publish date should travel');
});

test('the sitemap stays valid when Firestore is unavailable', async () => {
  // A 500 here reads to a crawler as a problem with the site, and it may drop
  // urls it already holds. An empty but well-formed sitemap says "nothing new".
  const saved = playDocs;
  playDocs = new Proxy({}, { ownKeys() { throw new Error('simulated outage'); } });
  const res = await playSitemap();
  assert(res.statusCode === 200, `expected 200 even on failure, got ${res.statusCode}`);
  assertIncludes(res.body, '<urlset', 'and still be a valid sitemap');
  playDocs = saved;
});

// ── Tests: the plumbing that makes any of it reachable ────────────────────────

test('the routes and the second sitemap are declared', async () => {
  const fs = await import('node:fs');
  const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  assertIncludes(toml, 'from = "/play/:id"', 'the play route must exist');
  assertIncludes(toml, 'to   = "/.netlify/functions/play-page?id=:id"', 'and point at the function');
  assertIncludes(toml, 'from = "/sitemap-plays.xml"', 'the sitemap route must exist');

  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  assertIncludes(robots, 'Sitemap: https://courtdraw.app/sitemap-plays.xml',
    'the plays sitemap has to be declared or nothing will fetch it');
  assert(!/Disallow: \/play/.test(robots), 'the play pages must not be blocked');
});

test('the community page links to the play pages with a real anchor', async () => {
  // Cards are divs with click handlers. A handler is not a link: nothing
  // crawls it, and middle-click does nothing. The title is now an <a>.
  const fs = await import('node:fs');
  const html = fs.readFileSync(path.join(ROOT, 'community.html'), 'utf8');
  assertIncludes(html, 'href="/play/${encodeURIComponent(play.id)}"',
    'each card needs a real href to its play page');
  assertIncludes(html, "closest('.play-card-link')",
    'and the card-wide handler must let that link through');
});

test('the shared court shapes still load in both worlds', async () => {
  // src/court-svgs.js is read by community.html off window and by the
  // renderer as a module. Breaking either half silently empties every court.
  const courts = require(path.join(ROOT, 'src/court-svgs.js'));
  assert(Object.keys(courts).length > 30, `expected the full court set, got ${Object.keys(courts).length}`);
  const fs = await import('node:fs');
  const src = fs.readFileSync(path.join(ROOT, 'src/court-svgs.js'), 'utf8');
  assertIncludes(src, "typeof window !== 'undefined'", 'the browser assignment must survive');
  assertIncludes(src, 'module.exports', 'and so must the module export');
});

// ── Tests: the ball is not a player ───────────────────────────────────────────
//
// The ball travels in the payload as a token like any other, distinguished
// only by team: 'ball' and an empty label. tokenToSvg had no branch for it,
// so it fell through to the team colours and came out as an unlabelled
// team-A circle. On a tactics diagram that is not merely ugly: it reads as
// an extra player standing on the pitch, and it did so on every /play/ page
// and every share page, which are the indexed, public surfaces.

test('a ball does not render in a team colour', async () => {
  const { playToSvg } = require(path.join(ROOT, 'netlify/functions/_play-render.js'));
  const svg = playToSvg({
    courtId: 'basketball_full',
    tokens: [{ team: 'ball', label: '', pct: [0.5, 0.5] }],
    objects: [],
  });
  // TEAM_A is what it used to borrow. Matching on the shared blue would be
  // brittle, so assert on the ball of the sport being present and the
  // player radius being absent for this single token.
  assertIncludes(svg, 'class="ball"', 'the ball is not the ball of the sport');
  assert(!/r="22"/.test(svg), 'the ball is still drawn at the player radius');
});

// The court art carries its own <text> (a "BASKETBALL" watermark) and its own
// circles, so asserting against the whole document counts the chrome as if it
// were tokens. Rendering the same court with no tokens and subtracting gives
// just the markup the tokens contributed.
function tokenMarkup(tokens) {
  const { playToSvg } = require(path.join(ROOT, 'netlify/functions/_play-render.js'));
  const opts = { courtId: 'basketball_full', objects: [] };
  const bare = playToSvg({ ...opts, tokens: [] });
  const full = playToSvg({ ...opts, tokens });
  const court = bare.slice(0, bare.lastIndexOf('</svg>'));
  assert(full.startsWith(court), 'the court markup is not a stable prefix; this helper needs rethinking');
  return full.slice(court.length, full.lastIndexOf('</svg>'));
}

test('the token-markup helper really does strip the court', async () => {
  // If this ever returns the whole document, every test below it goes quiet.
  assert(tokenMarkup([]) === '', `expected no markup for no tokens, got: ${tokenMarkup([])}`);
  assert(!tokenMarkup([{ team: 'blue', label: 'PG', pct: [0.2, 0.3] }]).includes('BASKETBALL'),
    'the court watermark leaked into the token markup');
});

test('a ball carries no label text of its own', async () => {
  const markup = tokenMarkup([{ team: 'ball', label: '', pct: [0.5, 0.5] }]);
  assert(!/<text/.test(markup), `a ball should have no label element: ${markup}`);
});

test('players are still drawn as players', async () => {
  // Guards the obvious over-correction: a branch that swallowed every token.
  const { playToSvg } = require(path.join(ROOT, 'netlify/functions/_play-render.js'));
  const svg = playToSvg({
    courtId: 'basketball_full',
    tokens: [
      { team: 'blue', label: 'PG', pct: [0.2, 0.3] },
      { team: 'red',  label: 'C',  pct: [0.8, 0.7] },
    ],
    objects: [],
  });
  assertIncludes(svg, 'r="22"', 'players lost their radius');
  assertIncludes(svg, '>PG<', 'a player label went missing');
  assertIncludes(svg, '>C<', 'a player label went missing');
  assert(!svg.includes('class="ball"'), 'a player was drawn with the ball fill');
});

test('a ball and players coexist on one board', async () => {
  const markup = tokenMarkup([
    { team: 'blue', label: 'PG', pct: [0.2, 0.3] },
    { team: 'ball', label: '',   pct: [0.5, 0.5] },
    { team: 'red',  label: 'C',  pct: [0.8, 0.7] },
  ]);
  assertIncludes(markup, 'class="ball"', 'the ball vanished when players were present');
  assertIncludes(markup, 'r="22"', 'the players vanished when a ball was present');
  const labels = (markup.match(/<text/g) || []).length;
  assert(labels === 2, `expected 2 labels for 2 players, got ${labels}`);
  const balls = (markup.match(/class="ball"/g) || []).length;
  assert(balls === 1, `expected exactly 1 ball, got ${balls}`);
});

// ── Claims ────────────────────────────────────────────────────────────────────

test('no page or email carries a quote, rating or user count we cannot prove', async () => {
  const { execFileSync } = require('child_process');
  const fs = require('fs');
  const files = execFileSync('git', ['ls-files', '*.html', 'llms.txt', 'manifest.json',
    'netlify/functions/send-email.js', 'scripts/generate-seo-pages.*'], { cwd: ROOT, encoding: 'utf8' })
    .trim().split('\n');
  assert(files.length > 50, `expected every page, got ${files.length} files`);
  const banned = /coaches worldwide|what coaches say|used by[^.]{0,30}\d+\+? ?(<\/strong>)? ?coaches|\d{2,}\+ (coaches|clubs|countries|users|teams)|aggregateRating|ratingValue|reviewCount|growing (daily|every day)|class="testi/i;
  const hits = files.flatMap(f => {
    const m = fs.readFileSync(path.join(ROOT, f), 'utf8').match(banned);
    return m ? [`${f}: ${m[0]}`] : [];
  });
  assert(!hits.length, hits.join('\n      '));
});

// ── Runner ────────────────────────────────────────────────────────────────────
let passed = 0; const failures = [];
for (const t of tests) {
  try { await t.fn(); console.log(`  ✓ ${t.name}`); passed++; }
  catch (e) { console.log(`  ✗ ${t.name}\n      ${e.message}`); failures.push(t.name); }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(failures.length ? 1 : 0);
