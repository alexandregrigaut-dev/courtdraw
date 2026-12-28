// Writes the page of Match Day, /match-day/. It is one file with its styles, its
// script and its two courts in it, so that sw.js keeps all of it and it opens on
// a pitch without a connection. The code is in match-day/, the courts come from
// src/court-svgs.js, the logo from the homepage.
//
//   node scripts/match-day-page.mjs      (tests/match-day.mjs fails while it is old)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FOLLOW_ROW } from './follow-links.mjs';

// The part of the court that is shown, turned: our goal at the bottom, and in
// basketball the basket we attack at the top. onPage() in teams.mjs knows this.
const COURTS = [['football', 'football_full', '-8 0 496 578', 'matrix(0 -1 1 0 -60 700)'], ['basketball', 'basketball_half', '-8 -8 476 464', 'matrix(0 1 -1 0 530 -276)']];

export function files(root) {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), drawings = createRequire(path.join(root, 'x.js'))('./src/court-svgs.js');
  const logo = read('index.html').match(/<div class="nav-logo-mark">[\s\S]*?(<svg[\s\S]*?<\/svg>)/)[1].replace('<svg', '<svg aria-hidden="true"');
  const court = ([sport, id, box, turn]) => `<svg data-sport="${sport}" viewBox="${box}" aria-hidden="true"><g transform="${turn}">${drawings[id].replace(/<text[\s\S]*?<\/text>/g, '').replace(/\n\s*/g, '')}</g></svg>`;
  // The files become one script: no import between them, and no comments.
  const script = ['plan', 'teams', 'schedule', 'sheet', 'page'].map(f => read(`match-day/${f}.mjs`).replace(/^import .*\n/gm, '').replace(/^export /gm, '').replace(/^\s*\/\/.*\n/gm, '')).join('\n').replace(/\n{2,}/g, '\n');
  const stepper = (id, words) => `<div class="part"><label for="${id}">${words}</label><div class="stepper"><button type="button" data-more="${id}" data-by="-1" aria-label="Fewer ${id}">−</button><input id="${id}" inputmode="numeric" autocomplete="off" maxlength="2"><button type="button" data-more="${id}" data-by="1" aria-label="More ${id}">+</button></div></div>`;
  const choice = (name, all) => `<div class="choice"${name === 'size' ? ' id="sizes"' : ''}>${all.map(([value, words]) => `<label><input type="radio" name="${name}" value="${value}"><span>${words}</span></label>`).join('')}</div>`;
  return [['match-day/index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Written by scripts/match-day-page.mjs: change the files in match-day/, then run it. -->
  <!-- A shared sheet leaves the address before anything else can read it. It stays with this page of the history, for a reload. -->
  <script>(function(){var h=location.hash,s=history.state;if(h.indexOf('#m=')===0)history.replaceState(s={sheet:h.slice(3)},'',location.pathname+location.search);if(s&&typeof s.sheet==='string')window.sharedSheet=s.sheet;})();</script>
  <!-- Google Analytics loads only after "Accept": see src/privacy-choice.js -->
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}</script>
  <script src="/src/privacy-choice.js"></script>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Free Soccer &amp; Basketball Substitution Planner | CourtDraw</title>
  <meta name="description" content="Set your line-up and get a substitution plan with fair playing time. Print one sheet or share a link. Free for youth football, soccer and basketball." />
  <link rel="canonical" href="https://courtdraw.app/match-day/" />
  <!-- No og:url: an app that opens it in place of the link would lose the sheet. -->
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CourtDraw" />
  <meta property="og:title" content="Match Day: line-up, changes and fair minutes" />
  <meta property="og:description" content="The whole match on one sheet. Free for youth football, soccer and basketball coaches." />
  <meta property="og:image" content="https://courtdraw.app/match-day/share.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Match Day, with a line-up on a pitch and the changes of a match" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/icons/icon-192.png" />
  <meta name="theme-color" content="#0a1628" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="preload" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=optional" as="style" onload="this.onload=null;this.rel='stylesheet'">
  <style>
${read('match-day/page.css')}  </style>
</head>
<body data-step="match">
<header class="top">
  <a href="/" aria-label="CourtDraw, home">${logo}</a>
  <h1>Match Day</h1>
  <button type="button" id="undo" disabled>Undo</button>
</header>
<nav class="steps" aria-label="Steps"><button type="button" data-go="match">1 Match</button><button type="button" data-go="line-up">2 Line-up</button><button type="button" data-go="plan">3 Plan</button></nav>
<main>
  <section id="match" aria-labelledby="h-match">
    <h2 id="h-match" tabindex="-1" class="unseen">Match</h2>
    <fieldset>
      <legend>Sport</legend>
      ${choice('sport', [['basketball', 'Basketball'], ['football', 'Football / Soccer']])}
      ${choice('size', [['7v7', '7v7'], ['9v9', '9v9'], ['11v11', '11v11']])}
    </fieldset>
    <label class="label" for="names">Players <span id="count">0</span></label>
    <textarea id="names" rows="8" placeholder="Leo&#10;Mia&#10;7 Sam" autocomplete="off" autocapitalize="words" spellcheck="false" aria-describedby="about-names"></textarea>
    <p class="note" id="about-names">First names or numbers are enough, one per line. Names stay on this device. <span id="goal-first">The first one starts in goal.</span></p>
    <p class="note warn" id="too-many" hidden>24 players is the most. Any after that are left out.</p>
    <fieldset class="time">
      <legend>Time</legend>
      <div class="parts">${stepper('periods', 'Periods')}${stepper('minutes', 'Minutes each')}</div>
      <div role="radiogroup" aria-labelledby="changes-words" aria-describedby="every"><p class="sub" id="changes-words">Changes in each period</p>${choice('changes', [0, 1, 2, 3, 4, 5].map(n => [n, n]))}</div>
      <p class="note" id="every"></p>
    </fieldset>
    <fieldset id="keeper-box">
      <legend>Goalkeeper</legend>
      ${choice('keeper', [['stays', 'Stays'], ['changes', 'Changes at half-time']])}
      <div id="second-box"><label for="second">In goal after half-time</label><select id="second"></select></div>
    </fieldset>
    <button type="button" id="again">Start again</button>
    <div id="sure" role="group" aria-labelledby="sure-words" hidden>
      <p id="sure-words">Delete the players and the line-up from this device? You cannot undo this.</p>
      <div><button type="button" class="btn ghost" id="no">Keep them</button><button type="button" class="btn" id="yes">Delete</button></div>
    </div>
  </section>
  <section id="line-up" data-board aria-labelledby="h-line-up">
    <h2 id="h-line-up" tabindex="-1" class="unseen">Line-up</h2>
    <div id="formation-box"><label for="formation">Formation</label><select id="formation"></select></div>
    <div class="court">${COURTS.map(court).join('')}<div id="men" class="men" role="group" aria-label="On the court"></div></div>
    <h2 class="bench-title">On the bench</h2>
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
      <h3>Minutes</h3>
      <p class="note">Tap a player who comes late, leaves early or must not sit twice in a row.</p>
      <p class="note" id="late">Late players get a fair share of the time they are there.</p>
      <ul id="minutes-of"></ul>
      <a class="btn main" id="to-board" href="/app?loadplay=1">Draw a play for this team</a>
    </div>
    <div id="home-of-panels" hidden>
      <div id="block-panel" data-board>
        <p class="note" id="is-line-up">This is your line-up. When you change it, the plan is made again.</p>
        <div class="court" id="plan-court"><div id="plan-men" class="men" role="group" aria-label="On the court in this block"></div></div>
        <h3 class="bench-title">On the bench</h3>
        <div id="plan-bench" class="bench" role="group" aria-label="On the bench in this block"></div>
        <p class="note" id="plan-nobody">Nobody.</p>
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
        <div><h3>Start</h3><div class="court" id="shared-court"><div id="shared-men" class="men"></div></div><p id="shared-bench"></p></div>
        <div><h3>Changes</h3><ol id="shared-changes"></ol><p class="note" id="shared-still">Nobody changes.</p></div>
        <div><h3>Minutes</h3><ul id="shared-minutes"></ul></div>
      </div>
    </div>
    <p id="broken" class="told">This link is not complete. Ask the coach to send it again.</p>
    <a class="btn main" id="own" href="/match-day/">Make your own</a>
  </section>
</main>
<div id="bar"><p class="warn" id="not-kept" hidden>Your browser blocks storage: nothing is kept when you close this page.</p><p id="say" role="status"></p><button type="button" class="btn main" data-go="line-up">Set the line-up</button><button type="button" class="btn main" data-go="plan">See the plan</button>
  <div id="out" hidden>
    <div id="ways"><button type="button" class="btn ghost" id="print">Print</button><button type="button" class="btn ghost" id="picture">Picture</button><button type="button" class="btn ghost" id="share">Share</button></div>
    <div id="ask-names" role="group" aria-labelledby="ask-words" hidden><p id="ask-words">Show names in the link?</p><button type="button" id="no-share" aria-label="Do not share">✕</button><button type="button" class="btn ghost" id="no-names">Initials only</button><button type="button" class="btn ghost" id="with-names">Show names</button></div>
    <div id="link-box" hidden><input id="link" readonly aria-label="Link to the sheet"></div>
  </div>
</div>
<section id="about" aria-labelledby="h-about"><h2 id="h-about">Fair minutes, one sheet</h2><p>Match Day is a free substitution planner for youth football, soccer and basketball coaches. Type your players, set the line-up on the court and get a plan with fair playing time for everyone. Print one sheet, save a picture or share a link. No account needed. Names stay on your device unless you share them.</p></section>
<p id="also">Also free: <a href="/match-chart">Match Chart, for tennis matches</a></p>
<footer><a href="/">CourtDraw</a><a href="/privacy">Privacy</a><a href="/privacy#cookies" data-cookie-settings>Cookie settings</a>${FOLLOW_ROW}</footer>
<div id="paper"></div>
<script type="module">
${script}</script>
</body>
</html>
`]];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const [file, text] of files(root)) fs.writeFileSync(path.join(root, file), text);
}
