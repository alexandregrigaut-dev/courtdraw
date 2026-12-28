// The row "New plays every week" with our pages on Instagram, Facebook and X, in
// the footer of every page and in the generators that write pages. Plain links:
// nothing is loaded from there. src/privacy-choice.js counts the clicks.
//
//   node scripts/follow-links.mjs      (tests/follow-links.mjs fails while a row is old or missing)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const NETWORKS = [
  ['instagram', 'Instagram', 'https://www.instagram.com/courtdraw.app/'],
  ['facebook', 'Facebook', 'https://www.facebook.com/1169087319612529'],
  ['x', 'X', 'https://x.com/i/user/2137087794530918400'],
];
// The style stands in the row, because the pages have no style sheet in common.
const LINK = 'display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;color:inherit;font-size:inherit;text-decoration:underline;text-underline-offset:3px';
export const FOLLOW_ROW = `<!-- follow --><div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:0 14px;width:100%;margin:0 0 12px;color:var(--muted,var(--soft));font-size:0.875rem;line-height:1.4"><span>New plays every week</span><span style="display:inline-flex;flex-wrap:wrap;justify-content:center;gap:0 14px">${NETWORKS.map(([id, name, href]) =>
  `<a href="${href}" target="_blank" rel="noopener" aria-label="CourtDraw on ${name}, opens in a new tab" data-follow="${id}" data-place="footer" style="${LINK}">${name}</a>`).join('')}</span></div><!-- /follow -->`;

const OLD = /<!-- follow -->[\s\S]*?<!-- \/follow -->/g;
// Above the last line of the footer: the one with the year, or the links of the small ones.
const LAST_LINE = [/^([ \t]*)<div class="footer-bottom">/gm, /^([ \t]*)<p>(?:©|&copy;) /gm, /^([ \t]*)<div>(?:©|&copy;) /gm];
export function withFollow(text) {
  if (OLD.test(text)) return text.replace(OLD, FOLLOW_ROW);
  return text.replace(/<footer\b[\s\S]*?<\/footer>/g, foot => {
    const where = LAST_LINE.find(re => foot.search(re) >= 0);
    if (!where) throw new Error(`no place for the row in ${foot.slice(0, 200)}`);
    return foot.replace(where, (line, space) => `${space}${FOLLOW_ROW}\n${line}`);
  });
}

const GENERATORS = ['scripts/generate-guides.py', 'scripts/generate-seo-pages.py', 'scripts/generate-seo-pages.js'];
const pages = (root, dir = '') => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e =>
  e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? pages(root, path.join(dir, e.name)) : e.name.endsWith('.html') ? [path.join(dir, e.name)] : []);
// The page of Match Day is written by match-day-page.mjs, which puts the row in itself.
export const PLACES = root => [...pages(root).filter(f => f !== path.join('match-day', 'index.html') && /<footer\b/.test(fs.readFileSync(path.join(root, f), 'utf8'))), ...GENERATORS];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let changed = 0;
  for (const f of PLACES(root)) {
    const file = path.join(root, f), old = fs.readFileSync(file, 'utf8'), now = withFollow(old);
    if (now !== old) { fs.writeFileSync(file, now); changed++; }
  }
  console.log(`${changed} files written`);
}
