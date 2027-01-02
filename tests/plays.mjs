// The pages of single plays, /plays/<sport>/<play>/, and their list, /plays/:
// what stands on them, the play that moves, the links, and the way into the board.
//
// Run: node tests/plays.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.js', '/opt/node22/lib/node_modules/playwright/index.js']) {
    try { return require(id); } catch { /* try next */ }
  }
  throw new Error('Playwright not found. Install it:  npm i -g playwright');
}
const pw = loadPlaywright();
const ROOT = process.env.ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [], test = (name, fn) => tests.push({ name, fn });
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), there = f => fs.existsSync(path.join(ROOT, f));
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const { pageOf, HANDS_OFF, SPORTS } = require(path.join(ROOT, 'scripts/play-pages-data.js')), LIBRARY = require(path.join(ROOT, 'tactics-library.js')), byId = id => LIBRARY.find(p => p.id === id);
// ALL: every page. PAGES: those with a play that moves. What the three pages of the rotations have on top is in rotation.mjs.
const { AD } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '../scripts/ad-pages.mjs')));
const load = async () => ({ ALL: require(path.join(ROOT, 'scripts/play-pages-data.js')).PLAY_PAGES, ...await import(path.join(ROOT, 'scripts/play-pages.mjs')) });
const { ALL, relatedOf, movesOf, looksOf } = await load().catch(e => ({ ALL: [], movesOf: () => { throw e; }, why: e }));
const PAGES = ALL.filter(p => p.beats), PLAYS_OF = p => ALL.filter(x => x.sport === p.sport), ON_TOP = PAGES.filter(p => !p.rotation), byPage = id => ALL.find(p => p.id === id);
// Two in every sport move on their page, the others in the app (two-free-plays.mjs, watch-window.mjs).
const { FREE_MOVES } = require(path.join(ROOT, 'scripts/play-pages-data.js')), MOVING = PAGES.filter(p => FREE_MOVES.includes(p.id));
const SITE = 'https://courtdraw.app', address = p => `/plays/${p.sport}/${p.slug}/`, file = p => `plays/${p.sport}/${p.slug}/index.html`;
const words = html => html.replace(/<(style|script|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const mainOf = html => html.match(/<main>[\s\S]*<\/main>/)[0];
const all = (html, re) => [...html.matchAll(re)].map(m => m[1]);

const WANT = ['fieldhockey_penalty_corner', 'icehockey_umbrella', 'basketball_23_zone', 'basketball_pick_and_roll', 'basketball_horns', 'basketball_baseline_box',
  'amfootball_double_slants', 'rugby_line_speed', 'football_corner_near_post', 'tennis_doubles_poach',
  'volleyball_w_receive', 'volleyball_double_block', 'futsal_pivot_lay_off', 'futsal_corner_edge', 'amfootball_cover_2', 'icehockey_212_forecheck', 'pickleball_third_shot_drop', 'football_overlap_left', 'handball_60_defence', 'padel_bandeja',
  'amfootball_screen_pass', 'pickleball_stacking', 'basketball_triangle', 'icehockey_131_power_play', 'icehockey_122_trap', 'volleyball_51_rotation',
  'football_give_and_go', 'football_build_up', 'football_counter_3v2', 'football_high_press', 'futsal_give_and_go_line', 'futsal_press_first_pass', 'basketball_give_and_go', 'basketball_pass_and_cut',
  'tennis_serve_wide', 'tennis_cross_then_line', 'tennis_approach_volley', 'padel_lob_take_net', 'padel_serve_net', 'padel_back_glass', 'pickleball_dink_rally', 'pickleball_return_and_run', 'pickleball_middle_poach',
  'volleyball_pass_set_hit', 'volleyball_quick_middle', 'amfootball_inside_run',
  'amfootball_flood_right', 'badminton_clear_drop', 'badminton_smash_net', 'badminton_doubles_attack', 'badminton_doubles_defence', 'netball_centre_pass', 'netball_circle_feed', 'netball_goal_line_throw_in', 'netball_defend_centre_pass',
  'rugby_draw_and_pass', 'rugby_hands_wide', 'rugby_lineout_off_top', 'fieldhockey_give_and_go', 'fieldhockey_switch_back', 'fieldhockey_sideline_press', 'handball_fast_break', 'handball_parallel_attack', 'handball_pivot_screen', 'icehockey_breakout', 'icehockey_2_on_1',
  'basketball_flex', 'basketball_spain', 'basketball_backdoor', 'basketball_beat_zone', 'basketball_press_break', 'football_third_man', 'football_cut_back',
  'football_short_corner', 'football_442_shift', 'football_rondo_4v2', 'tennis_i_formation', 'volleyball_62_rotation', 'volleyball_42_rotation', 'volleyball_free_ball', 'tennis_inside_out', 'tennis_serve_volley', 'padel_chiquita', 'padel_australian', 'pickleball_shake_bake', 'pickleball_erne',
  'handball_cross', 'lacrosse_slide', 'lacrosse_clear', 'netball_zone', 'icehockey_box_kill', 'icehockey_left_wing_lock',
  'volleyball_pipe', 'lacrosse_give_and_go', 'lacrosse_4v3',
  'basketball_3_on_2', 'basketball_sideline_line', 'basketball_screen_away', 'football_throw_in', 'football_wide_free_kick', 'football_switch_play',
  'futsal_31_rotation', 'futsal_22_formation', 'futsal_kick_in', 'futsal_diamond', 'amfootball_curl_flat',
  'basketball_4out_1in', 'amfootball_mesh', 'basketball_131_zone', 'icehockey_dzone', 'football_4231', 'amfootball_cover_3', 'football_y_drill', 'amfootball_flag_trips',
  'icehockey_oz_faceoff', 'football_7v7_231', 'amfootball_jet_sweep', 'lacrosse_man_up_wheel', 'basketball_youth_box', 'volleyball_rotation_defense', 'rugby_switch', 'basketball_221_press',
  'football_433', 'badminton_six_corners', 'fieldhockey_pc_defence', 'volleyball_slide', 'lacrosse_231', 'fieldhockey_433', 'badminton_pair_rotation', 'rugby_loop'];

// ── What is written ──
test('the pages are about plays of the library, each once', () => {
  const gone = WANT.filter(id => !ALL.some(p => p.id === id)); assert(!gone.length && new Set(ALL.map(p => p.id)).size === ALL.length, gone.join());   // those of before stay, new ones come
  assert(ALL.every(p => byId(p.id)), 'a play that is not in the library');
  assert(new Set(ALL.map(address)).size === ALL.length && ALL.every(p => /^[a-z0-9-]+$/.test(p.slug)), 'addresses');
});
test('every arrow of the play has its sentence, and no sentence is without a movement', () => {
  for (const p of PAGES) {
    const said = p.beats.flatMap(b => b.steps).flatMap(s => { assert(s.do.length && /^[A-Z0-9].*\.$/.test(s.say), `${p.id}: ${JSON.stringify(s)}`); return s.do.map(String); }), arrows = byId(p.id).objects;
    for (let i = 0; i < arrows.length; i++) {
      const times = said.filter(k => parseInt(k, 10) === i).sort().join();
      assert(times === `${i}` || (times === `${i}a,${i}b` && arrows[i].points.length > 2), `${p.id}: arrow ${i} is said "${times}"`);
    }
    assert(said.every(k => arrows[parseInt(k, 10)]), `${p.id}: a movement that is not drawn`);
  }
});
test('every page has its parts, and the lengths search engines show', () => {
  const seen = new Set();
  for (const p of ALL) {
    assert(p.points.length >= 3 && p.points.length <= 4 && p.mistakes.length === 2 && p.mistakes.every(m => m.wrong && m.fix) && p.easier && p.harder && p.when && p.key, `${p.id}: a part is missing`);
    const others = PLAYS_OF(p).length - 1; assert(p.related.length === Math.min(3, others) && new Set(p.related).size === p.related.length && p.related.every(id => byId(id) && id !== p.id && byId(id).sport === byId(p.id).sport), `${p.id}: related`);
    const html = read(file(p)), title = words(html.match(/<title>([^<]*)/)[1]).trim(), about = words(html.match(/name="description" content="([^"]*)"/)[1]).trim();
    assert(title.length < 60 && about.length < 155 && about.length > 70, `${p.id}: ${title.length} and ${about.length}`);
    for (const s of [title, about]) { assert(!seen.has(s), `twice: ${s}`); seen.add(s); }
    // The pages of the sports have these words for themselves.
    assert(!/tactics board|play ?board/i.test(`${title} ${about} ${html.match(/<h1[^>]*>([^<]*)/)[1]}`), `${p.id}: the words of the page of the sport`);
    assert([p.when, ...p.points, p.easier, p.harder, ...p.mistakes.flatMap(m => [m.wrong, m.fix]), ...(p.beats || []).flatMap(b => b.steps.map(s => s.say))].every(s => words(html).includes(s)), `${p.id}: a text is not on the page`);
  }
});
// Pages that say the same in the same words are of no use to anybody. The line that says who stands still is a legend.
const textsOf = p => [p.when, p.key, p.letters || '', ...(p.rule || []), ...p.points, p.easier, p.harder, ...p.mistakes.flatMap(m => [m.wrong, m.fix]), ...(p.beats || []).flatMap(b => b.steps.map(s => s.say))].flatMap(t => t.split(/(?<=[.!?:;])\s+/)).filter(t => !/still here\.$/.test(t));
test('every page is written for its own play: no sentence and no longer piece of one stands on two pages', () => {
  // One sentence is the same on purpose: where coaches teach a play in more than one way, the page says so.
  const seen = {}, twice = [], ASIDE = /^(Coaches teach different versions|this is a common one)\.?$/;
  for (const p of ALL) for (const t of textsOf(p).filter(t => !ASIDE.test(t.trim()))) {
    const w = t.toLowerCase().replace(/[^a-z0-9' -]/g, '').split(/\s+/).filter(Boolean), whole = w.length > 4 ? [w.join(' ')] : [];
    for (let i = 0; i + 8 <= w.length; i++) whole.push(w.slice(i, i + 8).join(' '));
    for (const k of whole) { if (seen[k] && seen[k] !== p.id) twice.push(`${seen[k]} and ${p.id}: ${k}`); seen[k] = p.id; }
  }
  assert(!twice.length, `${twice.length}: ${twice.slice(0, 6).join(' | ')}`);
});
test('where nobody may carry the ball it never travels with a player: it waits where he meets it', () => {
  const wrong = []; assert(['tennis', 'padel', 'pickleball', 'badminton', 'volleyball', 'beach-tennis', 'squash', 'table-tennis', 'racquetball'].every(s => HANDS_OFF.includes(s)), HANDS_OFF.join());
  for (const p of PAGES) movesOf(p, byId(p.id)).beats.forEach((b, i) => { if (HANDS_OFF.includes(p.sport) && b.ball && b.run.some(([, way]) => JSON.stringify(way) === JSON.stringify(b.ball))) wrong.push(`${p.id}, beat ${i + 1}`); });
  assert(!wrong.length, wrong.join(', '));
  const m = movesOf(PAGES.find(p => p.id === 'tennis_approach_volley'), byId('tennis_approach_volley')), [t, way] = m.beats[0].run[0];
  assert(JSON.stringify(m.ball) === JSON.stringify(way.at(-1)) && t === 0 && !m.beats[0].ball, 'the short ball waits where A meets it');
});
test('playing out from the back shows the half where it happens, and a little more', () => {
  const [x, y, w, h] = read('plays/football/playing-out-from-the-back/index.html').match(/class="upright" viewBox="([^"]*)"/)[1].split(' ').map(Number);
  assert(h <= 600 && w <= 520, `${w} x ${h}`);
  const room = read('plays/football/playing-out-from-the-back/index.html').match(/class="upright" [^>]*data-room="([^"]*)"/)[1]; assert(room === [x, y, w, h].join(' '), `in the app: ${room}`);
});
test('two plays with the same name say in the title and in the heading which sport it is', () => {
  const WORD = { ...Object.fromEntries(Object.entries(SPORTS).map(([page, sport]) => [page, new RegExp(sport, 'i')])), basketball: /basketball/i, football: /football/i, futsal: /futsal/i, 'field-hockey': /hockey/i, handball: /handball/i, tennis: /tennis/i, pickleball: /pickleball/i, volleyball: /volleyball/i, 'american-football': /football/i, 'ice-hockey': /hockey/i, 'rugby-union': /rugby/i, padel: /padel/i, badminton: /badminton/i, netball: /netball/i, lacrosse: /lacrosse/i };
  let n = 0;
  for (const kind of [/give[- ]and[- ]go/i, /poach/i, /high press/i, /corner/i, /fast break|counter/i]) {
    const same = ALL.filter(p => kind.test(p.h1)); if (new Set(same.map(p => p.sport)).size < 2) continue;
    for (const p of same) { n++; assert(WORD[p.sport].test(p.title) || WORD[p.sport].test(p.description), `${p.id}: ${p.title}`); if (/give/.test(p.id)) assert(WORD[p.sport].test(p.title) && WORD[p.sport].test(p.h1), `${p.id}: ${p.title} / ${p.h1}`);
      for (const [sport, re] of Object.entries(WORD)) if (sport !== p.sport && !re.test(p.sport.replace('-', ' ')) && /give/.test(p.id)) assert(!re.test(textsOf(p).join(' ')), `${p.id} speaks of ${sport}`); }
  }
  assert(n >= 5, `${n} pages`);
});
test('nobody waits in an offside place when the ball is played: the two who break sprint with the ball', () => {
  const p = PAGES.find(x => x.id === 'football_counter_3v2'), m = movesOf(p, byId(p.id)), play = byId(p.id), at = play.tokens.map(t => t.pct[0] * 1000), last = Math.max(...play.tokens.filter(t => t.team === 'red' && t.label !== 'GK').map(t => t.pct[0] * 1000));
  const k = m.beats.findIndex((b, i) => i && b.ball && b.held[1] && !b.run.some(([t, pts]) => b.ball[0].join() === pts[0].join())); assert(k > 0, 'no pass');
  for (const b of m.beats.slice(0, k)) for (const [t, pts] of b.run) at[t] = pts.at(-1)[0];
  for (const [i, t] of play.tokens.entries()) if (t.team === 'blue' && t.label !== 'CM') assert(at[i] < last, `${t.label} at ${at[i]}, the last defender at ${last}`);
});
test('American words for American sports, British words for the others', () => {
  const US = /^(basketball|american-football|ice-hockey|volleyball|beach-volleyball|pickleball|lacrosse)$/;
  for (const p of ALL) {
    const text = JSON.stringify(p), wrong = US.test(p.sport) ? /\b(defence|centre|practise|colour|pitch)\b/i : /\b(defense|center|practice (the|a|against)|color)\b/i;
    assert(!wrong.test(text), `${p.id}: ${text.match(wrong)}`);
  }
});
test('no quote, no record, no number we made up', () => {
  for (const p of PAGES) { const t = JSON.stringify([p.when, p.points, p.mistakes, p.easier, p.harder, p.beats]); assert(!/[“”]|\d+ ?%|per cent|percent|\b(NBA|NFL|NHL|Premier League|World Cup|All Blacks|Olympic)/i.test(t), `${p.id}: ${t.match(/[“”]|\d+ ?%|per cent|percent/)}`); }
});
test('the files are what the script writes from the data', async () => {
  const { files } = await import(path.join(ROOT, 'scripts/sync-plays.mjs')), made = (await files(ROOT)).filter(([f]) => /^plays\/|^sitemap/.test(f));
  assert(made.length === ALL.length + 2, `${made.length} files`);
  for (const [f, text] of made) assert(read(f) === text, `${f} is old: node scripts/sync-plays.mjs`);
  const onDisk = fs.readdirSync(path.join(ROOT, 'plays'), { recursive: true }).filter(f => /index\.html$/.test(f)).length;
  assert(onDisk === ALL.length + 1, `${onDisk} pages on disk`);
});

// ── The head, the frame, the links ──
const every = () => [['plays/index.html', '/plays/'], ...ALL.map(p => [file(p), address(p)])];
test('one H1, its own address, breadcrumbs, and the frame of the sport pages', () => {
  const model = read('field-hockey-tactics-board/index.html'), part = (h, re) => h.match(re)[0].replace(/href="[^"]*" class="btn btn-primary" style/, 'style');
  assert(every().length > 1, 'no pages');
  for (const [f, at] of every()) {
    const h = read(f);
    assert(all(h, /<(h1)\b/g).length === 1, `${f}: h1`);
    assert(all(h, /rel="canonical" href="([^"]*)"/g).join() === SITE + at && all(h, /og:url" content="([^"]*)"/g).join() === SITE + at, `${f}: address`);
    const crumbs = all(h, /ld\+json">([\s\S]*?)<\/script>/g).map(s => JSON.parse(s)).flatMap(d => d['@graph'] || [d]).find(d => d['@type'] === 'BreadcrumbList').itemListElement;
    assert(crumbs.length === (at === '/plays/' ? 2 : 3) && crumbs.every((c, i) => c.position === i + 1 && c.name) && crumbs.at(-1).item === SITE + at, `${f}: breadcrumbs`);
    for (const re of [/<nav>[\s\S]*?\n<\/nav>/, /<footer>[\s\S]*<\/footer>/]) assert(part(h, re) === part(model, re), `${f}: another ${re}`);
    assert(/<script src="\/src\/privacy-choice\.js"><\/script>/.test(h) && !/data-meta|noindex|fbq/.test(h), `${f}: consent`);
    assert(!/<h1[^>]*>[\s\S]*<h3[^>]*>[\s\S]*<h2/.test(mainOf(h).split('<h2')[0]), `${f}: order of headings`);
  }
});
test('every page has a share picture of its own play, in the right size', async () => {
  const { pictureOf } = await load(), names = new Set();
  for (const p of ALL) {
    const h = read(file(p)), at = all(h, /og:image" content="([^"]*)"/g)[0], f = at.replace(`${SITE}/`, '');
    // The drawing is part of the name: a play that is changed needs a new picture.
    assert(f === pictureOf(p, byId(p.id)) && there(f), `${p.id}: ${f} (node scripts/play-pages.mjs --pictures)`); names.add(f);
    assert(h.includes(`twitter:image" content="${at}"`), `${p.id}: twitter`);
    const b = fs.readFileSync(path.join(ROOT, f)); let i = 2; while (![0xc0, 0xc2].includes(b[i + 1])) i += 2 + b.readUInt16BE(i + 2);
    assert(b.readUInt16BE(i + 5) === 630 && b.readUInt16BE(i + 7) === 1200 && b.length < 120000, `${p.id}: ${b.readUInt16BE(i + 7)} x ${b.readUInt16BE(i + 5)}, ${b.length}`);
  }
  assert(names.size === ALL.length && fs.readdirSync(path.join(ROOT, 'assets/plays/share')).length === ALL.length, 'a picture twice, or an old one left');
});
test('every link leads somewhere', () => {
  for (const [f] of every()) for (const href of all(read(f), /href="(\/[^"#]*)/g)) {
    const [at, query = ''] = href.split('?');
    if (at === '/app' || at === '/courtdraw-app.html') { const id = (query.match(/^play=([^&]*)(&watch=1)?$/) || [])[1], court = (query.match(/^court=(.*)/) || [])[1]; assert(!query || (id ? byId(id) : read('courtdraw-app.html').includes(`id:'${court}'`) || read('src/court-svgs.js').includes(court)), `${f}: ${href}`); continue; }
    const old = at.match(/^\/play\/(.+)/);
    if (old) { assert(byId(old[1]) && !WANT.includes(old[1]), `${f}: ${href}`); continue; }
    assert(there(at.slice(1) + (at.endsWith('/') ? 'index.html' : '')) || there(`${at.slice(1)}.html`), `${f}: ${href} is not there`);
  }
});
test('the page leads to its sport, to its other plays, and once into the board', () => {
  for (const p of ALL) {
    const m = mainOf(read(file(p)));
    assert(all(m, /href="\/app([^"]*)"/g).filter(a => a !== `?training=1&add=${p.id}`).join() === `${p.rotation && p.beats ? `?play=${p.id},` : ''}${p.rotation === '5-1' || MOVING.includes(p) ? '' : `?play=${p.id}&watch=1,`}?play=${p.id}`, `${p.id}: ${all(m, /href="\/app([^"]*)"/g)}`);
    assert(m.includes(`href="/${p.sport}-tactics-board/"`), `${p.id}: sport`);
    for (const id of relatedOf(p)) { const own = ALL.find(x => x.id === id); assert(m.includes(`href="${own ? address(own) : `/play/${id}`}"`), `${p.id}: ${id}`); }
    assert(words(m).includes('Free, no account needed'), `${p.id}: free`);
  }
});
test('the sitemap has every page with its date', () => {
  const map = read('sitemap.xml'), entries = Object.fromEntries([...map.matchAll(/<loc>([^<]*)<\/loc>\s*<lastmod>([^<]*)/g)].map(m => [m[1], m[2]]));
  for (const [f, at] of every()) assert(/^2026-12-\d\d$|^20(2[7-9]|3\d)-\d\d-\d\d$/.test(entries[SITE + at]), `${f}: ${entries[SITE + at]}`);
  const locs = all(map, /<loc>([^<]*)/g); assert(new Set(locs).size === locs.length, 'an address twice');
});
test('the pages are linked: from the list, the page of the sport and the guides that fit', () => {
  const list = read('plays/index.html');
  for (const p of ALL) {
    assert(list.includes(`href="${address(p)}"`), `${p.id}: not in the list`);
    // The pages of basketball and football name their six plays: our ads lead to them, and they lead on to the list.
    if (/^(basketball|football)$/.test(p.sport) && !AD[p.sport[0].toUpperCase() + p.sport.slice(1)].plays[1].includes(p.id)) { assert(read(`${p.sport}-tactics-board/index.html`).includes(`href="/plays/#${p.sport}"`), `${p.sport}: no way to the list`); continue; }
    const sport = mainOf(read(`${p.sport}-tactics-board/index.html`)); assert(sport.includes(`href="${address(p)}"`) && !sport.includes(`href="/play/${p.id}"`), `${p.id}: page of the sport`);
  }
  assert(read('guides/tennis-drill-diagrams-for-coaches/index.html').includes('href="/plays/tennis/poaching-in-doubles/"'), 'tennis guide');
  assert(read('guides/padel-positioning-drills-for-beginners/index.html').includes('href="/plays/padel/bandeja/"'), 'padel guide');
  for (const g of ['how-to-build-a-reusable-coaching-play-library', 'coaching-a-sport-you-have-never-played']) assert(read(`guides/${g}/index.html`).includes('href="/plays/"'), g);
});

// ── The movement, as numbers ──
test('every run starts at its player and every ball where the ball is', () => {
  for (const p of PAGES) {
    const play = byId(p.id), moves = movesOf(p, play), at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]), near = (a, b, d) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;
    let ball = moves.ball;
    // Somebody has it, or it waits where the first run ends (the short ball of the approach shot).
    assert(at.some(t => near(t, ball, 40)) || moves.beats[0].run.some(([, way]) => near(way.at(-1), ball, 1)), `${p.id}: nobody has the ball at the start`);
    for (const b of moves.beats) {
      for (const [t, points] of b.run) { assert(near(at[t], points[0], 6), `${p.id}: ${play.tokens[t].label} jumps from ${at[t]} to ${points[0]}`); }
      if (b.ball) assert(near(ball, b.ball[0], 6), `${p.id}: the ball jumps from ${ball} to ${b.ball[0]}`);
      for (const [t, points] of b.run) at[t] = points.at(-1);
      ball = b.ball ? b.ball.at(-1) : ball;
      assert(b.ms >= 700 && b.ms <= 2400, `${p.id}: ${b.ms} ms`);
    }
    const last = {}; play.objects.forEach(o => { if (o.type === 'dashed-arrow') last[o.points.at(-1)] = 1; });
    assert(Object.keys(last).filter(k => at.some(t => near(t, k.split(',').map(Number), 2))).length >= play.objects.filter(o => o.type === 'dashed-arrow').length - (moves.beats.flatMap(b => b.run).length - new Set(moves.beats.flatMap(b => b.run.map(([t]) => t))).size), `${p.id}: somebody does not arrive`);
  }
});

test('the ball always lies beside the player who has it, not beside an opponent', () => {
  for (const p of PAGES) {
    const play = byId(p.id), m = movesOf(p, play), at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]); let ball = m.ball, held = 1;
    for (const b of [{ run: [] }, ...m.beats]) {
      for (const [t, points] of b.run) at[t] = points.at(-1);
      if (b.ball) { ball = b.ball.at(-1); held = b.held[1]; } if (!held) continue;
      const shown = [ball[0] + m.beside[0], ball[1] + m.beside[1]], order = at.map((a, t) => [Math.hypot(a[0] - shown[0], a[1] - shown[1]), play.tokens[t]]).sort((a, b) => a[0] - b[0]);
      const owner = at.map((a, t) => [Math.hypot(a[0] - ball[0], a[1] - ball[1]), play.tokens[t]]).sort((a, b) => a[0] - b[0])[0][1];
      const foe = order.find(([, t]) => t.team !== owner.team); assert(!foe || foe[0] > 34, `${p.id}: the ball of ${owner.label} lies on ${foe && foe[1].label} (${foe && foe[0].toFixed(0)})`);
    }
  }
});

test('blue players that move are drawn over red ones that stand still, and everybody is there once', () => {
  for (const p of PAGES) {
    const play = byId(p.id), runs = new Set(movesOf(p, play).beats.flatMap(b => b.run.map(([t]) => t))), svgs = read(file(p)).match(/<div class="pl-board[^>]*>([\s\S]*?)<div class="pl-bar">/)[1].split('</svg>\n').filter(s => /data-ball/.test(s));
    assert(svgs.length === 2, `${p.id}: ${svgs.length} drawings`);
    for (const svg of svgs) {
      const order = all(svg, /data-t="(\d+)"/g).map(Number), at = t => order.indexOf(t);
      assert(order.length === play.tokens.length && new Set(order).size === order.length, `${p.id}: ${order}`);
      play.tokens.forEach((a, i) => play.tokens.forEach((b, j) => { if (a.team === 'blue' && runs.has(i) && b.team === 'red' && !runs.has(j)) assert(at(i) > at(j), `${p.id}: red ${b.label} lies over blue ${a.label}`); }));
      // Under the players and over the lines: on its way it never hides a label.
      assert(svg.indexOf('data-ball') < svg.indexOf('data-t=') && svg.indexOf('data-ball') > svg.lastIndexOf('data-a='), `${p.id}: the ball lies on the players`);
    }
  }
});
test('the upright drawing of the corners and of the power play shows only the part they need', () => {
  // On the board: from the goal line to behind the arc, from the back line to the 23 m line, from the end boards to the blue line.
  const PART = { football_corner_near_post: [130, 273, 330], fieldhockey_penalty_corner: [899, 699, 640], icehockey_umbrella: [930, 626, 585] };
  for (const [id, [end, must, most]] of Object.entries(PART)) {
    const p = PAGES.find(x => x.id === id), [, y, , h] = read(file(p)).match(/<svg class="upright" viewBox="([^"]*)"/)[1].split(' ').map(Number), [from, to] = [y, y + h];
    assert(from <= Math.min(end, must) && to >= Math.max(end, must), `${id}: ${from} to ${to} cuts something off`);
    assert(must > end ? to <= most : from >= most, `${id}: ${from} to ${to} is too much`);
  }
});
test('the key says what a reader could miss: who stands still, and where the slants are', () => {
  for (const p of PAGES) {
    const play = byId(p.id), m = movesOf(p, play), runs = new Set(m.beats.flatMap(b => b.run.map(([t]) => t))), far = t => Math.hypot(t.pct[0] * 1000 - m.ball[0], t.pct[1] * 600 - m.ball[1]);
    const attack = [...play.tokens].sort((a, b) => far(a) - far(b))[0].team, still = play.tokens.filter((t, i) => t.team !== attack && !runs.has(i));
    assert(!still.length || /(?:stand|stay)s? still here\./.test(p.key), `${p.id}: ${still.map(t => t.label)} stand still, the key says "${p.key}"`);
  }
  assert(/one slant on each side/.test(PAGES.find(p => p.id === 'amfootball_double_slants').key), 'slants');
});
// On a phone the drawing stands upright: left on the computer is the bottom there.
test('no key says where on the picture something is; the places of the players keep their names', () => {
  const PICTURE = /\b(?:from|to|on|at|towards?|in) (?:the )?(?:left|right)\b(?! (?:side|wing|back|corner|half|post|slot|point|hand))|\b(?:left to right|right to left|upper|lower|above|below|bottom)\b|\b(?:top|left|right) (?:side |end |edge )?of the (?:picture|drawing|board|page|court|pitch|field|screen)\b/i;
  for (const bad of ['Blue attacks from left to right.', 'Blue attacks the goal on the left.', 'Red stands at the bottom.', 'A is at the top of the picture.', 'B waits on the right side of the court.']) assert(PICTURE.test(bad), bad);
  for (const good of ['OH hits on the left side.', 'LW stays on the left wing.', 'PG starts at the top.', 'One slant on each side.']) assert(!PICTURE.test(good), good);
  const wrong = ALL.filter(p => PICTURE.test(p.key)).map(p => `${p.id}: ${p.key}`); assert(!wrong.length, wrong.join(' | '));
});
test('flex: the second screen comes while the cutter runs, and the pass as soon as the cutter is there', () => {
  const p = PAGES.find(x => x.id === 'basketball_flex'), play = byId(p.id), at = l => play.tokens.findIndex(t => t.label === l), { beats } = movesOf(p, play), runs = l => beats.findIndex(b => b.run.some(([t]) => t === at(l)));
  assert(runs('SF') === runs('PG'), `the cut in beat ${runs('SF') + 1}, the second screen in beat ${runs('PG') + 1}`);
  const pass = runs('SF') + 1; assert(runs('C') === pass && beats[pass].ball && beats[pass].held[1], 'the pass does not follow at once'); assert(beats.length === pass + 2, `${beats.length} beats`);
});
// The plays from flex on: a ball that rolls over an opponent looks like an interception.
// The tip goes over the hands of the block, and the one it comes to waits for it.
const OVER = { volleyball_rotation_defense: ['OPP', 'MB', 'S'], waterpolo_6_on_5: ['2', '4'] };   // water polo: a pass through the air, over the defence, and the page says so
test('no step says "upper side" or "lower corner": on a phone the court stands upright, and that side is somewhere else', () => {
  const SIDE = /\b(?:upper|lower) (?:wing|side|corner|post|gap|end|half|line)\b/i; assert(SIDE.test('L sprints down the lower side.') && !SIDE.test('Keep the upper body upright.'), 'the rule itself');
  const wrong = ALL.filter(p => p.beats).flatMap(p => [p.when, p.easier, p.harder, ...p.beats.flatMap(b => b.steps.map(s => s.say)), ...p.points, ...p.mistakes.flatMap(m => [m.wrong, m.fix])].filter(s => SIDE.test(s)).map(s => `${p.id}: ${s}`));
  assert(!wrong.length, wrong.join(' | '));
});
test('on its way the ball touches no opponent who stands still', () => {
  const from = PAGES.findIndex(p => p.id === 'basketball_flex'), wrong = [], off = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = d[0] ** 2 + d[1] ** 2, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l)) : 0; return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]); };
  for (const p of PAGES.slice(from)) {
    const play = byId(p.id), m = movesOf(p, play), size = looksOf(play, m).upright, at = play.tokens.map(t => [t.pct[0] * 1000, t.pct[1] * 600]), side = q => [q[0] + m.beside[0] * size, q[1] + m.beside[1] * size];
    m.beats.forEach((b, i) => {
      const runs = new Set(b.run.map(([t]) => t));
      if (b.ball && b.held[0] && b.lines.some(n => play.objects[n].type === 'arrow')) {
        const near = q => at.map((a, t) => [Math.hypot(a[0] - q[0], a[1] - q[1]), t]).sort((x, y) => x[0] - y[0])[0][1], team = play.tokens[near(b.ball[0])].team, way = b.ball.map(side), keeper = !b.held[1];
        at.forEach((a, t) => {
          if (play.tokens[t].team === team || runs.has(t) || (HANDS_OFF.includes(p.sport) && t === near(b.ball.at(-1)))   // over the net it is played to an opponent
             || OVER[p.id]?.includes(play.tokens[t].label) || (keeper && /^GK?$/.test(play.tokens[t].label))) return;
          const d = Math.min(...way.slice(1).map((q, k) => off(a, way[k], q))) / size - 24; if (d < 9) wrong.push(`${p.id}, beat ${i + 1}: ${play.tokens[t].label} (${d.toFixed(0)})`);
        });
      }
      for (const [t, points] of b.run) at[t] = points.at(-1);
    });
  }
  assert(!wrong.length, wrong.join(', '));
});
test('5-on-4, 2-on-1 and 2-3 stay on one line in every heading and on every card', () => {
  let n = 0;
  for (const f of [...every().map(([f]) => f), ...[...new Set(ALL.map(p => p.sport))].map(s => `${s}-tactics-board/index.html`)])
    for (const h of all(read(f), /(<(?:h1|h2|h3|h4)\b[^>]*>[\s\S]*?<\/h\d>|<div class="play-card-name">[\s\S]*?<\/div>)/g)) for (const [part, open] of h.replace(/(?:href|data-day)="[^"]*"/g, '').matchAll(/(<span style="white-space:nowrap">)?\d-(?:on-)?\d(?:-\d)*/g)) { n++; assert(open, `${f}: ${part} in ${h.slice(0, 160)}`); }
  assert(n >= 6, `only ${n} found`);
});
test('a serve is not called a pass: every drawing names its lines in the words of its sport', () => {
  for (const p of PAGES) {
    const said = words(read(file(p)).match(/<p class="pl-lines">[\s\S]*?<\/p>/)[0]).trim(), lines = byId(p.id).objects, has = f => lines.some(f);
    const ball = p.sport === 'badminton' ? 'Shuttle' : HANDS_OFF.includes(p.sport) ? 'Ball' : 'Pass', shot = { volleyball: 'Attack', badminton: 'Smash' }[p.sport] || 'Shot';
    const want = [has(o => o.type === 'dashed-arrow') && (p.sport === 'water-polo' ? 'Swim' : 'Run'), has(o => o.type === 'arrow' && o.color !== '#22c55e') && ball, has(o => o.type === 'arrow' && o.color === '#22c55e') && shot].filter(Boolean).join('');
    assert(said.replace(/\s/g, '') === want, `${p.id}: "${said}" instead of ${want}`);
  }
});
// The row of the newest plays over the list shows some of them once more: tests/new-this-week.mjs.
const listOnly = h => h.replace(/ {4}<div class="pl-fresh"[\s\S]*?\n {4}<\/div>\n/, '');
test('the list has the plays of one sport next to each other', () => {
  const order = all(listOnly(read('plays/index.html')), /class="play-card" data-sport="([^"]*)"/g); assert(order.length === ALL.length, `${order.length} cards`);
  assert(order.filter((s, i) => s !== order[i - 1]).length === new Set(order).size, order.join());
});
test('the pictures on the cards are small files of their own that wait until they are needed', () => {
  const dir = 'assets/plays/cards', want = new Set();
  for (const [f] of every()) {
    const m = listOnly(mainOf(read(f))), boards = all(m, /class="play-card-board"[^>]*>([\s\S]*?)<\/a>/g); assert(boards.length === (f === 'plays/index.html' ? ALL.length : Math.min(3, PLAYS_OF(ALL.find(p => file(p) === f)).length - 1)), `${f}: ${boards.length}`);
    for (const b of boards) { const src = (b.match(/^<img src="\/(assets\/plays\/cards\/[a-z0-9_]+\.svg)" alt="" width="1000" height="600" loading="lazy" decoding="async">$/) || [])[1]; assert(src && there(src), `${f}: ${b.slice(0, 120)}`); want.add(src); }
  }
  const files = fs.readdirSync(path.join(ROOT, dir)); assert(files.length === want.size, `${files.length} files, ${want.size} used`);
  for (const f of files) { const s = read(`${dir}/${f}`); assert(/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(s) && /width="1000" height="600"/.test(s) && s.length < 16000 && !/<(script|image)|href=/.test(s), `${f}: ${s.length}`); }
  const size = Buffer.byteLength(read('plays/index.html')); assert(size < 900 * ALL.length, `the list has ${size} bytes`);
});
test('the basketball page keeps every word until our ads there are over: only the address behind two names is new', () => {
  const m = mainOf(read('basketball-tactics-board/index.html')), cards = m.split('<div class="play-card">').slice(1);
  for (const id of ['basketball_give_and_go', 'basketball_pass_and_cut']) { const c = cards.find(c => c.includes(`/app?play=${id}"`)), page = ALL.find(p => p.id === id); assert(c.includes(`<div class="play-card-name"><a href="${address(page)}"`) && !/Step by step/.test(c), `${id}: ${c.slice(-500)}`); }
  assert(all(m, /(Step by step →)/g).length === 4, 'the others have changed');
});
test('every play of the library has its page, so that no link in the Community is ever missing', () => {
  const without = LIBRARY.filter(p => !ALL.some(q => q.id === p.id)).map(p => p.id); assert(!without.length && ALL.length === LIBRARY.length, `${without.length} without a page: ${without}`);
  for (const p of LIBRARY) assert(there(`plays${pageOf(p.id).slice(6)}index.html`), pageOf(p.id));
});
test('third-man run: the runner is onside when the striker plays the ball, and gets it behind the last line', () => {
  const p = PAGES.find(x => x.id === 'football_third_man'), play = byId(p.id), xs = play.tokens.filter(t => t.team === 'red' && t.label !== 'GK').map(t => t.pct[0] * 1000), last = Math.max(...xs), run = play.objects[1].points;
  assert(p.beats[2].steps[0].do[0] === 2 && p.beats[1].steps[0].do[0] === '1a', 'the order'); assert(run[1][0] < last - 20 && run.at(-1)[0] > last, `at ${run[1][0]} when ST plays it, the last line at ${last}`);
});
test('cut-back: the ball goes back, and nobody waits in front of it', () => {
  const o = byId('football_cut_back').objects, [from, to] = [o[4].points[0], o[4].points.at(-1)]; assert(to[0] > from[0] + 40 && o[1].points.at(-1)[0] >= from[0] && Math.hypot(to[0] - 208, to[1] - 300) < 25, `${from} to ${to}`);
});
test('press break: the ball comes in from behind the line, not from behind the board, and the trap comes too late', () => {
  const p = byId('basketball_press_break'), pf = p.tokens[0].pct; assert(pf[0] * 1000 < 70 && Math.abs(pf[1] * 600 - 300) > 60, `${pf}`);
  const [a, b] = p.objects[6].points; for (const i of [3, 4]) { const [x, y] = p.objects[i].points.at(-1), t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2))); assert(Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1])) > 34, `X${i - 2} stands in the pass`); }
});
test('2-on-1: the puck is over the blue line before the winger without it', () => {
  const p = byId('icehockey_2_on_1'), over = o => { const [a, b] = [o.points[0][0], o.points.at(-1)[0]]; return (623 - a) / (b - a); };
  assert(over(p.objects[0]) + 0.01 < over(p.objects[1]), `${over(p.objects[0])} and ${over(p.objects[1])}`);
});
test('rugby: no pass goes forward, and the throw into the lineout is straight', () => {
  const KICK = 'rugby_kick_and_chase_line 1', RED = 'rugby_kick_and_chase_line 9';   // a kick goes forward, and red passes back the other way
  for (const p of LIBRARY.filter(p => /^rugby/.test(p.id) && p.id !== 'rugby_line_speed')) for (const [i, o] of p.objects.entries()) if (o.type === 'arrow' && o.color === '#fbbf24') { const [a, b] = [o.points[0], o.points.at(-1)]; const way = (/^rugbyleague/.test(p.id) ? -1 : 1) * (RED === `${p.id} ${i}` ? -1 : 1); assert(KICK === `${p.id} ${i}` || (b[0] - a[0]) * way <= 0, `${p.id} ${i}: ${a} to ${b}`); }   // in rugby league they attack to the left
  const t = byId('rugby_lineout_off_top').objects[0].points; assert(t[0][0] === t.at(-1)[0], `${t[0]} to ${t.at(-1)}`);
});
test('the footer leads to the plays, wherever it has this column', () => {
  const LINK = '<li><a href="/plays/">Plays, step by step</a></li>', column = f => read(f).match(/<h[34]>(?:Product)<\/h[34]>\s*<ul>[\s\S]*?<\/ul>/g) || [];
  const pages = fs.readdirSync(ROOT, { recursive: true }).filter(f => f.endsWith('.html') && !/node_modules|^\./.test(f)), with_ = pages.filter(f => column(f).length);
  assert(with_.length > 55, `${with_.length} pages`);
  for (const f of [...with_, 'scripts/generate-seo-pages.js', 'scripts/generate-seo-pages.py', 'scripts/generate-guides.py']) { assert(column(f).length, `${f}: no column`); for (const c of column(f)) assert(c.split(LINK).length === 2, `${f}: ${c}`); }
  assert(read('index.html').match(/<h3>CourtDraw<\/h3>\s*<ul>[\s\S]*?<\/ul>/)[0].split(LINK).length === 2, 'homepage');
});

