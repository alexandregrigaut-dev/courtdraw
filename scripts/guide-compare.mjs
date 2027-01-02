// Writes the guide /guides/best-tactics-board-apps/: six tools and CourtDraw, with what
// the makers say on their own pages. All its texts are here; head, menu and footer stay
// as they are in the page. This guide is not in generate-guides.py.
//
//   node scripts/guide-compare.mjs      (tests/guide-compare.mjs fails while it is old)
//
// When the facts are read again, change READ with them.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SPORTS as TEAM_SPORTS } from '../match-day/teams.mjs';

export const GUIDE_FILE = 'guides/best-tactics-board-apps/index.html', READ = '1 January 2027';
export const TITLE = 'Best Tactics Board Apps: Free Plans and Prices Compared';
export const DESCRIPTION = "Six tactics boards and CourtDraw side by side: sports, free plan, price, and whether a play moves. And which one suits you, also when it isn't ours.";
const HEADING = 'Best Tactics Board Apps for Coaches, Compared';

export const MAKERS = {
  TacticalPad: 'https://www.tacticalpad.com/new/index.php',
  'The Hoops Geek': 'https://app.thehoopsgeek.com/',
  FastDraw: 'https://www.hudl.com/products/fastmodel',
  'Playmaker X': 'https://www.tacklefootballplaymaker.com/',
  'TacticsBoard (.app)': 'https://tacticsboard.app/',
  'Tactics Board (.com)': 'https://tacticsboard.com/',
  'Ice Hockey Systems': 'https://www.icehockeysystems.com/memberships',   // in a question, not in the table
};
const COLUMNS = ['Tool', 'Sports', 'Free', 'Paid, from', 'Your own plays move', 'Runs on'];

