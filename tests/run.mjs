/**
 * tests/run.mjs — runs every test file, one after the other, and lists the
 * files that failed at the end. Fails if any of them did.
 *
 * A new file in tests/ is picked up by itself.
 *
 * Usage:  node tests/run.mjs [folder]     node tests/run.mjs --list
 *
 * GitHub runs the files in parts, side by side (.github/workflows/smoke.yml):
 *   node tests/run.mjs --part=2/5 --report=2.json     one part
 *   node tests/run.mjs --check=<folder> --parts=5     did the parts run everything once?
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
  'smoke.mjs': 430, 'paywall-recovery.mjs': 280, 'cookie-choice.mjs': 115, 'click-ids.mjs': 40, 'fast-start.mjs': 45, 'phone-board.mjs': 110, 'phone-bars.mjs': 120, 'free-share.mjs': 70, 'windows.mjs': 60, 'one-position.mjs': 60,
  'double-purchase.mjs': 60, 'match-day-app.mjs': 120, 'match-day-board.mjs': 90, 'match-day-sports.mjs': 25, 'match-day-volleyball.mjs': 20, 'match-day-lines.mjs': 25, 'match-day-rugby.mjs': 25, 'withdrawal.mjs': 60, 'google-first-tap.mjs': 45, 'paywall-signin.mjs': 45,
  'pending-checkout.mjs': 45, 'who-is-on.mjs': 110, 'player-menu.mjs': 75, 'first-use.mjs': 90, 'board-draft.mjs': 25, 'saved-plays.mjs': 25, 'account-plays.mjs': 60, 'first-visit.mjs': 60, 'shared-play.mjs': 20, 'undo.mjs': 25, 'moving-plays.mjs': 60, 'phase-bar.mjs': 45, 'large-courts.mjs': 70, 'follow-links.mjs': 60, 'plays.mjs': 95, 'rotation.mjs': 40, 'small-phones.mjs': 25, 'watch-steps.mjs': 60, 'watch-window.mjs': 100, 'easier-editing.mjs': 50, 'player-size.mjs': 20, 'club-look.mjs': 35, 'signed-in.mjs': 40, 'free-tools.mjs': 45, 'sign-in-form.mjs': 25, 'auth-domain.mjs': 20, 'install-banner.mjs': 60,
};
const SMOKE_PIECES = 3;   // smoke.mjs reads which piece to run from PART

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
  const problems = [], ran = [];
  for (let i = 1; i <= count; i++) {
    let r;
    try { r = JSON.parse(fs.readFileSync(path.join(option('check'), `${i}.json`), 'utf8')); }
    catch { problems.push(`part ${i} left no report`); continue; }
    if (r.part !== i || r.of !== count) problems.push(`the report of part ${i} is from part ${r.part} of ${r.of}`);
    if (!r.ran.length) problems.push(`part ${i} ran nothing`);
    for (const x of r.ran) { ran.push(x.name); if (!x.passed) problems.push(`${x.name} failed`); }
  }
  for (const name of new Set([...everything.map(x => x.name), ...ran])) {
    const times = ran.filter(x => x === name).length;
    if (times !== 1 || !everything.some(x => x.name === name)) problems.push(`${name} ran ${times} times`);
  }
  if (!count || !files.length) problems.push('nothing to check');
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
