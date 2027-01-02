// Writes /what-would-you-play/, the quiz that coaches send to each other: five moments
// from five free plays. The play stops, the coach chooses, the play goes on. The texts
// are here; the styles and the script are in what-would-you-play/. The drawings and what
// moves come from the pages of the plays (play-pages.mjs), and src/play-motion.js moves
// them: a play that changes there changes here, when this script has run again.
//
//   node scripts/quiz-page.mjs             (tests/what-would-you-play.mjs fails while it is old)
//   node scripts/quiz-page.mjs --picture   the picture for a shared link as well
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FOLLOW_ROW } from './follow-links.mjs';
import { boards, movesOf } from './play-pages.mjs';
import { own } from './moving-picture.mjs';

// The results have a third button, to the free lessons: /lessons/ shows only those at #free.
export const LESSONS = true;
export const QUIZ_FILE = 'what-would-you-play/index.html', ADDRESS = 'https://courtdraw.app/what-would-you-play/';
const TITLE = 'What Would You Play? A Quiz for Coaches | CourtDraw', DESCRIPTION = 'Five moments from five sports. The picture stops, and you decide. Then you watch the play move. Free, no account.';
export const START = ['What would you play?', 'Five moments from five sports. The picture stops, and you decide. Then you watch the play move.', 'It takes about two minutes. No account needed.'];

// play: its id. stop: so many beats are over when it stops. right: the place of the answer.
// you: the own player; he has a ring and the word "You", [right, down] of the middle. The own
// team plays upwards in every question, so that left is left: `turn` the plays that go down.
export const QUESTIONS = [
  { sport: 'Basketball', play: 'basketball_pick_and_roll', stop: 2, right: 1, you: ['PG', 52, 12],
    asks: 'You have the ball. Your defender is stuck behind the screen, their center is now in front of you, and your own center is just turning to the hoop.',
    answers: ['Pull up and shoot at once', 'Pass to your center on the way to the hoop', 'Swing the ball out to a wing'],
    after: 'Both defenders are busy with you for a moment, so your center is free on the way to the hoop.',
    others: 'The pull-up is right when their center stays back. The pass to a wing is right when a helper leaves a shooter to stop the roll.' },
  { sport: 'Football', play: 'football_overlap_left', stop: 1, right: 2, turn: true, you: ['LW', 0, 50],
    asks: 'You are the left winger with the ball. Their full-back stands in front of you, and your own full-back is sprinting past you on the outside.',
    answers: ['Cut inside and shoot', 'Play it back and build again', 'Pass into the space in front of your full-back'],
    after: 'Their full-back is alone against two, and your runner is already at full speed.',
    others: 'Cutting inside is right when the defender follows the runner. Going back is right when the run comes too late.' },
  { sport: 'Volleyball', play: 'volleyball_pass_set_hit', stop: 2, right: 0, turn: true, you: ['OH', 0, 50],
    asks: 'You are in the air on the left side. Two blockers close the line, and their libero waits deep in the middle.',
    answers: ['Hit cross-court, past the blockers', 'Hit hard down the line', 'Roll it softly deep into the middle'],
    after: 'The block stands in front of the line, and the far corner of the court is empty.',
    others: 'Down the line is right when the block leaves it open. The soft ball is right when nobody waits behind the block.' },
  { sport: 'Tennis', play: 'tennis_serve_wide', stop: 3, right: 2, turn: true, you: ['A', 0, 50],
    asks: 'Your wide serve has pulled the other player off the court. The return comes back to the middle, and you are stepping in.',
    answers: ['Behind the other player, into the same corner', 'A drop shot', 'Into the open side, well inside the line'],
    after: 'The other player has the whole court to run, so you need the space and not the line.',
    others: 'Going behind is right when the other player already sprints back. The drop shot is right when they wait deep behind the baseline.' },
  { sport: 'Pickleball', play: 'pickleball_third_shot_drop', stop: 0, right: 1, turn: true, you: ['A2', 52, 7],
    asks: 'You served, and a deep return has bounced in front of you. You and your partner are at the baseline, both opponents are at the kitchen line.',
    answers: ['Drive it hard at them', 'Drop it softly into the kitchen', 'Lob it over them'],
    after: 'They have to hit a low ball up, and that gives you two the time to come to the kitchen line.',
    others: 'The drive is right when the return is short or sits up high. The lob is right when they lean over the kitchen line, and it is a surprise, not a habit.' },
];

