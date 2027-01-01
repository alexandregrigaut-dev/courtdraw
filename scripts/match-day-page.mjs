// Writes the pages of Match Day: /match-day/, and the app for the home screen in
// match-day/app/, which has an address of its own, https://matchday.courtdraw.app
// (rules in netlify.toml), and there the page /install. Each is one file with its styles, its
// script and its courts in it, so that sw.js keeps all of it and it opens on
// a pitch without a connection. The pages for one sport, /match-day/volleyball/ and so
// on, are the first page with other words: match-day-sports.mjs. The code is in match-day/, the courts come from
// src/court-svgs.js, the logo from the homepage.
//
//   node scripts/match-day-page.mjs      (tests/match-day.mjs fails while it is old)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FOLLOW_ROW } from './follow-links.mjs';
import { SPORT_PAGES } from './match-day-sports.mjs';
import { GAMES, SPORTS } from '../match-day/teams.mjs';

const { plannerLine } = createRequire(import.meta.url)('./planner-pages-data.js');

// The part of the court that is shown, turned: our goal at the bottom, and in
// basketball the basket we attack at the top. onPage() in teams.mjs knows this.
const COURTS = Object.entries(SPORTS).map(([sport, { court, view }]) => (view
  ? [sport, court, `-8 0 ${view.width} ${view.height}`, `matrix(0 -1 1 0 ${-8 - view.left} ${view.top})`] : [sport, court, '-8 -8 476 464', 'matrix(0 1 -1 0 530 -276)']));
const BY_NAME = Object.entries(SPORTS).sort(([, a], [, b]) => (a.name < b.name ? -1 : 1));
// The smallest team first, in the order of the page and not of the links.
const SIZES = Object.entries(GAMES).filter(([, g]) => g.size).sort(([, a], [, b]) => parseInt(a.size, 10) - parseInt(b.size, 10)).map(([game, g]) => [game, g.size]);

export const PICTURE = { width: 900, height: 1052 };

export function files(root) {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), drawings = createRequire(path.join(root, 'x.js'))('./src/court-svgs.js');
  const logo = read('index.html').match(/<div class="nav-logo-mark">[\s\S]*?(<svg[\s\S]*?<\/svg>)/)[1].replace('<svg', '<svg aria-hidden="true"');
  const court = ([sport, id, box, turn]) => `<svg data-sport="${sport}" viewBox="${box}" aria-hidden="true"><g transform="${turn}">${drawings[id].replace(/<text[\s\S]*?<\/text>/g, '').replace(/\n\s*/g, '')}</g></svg>`;
  // The files become one script: no import between them, and no comments.
  const scriptOf = (...names) => names.map(f => read(`match-day/${f}.mjs`).replace(/^import .*\n/gm, '').replace(/^export /gm, '').replace(/^\s*\/\/.*\n/gm, '')).join('\n').replace(/\n{2,}/g, '\n');
  const stepper = (id, words) => `<div class="part"><label for="${id}">${words}</label><div class="stepper"><button type="button" data-more="${id}" data-by="-1" aria-label="Fewer ${id}">−</button><input id="${id}" inputmode="numeric" autocomplete="off" maxlength="2"><button type="button" data-more="${id}" data-by="1" aria-label="More ${id}">+</button></div></div>`;
  const choice = (name, all) => `<div class="choice"${name === 'size' ? ' id="sizes"' : ''}>${all.map(([value, words]) => `<label><input type="radio" name="${name}" value="${value}"><span>${words}</span></label>`).join('')}</div>`;
  const script = scriptOf('plan', 'teams', 'lines', 'schedule', 'rotations', 'sheet', 'carry', 'next', 'past', 'install', 'page');
  const icons = `<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
  <link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content="Match Day" />`;
  const font = `<link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="preload" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=optional" as="style" onload="this.onload=null;this.rel='stylesheet'">`;
  // The same page again and again. app: on the home screen, where every other page is
  // at home. sport: the page for one sport, on courtdraw.app only.
  const home = 'https://courtdraw.app', text = words => words.replace(/&/g, '&amp;'), page = (app, sport) => `${head(app, SPORT_PAGES[sport])}<body data-step="match"${app ? ' data-app' : ''}${sport ? ` data-for="${sport}"` : ''}>
${body(app, sport)}<script type="module">
${script}</script>
</body>
</html>
`;
  const head = (app, own) => `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Written by scripts/match-day-page.mjs: change the files in match-day/, then run it. -->
${app ? `  <!-- A line-up that comes along from the browser leaves the address first. -->
  <script>if(location.hash.indexOf('#t=')===0){window.carriedTeam=location.hash.slice(3);history.replaceState(history.state,'',location.pathname+location.search);}</script>
