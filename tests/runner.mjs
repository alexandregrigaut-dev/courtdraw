/**
 * tests/runner.mjs — `npm test` runs every file, and still fails if one fails.
 *
 * It used to stop at the first file that failed, so one red test hid the
 * result of every file after it.
 *
 * On GitHub the files run in parts, side by side. Together the parts must run
 * everything once, and the last job must notice a part that is missing.
 *
 * Usage:  node tests/runner.mjs
 */
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN  = path.join(HERE, 'run.mjs');
const assert = (c, m) => { if (!c) throw new Error(m); };
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

function run(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-'));
  for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), body);
  try {
    const r = spawnSync(process.execPath, [RUN, dir], { encoding: 'utf8' });
    return { code: r.status, out: r.stdout + r.stderr };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const summary = out => out.slice(out.lastIndexOf('══'));

test('every file runs, and all the failed ones are listed at the end', () => {
  const { code, out } = run({
    'a.mjs': 'console.log("a ran"); process.exit(1)',
    'b.mjs': 'console.log("b ran")',
    'c.mjs': 'console.log("c ran"); throw new Error("crash")',
    'd.mjs': 'console.log("d ran"); process.kill(process.pid, "SIGKILL")',
    'smoke.mjs': 'console.log("smoke ran")',
  });
  for (const f of ['a', 'b', 'c', 'd', 'smoke']) assert(out.includes(`${f} ran`), `${f} did not run:\n${out}`);
  const end = summary(out);
  for (const f of ['a.mjs', 'c.mjs', 'd.mjs']) assert(end.includes(f), `${f} is not in the list:\n${end}`);
  for (const f of ['b.mjs', 'smoke.mjs']) assert(!end.includes(f), `${f} passed, but is in the list:\n${end}`);
  assert(end.includes('3 of 5 files failed'), end);
  assert(code === 1, `exit code ${code}`);
});

test('one failure is enough to fail, also when the last file passes', () => {
  assert(run({ 'a.mjs': 'process.exit(1)', 'z.mjs': '' }).code === 1, 'it passed');
});

test('it passes when every file passes', () => {
  const { code, out } = run({ 'a.mjs': '', 'b.mjs': '' });
  assert(code === 0 && summary(out).includes('All 2 files passed'), `${code}\n${out}`);
});

test('no test file at all is a failure', () => {
  assert(run({}).code === 1, 'it passed');
});

test('npm test starts it, for every file in tests/', () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'package.json'), 'utf8'));
  assert(scripts.test === 'node tests/run.mjs', scripts.test);
  assert(!scripts.posttest && !scripts.pretest, 'npm would skip a posttest after a failure');
  const list = execFileSync(process.execPath, [RUN, '--list'], { encoding: 'utf8' }).trim().split('\n');
  const all = fs.readdirSync(HERE).filter(f => f.endsWith('.mjs') && f !== 'run.mjs');
  assert(list.length === all.length && all.every(f => list.includes(f)), `listed ${list.length} of ${all.length}`);
  assert(list.at(-1) === 'smoke.mjs', 'the slowest file should be last');
});