// The numbers of CourtDraw are counted and its prices read from the homepage, never typed.
export function textsOf(root) {
  const require = createRequire(path.join(root, 'x.js')), library = require('./tactics-library.js'), { COURTS, SPORTS } = require('./scripts/court-count.js');
  const plays = library.length, sports = new Set(library.map(p => p.sport)).size, team = Object.keys(TEAM_SPORTS).length;
  const euro = Object.fromEntries([...fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/EUR: \{([^}]*)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(([, k, v]) => [k, `€${v}`]));
  return {
    intro: ['We make CourtDraw, so we are not neutral. That is why this page only uses what each maker says on its own pages, with a link and a date. For some coaches another tool is the better choice, and we say so.',
      `Prices and plans were read on ${READ}. They can change, so check the maker's page before you pay.`],
    short: [['One sport, basketball, and your own plays should move for free', 'The Hoops Geek'], ['Only football (soccer), free and without an account', 'Tactics Board (tacticsboard.com)'], ['American football with playbooks and wristbands', 'Playmaker X'],
      ['3D pictures and a program on your computer', 'TacticalPad'], ['A basketball staff that already works with Hudl video', 'FastDraw'], ['Ready-made plays with steps, more than one sport, a PE class or a whole club, with nothing to install', 'CourtDraw']],
    table: [
      ['CourtDraw', `${SPORTS} sports`, '1 court, 3 plays, 1 training', `${euro.proMonthly} a month or ${euro.proYearly} a year`, 'One play free, all with Pro', 'Browser'],
      ['TacticalPad', 'Many', 'App free to download', '$24 a year', 'Yes, 2D and 3D', 'Windows, Mac, iOS, Android'],
      ['The Hoops Geek', 'Basketball', '5 plays', '$120 a year', 'Yes, also free', 'Browser, iOS, Android'],
      ['FastDraw', 'Basketball, hockey, soccer', 'Not shown', 'Not shown', 'Yes', 'Browser, iPad'],
      ['Playmaker X', 'American football', 'Trial, no card', '$5 a month (flag), $7 (tackle)', 'Yes', 'iOS, Android, computer'],
      ['TacticsBoard (.app)', 'Football', 'Drawing, 5 drills', '€4.99 a month', 'With Premium', 'Browser, iOS, Android'],
      ['Tactics Board (.com)', 'Football', 'The whole board', '€9.99 a month', 'Yes, also free', 'Browser'],
    ],
    under: `Read on the makers' own pages on ${READ}.`,
    // [heading, paragraphs]. A name in [brackets] leads to its maker.
    tools: [
      ['[TacticalPad]: many sports, in 3D', ['TacticalPad has been around since 2010. It covers many sports, from football and basketball to volleyball, ice hockey and padel. You can show a drill from above, in perspective or in 3D, and share it as a video, a picture or a PDF. You install it on Windows, Mac, iPhone, iPad or Android. Choose it if you want 3D or like to work with a program on your computer.']],
      ['[The Hoops Geek]: basketball, and only basketball', ['You drag the players, and every play you draw moves by itself. The free plan keeps five plays. There is also a practice planner, a tool for substitutions and, in the team plan, a calendar and messages for your players. Choose it if basketball is your only sport. For your own plays that move, its free plan gives you more than ours.']],
      ['[FastDraw]: for staffs that work with Hudl', ["FastDraw belongs to Hudl. You draw and animate plays, and send them to your players' phones next to the video. It is for basketball, hockey and soccer. The product page shows no price, so you have to ask. Choose it if your programme already uses Hudl."]],
      ['[Playmaker X]: American football', ['Two versions, one for tackle and one for flag. One tap moves a play. You can print playbooks, call sheets and wristbands. The trial needs no card. Choose it if you coach American football and print what your players wear on the arm.']],
      ['Two football boards with almost the same name', ['[TacticsBoard|TacticsBoard (.app)] (tacticsboard.app) is a planner for football training, with more than 140 ready-made animated drills. Drawing is free; your own animations are part of Premium.',
        '[Tactics Board|Tactics Board (.com)] (tacticsboard.com) is a different product. Its free board already moves your players step by step, without an account. You pay only if you want your boards on all your devices.', 'Choose one of these two if you mainly want to draw football. If you also want ready-made plays with steps and a fair substitution plan, look at CourtDraw too.']],
      ['CourtDraw: many sports on one board', [`CourtDraw has ${COURTS} courts and pitches for ${SPORTS} sports, and ${plays} ready-made plays, at least five in every sport, each with steps and common mistakes. You put them into a training session with a clock and start it on court. One play of your own moves for free; with Pro, for ${euro.proYearly} a year, all of them move and so do all ready-made plays. It opens in the browser on a phone, a tablet or a computer, and works offline after the first visit. Club costs ${euro.club} a year in total for up to ten coaches.`,
        'Where we are not the best choice: we have no 3D, and for free only one play of your own moves, in two steps. With Pro all of them move, in up to five steps. If you need more than that for free, take one of the tools above.']],
    ],
    today: ['Draw on one court of your choice and save three plays.', `Open all ${plays} ready-made plays, and watch two in each of ${sports} sports move.`, 'Make one play of your own move, in two steps.', 'Plan one training session and start it on court.', 'Send your plays by link. They open without an account.', `Make a fair substitution plan with Match Day, for ${team} team sports.`, 'Chart a tennis match with Match Chart.'],
    start: "You don't need an account or a card to start.",
    faqs: [
      ['What is the best free tactics board?', `It depends on your sport. For football only, Tactics Board (tacticsboard.com) moves your own plays for free. For basketball only, The Hoops Geek keeps five plays that move. For other sports, or for more than one, CourtDraw is free on one court of your choice, with one play of your own that moves, ready-made plays to open, and two in each of ${sports} sports that move.`],
      ['Is there a free alternative to TacticalPad?', `Yes, if you don't need 3D. CourtDraw covers ${SPORTS} sports in the browser, and one court is free. For football only, the two boards named above are free to draw on. TacticalPad stays the better choice for 3D.`],
      ['Which app is best to draw basketball plays?', 'If basketball is your only sport, look at The Hoops Geek first: your plays move, and five are free. If your programme uses Hudl, look at FastDraw. If you coach basketball and another sport, or teach PE, CourtDraw has both on one board.'],
      ['What can I use for volleyball or ice hockey?', 'TacticalPad and CourtDraw both have a court for volleyball and a rink for ice hockey. For volleyball rotations, Match Day by CourtDraw plans the line-up set by set, free. For ice hockey drills with video, [Ice Hockey Systems] has a large library for $60 a year.'],
      ['Do I have to install something?', 'Not for CourtDraw, The Hoops Geek and the two football boards: they open in the browser. TacticalPad is a program you install. Playmaker X has apps for the phone and also works on a computer.'],
    ],
  };
}

// A text without its links.
export const plain = s => s.replace(/\[([^|\]]+)[^\]]*\]/g, '$1');
// The sentences about the other tools: tests/words.mjs looks only at what we say about ourselves.
export const aboutOthers = root => plain(textsOf(root).tools.filter(([h]) => !h.startsWith('CourtDraw')).flatMap(([, texts]) => texts).join(' '));

const CSS = `/* guide-compare */
    .gc h1 { font-size: clamp(1.9rem, 5vw, 3rem); font-weight: 800; line-height: 1.12; letter-spacing: -0.03em; margin-bottom: 20px; }
    .gc { padding: 48px 0 64px; } .gc .sp-body > ul { gap: 8px; } .gc h3 { font-size: 1.1rem; font-weight: 700; margin: 30px 0 10px; }
    .gc .sp-body p, .gc .sp-body li { font-size: 1rem; }
    .gc a.maker { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: #60a5fa; display: inline-block; padding: 4px 0; }
    .gc table { width: 100%; max-width: 1040px; margin: 0 auto; border-collapse: collapse; font-size: 0.92rem; line-height: 1.4; }
    .gc th, .gc td { padding: 12px 10px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--border2); }
    .gc thead th { color: var(--muted); font-size: 0.82rem; font-weight: 600; } .gc tbody th { font-weight: 700; } .gc tbody th a.maker { padding: 0; }
    .gc .under { max-width: 1040px; margin: 14px auto 0; color: var(--muted); font-size: 0.9rem; }
    .gc .side h2 { max-width: 1040px; margin: 40px auto 16px; font-size: 1.35rem; font-weight: 800; letter-spacing: -0.02em; }
    .gc .go { display: flex; flex-wrap: wrap; gap: 12px; margin: 24px 0 8px; }
    /* On a phone every tool is a card of its own. */
    @media (max-width: 720px) {
      .gc table, .gc tbody, .gc tr, .gc th, .gc td { display: block; } .gc thead { display: none; }
      .gc tr { margin-bottom: 14px; padding: 6px 16px 10px; background: var(--bg3); border: 1px solid var(--border2); border-radius: var(--radius); }
      .gc tbody th { padding: 10px 0 8px; font-size: 1.05rem; } .gc tbody th a.maker { padding: 8px 0; }
      .gc td { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 10px; padding: 7px 0; } .gc tr > :last-child { border-bottom: 0; }
      .gc td::before { content: attr(data-of); color: var(--muted); }
      .gc .go .btn { flex: 1 1 100%; justify-content: center; }
    }
    /* /guide-compare */
`;