` : ''}  <!-- A shared sheet leaves the address before anything else can read it. It stays with this page of the history, for a reload. -->
  <script>(function(){var h=location.hash,s=history.state;if(h.indexOf('#m=')===0)history.replaceState(s={sheet:h.slice(3)},'',location.pathname+location.search);if(s&&typeof s.sheet==='string')window.sharedSheet=s.sheet;})();</script>
  <!-- Google Analytics loads only after "Accept": see src/privacy-choice.js -->
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}</script>
  <script src="/src/privacy-choice.js"></script>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0${app ? ', viewport-fit=cover' : ''}" />
  <title>${app ? 'Match Day' : own ? text(own.title) : `Free Substitution Planner for ${Object.keys(SPORTS).length} Team Sports | CourtDraw`}</title>
  <meta name="description" content="${own ? text(own.description) : 'Free line-up and substitution plan with fair playing time for football (soccer), basketball, hockey, volleyball, netball and more. One sheet to print.'}" />
  <link rel="canonical" href="https://courtdraw.app/match-day/${own ? `${own.slug}/` : ''}" />
  <!-- No og:url: an app that opens it in place of the link would lose the sheet. -->
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CourtDraw" />
  <meta property="og:title" content="${own ? text(own.heading) : 'Match Day: line-up, changes and fair minutes'}" />
  <meta property="og:description" content="${own ? text(own.description) : 'The whole match on one sheet. Free for coaches of youth teams: football, soccer, basketball and more sports.'}" />
  <meta property="og:image" content="https://courtdraw.app/match-day/share.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Match Day, with a line-up on a pitch and the changes of a match" />
  <meta name="twitter:card" content="summary_large_image" />
  ${app ? `<link rel="manifest" href="/manifest.json?match-day" />
  ${icons}` : `<link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/icons/icon-192.png" />`}
  <meta name="theme-color" content="#0a1628" />
  ${font}
  <style>
${read('match-day/page.css')}  </style>
</head>
`;
  // The picture has the shape of the paper: see match-day-examples.mjs.
  const aboutOf = own => `<section id="about" class="own" aria-labelledby="h-about"><div>
${own.about}
</div>
<div class="shown"><figure><img src="/match-day/${own.slug}/sheet.webp" width="${PICTURE.width}" height="${PICTURE.height}" alt="${text(own.alt)}" loading="lazy"><figcaption>${text(own.caption)}</figcaption></figure>
<p class="to-draw"><a href="/${own.board[0]}/">${text(own.board[1])}</a></p>${['basketball', 'football'].includes(own.slug) ? plannerLine(own.slug, to => `<p class="to-draw"><a href="${to}">And the training before the match?</a></p>`) : ''}</div></section>`;
  const body = (app, sport, own = SPORT_PAGES[sport]) => `<header class="top">
  <a href="${app ? home : ''}/" aria-label="CourtDraw, home">${logo}</a>
  ${own ? '<p class="brand">Match Day</p>' : '<h1>Match Day</h1>'}
  <button type="button" id="undo" disabled>Undo</button>
