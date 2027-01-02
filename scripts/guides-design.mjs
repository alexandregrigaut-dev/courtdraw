// Writes the two guides that design a play: /guides/how-to-design-a-basketball-play/ and
// /guides/how-to-design-a-football-play/. All their texts are here. Head, menu and footer
// come from another guide the first time and stay as they are in the page after that.
//
//   node scripts/guides-design.mjs      (tests/guides-design.mjs fails while a page is old)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SHELL = 'guides/how-to-build-a-training-session-plan/index.html', SITE = 'https://courtdraw.app';
export const fileOf = g => `guides/${g.slug}/index.html`;

// A text may hold **bold** words and [links](/address/). {month} and {year} are the prices of Pro.
// In a step, a string is a paragraph, { list }, { steps } and { plays } are what they say.
const FREE_END = 'keeps as many plays as you like and makes PDFs';
export const GUIDES = [
  {
    slug: 'how-to-design-a-basketball-play', crumb: 'How to Design a Basketball Play',
    title: 'Free Basketball Play Designer: How to Design a Play',
    description: 'Design your own basketball play in 7 steps: spacing, first move, second option, what to write on it and how to teach it. With a free play designer.',
    heading: 'How to Design a Basketball Play and Send It to Your Team',
    intro: ['At the end you have one play of your own on one half court: five players in the right places, a first option, a second option and a way out. You can send it to your team as a link.', 'Take one situation from your next game and design along with us.'],
    steps: [
      ['Start with the shot, not with the arrows', ['Finish this sentence first: "I want ___ to get a shot from ___ against ___."', "For example: I want our center to get a layup against a man-to-man defense. If you can't finish the sentence, the play will have arrows but no purpose."]],
      ['Put five players where help is far away', ["Before anybody moves, the places decide how hard it is for the defense to help. A common guide is 12 to 15 feet (about 4 to 5 meters) between players. With young players who can't pass that far yet, come a little closer.",
        'Put two players in the corners if they can shoot. Their defenders then have to choose: stay, or help and leave somebody open.', '**Check:** can one defender guard two of your players? Then move one of them.']],
      ['Decide who moves first', ['One player starts the play, and everybody must know who. Write a 1 next to that first move.', 'Each move should make a problem for one defender. In the pick and roll the center moves first and sets the screen. Only then does the guard go. If the guard leaves too early, the screen hits nobody.', { plays: ['basketball_pick_and_roll'] }]],
      ['Build the second option into the same play', ['The defense will stop your first idea sometimes. The second option should come out of the same movement, so that nobody has to start again.', 'The give and go shows it in the smallest form. The guard passes, drifts away and cuts to the hoop. If the defender jumps in front of the cut, the guard goes behind.',
        'Horns gives three choices from one screen: the guard drives, one big rolls to the hoop, the other steps out for a shot.', { plays: ['basketball_give_and_go', 'basketball_horns'] }, 'Ask yourself: if the first pass is not there, where does the ball go next? One sentence is enough.']],
      ['Add a way out', ["Draw one safe pass for the moment when nothing works, usually back to the top. Then say who stays back when the shot goes up, so that a miss doesn't become a fast break.", 'Two rules to check while you draw. The player who sets a screen has to stand still with both feet on the floor. And nobody on your team may wait in the lane for more than three seconds.']],
      ['Write only what a player needs', ['Your drawing needs five things:', { list: ['a name you can shout across the gym', 'a letter or number for each player', 'the order: 1, 2, 3 next to the arrows', 'a small key: which line is a pass, which is a cut', 'one word for the second option, such as "roll" or "pop"'] },
        'That key matters. In our plays a solid arrow is a pass and a dashed arrow is a run. Many basketball books draw it the other way round. Pick one way and keep it.']],
      ['Draw it, send it, teach it', ['Open the half court in CourtDraw. Five players of each team are there already. Drag them, draw the arrows, tap Share and send the link. Your players open it in the browser, without an account.', 'Then teach it in four short parts:',
        { steps: ['Show the play and say the sentence from step 1.', 'Walk through it, five players, no defense.', 'Run it, still no defense, on both sides of the court.', 'Add defenders who may only walk, then play for real.'] }, 'If it goes wrong, change one thing at a time. Most often it is the timing of the first move.']],
    ],
    board: '/app?court=basketball_half',
    plans: ['**Free:** one court of your choice (for basketball the half and the full court), three saved plays, one training session, one play of your own that moves in two steps, and sharing by link. That is enough for the play from this guide: put the numbers on it and send it.',
      `**Pro** lets all your plays move, in up to five steps, ${FREE_END}. It costs {month} a month or {year} a year, after 7 days free with a card.`],
    before: ['Can I say in one sentence who gets which shot?', 'Does every player know who moves first?', 'Is there a second option without starting again?', 'Who stays back?', 'Can a player read the drawing without me?'],
    faqs: [
      ['Is there a free basketball play designer online?', 'Yes. CourtDraw works in the browser, without an account. You get one court, three saved plays and a link to send. One play of your own moves for free, in two steps. Our [comparison of tactics boards](/guides/best-tactics-board-apps/) shows what each free plan gives you.'],
      ['How do you draw up a basketball play?', 'Write down the shot you want. Place five players with space between them, draw the first move, then the pass, then the second option. Number the arrows and add a key.'],
      ['What do the symbols in a basketball play mean?', "It depends on the book. Mostly a solid line is a player's run, a dashed line is a pass, a wavy line is a dribble and a line with a T at the end is a screen. In CourtDraw's own plays the solid line is the pass. So write a small key next to every play."],
      ['What is an easy basketball play for beginners?', 'The give and go. Two players, one pass, one cut. When that works, add the screen and you have the pick and roll.'],
    ],
    more: [['/plays/#basketball', 'All basketball plays'], ['/basketball-tactics-board/', 'Basketball tactics board'], ['/guides/how-to-build-a-reusable-coaching-play-library/', 'Build a play library'], ['/guides/how-to-design-a-football-play/', 'Design a football play'], ['/basketball-practice-planner/', 'Plan a basketball training'], ['/guides/', 'All guides']],
  },
  {
    slug: 'how-to-design-a-football-play', crumb: 'How to Design a Football Play',
    title: 'How to Design a Football Play, with a Free Play Designer',
    description: "Design a football play for tackle or flag in 7 steps: formation, routes, the quarterback's first and second look, what to write on it and how to teach it.",
    heading: 'How to Design a Football Play for Your Playbook, Tackle or Flag',
    intro: ['At the end you have one pass play for your own playbook: a formation, a route for every receiver, a first and a second look for the quarterback, and a name. You can send it to your team as a link. It works for tackle and for flag.'],
    steps: [
      ['Decide what the play has to do', ['Write one line: down, distance, and who should get the ball. "Third and five, our slot receiver, near the sideline." A play that should work everywhere usually works nowhere.', 'In flag, look at the field first. NFL FLAG, for example, has no-run zones five yards before midfield and before the goal line. In there you have to throw. So a flag playbook needs short passes more than it needs a power run.']],
      ["Line them up so that one defender can't cover two", ['Spread the receivers. If two of them stand close together, one defender can watch both.', "Use the same formation for several plays. Then the defense can't tell from your line-up what comes.", 'Check your rule book here. In American high school football at least five players have to be on the line and no more than four in the backfield. In 5-on-5 flag there is only a center, a quarterback and three others, and the center may go out for a pass.']],
      ['Pick one defender and make that player wrong', ['This is the heart of a good pass play. Choose one defender and send two receivers, one on each side of that choice.', 'In the curl-flat, one receiver turns back after ten yards and another runs short to the sideline. The linebacker can cover only one. The quarterback looks at the linebacker and throws to the other one.', { plays: ['amfootball_curl_flat'] }]],
      ['Give every route a depth and a moment', ['"Run a slant" is not enough. Write how many steps or yards before the cut. In double slants both receivers take three steps, plant the outside foot and cut inside. Because the depth is fixed, the quarterback can throw before the receiver is open.', { plays: ['amfootball_double_slants'] },
        "Routes on the same side need different depths. The flood concept shows it: one receiver deep, one in the middle, one short. Two defenders can't cover three depths.", { plays: ['amfootball_flood_right'] }, '**Check:** do two routes end in the same place? Then your own player brings a second defender along.']],
      ["Number the quarterback's looks", ['Write 1, 2 and 3 on the routes. First look, second look, safe throw. The third one should be short and easy. Add what happens when nobody is open: throw it away, or run if your rules allow it.', 'In NFL FLAG the quarterback has seven seconds to pass and may not run the ball past the line. So in flag the safe throw is not a luxury.']],
      ['Give a job to everybody without the ball', ['In tackle, write for each lineman whom to block, and who takes the free rusher. For a run, start with the gap: in our inside run the center and the right guard open it, and everybody else keeps defenders away from it.',
        'In NFL FLAG, blocking and screening are not allowed. So the other receivers run real routes and take their defenders away. Also draw where the rusher comes from, seven yards behind the line in NFL FLAG, and where the quarterback steps.', { plays: ['amfootball_inside_run'] }]],
      ['Write it, send it, teach it', ['Put on the drawing:', { list: ['a short name', 'the formation', 'the depth of each route', 'the numbers 1, 2 and 3', 'a small key: in our plays the throw is a solid arrow and a route is a dashed one', 'one line: "Look at the linebacker"'] },
        "Open the field in CourtDraw. Eleven players of each team are there; for flag, take off the ones you don't need. The field keeps the lines of the 11-player game. Drag the players, draw the routes, tap Share and send the link.", 'Then teach it: walk through it, run it without a defense, add the one defender from step 3, and only then play against a full team.']],
    ],
    board: '/app?court=american_football',
    plans: ['**Free:** one field or court of your choice, three saved plays, one training session, one play of your own that moves in two steps, and sharing by link. A pass play fits on one drawing when the looks are numbered, so free is enough for the play from this guide.',
      `**Pro** lets all your plays move, in up to five steps, ${FREE_END} for a printed playbook. It costs {month} a month or {year} a year, after 7 days free with a card.`],
    before: ['What down and distance is this play for?', 'Which one defender do we put in trouble?', 'Does every route have a depth?', 'Does the quarterback know looks 1, 2 and 3?', 'Is it allowed in our league?'],
    faqs: [
      ['Is there a free football play designer online?', 'Yes. CourtDraw opens in the browser, without an account. Free gives you one field, three saved plays and a link to send. One play of your own moves for free, in two steps.'],
      ['How do I design flag football plays for 5 on 5?', "Start with a center, a quarterback and three receivers. Give each route a different depth, number the quarterback's looks, and plan a short throw for the no-run zones. Then check blocking, motion and rushing in the rules of your league."],
      ['What should be on a page of a football playbook?', 'The name, the formation, every route with its depth, the order for the quarterback and the job of everybody else. One play on one page is easier to learn than four.'],
      ['Can I print my plays for free?', 'You can save a play as a picture and print it. Free pictures have a small CourtDraw mark. PDFs, and pictures without the mark, are part of Pro.'],
    ],
    more: [['/plays/#american-football', 'All American football plays'], ['/american-football-tactics-board/', 'American football tactics board'], ['/guides/how-to-build-a-reusable-coaching-play-library/', 'Build a play library'], ['/guides/how-to-design-a-basketball-play/', 'Design a basketball play'], ['/training-session-planner/', 'Plan a training'], ['/guides/', 'All guides']],
  },
];
// What a card adds to its first words, and a name that the text and the page of the play use.
const ALSO = { amfootball_double_slants: ', also good for flag' }, NAMES = { amfootball_flood_right: 'Flood Concept' };

