/**
 * tests/free-moving-words.mjs: one play of your own moves for free, in two steps.
 * No page, no source of a page and no text in the app may say that own plays move
 * only with Pro, and where the plans are compared both must say their part.
 *
 * Usage:  node tests/free-moving-words.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const { MOVE_FREE, ANIMATE, OWN } = await import(pathToFileURL(path.join(ROOT, 'scripts/plan-words.mjs')));
const tests = [], test = (name, run) => tests.push([name, run]), assert = (ok, why) => { if (!ok) throw new Error(why); };
const files = (dir = '.') => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(f => (/^(node_modules|tests|\.)/.test(f.name) ? [] : f.isDirectory() ? files(path.join(dir, f.name)) : /\.(html|txt|py|m?js)$/.test(f.name) ? [path.join(dir, f.name)] : []));
// The e-mails have words that Alex approved: not here.
const ALL = files().filter(f => f !== path.join('netlify', 'functions', 'send-email.js'));

// What was true until January 2027.
const OLD = [
  /\b(?:With Pro you|lets you|and|can) animate (?:your|their) own\b(?! plays? for free)/gi,
  /\bAnimate your own plays (?:with Pro|, ?up to)/gi, /\bAnimate your own plays, up to/gi,
  /\banimation for your own plays\b/gi, /\banimating your own plays is part of Pro\b/gi, /\byour own plays (?:do not|don't) move in the free plan\b/gi,
  /\b(?:Shar(?:e|ing)|Send) (?:a )?one-step plays?\b/gi, /\bOne step is free\b/gi, /\bplay (?:with|of) one step by link\b/gi,
  /\byour own plays? moves? with Pro\b/gi, /\blets your own play move\b/gi,
  /\bin two steps, or as an animation with Pro\b/gi, /\bWith Pro you (?:can )?(?:show|put)[^.]{0,40}\b(?:in|as) (?:two )?steps\b/gi,
];
test('no page, no source and no text in the app gives moving own plays only to Pro', () => {
  const found = ALL.flatMap(f => OLD.flatMap(re => [...read(f).matchAll(re)].map(m => `${f}: ${m[0]}`)));
  assert(!found.length, `${found.length}: ${[...new Set(found)].slice(0, 15).join(' | ')}`);
});
test('the look finds the old sentences', () => {
  for (const s of ['With Pro you animate your own plays, up to 5 steps.', 'With Pro you watch them all, change plays in every sport and animate your own.', 'Animate your own plays with Pro', 'Sharing a one-step play by link', 'You can share a play with one step by link', 'animation for your own plays (up to 5 steps)', 'With Pro you put both into one play as two steps.'])
    assert(OLD.some(re => s.search(re) >= 0), s);
});
test('every table of the plans gives one play to Free and all to Pro', () => {
  const { length } = ALL.filter(f => f.endsWith('.html')).filter(f => {
    const lists = [...read(f).matchAll(/<h3 class="plan-name">(Free|Pro)<\/h3>[\s\S]*?<ul>([\s\S]*?)<\/ul>/g)]; if (!lists.length) return false;
    for (const [, plan, list] of lists) { const want = plan === 'Free' ? MOVE_FREE : ANIMATE, not = plan === 'Free' ? ANIMATE : MOVE_FREE; assert(list.includes(`<li>${want}</li>`) && !list.includes(not), `${f}, ${plan}: ${list}`); }
    return true;
  });
  assert(length >= 2, `${length} tables`);
});
test('wherever a page says that Pro moves all own plays, it also says that one is free', () => {
  const pages = ALL.filter(f => /(tactics-board|^sports|guides\/free-vs-pro[^/]*)\/index\.html$|^index\.html$|^llms\.txt$/.test(f)), silent = [];
  for (const f of pages) { const t = read(f); if (/\ball (?:your|their) own\b|All your own plays move/i.test(t) && !/one play of (?:your|their) own|one play, 2 steps|One play is free/i.test(t)) silent.push(f); }
  assert(pages.length > 30, `${pages.length} pages`); assert(!silent.length, `${silent.length}: ${silent.join(', ')}`);
});
test('the comparison guide says what we do not have, and The Hoops Geek keeps its place', () => {
  const t = read('guides/best-tactics-board-apps/index.html');
  for (const s of ['One play free, all with Pro', 'for free only one play of your own moves, in two steps', 'its free plan gives you more than ours', 'with one play of your own that moves']) assert(t.includes(s), s);
});
test('the page behind a shared link counts steps and invites with the words of the app', () => {
  const t = read('netlify/functions/share-page.js'); assert(!/\} phases\b/.test(t) && /\} steps, drawn/.test(t), 'phases');
  assert(t.includes('Make your own play move, free') && read('courtdraw-app.html').includes("'Make your own play move, free'"), 'the invitation');
});
test('the app: the lines about Pro say all', () => {
  const t = read('courtdraw-app.html'); assert([...t.matchAll(new RegExp(`${OWN} with Pro`, 'g'))].length === 2, 'the two lines'); assert(t.includes('</span>All your own plays move</div>'), 'the Pro window');
});
test('terms and privacy do not speak of it', () => { for (const f of ['terms.html', 'privacy.html']) assert(!/animat|own plays? move|two steps/i.test(read(f).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '')), f); });

let failed = 0;
for (const [name, run] of tests) { try { await run(); console.log(`  ✓ ${name}`); } catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message.slice(0, 900)}`); } }
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