// ── In parts ──
const PARTS = 7;
const NAMES = ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'paywall-recovery.mjs', 'smoke.mjs'];
/** Runs the parts in a folder of their own, then the check. `change` gets the folder with the reports. */
function inParts({ files = NAMES, body = {}, parts = PARTS, change = () => {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parts-'));
  const reports = path.join(dir, 'reports'), log = path.join(dir, 'log');
  fs.mkdirSync(reports);
  for (const f of files) fs.writeFileSync(path.join(dir, f),
    `import fs from 'node:fs'; fs.appendFileSync(${JSON.stringify(log)}, '${f} ' + (process.env.PART || '') + '\\n'); ${body[f] || ''}`);
  try {
    const codes = [];
    for (let i = 1; i <= parts; i++) codes.push(spawnSync(process.execPath, [RUN, `--part=${i}/${parts}`, `--report=${reports}/${i}.json`, dir], { encoding: 'utf8' }).status);
    change(reports);
    const r = spawnSync(process.execPath, [RUN, `--check=${reports}`, `--parts=${parts}`, dir], { encoding: 'utf8' });
    return { codes, ran: fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(x => x.trim()).sort() : [], code: r.status, out: r.stdout + r.stderr };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const rewrite = (dir, i, fn) => { const f = path.join(dir, `${i}.json`); const j = JSON.parse(fs.readFileSync(f, 'utf8')); fn(j); fs.writeFileSync(f, JSON.stringify(j)); };

test('the parts together run every file once, and smoke.mjs in three pieces', () => {
  const { codes, ran, code, out } = inParts();
  assert(codes.every(c => c === 0) && code === 0, `${codes} ${out}`);
  const want = ['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs', 'paywall-recovery.mjs', 'smoke.mjs 1/3', 'smoke.mjs 2/3', 'smoke.mjs 3/3'];
  assert(ran.join() === want.join(), ran.join());
});

test('a failed file fails its part and the check', () => {
  const { codes, code, out } = inParts({ body: { 'c.mjs': 'process.exit(1)' } });
  assert(codes.filter(c => c !== 0).length === 1 && code === 1 && out.includes('c.mjs'), `${codes} ${code} ${out}`);
});

test('a part with nothing to run fails', () => {
  const { codes, code } = inParts({ files: ['a.mjs', 'b.mjs'] });
  assert(codes.filter(c => c !== 0).length === PARTS - 2 && code === 1, `${codes} ${code}`);
});

test('the check notices a part that is missing, empty, or did something twice', () => {
  const cases = {
    missing: d => fs.rmSync(path.join(d, '2.json')),
    'all missing': d => fs.rmSync(d, { recursive: true }),
    empty: d => rewrite(d, 2, j => { j.ran = []; }),
    'a file left out': d => rewrite(d, 3, j => { j.ran.pop(); }),
    twice: d => rewrite(d, 3, j => { j.ran.push(j.ran[0]); }),
    'another number of parts': d => rewrite(d, 1, j => { j.of = 4; }),
    'the same part twice': d => fs.copyFileSync(path.join(d, '1.json'), path.join(d, '2.json')),
    unreadable: d => fs.writeFileSync(path.join(d, '4.json'), ''),
  };
  for (const [name, change] of Object.entries(cases)) {
    const { codes, code } = inParts({ change });
    assert(codes.every(c => c === 0) && code === 1, `${name}: ${codes} ${code}`);
  }
});

test('a file that is much slower than its part was planned for is named, and nothing fails for it', () => {
  const slow = (name, seconds) => inParts({ change: d => { for (let i = 1; i <= PARTS; i++) rewrite(d, i, j => { for (const x of j.ran) if (x.name.startsWith(name)) x.seconds = seconds; }); } });
  const { code, out } = slow('b.mjs', 90);
  assert(code === 0 && /slower than planned.*: b\.mjs 90 s$/im.test(out), `${code} ${out}`);
  for (const [name, seconds] of [['b.mjs', 20], ['smoke.mjs', 150]]) { const { code, out } = slow(name, seconds); assert(code === 0 && !/slower than planned/i.test(out), `${name}: ${out}`); }
});

test('the check says how long each part took, and when one comes near its limit', () => {
  for (const [seconds, near] of [[19 * 60, false], [20 * 60, true]]) {
    const { code, out } = inParts({ change: d => rewrite(d, 2, j => { j.ran.forEach((x, i) => { x.seconds = i ? 0 : seconds; }); }) });
    assert(code === 0 && new RegExp(`^Minutes of each part: 0, ${seconds / 60}(, 0){${PARTS - 2}}$`, 'm').test(out) && /near its limit/.test(out) === near, `${seconds}: ${out}`);
  }
});

test('the pieces of smoke.mjs together have each of its tests once', () => {
  const list = PART => spawnSync(process.execPath, [path.join(HERE, 'smoke.mjs')], { encoding: 'utf8', env: { ...process.env, LIST_TESTS: '1', PART } });
  const lines = r => r.stdout.trim().split('\n').filter(Boolean);
  const all = lines(list('')), pieces = [1, 2, 3].map(i => lines(list(`${i}/3`)));
  assert(all.length > 80 && pieces.every(p => p.length > 20), `${all.length}: ${pieces.map(p => p.length)}`);
  assert(pieces.flat().sort().join('\n') === all.sort().join('\n'), 'not the same tests');
  assert(list('100000/100000').status === 1, 'a piece without tests should fail');
});

test('GitHub starts each part once, and the job "smoke" needs them all', () => {
  const yml = fs.readFileSync(path.join(HERE, '..', '.github/workflows/smoke.yml'), 'utf8');
  const parts = JSON.parse(yml.match(/^ +part: (\[.*\])$/m)[1]);
  assert(parts.join() === Array.from({ length: PARTS }, (_, i) => i + 1).join(), parts.join());
  assert(yml.includes(`--part=\${{ matrix.part }}/${PARTS} `) && yml.includes(`--parts=${PARTS}`) && yml.includes(`of ${PARTS})`), 'the number of parts');
  const last = yml.slice(yml.indexOf('\n  smoke:'));
  assert(/needs: tests\n/.test(last) && /if: \$\{\{ !cancelled\(\) \}\}/.test(last) && /needs\.tests\.result/.test(last), 'the last job');
  assert(/install --with-deps chromium webkit/.test(yml), 'both browsers');
  assert([...yml.matchAll(/runs-on: (.*)/g)].every(m => m[1] === 'ubuntu-latest'), 'only standard runners');
});

test('a new commit on a pull request stops the run of the old one, and a run on main is never stopped', () => {
  const yml = fs.readFileSync(path.join(HERE, '..', '.github/workflows/smoke.yml'), 'utf8');
  const [, group, cancel] = yml.match(/^concurrency:\n  group: (.*)\n  cancel-in-progress: (.*)$/m) || [];
  assert(cancel === "${{ github.event_name == 'pull_request' }}", `cancel: ${cancel}`);
  // the name of the group as GitHub works it out: an empty value is false, and the next one counts
  const name = github => group.replace(/\$\{\{ (.*?) \}\}/g, (_, e) => e.split(' || ').map(p => p.split('.').slice(1).reduce((o, k) => o?.[k], github)).find(Boolean) ?? '');
  const pr = (number, run_id) => name({ event: { pull_request: { number } }, run_id }), main = run_id => name({ event: {}, run_id });
  assert(pr(7, 1) === pr(7, 2), 'two commits of one pull request are in different groups');
  assert(new Set([pr(7, 1), pr(8, 2), main(3), main(4)]).size === 4, 'runs that have nothing to do with each other are in one group');
});

let passed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
