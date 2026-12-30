// The drawings of the homepage. The words stand in index.html; this writes the
// boards of the first screen into it, the sports and the plays, and the small
// pictures further down as files, so that a phone only loads what it reaches.
//
// Written by: node scripts/sync-plays.mjs

import { boards, movesOf } from './play-pages.mjs';
import { createRequire } from 'node:module';
const { PLAY_PAGES, pageOf } = createRequire(import.meta.url)('./play-pages-data.js');

// Page, name on the button, and the court of the small drawing. The first twelve
// are open on the page, the others fold out.
const SPORTS = [
  ['football', 'Football / Soccer', 'football_full'], ['basketball', 'Basketball', 'basketball_full'], ['volleyball', 'Volleyball', 'volleyball'],
  ['tennis', 'Tennis', 'tennis_singles'], ['padel', 'Padel', 'padel'], ['american-football', 'American Football', 'american_football'],
  ['futsal', 'Futsal', 'futsal'], ['handball', 'Handball', 'handball'], ['ice-hockey', 'Ice Hockey', 'ice_hockey'],
  ['rugby-union', 'Rugby Union', 'rugby_union'], ['pickleball', 'Pickleball', 'pickleball'], ['badminton', 'Badminton', 'badminton_singles'],
  ['australian-rules', 'Australian Rules Football', 'australian_rules'], ['beach-handball', 'Beach Handball', 'beach_handball'], ['beach-soccer', 'Beach Soccer', 'beach_soccer'],
  ['beach-tennis', 'Beach Tennis', 'beach_tennis'], ['beach-volleyball', 'Beach Volleyball', 'beach_volleyball'], ['field-hockey', 'Field Hockey', 'field_hockey'],
  ['fistball', 'Fistball', 'fistball'], ['floorball', 'Floorball', 'floorball'], ['gaelic-football', 'Gaelic Football', 'gaelic_football'],
  ['hurling', 'Hurling / Camogie', 'hurling'], ['indoor-hockey', 'Indoor Hockey', 'indoor_hockey'], ['korfball', 'Korfball', 'korfball'],
  ['lacrosse', 'Lacrosse', 'lacrosse'], ['netball', 'Netball', 'netball'], ['padbol', 'Padbol', 'padbol'],
  ['racquetball', 'Racquetball', 'racquetball'], ['roller-hockey', 'Roller Hockey', 'roller_hockey'], ['rugby-league', 'Rugby League', 'rugby_league'],
  ['squash', 'Squash', 'squash'], ['table-tennis', 'Table Tennis', 'table_tennis'], ['water-polo', 'Water Polo', 'water_polo'],
];
const OPEN = 12;
const PLAYS = ['basketball_pick_and_roll', 'football_overlap_left', 'volleyball_pass_set_hit', 'tennis_serve_wide', 'padel_lob_take_net', 'amfootball_double_slants'];

