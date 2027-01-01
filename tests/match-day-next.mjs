// Match Day, who starts in the next match: a player who is behind from the last matches
// comes into the start, where it makes the shares fairer and where he can play. The coach
// sees it, can go back, and is asked where nobody knows.
//
// The rules in Node, then the page in Chromium and WebKit.
//
// Run: node tests/match-day-next.mjs [part of a test name]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as T from '../match-day/teams.mjs';
import * as H from '../match-day/past.mjs';
import { inputOf, lengthOf, schedule, secondKeeper } from '../match-day/schedule.mjs';
import { packTeam, unpackTeam } from '../match-day/carry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = [];
const test = (name, fn, only) => tests.push({ name, fn, only });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);

const ALL = 'Ada Bea Cleo Dia Eve Fay Gia Hana Ida Jo Kim Lou May Nia Ola Pip Quinn Rae Sam Tess'.split(' '), SAT = '2027-01-02', NEXT = '2027-01-09', THIRD = '2027-01-16';
const named = (game, names) => T.setText(T.setGame(T.fresh(), game), names.join('\n')), team = (game, n) => named(game, ALL.slice(0, n));
const mins = s => Object.fromEntries(schedule(s).players.map(p => [p.name, p.total]));
const next = (past, s, names, day, auto = true) => H.withLast(past, T.setText(auto ? H.nextStart(s) : s, names.join('\n')), day);
// How far the one who had least is behind the others, in turns.
function behind(past, s) { const all = H.pastTable(past, T.GAMES[s.game].sport, s.names).rows.filter(r => r.here && r.fair).map(r => r.ahead); return (all.reduce((a, b) => a + b, 0) / all.length - Math.min(...all)) / lengthOf(s); }
function season(game, n, { matches = 3, auto = true, missing = false } = {}) {
  let s = team(game, n), past = H.noPast(), swaps = 0;
  for (let m = 0; m < matches; m++) { const day = `2027-02-0${m + 1}`; if (m) { past = H.nextPast(past); s = next(past, s, ALL.slice(0, n).filter((_, i) => !(missing && i === (m * 3 + n - 2) % n)), day, auto); swaps += s.starts?.moved.length ?? 0; } assert(T.isState(s), 'no state'); past = H.keepPast(past, s, day); }
  return { s, past, swaps, worst: behind(past, s) };
}