// From so many right answers on: what stands there, and the line to send.
const LINE = 'What would you play? courtdraw.app/what-would-you-play';
export const RESULTS = [
  { from: 5, head: '{score} out of 5. You found the right answer in all five sports.', text: 'Now find a coach who can do the same.', send: `I got {score} out of 5. ${LINE}` },
  { from: 3, head: '{score} out of 5. You see the game, also in sports that are not yours.', text: 'Which one caught you out? Watch it once more, then pass the quiz on.', send: `I got {score} out of 5. ${LINE}` },
  { from: 0, head: '{score} out of 5. Five sports in two minutes is a lot.', text: 'Watch the five plays once more. Then send the quiz to another coach and see how they do.', send: `Five moments, five sports. ${LINE}` },
];

const LETTERS = 'ABC';
// How much larger the players could be before two of them touch, at the stop and at the end.
function room(play, moves, stop) {
  const spots = beats => { const now = play.tokens.map(t => (t.team === 'ball' ? null : [t.pct[0] * 1000, t.pct[1] * 600])); for (const b of beats) for (const [t, way] of b.run) now[t] = way.at(-1); return now.filter(Boolean); };
  const near = s => Math.min(...s.flatMap((a, i) => s.slice(i + 1).map(b => Math.hypot(a[0] - b[0], a[1] - b[1]))));
  return Number(Math.max(1, Math.min(near(spots(moves.beats.slice(0, stop))), near(spots(moves.beats))) / 52).toFixed(2));
}
const BALL = 28;   // how far the ball is from the middle of who has it: outside the ring
// The same play seen from the other end of the court.
function turned(play, page) {
  const x = v => Math.round((1000 - v) * 1e3) / 1e3, y = v => Math.round((600 - v) * 1e3) / 1e3, show = s => s && [1000 - s[1], 1000 - s[0], ...(s.length > 2 ? [600 - s[3], 600 - s[2]] : [])];
  if (play.objects.some(o => !Array.isArray(o.points))) throw new Error(`quiz-page: ${play.id} has a drawing that cannot be turned`);
  return [{ ...play, tokens: play.tokens.map(t => ({ ...t, pct: [x(t.pct[0] * 1000) / 1000, y(t.pct[1] * 600) / 600] })), objects: play.objects.map(o => ({ ...o, points: o.points.map(p => [x(p[0]), y(p[1])]) })) },
    { ...page, show: show(page.show), upright: show(page.upright), beside: [-BALL, -BALL] }];
}
// The ring and the word at the own player, in his own drawing, so that they move with him.
// The ball lies over the ring.
function withYou(svg, t, [, right, down]) {
  const ball = svg.match(/<g data-ball=[\s\S]*?(?=<g data-t=)/)[0]; svg = svg.replace(ball, '').replace(/<\/g><\/svg>\s*$/, `${ball}</g></svg>`);
  const begin = svg.indexOf(`<g data-t="${t}"`), end = svg.indexOf('</text>', begin) + 7; if (begin < 0 || end < 7) throw new Error('quiz-page: the own player is not in the drawing');
  return `${svg.slice(0, end)}<circle class="ring" r="30" fill="none" stroke="#facc15" stroke-width="5"/><text class="you" x="${right}" y="${down}" text-anchor="middle" fill="#fff" stroke="#0a1628" stroke-width="5" paint-order="stroke" font-size="20" font-weight="800" font-family="system-ui">You</text>${svg.slice(end)}`;
}
function parts(root) {
  const require = createRequire(path.join(root, 'x.js')), plays = require('./tactics-library.js'), { PLAY_PAGES, FREE_MOVES, addressOf } = require('./scripts/play-pages-data.js'), { esc } = require('./netlify/functions/_play-render.js');
  return { esc, all: QUESTIONS.map((q, i) => {
    let play = plays.find(p => p.id === q.play), page = PLAY_PAGES.find(p => p.id === q.play);
    if (!play || !page || !FREE_MOVES.includes(q.play)) throw new Error(`quiz-page: ${q.play} is not a play that moves for everybody`);
    if (q.turn) [play, page] = turned(play, page); else page = { ...page, beside: [BALL, BALL] };
    const moves = movesOf(page, play), me = play.tokens.findIndex(t => t.team === 'blue' && t.label === q.you[0]); if (!(q.stop < moves.beats.length)) throw new Error(`quiz-page: ${q.play} has no beat after ${q.stop}`);
    // The name of a play gives the answer away, so the drawing says only which court it is.
    const drawing = withYou(own(boards(page, play, moves).split(/\n\s*(?=<svg class="upright")/)[1], `q${i + 1}`).replace(/<title>[\s\S]*?<\/title>/, '').replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true"').replace(/\n\s*/g, ''), me, q.you);
    return { ...q, page, moves, me, drawing, grow: room(play, moves, q.stop), court: play.courtId, address: addressOf(page) };
  }) };
}

export function quizPage(root) {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), { esc, all } = parts(root), n = all.length, picture = pictureOf(root);
  const logo = read('index.html').match(/<div class="nav-logo-mark">[\s\S]*?(<svg[\s\S]*?<\/svg>)/)[1].replace('<svg', '<svg aria-hidden="true"');
  const answer = (q, a, i) => `<button type="button" data-answer="${i}"><b>${LETTERS[i]}</b><span>${esc(a)}</span></button>`;
  const given = (q, a, i) => `<li data-given="${i}"${i === q.right ? ' class="right"' : ' hidden'}><b>${LETTERS[i]}</b><span>${esc(a)}</span>${i === q.right ? '<i><span class="unseen">Right answer</span></i>' : ''}<em hidden>Your answer</em></li>`;
  const question = (q, i) => `<section class="question" id="q${i + 1}" data-play="${q.play}" aria-labelledby="h${i + 1}" hidden>
  <div class="court">${q.drawing}</div>
  <div class="panel">
    <div class="ask">
      <h2 id="h${i + 1}" tabindex="-1"><span>${i + 1} of ${n}</span> ${q.sport}</h2>
      <p>${esc(q.asks)}</p>
      <div class="answers">${q.answers.map((a, k) => answer(q, a, k)).join('')}</div>
    </div>
    <div class="after" tabindex="-1" role="group" aria-label="Answer">
      <ul>${q.answers.map((a, k) => given(q, a, k)).join('')}</ul>
      <p>${esc(q.after)}</p>
      <p class="others"><b>Not wrong:</b> ${esc(q.others)}</p>
      <button type="button" class="btn next">Next</button>
    </div>
  </div>
</section>`;
  const data = { questions: all.map(q => ({ play: q.play, stop: q.stop, right: q.right, grow: q.grow, moves: q.moves })), results: RESULTS };
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Written by scripts/quiz-page.mjs: change the texts there, or the files in what-would-you-play/, then run it. -->
  <!-- Google Analytics loads only after "Accept": see src/privacy-choice.js -->
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}</script>
  <script src="/src/privacy-choice.js"></script>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${TITLE}</title>
  <meta name="description" content="${DESCRIPTION}" />
  <link rel="canonical" href="${ADDRESS}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CourtDraw" />
  <meta property="og:url" content="${ADDRESS}" />
  <meta property="og:title" content="${START[0]}" />
  <meta property="og:description" content="${DESCRIPTION}" />
  <meta property="og:image" content="https://courtdraw.app/${picture}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="What would you play? A basketball play that has stopped, and three answers" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/icons/icon-192.png" />
  <meta name="theme-color" content="#0a1628" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="preload" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=optional" as="style" onload="this.onload=null;this.rel='stylesheet'">
  <style>