</header>
${own ? `<h1 class="own">${text(own.heading)}</h1>
` : ''}${app ? '' : '<p class="free">Free, no account. Type names, get the plan.</p>\n'}<nav class="steps" aria-label="Steps"><button type="button" data-go="match">1 Match</button><button type="button" data-go="line-up">2 Line-up</button><button type="button" data-go="plan">3 Plan</button></nav>
<main>
${app ? `  <section id="carried" class="told asks" aria-labelledby="carried-words" hidden>
    <p id="carried-words"></p>
    <div><button type="button" class="btn" id="carried-yes">Keep it</button><button type="button" class="btn ghost" id="carried-no">No, thanks</button></div>
  </section>
` : ''}  <section id="other-sport" class="told asks" aria-labelledby="other-words" hidden>
    <p id="other-words"></p>
    <div><button type="button" class="btn" id="other-yes">Change</button><button type="button" class="btn ghost" id="other-no">Keep it</button></div>
  </section>
  <section id="match" aria-labelledby="h-match">
    <h2 id="h-match" tabindex="-1" class="unseen">Match</h2>
    <fieldset>
      <legend>Sport</legend>
      <div class="sports">${choice('sport', ['football', 'basketball'].map(sport => [sport, SPORTS[sport].name]))}<button type="button" id="more-sports" aria-expanded="false" aria-controls="all-sports">More sports</button></div>
      <div id="all-sports" role="group" aria-label="More sports" hidden>${BY_NAME.map(([sport, { name }]) => `<button type="button" data-sport="${sport}">${name}</button>`).join('')}</div>
      ${choice('size', SIZES)}
    </fieldset>
    <label class="label" for="names">Players <span id="count">0</span></label>
    <textarea id="names" rows="8" placeholder="Leo&#10;Mia&#10;7 Sam" autocomplete="off" autocapitalize="words" spellcheck="false" aria-describedby="about-names"></textarea>
    <p class="note" id="about-names">First names or numbers are enough, one per line. Names stay on this device. <span id="goal-first">The first one starts in goal.</span></p>
    <p class="note warn" id="too-many" hidden>24 players is the most. Any after that are left out.</p>
    <fieldset id="kind-box" hidden>
      <legend>Plan</legend>
      ${choice('kind', [['minutes', 'By minutes'], ['lines', 'By lines']])}
    </fieldset>
    <fieldset class="time" id="time-box">
      <legend>Time</legend>
      <div class="parts">${stepper('periods', 'Periods')}${stepper('minutes', 'Minutes each')}</div>
      <div role="radiogroup" id="changes-box" aria-labelledby="changes-words" aria-describedby="every"><p class="sub" id="changes-words">Changes in each period</p>${choice('changes', [0, 1, 2, 3, 4, 5].map(n => [n, n]))}</div>
      <p class="note" id="every"></p>
    </fieldset>
    <fieldset class="time" id="lines-box" hidden>
      <legend>Lines</legend>
      <div id="count-box">
        <div role="radiogroup" aria-labelledby="lines-words" aria-describedby="fit"><p class="sub" id="lines-words">Lines of three</p>${choice('lines', [1, 2, 3, 4].map(n => [n, n]))}</div>
        <div role="radiogroup" aria-labelledby="defenders-words" aria-describedby="fit"><p class="sub" id="defenders-words">Pairs of defenders</p>${choice('defenders', [1, 2, 3, 4].map(n => [n, n]))}</div>
      </div>
      <p class="note" id="fit"></p>
      <div role="radiogroup" id="share-box" aria-label="The same lines, or equal time" aria-describedby="about-share">${choice('equal', [['same', 'Same lines all match'], ['equal', 'Share the ice equally']])}</div>
      <p class="note" id="about-share"></p>
    </fieldset>
    <fieldset class="time" id="sets-box" hidden>
      <legend>Sets</legend>
      ${choice('sets', [[3, 'Best of 3'], [5, 'Best of 5']])}
      <label class="check"><input type="checkbox" id="every-set"> All sets are played</label>
      <label class="check"><input type="checkbox" id="pairs"> Change pairs in the middle of a set</label>
      <p class="note" id="about-sets"></p>
    </fieldset>
    <fieldset class="time" id="front-box" hidden>
      <legend>Front row</legend>
      <div id="front-ticks">
        <p class="sub" id="trained-words">Trained for the front row</p>
        <p class="note" id="who-front">Check who can play prop (1 and 3) and who can play hooker (2).</p>
        <div class="ticks" id="trained" role="group" aria-labelledby="trained-words" aria-describedby="who-front about-front"></div>
        <p class="note" id="about-front"></p>
      </div>
      <label class="check"><input type="checkbox" id="uncontested" aria-describedby="about-uncontested"> Uncontested scrums</label>
      <p class="note" id="about-uncontested">Only when the referee or your competition says so.</p>
      <p class="note" id="ask-front">Check how many front-row players your competition asks for. Your competition’s rules come first.</p>
    </fieldset>
    <fieldset id="libero-box" hidden>
      <legend>Libero</legend>
      <select id="libero-1" aria-label="Libero"></select>
      <div id="libero-more"><label for="libero-2">Second libero</label><select id="libero-2"></select></div>
    </fieldset>
    <fieldset id="keeper-box">
      <legend>Goalkeeper</legend>
      ${choice('keeper', [['stays', 'Stays'], ['changes', 'Changes at half-time']])}
      <div id="second-box"><label for="second" id="second-words">In goal after half-time</label><select id="second"></select></div>
    </fieldset>
    <button type="button" id="again">Start again</button>
    <div id="sure" role="group" aria-labelledby="sure-words" hidden>
      <p id="sure-words">Delete the players and the line-up from this device? You cannot undo this.</p>
      <div><button type="button" class="btn ghost" id="no">Keep them</button><button type="button" class="btn" id="yes">Delete</button></div>
    </div>
  </section>
  <section id="line-up" data-board aria-labelledby="h-line-up">
    <h2 id="h-line-up" tabindex="-1" class="unseen">Line-up</h2>
    <div id="start-box" hidden><p class="note" id="start-words"></p><button type="button" class="btn ghost" id="start-old">Back to my line-up</button>
      <p class="note" id="can-words"></p><button type="button" class="btn ghost" id="can-yes" aria-describedby="can-words">Yes</button> <button type="button" class="btn ghost" id="can-no" aria-describedby="can-words">No</button></div>
    <div id="formation-box"><label for="formation">Formation</label><select id="formation"></select></div>
    <div class="court">${COURTS.map(court).join('')}<div id="men" class="men" role="group" aria-label="On the court"></div></div>
    <p class="libero-line" hidden></p>
    <p class="note" id="serve" hidden>You serve in the order of the numbers. If they serve first, P2 is your first server.</p>
    <h2 class="bench-title" id="h-bench">On the bench</h2>
    <div id="bench" class="bench" role="group" aria-label="On the bench"></div>
    <p class="note" id="nobody">Nobody.</p>
  </section>
  <section id="plan" aria-labelledby="h-plan">
    <h2 id="h-plan" tabindex="-1">Plan</h2>
    <p id="no-players" class="note">Add your players first. The plan comes by itself.</p>
    <p id="making" class="note" hidden>Making the plan…</p>
    <div id="all-plan">
      <p id="remade" class="told" hidden></p>
      <div id="words"></div>
      <button type="button" id="back-to-fair" class="btn ghost" hidden>Back to the fair plan</button>
      <ol id="changes"></ol>
      <p id="nothing-changes" class="note">Nobody changes.</p>
      <h3 id="h-minutes">Minutes</h3>
      <p class="note" id="about-minutes">Tap a player who comes late, leaves early or must not sit twice in a row.</p>
      <p class="note" id="late">Late players get a fair share of the time they are there.</p>
      <div id="even-box" hidden><label class="check"><input type="checkbox" id="even-on" aria-describedby="even-words"> Share time with the last matches</label>
        <p class="note" id="even-words"></p></div>
      <ul id="minutes-of"></ul>
      <div id="keep-box" role="group" aria-labelledby="keep-words"><p id="keep-words" class="note"></p>
        <button type="button" class="btn ghost" id="keep-match">Keep for next match</button><button type="button" class="btn ghost" id="next-match">Plan the next match</button></div>
      <a class="btn main" id="to-board" href="${app ? `${home}/match-day/` : '/app?loadplay=1'}">Draw a play for this team</a>
    </div>
    <div id="past" hidden>
      <h3 id="h-past"><button type="button" class="row" id="open-past" aria-controls="past-all"></button></h3>
      <div id="past-all">
        <p class="note" id="about-past"></p>
        <div id="past-scroll"><table id="past-table" aria-labelledby="h-past"></table></div>
        <ul id="past-list"></ul>
        <button type="button" id="forget">Delete all</button>
        <div id="forget-sure" role="group" aria-labelledby="forget-words" hidden><p id="forget-words"></p>
          <div><button type="button" class="btn ghost" id="forget-no">Keep them</button><button type="button" class="btn" id="forget-yes">Delete</button></div></div>
      </div>
    </div>
    <div id="home-of-panels" hidden>
      <div id="block-panel" data-board>
        <p class="note" id="is-line-up">This is your line-up. When you change it, the plan is made again.</p>
        <div class="court" id="plan-court"><div id="plan-men" class="men" role="group" aria-label="On the court in this block"></div></div>
        <p class="libero-line" hidden></p>
        <h3 class="bench-title" id="h-plan-bench">On the bench</h3>
        <div id="plan-bench" class="bench" role="group" aria-label="On the bench in this block"></div>
        <p class="note" id="plan-nobody">Nobody.</p>
      </div>
      <div id="turns-panel" role="group" aria-label="Rotations of this set">
        <label class="sub" for="setter">Setter in this set</label><select id="setter"></select>
        <div id="begin" role="radiogroup" aria-label="Which rotation comes first">${choice('begin', [['start', 'Rotation 1 first'], ['setter', 'Setter in P1 first']])}</div>
        <div id="relieved-box"><p class="sub" id="relieved-words"></p><div class="choice" id="relieved" role="group" aria-labelledby="relieved-words"></div>
          <div id="served-box"><label class="sub" for="served" id="served-words">The libero serves</label><select id="served" aria-describedby="about-served"></select><p class="note" id="about-served">Some rules let the libero serve for one player. Your competition’s rules come first.</p></div></div>
        <p class="note" id="no-libero">With a libero? Choose the libero in step 1, then say here for whom.</p>
        <p class="note" id="turn-marks"></p>
        <div id="turns" class="turns"></div>
        <div id="turn-words"></div>
        <label class="check"><input type="checkbox" id="rotations"> Add the rotations to the print, picture and link</label>
      </div>
      <div id="player-panel">
        <label for="comes">Comes</label><select id="comes"></select>
        <label for="leaves">Leaves</label><select id="leaves"></select>
        <label class="check"><input type="checkbox" id="no-double"> Never sits twice in a row</label>
      </div>
    </div>
  </section>
  <section id="shared" aria-labelledby="shared-title" hidden>
    <div id="shared-sheet">
      <h2 id="shared-title"></h2>
      <div class="sheet">
        <div><h3 id="h-shared-start">Start</h3><div class="court" id="shared-court"><div id="shared-men" class="men"></div></div><p id="shared-bench"></p></div>
        <div><h3 id="h-shared-changes">Changes</h3><ol id="shared-changes"></ol><p class="note" id="shared-still">Nobody changes.</p></div>
        <div><h3 id="h-shared-minutes">Minutes</h3><ul id="shared-minutes"></ul></div>
      </div>
      <div id="shared-turns"></div>
    </div>
    <p id="broken" class="told">This link is not complete. Ask the coach to send it again.</p>
    <a class="btn main" id="own" href="${app ? '/' : '/match-day/'}">Make your own</a>
  </section>