export const plain = s => s.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

// A play of the library: its page, its drawing, and whether it moves for everybody. Counted, never typed.
export function playOf(root, id) {
  const { PLAY_PAGES, FREE_MOVES, addressOf } = createRequire(path.join(root, 'x.js'))('./scripts/play-pages-data.js'), p = PLAY_PAGES.find(p => p.id === id), picture = `/assets/plays/cards/${id}.svg`;
  if (!p || !fs.existsSync(path.join(root, picture))) throw new Error(`guides-design: no page or no drawing for ${id}`);
  return { name: NAMES[id] || p.name, href: addressOf(p), picture, says: (FREE_MOVES.includes(id) ? 'Moves for free' : 'Open it as a drawing') + (ALSO[id] || '') };
}
export function pricesOf(root) {
  const [, list] = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/EUR: \{([^}]*)\}/), of = k => `€${list.match(new RegExp(`${k}: (\\d+)`))[1]}`;
  return { month: of('proMonthly'), year: of('proYearly') };
}

const CSS = `/* guides-design */
    .gd { padding: 48px 0 64px; } .gd h1 { font-size: clamp(1.9rem, 5vw, 3rem); font-weight: 800; line-height: 1.12; letter-spacing: -0.03em; margin-bottom: 20px; }
    .gd .sp-body { max-width: 720px; } .gd .sp-body p, .gd .sp-body li { font-size: 1rem; } .gd .sp-body > ul, .gd .sp-body > ol { gap: 8px; } .gd h3 { font-size: 1.1rem; font-weight: 700; margin: 30px 0 10px; }
    .gd .step { display: block; margin-bottom: 4px; color: #60a5fa; font-size: 0.9rem; font-weight: 700; letter-spacing: 0; }
    .gd .sp-body p a { color: var(--text); text-decoration: underline; text-underline-offset: 3px; text-decoration-color: #60a5fa; }
    .gd .plays { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 24px 0; }
    .gd .play { display: block; overflow: hidden; background: var(--bg3); border: 1px solid var(--border2); border-radius: var(--radius); transition: border-color .18s; } .gd .play:hover { border-color: var(--accent); }
    .gd .play img { width: 100%; height: auto; } .gd .play b, .gd .play span { display: block; padding: 0 16px; } .gd .play b { padding-top: 12px; } .gd .play span { padding-bottom: 14px; color: var(--muted); font-size: 0.9rem; }
    .gd .go { margin: 28px 0 8px; }
    @media (max-width: 560px) { .gd { padding-top: 32px; } .gd .plays { grid-template-columns: minmax(0, 1fr); } .gd .go .btn { width: 100%; justify-content: center; } }
    /* /guides-design */
`;