${read('what-would-you-play/quiz.css')}  </style>
</head>
<body>
<header class="top"><a href="/" aria-label="CourtDraw, home">${logo}<span>CourtDraw</span></a></header>
<main>
<section id="start">
  <div class="courts" aria-hidden="true">${all.map(q => `<img src="/assets/courts/${q.court}.svg" alt="" width="150" height="90">`).join('')}</div>
  <h1 tabindex="-1">${START[0]}</h1>
  <p>${START[1]}</p>
  <p class="quiet">${START[2]}</p>
  <button type="button" class="btn" id="go">Start</button>
  <noscript><p>The plays need JavaScript to move. You can read them here:</p></noscript>
</section>
${all.map(question).join('\n')}
<section id="result" aria-labelledby="h-result" hidden>
  <h2 id="h-result" tabindex="-1"></h2>
  <p id="result-text"></p>
  <ul class="plays">${all.map((q, i) => `<li data-of="${i}"><a href="${q.address}"><span>${q.sport}</span> ${esc(q.page.name)}</a></li>`).join('')}</ul>
  <div class="buttons">
    <button type="button" class="btn" id="send">Send it to a coach</button>
    <a class="btn ghost" id="board" href="/app?play=${all.at(-1).play}">Open this play on the board<small></small></a>${LESSONS ? `
    <a class="btn ghost" id="lessons" href="/lessons/#free">Get a free lesson</a>` : ''}
  </div>
  <p id="sent" role="status"></p>