// ── The rule ─────────────────────────────────────────────────────────────────
test('the example of netball: ten players, then nine; who sat at the start of the first match is not behind after three', () => {
  let s = team('netball', 10), past = H.keepPast(H.noPast(), s, SAT); same([mins(s).Hana, mins(s).Jo], [20, 20], 'the first match'); const nine = ALL.slice(0, 9);
  for (const [day, auto, want] of [[NEXT, false, 30], [NEXT, true, 40]]) same(mins(next(H.nextPast(past), s, nine, day, auto)).Hana, want, auto ? 'now' : 'before');
  s = next(past = H.nextPast(past), s, nine, NEXT); same([H.newInStart(s), H.whoGetsMore(s, ['Hana'])], [{ on: ['Hana'], off: ['Ada'] }, { more: ['Hana'], same: [], less: [] }], 'Hana starts'); past = H.keepPast(past, s, NEXT);
  s = next(past = H.nextPast(past), s, nine, THIRD); past = H.keepPast(past, s, THIRD); assert(behind(past, s) < 0.5, `${behind(past, s)} turns behind`);
});
for (const game of ['netball', 'handball', 'lacrosse', '9v9', '7v7', '11v11', '5v5', 'futsal', 'hockey_7v7']) test(`three and six matches, ${game}: odd and even numbers, and with somebody missing nobody is more than one turn behind`, () => {
  const size = team(game, 1).court.length; let better = 0;
  for (const more of [1, 2, 3, 4, 5]) for (const missing of [false, true]) if (!missing || more > 1) for (const matches of [3, 6]) { const o = { matches, missing }, now = season(game, size + more, o), old = season(game, size + more, { ...o, auto: false }), what = `${size + more} players, ${matches} matches${missing ? ', one missing' : ''}`;
    assert(now.worst <= 1 && now.worst <= old.worst + 1e-9, `${what}: ${now.worst.toFixed(2)} turns, before ${old.worst.toFixed(2)}`); if (now.worst < old.worst - 0.2) better++; }
  if (/netball|handball|7v7$/.test(game) && game !== 'hockey_7v7') assert(better, 'it never helps');
});
test('when nobody is behind, or the switch is off, the start and the plan are as they were', () => {
  for (const [game, n] of [['5v5', 10], ['9v9', 13], ['handball', 9]]) { const s = team(game, n), past = H.nextPast(H.keepPast(H.noPast(), s, SAT)), now = H.withLast(past, H.nextStart(s), NEXT); same([now.court, now.bench, now.owed, inputOf(now)], [s.court, s.bench, undefined, inputOf(s)], game); }
  const s = team('7v7', 8), past = H.nextPast(H.setPastMinutes(H.keepPast(H.noPast(), s, SAT), 1, 'Hana', 0)), now = H.withLast(past, H.nextStart(s), NEXT), off = H.shareLast(past, now, NEXT, false); assert(now.court.join() !== s.court.join(), 'nobody moved'); same([off.court, off.bench], [s.court, s.bench], 'off'); same(H.shareLast(past, off, NEXT, true).court, now.court, 'on again'); assert(H.withLast(past, now, NEXT) === now, 'not twice the same');
});
test('the goalkeeper stays in goal, and the one of the second half is not moved into the field', () => {
  for (const changes of [false, true]) for (const game of ['7v7', 'handball', '9v9']) for (const more of [1, 2, 3]) { const s = { ...team(game, team(game, 1).court.length + more), keeperChanges: changes }; let past = H.keepPast(H.noPast(), s, SAT); for (const p of s.bench) past = H.setPastMinutes(past, 1, p, 0);
    const now = H.withLast(H.nextPast(past), H.nextStart(s), NEXT); same([now.court[0], changes && secondKeeper(now)], [s.court[0], changes && secondKeeper(s)], `${game} ${more} ${changes}`); }
});
test('nobody is moved to a place he has not had: that is proposed, and the coach says yes', () => {
  const s = team('netball', 8); let past = H.nextPast(H.keepPast(H.noPast(), s, SAT)); past = { ...past, matches: past.matches.map(({ places, ...m }) => m) };   // kept before this version
  for (const p of s.bench) past = H.setPastMinutes(past, 1, p, 0); const now = H.withLast(past, H.nextStart(s), NEXT), ask = H.proposal(past, now, NEXT); same([now.court, now.starts.moved], [s.court, []], 'not by itself'); assert(ask?.on === 'Hana' && s.court.includes(ask.off) && T.spotsOf(s)[s.court.indexOf(ask.off)][0] === ask.place, JSON.stringify(ask));
  const yes = H.withLast(past, H.agree(now, ask), NEXT); same([H.newInStart(yes), yes.court.indexOf('Hana'), T.isState(yes)], [{ on: ['Hana'], off: [ask.off] }, s.court.indexOf(ask.off), true], 'yes'); same(H.proposal(past, T.ownStart(now), NEXT), null, 'a line-up of his own is not asked about');
  const only = { ...past, matches: past.matches.map(m => ({ ...m, places: m.players.map(([n]) => (n === 'Hana' ? ['WD'] : [])) })) }; same(H.withLast(past = only, H.nextStart(s), NEXT).court.indexOf('Hana'), 2, 'to the place she had');
});
test('rugby: nobody without a tick comes into the front row', () => {
  let s = named('rugby_7', ALL.slice(0, 8)); for (const n of ALL.slice(0, 3)) for (const r of ['prop', 'hooker']) s = T.setTick(s, n, r, true); let past = H.keepPast(H.noPast(), s, SAT); past = { ...past, matches: past.matches.map(m => ({ ...m, places: m.players.map(() => ['1', '2', '3', '4', '5', '6', '7']) })) }; for (const p of s.bench) past = H.setPastMinutes(past, 1, p, 0);
  const now = H.withLast(H.nextPast(past), H.nextStart(s), NEXT); same([now.court.slice(0, 3), T.isState(now), now.starts.moved.length > 0], [ALL.slice(0, 3), true, true], 'front row');
});
test('who is missing, a new formation: the old line-up is changed, and the start is found again; the coach’s own stays', () => {
  const s = team('9v9', 11), only = s.bench[0]; let past = H.keepPast(H.noPast(), s, SAT); past = H.nextPast(H.setPastMinutes(past, 1, only, 0)); const now = H.withLast(past, H.nextStart(s), NEXT), [[on, off]] = now.starts.moved; same(on, only, 'who starts');
  const gone = H.withLast(past, T.setText(now, s.names.filter(n => n !== on).join('\n')), NEXT); same([gone.court, gone.starts.moved], [T.setText(s, gone.text).court, []], `without ${on}`); assert(gone.court.includes(off), `${off} sits for nobody`);
  const other = H.withLast(past, T.setFormation(now, '3-3-2'), NEXT); same(T.oldStart(other).court, T.setFormation(s, '3-3-2').court, 'formation'); same(H.withLast(past, T.setText(now, now.text.replace(on, 'Zoe')), NEXT).names.includes('Zoe'), true, 'another name');
  const own = T.swap(now, { court: 3 }, { bench: 1 }); same([own.starts, H.withLast(past, own, NEXT).court], [undefined, own.court], 'his own'); same(H.withLast(past, T.setText(own, `${own.text}\nZoe`), NEXT).court, own.court, 'his own, with one more');
});
test('into the app it comes along, what is broken is refused, and a kept plan stays as it was played', () => {
  const s = team('7v7', 8); let past = H.setPastMinutes(H.keepPast(H.noPast(), s, SAT), 1, 'Hana', 0); const now = H.withLast(H.nextPast(past), H.nextStart(s), NEXT); assert(now.starts.moved.length, 'nobody moved'); const back = unpackTeam(packTeam(now)); same([back.starts, back.court, back.bench], [now.starts, now.court, now.bench], 'team');
  same(H.unpackPast(H.packPast(past, 'football')).matches, past.matches, 'places'); same([{ moved: [['Hana', 'Nobody']], ok: [] }, { moved: 1, ok: [] }, null, { moved: [] }].map(starts => T.isState({ ...now, starts })), [false, false, false, false], 'broken');
  const bad = JSON.parse(H.writePast(past)); bad.matches[0].places = 'GK'; same([H.readPast(JSON.stringify(bad)).matches.length, H.readPast(JSON.stringify(bad)).matches[0].places], [1, undefined], 'places that are none');
  past = H.keepPast(H.nextPast(past), now, NEXT); same(H.pastOf(past, now, NEXT), 'kept', 'kept'); assert(H.withLast(H.setPastMinutes(past, 2, 'Ada', 0), now, NEXT) === now, 'the plan that was played has changed');
});
test('a player is only said to get more when this plan gives more than a fair share', () => {
  const s = team('netball', 9), past = H.nextPast(H.keepPast(H.noPast(), team('netball', 10), SAT)), old = next(past, team('netball', 10), ALL.slice(0, 9), NEXT, false); same([H.farBehind(past, old, NEXT), H.whoGetsMore(old, ['Hana'])], [['Hana'], { more: [], same: ['Hana'], less: [] }], 'the old start'); assert(s.names.length === 9, 'nine');
});

