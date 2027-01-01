// The pages of Match Day for one sport: https://courtdraw.app/match-day/volleyball/ and so
// on. Here are their words; match-day-page.mjs writes them around the same tool. A sport
// gets a page only when there is something of its own to say. Football and basketball have
// none: they would compete with the main page.
//
// With a setter in the example the picture shows the rotations of the first set.
// example: the team on the picture of the sheet, match-day/<slug>/sheet.webp, which
// match-day-examples.mjs takes. Its width and height stand in match-day-page.mjs.
// board: the page of the tactics board for this sport, and the words of the link to it.
// No sentence stands on two pages, only this last one: tests/match-day-pages.mjs.
const LAST = '<p class="last">Print the sheet for the bench, save it as a picture or send a link. Free, no account. Names stay on your device unless you share them.</p>';

export const SPORT_PAGES = {
  volleyball: {
    slug: 'volleyball',
    title: 'Volleyball Rotation Sheet & Line-up, Free | CourtDraw',
    description: 'Free volleyball rotation and line-up sheet. Enter your six, setter and libero, see all six rotations for every set, then print or send a link.',
    heading: 'Volleyball Rotation and Line-up Sheet for Every Set',
    about: `<h2 id="h-about">Who starts which set?</h2>
<p>In volleyball, playing time is mostly decided before each set, when you write down your six. And you never know if there will be a third set.</p>
<p>Match Day plans the whole match at once. Type your players and you get a line-up sheet: six starters for every set, in serving order from P1 to P6, and the bench. The sets that are certain are shared fairly. A set that may not be played goes first to those who have played least.</p>
<ul>
<li>Best of 3, best of 5, or all sets are played.</li>
<li>One or two liberos, kept out of the changes.</li>
<li>If your rules allow it, players change in pairs in the middle of a set.</li>
<li>Swap any two, and the page tells you when it is no longer fair.</li>
</ul>
<p>Open a set to see its six rotations at the serve. Choose who sets, and for whom the libero comes in, in the back row only.</p>
${LAST}`,
    alt: 'A printed Match Day rotation sheet for volleyball: the six rotations of set 1, with the server, the setter and the libero marked',
    caption: 'The six rotations of one set, with setter and libero.',
    board: ['volleyball-tactics-board', 'Draw your volleyball plays and send them to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'], libero: 'Jo', setter: 'Dana', relieved: ['Cleo', 'Finn'] },
  },
  ice_hockey: {
    slug: 'ice-hockey',
    title: 'Hockey Line Sheet Maker: Lines & Pairs, Free | CourtDraw',
    description: 'Make an ice hockey line sheet: forward lines, D pairs and goalies. A line is one short? It is filled by turns. Fair ice time if you like. Free, no account.',
    heading: 'Hockey Line Sheet: Forward Lines, D Pairs and Goalies',
    about: `<h2 id="h-about">Who goes over the boards next?</h2>
<p>Lines change on the go, and nobody on the bench can follow a plan by the clock. What helps is a line chart, so that everybody knows their line.</p>
<p>Type your roster and Match Day makes a lineup card: forward lines of three and D pairs. It says how many lines and pairs fit your skaters best. Swap players until the lines are yours.</p>
<ul>
<li>A line is one short? Players of the other lines take that place by turns, and the sheet names them.</li>
<li>Keep the same lines all match, or let the page change a few players between the periods, so that ice time comes out nearly equal.</li>
<li>Two goalies? One stays in, or the other takes over halfway.</li>
<li>Next to each name you see about how many minutes that is, if all turns are equally long.</li>
</ul>
<p>Power play and penalty kill stay with you: the sheet is for five against five.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for ice hockey: three forward lines and three pairs of defenders, who fills in by turns, and about how many minutes every player gets',
    caption: '15 players: line 3 is one short, so its right wing changes by turns.',
    board: ['ice-hockey-tactics-board', 'Draw your breakout and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Mia', 'Nico', 'Olga'] },
  },
  field_hockey: {
    slug: 'field-hockey',
    title: 'Field Hockey Substitution Planner & Team Sheet | CourtDraw',
    description: 'Field hockey team sheet with formation, changes and fair playing time: 11 or 7 a side, halves or quarters, goalkeeper apart. Free, no account.',
    heading: 'Field Hockey Team Sheet and Substitution Planner',
    about: `<h2 id="h-about">Who has been off the longest?</h2>
<p>In hockey, players come and go all match. With four or five on the bench it is hard to keep count, and somebody hardly plays.</p>
<p>Match Day makes your hockey team sheet. Choose 11-a-side or 7-a-side and a formation, such as 4-3-3 or 3-3-3-1, and type your squad. You get the line-up on the pitch, each change with its time, and the minutes of every player.</p>
<ul>
<li>Two halves or four quarters: you set the minutes and how often you change.</li>
<li>The goalkeeper is counted apart and stays in goal. Or two share the goal, one in each half.</li>
<li>All others share the time fairly. Defenders, midfielders and forwards stay in their line as far as that allows.</li>
<li>Somebody comes late or leaves early? The plan shares the time they are there.</li>
</ul>
<p>Do you coach field hockey in the US? Set four quarters, and it is your substitution sheet.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for field hockey: eleven players on the pitch in a 4-3-3, who comes on and goes off in each of four quarters, and how many minutes every player gets',
    caption: '15 players, four quarters: one stays in goal, 14 share the other ten places.',
    board: ['field-hockey-tactics-board', 'Draw your penalty corner and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Mia', 'Nico', 'Olga'], time: { periods: 4, minutes: 15, changes: 1 } },
  },
  // Coaches say rugby.
  rugby_union: {
    slug: 'rugby',
    title: 'Rugby Team Sheet & Substitution Planner, Free | CourtDraw',
    description: 'Free rugby team sheet for 15s, 10s and 7s. Type your squad, set your front row and get a fair plan by minutes. Print it or send a link. No account.',
    heading: 'Rugby Team Sheet and Substitution Planner',
    about: `<h2 id="h-about">Who can go into the front row?</h2>
<p>In a big squad everybody wants game time, but not everybody can play prop or hooker. One wrong change at half-time, and nobody trained is left for the scrum.</p>
<p>Type your squad in shirt order and you have your team sheet: the fourth name wears 4. For 1, 2 and 3 you tick who can play prop and who can play hooker. Nobody stands there without that tick, in the plan or after a swap.</p>
<ul>
<li>A prop or a hooker is missing? The sheet says which one.</li>
<li>You choose how often you change in each half. A player can come on again: check that your competition allows it.</li>
<li>See how many minutes each player gets.</li>
<li>Forwards stay forwards and backs stay backs, as far as fair game time allows.</li>
<li>Uncontested scrums are one tick.</li>
</ul>
<p>This is your own sheet for the bench, not the official form of your union. Your competition’s rules come first.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for rugby: fifteen players on the pitch by number, who comes on and goes off in each half, and how many minutes every player gets',
    caption: '22 players: four can play prop, two can play hooker.',
    board: ['rugby-union-tactics-board', 'Draw your lineout and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Mia', 'Nico', 'Olga', 'Pia', 'Quinn', 'Rosa', 'Sam', 'Theo', 'Uma', 'Vera'], prop: ['Ana', 'Cleo', 'Theo', 'Vera'], hooker: ['Bea', 'Uma'] },
  },
  netball: {
    slug: 'netball',
    title: 'Netball Rotation Planner: Fair Quarters, Free | CourtDraw',
    description: 'Netball rotation sheet for 8, 9, 10 or more players: who plays GS to GK in each quarter, who sits out, and fair court time. Print it. Free, no account.',
    heading: 'Netball Rotation Planner for 8 to 12 Players',
    about: `<h2 id="h-about">Who wears which bib in the last quarter?</h2>
<p>Every netball position has its own part of the court, so you cannot just send on the next player.</p>
<p>Type your roster, choose the first seven from GK to GS, and Match Day makes a rotation sheet for four quarters. Court time is fair. As far as that allows, defenders stay in defence, attackers in attack and WD, C and WA in the middle.</p>
<ul>
<li>8 players: four sit out one quarter, four play all.</li>
<li>9 players: eight sit out one quarter, one plays all.</li>
<li>10 players: eight sit out one quarter, two sit out two.</li>
<li>11 or 12 players: everybody plays two or three quarters. Somebody must not sit out two in a row? Tap the name in the plan and tick it.</li>
</ul>
<p>Changes come between the quarters, more only if you ask for them: check your competition’s rules first. Match Day does not remember your last match, so keep your team sheets.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for netball: seven players on the court with their positions, the changes for each of four quarters, and how many minutes every player gets',
    caption: 'Ten players, and who comes on in which position in every quarter.',
    board: ['netball-tactics-board', 'Draw your centre pass and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'] },
  },
};