</section>
</main>
<footer><a href="/">CourtDraw</a><a href="/plays/">All plays</a><a href="/privacy">Privacy</a><a href="/withdraw">Withdraw from contract</a><a href="/privacy#cookies" data-cookie-settings>Cookie settings</a>${FOLLOW_ROW}</footer>
<script type="application/json" id="quiz-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="/src/play-motion.js" defer></script>
<script type="module">
${read('what-would-you-play/quiz.js').replace(/^\s*\/\/.*\n/gm, '')}</script>
</body>
</html>
`;
}

// The picture for a shared link: the first question, where it stops.
export const pictureOf = root => `what-would-you-play/share-${crypto.createHash('sha1').update(pictureHtml(root)).digest('hex').slice(0, 8)}.jpg`;
function pictureHtml(root) {
  const { esc, all: [q] } = parts(root), later = new Set(q.moves.beats.slice(q.stop).flatMap(b => b.lines)), shift = {}; let ball = q.moves.ball;
  for (const b of q.moves.beats.slice(0, q.stop)) { for (const [t, way] of b.run) { shift[t] ??= { from: way[0] }; shift[t].to = way.at(-1); } if (b.ball) ball = b.ball.at(-1); }
  const svg = q.drawing.replace(/<g data-t="(\d+)"/g, (all, t) => (shift[t] ? `${all} transform="translate(${shift[t].to.map((v, k) => v - shift[t].from[k]).join(' ')})"` : all)).replace(/<g data-a="(\d+)"/g, (all, a) => (later.has(Number(a)) ? `${all} visibility="hidden"` : all))
    .replace(/(<g data-ball="" data-size="([\d.]+)" transform="translate\()[^)]*/, (_, a, size) => a + ball.map((v, k) => v + q.moves.beside[k] * size).join(' '));
  return `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;display:grid;grid-template-columns:1fr 620px;background:#0a1628;color:#fff;font-family:'Plus Jakarta Sans',Inter,Arial,sans-serif}
.w{padding:52px 24px 44px 56px;display:flex;flex-direction:column}h1{font-size:68px;line-height:1.05;letter-spacing:-.03em;margin-bottom:22px}p{font-size:27px;color:#cbd5e1;line-height:1.35}.a{display:grid;gap:12px;margin-top:30px}.a b{display:grid;place-items:center;width:64px;height:64px;border-radius:16px;background:#2563eb;font-size:32px}.a{grid-template-columns:repeat(3,64px)}.f{margin-top:auto;font-size:29px;font-weight:800}
svg{width:620px;height:630px;display:block}</style><div class="w"><h1>${START[0]}</h1><p>${esc(START[1].split('. ')[0])}.</p><div class="a">${[...LETTERS].map(l => `<b>${l}</b>`).join('')}</div><div class="f">CourtDraw</div></div>${svg}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.join(root, 'what-would-you-play'), name = pictureOf(root);
  if (process.argv.includes('--picture')) {
    const browser = await createRequire(import.meta.url)('playwright').chromium.launch(), tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await tab.setContent(pictureHtml(root)); await tab.screenshot({ path: path.join(root, name), type: 'jpeg', quality: 86 }); await browser.close();
    for (const f of fs.readdirSync(dir)) if (/^share-.*\.jpg$/.test(f) && f !== path.basename(name)) fs.unlinkSync(path.join(dir, f));
  }
  fs.writeFileSync(path.join(root, QUIZ_FILE), quizPage(root));
}
