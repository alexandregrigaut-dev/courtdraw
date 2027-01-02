// The page for PE teachers, /pe-teachers/, which our ads lead to. It takes the
// head, the menu, the styles and the footer from the basketball page and the
// price block from the homepage, so that they stay the same. The texts are here.
//
// Written by: node scripts/sync-plays.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { movingDevice, picture } from './ad-pages.mjs';
import { DRILL_SCRIPT, drawingStyle, FREE, freeLessons, inWords, LIVE, movingDrill, PROMISE } from './lesson-pages.mjs';
import { ANIMATE, WATCH } from './plan-words.mjs';
import { movingPicture } from './moving-picture.mjs';
import { COUNTRIES } from './visitor-price.mjs';

export const PE_FILE = 'pe-teachers/index.html';
// courts=pe: the list of courts asks "What do you teach?", with the sports of a school first.
const BOARD = '/app?courts=pe', ADDRESS = 'https://courtdraw.app/pe-teachers/', GUIDE = '/guides/coaching-a-sport-you-have-never-played/';
const TITLE = 'Tactics Board for PE Teachers | CourtDraw';
const ABOUT = 'One board for the sports you teach: %%COURTS%% courts and pitches for %%SPORTS%% sports. Show the class where to stand and where to move. Free on one court, no account needed.';
const LINE = LIVE ? PROMISE : 'Pick the court, move the players, draw the arrows and show the class on your tablet or the big screen.';
const UNDER = LIVE ? `${inWords(FREE)} lessons and one court are free. No account, no card.` : 'Free on one court. No account, no card.';
export const PE_COURTS = [['basketball_half', 'Basketball'], ['volleyball', 'Volleyball'], ['football_full', 'Football / Soccer'], ['netball', 'Netball'], ['rugby_union', 'Rugby'], ['badminton_singles', 'Badminton']];
// The same six places in the United States.
export const US_COURTS = [['basketball_half', 'Basketball'], ['football_full', 'Soccer'], ['volleyball', 'Volleyball'], ['pickleball', 'Pickleball'], ['american_football', 'American Football'], ['badminton_singles', 'Badminton']];
const PLAYS = ['basketball_give_and_go', 'volleyball_pass_set_hit', 'football_give_and_go', 'netball_circle_feed', 'badminton_clear_drop', 'rugby_draw_and_pass'];
// The play at the top, in words for somebody who never played basketball.
const TOP = 'basketball_give_and_go', TOP_WORDS = ['A passes to B, a teammate at the side.', 'A walks away, as if there were nothing left to do.', 'A runs past X, the defender, to the basket.', 'B passes the ball back.', 'A shoots from close to the basket.'];
// And its letters, on this page only: A and B play together, X defends.
const lettered = play => { let n = 0; return { ...play, tokens: play.tokens.map(t => ({ ...t, label: t.team === 'red' ? 'X' : 'AB'[n++] })) }; };
// A teacher plans a lesson, not a training.
const SESSION = '1 session: plan your lesson, start it on court, send it by link';
// What Pro adds, for a teacher.
const PRO = ['All %%COURTS%% courts', WATCH, 'Unlimited sessions', 'Unlimited saved plays', 'Change every ready-made play', ANIMATE, 'Pictures without the mark, and PDF'];
const LESSONS = 4 * FREE, LESSONS_LINE = `All ${LESSONS} ready-made PE lessons`;   // four of every sport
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
    /* Two buttons, what is free, and the link for the computer: all on the first screen of a phone. */
    /* The link stands in the middle of the picture, and stays there when "Play again" appears. */
    .ad-hero .says .under-play { display: grid; grid-template-columns: 1fr; justify-items: center; }
    .pe-go { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
    .pe-go .btn { justify-content: center; } .pe-go .btn-ghost { min-height: 48px; padding: 11px 24px; border-color: #64748b; }
    .pe-send { min-height: 44px; padding: 0 12px; background: none; border: 0; color: #93c5fd; font: inherit; font-size: 0.9rem; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    .pe-send[hidden] { display: none; }
    /* With large text the two buttons of the menu stay on the screen. */
    @media (min-width: 361px) and (max-width: 480px) { nav .nav-logo { font-size: min(1.1rem, 5vw); } nav .nav-cta .btn { font-size: min(0.875rem, 4vw) !important; } }
    @media (max-width: 360px) { nav .nav-logo { font-size: min(0.9rem, 4vw); } nav .nav-cta .btn { font-size: min(0.8rem, 3.6vw) !important; } }
    .ad-hero .under { color: #cbd5e1; font-size: 0.9rem; }
    @media (max-width: 680px) { .ad-hero { padding-top: 24px; } .ad-hero .under { order: 0; } .ad-hero .device { margin-top: 12px; } }
    @media (min-width: 681px) { .pe-send { display: none; } }
    @media (min-width: 1000px) { .pe-go { justify-content: flex-start; } }
    /* Seven lessons: on a phone two in a row and the last one wide; four and three on a tablet, one row on a computer. */
    #lessons { padding-top: 32px; scroll-margin-top: 64px; } .ad-hero:has(+ .pe-lessons) { padding-bottom: 16px; } .pe-lessons .section-header { margin-bottom: 24px; } .pe-lessons h2, .pe-lessons p { text-wrap: balance; } .pe-lessons h2 { margin-bottom: 10px; line-height: 1.2; } .pe-lessons .section-header p { color: #cbd5e1; line-height: 1.5; } .pe-lessons .sports { grid-template-columns: repeat(6, 1fr); } .pe-lessons .sport { grid-column: span 3; } .pe-lessons .sport:last-child { grid-column: 1 / -1; }
    .pe-lessons .sport span { flex-direction: column; justify-content: flex-start; min-height: 58px; padding: 8px 6px; font-size: 0.875rem; } .pe-lessons .sport b { color: #93c5fd; font-size: 0.8rem; }
    .pe-all { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px 18px; margin-top: 20px; } .pe-all span { color: #cbd5e1; }
    /* Who comes from a lesson for the price of Pro (#pro-plan) sees that plan first, also on a phone, with Monthly and Yearly above it. */
    html:has(#pro-plan:target) { scroll-behavior: auto; } #pro-plan { scroll-margin-top: 152px; } @media (max-width: 859px) { #pro-plan:target { order: -1; } }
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
    @media (min-width: 700px) { .sports { grid-template-columns: repeat(6, 1fr); gap: 12px; } .pe-lessons .sports { grid-template-columns: repeat(12, 1fr); } .pe-lessons .sport { grid-column: span 3; } .pe-lessons .sport:nth-child(n + 5) { grid-column: span 4; } }
    @media (min-width: 1000px) {
      .pe-lessons .sports { grid-template-columns: repeat(7, 1fr); } .pe-lessons .sport:nth-child(n) { grid-column: auto; }
      .plays-grid { grid-template-columns: repeat(3, 1fr); }
      .pe-two { grid-template-columns: 1fr 1fr; align-items: center; gap: 56px; }
      .pe-two .device .wide { height: auto; width: 480px; }
    }
`;
// The first drill of a lesson moves at the top; on a phone the words, the drill and the two
// buttons stand on the first screen, also inside Instagram and under the cookie question.
const DRILL_STYLE = `    .picture .drill [data-ball] { visibility: visible; } .stage { position: relative; width: fit-content; max-width: 100%; margin: 0 auto; } .ad-hero .drill { display: block; overflow: hidden; background: #2f4b57; } .ad-hero h1 { text-wrap: balance; } .drill.device svg { width: 370px; max-width: none; height: auto; }
    .ad-hero .says { width: auto; min-width: 0; } .ad-hero .hero-say { margin-top: 10px; } .hero-say p { text-align: center; } #hero-again { position: absolute; bottom: 12px; right: 12px; padding: 0 10px; border-radius: 10px; background: var(--bg); }
    .sport.drill svg { width: 100%; height: auto; aspect-ratio: 5 / 3; background: #2f4b57; }
    @media (max-width: 680px) {
      .breadcrumb { position: absolute; width: 1px; height: 1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); }   /* room for the drill; it stays in the page */
      .ad-hero { padding-top: 12px; } .ad-hero h1 { margin-bottom: 6px; font-size: min(1.75rem, 10.6vw); } .ad-hero .line { font-size: 1rem; line-height: 1.4; margin-bottom: 0; }
      .ad-hero .picture { order: 1; } .ad-hero .drill { margin-top: 10px; padding: 4px; border-radius: 18px; } .ad-hero .hero-say { margin-top: 6px; }
      .ad-hero .pe-go { order: 2; margin: 10px -12px 0; gap: 8px; } .pe-go .btn.btn { min-height: 48px; padding: 8px 14px; font-size: 1rem; white-space: nowrap; } .ad-hero .under { order: 3; } .ad-hero .pe-send { order: 4; }
      .ad-hero { --rest: 20.2rem; } #pc-bar ~ main .ad-hero { --rest: 24.2rem; } .drill.device svg { height: clamp(130px, 100vh - var(--rest), 320px); height: clamp(130px, 100svh - var(--rest), 320px); width: auto; max-width: 100%; }
      @media (max-width: 380px) { #pc-bar ~ main .ad-hero { --rest: 25.4rem; } .pe-go .btn.btn { padding: 8px 9px; font-size: 0.95rem; } }
    }
    @media (min-width: 1000px) { .ad-hero .container > :first-child { margin-bottom: 0; } }
`;

// Which currency: from the time zone of the device. Nothing is sent anywhere.
const ZONES = `  // The time zone of the device tells the country well enough for "about £5".
  // Nothing is asked from another site; a zone that is not here sees euro.
  (function currencyFromTimeZone() {
    let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* euro */ }
    const country = ${COUNTRIES}.find(c => c[1].test(zone));
    if (country) { currentCurrency = COUNTRY_TO_CURRENCY[country[0]]; renderPricing(); }
    // The courts of American schools. Without this script the other six stay.
    if (country && country[0] === 'US') document.querySelectorAll('.pe-courts .sport').forEach(a => {
      const [id, name] = a.dataset.us.split('|'); a.href = '/app?court=' + id; a.querySelector('img').src = '/assets/courts/' + id + '.svg'; a.querySelector('span').textContent = name;
    });
  })();
`;

// From the phone to the computer at school: the share window of the phone, else the
// link is copied. No address is asked. It is there only while scripts run.
const SEND = `<button type="button" class="pe-send" hidden><span aria-live="polite">Send this page to my school computer</span></button>
      <script src="/src/send-link.js"></script>
      <script>
      (function () {
        var button = document.querySelector('.pe-send'); button.hidden = false;
        sendLink({ button: button, url: '${ADDRESS}', title: '${TITLE}', say: function (t) { button.firstChild.textContent = t; } });
      })();
      </script>`;

// The block of the free lessons, each with a picture of its first drill. The names of the sports.
const SPORT = { basketball: 'Basketball', football: 'Football (soccer)', volleyball: 'Volleyball', handball: 'Handball', badminton: 'Badminton', tennis: 'Tennis', pickleball: 'Pickleball' };
function lessons(root, free, esc) {
  const all = Object.keys(SPORT).flatMap(dir => fs.readdirSync(path.join(root, 'lessons/data', dir)).map(f => JSON.parse(fs.readFileSync(path.join(root, 'lessons/data', dir, f), 'utf8'))));
  const one = key => { const [v, ...more] = new Set(all.map(l => l[key])); if (more.length) throw new Error(`pe-page: the lessons differ in ${key}`); return v; };
  if (all.length !== LESSONS || free.length !== FREE) throw new Error('pe-page: the headline says another number of lessons');
  return `<section class="sp-section pe-lessons" id="lessons">
  <div class="container">
    <div class="section-header">
      <h2>${inWords(FREE)} Free Lessons</h2>
      <p>One for each sport, ${one('minutes')} minutes, age ${one('age')} (UK Years 4 to 7, US Grades 3 to 6). A <span class="whole">warm-up</span>, drills that move and a small game, with words for the children and a page to print.</p>
    </div>
    <div class="sports">
${free.map(({ l, at, svg }) => `      <a class="sport drill" href="${at}">${svg}<span><b>${SPORT[l.sport]}:</b> ${esc(l.name)}</span></a>`).join('\n')}
    </div>
    <p class="pe-all"><a class="btn btn-ghost" href="/lessons/">See All ${all.length} Lessons</a> <span>The other ${all.length - free.length} come with Pro.</span></p>
  </div>
</section>

`;
}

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
  const plans = get(home, /<div class="switch"[\s\S]*?Cancel anytime\.<\/p>/, 'the price block').replace(/href="login/g, 'href="/login').replace('<div class="plan pro">', '<div class="plan pro" id="pro-plan">').replace('href="/app?courts=1"', `href="${BOARD}"`).replace('<li>1 training session</li>', `<li>${SESSION}</li>`)
    .replace(/<li>All \d+ courts<\/li>[\s\S]*?(?=\s*<\/ul>)/, () => [...PRO, ...(LIVE ? [LESSONS_LINE] : [])].map(l => `<li>${fill(l)}</li>`).join('\n          '));
  const planStyle = get(home, / {4}\.switch \{[\s\S]*?\.plan li::before[^\n]*\n/, 'the style of the price block') + get(home, / {4}@media \(min-width: 860px\) \{ \.plans[^\n]*\n/, 'the style of the plans');
  // Only the homepage may ask GeoJS for the country: the privacy page says so.
  const planScript = put(get(home, /<script>\s*\/\/ Localized display pricing[\s\S]*?<\/script>/, 'the script of the prices').replace(/'login\.html/g, "'/login.html"),
    / {2}\/\/ Best-effort geo-IP[\s\S]*?\n {2}\}\)\(\);\n/, ZONES);

  const free = LIVE && freeLessons(root), drill = LIVE && movingDrill(free[0]);
  const main = `<main>
<section class="sp-hero ad-hero">
  <div class="container">
    <div>
      <h1>${LIVE ? `${LESSONS} PE Lessons, Ready to Teach` : 'The Sports You Teach in PE, on One Board'}</h1>
      <p class="line">${LINE}</p>
      ${LIVE ? `<div class="pe-go"><a href="${drill.at}" class="btn btn-primary">Open a free lesson</a> <a href="/lessons/" class="btn btn-ghost">All ${LESSONS} lessons</a></div>` : button('Draw a play, free')}
      <p class="under" style="margin-top:12px;">${UNDER}</p>
      ${SEND}
    </div>
    ${LIVE ? drill.html : movingDevice(movingPicture(plays.map(p => (p.id === TOP ? lettered(p) : p)), TOP, esc, TOP_WORDS), { alt: 'A give-and-go drawn on a basketball half court in CourtDraw: a player passes, runs past the defender and gets the ball back.', more: '/plays/' })}
  </div>
</section>

${LIVE ? lessons(root, free, esc) : ''}<section class="sp-section pe-courts">
  <div class="container">
    <p>Look at every court. The first one you use stays free.</p>
    <div class="sports">
${PE_COURTS.map(([id, name], i) => `      <a class="sport" href="/app?court=${id}" data-us="${US_COURTS[i].join('|')}"><img src="/assets/courts/${id}.svg" width="150" height="90" alt="" loading="lazy"><span>${name}</span></a>`).join('\n')}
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
  page = put(page, /( *<\/style>)/, (_, a) => STYLE + (LIVE ? DRILL_STYLE + drawingStyle(root, '.drill').replace(/^/gm, '    ') + '\n' : '') + planStyle + a);
  if (LIVE) page = put(page, /(?<=<!-- moving -->\n)[\s\S]*?(?=\n<!-- \/moving -->)/, DRILL_SCRIPT);
  return put(page, /\n<\/body>/, () => `\n${planScript}\n\n</body>`);
}