export function guidePage(root, g) {
  const own = path.join(root, fileOf(g)), first = !fs.existsSync(own), address = `${SITE}/guides/${g.slug}/`, price = pricesOf(root);
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), attr = s => esc(s).replace(/"/g, '&quot;'), priced = s => s.replace(/\{(month|year)\}/g, (_, k) => price[k]);
  const rich = s => esc(priced(s)).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>'), p = s => `    <p>${rich(s)}</p>`;
  const list = (tag, items) => `    <${tag}>\n${items.map(s => `      <li>${rich(s)}</li>`).join('\n')}\n    </${tag}>`;
  const card = id => { const c = playOf(root, id); return `      <a class="play" href="${c.href}"><img src="${c.picture}" alt="" width="1000" height="600" loading="lazy" decoding="async"><b>${esc(c.name)}</b><span>${esc(c.says)}</span></a>`; };
  const part = x => typeof x === 'string' ? p(x) : x.list ? list('ul', x.list) : x.steps ? list('ol', x.steps) : `    <div class="plays">\n${x.plays.map(card).join('\n')}\n    </div>`;
  const main = `<main class="gd">
<div class="container">
  <div class="sp-body">
    <h1>${esc(g.heading)}</h1>
${g.intro.map(p).join('\n')}
${g.steps.map(([h, parts], i) => `    <h2><span class="step">Step ${i + 1}</span> ${esc(h)}</h2>\n${parts.map(part).join('\n')}`).join('\n')}
    <div class="go"><a href="${g.board}" class="btn btn-primary btn-lg">Design your play</a></div>
    <h2>What is free, and what is Pro</h2>
${g.plans.map(p).join('\n')}
    <h2>Before practice: five questions</h2>
${list('ul', g.before)}
    <h2>Questions</h2>
${g.faqs.map(([q, a]) => `    <h3>${esc(q)}</h3>\n${p(a)}`).join('\n')}
  </div>
</div>

<section class="sp-section sp-related" style="padding:56px 0;">
  <div class="container">
    <div class="section-header" style="margin-bottom:28px;">
      <h2 style="font-size:1.4rem;">Related</h2>
    </div>
    <div class="related-grid">
${g.more.map(([href, words]) => `      <a href="${href}" class="related-link">${esc(words)}</a>`).join('\n')}
    </div>
  </div>
</section>

</main>`;
  const swap = (s, re, to) => { if (!re.test(s)) throw new Error(`guides-design: ${re} is not in ${first ? SHELL : fileOf(g)}`); return s.replace(re, to); };
  let out = fs.readFileSync(first ? path.join(root, SHELL) : own, 'utf8');
  out = swap(out, /<title>[^<]*<\/title>/, () => `<title>${esc(g.title)}</title>`);
  for (const name of ['og:title', 'twitter:title', 'description', 'og:description', 'twitter:description']) out = swap(out, new RegExp(`((?:name|property)="${name}" content=")[^"]*`), (_, a) => a + attr(name.endsWith('title') ? g.title : g.description));
  out = swap(out, /(rel="canonical" href=")[^"]*/, (_, a) => a + address); out = swap(out, /(property="og:url" content=")[^"]*/, (_, a) => a + address);
  const data = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [['Home', `${SITE}/`], ['Guides', `${SITE}/guides/`], [g.crumb, address]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    { '@type': 'FAQPage', mainEntity: g.faqs.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: plain(text) } })) },
  ] };
  out = swap(out, /(<script type="application\/ld\+json">)[\s\S]*?(<\/script>)/, (_, a, z) => a + JSON.stringify(data, null, 2) + z);
  out = out.replace(/ *\/\* guides-design \*\/[\s\S]*?\/\* \/guides-design \*\/\n/, ''); out = swap(out, /<\/style>\n<\/head>/, () => `    ${CSS}</style>\n</head>`);
  out = swap(out, /(<li><a href="\/guides\/">Guides<\/a><\/li>\s*<li>)[^<]*/, (_, a) => a + esc(g.crumb));
  return swap(out, /<main[^>]*>[\s\S]*<\/main>/, () => main);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const g of GUIDES) { const html = guidePage(root, g), file = path.join(root, fileOf(g)); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, html); }
}
