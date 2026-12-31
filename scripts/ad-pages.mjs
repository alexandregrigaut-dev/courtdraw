// The pages of sports with a play that moves at the top: basketball and football,
// where our ads lead to, futsal and volleyball. The texts are here; the pictures
// come from the library and the formations of the app; the coaching sections, the
// menu and the footer are kept as they stand in the page.
//
// Written by: node scripts/sync-plays.mjs. Another sport gets the same page with a
// text of its own in AD, and its name in AD_PAGES of the two generate-seo-pages.
// Without `plays` the page shows all plays of the sport, right under the first
// screen, so that a new play comes by itself.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { MOVING_SCRIPT, MOVING_STYLE, movingPicture } from './moving-picture.mjs';
import { heading } from './play-pages.mjs';
import { ANIMATE, SESSIONS, WATCH, WATCH_FREE } from './plan-words.mjs';

const OFFLINE = 'Yes. It runs in the browser on iPad, phone and laptop. Open it a couple of times with a connection first; after that, the board also opens without one.';
// On a phone the first visit has the question about cookies below: a good third of the drawing is what is left to see.
const START = MOVING_SCRIPT.replace('{ threshold: 0.5 }).observe(picture)', "{ threshold: 0.35 }).observe(picture.querySelector('.device'))");
if (START === MOVING_SCRIPT) throw new Error('ad-pages: the script of the moving play has changed');
const FREE = ['3 saved plays', WATCH_FREE, 'Every ready-made play to open', 'Formations', 'Sharing a one-step play by link', 'Pictures with a small CourtDraw mark'];
const PRO = ['All %%COURTS%% courts', WATCH, SESSIONS, 'Unlimited saves', ANIMATE, 'PDF', 'Pictures without the mark'];
export const AD = {
  Basketball: {
    file: 'basketball-tactics-board/index.html', board: '/app?court=basketball_half',
    title: 'Basketball Tactics Board | Free Online Coaching Board',
    about: 'Free online basketball coaching board and play designer. Drag players, draw cuts, passes and screens, and share the play by link. No download needed.',
    small: 'Free online basketball coaching board', h1: 'Basketball Tactics Board and Play Designer',
    line: 'Drag your players, draw cuts, passes and screens, and send the play to your team by link.',
    button: 'Start Drawing Free', play: ['basketball_pick_and_roll', 'Open the Pick and Roll'],
    under: 'Free on one court. No download, no account, no card.',
    picture: { more: '/plays/#basketball', alt: 'Pick and roll drawn on a half court in CourtDraw: the center screens, rolls to the hoop and gets the pass.' },
    benefits: [
      ['Your team sees the play before practice', 'Send a link. It opens in the browser on their phone, with nothing to install.'],
      ['Start from a play, not an empty court', 'Open the pick and roll, Horns or a baseline inbounds set, then change it for your team.'],
      ['Works where you coach', 'Draw with your finger on a phone or tablet, or with a mouse on a laptop.']],
    how: ['How to Draw a Basketball Play Online', [
      ['Open the court', 'The players are already on it. Drag them where you want them.'],
      ['Draw the play', 'Use solid arrows for passes and dashed arrows for cuts, or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    plays: ['Six plays, free to open. All of them are on the half court.', ['basketball_pick_and_roll', 'basketball_give_and_go', 'basketball_horns', 'basketball_pass_and_cut', 'basketball_23_zone', 'basketball_baseline_box']],
    free: ['One court of your choice. Basketball: half and full court.', ...FREE],
    pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about $7 or $59). Cancel anytime.',
    faq: [
      ['Is there a free basketball tactics board?', "Yes. CourtDraw is free on one court of your choice, with 3 saved plays and sharing by link. Basketball: half and full court. You don't need an account or a card to start."],
      ['How do I draw basketball plays online?', 'Open the half court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show cuts. Then save the play or share it by link.'],
      ['Can I use it as a basketball playbook maker?', 'Yes. Save your plays and open them again when you need them. Free keeps 3 plays, Pro has no limit and makes PDFs you can print.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Basketball Plays Free',
    words: [[/touchline/g, 'sideline'], [/ustomise/g, 'ustomize'], [/separate phases(?! (?:with|\(part of) Pro)/g, 'separate phases with Pro']],
  },
  Football: {
    file: 'football-tactics-board/index.html', board: '/app?court=football_full',
    title: 'Football Tactics Board & Formation Maker | Free Online',
    about: 'Free online football tactics board and formation maker. Pick 4-3-3, 4-4-2 or 3-5-2, drag your players, draw runs and passes, and share by link.',
    small: 'Free online football tactics board', h1: 'Football Tactics Board and Formation Maker',
    line: 'Pick a formation, drag the players and send the line-up to your team by link.',
    button: 'Set Up Your Team Free', play: ['football_overlap_left', 'Open the Overlapping Full-Back'],
    under: 'Free on one pitch. No download, no account, no card.',
    formations: 'football_full', picture: { more: '/plays/#football', wide: '255 40 645 430', alt: 'An overlap drawn on a football pitch in CourtDraw: the left-back runs outside the winger, gets the pass and crosses.' },
    benefits: [
      ['Your line-up in a few taps', 'Choose from six formations, including 4-3-3, 4-4-2 and 3-5-2, then drag any player.'],
      ['The team sees it before training', 'Send the link to your group. It opens in the browser, with nothing to install.'],
      ['Show the move, not just the shape', 'Draw runs and passes, or open a ready-made move such as the overlap and change it.']],
    how: ['How to Set Up Your Football Team Online', [
      ['Pick a formation', 'Tap Formations and choose one. The players move into place.'],
      ['Make it yours', 'Drag players, and tap one to change its label to a shirt number or initials.'],
      ['Send it', 'Draw the runs and passes, then tap Share and send the link.']]],
    plays: ['Six moves, free to open and to change on your free pitch. Watch two of them move, step by step; with Pro all of them do.', ['football_overlap_left', 'football_high_press', 'football_build_up', 'football_counter_3v2', 'football_give_and_go', 'football_corner_near_post']],
    free: ['One pitch of your choice. Football: half and full pitch.', ...FREE],
    pro: ['All %%COURTS%% courts and pitches', ...PRO.slice(1)],
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free football tactics board?', "Yes. CourtDraw is free on one pitch of your choice, with 3 saved plays and sharing by link. Football: half and full pitch. You don't need an account or a card to start."],
      ['How do I draw football plays online?', 'Open the pitch, pick a formation and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save it or share it by link.'],
      ['Which formations can I use?', '4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 4-1-4-1 and 5-3-2. Drag the players to make any other shape.'],
      ['Is this a soccer tactics board too?', 'Yes. Football and soccer are the same game here, and the pitch in the app is called Football / Soccer.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Football Plays Free',
    words: [[/\bsideline/g, 'touchline'], [/\bdefense/g, 'defence'], [/\bcenter-back/g, 'centre-back'],
      [/so you can diagram 11v11 formations and half-pitch set pieces side by side, then share/, 'so you can diagram 11v11 formations as well as half-pitch set pieces, then share']],
  },
  Futsal: {
    file: 'futsal-tactics-board/index.html', board: '/app?court=futsal',
    title: 'Futsal Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free online futsal tactics board for coaches. Draw 1-2-1 rotations, pivot play, 4v4 mini-futsal sets, pressing systems, and power-play patterns. Works on iPad.',
    small: 'Free online futsal tactics board', h1: 'Futsal Tactics Board and Formation Maker',
    line: 'Draw rotations and pivot plays, and send them to your players by link.',
    button: 'Start Drawing Free', play: ['futsal_pivot_lay_off', 'Open the Pivot Lay-Off'],
    under: 'Free on one court. No download, no account, no card.',
    formations: 'futsal', picture: { more: '/plays/#futsal', alt: 'A pivot play drawn on a futsal court in CourtDraw: the pivot holds the ball and lays it off to a winger, who runs inside and shoots.' },
    benefits: [
      ['Your shape in a few taps', 'Choose a formation, then drag any player.'],
      ['Talk it through before training', 'Send the play by link. Your players open it on their phone, with nothing to install.'],
      ['Start from a futsal play', 'Open the pivot lay-off, a corner or the press on a short throw, then change it for your team.']],
    how: ['How to Draw a Futsal Play Online', [
      ['Open the court', 'Both teams are already on it, in a 1-2-1. Drag the players where you want them.'],
      ['Draw the move', 'Use solid arrows for passes and dashed arrows for runs, or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example futsal.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free futsal tactics board?', "Yes. CourtDraw is free on one court of your choice, for example futsal, with 3 saved plays and sharing by link. You don't need an account or a card to start."],
      ['How do I draw futsal plays online?', 'Open the futsal court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save the play or share it by link.'],
      ['Which futsal formations can I use?', '1-2-1, 2-2, 1-3 and 3-1, each with a goalkeeper. Drag the players to make any other shape, such as a 4-0.'],
      ['Is there a court for 5-a-side too?', 'Yes. The court Futsal Mini / 5-a-side is smaller and has a team of its own. Free covers one court of your choice, Pro opens them all.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Futsal Plays Free', words: [],
  },
  Volleyball: {
    file: 'volleyball-tactics-board/index.html', matchDay: ['volleyball', 'line-up sheet for volleyball'], board: '/app?court=volleyball',
    title: 'Volleyball Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free online volleyball tactics board for coaches. Draw 5-1 rotation, libero systems, serve receive patterns, and block-dig coverages. Works on iPad.',
    small: 'Free online volleyball tactics board', h1: 'Volleyball Tactics Board and Play Designer',
    line: 'Draw serve receive and attack, and send the play to your team by link.',
    button: 'Start Drawing Free', play: ['volleyball_pass_set_hit', 'Open Pass, Set, Hit'],
    under: 'Free on one court. No download, no account, no card.',
    formations: 'volleyball', picture: { more: '/plays/#volleyball', alt: 'Pass, set, hit drawn on a volleyball court in CourtDraw: the libero passes, the setter sets a high ball and the outside hitter attacks cross-court.' },
    benefits: [
      ['Everybody knows their spot', 'Choose a lineup for your six, then drag any player.'],
      ['Your team sees it before practice', 'Send a link. The play opens in the browser on their phone, without an account.'],
      ['Start from a volleyball play', 'Open the quick middle attack, the double block or the W serve receive, then change it for your team.']],
    how: ['How to Draw a Volleyball Play Online', [
      ['Open the court', 'Both teams are already on it, in positions 1 to 6. Drag the players where you want them.'],
      ['Draw the play', 'Use solid arrows for the ball and dashed arrows for the run-up, or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example volleyball.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about $7 or $59). Cancel anytime.',
    faq: [
      ['Is there a free volleyball tactics board?', "Yes. CourtDraw is free on one court of your choice, for example volleyball, with 3 saved plays and sharing by link. You don't need an account or a card to start."],
      ['How do I draw volleyball plays online?', 'Open the volleyball court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show the ball, dashed arrows show how a player moves. Then save the play or share it by link.'],
      ['Can I show all six 5-1 rotations?', 'Yes. Our 5-1 rotation page shows all six, with the order and the places in serve receive, and opens each of them on your board.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Volleyball Plays Free',
    // What stood here was not right, or not the same as our page about the rotations.
    words: [
      [/<strong>6-2<\/strong> \(two setters, three active hitters\)/, '<strong>6-2</strong> (two setters, always three attackers in front)'],
      [/In a 5-1 system, the setter is in the right-back position when serving[\s\S]*?around the libero\./, 'In a 5-1 the same player sets in all six rotations: with three attackers in front while the setter is in the back row, and with two while the setter is in the front row. In a 6-2 the setter always comes from the back row.'],
      [/the traditional serve receive with three passers in a diagonal row and two players near the net free to attack immediately\./, 'three passers in front and two behind, with the setter at the net. Each of them covers a small part of the court.'],
      [/in a 5-1 with a strong libero, only three players pass and three are free at the net\./, 'only three players pass, usually the libero and the two outside hitters. The others get ready to attack.'],
      [/In rotation 1 \(setter in right back\), the outside hitter is[\s\S]*?front-row attackers are available\./, 'In rotation 1 (setter in right back), three attackers stand in the front row: the opposite on the left, a middle blocker in the center and an outside hitter on the right. After the serve they move to their own sides.'],
      [/Reading blocking/, 'Read blocking'],
      [/The gap between the block and the sideline is the most common undefended area — show which player is responsible\./, 'Look at the gap between the block and the sideline as well, and show which player is responsible for it.'],
      [/The libero is the most complex positional role in volleyball because their substitution happens mid-rotation without a whistle\./, 'The libero replaces a player of the back row, usually a middle blocker, between two rallies. This does not count as a substitution.'],
      [/A well-deployed libero allows both outside hitters to focus entirely on attacking[\s\S]*?firepower\./, 'A strong passer as libero can take a larger part of the court in serve receive, so the outside hitters have less to pass.'],
    ],
  },
};

const STYLE = `    /* first screen, benefits and plans: scripts/ad-pages.mjs */
    .ad-hero { padding: 28px 0 48px; text-align: center; }
    .ad-hero .small { color: #93c5fd; font-size: 0.85rem; font-weight: 700; margin-bottom: 8px; }
    .ad-hero h1 { font-size: clamp(1.75rem, 4.4vw, 3rem); line-height: 1.12; margin-bottom: 12px; }
    .ad-hero .line { color: #cbd5e1; font-size: 1.05rem; line-height: 1.5; max-width: 520px; margin: 0 auto 18px; text-wrap: balance; }
    .ad-hero .btn-primary, .sp-cta .btn-primary { min-height: 52px; padding: 13px 28px; }
    .ad-hero .play { display: inline-block; padding: 12px 8px; color: #93c5fd; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
    .ad-hero .under { color: var(--muted); font-size: 0.85rem; text-wrap: balance; }
    .breadcrumb nav { background: none; border: 0; }
    .sp-benefits { padding-top: 16px; }
    .device { width: fit-content; margin: 20px auto 0; padding: 10px; background: #020617; border: 1px solid #334155; border-radius: 26px; box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
    .device svg { display: block; border-radius: 16px; }
    .device .wide { display: none; }
    .device .upright { width: auto; height: min(420px, 74vw); }
    .chips { list-style: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 16px; }
    .chip { padding: 5px 12px; border: 1px solid var(--border2); border-radius: 100px; color: #cbd5e1; font-size: 0.85rem; font-weight: 600; }
    .ad-hero .says { width: 0; min-width: min(100%, 290px); margin: 0 auto; }
    .ad-hero .says .hero-say { max-width: none; }
    .says .under-play { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-top: 2px; }
    .says .under-play a { display: inline-block; padding: 12px 0; color: #93c5fd; font-size: 0.9rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
    .says #hero-again { padding: 0; }
    @media (max-width: 680px) {   /* the play as high as possible: the line about the free court under it, as on the homepage */
      .ad-hero .container { display: flex; flex-direction: column; }
      .ad-hero .container > :first-child { display: contents; }
      .ad-hero .btn-primary { align-self: center; }
      .ad-hero .under { order: 1; margin-top: 10px; }
    }
    @media (min-width: 681px) {
      .device .upright { display: none; }
      .device .wide { display: block; width: auto; height: min(400px, 46vw); max-width: 100%; }
    }
    @media (min-width: 1000px) {
      .ad-hero { padding: 56px 0 64px; }
      .ad-hero .container { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 24px 48px; text-align: left; }
      .ad-hero .line { margin-left: 0; }
      .ad-hero .play { display: block; padding-left: 0; }
      .device { margin-top: 0; }
      .ad-hero .container > :first-child { margin-bottom: 107px; }   /* beside the picture, not beside its sentence */
      .device .wide { height: 340px; }
    }
    .three { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 20px; }
    .box { background: var(--bg3); border: 1px solid var(--border2); border-radius: var(--radius); padding: 24px; }
    .box h2, .box h3 { font-size: 1.1rem; font-weight: 800; margin-bottom: 8px; }
    .box p, .box li { color: #cbd5e1; font-size: 0.95rem; line-height: 1.6; }
    .box ul { padding-left: 20px; }
    .whole { white-space: nowrap; }
    .sp-how.steps .how-grid { grid-template-columns: repeat(3, 1fr); }
    @media (max-width: 860px) { .sp-how.steps .how-grid { grid-template-columns: 1fr; gap: 28px; } }
    .plans-line { text-align: center; color: #cbd5e1; margin-top: 24px; }
${MOVING_STYLE}    /* end of first screen, benefits and plans */
`;

// The play that moves, its sentence and the way to the other plays of the sport.
export const movingDevice = (top, { alt, more, wide }) => `<div class="picture">
      <div class="device" role="img" aria-label="${alt}">
      ${top.upright('up', 'class="upright" aria-hidden="true"')}
      ${top.flat('wide', 'class="wide" aria-hidden="true"', wide)}
      </div>
      <div class="says">
      ${top.says}
      <div class="under-play"><a href="${more}">More plays, step by step</a>${top.again}</div>
      </div>
      ${top.data}`;

// One drawing of the library cut to the court, lying down and standing up. The
// app turns the board the same way on an upright phone.
export function picture(svg, [x, y, w, h], alt, big, on = '') {
  // Eleven players on a full pitch: drawn larger, so their names can be read on a phone.
  if (big) svg = svg.replace(/<circle cx="([\d.]+)" cy="([\d.]+)" r="22"[^>]*><text[\s\S]*?<\/text>/g, (t, a, b) => `<g transform="translate(${a} ${b}) scale(${big}) translate(${-a} ${-b})">${t}</g>`);
  const inner = svg.replace(/^<svg[^>]*>|<\/svg>$/g, '').replace(/<title>[\s\S]*?<\/title>/, '').replace(/<text x="500" y="574"[\s\S]*?<\/text>/, '');
  const own = (s, name) => s.replace(/(\bid="|url\(#)/g, `$1${on}${name}-`);
  const open = (name, box) => `<svg class="${name}" viewBox="${box.join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${alt}">`;
  const straight = inner.replace(/<text x="([\d.]+)" y="([\d.]+)"/g, (t, a, b) => `${t} transform="rotate(-90 ${a} ${+(b - 6).toFixed(1)})"`);
  return `${open('upright', [600 - y - h, x, h, w])}<g transform="translate(600 0) rotate(90)">${own(straight, 'up')}</g></svg>
      ${open('wide', [x, y, w, h])}${own(inner, 'wide')}</svg>`;
}

export async function adPage(root, sport, page, plays, playList, { esc }) {
  const ad = AD[sport], require = createRequire(path.join(root, 'x.js'));
  const { fill } = require('./scripts/court-count.js'), { getFormations } = await import(pathToFileURL(path.join(root, 'src/sports-config.js')));
  const put = (text, re, to) => { if (!re.test(text)) throw new Error(`${ad.file}: ${re} is not there`); return text.replace(re, typeof to === 'function' ? to : () => to); };
  const link = `<a href="${ad.board}" class="btn btn-primary btn-lg">${ad.button}</a>`;
  const { picture: pic } = ad, top = movingPicture(plays, ad.play[0], esc);
  // The formations of the app stand in the first box: under the picture they push the play down on a phone.
  const chipsOf = court => `\n      <ul class="chips">${getFormations(court).map(f => `<li class="chip">${esc(f.name)}</li>`).join('')}</ul>`;
  const item = ([h, p], tag) => `<${tag}>${heading(h)}</${tag}>\n        <p>${esc(p)}</p>`;
  const list = l => `<ul>${l.map(x => `<li>${esc(fill(x))}</li>`).join('')}</ul>`;

  // The coaching part stays; the long introduction stands on top of it.
  let coaching = page.match(/<div class="sp-body">([\s\S]*?)\n {4}<\/div>/)[1].trim();
  const intro = page.match(/<div class="sp-hero-sub">\s*(<p>[\s\S]*?<\/p>)/);
  if (intro) {
    // A page for two courts says so, and leads to both.
    const both = page.match(/<p>This page covers[\s\S]*?<\/p>/), covers = page.match(/<div class="consolidation-note">([\s\S]*?)<\/div>/);
    const links = both && [...covers[1].matchAll(/<a [\s\S]*?<\/a>/g)].join(' and the ');
    coaching = `${intro[1]}\n${both ? `${both[0].replace(/<strong>[\s\S]*?<\/strong>/, () => links)}\n` : ''}${coaching}`;
  }
  for (const [re, to] of ad.words) coaching = coaching.replace(re, to);
  // Below the other sports: the page of Match Day for this one, when there is one.
  const line = ad.matchDay && `\n    <p class="match-day-link" style="text-align:center;margin-top:24px;">Free with it: <a href="/match-day/${ad.matchDay[0]}/" style="display:inline-block;padding:12px 4px;color:var(--accent);text-decoration:underline;">${ad.matchDay[1]}</a></p>`;
  let related = page.match(/<section class="sp-section sp-related"[\s\S]*(?=<section class="sp-cta")/)[0].trim().replace(/\n *<p class="match-day-link"[\s\S]*?<\/p>/, '');
  if (line) related = put(related, /(?=\n {2}<\/div>\n<\/section>)/, line);

  const steps = `<section class="sp-section sp-benefits">
  <div class="container three">
${ad.benefits.map((b, i) => `      <div class="box">\n        ${item(b, 'h2').replace(/\b\d(?:-\d)+\b/g, '<span class="whole">$&</span>')}${ad.formations && !i ? chipsOf(ad.formations) : ''}\n      </div>`).join('\n')}
  </div>
</section>

<section class="sp-section sp-how steps">
  <div class="container">
    <div class="section-header">
      <h2>${esc(ad.how[0])}</h2>
    </div>
    <div class="how-grid">
${ad.how[1].map((s, i) => `      <div class="how-step">\n        <div class="how-num">${i + 1}</div>\n        ${item(s, 'h3')}\n      </div>`).join('\n')}
    </div>
  </div>
</section>`;
  const parts = ad.plays ? [steps, playList(ad.plays[1].map(id => plays.find(p => p.id === id)), ad.plays[0])] : [playList(plays.filter(p => p.sport === sport)), steps];

  const main = `<main>
<section class="sp-hero ad-hero">
  <div class="container">
    <div>
      <p class="small">${esc(ad.small)}</p>
      <h1>${esc(ad.h1)}</h1>
      <p class="line">${esc(ad.line)}</p>
      ${link}
      <div><a href="/app?play=${ad.play[0]}" class="play">${esc(ad.play[1])}</a></div>
      <p class="under">${esc(ad.under)}</p>
    </div>
    ${movingDevice(top, { ...pic, alt: esc(pic.alt) })}
  </div>
</section>

${parts.join('\n\n')}

<section class="sp-section sp-plans">
  <div class="container">
    <div class="section-header">
      <h2>What Is Free, and What Pro Adds</h2>
    </div>
    <div class="three">
      <div class="box">
        <h3>Free</h3>
        ${list(ad.free)}
      </div>
      <div class="box">
        <h3>Pro adds</h3>
        ${list(ad.pro)}
      </div>
    </div>
    <p class="plans-line">${esc(ad.price)}</p>
  </div>
</section>

<section class="sp-section sp-content">
  <div class="container">
    <div class="sp-body">
${coaching}
    </div>
  </div>
</section>

<section class="sp-section sp-faq">
  <div class="container">
    <div class="section-header">
      <h2>${sport} Tactics Board — Questions</h2>
    </div>
    <div class="faq-list">
${ad.faq.map(q => `      <div class="faq-item">\n        ${item(q, 'h3')}\n      </div>`).join('\n')}
    </div>
  </div>
</section>

${related}

<section class="sp-cta" style="background:var(--bg2);border-top:1px solid var(--border);border-bottom:1px solid var(--border);">
  <div class="container">
    <h2>${esc(ad.last)}</h2>
    <p>${esc(ad.under)}</p>
    ${link}
  </div>
</section>

</main>`;

  page = put(page, /<main>[\s\S]*<\/main>/, main);
  page = put(page, /<title>[^<]*</, `<title>${esc(ad.title)}<`);
  for (const p of ['og', 'twitter']) {
    page = put(page, new RegExp(`(${p}:title" content=")[^"]*`), (_, a) => a + esc(ad.title));
    page = put(page, new RegExp(`(${p}:description" content=")[^"]*`), (_, a) => a + esc(ad.about));
  }
  page = put(page, /(name="description" content=")[^"]*/, (_, a) => a + esc(ad.about));
  page = put(page, /(ld\+json">)([\s\S]*?)(<\/script>)/, (_, a, json, z) => {
    const data = JSON.parse(json), of = type => data['@graph'].find(g => g['@type'] === type);
    of('WebApplication').description = ad.about;
    of('FAQPage').mainEntity = ad.faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } }));
    return a + JSON.stringify(data, null, 2).replace(/</g, '\\u003c') + z;
  });
  page = page.replace(/ {4}\/\* first screen, benefits and plans[\s\S]*?\/\* end of first screen, benefits and plans \*\/\n/, '');
  page = put(page, /( *<\/style>)/, (_, a) => (ad.formations ? STYLE.replace(/(?=    \.whole )/, '    .box .chips { justify-content: flex-start; margin-top: 12px; padding: 0; }\n') : STYLE) + a).replace(/&display=swap/g, '&display=optional');   // the text does not jump when the font comes
  page = put(page.replace(/\n*<!-- moving -->[\s\S]*?<!-- \/moving -->\n*/, '\n\n'), /\n<\/body>/, `\n<!-- moving -->\n${START}\n<!-- /moving -->\n\n</body>`);
  return page.replace(/href="\/courtdraw-app\.html\?court=/g, 'href="/app?court=');
}