</main>
<div id="bar">
  <div id="offer" role="region" aria-label="Install Match Day" hidden><img id="offer-icon" alt="" width="40" height="40"><p><strong>Install Match Day</strong> <span>Works offline, no App Store</span></p><button type="button" id="offer-go">Install</button><button type="button" id="offer-no" aria-label="Close, and do not offer it again">✕</button></div>
  <p class="warn" id="not-kept" hidden>Your browser blocks storage: nothing is kept when you close this page.</p><p id="say" role="status"></p><button type="button" class="btn main" data-go="line-up">Set the line-up</button><button type="button" class="btn main" data-go="plan">See the plan</button>
  <div id="out" hidden>
    <div id="ways"><button type="button" class="btn ghost" id="print">Print</button><button type="button" class="btn ghost" id="picture">Picture</button><button type="button" class="btn ghost" id="share">Share</button></div>
    <div id="ask-names" role="group" aria-labelledby="ask-words" hidden><p id="ask-words">Show names in the link?</p><button type="button" id="no-share" aria-label="Do not share">✕</button><button type="button" class="btn ghost" id="no-names">Initials only</button><button type="button" class="btn ghost" id="with-names">Show names</button></div>
    <div id="link-box" hidden><input id="link" readonly aria-label="Link to the sheet"></div>
  </div>
