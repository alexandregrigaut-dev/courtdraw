// The page for PE teachers, /pe-teachers/, which our ads lead to. It takes the
// head, the menu, the styles and the footer from the basketball page and the
// price block from the homepage, so that they stay the same. The texts are here.
//
// Written by: node scripts/sync-plays.mjs
import path from 'node:path';
import { createRequire } from 'node:module';
import { movingDevice, picture } from './ad-pages.mjs';
import { ANIMATE, WATCH } from './plan-words.mjs';
import { movingPicture } from './moving-picture.mjs';

export const PE_FILE = 'pe-teachers/index.html';
const BOARD = '/app?courts=1', ADDRESS = 'https://courtdraw.app/pe-teachers/', GUIDE = '/guides/coaching-a-sport-you-have-never-played/';
const TITLE = 'Tactics Board for PE Teachers | CourtDraw';
const ABOUT = 'One board for the sports you teach: %%COURTS%% courts and pitches for %%SPORTS%% sports. Show the class where to stand and where to move. Free on one court, no account needed.';
const UNDER = 'Free on one court. No account, no card.';
export const PE_COURTS = [['basketball_half', 'Basketball'], ['volleyball', 'Volleyball'], ['football_full', 'Football / Soccer'], ['netball', 'Netball'], ['handball', 'Handball'], ['badminton_singles', 'Badminton']];
const PLAYS = ['basketball_give_and_go', 'volleyball_pass_set_hit', 'football_give_and_go', 'netball_circle_feed', 'badminton_clear_drop', 'rugby_draw_and_pass'];
// The play at the top, in words for somebody who never played basketball.
const TOP = 'basketball_give_and_go', TOP_WORDS = ['PG passes to SF, a teammate at the side.', 'PG walks away, as if there were nothing left to do.', 'PG runs past the defender to the basket.', 'SF passes the ball back.', 'PG shoots from close to the basket.'];
// A teacher plans a lesson, not a training.
const SESSION = '1 session: plan your lesson, start it on court, send it by link';
// What Pro adds, for a teacher.
const PRO = ['All %%COURTS%% courts', WATCH, 'Unlimited sessions', 'Unlimited saved plays', 'Change every ready-made play', ANIMATE, 'Pictures without the mark, and PDF'];
const STEPS = [
  ['Before class', 'Open a ready-made play or draw your own.'],
  ['In class', 'Hold up the tablet or put the board on the big screen, and move the players while you explain.'],
  ['Next time', 'Open the saved play again. Three plays are free. With a free account you also find them on your other devices.']];
const FAQ = [
  ['Do I have to install anything?', 'No, CourtDraw runs in the browser of a phone, tablet, laptop or Chromebook. If your school blocks new websites, ask IT to allow courtdraw.app.'],
  ['Do my students need an account?', 'No. You can share a play with one step by link, and it opens without an account.'],
  ['Can I use it on a projector?', 'Yes. Open the board on the computer that is connected to it and press Full screen.'],
  ['Does it work in a gym without internet?', 'Yes, if you have opened it once on that device with a connection. After that, the board also opens without one. Opening a link that somebody sent you still needs internet.'],
  ['Do I have to enter names of students?', 'No. Players are circles with a short label, such as GK or 7.']];

const STYLE = `    /* the page for PE teachers: scripts/pe-page.mjs */
    .pe-courts { padding: 40px 0; }
    .pe-courts p { text-align: center; color: #cbd5e1; }
    .pe-courts p a, .pe-two a:not(.btn) { color: #93c5fd; text-decoration: underline; text-underline-offset: 3px; }
    .sports { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 16px 0; }
    .sport { display: block; overflow: hidden; background: var(--bg3); border: 1px solid var(--border2); border-radius: 12px; }
    .sport img { width: 100%; height: auto; aspect-ratio: 5 / 3; background: #122440; }
    .sport span { display: flex; align-items: center; justify-content: center; min-height: 40px; padding: 4px 6px; text-align: center; font-size: 0.8rem; font-weight: 700; line-height: 1.2; }
    .pe-two { display: grid; gap: 28px; }
    .pe-two .device { margin: 0 auto; }
    .pe-two h2 { font-size: clamp(1.6rem, 3vw, 2.4rem); font-weight: 800; letter-spacing: -0.03em; line-height: 1.2; margin-bottom: 16px; }
    .pe-two p { color: #cbd5e1; line-height: 1.6; }
    .pe-steps { list-style: none; display: grid; gap: 22px; }
    .pe-steps li { display: grid; grid-template-columns: 48px 1fr; gap: 16px; }
    .pe-steps .how-num { margin: 0; }
    .pe-steps h3 { font-size: 1.1rem; margin-bottom: 2px; }
    .play-card-sport { display: block; color: #93c5fd; font-size: 0.8rem; font-weight: 700; }
    .plan .btn { justify-content: center; min-height: 48px; padding: 12px 26px; font-size: 1rem; }
    .middle { margin-top: 24px; text-align: center; color: #cbd5e1; }
    @media (min-width: 700px) { .sports { grid-template-columns: repeat(6, 1fr); gap: 12px; } }
    @media (min-width: 1000px) {
      .plays-grid { grid-template-columns: repeat(3, 1fr); }
      .pe-two { grid-template-columns: 1fr 1fr; align-items: center; gap: 56px; }
      .pe-two .device .wide { height: auto; width: 480px; }
    }
`;

