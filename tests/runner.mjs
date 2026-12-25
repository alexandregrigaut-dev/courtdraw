/**
 * tests/runner.mjs — `npm test` runs every file, and still fails if one fails.
 *
 * It used to stop at the first file that failed, so one red test hid the
 * result of every file after it.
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

let passed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