</div>
${own ? aboutOf(own) : `<section id="about" aria-labelledby="h-about"><h2 id="h-about">Fair minutes, one sheet</h2><p>A free substitution planner for youth teams in football (soccer), basketball, futsal, handball, volleyball, netball, field hockey, lacrosse, water polo, ice hockey, floorball and rugby union. Type your players, set the line-up and get a plan with fair playing time. Print it, save a picture or share a link. No account. Names stay on your device unless you share them.</p></section>`}
${app ? '' : `<p id="also-for">${own ? '<a href="/match-day/">Match Day for all sports</a>' : `Also for: ${Object.entries(SPORT_PAGES).map(([sport, { slug }]) => `<a href="/match-day/${slug}/">${SPORTS[sport].name.toLowerCase()}</a>`).join(', ')}`}</p>
`}<p id="also">Also free: <a href="${app ? home : ''}/match-chart">Match Chart, for tennis matches</a></p>
<p id="install-entry" hidden><a href="https://matchday.courtdraw.app/install">Install Match Day</a></p>
<footer><a href="${app ? home : ''}/">CourtDraw</a><a href="${app ? home : ''}/privacy">Privacy</a><a href="${app ? home : ''}/privacy#cookies" data-cookie-settings>Cookie settings</a>${FOLLOW_ROW}</footer>
<div id="paper"></div>
`;
  // ?match-day: this address showed the homepage of CourtDraw for a day, and its
  // service worker keeps a /manifest.json with another name.
  // An iPhone starts the app with the address that was open, so there the line-up
  // stays in the address, and Google Analytics, which reads it, is never loaded.
  // Without a manifest: one would put its own address in that place. In the browser
  // of another app the address stays too, because the page is opened again.
  // From the home screen the same page is the app: iOS takes only the page that was
  // added as the app, and shows the bar of the browser over every other one. The
  // first script knows which of the two it is (inApp), and only that one is shown.
  const install = `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Written by scripts/match-day-page.mjs: change the files in match-day/, then run it. -->
  <meta charset="UTF-8" />
  <script>${scriptOf('app/install-start').trim().replace(/\n/g, '')}</script>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>Install Match Day</title>
  <meta name="description" content="Put Match Day on the home screen of your phone or tablet. It works without a connection." />
  <meta name="robots" content="noindex" />
  ${icons}
  <meta name="theme-color" content="#0a1628" />
  ${font}
  <style>
