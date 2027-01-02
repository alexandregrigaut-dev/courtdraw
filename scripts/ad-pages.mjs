// The pages of sports with a play that moves at the top: basketball and football,
// where our ads lead to, futsal, volleyball, handball, ice hockey, netball, rugby union,
// American football, field hockey, padel and tennis. The texts are here; the pictures come from the library and the
// formations of the app; the coaching sections, the menu and the footer are kept as
// they stand in the page.
//
// Written by: node scripts/sync-plays.mjs. Another sport gets the same page with a
// text of its own in AD, and its name in AD_PAGES of the two generate-seo-pages.
// Without `plays` the page shows all plays of the sport, right under the first
// screen, so that a new play comes by itself.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { MOVING_SCRIPT, MOVING_STYLE, movingPicture, own } from './moving-picture.mjs';
import { heading, looksOf, movesOf } from './play-pages.mjs';
import { ANIMATE, MOVE_FREE, SESSION_FREE, SESSIONS, WATCH, WATCH_FREE } from './plan-words.mjs';

const { plannerLine } = createRequire(import.meta.url)('./planner-pages-data.js');

const OFFLINE = 'Yes. It runs in the browser on iPad, phone and laptop. Open it a couple of times with a connection first; after that, the board also opens without one.';
const NO_STORE = "You don't need one from a store. The board runs in the browser on phone, iPad and laptop, and you can add it to your home screen. Open it a couple of times with a connection first; after that, the board also opens without one.";
const FREE_BOARD = court => `Yes. CourtDraw opens in your browser and is free on one court of your choice, for example ${court}, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start.`;
const { PLAY_PAGES, FREE_MOVES, addressOf } = createRequire(import.meta.url)('./play-pages-data.js');
// On a phone the first visit has the question about cookies below: a good third of the drawing is what is left to see.
const START = MOVING_SCRIPT.replace('{ threshold: 0.5 }).observe(picture)', "{ threshold: 0.28 }).observe(picture.querySelector('.device'))");
if (START === MOVING_SCRIPT) throw new Error('ad-pages: the script of the moving play has changed');
// On a small phone the question about cookies leaves less of it.
const EARLY = START.replace('threshold: 0.28', 'threshold: 0.2');
const FREE = ['3 saved plays', SESSION_FREE, WATCH_FREE, MOVE_FREE, 'Every ready-made play to open', 'Formations', 'Sharing your plays by link', 'Pictures with a small CourtDraw mark'];
const PRO = ['All %%COURTS%% courts', WATCH, SESSIONS, 'Unlimited saves', ANIMATE, 'PDF', 'Pictures without the mark'];
export const AD = {
  Basketball: {
    file: 'basketball-tactics-board/index.html', board: '/app?court=basketball_half', ads: true,
    title: 'Basketball Tactics Board | Free Online Coaching Board',
    about: 'Free online basketball coaching board and play designer. Drag players, draw cuts, passes and screens, and share the play by link. No download needed.',
    small: 'Free online basketball coaching board', h1: 'Basketball Tactics Board and Play Designer',
    line: 'Watch a play move, then draw your own. Send it to your team by link.',
    button: 'Start Drawing Free', play: ['basketball_pick_and_roll', 'Watch the Pick and Roll move, free'],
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
    plays: ['225 ready-made plays in 34 sports, at least five in each. Here are six for basketball, free to open, all on the half court.', ['basketball_pick_and_roll', 'basketball_give_and_go', 'basketball_horns', 'basketball_pass_and_cut', 'basketball_23_zone', 'basketball_baseline_box']],
    free: ['One court of your choice. Basketball: half and full court.', ...FREE],
    pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about $7 or $59). Cancel anytime.',
    faq: [
      ['Is there a free basketball tactics board?', "Yes. CourtDraw is free on one court of your choice, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. Basketball: half and full court. You don't need an account or a card to start."],
      ['How do I draw basketball plays online?', 'Open the half court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show cuts. Then save the play or share it by link.'],
      ['Can I use it as a basketball playbook maker?', 'Yes. Save your plays and open them again when you need them. Free keeps 3 plays, Pro has no limit and makes PDFs you can print.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Basketball Plays Free',
    words: [[/touchline/g, 'sideline'], [/ustomise/g, 'ustomize'], [/separate phases(?! (?:with|\(part of) Pro)/g, 'separate phases with Pro']],
  },
  Football: {
    file: 'football-tactics-board/index.html', board: '/app?court=football_full', ads: true,
    title: 'Football Tactics Board & Formation Maker | Free Online',
    about: 'Free online football tactics board and formation maker. Pick 4-3-3, 4-4-2 or 3-5-2, drag your players, draw runs and passes, and share by link.',
    small: 'Free online football tactics board', h1: 'Football Tactics Board and Formation Maker',
    line: 'Watch a play move, then draw your own. Send it to your team by link.',
    button: 'Set Up Your Team Free', play: ['football_overlap_left', 'Watch the Overlapping Full-Back move, free'],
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
    plays: ['225 ready-made plays in 34 sports, at least five in each. Here are six for football, free to open and to change on your free pitch. Watch two of them move, step by step; with Pro all of them do.', ['football_overlap_left', 'football_high_press', 'football_build_up', 'football_counter_3v2', 'football_give_and_go', 'football_corner_near_post']],
    free: ['One pitch of your choice. Football: half and full pitch.', ...FREE],
    pro: ['All %%COURTS%% courts and pitches', ...PRO.slice(1)],
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free football tactics board?', "Yes. CourtDraw is free on one pitch of your choice, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. Football: half and full pitch. You don't need an account or a card to start."],
      ['How do I draw football plays online?', 'Open the pitch, pick a formation and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save it or share it by link.'],
      ['Which formations can I use?', '4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 4-1-4-1 and 5-3-2. Drag the players to make any other shape.'],
      ['Is this a soccer tactics board too?', 'Yes. Football and soccer are the same game here, and the pitch in the app is called Football / Soccer.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Football Plays Free',
    words: [[/\bsideline/g, 'touchline'], [/\bdefense/g, 'defence'], [/\bcenter-back/g, 'centre-back'],
      [/so you can diagram 11v11 formations and half-pitch set pieces side by side, then share/, 'so you can diagram 11v11 formations as well as half-pitch set pieces, then share']],
  },
  Futsal: {
    file: 'futsal-tactics-board/index.html', matchDay: ['futsal', 'sub rotation planner for futsal'], board: '/app?court=futsal',
    title: 'Futsal Tactics Board: Free Tactical Board Online | CourtDraw',
    about: 'Free futsal tactical board online. Drag the players, draw the play and send it to your team by link. Shapes like 1-2-1 and 3-1 are ready. No account.',
    small: 'Free futsal board online', h1: 'Futsal Tactical Board and Formation Maker',
    line: 'Drag the players, draw the play and send it to your team by link.',
    button: 'Open the Board Free', shapes: {}, play: ['futsal_pivot_lay_off', 'Watch the Pivot Lay-Off move, free'],
    under: 'Free on one court. No download, no account, no card.',
    setPiece: 'Corner and Kick-In', formations: 'futsal', picture: { more: '/plays/#futsal', alt: 'A pivot play drawn on a futsal court in CourtDraw: the pivot holds the ball and lays it off to a winger, who runs inside and shoots.' },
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
      ['Is there a free futsal tactical board online?', FREE_BOARD('futsal')],
      ['How do I draw futsal plays online?', 'Open the futsal court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save the play or share it by link.'],
      ['Can I use it as a futsal formation maker?', 'Yes. Choose 1-2-1, 2-2, 1-3, 3-1 or 4-0, each with a goalkeeper. Drag the players to make any other shape.'],
      ['Is there a court for 5-a-side too?', 'Yes. The court Futsal Mini / 5-a-side is smaller and has a team of its own. Free covers one court of your choice, Pro opens them all.'],
      ['Is there a futsal board app for phone and iPad?', NO_STORE]],
    last: 'Start Drawing Futsal Plays Free',
    short: {
      futsal_give_and_go_line: 'Pass inside, run down the line, get the ball back.',
      futsal_pivot_lay_off: 'The pivot holds the ball and passes back. The winger shoots.',
      futsal_31_rotation: 'After each pass to the wing, the players change places.',
      futsal_22_formation: 'One player comes to the ball, one runs into the space and crosses.',
      futsal_corner_edge: 'The corner goes back to the edge of the area for a shot.',
      futsal_kick_in: 'Two players come short. The winger runs to the goal.',
      futsal_press_first_pass: 'Win the ball when the goalkeeper throws short.',
      futsal_diamond: 'Close the middle, then move together to the side of the ball.',
    },
    words: [
      [/Futsal's attacking structure is built around[\s\S]*?as the ball progresses\./, 'In futsal the attack lives on rotation. A 1-2-1 formation has one player at the back, two wingers (ala) and one pivot (pivo) in front. As the ball moves, the players change places. Draw it step by step, or as an animation with Pro: the ball goes to the right winger, the winger passes to the pivot, and the pivot lays it off to the left winger, who shoots or plays it back. Show the way of each player.'],
      [/The <strong>pivô<\/strong> is futsal's most influential[\s\S]*?plays to diagram:/, 'The <strong>pivot</strong> plays with the back to goal, and needs a strong body and a good first touch. Three pivot plays to draw:'],
      [/pivô receives, holds against the pressing defender, waits for an ala's run, then lays off first-time for a shot\./, 'the pivot gets the ball, keeps it away from the defender, waits for the run of a winger and lays it off for a shot.'],
      [/Pivô screen and spin<\/strong> — [^<]*/, 'Pivot screen and spin</strong> — the pivot keeps the body between the ball and the defender, then turns and shoots.'],
      [/Pivô decoy run<\/strong> — [^<]*/, 'Pivot decoy run</strong> — the pivot runs away and takes the defender along, and a winger gets the ball in the free space.'],
      [/<strong>4-0 high press<\/strong> — [^<]*/, '<strong>High press with all four</strong> — all four outfield players press in the other half and trap the ball at the touchline.'],
      ['less intense than the 4-0.', 'less intense than with all four.'],
      [/allow the opponent to bring the ball forward, then spring[^<]*/, 'let the other team bring the ball forward, then press together at the halfway line; the touchline helps you.'],
      [/Diagram the resulting 5v4 formation: where the "false goalkeeper" positions, how the five outfield players create[^<]*/, 'Draw the 5v4: where the "false goalkeeper" stands, who is free near the goal, and who runs back first when you lose the ball.'],
      [/The 4v4 format on a smaller court amplifies[\s\S]*?Diagram the 1-1-1 rotation triangle for 4-player futsal and the specific positioning for set pieces \(([^)]*)\) that differ from the full futsal rules\./, 'In 4v4 on the small court everything is faster: the players change places sooner, the pivot has even less space, and if you press, you can win the ball in seconds. Draw the 1-1-1 rotation triangle, and where everybody stands at set pieces ($1).'],
      ['astro rather than hard court', 'artificial grass, not a hard floor'],
    ],
    opening: `<p>A futsal court is small, and there is little time on the ball. On a tactical board your players see a rotation or a press before they have to run it. Our futsal board opens in the browser, on a phone, a tablet or a laptop, and two teams of five are already on it.</p>
<p>There are two courts: <a href="/app?court=futsal">Futsal</a> for 5v5, and <a href="/app?court=futsal_mini">Futsal Mini / 5-a-side</a> for 4v4. The free plan includes one court of your choice; Pro opens every court.</p>`,
    court: [null, `<h2>Futsal Court Size and Lines</h2>
<p>Our futsal court is drawn as 40 by 20 metres. International matches are played on 38 to 42 by 20 to 25 metres. Many halls are smaller, and the rules allow that for other matches.</p>
<ul>
<li>Penalty area: 6 metres from the goal</li>
<li>Penalty mark: 6 metres</li>
<li>Second mark, for the free kick from the sixth foul on: 10 metres</li>
<li>Centre circle: 3 metres in every direction</li>
<li>Goal: 3 metres wide, 2 metres high</li>
</ul>
<p>Use the penalty area as your ruler. At a kick-in your opponents must stay 5 metres away. That is a little less than the distance from the goal to the edge of the area. Place the nearest defender there before you draw your kick-in, and the play will also work in the match.</p>`],
  },
  Volleyball: {
    file: 'volleyball-tactics-board/index.html', matchDay: ['volleyball', 'line-up sheet for volleyball'], board: '/app?court=volleyball',
    title: 'Volleyball Tactics Board: Free Online Whiteboard | CourtDraw',
    about: 'Free volleyball board online. Set up your six, draw rotations, serve receive and attacks, and send the play to your team by link. No account needed.',
    small: 'Free volleyball board online', h1: 'Volleyball Tactical Board and Play Designer',
    line: 'Set up your six, draw the play and send it to your team by link.',
    button: 'Open the Board Free', shapes: { recv: 'W receive' }, play: ['volleyball_pass_set_hit', 'Watch this play move, free'],
    under: 'Free on one court. No download, no account, no card.',
    defence: 'Defense', half: { volleyball_51_rotation: [470, 960] }, formations: 'volleyball', picture: { more: '/plays/#volleyball', alt: 'Pass, set, hit drawn on a volleyball court in CourtDraw: the libero passes, the setter sets a high ball and the outside hitter attacks cross-court.' },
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
      ['Is there a free volleyball tactical board online?', FREE_BOARD('volleyball')],
      ['Can I use it as a volleyball whiteboard?', 'Yes. The court and both teams are already there. You drag the players and draw arrows, lines, zones and short texts with your finger or mouse. Solid arrows show the ball, dashed arrows show how a player moves. Unlike on a whiteboard, you can save the play and send it. There is no pen for free drawing.'],
      ['Can I show all six 5-1 rotations?', 'Yes. Our 5-1 rotation page shows all six, with the order and the places in serve receive, and opens each of them on your board.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Is there a volleyball board app for phone and iPad?', NO_STORE]],
    last: 'Start Drawing Volleyball Plays Free',
    short: {
      volleyball_51_rotation: 'Who stands where when you receive, with one setter.',
      volleyball_pass_set_hit: 'The first complete attack: three touches, hit across the court.',
      volleyball_quick_middle: 'A short, low set to the middle, before the block is ready.',
      volleyball_pipe: 'The middle jumps, but the ball goes to the hitter behind.',
      volleyball_free_ball: 'An easy ball comes over. Turn it into an attack.',
      volleyball_w_receive: 'Five players receive in a W. Good for beginners.',
      volleyball_double_block: 'Two block outside, the others cover the court.',
      volleyball_62_rotation: 'The setter comes from the back row, so three can attack.',
      volleyball_42_rotation: 'The setter is already at the net. The first system for beginners.',
    },
    opening: `<p>Every time your team wins the serve back, all six players move one place on. So each of them has to know six different starting places. A volleyball board makes that visible. On ours, both teams already stand in positions 1 to 6. From there you draw serve receive, rotations and attacks in the browser, on a phone, a tablet or a laptop.</p>`,
    court: ['Rotation and System', `<h2>Volleyball Court With Positions 1 to 6</h2>
<p>The court is 18 by 9 meters, 9 by 9 for each team. The attack line is 3 meters from the net. Seen from behind your own team, the places are:</p>
<table class="places">
<tr><th scope="row">Front row, at the net:</th><td>4</td><td>3</td><td>2</td></tr>
<tr><th scope="row">Back row:</th><td>5</td><td>6</td><td>1</td></tr>
</table>
<p>Player 1 serves. When your team wins the serve back, everybody moves one place clockwise: 2 goes to 1, 1 goes to 6.</p>
<p>Until the serve is hit, the receiving team has to keep this order:</p>
<ul>
<li>Front and back: 4 in front of 5, 3 in front of 6, 2 in front of 1.</li>
<li>Side to side: 4 left of 3, 3 left of 2. Behind them 5 left of 6, 6 left of 1.</li>
</ul>
<p>Only neighbors count. So your setter may hide close to the net, as long as both neighbors fit. Move the six on the board and check these pairs before you teach a serve receive.</p>
<p>Under the international rules since 2025 the serving team may stand where it likes. Your league may still ask both teams to keep the order, so look at your own rules.</p>`],
    // What stood here was not right, or not the same as our page about the rotations.
    words: [
      [/<strong>6-2<\/strong> \(two setters, three active hitters\)/, '<strong>6-2</strong> (two setters, always three attackers in front)'],
      [/In a 5-1 system, the setter is in the right-back position when serving[\s\S]*?around the libero\./, 'In a 5-1 the same player sets in all six rotations: with three attackers in front while the setter is in the back row, and with two while the setter is in the front row. In a 6-2 the setter always comes from the back row.'],
      [/the traditional serve receive with three passers in a diagonal row and two players near the net free to attack immediately\./, 'three passers in front and two behind, with the setter at the net. Each of them covers a small part of the court.'],
      [/in a 5-1 with a strong libero, only three players pass and three are free at the net\./, 'only three players pass, usually the libero and the two outside hitters. The others get ready to attack.'],
      [/In rotation 1 \(setter in right back\), the outside hitter is[\s\S]*?front-row attackers are available\./, 'In rotation 1 (setter in right back), three attackers stand in the front row: the opposite on the left, a middle blocker in the center and an outside hitter on the right. After the serve they move to their own sides.'],
      [/Reading blocking/, 'Read blocking'],
      ['Diagram both systems showing which players are where in each of the six rotations.', 'Draw both systems, and show who stands where in each of the six rotations.'],
      ['Three common formations to diagram:', 'Three common formations to draw:'],
      ['Diagram the specific coverage zones.', 'Draw the part of the court each of them covers.'],
      ['limiting passing to two specialized players; show their movement patterns to cover the entire court from starting positions.', 'only the two best passers receive. Show how they move to cover the whole court.'],
      ['Diagram the primary attack call and the back-row attack options for each rotation.', 'Draw the first attack and the attack from the back row for each rotation.'],
      ['middle blocker pre-commits to the quick attacker;', 'the middle blocker jumps together with the quick attacker;'],
      ["Diagram the blocker's angle relative to the antenna and the coverage zone each defender covers behind the block.", 'Draw where the block stands, seen from the antenna, and the part of the court each defender covers behind it.'],
      [/Diagram the libero's entry trigger, their[^.]*\./, 'Draw when the libero comes in, where the libero stands in serve receive, and where the libero defends.'],
      [/The gap between the block and the sideline is the most common undefended area — show which player is responsible\./, 'Look at the gap between the block and the sideline as well, and show which player is responsible for it.'],
      [/The libero is the most complex positional role in volleyball because their substitution happens mid-rotation without a whistle\./, 'The libero replaces a player of the back row, usually a middle blocker, between two rallies. This does not count as a substitution.'],
      [/A well-deployed libero allows both outside hitters to focus entirely on attacking[\s\S]*?firepower\./, 'A strong passer as libero can take a larger part of the court in serve receive, so the outside hitters have less to pass.'],
    ],
  },
  Handball: {
    file: 'handball-tactics-board/index.html', matchDay: ['handball', 'lineup sheet for handball'], board: '/app?court=handball',
    title: 'Handball Tactics Board Online, Free | CourtDraw',
    about: 'Draw handball plays in your browser: 6-0 defence, fast break, pivot screen. The players are already on the court. Free on one court, no account.',
    small: 'Free online handball tactics board', h1: 'Handball Tactics Board and Formation Maker',
    line: 'Draw your defence, your fast break and your attack, and send them to your team by link.',
    button: 'Start Drawing Free', play: ['handball_60_defence', 'Watch the 6-0 Defence move, free'],
    under: 'Free on one court. No download, no account, no card.',
    formations: 'handball', picture: { more: '/plays/#handball', alt: 'A 6-0 defence drawn on a handball court in CourtDraw: one defender steps out to the player with the ball and the others move across to close the gap.' },
    benefits: [
      ['Attack or defence, ready to move', 'Pick a 6-0, a 5-1 or a 3-3 attack, and drag each player from there.'],
      ['Nobody has to guess the shift', 'Show who steps out and who closes the gap. Your players open the link on their phone, without an account.'],
      ['Start from a handball play', 'Open the fast break, the pivot screen or the attack on the gaps, then change it for your team.']],
    how: ['How to Draw a Handball Play Online', [
      ['Open the court', 'Seven players a side are already on it. Drag them to the 6-metre line or to the backcourt.'],
      ['Draw the play', 'Solid arrows are passes, dashed arrows are runs. Or begin with a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example handball.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free handball tactics board?', "Yes. CourtDraw is free on one court of your choice, for example handball, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw handball plays online?', 'Open the handball court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save the play or share it by link.'],
      ['Which handball formations are ready to use?', 'For the defence 6-0, 5-1 and 4-2, for the attack 3-3 and 4-2, each with a goalkeeper. For a 3-2-1, drag the defenders into place.'],
      ['Is there a beach handball court too?', 'Yes, beach handball has a court and a team of its own. Free covers one court of your choice, Pro opens them all.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Handball Plays Free',
    // What stood here did not hold to the rules, or was a number nobody has measured.
    words: [
      [/all six defenders on or just inside the 6-metre line, forming a compact wall\.[\s\S]*?between positions\./, 'all six defenders stand just outside the 6-metre line, closest together in the middle. Show who steps out to the ball and how the others move across when it is passed.'],
      [/aggressive man-to-man hybrid; one defender at 9m, two at 7m, three at 6m\./, 'three lines: one defender in front, two behind, three at the 6-metre line. It attacks the ball further out and leaves more space behind.'],
      [/and one pivot inside or near the 6-metre line\. Every attack pattern is a variant of how these six positions interact:/, 'and one pivot at the 6-metre line, between the defenders. Most attacks are built from a few movements of these six:'],
      [/the player receiving after the cross has a half-second of separation to shoot\./, 'if the defenders hesitate, the player who receives after the cross is free to shoot.'],
      [/when a wing player cuts inside after their marker pushes the 6-metre line, creating a run behind the defence; show the wing's cut path and the trigger pass from the centre-back\./, 'the wing leaves the corner without the ball and runs along the 6-metre line between the defenders, to become a second pivot. Show the path of the wing and the pass that starts the run.'],
      [/The fast break is handball's highest-percentage scoring opportunity — a transition directly from defence to a numerical advantage before the opposition defence can reset:/, 'The fast break goes straight from defence to attack, before the other team is back and in order:'],
      [/the goalkeeper or pivoting defender targets them with a long outlet pass\. Show the wing's run path, the pass target zone, and the finish angle at the post\./, 'the goalkeeper throws long into the run. Show the path of the wing, where the ball should come down, and how the wing cuts in for a better angle.'],
      [/The 7-metre throw is a guaranteed shooting opportunity and should be rehearsed as a tactical element\.[\s\S]*?aim left\./, 'At a 7-metre throw only the goalkeeper stands between the shooter and the goal. All the other players are outside the 9-metre line. Draw where yours stand, who goes for the rebound, and who runs back first if the goalkeeper saves it.'],
    ],
  },
  'Ice Hockey': {
    defence: 'Defense', file: 'ice-hockey-tactics-board/index.html', matchDay: ['ice-hockey', 'line sheet for ice hockey'], board: '/app?court=ice_hockey',
    title: 'Ice Hockey Whiteboard Online: Draw Plays Free | CourtDraw',
    about: 'Draw hockey plays on a rink in your browser. Open a breakout, a forecheck or a power play and change it. Free on one rink, no download, no account.',
    small: 'Free online hockey whiteboard', h1: 'Ice Hockey Tactics Board and Play Designer',
    line: 'Draw breakouts, forechecks and power plays, and send them to your team by link.',
    button: 'Start Drawing Free', play: ['icehockey_umbrella', 'Watch the Umbrella Power Play move, free'],
    under: 'Free on one rink. No download, no account, no card.',
    formations: 'ice_hockey', picture: { more: '/plays/#ice-hockey', alt: 'An umbrella power play drawn on a rink in CourtDraw: the puck goes around the top from left to right, two players move to the net and the right winger shoots.' },
    benefits: [
      ['Your lines on the ice', 'Put both teams in a 2-1-2, a trap, a power play or a penalty kill, then drag any player.'],
      ['Seen before the puck drops', 'Send the play by link the night before. Players open it on their phone, with nothing to install.'],
      ['Start from a hockey play', 'Open the breakout up the boards, the 2-1-2 forecheck or the 2-on-1 rush, then change it for your team.']],
    how: ['How to Draw a Hockey Play Online', [
      ['Open the rink', 'Five skaters and a goalie for each team are already on it. Drag them where the play starts.'],
      ['Draw the play', 'Use solid arrows for the puck and dashed arrows for skating, or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example the ice hockey rink.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about $7 or $59). Cancel anytime.',
    faq: [
      ['Is there a free ice hockey tactics board?', "Yes. CourtDraw is free on one court of your choice, for example the ice hockey rink, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw ice hockey plays online?', 'Open the rink, drag the players into place and draw arrows with your finger or mouse. Solid arrows show the puck, dashed arrows show where a player skates. Then save the play or share it by link.'],
      ['Which hockey systems are ready to use?', 'As formations the 2-1-2, the 1-2-2 trap, the umbrella power play and the box penalty kill. As plays also a breakout, a 2-on-1 rush and a 1-3-1 power play.'],
      ['Can I use it on the bench?', 'Yes. Full screen shows only the rink and your drawing on a phone or tablet. It is free.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Hockey Plays Free',
    // What stood here mixed up systems, or was not the same as our own plays.
    words: [
      [/Ice hockey's speed makes tactical understanding impossible to develop during play alone\.[\s\S]*?for precise tactical diagrams\./, "Ice hockey's speed leaves no time to explain a system during play. Draw the breakout, the forecheck and the power play before practice, and every player knows where to skate. The rink in CourtDraw has the blue lines, the face-off circles, the creases and the goal lines."],
      [/moves the puck from the defensive zone to the neutral or offensive zone\. Two main systems:/, 'brings the puck out of the defensive zone. The defenseman who gets the puck first has a few choices:'],
      [/defenseman retrieves the puck behind the net, skates around the net \(&quot;wheels&quot;\)|defenseman retrieves the puck behind the net, skates around the net \("wheels"\)/, 'the defenseman picks up the puck and skates it around the back of the net ("wheels")'],
      [/and outlets to the near-side winger on the boards\. Show the D's retrieval path, the winger's position below the red line, and the outlet pass timing\./, 'then passes to the winger on that side or carries it out. Show the path behind the net, the winger at the boards and the moment of the pass.'],
      [/<strong>Direct breakout<\/strong> — defenseman retrieves and passes directly to the far-side winger[\s\S]*?each is preferred\./, '<strong>Direct breakout</strong> — the defenseman turns and passes at once: up the boards to the winger on the same side, to the center who comes back low in the middle, or behind the net to the other defenseman. Draw all three and say which one you want against one forechecker and against two.'],
      [/Also show the breakout failure option — if the outlets are covered, the defenseman circles back and restarts; diagram this "re-group" as a deliberate tactical choice rather than a mistake\./, 'Also show what happens when nobody is open: the defenseman stops behind the net, the others come back to their places, and the breakout starts again.'],
      [/two forwards take the high boards position, two defensemen hold the blue line\. Conservative but effective against teams that dump the puck out\./, 'two forwards wait higher up near the boards, two defensemen stay at the blue line. A careful system: few odd-man rushes against you, but less pressure on the puck.'],
      [/two forwards chase hard, center supports in the middle, defensemen pinch aggressively to prevent easy exits\. High-risk, high-reward; diagram the defensive recovery positions if the forecheck is broken\./, 'two forwards go deep after the puck, the third stays high in the middle, and the defensemen hold the blue line. It wins more pucks and leaves more ice behind, so draw who skates back first when it is beaten.'],
      [/<strong>2-3 trap<\/strong> — two forwards forecheck lightly, three players hold the neutral zone\. Most effective when protecting a lead late in a game\./, '<strong>2-3 forecheck</strong> — two forwards forecheck and the third drops back in line with the defensemen, so three players wait when the puck comes out. Often used to protect a lead.'],
      [/the power play is ice hockey's most structured tactical situation\. Two standard formations:/, 'a team has time to set up. Three formations that many teams use:'],
      [/<strong>Umbrella \(1-3-1\)<\/strong> — [\s\S]*?cycles the puck\./, '<strong>Umbrella</strong> — one defenseman in the middle at the top, a player on each side and two near the net. The puck goes around the top until there is a lane for a shot, with a screen and a rebound in front.</li>\n<li><strong>1-3-1</strong> — one defenseman at the point, three players across the middle and one in front of the net. The puck goes from side to side and into the slot.'],
      [/<strong>Overload \(2-1-2\)<\/strong> — [\s\S]*?shot option\./, '<strong>Overload</strong> — three players on one side: at the point, at the boards and below the goal line, with one more in front of the net. Show the short passes on that side and the pass across to the free defenseman.'],
      [/the two common formations \(box kill and diamond kill\) and the aggressive clearing options from each zone of the ice\./, 'the box, and the diamond against an umbrella or a 1-3-1, and where each player clears the puck.'],
      [/Two defensive zone systems compete at all levels of hockey:/, 'There are two ways to defend your own zone, and many teams mix them:'],
      [/show the zones and the hand-off protocol when an opponent moves from one zone to another\./, 'show the areas, and who takes an opponent who moves from one to the next.'],
      [/show the assignments by number and how these switch after a line change\./, 'show who takes whom, and what happens when two attackers cross.'],
    ],
  },
  Netball: {
    file: 'netball-tactics-board/index.html', matchDay: ['netball', 'rotation planner for netball'], board: '/app?court=netball',
    title: 'Netball Tactics Board & Whiteboard Online | CourtDraw',
    about: 'Free netball board with all seven positions on the court. Draw a centre pass or a circle feed, or open a ready-made play. No download, no account.',
    small: 'Free online netball tactics board', h1: 'Netball Tactics Board and Play Designer',
    line: 'Draw centre passes and circle feeds, and send them to your team by link.',
    button: 'Start Drawing Free', play: ['netball_circle_feed', 'Watch this play move, free'],
    under: 'Free on one court. No download, no account, no card.',
    picture: { more: '/plays/#netball', alt: 'A circle feed drawn on a netball court in CourtDraw: C passes wide to WA, who feeds GS inside the circle for the shot while GA moves in for the rebound.' },
    benefits: [
      ['All seven positions, GS to GK', 'Both teams stand ready for a centre pass, with the letters of their bibs. Drag any player.'],
      ['Everybody knows the next lead', 'Share the play by link, and your players look up their run before the match, on any phone.'],
      ['Start from a netball play', 'Open the centre pass to WA, the goal-line throw-in or a way to defend the centre pass, then change it for your team.']],
    how: ['How to Draw a Netball Play Online', [
      ['Open the court', 'GS, GA, WA, C, WD, GD and GK are on it for both teams. Drag them where the play begins.'],
      ['Draw the play', 'Draw passes as solid arrows and leads as dashed arrows, or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example netball.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free netball tactics board?', "Yes. CourtDraw is free on one court of your choice, for example netball, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw netball plays online?', 'Open the netball court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save the play or share it by link.'],
      ['Are the netball positions on the players?', 'Yes. GS, GA, WA, C, WD, GD and GK are written on both teams. You can also rename a player, for example with a first name.'],
      ['Does it keep players in their own areas?', 'No. You can drag a player anywhere, so check that WA stays out of the goal circle and GK in the goal third.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Netball Plays Free',
    // What stood here did not hold to the rules.
    words: [
      [/CourtDraw's netball board shows all seven court zones with position labels so you can diagram centre-pass patterns, circle-edge attack combinations, and defensive press systems accurately and share them before every match\./, 'The netball court in CourtDraw has the three thirds, both goal circles and the centre circle, and the seven positions are written on the players. Draw your centre passes, your circle feeds and your press, and share them before the match.'],
      [/Every goal begins with a centre pass, and elite teams have multiple rehearsed patterns to give them an early advantage\. A centre pass pattern involves two or three players making coordinated drives from their zones to create a clear lead for the first pass:/, 'After every goal the game starts again with a centre pass, and the two teams take it in turns. The pass has to be received in the centre third. In a good pattern two or three players break at different times or into different spaces, so that C always has a clear lead:'],
      [/Wing Attack \(WA\) cuts sharply across toward the transverse line; Centre \(C\) passes; WA immediately passes to Goal Attack \(GA\) who has driven into the centre third\./, 'Wing Attack (WA) waits behind the transverse line, breaks into the centre third on the whistle and receives from Centre (C). The next pass goes to Goal Attack (GA), who cuts infield in the goal third.'],
      [/The shooting circle edge is where most attacking play is created\. Key circle-edge principles to diagram:/, 'C and WA may not enter the goal circle, so the last pass usually comes from its edge. Three movements to draw:'],
      [/one high and one low; the pass to the high player opens a quick pass to the low player who has the clearest shot\./, 'one near the edge and one near the post. The pass to the first opens a short pass to the second, who has the easier shot.'],
      [/all players in their zones attempting to intercept or disrupt the first two passes\. Draw the press triggers, the recovery positions if the press fails, and the off-ball interception positions for WD, GD, and GK\./, 'the whole team in the first two passes. Draw where C, WD and GD try to win the ball and where they go if the pass gets through. GK stays in the goal third and waits for the long ball.'],
    ],
  },
  Rugby: {
    name: 'Rugby Union', file: 'rugby-union-tactics-board/index.html', matchDay: ['rugby', 'team sheet for rugby'], board: '/app?court=rugby_union',
    title: 'Rugby Tactics Board Online, Free | CourtDraw',
    about: 'Free rugby board for coaches. Drag the players, draw lineouts, backs moves and defence, and send a drawing by link. No download, no account.',
    small: 'Free online rugby tactics board', h1: 'Rugby Union Tactics Board and Play Designer',
    line: 'Draw your defence, your lineouts and your backs moves, and send them to the team by link.',
    button: 'Start Drawing Free', play: ['rugby_line_speed', 'Watch the Blitz Defence move, free'],
    under: 'Free on one pitch. No download, no account, no card.',
    formations: 'rugby_union', picture: { more: '/plays/#rugby-union', alt: 'A blitz defence drawn on a rugby pitch in CourtDraw: the ball leaves the ruck, and the whole line comes forward together.' },
    benefits: [
      ['Both teams, 1 to 15', 'Start from open play, a defensive line or a scrum. For a backs move, leave the forwards off with one tap.'],
      ['Forwards and backs see one plan', 'Send the drawing before training. It opens on any phone, without an account.'],
      ['Start from a rugby play', 'Open the off-the-top lineout, hands to the wing or draw and pass, then change it for your team.']],
    how: ['How to Draw a Rugby Play Online', [
      ['Open the pitch', 'Thirty players are on it with their numbers. Keep the ones you need and drag them into place.'],
      ['Draw the play', 'Passes are solid arrows, runs are dashed arrows. You can also open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example the rugby union pitch.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free rugby union tactics board?', "Yes. CourtDraw is free on one court of your choice, for example the rugby union pitch, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw rugby union plays online?', 'Open the rugby union pitch, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save the play or share it by link.'],
      ['Can I show only the backs?', 'Yes. Tap Players, and with one more tap only the backs or only the forwards of both teams stay on the pitch. The others come back in the same way.'],
      ['Is there a rugby league pitch too?', 'Yes, rugby league has its own pitch with 13 players a side. Free covers one court of your choice, Pro opens them all.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Rugby Plays Free',
    // What stood here was praise for the game, or a number that does not always hold.
    words: [
      [/is among the most tactically complex in team sport — lineout calls, scrum plays, kick-chase patterns, and backline moves all require detailed pre-match preparation\./, 'needs a plan that everybody knows: for the lineout, the scrum, the chase after a kick and the moves in the backs. Draw it before training, and use the time on the pitch to run it.'],
      [/The lineout is rugby union's most structured set piece and one where a tactical advantage is most achievable\. Diagram the lineout as a choreographed operation:/, 'At a lineout your team knows the call and the other team does not, so it is worth rehearsing. Three things to draw:'],
      [/number 8 or a back row peels off the maul end and attacks/, 'number 8 or a flanker takes the ball at the back, leaves the maul and attacks'],
      [/Modern rugby union attack is built around creating width and then exploiting the overlaps that the defence's rush creates:/, 'Most attacks hold defenders close to the ruck first and then use the space outside:'],
      [/full-back or wingers who catch a kick behind the gain line and counter-attack; diagram the two support runners' angles and how they create a 3v2 situation against the covering defence\./, 'the full-back or a wing catches a kick and runs it back. Draw where the other two come in support, and where the line of chasers has a gap.'],
      [/Two primary defensive systems in modern rugby union:/, 'Two ways to defend in the line:'],
    ],
  },
  'American Football': {
    file: 'american-football-tactics-board/index.html', board: '/app?court=american_football',
    title: 'Draw Football Plays Online Free: Play Diagrams | CourtDraw',
    about: 'Draw American football plays in your browser: routes, runs and blocks. Open a ready-made play or start from a formation. No download, no account.',
    small: 'Free online football play designer', h1: 'American Football Playbook and Play Designer',
    line: 'Draw routes, runs and blocks, and send the play to your team by link.',
    button: 'Start Drawing Free', play: ['amfootball_double_slants', 'Watch Double Slants move, free'],
    under: 'Free on one field. No download, no account, no card.',
    formations: 'american_football', picture: { more: '/plays/#american-football', alt: 'Double slants drawn on a football field in CourtDraw: both receivers run three steps and cut inside, and the quarterback throws to one of them.' },
    benefits: [
      ['Offense and defense lined up', 'Pick a formation. All 22 players take their places, and you drag the ones you want to move.'],
      ['Everybody knows the route', 'Send the play before practice. Your players look it up on their phone, with nothing to install.'],
      ['Start from a football play', 'Open the running back screen, the flood concept or Cover 2, then change it for your team.']],
    how: ['How to Draw a Football Play Online', [
      ['Open the field', 'Eleven against eleven are already on it. For flag football, take off the players you do not need.'],
      ['Draw the play', 'Draw the throw as a solid arrow and the routes as dashed arrows, or change a ready-made play.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example the American football field.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about $7 or $59). Cancel anytime.',
    faq: [
      ['Is there a free American football tactics board?', "Yes. CourtDraw is free on one court of your choice, for example the American football field, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw American football plays online?', 'Open the field, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show routes and runs. Then save the play or share it by link.'],
      ['Which football formations are ready to use?', 'Shotgun and I-Form against a 4-3, Trips against a nickel defense and Pistol against a 3-4, each with all 22 players.'],
      ['Can I use it for flag football?', 'Yes. Tap Players and take off the ones you do not need, for example for 5-on-5. The field keeps the lines of the 11-player game.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Football Plays Free',
    // What stood here was a claim nobody has measured, or said more than is true.
    words: [
      [/is the most diagram-intensive team sport in the world — professional teams carry hundreds of plays in their playbook\. CourtDraw gives coaches at every level a digital playbook tool where you can draw/, 'is played from a playbook: before every snap all eleven players have to know the same play. In CourtDraw you draw'],
      [/a receiver in motion before the snap can reveal man or zone coverage; diagram the motion path and the two defensive responses \(a defender following indicates man coverage; no follow indicates zone\)\./, 'a receiver in motion before the snap can show what the defense plays. A defender who follows usually means man coverage; if nobody follows, it is usually zone. Draw the path of the motion and both answers.'],
      [/Defensive coverage is the chess game within the game:/, 'Three coverages to draw, and where each of them is open:'],
      [/Vulnerable to the 4-verticals concept when four receivers flood the three deep zones\./, 'Four verticals send four receivers into three deep zones, so one of the three has two players to cover.'],
      [/each defender covers a specific receiver regardless of their route; show the leverage position for each defensive assignment\./, 'each defender has one receiver and stays with that player on every route. Show who has whom, and on which side of the receiver each defender lines up.'],
    ],
  },
  'Field Hockey': {
    file: 'field-hockey-tactics-board/index.html', matchDay: ['field-hockey', 'team sheet for field hockey'], board: '/app?court=field_hockey',
    title: 'Field Hockey Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free field hockey board for coaches. Draw penalty corners, your press and circle attacks, start from a formation, and send it by link. No account.',
    small: 'Free online field hockey tactics board', h1: 'Field Hockey Tactics Board and Formation Maker',
    line: 'Draw penalty corners, your press and your attack, and send them to your team by link.',
    button: 'Start Drawing Free', play: ['fieldhockey_penalty_corner', 'Watch the Penalty Corner move, free'],
    under: 'Free on one pitch. No download, no account, no card.',
    formations: 'field_hockey', picture: { more: '/plays/#field-hockey', alt: 'A penalty corner drawn on a hockey pitch in CourtDraw: the ball is pushed out and stopped, one player shoots and another runs in for the rebound.' },
    benefits: [
      ['Eleven a side, already in shape', 'Pick one of four formations for both teams and drag each player from there.'],
      ['A job for everybody at the corner', 'Who pushes, who stops, who shoots: your players look it up on their phone before the match.'],
      ['Start from a hockey play', 'Open the give-and-go into the circle, the switch around the back or the press, then change it for your team.']],
    how: ['How to Draw a Hockey Corner or Play Online', [
      ['Open the pitch', 'Both teams are on it. For a corner, keep the players who take part and leave the others off.'],
      ['Draw the play', 'The ball travels along solid arrows, players along dashed arrows. Or change a ready-made play.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example the field hockey pitch.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free field hockey tactics board?', "Yes. CourtDraw is free on one court of your choice, for example the field hockey pitch, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw field hockey plays online?', 'Open the field hockey pitch, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show runs. Then save the play or share it by link.'],
      ['Which field hockey formations are ready to use?', '4-3-3, 4-4-2, 3-4-3 and 3-3-3-1, each with a goalkeeper. For a 3-5-2, start from the 3-4-3 and move one forward back.'],
      ['Is there an indoor hockey court too?', 'Yes, indoor hockey has a court and a team of its own. Free covers one court of your choice, Pro opens them all.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Field Hockey Plays Free',
    // What stood here did not hold to the rules, or was a number nobody has measured.
    words: [
      [/Field hockey is a high-tempo, highly structured sport where[\s\S]*?under pressure\. CourtDraw's field hockey board gives you an accurate pitch view with the shooting circles marked so you can diagram every set piece and tactical system precisely\./, "Field hockey is fast, and much of it can be prepared: the penalty corner, the moment to press and the way into the circle. Players who have seen it drawn know where to run. CourtDraw's field hockey pitch has the circles, the 23-metre lines and the penalty spots."],
      [/The penalty corner is field hockey's most structured and rehearsed moment — [\s\S]*?Two to diagram immediately:/, 'At a penalty corner every player has a place and a job, and it all happens in a few seconds. Two ways to play it:'],
      [/the most common and most dangerous corner option; injector pushes hard to the top of the circle, [\s\S]*?blocking defensive outlets\./, 'the injector pushes the ball to the top of the circle, the stopper stops it just outside, and the flicker drags it in and flicks at goal. A flick may go high. If the first shot is a hit, it has to cross the line no higher than the backboard.'],
      [/<strong>Short corner<\/strong> — a pass variation; instead of a direct shot, the stopper passes sideways/, '<strong>Slip to the side</strong> — instead of a direct shot, the ball goes sideways'],
      [/Also diagram the defensive corner structure — five players defending at the goal line before the injection, their sprint paths to pressure the shot, and the goalkeeper's angle positioning for each shot type\./, 'Also draw your own defence: at most five players, the goalkeeper among them, wait behind the back line until the ball is pushed out. Show who runs at the shooter, who covers the slip and who stays at the post.'],
      [/The standard 3-5-2 \(three defenders, five midfielders, two forwards\) creates defensive compactness while giving the midfield freedom to both support attack and press defensively\. Diagram the 3-5-2's key spatial relationships:/, 'A 3-5-2 has three defenders, five midfielders and two forwards: many players in the middle, and a lot of running for the two on the outside. Three things to draw:'],
      [/The high press in field hockey is most effective from corner presses after a sideline deflection or when the ball is played back to the goalkeeper\. The key principles to diagram:/, 'The high press works best when the other team has little space: near the sideline in its own half, or when the ball goes back towards its goal. Three things to draw:'],
      [/back pass to goalkeeper, goalkeeper receiving, defender under pressure on the sideline/, 'a pass back, a bad first touch, a defender with the ball near the sideline'],
      [/Creating circle entries is the central challenge of field hockey attacking play\. Three common entry patterns:/, 'A goal counts only when an attacker has touched the ball inside the circle, so an attack has to get it in there first. Three ways:'],
      [/<strong>Diagonal injection<\/strong> — winger runs at the defender diagonally and injects the ball into the circle/, '<strong>Diagonal pass</strong> — the winger runs at the defender and passes diagonally into the circle'],
      [/<strong>Reverse stick switch<\/strong> — [\s\S]*?from a sharp angle\./, '<strong>Along the back line</strong> — the winger carries the ball along the back line and pulls it back towards the penalty spot. From the left this needs the reverse stick or a turn.'],
    ],
  },
  Padel: {
    file: 'padel-tactics-board/index.html', board: '/app?court=padel', slim: true,
    title: 'Padel Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free padel board for coaches. Draw the lob, the bandeja, balls off the glass and the way to the net with all four players, and send it by link.',
    small: 'Free online padel tactics board', h1: 'Padel Tactics Board and Play Designer',
    line: 'Draw the lob, the bandeja and the way to the net, and send them to your players by link.',
    button: 'Start Drawing Free', play: ['padel_lob_take_net', 'Watch this play move, free'],
    under: 'Free on one court. No download, no account, no card.',
    picture: { more: '/plays/#padel', alt: 'Lob and take the net drawn on a padel court in CourtDraw: one player lobs diagonally, the net pair turns back and both partners move forward together.' },
    benefits: [
      ['All four players, glass included', 'Move each pair together and show where the ball bounces and where it comes off the wall.'],
      ['Partners learn the same plan', 'One link for both. They open it on their phone before they step on court, without an account.'],
      ['Start from a padel play', 'Open the bandeja, the chiquita or the Australian formation, then change it for your players.']],
    how: ['How to Draw a Padel Play Online', [
      ['Open the court', 'Two against two are already on it. Drag them to the net or to the back glass.'],
      ['Draw the point', 'Use a solid arrow for each ball and a dashed arrow for each run, or change a ready-made play.'],
      ['Send it', 'Tap Share and send the link to your players, or save the play for later.']]],
    free: ['One court of your choice, for example padel.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free padel tactics board?', "Yes. CourtDraw is free on one court of your choice, for example padel, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw padel plays online?', 'Open the padel court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show the ball, dashed arrows show runs. Then save the play or share it by link.'],
      ['Can I draw a ball off the glass?', 'Yes. Draw one arrow to the glass and a second one from there. The back glass play in the library shows how it looks.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Padel Plays Free',
    // What stood here was a number nobody has measured, or a term no padel coach uses.
    words: [
      [/transforms every rally into a chess match of angles, glass rebounds, and positioning\. Most coaching mistakes happen because players don't understand the geometry — where the bandeja should land, which glass angle to exploit, when to lob and when to attack\. CourtDraw's padel board lets you diagram all of it, show real 2v2 positioning, and share plays before players step on court\./, 'makes every rally a question of angles and places: where the bandeja should land, which glass the ball will reach, when to lob and when to attack. On the padel board in CourtDraw you draw it with all four players and share it before they step on court.'],
      [/Padel coaching revolves around three tactical principles:/, 'Most padel tactics come back to three ideas:'],
      [/Every tactical concept you teach traces back to one or more of these pillars, and a visual board makes it dramatically easier for players to understand how they connect\./, 'A drawing shows your players how they belong together.'],
      [/Winning padel pairs spend the majority of each point at or near the net\. The goal is to move forward after every opportunity and force the opponents to lob or play defensively from the back glass\. [\s\S]*?a lob that lands short\./, 'The pair at the net has the better place: it can volley down, while the other pair has to defend from the back glass. So move forward together whenever you get the chance. Draw both partners at the same distance, close enough to the net to volley and far enough from it to reach a lob. Then show how they move sideways together when the ball goes wide, so that no gap opens in the middle.'],
      [/When you diagram the <strong>4-2 net squeeze<\/strong> on CourtDraw, you can show how both players press forward as the opponent plays a defensive ball, closing the available angle to just the lob or the chiquita\. Show this in two steps and press Play: first the opponents' ball, then the net pair's advance\./, 'Draw also how both players step closer when the others have to play a low or late ball, so that only the lob or the chiquita is left. Show it in two steps and press Play: first the ball of the other pair, then your way forward.'],
      [/are fundamentally tactical rather than just technical\. The bandeja is a controlled overhead hit with sidespin that lands deep in the opponent's court and bounces into the side glass; it maintains net position while neutralising a lob\. The víbora is a more aggressive version hit with more wrist snap and a sharper angle toward the side glass\./, 'are played to keep the net, not to finish the point. The bandeja is a controlled overhead with slice that lands deep and stays low after the glass. The víbora is hit faster and with more sidespin, towards the side glass, and puts the other pair under more pressure.'],
      [/Coaches often struggle to explain when to choose one over the other\. On CourtDraw you can draw the intended ball path, the anticipated glass rebound angle, and the net position the hitting player recovers to after each shot — making the decision tree concrete\./, 'Which one to play depends on the lob. Draw the path of the ball, where it comes off the glass, and the place at the net the player goes back to after the shot.'],
      [/When caught at the back glass, a team's escape route is almost always the <strong>deep central lob<\/strong>\. The key is not just the shot itself but what both players do immediately after: they must sprint forward together as a unit and attempt to regain net position before the opponents can put away the smash\. [\s\S]*?rarely fills\./, 'From the back glass the usual way out is a <strong>high, deep lob</strong>. What both players do after it matters as much as the shot: when the net pair has to turn and run back, both go forward together and take the net. Draw both paths, the place where the lob should land and where the two stop.'],
      [/The <strong>lob-to-net recovery triangle<\/strong>[\s\S]*?short reply\./, 'Show the other case too: if the lob is <strong>too short</strong>, nobody goes forward. Both stay back and get ready for the smash and for the ball that comes off the glass.'],
      [/The <strong>diagonal cross<\/strong> — [\s\S]*?in match conditions\./, 'A <strong>cross-court ball</strong> that bounces near the side wall and then touches the glass is hard to take: the other player has to hit it early or wait for it to come off the wall. Draw the bounce, the way off the glass, and how your pair moves in behind the ball.'],
      [/Wall rebounding is also central to defence: [\s\S]*?in training\./, 'In defence the back glass gives you time. Let a deep ball bounce and come off the glass, and play it when it is in front of you. Draw the place where the player waits, with enough room behind the ball.'],
      [/The key tactical question is: where does the serving pair position themselves after the serve to maximise net pressure\? [\s\S]*?with the chiquita\./, 'It is hit below the waist after a bounce, and its main use is to let the server join the partner at the net. Draw the path of the server, where the partner at the net stands, and who takes a return through the middle.'],
    ],
  },
  Tennis: {
    file: 'tennis-tactics-board/index.html', board: '/app?court=tennis_singles', slim: true,
    title: 'Tennis Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free tennis board for singles and doubles. Draw serve patterns, rallies and net play, open a ready-made play, and send it by link. No account.',
    small: 'Free online tennis tactics board', h1: 'Tennis Tactics Board for Singles and Doubles',
    line: 'Draw serve patterns, rallies and net play, and send them to your players by link.',
    button: 'Start Drawing Free', play: ['tennis_serve_wide', 'Watch this play move, free'],
    under: 'Free on one court. No download, no account, no card.',
    picture: { more: '/plays/#tennis', alt: 'A wide serve drawn on a singles court in CourtDraw: the returner is pulled off the court, and the server plays the next ball into the open side.' },
    benefits: [
      ['A singles court and a doubles court', 'The players are on it already. Drag them, and draw the ball and the footwork.'],
      ['The pattern stays after the lesson', 'Send the drawing by link. Your player looks at it again before the match, with nothing to install.'],
      ['Start from a tennis play', 'Open serve and volley, the inside-out forehand or the I-formation, then change it for your player.']],
    how: ['How to Draw a Tennis Pattern Online', [
      ['Open the court', 'Choose singles or doubles and drag the players to where the point begins.'],
      ['Draw the point', 'A solid arrow for each shot, a dashed arrow for each run. Or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your player, or save the play for later.']]],
    free: ['One court of your choice, for example tennis singles.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free tennis tactics board?', "Yes. CourtDraw is free on one court of your choice, for example tennis singles, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw tennis plays online?', 'Open the singles or the doubles court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show the ball, dashed arrows show runs. Then save the play or share it by link.'],
      ['Is there a doubles court?', 'Yes, with four players on it. Singles and doubles are two courts: Free covers one of your choice, Pro opens them all.'],
      ['Can I use it for group lessons with children?', 'Yes. Tap Players to add as many as you need, and draw who feeds, who hits and where everybody runs next.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Tennis Plays Free',
    // What stood here was not right on a tennis court, or a claim nobody has measured.
    words: [
      [/<p>Tennis coaching is pattern-based — but whiteboards erase[\s\S]*?<\/p>/, '<p>Tennis coaching is pattern-based, and a pattern is easier to see than to hear. Draw the serve, the rally and the way to the net on a singles or a doubles court, and send it to your player before the match or the next lesson.</p>'],
      [/Modern tennis is won by recognising patterns and executing the right response under pressure\. A player who understands/, 'Good players know the next ball before they hit this one. Take'],
      [/hitting a wide serve in the deuce court and following it up with an inside-out forehand to the open court — will consistently wrong-foot opponents who are trained only to react\. Diagramming that pattern on an accurate court helps the player visualise both the geometry and the footwork required\./, 'a wide serve on the deuce side, and then a forehand into the side the returner has left. Drawn on a court, the player sees why it works: where the other one has to run, and where to stand for the second ball.'],
      [/CourtDraw's tennis board covers everything a coach needs:/, 'What you can draw:'],
      [/In singles, court geometry is everything\. The <strong>geometric centre of the baseline<\/strong>[\s\S]*?verbal instruction alone\./, 'In singles the right place to wait is <strong>not always the middle of the baseline</strong>. It is the middle of all the balls the other player can hit from there. After a cross-court ball that place is a little to your own side of the centre mark. After a ball down the line it is on the other side, so you have further to run. Draw both, and your player sees why cross-court is the safer choice.'],
      [/running around a backhand to hit a forehand cross-court, then closing to the net or staying back depending on the reply\./, 'the player runs around the backhand and hits the forehand diagonally into the other backhand corner (with two right-handers). Show where the next ball goes if the reply is short.'],
      [/<strong>Serve wide \+ crosscourt forehand<\/strong> — the deuce-side combination that opens the court\./, '<strong>Serve wide, then the open court</strong> — the serve pulls the returner off the court, and the next ball goes to the other side.'],
      [/Doubles introduces three-dimensional positioning that many players never fully grasp\. The/, 'In doubles every step of one player changes the job of the partner. The'],
      [/can be complex to explain verbally\. On CourtDraw's doubles court you can show all four players simultaneously, draw the net player's poach path, and illustrate the server's recovery angle after the serve\./, 'is easier to show than to tell. On the <a href="/app?court=tennis_doubles">doubles court</a> you see all four players: draw the way of the net player, and where the server goes to cover the other side.'],
      [/both players start on the same side of the centre mark, with the net player crouching; the server signals which direction the net player will poach\./, 'the server stands near the centre mark and the net player crouches at the centre line in front. Before the point the two agree which side the net player takes; the server covers the other one.'],
      [/server and net player on the same side to neutralise a strong cross-court return\./, 'server and net player start on the same side, so that the cross-court return goes to the net player. The server runs to the empty side after the serve.'],
      [/which return patterns make a poach high-percentage, and how the serving partner covers the open court\./, 'which returns are worth a poach, and how the server covers the side that is left open.'],
      [/positioning and recovery when the opponents attack with a lob\./, 'who runs back, who changes sides, and where both stand afterwards.'],
      [/With Pro, CourtDraw's phase system lets you build a play step by step — serve landing, ball path, player movement, volley target — and then present each step sequentially on the board\. This is especially effective for teaching net approaches, where the timing of the split-step relative to the opponent's contact point is the hardest concept to convey in static diagrams\./, 'With Pro you build your own play in up to 5 steps: the serve, the return, the run, the volley. Then you press Play and it moves. That helps most with the approach to the net, where your player has to see that the split-step comes at the moment the other player hits.'],
    ],
  },
  Pickleball: {
    file: 'pickleball-tactics-board/index.html', board: '/app?court=pickleball', slim: true,
    title: 'Pickleball Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free pickleball board for coaches. Draw the third-shot drop, stacking, dinks and the Erne with all four players, and send it by link. No account.',
    small: 'Free online pickleball tactics board', h1: 'Pickleball Tactics Board and Play Designer',
    line: 'Draw the third shot, stacking and the kitchen line, and send the play to your players by link.',
    button: 'Start Drawing Free', play: ['pickleball_third_shot_drop', 'Watch the Third Shot Drop move, free'],
    under: 'Free on one court. No download, no account, no card.',
    picture: { more: '/plays/#pickleball', alt: 'A third-shot drop drawn in CourtDraw: the ball lands softly in the kitchen, and both partners move up to the kitchen line.' },
    benefits: [
      ['Everybody sees where to stand', 'All four players are on the court already, and the kitchen is marked. Drag them and draw the ball.'],
      ['Explain it once, before you play', 'Send the drawing by link. It opens in the browser on a phone, with nothing to install.'],
      ['Start from a pickleball play', 'Open stacking, the cross-court dink drill or the Erne, then change it for your group.']],
    how: ['How to Draw a Pickleball Play Online', [
      ['Open the court', 'The four players are already on it. Drag them to where the rally is.'],
      ['Draw the ball and the way', 'A solid arrow for each shot, a dashed arrow for each run. Or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your players, or save the play for later.']]],
    free: ['One court of your choice, for example pickleball.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about $7 or $59). Cancel anytime.',
    faq: [
      ['Is there a free pickleball tactics board?', "Yes. CourtDraw is free on one court of your choice, for example pickleball, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw pickleball plays online?', 'Open the pickleball court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show the ball, dashed arrows show runs. Then save the play or share it by link.'],
      ['Can I show stacking on the board?', 'Yes. Put both partners on the same side and draw where each one slides after the serve. Stacking on the serve is also in the library, and it moves step by step for free.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Pickleball Plays Free',
    // What stood here did not hold to the rules, or was a claim nobody has measured.
    words: [
      [/Now you can diagram the entire third-shot sequence, explain stacking geometry, and show exactly why the kitchen line wins rallies — all before practice starts\. CourtDraw's pickleball board gives you an accurate court with the non-volley zone highlighted so your players see, not just hear, every tactical principle you teach\./, 'On a board you can show it: where the third shot should land, how partners stack, and why everybody wants to be at the kitchen line. The court in CourtDraw has the non-volley zone marked, so your players see what you mean before practice starts.'],
      [/<p>In pickleball, almost every tactical decision[\s\S]*?(?=<h2>Third-Shot)/, `<p>Most tactics in pickleball have to do with the <strong>non-volley zone — the kitchen</strong>. Nobody may volley while standing in it or on its line, so the best place is right behind that line: from there you can take the ball early and hit down on anything high. Third-shot drops, dinks and resets all serve the same purpose. They bring your pair to the line, or keep the other pair from attacking.</p>
<p>The serving team starts with a disadvantage. The serve and the return both have to bounce, so the servers wait at the baseline while the returner already runs forward to a partner at the kitchen line. Draw that picture first: two players up, two players back. Then draw a soft third shot into the kitchen, and both servers moving up behind it.</p>
`],
      [/<p>The <strong>third shot<\/strong>[\s\S]*?<ul>/, `<p>The <strong>third shot</strong> is the serving team's first ball after the return. The other pair is usually at the kitchen line by then, so a high or short ball gets attacked. Coaches teach three answers:</p>
<ul>`],
      [/(<li><strong>Third-shot drop<\/strong>)[^<]*/, '$1 — a soft ball that is highest on your own side of the net and falls into the kitchen. The other pair has to hit it up, and you get time to move forward.'],
      [/(<li><strong>Third-shot drive<\/strong>)[^<]*/, '$1 — a hard, low ball, best after a short return. Often the next ball is then the drop.'],
      [/(<li><strong>Lob<\/strong>)[^<]*/, '$1 — over the heads of a pair that leans in at the line. It has to be deep: a short lob is an easy overhead.'],
      [/<p>On CourtDraw, draw arrows showing the intended arc[\s\S]*?<\/p>/, '<p>Draw each of them on the same court: the ball, the place where it lands, and how far your pair can move up before the next ball comes. After a good drop both go to the line. After a high one both stay back.</p>'],
      [/<p>Once both teams are at the kitchen line[\s\S]*?(?=<h2>Stacking)/, `<p>With all four players at the kitchen line, the <strong>dink rally</strong> begins. A dink is a soft ball that lands in the other kitchen, too low to be hit down. You seldom win the point with the dink itself. You use it to <strong>set up an attack</strong>: move the other pair from side to side until one ball comes up too high.</p>
<p>Draw it as a pattern. Two dinks go cross-court, where the net is lower in the middle and the way is longer, and the pair on the other side moves over. The third one goes between the two players. Show who takes the ball in the middle, and how the partner moves along, so that no gap opens.</p>
`],
      [/<p>Stacking is a positioning strategy[\s\S]*?<\/p>/, '<p>When partners stack, both start on the same side of the court and slide to their places after the serve or the return. So each one plays on the side that suits them best, for example with both forehands in the middle. The score still decides who serves, who receives and from which side: stacking does not change that. Draw the places before the serve, the way each player slides, and the moment when one side is still empty. Our play <a href="/plays/pickleball/stacking/">Stacking</a> shows it step by step.</p>'],
      [/<p>Knowing when to speed up a dink rally[\s\S]*?<\/p>/, '<p>A speed-up is a sudden fast ball out of a dink rally. It works with a ball that sits up, above the net. With a low ball you have to hit up, and the answer comes back down at you. A good target is the body, at the hip or the shoulder on the paddle side, because there the other player has little room to swing. Draw the ball and the two places it is likely to come back to, and get the paddle up: the next ball is fast too. If your pair is the one under attack, draw the other answer as well: a soft <strong>reset</strong> into the kitchen, and the rally starts again.</p>'],
    ],
  },
  Badminton: {
    file: 'badminton-tactics-board/index.html', board: '/app?court=badminton_singles', slim: true,
    title: 'Badminton Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free badminton board for singles and doubles. Draw the four corners, smashes, attack and defence in doubles, and send it by link. No account.',
    small: 'Free online badminton tactics board', h1: 'Badminton Tactics Board for Singles and Doubles',
    line: 'Draw the shuttle and the footwork, and send it to your players by link.',
    button: 'Start Drawing Free', play: ['badminton_clear_drop', 'Watch this play move, free'],
    under: 'Free on one court. No download, no account, no card.',
    picture: { more: '/plays/#badminton', alt: 'Clear and drop drawn on a badminton singles court in CourtDraw: a deep clear sends the opponent back, and the drop goes to the opposite front corner.' },
    benefits: [
      ['A singles court and a doubles court', 'The players are on it already. Drag them, and draw the shuttle and the footwork.'],
      ['Stop the rally and look at it', 'Show where the shuttle goes, who moves, and where both stand for the next stroke.'],
      ['Start from a badminton play', 'Open smash and follow in, or attack and defence in doubles, then change it for your players.']],
    how: ['How to Draw a Badminton Tactic Online', [
      ['Open the court', 'Choose singles or doubles and drag the players to where the rally is.'],
      ['Draw the rally', 'A solid arrow for each stroke, a dashed arrow for each run. Or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your players, or save the play for later.']]],
    free: ['One court of your choice, for example badminton singles.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about £5 or £45). Cancel anytime.',
    faq: [
      ['Is there a free badminton tactics board?', "Yes. CourtDraw is free on one court of your choice, for example badminton singles, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw badminton plays online?', 'Open the singles or the doubles court, drag the players into place and draw arrows with your finger or mouse. Solid arrows show the shuttle, dashed arrows show runs. Then save the play or share it by link.'],
      ['Is there a doubles court?', 'Yes, with four players on it, for doubles and mixed. Singles and doubles are two courts: Free covers one of your choice, Pro opens them all.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Badminton Plays Free',
    // What stood here was not right on a badminton court, or a claim nobody has measured.
    words: [
      [/Badminton's explosive speed means tactical patterns get lost in the blur of a rally\. CourtDraw lets you freeze the action — show where the smash should land, where both players need to position after it, and why the net-kill trigger matters — so players build pattern recognition before they step on court\. Separate singles and doubles courts let you cover both formats without confusion\./, 'Badminton is fast, and a tactic is hard to see in the middle of a rally. On a board you can stop it: show where the smash should land, where everybody stands after it, and which reply you wait for. Singles and doubles have a court each.'],
      [/<p>Singles badminton is fundamentally[\s\S]*?<\/p>/, '<p>In singles you move the other player around the <strong>four corners</strong> of the court until a short or late shuttle comes back. The longest way is the diagonal, from one back corner to the opposite front corner. But the diagonal is not always the right stroke: the shuttle is also longer on its way, and the other player has more time. So teach both, the diagonal and the straight one, and draw how far each player has to run.</p>'],
      [/<p>Key singles patterns to diagram:<\/p>/, '<p>What you can draw:</p>'],
      [/(<li><strong>Net lift to rear court<\/strong>)[^<]*/, '$1 — under pressure at the net, lift high and deep to a back corner. The height gives you the time to get back to the middle.'],
      [/(<li><strong>Smash to body<\/strong>)[^<]*/, '$1 — a smash at the hip on the racket side leaves little room to swing. Draw where the block will probably land, and your way to it.'],
      [/(<li><strong>Deceptive drop shot<\/strong>)[^<]*/, '$1 — the same swing as for a clear, slowed down only at the end. Draw both strokes from the same place: the other player has to wait for the shuttle before running.'],
      [/<li><strong>T-position recovery<\/strong>[^<]*<\/li>/, '<li><strong>Base position</strong> — where you wait for the next stroke: near the middle of the court, and a little towards the side from which the straight reply will come. Show the small split-step just as the other player hits.</li>'],
      [/<p>In doubles, the most important tactical concept[\s\S]*?(?=<h2>Serve and Return)/, `<p>A doubles pair changes between two shapes all the time. In <strong>attack</strong> the partners stand front and back, in <strong>defence</strong> side by side. Changing from one to the other is called <strong>rotation</strong>, and it is much easier to follow in a drawing than in a rally.</p>
<p>Draw the two shapes, and what makes the pair change:</p>
<ul>
<li><strong>Attack formation</strong> — when the other pair has to lift. One player smashes from the back, the partner waits around the short service line for the weak reply.</li>
<li><strong>Defence formation</strong> — when your own pair has lifted or cleared. Both partners go side by side, and each covers half of the court against the smash.</li>
<li><strong>Rotation trigger</strong> — look at your own stroke. If the shuttle goes up, go side by side. If it goes down, go front and back.</li>
</ul>
<p>Two plays in the library show it: <a href="/plays/badminton/front-and-back-attack/">the front-and-back attack</a> and <a href="/plays/badminton/side-by-side-defence/">side-by-side defence</a>.</p>
`],
      [/<p>In doubles, the <strong>low serve to the T<\/strong>[\s\S]*?(?=<h2>Mixed Doubles)/, `<p>In doubles most serves are low: just over the net and close to the short service line. A serve near the <strong>T</strong>, where that line meets the centre line, leaves the receiver the smallest angle. Draw the server close to the front, the partner behind in the middle, and who takes what: the server follows the serve to the net, the partner takes everything that goes over the server.</p>
<p>If the receiver leans forward and rushes the low serve, use the <strong>flick serve</strong>: the same start, and then a quick push high over the receiver. In doubles it has to land in front of the inner back line, the long service line for doubles. Draw where it lands, and how your pair goes side by side afterwards, because a smash may follow.</p>
`],
      [/<p>In mixed doubles, convention places[\s\S]*?<\/p>/, '<p>In mixed doubles the woman usually plays at the front and the man at the back when the pair attacks. Good pairs change that when the rally asks for it. Draw which shuttles belong to whom: the front player takes the net and the flat ones in the middle, the back player the lifts. Then draw the awkward case, when the other pair lifts over the front player or your pair has to defend, and decide who goes where.</p>'],
    ],
  },
  Lacrosse: {
    defence: 'Defense', file: 'lacrosse-tactics-board/index.html', board: '/app?court=lacrosse', matchDay: ['lacrosse', 'lineup sheet for lacrosse'],
    title: 'Lacrosse Tactics Board — Draw & Share Plays | CourtDraw',
    about: 'Free lacrosse board for coaches. Draw the 2-3-1, fast breaks, slides, clears and man-up plays on the full field, and send them by link. No account.',
    small: 'Free online lacrosse tactics board', h1: 'Lacrosse Tactics Board and Play Designer',
    line: 'Draw your offense, slides and clears, and send the play to your team by link.',
    button: 'Start Drawing Free', play: ['lacrosse_give_and_go', 'Watch the Give and Go move, free'],
    under: 'Free on one court. No download, no account, no card.',
    picture: { more: '/plays/#lacrosse', alt: 'A give and go drawn on a lacrosse field in CourtDraw: the midfielder passes to the wing, cuts past the defender and gets the ball back for the shot.' },
    benefits: [
      ['Your team sees the play before practice', 'Send a link. It opens in the browser on their phone, with nothing to install.'],
      ['Start from a play, not an empty field', 'Open the 4-on-3 fast break, the slide or the goalie clear, then change it for your team.'],
      ['Both teams are on the field already', 'Ten players a side, each with a short label. Drag them and draw.']],
    how: ['How to Draw a Lacrosse Play Online', [
      ['Open the field', 'Attack, midfield, defense and goalies are already on it. Drag them where you want them.'],
      ['Draw the play', 'A solid arrow for each pass, a dashed arrow for each cut. Or open a ready-made play and change it.'],
      ['Send it', 'Tap Share and send the link to your team, or save the play for later.']]],
    free: ['One court of your choice, for example lacrosse.', ...FREE], pro: PRO,
    price: 'Try Pro free for 7 days with a card, then €6 a month or €49 a year (about $7 or $59). Cancel anytime.',
    faq: [
      ['Is there a free lacrosse tactics board?', "Yes. CourtDraw is free on one court of your choice, for example lacrosse, with 3 saved plays, 1 training session, one play of your own that moves, and sharing by link. You don't need an account or a card to start."],
      ['How do I draw lacrosse plays online?', 'Open the lacrosse field, drag the players into place and draw arrows with your finger or mouse. Solid arrows show passes, dashed arrows show cuts. Then save the play or share it by link.'],
      ['Can I use it for man-up and man-down?', 'Yes. Tap Players to take a defender off the field, and draw the set with six against five. The player comes back with one more tap.'],
      ['Can my players open a play without the app?', 'Yes. They tap your link and see the play in their browser, without an account.'],
      ['Does it work on iPad and offline?', OFFLINE]],
    last: 'Start Drawing Lacrosse Plays Free',
    // What stood here did not fit the game, or was a claim nobody has measured.
    words: [
      [/Lacrosse combines the field structure of football with the individual skill of hockey — fast breaks, man-up offenses, and clearing plays all require precise spatial understanding that verbal coaching can't easily convey\. CourtDraw's lacrosse board gives coaches an accurate field view for designing attack patterns, mapping defensive rotations, and diagramming the set plays that turn possession into goals\./, 'Lacrosse moves fast, and most of a play happens away from the ball. In a drawing your players see all of it: who cuts, who slides, and where the next pass goes. What follows is for the field game with ten players a side.'],
      [/<p>The 2-3-1 is the standard lacrosse offensive formation[\s\S]*?(?=<h2>Pick-and-Roll)/, `<p>The 2-3-1 is one of the usual sets for the six players on offense. Counted from the top, two midfielders stand high, three players stand in a line across the crease and one attackman is behind the goal. Draw the set first, and then what keeps it open:</p>
<ul>
<li>The player behind the goal can pass or drive around either side. Draw both ways, and the defender who has to choose.</li>
<li>The two players on the wings stay wide, so that a slide to the crease has a long way.</li>
<li>The player in the middle moves with the ball, always outside the crease, and shows the stick where a pass can reach it.</li>
</ul>
`],
      [/The key difference is that the pick is legal only if the picker is stationary at the point of contact\. Diagram the three types of picks commonly used:/, 'As there, the player who sets the pick has to stand still when the defender runs into it. Three picks to draw:'],
      [/the ball carrier dodges off the screen; the picker rolls to the crease for a pass\./, 'the ball carrier dodges past it, and the picker rolls toward the goal for a pass.'],
      [/diagram the screener's roll and the receiver's cut\./, 'draw the cut, and then the way the screener opens up.'],
      [/<p>Lacrosse fast breaks are among[\s\S]*?<\/ul>/, `<p>A fast break starts with a save, a ground ball or a won face-off. For a few seconds the offense has one player more, so everybody has to know the first pass. Draw a 3-on-2 first, and then the 4-on-3:</p>
<ul>
<li>The ball carrier runs at the goal until a defender has to step out. Then the ball goes to the player that defender has left.</li>
<li>If nobody steps out, the ball carrier keeps going and shoots from outside the crease.</li>
<li>Draw both endings from the same start. Our play <a href="/plays/lacrosse/4-on-3-fast-break/">4-on-3 Fast Break</a> shows the pass across the top and the feed, step by step.</li>
</ul>`],
      [/<p>Clearing — moving the ball[\s\S]*?<\/p>/, '<p>Clearing means bringing the ball out of your own half after a save or a turnover. The goalie may hold it in the crease for only a few seconds, so the defenders run wide at once and give two targets. Draw where each of them goes, which midfielder comes back to the ball, and who stays behind: with too many players over the centerline you are offside. Then draw a second way out for the day the first one is covered. The <a href="/plays/lacrosse/goalie-clear/">goalie clear up the side</a> is a good start.</p>'],
      [/<p>Like ice hockey, lacrosse's man-up situations[\s\S]*?<\/p>/, '<p>When the other team has a player in the penalty box, your six on offense play against five. The set is often a 3-3, with three players high and three low, or the 1-4-1. Draw how the ball goes around faster than five defenders can shift, which of them has two players to watch, and the skip pass to the far side when everybody has moved toward the ball. Turn the drawing around for your man-down: five defenders who stay close together in front of the goal.</p>'],
    ],
  },
};

const STYLE = `    /* first screen, benefits and plans: scripts/ad-pages.mjs */
    .ad-hero { padding: 28px 0 48px; text-align: center; }
    .ad-hero .small { color: #93c5fd; font-size: 0.85rem; font-weight: 700; margin-bottom: 8px; }
    .ad-hero h1 { font-size: clamp(1.75rem, 4.4vw, 3rem); line-height: 1.12; margin-bottom: 12px; }
    .ad-hero .line { color: #cbd5e1; font-size: 1.05rem; line-height: 1.5; max-width: 520px; margin: 0 auto 18px; text-wrap: balance; }
    .ad-hero .btn-primary, .sp-cta .btn-primary { min-height: 52px; padding: 13px 28px; }
    .ad-hero .play { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; margin-top: 8px; padding: 6px 10px; font-size: 0.9rem; text-align: center; text-wrap: balance; border: 1px solid #60a5fa; border-radius: 10px; color: #bfdbfe; font-weight: 700; }
    .ad-hero .play:hover { background: rgba(96,165,250,0.14); }
    .ad-hero .under { margin-top: 10px; color: var(--muted); font-size: 0.85rem; text-wrap: balance; }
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
      .breadcrumb, .ad-hero .small { display: none; }   /* on the screen only, they stay in the page */
      .ad-hero { padding-top: 14px; }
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
// With `open` it is a link as well: a tap opens the same play on the board and lets it run.
export const movingDevice = (top, { alt, more, wide, open }) => `<div class="picture">
      ${open ? `<a class="device" href="${open.href}" aria-label="Tap to open ${open.name} on the board and watch it move" aria-describedby="hero-alt">` : `<div class="device" role="img" aria-label="${alt}">`}
      ${top.upright('up', 'class="upright" aria-hidden="true"')}
      ${top.flat('wide', 'class="wide" aria-hidden="true"', wide)}
      ${open ? `<span class="tap" aria-hidden="true">Tap to open</span><span id="hero-alt" hidden>${alt}</span>\n      </a>` : '</div>'}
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

// The plays as tiles: upright, and only the part of the court where they happen. First the
// ones that move for everybody, then attack, set pieces and defence. A new play finds
// its group by itself. The pages our ads lead to keep the large pictures.
const TILES = sport => !AD[sport].plays && sport !== 'American Football';
const groupsOf = (ad, plays) => {
  const pageOf = p => PLAY_PAGES.find(x => x.id === p.id), free = plays.filter(p => FREE_MOVES.includes(p.id)), groups = new Map([['Attack', []], [ad.setPiece || 'Set Pieces', []], [ad.defence || 'Defence', []], ['Rotations', []]]);
  const names = [...groups.keys()], at = p => (pageOf(p)?.rotation ? 3 : { 'Set Piece': 1, Defense: 2 }[p.category] ?? 0);
  for (const p of plays) if (!free.includes(p)) groups.get(names[at(p)]).push(p);
  const rest = [...groups].filter(([, l]) => l.length);
  return [['Free to Watch', free], ...(rest.length > 1 ? rest : rest.map(([, l]) => ['More Plays', l]))].filter(([, l]) => l.length);
};
// A rotation moves on its own page, not in the app: there "Watch it move" leads to it.
const tile = (ad, p, no, esc, uprightSvg) => {
  const page = PLAY_PAGES.find(x => x.id === p.id), size = page.beats ? looksOf(p, movesOf(page, p)).upright : undefined, open = `/app?play=${p.id}`, steps = addressOf(page);
  const svg = own(uprightSvg(p, { title: `${p.name}, ${p.sport}`, show: ad.half?.[p.id] || page.upright || page.show, size }), `p${no}`);
  return `          <div class="play-card">
            <a href="${open}" class="play-card-board" tabindex="-1" aria-hidden="true" style="${svg.match(/background:[^;"]*/)[0]}">${svg}</a>
            <div class="play-card-name"><a href="${steps}" style="color:inherit;text-decoration:none;">${heading(p.name)}</a>${FREE_MOVES.includes(p.id) ? ' <b class="moves-free">Moves free</b>' : ''}</div>
            <p class="play-card-desc">${esc(ad.short?.[p.id] || p.description)}</p>${FREE_MOVES.includes(p.id) ? `
            <a href="${page.rotation ? steps : `${open}&amp;watch=1`}" class="play-load-btn" aria-label="Watch it move: ${esc(p.name)}">Watch it move&nbsp;→</a>` : ''}
            <a href="${open}" class="play-load-btn" aria-label="Open on the board: ${esc(p.name)}">Open on the board&nbsp;→</a>${page.rotation && FREE_MOVES.includes(p.id) ? '' : `
            <a href="${steps}" class="play-load-btn" aria-label="Read the steps: ${esc(p.name)}">Read the steps&nbsp;→</a>`}
          </div>`;
};
const tiles = (list, ad, plays, esc, uprightSvg) => {
  let no = 0; const box = svg => svg.match(/viewBox="([^"]*)"/)[1].split(' ').map(Number);
  const all = groupsOf(ad, plays).map(([name, l]) => {
    const cards = l.map(p => tile(ad, p, ++no, esc, uprightSvg)), high = Math.max(...cards.map(c => { const [, , w, h] = box(c); return h / w; }));   // the same height in one group
    return `        <div class="play-group${l.length > 2 ? ' many' : ''}${l.length === 5 ? ' of-five' : ''}" style="--high:${high.toFixed(3)}">\n          <h3>${name}</h3>\n          <div class="play-tiles">\n${cards.join('\n')}\n          </div>\n        </div>`;
  });
  return list.replace(/<div class="plays-grid(?: five)?">[\s\S]*?\n {6}<\/div>/, () => `<div class="play-groups">\n${all.join('\n')}\n      </div>`);
};
const TILE_STYLE = `    .play-groups { display: grid; gap: 28px 32px; }
    .play-group h3 { margin-bottom: 12px; font-size: 1.1rem; font-weight: 800; }
    .play-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .play-tiles .play-card { padding: 12px; overflow-wrap: break-word; }
    .play-tiles .play-card-board { aspect-ratio: 1 / var(--high); max-height: 340px; width: auto; margin: -12px -12px 12px; }
    .play-tiles .play-card-board svg { display: block; }
    .play-tiles .play-card-name { margin-bottom: 6px; line-height: 1.3; }
    .play-tiles .play-card-desc { margin-bottom: 4px; font-size: 0.85rem; line-height: 1.45; }
    .play-tiles .play-load-btn { display: block; padding: 12px 0; font-size: 0.8rem; line-height: 20px; }
    @media (max-width: 359px) { .play-tiles { gap: 8px; } .play-tiles .play-card { padding: 12px 8px; } .play-tiles .play-card-board { margin: -12px -8px 12px; } .play-tiles .play-load-btn { font-size: 0.75rem; } }
    .play-tiles .play-load-btn + .play-load-btn { margin-top: -4px; }
    .moves-free { display: inline-block; padding: 0 8px; border-radius: 10px; background: #14532d; color: #dcfce7; font-size: 0.75rem; line-height: 20px; white-space: nowrap; }
    @media (min-width: 900px) {
      .play-groups { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-flow: dense; }
      .play-tiles .play-card-board { aspect-ratio: auto; height: 290px; }
      .play-group.many { grid-column: 1 / -1; }
      .play-group.many .play-tiles { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .play-group.of-five .play-tiles { grid-template-columns: repeat(6, minmax(0, 1fr)); } .of-five .play-card { grid-column: span 2; } .of-five .play-card:nth-child(4) { grid-column: 2 / span 2; }   /* three and two, the two in the middle */
      .play-tiles { gap: 16px; }
    }
`;
// The picture is a link, and on a phone the play stands as high as possible.
const OPEN_STYLE = `    a.device { display: block; position: relative; color: inherit; text-decoration: none; }
    a.device:hover, a.device:focus-visible { border-color: #60a5fa; }
    .device .tap { position: absolute; right: 16px; top: -13px; padding: 0 12px; border: 1px solid #60a5fa; border-radius: 12px; background: #1e3a8a; color: #fff; font-size: 0.8rem; font-weight: 700; line-height: 22px; white-space: nowrap; }
    @media (max-width: 680px) { .breadcrumb, .ad-hero .small { display: none; } .ad-hero a.device { margin-top: 20px; } }   /* on the screen only, they stay in the page */
`;
const SHAPE_STYLE = `    .shapes { display: flex; justify-content: center; gap: 6px; margin-top: 12px; }
    .shapes a { flex: 0 1 auto; min-width: 44px; padding: 11px 8px; border: 1px solid #3b82f6; border-radius: 10px; color: #dbeafe; font-size: 0.9rem; font-weight: 700; line-height: 20px; text-align: center; text-decoration: none; white-space: nowrap; }
    .shapes a:hover, .shapes a:focus-visible { background: #1e3a8a; }
    @media (min-width: 1000px) { .shapes { justify-content: flex-start; } }
`;
// The six places of a volleyball team: the net above, the attack line between the rows.
const PLACES_STYLE = `    .places { width: 100%; max-width: 420px; margin: 4px 0 20px; border-collapse: collapse; background: #57392f; color: #fff; }
    .places tr:first-child { border-top: 4px solid #fff; border-bottom: 2px dashed rgba(255,255,255,0.7); height: 62px; }
    .places tr:last-child { border-bottom: 2px solid #fff; height: 96px; }
    .places th { width: 34%; padding: 8px 10px; background: var(--bg3); font-size: 0.85rem; line-height: 1.35; text-align: left; }
    .places td { width: 22%; font-size: 1.5rem; font-weight: 800; text-align: center; }
`;

export async function adPage(root, sport, page, plays, playList, { esc, uprightSvg }) {
  const ad = AD[sport], require = createRequire(path.join(root, 'x.js'));
  const { fill } = require('./scripts/court-count.js'), { getFormations } = await import(pathToFileURL(path.join(root, 'src/sports-config.js')));
  const put = (text, re, to) => { if (!re.test(text)) throw new Error(`${ad.file}: ${re} is not there`); return text.replace(re, typeof to === 'function' ? to : () => to); };
  const link = `<a href="${ad.board}" class="btn btn-primary btn-lg">${ad.button}</a>`;
  const { picture: pic } = ad, top = movingPicture(plays, ad.play[0], esc);
  // A play close to the goal is wider than it is high, also on an upright phone.
  const [, , across, high] = top.upright('', '').match(/viewBox="([^"]*)"/)[1].split(' ').map(Number), shape = across / high;
  const broad = shape > 1.1 ? `    .device .upright { height: min(420px, 74vw, calc((100vw - 70px) / ${shape.toFixed(3)})); }\n    @media (min-width: 1000px) { .device .wide { height: 420px; } }\n` : '';
  // A long, slim court (`slim`) gets more height on a phone, and leaves room for the heading beside it on a computer.
  const flat = top.flat('', '', pic.wide).match(/viewBox="([^"]*)"/)[1].split(' ').map(Number), long = flat[2] / flat[3];
  const slim = ad.slim ? `    @media (max-width: 680px) { .device .upright { height: min(420px, 92vw); } }\n    @media (min-width: 1000px) { .device .wide { height: ${Math.round(540 / long)}px; } }\n` : '';
  // The line about the free court stands right under the button, also on a phone.
  // The link to the other plays stands in the middle under the picture, "Play again" below it. The pages
  // the ads lead to (`ads`) keep both on one line, and the line about the court under the picture.
  const middle = ad.ads ? '' : `    .ad-hero .under { order: 0; margin-top: 6px; }\n    @media (max-width: 680px) { .ad-hero { padding-top: 14px; } .ad-hero h1 { margin-bottom: 8px; } .ad-hero .line { margin-bottom: 12px; } .ad-hero .device { margin-top: 10px; } }   /* the play stays as high as it was */\n    .says .under-play { flex-direction: column; justify-content: center; }\n    @media (min-width: 1000px) { .ad-hero .container > :first-child { margin-bottom: 151px; } }\n`;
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
  // What we wrote ourselves stands here, and not only in the page: the first lines, and the section about the court.
  coaching = coaching.replace(/<!-- the court -->[\s\S]*?<!-- \/the court -->\n?|\s*<!-- planner -->[\s\S]*?<!-- \/planner -->/g, '').trim();
  if (ad.opening) coaching = coaching.replace(/^[\s\S]*?(?=<h2>)/, () => `${ad.opening}\n`);
  if (ad.court) { const [before, html] = ad.court, part = `<!-- the court -->\n${html}\n<!-- /the court -->`; coaching = before ? put(coaching, new RegExp(`(?=<h2>${before}</h2>)`), `${part}\n`) : `${coaching}\n${part}`; }
  for (const [re, to] of ad.words) coaching = coaching.replace(re, to);
  // Below the other sports: the page of Match Day for this one, when there is one.
  const line = ad.matchDay && `\n    <p class="match-day-link" style="text-align:center;margin-top:24px;">Free with it: <a href="/match-day/${ad.matchDay[0]}/" style="display:inline-block;padding:12px 4px;color:var(--accent);text-decoration:underline;">${ad.matchDay[1]}</a></p>`;
  let related = page.match(/<section class="sp-section sp-related"[\s\S]*(?=<section class="sp-cta")/)[0].replace(/<section class="sp-section sp-plays"[\s\S]*?<\/section>/g, '').replace(/<section class="sp-section" style="background:linear-gradient[^>]*>(?:(?!<\/section>)[\s\S])*Browse ready-made plays[\s\S]*?<\/section>/, '').trim().replace(/\n *<p class="match-day-link"[\s\S]*?<\/p>/, '');
  if (line) related = put(related, /(?=\n {2}<\/div>\n<\/section>)/, line);

  const shapes = !ad.shapes ? '' : `\n      <div class="shapes" role="group" aria-label="Open the board in a formation">${getFormations(ad.formations).map(f => `<a href="${ad.board}&amp;formation=${f.id}">${ad.shapes[f.id] || f.id}</a>`).join('')}</div>`;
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
  const ready = `<div><a href="/app?play=${ad.play[0]}&amp;watch=1" class="play">${esc(ad.play[1])}</a></div>`, free = `<p class="under">${ad.ads ? esc(ad.under) : ad.under.split(/(?<=\.) /).map(t => `<span class="whole">${esc(t)}</span>`).join(' ')}</p>`;
  const parts = ad.plays ? [steps, playList(ad.plays[1].map(id => plays.find(p => p.id === id)), ad.plays[0])] : [TILES(sport) ? tiles(playList(plays.filter(p => p.sport === sport)), ad, plays.filter(p => p.sport === sport), esc, uprightSvg) : playList(plays.filter(p => p.sport === sport)), steps];

  const main = `<main>
<section class="sp-hero ad-hero">
  <div class="container">
    <div>
      <p class="small">${esc(ad.small)}</p>
      <h1>${esc(ad.h1)}</h1>
      <p class="line">${esc(ad.line)}</p>
      ${link}${ad.ads ? shapes : ''}
      ${ad.ads ? `${ready}\n      ${free}` : `${free}${shapes}\n      ${ready}`}
    </div>
    ${movingDevice(top, { ...pic, alt: esc(pic.alt), open: TILES(sport) && { href: `/app?play=${ad.play[0]}&amp;watch=1`, name: esc(plays.find(p => p.id === ad.play[0]).name) } })}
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
        ${list(ad.free.filter(l => l !== 'Formations' || (getFormations(ad.board.split('=')[1]) || []).length))}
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
${coaching}${plannerLine(sport.toLowerCase(), to => `\n<!-- planner -->\n<p><a class="to-plan" style="display:inline-block;padding:12px 0;color:#93c5fd;font-weight:700;text-decoration:underline;text-underline-offset:3px;" href="${to}">Plan a 60-minute training</a></p>\n<!-- /planner -->`)}
    </div>
  </div>
</section>

<section class="sp-section sp-faq">
  <div class="container">
    <div class="section-header">
      <h2>${ad.name || sport} Tactics Board — Questions</h2>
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
  page = put(page, /( *<\/style>)/, (_, a) => (ad.formations ? STYLE.replace(/(?=    \.whole )/, '    .box .chips { justify-content: flex-start; margin-top: 12px; padding: 0; }\n') : STYLE).replace(/(?= {4}\/\* end of first screen)/, broad + slim + (ad.shapes ? SHAPE_STYLE : '') + (TILES(sport) ? OPEN_STYLE + TILE_STYLE : '') + (ad.court?.[1].includes('class="places"') ? PLACES_STYLE : '') + middle) + a).replace(/&display=swap/g, '&display=optional');   // the text does not jump when the font comes
  page = put(page.replace(/\n*<!-- moving -->[\s\S]*?<!-- \/moving -->\n*/, '\n\n'), /\n<\/body>/, `\n<!-- moving -->\n${TILES(sport) ? EARLY : START}\n<!-- /moving -->\n\n</body>`);
  return page.replace(/href="\/courtdraw-app\.html\?court=/g, 'href="/app?court=');
}