// Which currency: from the time zone of the device. Nothing is sent anywhere.
const ZONES = `  // The time zone of the device tells the country well enough for "about £5".
  // Nothing is asked from another site; a zone that is not here sees euro.
  (function currencyFromTimeZone() {
    let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* euro */ }
    const country = [
      ['GB', /^(GB|Europe\\/(London|Belfast|Jersey|Guernsey|Isle_of_Man))$/],
      ['US', /^(US\\/.+|America\\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Nome|Yakutat|Metlakatla|Adak|Menominee|Louisville|Indianapolis|(Indiana|Kentucky|North_Dakota)\\/.+)|Pacific\\/Honolulu)$/],
      ['CA', /^(Canada\\/.+|America\\/(Toronto|Montreal|Vancouver|Edmonton|Calgary|Winnipeg|Regina|Halifax|Moncton|St_Johns|Whitehorse|Yellowknife|Iqaluit|Thunder_Bay|Glace_Bay|Goose_Bay))$/],
      ['AU', /^Australia\\//], ['NZ', /^(NZ|Pacific\\/(Auckland|Chatham))$/]].find(c => c[1].test(zone));
    if (country) { currentCurrency = COUNTRY_TO_CURRENCY[country[0]]; renderPricing(); }
  })();
`;

export function pePage(root, basketball, home, plays, list, { esc, playToSvg, courtBox, COURT_SVGS }) {
  const { fill } = createRequire(path.join(root, 'x.js'))('./scripts/court-count.js'), about = fill(ABOUT);
  const get = (text, re, what) => { const m = text.match(re); if (!m) throw new Error(`pe-page: ${what} is not there`); return m[0]; };
  const put = (text, re, to) => { if (!re.test(text)) throw new Error(`pe-page: ${re} is not there`); return text.replace(re, typeof to === 'function' ? to : () => to); };
  const button = words => `<a href="${BOARD}" class="btn btn-primary btn-lg">${words}</a>`;
  const device = (id, alt, name) => {
    const play = plays.find(p => p.id === id), [x1, y1, x2, y2] = courtBox(COURT_SVGS[play.courtId]), at = i => play.tokens.map(t => t.pct[i] * [1000, 600][i]);
    // The court with everybody on it, also a server behind the line; without the name of the sport at its edge.
    const left = Math.min(x1, ...at(0)) - 32, top = Math.min(y1, ...at(1)) - 32, right = Math.max(x2, ...at(0)) + 32, bottom = Math.max(y2, ...at(1)) + 32;
    const svg = playToSvg(play).replace(/<text\b[^>]*fill="rgba\(255,255,255,0\.[0-9]+\)"[^>]*>[^<]*<\/text>/g, '');
    return `<div class="device">\n      ${picture(svg, [left, top, right - left, bottom - top].map(Math.round), alt, 1.25, name)}\n    </div>`;
  };

  // The price block, its styles and its script, as they stand on the homepage.
  const plans = get(home, /<div class="switch"[\s\S]*?Cancel anytime\.<\/p>/, 'the price block').replace(/href="login/g, 'href="/login').replace('<li>1 training session</li>', `<li>${SESSION}</li>`)
    .replace(/<li>All \d+ courts<\/li>[\s\S]*?(?=\s*<\/ul>)/, () => PRO.map(l => `<li>${fill(l)}</li>`).join('\n          '));
  const planStyle = get(home, / {4}\.switch \{[\s\S]*?\.plan li::before[^\n]*\n/, 'the style of the price block') + get(home, / {4}@media \(min-width: 860px\) \{ \.plans[^\n]*\n/, 'the style of the plans');
  // Only the homepage may ask GeoJS for the country: the privacy page says so.
  const planScript = put(get(home, /<script>\s*\/\/ Localized display pricing[\s\S]*?<\/script>/, 'the script of the prices').replace(/'login\.html/g, "'/login.html"),
    / {2}\/\/ Best-effort geo-IP[\s\S]*?\n {2}\}\)\(\);\n/, ZONES);

  const main = `<main>
<section class="sp-hero ad-hero">
  <div class="container">
    <div>
      <h1>The Sports You Teach in PE, on One Board</h1>
      <p class="line">Pick the court, move the players, draw the arrows and show the class on your tablet or the big screen.</p>
      ${button('Draw a play, free')}
      <p class="under" style="margin-top:12px;">${UNDER}</p>
    </div>
    ${movingDevice(movingPicture(plays, TOP, esc, TOP_WORDS), { alt: 'A give-and-go drawn on a basketball half court in CourtDraw: a player passes, runs past the defender and gets the ball back.', more: '/plays/' })}
  </div>
</section>

<section class="sp-section pe-courts">
  <div class="container">
    <p>Or open one of these courts now:</p>
    <div class="sports">
${PE_COURTS.map(([id, name]) => `      <a class="sport" href="/app?court=${id}"><img src="/assets/courts/${id}.svg" width="150" height="90" alt=""><span>${name}</span></a>`).join('\n')}
    </div>
    <p><a href="/sports/">${fill('See all %%SPORTS%% sports')}</a></p>
  </div>
</section>

<section class="sp-section">
  <div class="container pe-two">
    <div>
      <h2>Show It Before They Run It</h2>
      <ol class="pe-steps">
${STEPS.map(([h, p], i) => `        <li><div class="how-num">${i + 1}</div><div><h3>${h}</h3><p>${p}</p></div></li>`).join('\n')}
      </ol>
    </div>
    ${device('handball_fast_break', 'A handball fast break drawn in CourtDraw: the goalkeeper throws long to a player who is already running.', 'b')}
  </div>
</section>

${list('Ready-Made Plays for Your Next Class', PLAYS.map(id => plays.find(p => p.id === id)), 'Watch six plays move, step by step, free. You can change the ones on your free court.')}

<section class="sp-section">
  <div class="container pe-two">
    <div>
      <h2>Teaching a Sport You Never Played?</h2>
      <p>You do not need to know every rule to teach a good first lesson. <a href="${GUIDE}">Read our guide</a>: three things to find out before you start, and a first lesson in four parts.</p>
      <p><a class="to-plan" style="display:inline-block;padding:12px 0;font-weight:700;" href="/training-session-planner/">Plan your own lesson</a></p>
    </div>
    ${device('netball_centre_pass', 'A netball court in CourtDraw with every position marked, from GK to GS.', 'c')}
  </div>
</section>

<section class="sp-section" id="pricing">
  <div class="container">
    <div class="section-header" style="margin-bottom:24px;">
      <h2>Free for One Court. Pro for All of Them</h2>
      <p>If you teach on one court, the free plan may be all you need. If you change sport every few weeks, Pro opens every court.</p>
    </div>
    ${plans}
  </div>
</section>

<section class="sp-section sp-faq">
  <div class="container">
    <div class="section-header">
      <h2>Questions</h2>
    </div>
    <div class="faq-list">
${FAQ.map(([q, a]) => `      <div class="faq-item">\n        <h3>${esc(q)}</h3>\n        <p>${esc(a)}</p>\n      </div>`).join('\n')}
    </div>
  </div>
</section>

<section class="sp-cta" style="background:var(--bg2);border-top:1px solid var(--border);border-bottom:1px solid var(--border);">
  <div class="container">
    <h2>Ready for Your Next Class?</h2>
    <p>${UNDER}</p>
    ${button('Draw Your First Play')}
  </div>
</section>

</main>`;

  let page = put(basketball, /<main>[\s\S]*<\/main>/, main);
  page = put(page, /<title>[^<]*</, `<title>${TITLE}<`);
  for (const [name, value] of [['og:title', TITLE], ['twitter:title', TITLE], ['og:description', about], ['twitter:description', about], ['name="description', about], ['og:url', ADDRESS]])
    page = put(page, new RegExp(`(${name}" content=")[^"]*`), (_, a) => a + esc(value));
  page = put(page, /(rel="canonical" href=")[^"]*/, (_, a) => a + ADDRESS);
  page = put(page, /(ld\+json">)([\s\S]*?)(<\/script>)/, (_, a, json, z) => {
    const data = JSON.parse(json), of = type => data['@graph'].find(g => g['@type'] === type), crumbs = of('BreadcrumbList');
    Object.assign(of('WebApplication'), { name: 'CourtDraw — Tactics Board for PE Teachers', description: about });
    crumbs.itemListElement = [crumbs.itemListElement[0], { '@type': 'ListItem', position: 2, name: 'PE Teachers', item: ADDRESS }];
    of('FAQPage').mainEntity = FAQ.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } }));
    return a + JSON.stringify(data, null, 2).replace(/</g, '\\u003c') + z;
  });
  page = put(page, /(<ol class="bc-list">)[\s\S]*?(\n *<\/ol>)/, (_, a, z) => `${a}\n        <li><a href="/">Home</a></li>\n        <li>PE Teachers</li>${z}`);
  page = page.replace(/href="\/app\?court=basketball_half" class="btn btn-primary" style/, `href="${BOARD}" class="btn btn-primary" style`);
  page = put(page, /( *<\/style>)/, (_, a) => STYLE + planStyle + a);
  return put(page, /\n<\/body>/, () => `\n${planScript}\n\n</body>`);
}
