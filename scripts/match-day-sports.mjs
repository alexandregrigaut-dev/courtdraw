// The pages of Match Day for one sport: https://courtdraw.app/match-day/volleyball/ and so
// on. Here are their words; match-day-page.mjs writes them around the same tool. A sport
// gets a page only when there is something of its own to say.
//
// With a setter in the example the picture shows the rotations of the first set.
// example: the team on the picture of the sheet, match-day/<slug>/sheet.webp, which
// match-day-examples.mjs takes. Its width and height stand in match-day-page.mjs.
// board: the page of the tactics board for this sport, and the words of the link to it.
// No sentence stands on two pages, only this last one: tests/match-day-pages.mjs.
const LAST = '<p class="last">Print the sheet for the bench, save it as a picture or send a link. Free, no account. Names stay on your device unless you share them.</p>';

export const SPORT_PAGES = {
  basketball: {
    slug: 'basketball',
    title: 'Basketball Substitution Planner: Equal Minutes | CourtDraw',
    description: 'Free basketball substitution chart and rotation sheet. Type your roster, set the lineup, get equal playing time by quarters. Print it. No account.',
    heading: 'Basketball Substitution Planner',
    about: `<h2 id="h-about">Who has sat too long?</h2>
<p>Ten players, five on the court. After the second quarter nobody knows who has sat too long, and you have a game to coach.</p>
<p>Match Day makes the substitution chart before tip-off. Type your roster, choose your starting lineup and get a rotation sheet: who starts each quarter, who comes in with how much time left, and the minutes of every player.</p>
<p>With four quarters of 8 minutes and one change in each:</p>
<ul>
<li>Eight players: everybody plays 20 minutes.</li>
<li>Nine players: 16 or 20 minutes.</li>
<li>Ten players: everybody plays 16.</li>
<li>Twelve players: 12 or 16.</li>
</ul>
<p>Should nobody sit out two turns in a row? Tick that for each player. With up to ten players it works for the whole team. Guards come in for guards and forwards for forwards, as far as equal playing time allows. Two halves work too.</p>
<p>After the game, tap “Keep for next match”: the next plan gives more time to those who played less.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for basketball: the starting five on the court, who comes in and goes out in each of four quarters, and how many minutes every player gets',
    caption: 'Ten players, four quarters, and everybody plays 16 minutes.',
    board: ['basketball-tactics-board', 'Draw your fast break and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'] },
  },
  // One page for both words: soccer in the US, football in the UK.
  football: {
    slug: 'football',
    title: 'Soccer Substitution Planner: Equal Playing Time | CourtDraw',
    description: 'Soccer and football sub rota for 7v7, 9v9 and 11v11: equal game time, every change, and a lineup sheet to print. Free, no account.',
    heading: 'Football and Soccer Substitution Planner',
    about: `<h2 id="h-about">Who still has to come on?</h2>
<p>In youth football everybody wants to be on the pitch. You change often, and after the match you hear who hardly played.</p>
<p>Plan it before kick-off. Choose 7v7 or 9v9 and a formation, and type your squad. You get a lineup sheet with each change, its minute and the time of every player.</p>
<p>With two halves of 30 minutes and two changes in each:</p>
<ul>
<li>7v7 with 10 players: the goalkeeper stays in, and the nine others play 40 minutes each.</li>
<li>9v9 with 13 players: one is in goal, and twelve play 40 minutes each.</li>
</ul>
<p>11v11 and 5v5 work too. Another player can go in goal after half-time. Players may go back on, so look at your league’s rules.</p>
<p>Tap “Keep for next match” after each match, and who played less gets more time in the next plan.</p>
<p>In the US this is equal playing time, in the UK equal game time or a sub rota.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for football, or soccer: nine players on the pitch in a 3-2-3, who comes on and goes off in each half, and how many minutes every player gets',
    caption: '9v9 with 13 players: all but the goalkeeper play 40 minutes.',
    board: ['football-tactics-board', 'Draw your corner kick and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Mia'] },
  },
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
<p>Changes come between the quarters, more only if you ask for them: check your competition’s rules first. After the match, tap “Keep for next match”: you see who played less.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for netball: seven players on the court with their positions, the changes for each of four quarters, and how many minutes every player gets',
    caption: 'Ten players, and who comes on in which position in every quarter.',
    board: ['netball-tactics-board', 'Draw your centre pass and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'] },
  },
  futsal: {
    slug: 'futsal',
    title: 'Futsal Sub Rotation Planner & 5v5 Lineup | CourtDraw',
    description: 'Free futsal sub rotation: set your 5v5 lineup, change every few minutes and see how long everybody plays. Print the sheet or send a link. No account.',
    heading: 'Futsal Sub Rotation and Lineup Planner',
    about: `<h2 id="h-about">Who goes on next?</h2>
<p>Futsal is fast and the shifts are short. The next change comes before you have thought about the last one, and somebody stays on the bench too long.</p>
<p>Match Day makes a sub rotation for the whole match. Type your squad, choose a shape such as 1-2-1 or 3-1 and set your 5v5 lineup. You see who goes on, who comes off and when.</p>
<ul>
<li>Two halves of 20: change every 5 minutes, or every 4.</li>
<li>9 players, one of them in goal: the eight others play 20 minutes each.</li>
<li>Two goalkeepers? Each can take one half.</li>
<li>FX, AL, AR and PI on the sheet are your fixo, your two alas and your pivot.</li>
</ul>
<p>In the match you may change sooner than planned. Then the sheet still tells you whose turn it is; it does not measure the time. Keep the match with one tap afterwards, and your next plan gives more minutes to those who had fewer.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for futsal: a goalkeeper and four players on the court in a 1-2-1, a change every five minutes, and how many minutes every player gets',
    caption: 'Nine players: one in goal, and eight who play 20 minutes each.',
    board: ['futsal-tactics-board', 'Draw your kick-in and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy'] },
  },
  handball: {
    slug: 'handball',
    title: 'Handball Lineup & Team Sheet with Fair Minutes | CourtDraw',
    description: 'Handball lineup and team sheet with all changes: who plays in which place, when they come on, and fair minutes for everybody. Free, no account.',
    heading: 'Handball Lineup and Team Sheet',
    about: `<h2 id="h-about">Who comes on, and in which place?</h2>
<p>A wing is not a pivot. So it is not enough to know that somebody must come on: you need the right place for them, and quickly.</p>
<p>Type your team and put the first seven in their places, from goalkeeper to right wing. Match Day plans all changes: the minute, who goes off, who comes on and where.</p>
<p>Say you play two halves of 30 minutes, with two changes in each:</p>
<ul>
<li>A team of 10: the goalkeeper plays 60 minutes, the nine others 40.</li>
<li>A team of 14: one is in goal, ten play 30 minutes and three play 20.</li>
</ul>
<p>Backs change with backs and wings with wings, unless that would be unfair to somebody. A second goalkeeper can play the second half.</p>
<p>Do you change players between attack and defence? That stays with you: the plan has one lineup for both. It is a team sheet for your bench, not the official form.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for handball: a goalkeeper, three backs, two wings and a pivot on the court, who comes on in which place, and how many minutes every player gets',
    caption: '14 players, and who comes on in which place.',
    board: ['handball-tactics-board', 'Draw your 6-0 defence and send it to your team'],
    example: { names: ['Ana', 'Bea', 'Cleo', 'Dana', 'Ella', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo', 'Kai', 'Leo', 'Mia', 'Nico'], time: { periods: 2, minutes: 30, changes: 2 } },
  },
  lacrosse: {
    slug: 'lacrosse',
    title: 'Lacrosse Lineup Sheet & Substitution Planner | CourtDraw',
    description: 'Men’s lacrosse lineup sheet, ten a side: every substitution with the time on the clock, and fair minutes for the whole roster. Free, no account.',
    heading: 'Lacrosse Lineup Sheet and Substitution Planner',
    about: `<h2 id="h-about">Who needs a rest, and who needs a run?</h2>
<p>Midfielders run the most, so a coach looks at them first. Meanwhile a defender waits at the end of the bench, and nobody notices.</p>
<p>This lineup sheet is for men’s lacrosse, ten a side: a goalie, three defenders, three midfielders and three attackers. Type your roster, and every position gets its substitutions, with the time left in the quarter and the minutes of each player.</p>
<p>With four quarters of 10 minutes and one change in each, the goalie plays all 40. The others:</p>
<ul>
<li>Roster of 14: 25 or 30 minutes each.</li>
<li>Roster of 18: 20 or 25.</li>
</ul>
<p>Defenders mostly stay on defense and attackers on attack. You can also change three times in a quarter.</p>
<p>Substitutions on the fly, face-offs and man-up are yours to decide. The sheet is not for the women’s game, for sixes or for box lacrosse.</p>
${LAST}`,
    alt: 'A printed Match Day sheet for lacrosse: ten players on the field, who comes on and goes off in each of four quarters, and how many minutes every player gets',
    caption: '18 players: the goalie stays in, 17 share the other nine places.',
    board: ['lacrosse-tactics-board', 'Draw your clear and send it to your team'],
    example: { names: ['Aiden', 'Ben', 'Caleb', 'Dylan', 'Ethan', 'Finn', 'Gabe', 'Henry', 'Isaac', 'Jake', 'Kyle', 'Liam', 'Mason', 'Noah', 'Owen', 'Parker', 'Ryan', 'Tyler'] },
  },
};
