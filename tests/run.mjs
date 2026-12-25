/**
 * tests/run.mjs — runs every test file, one after the other, and lists the
 * files that failed at the end. Fails if any of them did.
 *
 * A new file in tests/ is picked up by itself.
 *
 * Usage:  node tests/run.mjs [folder]     node tests/run.mjs --list
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const arg  = process.argv[2];
const dir  = arg && arg !== '--list' ? path.resolve(arg) : path.dirname(SELF);

// smoke.mjs takes as long as all the others together, so it goes last.
const files = fs.readdirSync(dir)
  .filter(f => f.endsWith('.mjs') && path.join(dir, f) !== SELF)
  .sort((a, b) => (a === 'smoke.mjs') - (b === 'smoke.mjs') || a.localeCompare(b));
if (arg === '--list') { console.log(files.join('\n')); process.exit(0); }

const failed = [];
for (const f of files) {
  console.log(`\n── ${f}`);
  const started = Date.now();
  const r = spawnSync(process.execPath, [path.join(dir, f)], { stdio: 'inherit' });
  const seconds = Math.round((Date.now() - started) / 1000);
  if (r.status !== 0) failed.push(`${f} (${r.signal || (r.error ? r.error.message : `exit code ${r.status}`)}, ${seconds} s)`);
}

console.log('\n══════════════════════════════════════');
if (!files.length) console.log(`No test files in ${dir}`);
else if (!failed.length) console.log(`All ${files.length} files passed`);
else console.log(`${failed.length} of ${files.length} files failed:\n${failed.map(f => `  ✗ ${f}`).join('\n')}`);
process.exit(files.length && !failed.length ? 0 : 1);