// ── In the browser ──
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/app') p = '/courtdraw-app.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const FIREBASE = `
const none = () => ({});
export const initializeApp = none, getFirestore = none, doc = none, collection = none, arrayUnion = none;
export const getAuth = () => ({ currentUser: null, authStateReady: async () => {} });
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(null), 0); return () => {}; };
const later = async () => ({ exists: () => false, data: none, docs: [], forEach() {}, empty: true });
export const getDoc = later, getDocs = later, setDoc = later, deleteDoc = later;
export const signOut = later, signInWithPopup = later, setPersistence = later, updateProfile = later,
  createUserWithEmailAndPassword = later, signInWithEmailAndPassword = later, sendPasswordResetEmail = later;
export const getAdditionalUserInfo = none, browserLocalPersistence = {}, browserSessionPersistence = {};
export class GoogleAuthProvider { setCustomParameters() {} }
`;
const IPHONE = [390, 664], ANDROID = [412, 780], IPAD = [820, 1106], COMPUTER = [1440, 900], SMALL = [320, 568];
let browser, engine;
async function open([width, height], at, { choice = 'no', js = true, still = false } = {}) {
  const touch = width < 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', javaScriptEnabled: js, reducedMotion: still ? 'reduce' : 'no-preference' });
  if (js && choice) await ctx.addInitScript(c => localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: c, at: new Date().toISOString() })), choice);
  const asked = [];
  await ctx.route(u => u.origin !== BASE, r => { asked.push(r.request().url()); return r.abort(); });
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/\/(api|\.netlify\/functions)\//, r => r.fulfill({ contentType: 'application/json', body: '{"plays":[],"total":0}' }));
  const page = await ctx.newPage(); page.setDefaultTimeout(9000); page.wrong = [];
  page.on('pageerror', e => page.wrong.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|due to access control/i.test(m.text())) page.wrong.push(m.text()); });
  await page.goto(BASE + at, { waitUntil: 'load' });
  return { ctx, page, asked };
}
// Where everybody stands now, in the drawing that is on the screen.
const now = page => page.evaluate(() => {
  const svg = [...document.querySelectorAll('.pl-board svg')].find(s => s.getClientRects().length && getComputedStyle(s).display !== 'none');
  const shift = g => { const m = (g.getAttribute('transform') || '').match(/translate\(([-\d.]+)[ ,]([-\d.]+)/); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; }, ball = svg.querySelector('[data-ball]');
  return { who: [...svg.querySelectorAll('[data-t]')].sort((a, b) => a.dataset.t - b.dataset.t).map(shift), ball: ball && getComputedStyle(ball).visibility === 'visible' ? shift(ball) : null, step: [...document.querySelectorAll('.pl-steps li')].map((li, i) => (li.classList.contains('now') ? i : -1)).filter(i => i >= 0).join(),
    faint: [...svg.querySelectorAll('[data-a]')].filter(a => Number(getComputedStyle(a).opacity) < 0.9).length, button: document.querySelector('#pl-play').innerText.trim() };
});
const moved = s => s.who.filter(([x, y]) => Math.abs(x) + Math.abs(y) > 1).length;
// The longest play takes 16 seconds, and longer where the browser draws slowly: no picture counts for more than 60 ms (play-motion.js).
const ended = (page, id) => page.waitForFunction(() => /again/i.test(document.querySelector('#pl-play').innerText), null, { timeout: 45000 }).catch(e => { throw new Error(`${id} does not come to its end: ${e.message}`); });
const endOf = p => { const play = byId(p.id), at = play.tokens.map(() => [0, 0]); for (const b of movesOf(p, play).beats) for (const [t, pts] of b.run) at[t] = [pts.at(-1)[0] - play.tokens[t].pct[0] * 1000, pts.at(-1)[1] - play.tokens[t].pct[1] * 600]; return at; };

test('the play starts by itself, runs to its end and stops there, on every page of a free play', async () => {
  for (let k = 0; k < MOVING.length; k += 7) await Promise.all(MOVING.slice(k, k + 7).map(async (p, n) => {
    const i = k + n, { ctx, page } = await open([COMPUTER, IPHONE, IPAD, ANDROID][i % 4], address(p));
    // 'Play again' is only there after a run to the end, and nobody has pressed anything. The first step may be over before we look.
    await ended(page, p.id); await page.waitForTimeout(400);
    const s = await now(page), want = endOf(p);
    assert(s.who.every(([x, y], t) => Math.hypot(x - want[t][0], y - want[t][1]) < 1.5), `${p.id}: ${JSON.stringify(s.who)} instead of ${JSON.stringify(want)}`);
    assert(s.ball && s.faint === 0 && !page.wrong.length, `${p.id}: ball ${s.ball}, faint ${s.faint}, ${page.wrong}`); await ctx.close();
  }));
});
// How much of every player lies under the others and the ball, and of its label;
// `px`: how large the label is on this screen.
const covered = page => page.evaluate(() => {
  const svg = [...document.querySelectorAll('.pl-board svg')].find(s => s.getClientRects().length && getComputedStyle(s).display !== 'none'), room = svg.getBoundingClientRect();
  // From the numbers of the drawing, which every browser reads the same way.
  const discs = [...svg.querySelectorAll('[data-t], [data-ball]')].filter(g => getComputedStyle(g).visibility === 'visible').map(g => {
    const ball = g.hasAttribute('data-ball'), e = g.querySelector(ball ? '.ball' : 'circle'), m = e.getScreenCTM(), k = Math.hypot(m.a, m.b), cx = ball ? 0 : e.cx.baseVal.value, cy = ball ? 0 : e.cy.baseVal.value, x = m.a * cx + m.c * cy + m.e, y = m.b * cx + m.d * cy + m.f, r = (ball ? 15 : 24) * k;
    const inside = x - r >= room.left - 2 && x + r <= room.right + 2 && y - r >= room.top - 2 && y + r <= room.bottom + 2; if (ball) return { ball, x, y, r, inside };
    const t = g.querySelector('text'), font = parseFloat(t.getAttribute('font-size')) * k;
    return { x, y, r, name: t.textContent, font, w: t.getComputedTextLength() * k, h: font * 0.72, inside };
  });
  return discs.map(d => {
    if (d.ball) return { name: 'ball', hid: 0, lost: 0, px: 99, inside: d.inside };
    const over = discs.slice(discs.indexOf(d) + 1), under = (x, y) => over.some(o => Math.hypot(o.x - x, o.y - y) < o.r); let all = 0, hid = 0, word = 0, lost = 0; const N = 24;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const a = (i + 0.5) / N * 2 - 1, b = (j + 0.5) / N * 2 - 1; if (a * a + b * b <= 1) { all++; if (under(d.x + a * d.r, d.y + b * d.r)) hid++; }
      word++; if (under(d.x + a * d.w / 2, d.y + b * d.h / 2)) lost++;
    }
    return { name: d.name, hid: hid / all, lost: lost / word, px: d.font, inside: d.inside };
  });
});
test('nobody covers anybody: every player and every label can be seen, at the start, after every step and at the end', async () => {
  const bad = [];
  await Promise.all([[SMALL, 9], [IPHONE, 10.5], [COMPUTER, 11]].map(async ([size, least]) => {
    const { ctx, page } = await open(size, '/plays/', { still: true });
    for (const p of PAGES) {
      await page.goto(BASE + address(p));
      for (let k = 0; k <= (MOVING.includes(p) ? p.beats.length : 0); k++) {   // the others step by step: watch-window.mjs
        if (k) await page.click('#pl-step');
        for (const t of await covered(page)) if (t.hid > 1 / 3 || t.lost > 0.05 || t.px < least || !t.inside) bad.push(`${p.id} at ${size[0]}, ${k ? `step ${k}` : 'start'}: ${t.name} ${Math.round(t.hid * 100)}% covered, label ${Math.round(t.lost * 100)}%, ${t.px.toFixed(1)} px${t.inside ? '' : ', cut off'}`);
      }
    }
    await ctx.close();
  }));
  assert(!bad.length, `${bad.length}: ${bad.join(' | ')}`);
});
test('on a phone the picture is on the first screen, and often its buttons too', async () => {
  for (const [size, most] of [[SMALL, .2], [[375, 600], .3], [IPHONE, .6], [[390, 760], 1]]) { const { ctx, page } = await open(size, '/plays/', { still: true }), below = [], cut = [];
    for (const p of ON_TOP) { await page.goto(BASE + address(p)); await page.addStyleTag({ content: 'body, h1, button { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });   // the widest letters, the same on every machine
      const [picture, bar] = await page.evaluate(() => ['.pl-board', '.pl-bar'].map(q => document.querySelector(q).getBoundingClientRect().bottom)); if (picture > size[1]) cut.push(p.id); if (bar > size[1]) below.push(p.id); }
    assert(cut.length <= PAGES.length * (size === SMALL ? .3 : .05), `${size}: cut off on ${cut}`); assert(1 - below.length / PAGES.length >= most, `${size}: ${below.length} of ${PAGES.length} pages have their buttons below: ${below.slice(0, 5)}`); await ctx.close(); }
});
test('5-on-4 and 2-3 do not break over two lines on any width', async () => {
  const { ctx, page } = await open(SMALL, '/plays/', { still: true });
  for (const p of PAGES.filter(p => /\d-(on-)?\d/.test(p.h1))) { await page.goto(BASE + address(p)); for (let w = 300; w <= 460; w += 8) { await page.setViewportSize({ width: w, height: 700 }); const n = await page.evaluate(() => { const h = document.querySelector('h1'), t = document.createTreeWalker(h, 4); let most = 0; for (let x; (x = t.nextNode());) { const m = x.data.match(/\d-(on-)?\d/); if (m) { const r = document.createRange(); r.setStart(x, m.index); r.setEnd(x, m.index + m[0].length); most = Math.max(most, new Set([...r.getClientRects()].map(c => Math.round(c.top))).size); } } return most; }); assert(n === 1, `${p.id} at ${w}: ${n} lines`); } }
  await ctx.close();
});
test('the list can be narrowed to one sport, and is whole without JavaScript', async () => {
  const seen = page => page.locator('.pl-list .play-card:visible').count(), { ctx, page } = await open(SMALL, '/plays/'), choose = page.locator('#pl-sport');
  const box = await choose.boundingBox(), size = await choose.evaluate(e => parseFloat(getComputedStyle(e).fontSize)); assert(box.height >= 44 && size >= 16, `${box.height} px high, ${size} px text`);
  assert(await page.locator('label[for="pl-sport"]').isVisible() && await seen(page) === ALL.length, 'at the start');
  const sports = await choose.evaluate(e => [...e.options].map(o => [o.value, o.text])); assert(sports.length === new Set(ALL.map(p => p.sport)).size + 1, JSON.stringify(sports));
  for (const [value, text] of sports) { await choose.selectOption(value); const n = ALL.filter(p => !value || p.sport === value).length; assert(await seen(page) === n && text.includes(`(${n})`), `${text}: ${await seen(page)} instead of ${n}`); }
  assert(!page.wrong.length, page.wrong.join()); await ctx.close();
  const plain = await open(IPHONE, '/plays/', { js: false }); assert(await seen(plain.page) === ALL.length && !await plain.page.locator('#pl-sport').isVisible(), 'without JavaScript'); await plain.ctx.close();
});
test('the choice of the sport stays in reach on the way down, and leads back to the first card', async () => {
  for (const size of [SMALL, IPHONE, IPAD, COMPUTER]) {
    const { ctx, page } = await open(size, '/plays/'), choose = page.locator('#pl-sport');
    await page.addStyleTag({ content: 'body, select, label { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });   // the widest letters: the bar is at its highest
    for (const part of [0.3, 0.6, 0.85]) {
      await page.evaluate(p => scrollTo({ top: (document.querySelector('.plays-grid').offsetTop + document.querySelector('.plays-grid').offsetHeight) * p, behavior: 'instant' }), part); await page.waitForTimeout(120);
      const s = await page.evaluate(() => { const e = document.querySelector('#pl-sport'), r = e.getBoundingClientRect(), nav = document.querySelector('nav').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { top: r.top, bottom: r.bottom, nav: nav.bottom, hit: hit === e, h: innerHeight }; });
      assert(s.hit && s.top >= s.nav - 1 && s.bottom < s.h * 0.4, `${size} at ${part}: ${JSON.stringify(s)}`);
    }
    await choose.selectOption('tennis'); await page.waitForTimeout(250);
    const first = await page.evaluate(() => { const c = [...document.querySelectorAll('.pl-list .play-card')].find(c => !c.hidden), bar = document.querySelector('.pl-pick').getBoundingClientRect(), r = c.getBoundingClientRect(); return { sport: c.dataset.sport, top: r.top, bar: bar.bottom, h: innerHeight }; });
    assert(first.sport === 'tennis' && first.top >= first.bar - 1 && first.top < first.h * 0.75, `${size}: ${JSON.stringify(first)}`); assert(!page.wrong.length, page.wrong.join()); await ctx.close();
  }
});
test('on a phone the cards of the list are short, and only the pictures near the screen are loaded', async () => {
  const { ctx, page } = await open(IPHONE, '/plays/'), sizes = await page.evaluate(() => [...document.querySelectorAll('.play-card')].map(c => c.getBoundingClientRect().height)); assert(Math.max(...sizes) <= 190, `${Math.max(...sizes)} px high`);
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(e => /plays\/cards/.test(e.name)));
  const n = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => /plays\/cards/.test(e.name)).length); assert(n > 0 && (engine !== 'chromium' || n < ALL.length), `${n} pictures at the start`);
  await page.locator('.play-card').nth(2).scrollIntoViewIfNeeded(); await page.waitForFunction(() => { const i = document.querySelectorAll('.play-card img')[2]; return i.complete && i.naturalWidth > 0; }); await ctx.close();
});
test('it waits until it can be seen', async () => {
  const p = PAGES[0], { ctx, page } = await open([390, 300], '/plays/'); await page.close();
  const q = await ctx.newPage(); await q.addInitScript(() => addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.id = 'room'; d.style.height = '2500px'; document.querySelector('main').prepend(d); }));
  await q.goto(BASE + address(p)); await q.waitForTimeout(900); assert(moved(await now(q)) === 0 && !(await now(q)).step, 'it moves where nobody sees it');
  await q.locator('.pl-board').scrollIntoViewIfNeeded(); await q.waitForFunction(() => document.querySelector('.pl-steps li.now')); await ctx.close();
});
test('Pause stops it, Play goes on, Step goes one step at a time', async () => {
  const p = PAGES.find(x => x.id === 'basketball_pick_and_roll'), { ctx, page } = await open(COMPUTER, address(p)), press = id => page.click(id);
  // Pressed in the moment it runs: on a busy machine the play can be over before a click from outside arrives, and then the button says Play again.
  await page.waitForFunction(() => { const b = document.querySelector('#pl-play'), runs = document.querySelector('.pl-steps li.now') && b.textContent === 'Pause'; if (runs) b.click(); return runs; });
  const a = await now(page); await page.waitForTimeout(500); const b = await now(page);
  assert(/^Play$/.test(a.button) && JSON.stringify(a.who) === JSON.stringify(b.who), `it goes on: ${a.button}`);
  await press('#pl-play'); await page.waitForTimeout(500); const c = await now(page); assert(/Pause/.test(c.button) && JSON.stringify(c.who) !== JSON.stringify(b.who), 'it does not go on'); await ended(page, p.id);
  // After the end the first step comes again, then one after the other.
  let n = 0, s; for (const x of p.beats) {
    const want = x.steps.map(() => n++).join(); await press('#pl-step'); s = await now(page); assert(s.step === want, `${s.step} instead of ${want}`);
    for (let old = ''; old !== JSON.stringify(s.who) + s.ball; await page.waitForTimeout(150)) { old = JSON.stringify(s.who) + s.ball; await page.waitForTimeout(150); s = await now(page); }
    assert(s.step === want, `after the step: ${s.step}`);
  }
  assert(s.who.every(([x, y], t) => Math.hypot(x - endOf(p)[t][0], y - endOf(p)[t][1]) < 1.5), 'not at the end after the last step'); await ctx.close();
});
test('two quick taps on Step are two steps', async () => {
  const p = PAGES.find(x => x.id === 'basketball_pick_and_roll'), { ctx, page } = await open(COMPUTER, address(p), { still: true });
  await page.click('#pl-step'); await page.click('#pl-step'); const s = await now(page); assert(s.step === '1' && moved(s) === 2, JSON.stringify(s)); await ctx.close();
});
test('who asked for less motion sees a picture that stays, and steps without gliding', async () => {
  const p = PAGES[0], { ctx, page } = await open(IPHONE, address(p), { still: true }); await page.waitForTimeout(800);
  let s = await now(page); assert(moved(s) === 0 && !s.step && s.faint === 0, 'it moves'); await page.click('#pl-step'); await page.click('#pl-step'); await page.waitForTimeout(60); s = await now(page); assert(moved(s) > 0, 'no step'); await ctx.close();
});
test('without JavaScript the whole play is there, and no button that does nothing', async () => {
  for (const size of [IPHONE, COMPUTER]) {
    const { ctx, page } = await open(size, address(PAGES[0]), { js: false }), box = await page.locator('.pl-board svg:visible').boundingBox();
    assert(box.width > 250 && box.height > 200 && !await page.locator('#pl-play').isVisible() && !await page.locator('#pl-step').isVisible(), JSON.stringify(box));
    assert(await page.locator('.pl-board svg:visible [data-a]').count() === byId(PAGES[0].id).objects.length && !await page.locator('.pl-board svg:visible [data-ball]').isVisible(), 'the drawing'); await ctx.close();
  }
});
test('nothing jumps while the page loads and the play runs', async () => {
  if (engine !== 'chromium') return;
  for (const size of [IPHONE, COMPUTER]) {
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: 'block' }); await ctx.route(u => u.origin !== BASE, r => r.abort()); const page = await ctx.newPage();
    await page.addInitScript(() => { window.shift = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.shift += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await page.goto(BASE + address(PAGES[2])); await page.waitForTimeout(3500); const v = await page.evaluate(() => window.shift); assert(v < 0.01, `${size}: ${v}`); await ctx.close();
  }
});
test('it fits every screen: nothing to push sideways, buttons for a thumb, the play in the first view', async () => {
  const pages = [['', '/plays/'], ...PAGES.map(p => [p.id, address(p)])];
  await Promise.all([SMALL, IPHONE, ANDROID, IPAD, COMPUTER].map(async size => {
    const { ctx, page } = await open(size, '/plays/', { still: true });
    for (const [id, at] of pages) {
      // The width of the screen, not of the page: a phone makes the page wider when something sticks out.
      await page.goto(BASE + at); if (size === SMALL) await page.addStyleTag({ content: '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' }); const s = await page.evaluate(W => { const box = q => { const e = [...document.querySelectorAll(q)].find(e => e.getClientRects().length); const r = e && e.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height]; };
        return { over: document.documentElement.scrollWidth - W, wide: [...document.querySelectorAll('body *')].filter(e => !e.closest('svg, .pl-fresh > div:last-child') && e.getClientRects().length && e.getBoundingClientRect().right > W + 1).map(e => `${e.tagName} ${e.className}`).slice(0, 4).join(', '), board: box('.pl-board'), play: box('#pl-play, #pl-watch'), step: box('#pl-step, #pl-watch'), go: box('.pl-go'), text: Math.min(...[...document.querySelectorAll('main p, main li')].map(e => parseFloat(getComputedStyle(e).fontSize))) }; }, size[0]);
      assert(s.over <= 0 && !s.wide, `${at} at ${size}: ${s.over} px too wide, ${s.wide}`); assert(s.text >= 13, `${at}: ${s.text} px text`);
      if (!id) continue;
      for (const b of [s.play, s.step, s.go]) assert(b[2] >= 44 && b[3] >= 44, `${at} at ${size}: a button of ${b.slice(2)}`);
      assert(byPage(id).rotation || s.board[1] + s.board[3] * 0.5 < size[1], `${at} at ${size}: the play starts at ${s.board[1]}, ${s.board[3]} high`);
    }
    await ctx.close();
  }));
});
test('the button opens exactly this play, for a new visitor, with nothing over it', async () => {
  for (let i = 0; i < PAGES.length; i += 5) await Promise.all(PAGES.slice(i, i + 5).map(async p => {
    const { ctx, page } = await open(COMPUTER, address(p)); await page.click('.pl-go'); await page.waitForURL(/\/app/);
    await page.waitForFunction(() => document.querySelector('.player-token') && state.objects.length, null, { timeout: 9000 }).catch(() => {}); await page.waitForTimeout(900);
    const s = await page.evaluate(() => ({ court: state.courtId, arrows: state.objects.map(o => o.points), labels: [...document.querySelectorAll('.player-token')].map(t => t.innerText.trim()).filter(Boolean), over: [...document.querySelectorAll('.modal-backdrop.open')].map(m => m.id) })), play = byId(p.id);
    assert(s.court === play.courtId && JSON.stringify(s.arrows) === JSON.stringify(play.objects.map(o => o.points)), `${p.id}: ${s.court}, ${JSON.stringify(s.arrows)}`);
    assert(play.tokens.every(t => s.labels.includes(t.label)) && !s.over.length, `${p.id}: ${s.labels}, over it: ${s.over}`); await ctx.close();
  }));
});
test('the button is counted with the play, and sent only after Accept', async () => {
  const p = PAGES[1];
  for (const [choice, sent] of [['yes', true], ['no', false]]) {
    const { ctx, page, asked } = await open(IPHONE, address(p), { choice }); await page.evaluate(() => addEventListener('click', e => { if (e.target.closest('a[href]')) e.preventDefault(); }));
    await page.click('.pl-go'); const got = await page.evaluate(() => dataLayer.map(a => [...a]).filter(a => a[0] === 'event' && a[1] === 'play_page_open').map(a => a[2].play_id).join());
    assert(got === p.id, got); assert(asked.some(u => /googletagmanager/.test(u)) === sent && !asked.some(u => /facebook/.test(u)), `${choice}: ${asked}`); await ctx.close();
  }
});

const only = process.argv[2], WANTED = (process.env.ENGINES || 'chromium,webkit').split(',');
const IN_BROWSER = tests.findIndex(t => /starts by itself/.test(t.name));
let failed = 0, ran = 0;
const run = async (list, tag) => { for (const t of list) { if (only && !t.name.includes(only)) continue; ran++; const t0 = Date.now(); try { await t.fn(); console.log(`  ✓ ${tag}${t.name} (${Date.now() - t0} ms)`); } catch (e) { failed++; console.log(`  ✗ ${tag}${t.name}\n      ${String(e.message).slice(0, 600)}`); } } };
await run(tests.slice(0, IN_BROWSER), '');
for (engine of WANTED) {
  try { browser = await pw[engine].launch(); } catch (e) { if (engine === 'chromium' || process.env.CI) throw e; console.log(`  – ${engine} is not here`); continue; }
  const queue = tests.slice(IN_BROWSER); await Promise.all([1, 2, 3].map(async () => { for (let t; (t = queue.shift());) await run([t], `[${engine}] `); })); await browser.close();
}
srv.close(); console.log(`\n${ran - failed}/${ran} passed`); process.exit(failed ? 1 : 0);