// ── The page ─────────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
}, 'browser');
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`, LAST = 'courtdraw_match_day_last', pw = createRequire(import.meta.url)('playwright');
async function open(b, { size: [width, height] = [390, 664], to = '/match-day/?sport=netball', day = SAT, blocked = false } = {}) {
  const phone = width < 900, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  await ctx.addInitScript(([no, stop]) => { if (!localStorage.getItem('courtdraw_privacy_choice')) localStorage.setItem('courtdraw_privacy_choice', no); if (stop) { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.endsWith('_last')) throw new DOMException('full', 'QuotaExceededError'); set.call(this, k, v); }; } }, [JSON.stringify({ v: 1, choice: 'no', at: new Date().toISOString() }), blocked]);
  const asked = []; await ctx.route(u => u.origin !== BASE, r => { asked.push(r.request().url()); r.abort(); });
  const p = await ctx.newPage(); p.asked = asked; p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(8000); await p.clock.install({ time: new Date(`${day}T15:00:00`) }); await p.goto(BASE + to); return { ctx, p };
}
const ready = p => p.waitForFunction(() => document.querySelector('#making').hidden && document.querySelectorAll('#changes li').length > 0), plan = async p => { if (p.viewportSize().width < 900) await p.click('.steps [data-go="plan"]'); await ready(p); };
const typed = async (p, n) => { await p.fill('#names', (Array.isArray(n) ? n : ALL.slice(0, n)).join('\n')); await plan(p); }, said = p => p.textContent('#say'), stored = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), LAST), on = (p, day) => p.clock.setFixedTime(new Date(`${day}T15:00:00`));
const table = p => p.$$eval('#past-table tbody tr:not(.fix)', all => all.map(tr => [...tr.children].map(x => (x.tagName === 'TH' ? x.querySelector('span').textContent : x.textContent)).join(' '))), keepButtons = async p => [await p.isVisible('#keep-match') ? await p.textContent('#keep-match') : '', await p.isVisible('#next-match')];

const nine = ALL.slice(0, 9), LINE = 'Hana starts this time, Ada is on the bench.', starters = p => p.$$eval('#men button b', all => all.map(b => b.textContent)), to = (p, step) => (p.viewportSize().width < 900 ? p.click(`.steps [data-go="${step}"]`) : null);
const hana = p => p.$$eval('#minutes-of li', all => all.map(li => [li.querySelector('.name').firstChild.textContent, parseFloat(li.querySelector('.min').textContent)]).find(x => x[0] === 'Hana')[1]);
async function second(b, o) { const x = await open(b, o), { p } = x; await typed(p, ALL.slice(0, 10)); await p.click('#keep-match'); await on(p, NEXT); return x; }
test('the next match without Jo: the page says who starts, in the line-up and in the plan, and there is a way back', async b => {
  for (const size of [[390, 664], [1280, 800]]) { const { ctx, p } = await second(b, { size }), wide = size[0] > 900; await p.click('#next-match'); await p.fill('#names', nine.join('\n')); assert((await said(p)).includes(LINE), `said: ${await said(p)}`);
    if (!wide) { await to(p, 'line-up'); same(await p.textContent('#start-words'), LINE, 'in the line-up'); } assert((await starters(p))[0] === 'Hana', 'the line-up'); await plan(p); same([await p.textContent('#start-words'), await p.textContent('#even-words'), await hana(p), await p.isVisible('#ask-yes')], [`${LINE} Change it in ${wide ? 'the line-up' : 'step 2'}.`, 'Less so far: Hana. They get more where it fits.', 40, false], 'in the plan');
    await p.click('#start-old'); await ready(p); same([await p.isVisible('#start-box'), await hana(p), await p.textContent('#even-words')], [false, 30, 'Less so far: Hana. Hana gets the same as the others this time.'], 'the old line-up'); assert((await starters(p))[0] === 'Ada' || !wide, 'Ada starts'); assert(await p.evaluate(() => document.activeElement.id === 'even-on'), 'where the keyboard is');
    await p.click('#undo'); await ready(p); same([(await p.textContent('#start-words')).startsWith(LINE), await hana(p)], [true, 40], 'undo'); await p.reload(); await ready(p); same([await p.isVisible('#start-words'), await hana(p)], [true, 40], 'after a reload');
    await p.uncheck('#even-on'); await ready(p); same([await p.isVisible('#start-box'), await hana(p)], [false, 30], 'the switch is off'); await p.check('#even-on'); await ready(p); same(await hana(p), 40, 'on again'); await p.click('#keep-match'); same(await p.isVisible('#start-box'), false, 'a match that was played'); same(p.errors, [], 'errors'); await ctx.close(); }
}, 'browser');
test('the coach moves somebody: the line-up is his own, and nothing is changed in it any more', async b => {
  const { ctx, p } = await second(b); await p.click('#next-match'); await p.fill('#names', nine.join('\n')); await to(p, 'line-up'); await p.click('#men button >> nth=0'); await p.click('#bench button >> nth=0'); const own = await starters(p); same(await p.isVisible('#start-box'), false, 'the line'); await to(p, 'match'); await p.fill('#names', [...nine, 'Zoe'].join('\n')); await to(p, 'line-up'); same(await starters(p), own, 'his own'); await ctx.close();
}, 'browser');
test('the next week without the button: another list is the next match too', async b => {
  const { ctx, p } = await second(b); await p.reload(); await to(p, 'match'); await p.fill('#names', nine.join('\n')); await plan(p); same([await p.textContent('#start-words'), await hana(p)], [`${LINE} Change it in step 2.`, 40], 'without the button'); await ctx.close();
}, 'browser');
test('where nobody knows if she can play there, the page asks, and does it after a yes', async b => {
  const { ctx, p } = await second(b); await p.evaluate(k => { const x = JSON.parse(localStorage.getItem(k)); for (const m of x.matches) delete m.places; localStorage.setItem(k, JSON.stringify(x)); }, LAST); await p.reload(); await p.click('#next-match'); await p.fill('#names', nine.join('\n')); await plan(p); const words = await p.textContent('#ask-words');
  assert(/^Fairer: Hana starts as GK, and Ada is on the bench\. Can Hana play there\?$/.test(words), words); same([await p.isVisible('#start-words'), await hana(p)], [false, 30], 'nothing is done yet'); await p.click('#ask-yes'); await ready(p); same([await p.textContent('#start-words'), await hana(p), await p.isVisible('#ask-yes')], [`${LINE} Change it in step 2.`, 40, false], 'after the yes'); await p.click('#undo'); await ready(p); same([await p.isVisible('#ask-yes'), await hana(p)], [true, 30], 'undo'); same(p.errors, [], 'errors'); await ctx.close();
}, 'browser');
test('it fits: 320, a folded Duo, iPad and computer, long names, large text', async b => {
  for (const [size, font] of [[[320, 568], 100], [[320, 568], 150], [[540, 720], 100], [[820, 1106], 100], [[1280, 800], 100]]) { const { ctx, p } = await open(b, { size }), long = ALL.slice(0, 10).map(n => `${n} Featherstonehaugh-Smith`.slice(0, 30)); if (font > 100) await p.addStyleTag({ content: `html { font-size: ${font}% }` });
    await typed(p, long); await p.click('#keep-match'); await on(p, NEXT); await p.click('#next-match'); await p.fill('#names', long.slice(0, 9).join('\n')); if (font > 100) await p.addStyleTag({ content: `html { font-size: ${font}% }` });
    for (const step of ['line-up', 'plan']) { await to(p, step); if (step === 'plan') await ready(p); const r = await p.evaluate(() => ({ seen: (() => { const rgb = c => c.match(/[\d.]+/g).map(Number), light = c => { const [r, g, b] = rgb(c).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, b = document.querySelector('#start-old'); let box = b; while (box && (rgb(getComputedStyle(box).backgroundColor)[3] ?? 1) === 0) box = box.parentElement; const [x, y] = [light(getComputedStyle(b).color), light(box ? getComputedStyle(box).backgroundColor : 'rgb(10, 22, 40)')].sort((m, n) => n - m); return Math.round((x + 0.05) / (y + 0.05) * 10) / 10; })(), wide: document.documentElement.scrollWidth > innerWidth + 1, b: [...document.querySelectorAll('#start-box button')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return r.height >= 43.5 && r.left >= 0 && r.right <= innerWidth + 0.5; }) })); same([r.wide, r.b, r.seen >= 4.5], [false, [true], true], `${size} ${font} ${step}, contrast ${r.seen}`); } await ctx.close(); }
}, 'browser');

const only = process.argv[2];
let bad = 0, ran = 0;
const run = tests.filter(t => !only || t.name.includes(only));
const report = (ok, name, e) => { ran++; if (!ok) bad++; console.log(`${ok ? '  ✓' : '  ✗'} ${name}${ok ? '' : '\n      ' + e.message.split('\n').slice(0, 3).join(' ').slice(0, 600)}`); };
for (const t of run.filter(t => !t.only)) try { await t.fn(); report(1, t.name); } catch (e) { report(0, t.name, e); }
for (const engine of run.some(t => t.only) ? (process.env.ENGINES || 'chromium,webkit').split(',') : []) {
  let b;
  try { b = await pw[engine].launch(); } catch (e) { if (process.env.CI) { report(0, engine, e); } else console.log(`  – ${engine} is not here`); continue; }
  for (const t of run.filter(t => t.only)) try { await t.fn(b, engine); report(1, `${engine}: ${t.name}`); } catch (e) { report(0, `${engine}: ${t.name}`, e); }
  await b.close();
}
srv.close();
console.log(`\n${ran - bad}/${ran} passed`);
process.exit(bad ? 1 : 0);