export function homePage(html, plays, { esc, playToSvg, uprightSvg, courtBox, COURT_SVGS }) {
  const play = id => plays.find(p => p.id === id), n = x => +x.toFixed(1);
  const between = (text, name, inner) => { const re = new RegExp(`(<!-- ${name} -->)[\\s\\S]*?([ ]*<!-- /${name} -->)`); if (!re.test(text)) throw new Error(`index.html: no place for ${name}`); return text.replace(re, (_, a, b) => `${a}\n${inner}\n${b}`); };
  // The names inside a drawing are its own on the whole page.
  const own = (svg, name) => svg.replace(/(\bid="|url\(#)/g, `$1${name}-`);

  // A drawing cut to its court, in the shape of the frame, on the ground of that court.
  function cut(svg, courtId, ratio, attributes = '', room = 24, players = []) {
    const court = COURT_SVGS[courtId], ground = court.match(/<rect\b[^>]*width="1000"[^>]*fill="([^"]+)"/)?.[1] || '#0a1628';
    let [x1, y1, x2, y2] = courtBox(court);
    for (const t of players) { const x = t.pct[0] * 1000, y = t.pct[1] * 600; x1 = Math.min(x1, x - 14); x2 = Math.max(x2, x + 14); y1 = Math.min(y1, y - 14); y2 = Math.max(y2, y + 14); }
    x1 -= room; y1 -= room; x2 += room; y2 += room;
    const w = Math.max(x2 - x1, (y2 - y1) * ratio), h = w / ratio, x = (x1 + x2 - w) / 2, y = (y1 + y2 - h) / 2;
    const inner = svg.replace(/^<svg[^>]*>|<\/svg>$/g, '').replace(/<title>[\s\S]*?<\/title>/, '').replace(/<text\b[^>]*fill="rgba\(255,255,255,0\.[0-9]+\)"[^>]*>[^<]*<\/text>/g, '').replace(/\n\s*/g, '');
    return `<svg${attributes} viewBox="${[x, y, w, h].map(n).join(' ')}" xmlns="http://www.w3.org/2000/svg"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${ground}"/>${inner}</svg>`;
  }
  // Eleven players on a whole pitch are drawn larger, so that a small picture shows them.
  const bigger = (svg, by) => svg.replace(/<circle cx="([\d.]+)" cy="([\d.]+)" r="22"[^>]*><text[\s\S]*?<\/text>/g, (t, a, b) => `<g transform="translate(${a} ${b}) scale(${by}) translate(${-a} ${-b})">${t}</g>`);
  const picture = (id, ratio, by = 1.25) => cut(bigger(playToSvg(play(id)), by), play(id).courtId, ratio, '', 24, play(id).tokens);
  const standing = (id, name) => own(uprightSvg(play(id)).replace(/<svg[^>]*?(viewBox="[^"]*")[^>]*>/, '<svg class="board" $1 xmlns="http://www.w3.org/2000/svg" aria-hidden="true">').replace(/<title>[\s\S]*?<\/title>/, ''), name).replace(/\n\s*/g, '');
  const lying = (id, ratio, name, by) => own(picture(id, ratio, by), name).replace('<svg', '<svg class="board" aria-hidden="true"');

  // The half court is for the page for PE teachers.
  const files = [...SPORTS, [, , 'basketball_half']].map(([, , id]) => [`assets/courts/${id}.svg`, cut(COURT_SVGS[id], id, 5 / 3, '', 14) + '\n']);
  for (const id of PLAYS) files.push([`assets/plays/${id}.svg`, picture(id, 5 / 3) + '\n']);
  const roll = play('basketball_pick_and_roll');
  files.push(['assets/steps/1.svg', cut(playToSvg({ ...roll, objects: [] }), roll.courtId, 1) + '\n'], ['assets/steps/2.svg', picture(roll.id, 1, 1) + '\n'], ['assets/steps/3.svg', standing(roll.id, 'x').replace(' class="board"', '').replace(' aria-hidden="true"', '') + '\n']);

  // The play at the top moves: the drawings, the movements and the sentences of its
  // own page. index.html starts src/play-motion.js once the page is there.
  const page = PLAY_PAGES.find(p => p.id === roll.id), moves = movesOf(page, roll), [flat, upright] = boards(page, roll, moves).split(/\n\s*(?=<svg class="upright")/);
  const moving = (svg, name, box) => own(`<svg class="board" data-moves="" viewBox="${box}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${svg.replace(/^<svg[^>]*>/, '').replace(/<title>[\s\S]*?<\/title>/, '')}`, name).replace(/\n\s*/g, '');
  const box = svg => svg.match(/viewBox="([^"]*)"/)[1], says = page.beats.map(b => b.steps.map(s => s.say)); let no = 0;
  // How long a sentence stays, as in the window of the app.
  const read = says.map(s => 900 + s.join(' ').length * 42);

  html = between(html, 'boards', `      <div class="devices one" role="img" aria-label="A basketball pick and roll drawn in CourtDraw.">
        <div class="phone" data-device="phone">${moving(upright, 'h1', box(upright))}</div>
      </div>
      <div class="devices three" role="img" aria-label="Three plays drawn in CourtDraw: a basketball pick and roll, a football overlap and a volleyball attack.">
        <div class="laptop" data-device="laptop">${moving(flat, 'h2', box(picture(roll.id, 16 / 10)))}</div>
        <div class="tablet" data-device="tablet">${lying('football_overlap_left', 4 / 3, 'h3', 1.5)}</div>
        <div class="phone" data-device="phone">${standing('volleyball_pass_set_hit', 'h4')}</div>
      </div>
      <div class="hero-say">${says.map(s => `<p>${s.map(t => `<b>${++no}</b> ${esc(t)}`).join(' ')}</p>`).join('')}</div>
      <button type="button" id="hero-again">▶ Play again</button>
      <script type="application/json" id="hero-moves">${JSON.stringify({ ...moves, read })}</script>`);
  const sport = ([page, name, id]) => `        <a class="sport" href="/${page}-tactics-board/"><img src="/assets/courts/${id}.svg" width="150" height="90" alt="" loading="lazy"><span>${esc(name)}</span></a>`;
  html = between(html, 'sports', `      <div class="sports">\n${SPORTS.slice(0, OPEN).map(sport).join('\n')}\n      </div>
      <details>
        <summary><span class="more">Show all ${SPORTS.length} sports</span><span class="less">Show fewer</span></summary>
        <div class="sports">\n${SPORTS.slice(OPEN).map(sport).join('\n')}\n        </div>
      </details>`);
  html = between(html, 'plays', PLAYS.map(play).map(p => `        <a class="play" href="${pageOf(p.id)}"><img src="/assets/plays/${p.id}.svg" width="300" height="180" alt="" loading="lazy"><i class="go" aria-hidden="true"></i><strong>${esc(p.name)}</strong><span>${esc(p.sport)}</span></a>`).join('\n'));
  return [['index.html', html], ...files];
}