export function guidePage(root) {
  const t = textsOf(root), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), attr = s => esc(s).replace(/"/g, '&quot;');
  const maker = (name, words = name) => `<a class="maker" href="${MAKERS[name]}" rel="nofollow noopener" target="_blank">${esc(words)}</a>`;
  const linked = s => esc(s).replace(/\[([^|\]]+)(?:\|([^\]]+))?\]/g, (_, words, name) => maker(name || words, words)), p = s => `<p>${linked(s)}</p>`;
  const main = `<main class="gc">
<div class="container">
  <div class="sp-body">
    <h1>${HEADING}</h1>
    ${t.intro.map(p).join('\n    ')}
    <h2>The short answer</h2>
    <ul>
${t.short.map(([when, what]) => `      <li>${esc(when)}: <strong>${esc(what)}</strong>.</li>`).join('\n')}
    </ul>
  </div>
  <div class="side">
    <h2 id="table">Side by side</h2>
    <table role="table" aria-labelledby="table">
      <thead role="rowgroup"><tr role="row">${COLUMNS.map(c => `<th role="columnheader" scope="col">${c}</th>`).join('')}</tr></thead>
      <tbody role="rowgroup">
${t.table.map(([name, ...cells]) => `        <tr role="row"><th role="rowheader" scope="row">${MAKERS[name] ? maker(name) : esc(name)}</th>${cells.map((c, i) => `<td role="cell" data-of="${COLUMNS[i + 1]}">${esc(c)}</td>`).join('')}</tr>`).join('\n')}
      </tbody>
    </table>
    <p class="under">${esc(t.under)}</p>
  </div>
  <div class="sp-body">
    <h2 style="margin-top:40px">Which one is right for you?</h2>
${t.tools.map(([h, texts]) => `    <h3>${linked(h)}</h3>\n    ${texts.map(p).join('\n    ')}`).join('\n')}
    <h2>What you can do with CourtDraw today, for free</h2>
    <ul>
${t.today.map(s => `      <li>${esc(s)}</li>`).join('\n')}
    </ul>
    <p>${esc(t.start)}</p>
    <div class="go"><a href="/plays/" class="btn btn-primary">Watch a play move</a><a href="/app" class="btn btn-ghost">Open the board</a></div>
    <h2>Questions</h2>
${t.faqs.map(([q, a]) => `    <h3>${esc(q)}</h3>\n    ${p(a)}`).join('\n')}
  </div>
</div>

<section class="sp-section sp-related" style="padding:56px 0;">`;
  const old = fs.readFileSync(path.join(root, GUIDE_FILE), 'utf8');
  const swap = (s, re, to) => { if (!re.test(s)) throw new Error(`guide-compare: ${re} is not in ${GUIDE_FILE}`); return s.replace(re, typeof to === 'function' ? to : () => to); };
  let out = swap(old, /<title>[^<]*<\/title>/, `<title>${esc(TITLE)}</title>`);
  for (const name of ['og:title', 'twitter:title', 'description', 'og:description', 'twitter:description']) out = swap(out, new RegExp(`((?:name|property)="${name}" content=")[^"]*`), (_, a) => a + attr(name.endsWith('title') ? TITLE : DESCRIPTION));
  out = swap(out, /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (_, a, json, z) => {
    const data = JSON.parse(json); data['@graph'].find(x => x['@type'] === 'FAQPage').mainEntity = t.faqs.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: plain(text) } }));
    return a + JSON.stringify(data, null, 2) + z;
  });
  out = out.replace(/ *\/\* guide-compare \*\/[\s\S]*?\/\* \/guide-compare \*\/\n/, ''); out = swap(out, /<\/style>\n<\/head>/, `    ${CSS}</style>\n</head>`);
  out = swap(out, /<main[^>]*>[\s\S]*?<section class="sp-section sp-related"[^>]*>/, main);
  // After the links to other pages the guide ends: its buttons stand above the questions.
  return out.replace(/\n<section class="sp-cta"[\s\S]*?<\/section>\n/, '');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  fs.writeFileSync(path.join(root, GUIDE_FILE), guidePage(root));
}
