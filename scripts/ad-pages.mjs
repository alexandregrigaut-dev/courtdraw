// The pages of sports with a play that moves at the top: basketball and football,
// where our ads lead to, futsal, volleyball, handball, ice hockey, netball, rugby union and
// American football. The texts are here; the pictures come from the library and the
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
  Handball: {
    file: 'handball-tactics-board/index.html', board: '/app?court=handball',
    title: 'Handball Tactics Board Online, Free | CourtDraw',
    about: 'Draw handball plays in your browser: 6-0 defence, fast break, pivot screen. The players are already on the court. Free on one court, no account.',
    small: 'Free online handball tactics board', h1: 'Handball Tactics Board and Formation Maker',
    line: 'Draw your defence, your fast break and your attack, and send them to your team by link.',
    button: 'Start Drawing Free', play: ['handball_60_defence', 'Open the 6-0 Defence'],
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
      ['Is there a free handball tactics board?', "Yes. CourtDraw is free on one court of your choice, for example handball, with 3 saved plays and sharing by link. You don't need an account or a card to start."],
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
    file: 'ice-hockey-tactics-board/index.html', matchDay: ['ice-hockey', 'line sheet for ice hockey'], board: '/app?court=ice_hockey',
    title: 'Ice Hockey Whiteboard Online: Draw Plays Free | CourtDraw',
    about: 'Draw hockey plays on a rink in your browser. Open a breakout, a forecheck or a power play and change it. Free on one rink, no download, no account.',
    small: 'Free online hockey whiteboard', h1: 'Ice Hockey Tactics Board and Play Designer',
    line: 'Draw breakouts, forechecks and power plays, and send them to your team by link.',
    button: 'Start Drawing Free', play: ['icehockey_umbrella', 'Open the Umbrella Power Play'],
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
      ['Is there a free ice hockey tactics board?', "Yes. CourtDraw is free on one court of your choice, for example the ice hockey rink, with 3 saved plays and sharing by link. You don't need an account or a card to start."],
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
    button: 'Start Drawing Free', play: ['netball_circle_feed', 'Open Feed the Circle'],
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
      ['Is there a free netball tactics board?', "Yes. CourtDraw is free on one court of your choice, for example netball, with 3 saved plays and sharing by link. You don't need an account or a card to start."],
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
    button: 'Start Drawing Free', play: ['rugby_line_speed', 'Open the Blitz Defence'],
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
      ['Is there a free rugby union tactics board?', "Yes. CourtDraw is free on one court of your choice, for example the rugby union pitch, with 3 saved plays and sharing by link. You don't need an account or a card to start."],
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
    button: 'Start Drawing Free', play: ['amfootball_double_slants', 'Open Double Slants'],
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
      ['Is there a free American football tactics board?', "Yes. CourtDraw is free on one court of your choice, for example the American football field, with 3 saved plays and sharing by link. You don't need an account or a card to start."],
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
  // A play close to the goal is wider than it is high, also on an upright phone.
  const [, , across, high] = top.upright('', '').match(/viewBox="([^"]*)"/)[1].split(' ').map(Number), shape = across / high;
  const broad = shape > 1.1 ? `    .device .upright { height: min(420px, 74vw, calc((100vw - 70px) / ${shape.toFixed(3)})); }\n    @media (min-width: 1000px) { .device .wide { height: 420px; } }\n` : '';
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
  let related = page.match(/<section class="sp-section sp-related"[\s\S]*(?=<section class="sp-cta")/)[0].replace(/<section class="sp-section sp-plays"[\s\S]*?<\/section>/g, '').trim().replace(/\n *<p class="match-day-link"[\s\S]*?<\/p>/, '');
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
  page = put(page, /( *<\/style>)/, (_, a) => (ad.formations ? STYLE.replace(/(?=    \.whole )/, '    .box .chips { justify-content: flex-start; margin-top: 12px; padding: 0; }\n') : STYLE).replace(/(?= {4}\/\* end of first screen)/, broad) + a).replace(/&display=swap/g, '&display=optional');   // the text does not jump when the font comes
  page = put(page.replace(/\n*<!-- moving -->[\s\S]*?<!-- \/moving -->\n*/, '\n\n'), /\n<\/body>/, `\n<!-- moving -->\n${START}\n<!-- /moving -->\n\n</body>`);
  return page.replace(/href="\/courtdraw-app\.html\?court=/g, 'href="/app?court=');
}
