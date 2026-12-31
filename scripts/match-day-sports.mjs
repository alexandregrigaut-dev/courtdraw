// The pages of Match Day for one sport: https://courtdraw.app/match-day/volleyball/ and so
// on. Here are their words; match-day-page.mjs writes them around the same tool. A sport
// gets a page only when there is something of its own to say. Football and basketball have
// none: they would compete with the main page.
//
// example: the team on the picture of the sheet, match-day/<slug>/sheet.webp, which
// match-day-examples.mjs takes. Its width and height stand in match-day-page.mjs.
// No sentence stands on two pages, only this last one: tests/match-day-pages.mjs.
const LAST = '<p class="last">Print the sheet for the bench, save it as a picture or send a link. Free, no account. Names stay on your device unless you share them.</p>';

export const SPORT_PAGES = {
  volleyball: {
    slug: 'volleyball',
    title: 'Free Volleyball Line-Up & Playing Time Planner | CourtDraw',
    description: 'Plan who starts each volleyball set and who sits out, with fair playing time. Best of 3 or 5, libero, 6v6 and 4v4. One sheet to print. Free, no account.',
    heading: 'Volleyball line-ups with fair playing time',
    about: `<h2 id="h-about">Who starts which set?</h2>
<p>In volleyball, playing time is mostly decided before each set, when you write down your six. And you never know if there will be a third set to make up for the first two.</p>
<p>Match Day plans the whole match at once. Type your players and you get six starters for every set, from P1 to P6, and the bench. The sets that are certain are shared fairly. A set that may not be played goes first to those who have played least.</p>
<ul>
<li>Best of 3, best of 5, or all sets are played.</li>
<li>One or two liberos, kept out of the changes.</li>
<li>If your rules allow it, players change in pairs in the middle of a set.</li>
<li>You know who sets and who hits: swap any two, and the page tells you when it is no longer fair.</li>
</ul>
${LAST}`,
    alt: 'A printed Match Day sheet for volleyball: the six starters on the court, who plays in each of three sets, and how many sets every player gets',
    caption: 'One sheet for the whole match: 10 players, best of 3.',
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'], libero: 'Jo' },
  },
  ice_hockey: {
    slug: 'ice-hockey',
    title: 'Free Ice Hockey Line Planner & Line-Up Sheet | CourtDraw',
    description: 'Put your ice hockey team into lines and pairs that take turns, also when a line is one short. Share the ice time equally if you like. Free, no account.',
    heading: 'Ice hockey lines and fair ice time',
    about: `<h2 id="h-about">Who goes over the boards next?</h2>
<p>Lines change on the go, every minute or so, and nobody on the bench can follow a plan by the clock. What helps is that everybody knows their line.</p>
<p>Type your players and Match Day puts them into forward lines of three and pairs of defenders. It counts your skaters and says how many lines and pairs fit best. Swap players until the lines are yours.</p>
<ul>
<li>A line is one short? Players of the other lines take that place by turns, and the sheet names them.</li>
<li>Keep the same lines all match, or let the page change a few players between the periods, so that the ice time comes out nearly equal.</li>
<li>Next to each name you see about how many minutes that is, if all turns are equally long.</li>
</ul>
<p>Power play and penalty kill stay with you: the sheet is for five against five.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for ice hockey: three forward lines and three pairs of defenders, who fills in by turns, and about how many minutes every player gets',
    caption: '15 players: line 3 is one short, so its right wing changes by turns.',
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Mia', 'Nico', 'Olga'] },
  },
  rugby_union: {
    slug: 'rugby-union',
    title: 'Free Rugby Union Team Sheet & Changes Planner | CourtDraw',
    description: 'Plan the changes of a rugby union match for 15s, 10s and 7s, with only trained players in the front row and fair playing time. Free, no account.',
    heading: 'Rugby union changes and front row',
    about: `<h2 id="h-about">Who can go into the front row?</h2>
<p>In a big squad everybody wants to play, but not everybody is trained for the front row. One wrong change at half-time, and nobody trained is left for the scrum.</p>
<p>You tick who is trained for the front row. Only these players stand at 1, 2 and 3, from the first minute to the last. A swap that would break this is refused, and the page says why. If too few are trained, a place stays empty and the sheet says so.</p>
<ul>
<li>You choose how often you change in each half. These are rolling changes, so a player can come on again. Check that your competition allows them.</li>
<li>Forwards stay forwards and backs stay backs, as far as fair playing time allows.</li>
<li>Does somebody play less than half of the match? Match Day tells you before kick-off.</li>
<li>Uncontested scrums are one tick, and the sheet says it too.</li>
</ul>
<p>Your competition’s rules come first.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for rugby union: fifteen players on the pitch by number, who comes on and goes off in each half, and how many minutes every player gets',
    caption: '22 players, six of them trained for the front row.',
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Mia', 'Nico', 'Olga', 'Pia', 'Quinn', 'Rosa', 'Sam', 'Theo', 'Uma', 'Vera'], trained: ['Ana', 'Bea', 'Cleo', 'Theo', 'Uma', 'Vera'] },
  },
  netball: {
    slug: 'netball',
    title: 'Free Netball Rotation & Substitution Planner | CourtDraw',
    description: 'Plan all four netball quarters: who plays GS to GK, who sits out, and fair court time for the whole squad. One sheet to print. Free, no account.',
    heading: 'Netball changes with fair court time',
    about: `<h2 id="h-about">Who wears which bib in the last quarter?</h2>
<p>Every netball position has its own part of the court, so you cannot just send on the next player. It has to be somebody who can wear that bib. And after three quarters it is hard to remember who has sat out.</p>
<p>Type your squad, choose the first seven from GK to GS, and Match Day plans the other quarters. Court time is shared fairly. As far as that allows, defenders stay in defence, attackers in attack and WD, C and WA in the middle.</p>
<ul>
<li>All changes come between the quarters. Only if you ask for it, there are more inside a quarter: check your competition’s rules first.</li>
<li>Open any quarter to see all seven positions, and swap two players if you know better.</li>
<li>Somebody comes late or leaves early? The plan shares the time they are there.</li>
</ul>
<p>It plans one match and does not remember the last one, so keep your sheets.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for netball: seven players on the court with their positions, the changes for each of four quarters, and how many minutes every player gets',
    caption: 'Ten players, and who comes on in which position in every quarter.',
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'] },
  },
};
