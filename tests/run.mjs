/**
 * tests/run.mjs — runs every test file, one after the other, and lists the
 * files that failed at the end. Fails if any of them did.
 *
 * A new file in tests/ is picked up by itself.
 *
 * Usage:  node tests/run.mjs [folder]     node tests/run.mjs --list
 *
 * GitHub runs the files in parts, side by side (.github/workflows/smoke.yml):
 *   node tests/run.mjs --part=2/8 --report=2.json     one part
 *   node tests/run.mjs --check=<folder> --parts=8     did the parts run everything once?
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const args = process.argv.slice(2);
const option = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const folder = args.find(a => !a.startsWith('--'));
const dir = folder ? path.resolve(folder) : path.dirname(SELF);

// smoke.mjs takes as long as all the others together, so it goes last.
const files = fs.readdirSync(dir)
  .filter(f => f.endsWith('.mjs') && path.join(dir, f) !== SELF)
  .sort((a, b) => (a === 'smoke.mjs') - (b === 'smoke.mjs') || a.localeCompare(b));
if (args.includes('--list')) { console.log(files.join('\n')); process.exit(0); }

// ── The parts ────────────────────────────────────────────────────────────────
// How long the slow files take on GitHub, in seconds. It only decides which part
// a file goes to: one that is not here, or takes longer by now, still runs.
const SECONDS = {
  'smoke.mjs': 435, 'watch-window.mjs': 310, 'paywall-recovery.mjs': 285, 'match-day-app.mjs': 220, 'phone-bars.mjs': 190, 'plays.mjs': 185,
  'who-is-on.mjs': 175, 'toolbar-tidy.mjs': 150, 'cookie-choice.mjs': 130, 'phone-board.mjs': 120, 'play-shared.mjs': 240, 'first-use.mjs': 110,
  'follow-links.mjs': 100, 'website-order.mjs': 90, 'install-banner.mjs': 80, 'keep-drawings.mjs': 70, 'player-menu.mjs': 70, 'windows.mjs': 70,
  'double-purchase.mjs': 60, 'session-builder.mjs': 60, 'plays-button.mjs': 55, 'session-words.mjs': 45, 'tell-moving-plays.mjs': 55, 'account-plays.mjs': 50,
  'one-position.mjs': 50, 'pending-checkout.mjs': 50, 'free-share.mjs': 45, 'google-first-tap.mjs': 45, 'large-courts.mjs': 45, 'open-court.mjs': 45,
  'paywall-signin.mjs': 45, 'session-run.mjs': 45, 'two-free-plays.mjs': 45, 'club-look.mjs': 40, 'first-visit.mjs': 40, 'first-ten-seconds.mjs': 100, 'session-example.mjs': 75, 'free-moving-play.mjs': 150, 'free-session.mjs': 80, 'way-to-pro.mjs': 45, 'find-session.mjs': 150, 'play-into-training.mjs': 90, 'free-tools.mjs': 40, 'example-trainings.mjs': 60, 'planner-pages.mjs': 60, 'yearly-first.mjs': 60,
  'match-day-board.mjs': 90, 'phase-bar.mjs': 35, 'session-share.mjs': 60, 'undo.mjs': 35, 'fast-start.mjs': 30, 'match-day.mjs': 30,
  'moving-plays.mjs': 30, 'password-eye.mjs': 30, 'board-draft.mjs': 25, 'clear-and-reachable.mjs': 25, 'login-focus.mjs': 25,
  'match-day-next.mjs': 40, 'match-day-sheet.mjs': 25, 'match-day-sports.mjs': 25, 'match-day-rugby.mjs': 25, 'match-day-lines.mjs': 25, 'match-day-volleyball.mjs': 20, 'match-day-pages.mjs': 60, 'pe-page.mjs': 25, 'signed-in.mjs': 25, 'click-ids.mjs': 20, 'library.mjs': 20, 'small-phones.mjs': 20,
  'watch-steps.mjs': 20, 'auth-domain.mjs': 15, 'contrast.mjs': 15, 'easier-editing.mjs': 15, 'homepage.mjs': 15, 'player-size.mjs': 15,
  'rotation.mjs': 40, 'works-offline.mjs': 15,
};
const SMOKE_PIECES = 3;   // smoke.mjs reads which piece to run from PART

// times.json has what the files usually took there, the middle one of eight runs: the longest
// says more about a slow machine than about the file, and the parts come out uneven. It counts
// before the list above, which is for a new file until its time is measured.
Object.assign(SECONDS, JSON.parse(fs.readFileSync(path.join(path.dirname(SELF), 'times.json'), 'utf8')));

const everything = files.flatMap(f => f === 'smoke.mjs'
  ? Array.from({ length: SMOKE_PIECES }, (_, i) => ({ name: `${f} ${i + 1}/${SMOKE_PIECES}`, file: f, piece: `${i + 1}/${SMOKE_PIECES}`, seconds: SECONDS[f] / SMOKE_PIECES }))
  : [{ name: f, file: f, seconds: SECONDS[f] || 2 }]);

// The slowest first, each to the part that has the least to do so far.
function split(count) {
  const parts = Array.from({ length: count }, () => ({ seconds: 0, items: [] }));
  for (const item of [...everything].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name))) {
    const p = parts.reduce((least, x) => (x.seconds < least.seconds ? x : least));
    p.items.push(item); p.seconds += item.seconds;
  }
  return parts.map(p => p.items);
}

// ── The check at the end ─────────────────────────────────────────────────────
if (option('check')) {
  const count = Number(option('parts'));
  const problems = [], ran = [], took = {}, minutes = [];
  for (let i = 1; i <= count; i++) {
    let r;
    try { r = JSON.parse(fs.readFileSync(path.join(option('check'), `${i}.json`), 'utf8')); }
    catch { problems.push(`part ${i} left no report`); continue; }
    if (r.part !== i || r.of !== count) problems.push(`the report of part ${i} is from part ${r.part} of ${r.of}`);
    if (!r.ran.length) problems.push(`part ${i} ran nothing`);
    minutes.push(Math.round(r.ran.reduce((m, x) => m + x.seconds, 0) / 60));
    for (const x of r.ran) { const f = x.name.split(' ')[0]; took[f] = (took[f] || 0) + x.seconds; ran.push(x.name); if (!x.passed) problems.push(`${x.name} failed`); }
  }
  for (const name of new Set([...everything.map(x => x.name), ...ran])) {
    const times = ran.filter(x => x === name).length;
    if (times !== 1 || !everything.some(x => x.name === name)) problems.push(`${name} ran ${times} times`);
  }
  if (!count || !files.length) problems.push('nothing to check');
  // Enough slow files that count as quick ones, and a part runs out of time.
  const slow = Object.entries(took).filter(([f, s]) => s > 40 && s > 2 * (SECONDS[f] || 2)).map(([f, s]) => `${f} ${s} s`);
  if (slow.length) console.log(`Slower than planned, tests/times.json needs the new times: ${slow.join(', ')}`);
  console.log(`Minutes of each part: ${minutes.join(', ')}`);
  if (Math.max(...minutes) >= 20) console.log('A part comes near its limit: take one part more in .github/workflows/smoke.yml');
  console.log(problems.length ? `Not everything passed:\n${problems.map(p => `  ✗ ${p}`).join('\n')}` : `All ${files.length} files passed, in ${count} parts`);
  process.exit(problems.length ? 1 : 0);
}

// ── The run ──────────────────────────────────────────────────────────────────
const [part, of] = (option('part') || '').split('/').map(Number);
const items = option('part') ? split(of)[part - 1] || [] : files.map(f => ({ name: f, file: f }));
const failed = [], ran = [];
for (const { name, file, piece } of items) {
  console.log(`\n── ${name}`);
  const started = Date.now();
  const r = spawnSync(process.execPath, [path.join(dir, file)], { stdio: 'inherit', env: { ...process.env, PART: piece || '' } });
  const seconds = Math.round((Date.now() - started) / 1000);
  ran.push({ name, passed: r.status === 0, seconds });
  if (r.status !== 0) failed.push(`${name} (${r.signal || (r.error ? r.error.message : `exit code ${r.status}`)}, ${seconds} s)`);
}
if (option('report')) fs.writeFileSync(option('report'), JSON.stringify({ part, of, ran }, null, 1));

console.log('\n══════════════════════════════════════');
if (!items.length) console.log(`No test files in ${dir}`);
else if (!failed.length) console.log(`All ${items.length} files passed`);
else console.log(`${failed.length} of ${items.length} files failed:\n${failed.map(f => `  ✗ ${f}`).join('\n')}`);
process.exit(items.length && !failed.length ? 0 : 1);