${read('match-day/page.css')}  </style>
</head>
<body data-app>
<template id="the-app">
${body(true)}</template>
<template id="the-help">
<main>
  <img src="/icons/icon.svg" alt="" width="96" height="96">
  <h1>Install Match Day</h1>
  <p>On your home screen, and without a connection too. No App Store, no account.</p>
  <button type="button" class="btn main" id="button" hidden>Install</button>
  <ol id="steps"></ol>
  <p id="done" class="note" hidden>Match Day is installed. Open it from your home screen.</p>
  <p id="elsewhere" class="note" hidden>Open matchday.courtdraw.app/install on your phone or tablet.</p>
  <p id="along" class="note"></p>
  <a id="back" href="${home}/match-day/">Back to Match Day in the browser</a>
</main>
<footer><a href="${home}/privacy">Privacy</a><a href="${home}/privacy#cookies" data-cookie-settings>Cookie settings</a>${FOLLOW_ROW}</footer>
</template>
<script>(function(b){if(inApp){b.dataset.step='match';document.title='Match Day';}else b.className='install';b.append(document.getElementById(inApp?'the-app':'the-help').content);})(document.body);</script>
<script type="module">
if (window.inApp) {
${script}} else {
${scriptOf('install', 'app/install-page')}}</script>
</body>
</html>
`;
  return [['match-day/index.html', page(false)], ['match-day/app/index.html', page(true)], ['match-day/app/install.html', install], ...Object.entries(SPORT_PAGES).map(([sport, { slug }]) => [`match-day/${slug}/index.html`, page(false, sport)])];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const [file, text] of files(root)) { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); }
}
