// Switches the withdrawal page on, in the files. Nothing changes on the site
// until the result is merged. To go back, revert that commit.
//
//   node scripts/withdrawal-on.js
//
// Run it only after Alex has approved the final texts. Take out each
// "[for Alex's approval]" mark as its text is approved and fill in each
// "[... to be added]" or "[... to be checked]". While one is left, this refuses and changes nothing.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const TEXTS = ['drafts/withdraw.html', 'drafts/terms.html', 'netlify/functions/_withdrawal.js'];
const LINK = '<a href="/withdraw">Withdraw from contract</a>';

function stop(lines) { console.error(lines.join('\n')); process.exit(1); }

if (/const WITHDRAWAL_ON = true;/.test(read('courtdraw-app.html'))) stop(['Withdrawals are already on. Nothing changed.']);

const open = TEXTS.flatMap(f => (read(f).match(/\[for Alex's approval\]|\[[^\]\n]*to be (?:added|checked)\]/gi) || []).map(m => `  ${f}: ${m}`));
if (open.length) stop(['Not switched on. Still open:', ...open]);

// Everything is worked out first and written at the end, so a problem halfway
// leaves the files as they were.
const out = new Map();
function change(f, from, to) {
  const s = out.get(f) || read(f);
  if (!(from instanceof RegExp ? from.test(s) : s.includes(from))) stop([`Not switched on. ${f} is not as expected: ${from}`]);
  out.set(f, s.replace(from, () => to));
}

for (const f of ['netlify/functions/_withdrawal.js', 'courtdraw-app.html']) {
  change(f, 'const WITHDRAWAL_ON = false;', 'const WITHDRAWAL_ON = true;');
}
// The notice in the app is for accounts from before the day of the new terms.
const date = (read('drafts/terms.html').match(/Effective date: (\d+ \w+ \d{4}) · Last updated: \1</) || [])[1];
const day = new Date(`${date} UTC`);
if (isNaN(day)) stop(['Not switched on. drafts/terms.html needs one date for both, like "25 December 2026".']);
change('courtdraw-app.html', "const NEW_TERMS_SINCE = '';", `const NEW_TERMS_SINCE = '${day.toISOString().slice(0, 10)}';`);
change('netlify.toml', '# withdrawal: scripts/withdrawal-on.js puts the address of the page here.\n', `[[redirects]]
  from = "/withdraw.html"
  to   = "/withdraw"
  status = 301
[[redirects]]
  from = "/withdraw"
  to   = "/withdraw.html"
  status = 200
`);
// Only the text goes into the live page, so its header and footer stay as they are.
const terms = read('drafts/terms.html').match(/<!-- terms: start -->\n([\s\S]*)<!-- terms: end -->/);
if (!terms) stop(['Not switched on. drafts/terms.html has lost its start and end marks.']);
change('terms.html', /<div class="container">[\s\S]*?\n<\/div>\n/, terms[1]);

out.set('withdraw.html', read('drafts/withdraw.html'));
// The page has no trackers. With the cookie choice on the site, it offers the
// setting like every other page.
if (fs.existsSync(path.join(ROOT, 'src/privacy-choice.js'))) {
  change('withdraw.html', '<meta charset="UTF-8">\n', '<meta charset="UTF-8">\n  <script src="/src/privacy-choice.js" data-none></script>\n');
  change('withdraw.html', '<a href="mailto:Courtdraw.info@gmail.com">Contact</a>', '<a href="/privacy.html#cookies" data-cookie-settings>Cookie settings</a>\n      <a href="mailto:Courtdraw.info@gmail.com">Contact</a>');
}

// A link next to every link to the terms, except the "I agree to" ones, which
// open in a new tab. The page generators are included, or a new page would
// miss it.
const pages = ['withdraw.html'];
(function walk(dir) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const f = path.posix.join(dir, e.name);
    if (e.isDirectory()) { if (!/^(node_modules|drafts|tests|netlify|\..*)$/.test(e.name)) walk(f); }
    else if (e.name.endsWith('.html') || /^scripts\/generate-/.test(f)) pages.push(f);
  }
})('');
let count = 0;
for (const f of pages) {
  const s = out.get(f) || read(f);
  const linked = s
    .replace(/^([ \t]*)<li><a href="\/terms(?:\.html)?">[^<]*<\/a><\/li>/gm, (m, space) => `${m}\n${space}<li>${LINK}</li>`)
    .replace(/(\s*(?:· )?)<a href="\/terms(?:\.html)?">[^<]*<\/a>(?!<\/li>)/g, (m, before) => `${m}${before}${LINK}`);
  if (linked !== s) { out.set(f, linked); count++; }
}

for (const [f, s] of out) fs.writeFileSync(path.join(ROOT, f), s);
fs.rmSync(path.join(ROOT, 'drafts/withdraw.html'));
fs.rmSync(path.join(ROOT, 'drafts/terms.html'));
console.log(`Withdrawals are on in the files. ${count} files link to the page. Run the tests, then open a pull request.`);
