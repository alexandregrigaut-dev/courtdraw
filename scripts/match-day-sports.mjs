// The pages of Match Day for one sport: https://courtdraw.app/match-day/volleyball/ and so
// on. Here are their words; match-day-page.mjs writes them around the same tool. A sport
// gets a page only when there is something of its own to say. Football and basketball have
// none: they would compete with the main page.
//
// example: the team on the picture of the sheet, match-day/<slug>/sheet.webp, which
// match-day-examples.mjs takes. Its width and height stand in match-day-page.mjs.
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
<p>Print the sheet for the bench, save it as a picture or send a link. Free, no account. Names stay on your device unless you share them.</p>`,
    alt: 'A printed Match Day sheet for volleyball: the six starters on the court, who plays in each of three sets, and how many sets every player gets',
    caption: 'One sheet for the whole match: 10 players, best of 3.',
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'], libero: 'Jo' },
  },
};
