/**
 * tests/faq.mjs — the questions on the homepage say the same to people and to
 * search engines, and what they say about cancelling a trial matches the terms.
 *
 * Usage:  node tests/faq.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const tidy = s => s.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const assert = (c, m) => { if (!c) throw new Error(m); };
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const data = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]))
  .flatMap(d => d['@graph'] || d).find(d => d['@type'] === 'FAQPage').mainEntity
  .map(q => [tidy(q.name), tidy(q.acceptedAnswer.text)]);
const shown = [...html.matchAll(/<button class="faq-q"[^>]*>([\s\S]*?)<span class="faq-chevron">[\s\S]*?<div class="faq-a-inner">([\s\S]*?)<\/div>/g)]
  .map(m => [tidy(m[1]), tidy(m[2])]);

test('every answer is the same on the page and in the structured data', () => {
  assert(data.length > 3, `${data.length} questions found`);
  for (const [q, a] of data) {
    const s = shown.find(x => x[0] === q);
    assert(s, `not on the page: ${q}`);
    assert(s[1] === a, `${q}\n      page: ${s[1]}\n      data: ${a}`);
  }
});

test('someone who cancels during a trial keeps access until it ends', () => {
  const about = data.filter(([, a]) => /cancel/i.test(a) && /trial/i.test(a) && /never (charged|billed)/i.test(a));
  assert(about.length === 3, `${about.length} answers about it`);
  for (const [q, a] of about) assert(/you keep access until the trial ends and you are never charged\./.test(a) && !/immediately/i.test(a), `${q}: ${a}`);
});

let passed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${e.message}`); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
