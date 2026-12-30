// The texts of the pages of single plays, /plays/<sport>/<slug>/. The players and
// the lines come from tactics-library.js; here stands what is said about them.
//
//   beats   what moves together. `do` names the lines of the play by their number,
//           '0a' and '0b' are a line up to its first corner and from there on.
//           `soon`: starts while the beat before it is still running.
//   beside  where the ball lies next to the player who has it, if not at [22, 22]
//   show    the part of a long court that the play needs, from x to x
//   related three other plays of the sport
//
// American words for basketball, American football and ice hockey, British ones
// for the others. Every sentence has to match the drawing.
//
// After a change: node scripts/sync-plays.mjs, and for a changed play also
// node scripts/play-pages.mjs --pictures
const UPDATED = '2026-12-30';

const PLAY_PAGES = [
  {
    id: 'basketball_pick_and_roll', sport: 'basketball', slug: 'pick-and-roll', name: 'Pick and Roll',
    title: 'Pick and Roll: Diagram and Steps | CourtDraw',
    description: 'How to run the pick and roll: a moving diagram, each step in one sentence, coaching points, common mistakes and an easier and a harder version.',
    h1: 'Pick and Roll: How to Run It, Step by Step',
    when: 'Use it to turn one-on-one at the top into a two-on-one on the way to the hoop.',
    key: 'Blue has the ball. Red PG guards the ball handler and red C guards the screener. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'C comes up and sets a screen beside the defender of PG.' }] },
      { steps: [{ do: [1], say: 'PG dribbles around the screen and toward the wing.' }] },
      { steps: [{ do: [2], say: 'C turns and rolls down the lane.' }, { do: [3], say: 'PG passes to C on the move.' }] },
      { steps: [{ do: [4], say: 'C finishes at the hoop.' }] }],
    points: [
      'C stands still with wide feet before the defender arrives: a moving screen is a foul.',
      'PG waits until the screen is set, then goes past it so closely that no defender fits in between.',
      'C rolls with both hands up and keeps looking at the ball.',
      'SG, SF and PF stay wide, so that help has a long way to come.'],
    mistakes: [
      { wrong: 'PG leaves before the screen is set.', fix: 'PG starts only when the feet of C are still.' },
      { wrong: 'C watches the dribble and rolls too late.', fix: 'C turns to the hoop as soon as PG has passed the screen.' }],
    easier: 'Play it two-on-zero, only PG and C: screen, roll, pass and layup, then the same on the other side.',
    harder: 'Add live defenders and let PG read the second one: pass if that defender steps up, keep the ball if they stay with C.',
    related: ['basketball_horns', 'basketball_baseline_box', 'basketball_23_zone'],
  },
  {
    id: 'basketball_horns', sport: 'basketball', slug: 'horns-set', name: 'Horns Set',
    title: 'Horns Set in Basketball: Diagram and Steps | CourtDraw',
    description: 'The horns set in basketball: a moving diagram from the elbows to the roll and the pop, with coaching points, common mistakes and two versions.',
    h1: 'Horns Set: Basketball Play, Step by Step',
    when: 'Use it to give one ball handler three choices: the drive, the big who rolls and the big who pops out.',
    key: 'Blue has the ball. C and PF start at the elbows, SG and SF in the corners. Red PG guards the ball. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'C steps up from the elbow and screens the defender of PG.' }] },
      { steps: [{ do: [1], say: 'PG dribbles around the screen, down to the level of the free-throw line.' }] },
      { steps: [{ do: [2], say: 'C rolls to the hoop.' }, { do: [3], say: 'PF pops out from the other elbow, behind the three-point line.' }, { do: [4], say: 'PG passes to C in the lane.' }] }],
    points: [
      'Start in the right shape: two bigs at the elbows, two players in the corners, PG at the top.',
      'C and PF go opposite ways, one to the hoop and one away from it, so that one defender cannot take both.',
      'PG looks for C first, then for PF outside.',
      'SG and SF stay in the corners, so that their defenders cannot help without leaving a shooter.'],
    mistakes: [
      { wrong: 'C rolls before PG has used the screen.', fix: 'C holds the screen until PG is past.' },
      { wrong: 'PF pops out only a step and stays close to the lane.', fix: 'PF goes all the way behind the three-point line and shows both hands.' }],
    easier: 'Run it with PG, C and PF only, without defenders, and pass to C every time.',
    harder: 'Let PG choose the side: the big on that side screens and rolls, the other one pops out.',
    related: ['basketball_pick_and_roll', 'basketball_baseline_box', 'basketball_23_zone'],
  },
  {
    id: 'basketball_baseline_box', sport: 'basketball', slug: 'baseline-out-of-bounds-box', name: 'Baseline Out of Bounds: Box Set',
    title: 'Baseline Out of Bounds Play: Box Set | CourtDraw',
    description: 'A baseline out of bounds play from a box set: a moving diagram of the screen, the cut and the close shot, with coaching points and mistakes.',
    h1: 'Baseline Out of Bounds Play from a Box Set',
    when: 'Use it to get a close shot when you inbound the ball from the baseline, next to the hoop you attack.',
    key: 'Blue has the ball. SF inbounds; the other four stand in a box around the lane.',
    beats: [
      { steps: [{ do: [0], say: 'C runs across the lane to screen for PF.' }] },
      { steps: [{ do: [1], say: 'PF cuts over the top of the screen to the side of the ball.' }, { do: [4], say: 'PG moves out toward the wing.' }, { do: [5], say: 'SG moves out on the other side.' }] },
      { steps: [{ do: [2], say: 'SF passes in to PF next to the lane.' }] },
      { steps: [{ do: [3], say: 'PF turns and shoots from close range.' }] }],
    points: [
      'Agree on a signal to start: there are only five seconds to inbound the ball.',
      'PF waits for the screen, then cuts hard with both hands ready.',
      'PG and SG really run out, so that their defenders leave the lane.',
      'SF passes away from the defender, to the hand that is farther from them.'],
    mistakes: [
      { wrong: 'PF cuts before C has arrived, and there is no screen.', fix: 'PF waits until C stands still.' },
      { wrong: 'SF forces the pass although PF is covered.', fix: 'SF looks at PF first and passes to PG when PF is not open.' }],
    easier: 'Walk through it without defenders and have SF count the five seconds out loud.',
    harder: 'Add defenders who may switch on the screen: when they do, C turns to the ball and SF passes to C.',
    related: ['basketball_horns', 'basketball_pick_and_roll', 'basketball_23_zone'],
  },
  {
    id: 'basketball_23_zone', sport: 'basketball', slug: '2-3-zone-defense', name: '2-3 Zone Defense',
    title: '2-3 Zone Defense Diagram: How It Shifts | CourtDraw',
    description: '2-3 zone defense diagram that moves: see where all five defenders go when the ball is passed to the wing, with coaching points and mistakes.',
    h1: '2-3 Zone Defense: How to Shift to the Wing',
    when: 'Use it to protect the lane against a team that likes to drive.',
    key: 'Red plays the zone: two guards (G) in front, two forwards (F) and the center (C) behind. Blue has the ball.',
    beats: [
      { steps: [{ do: [0], say: 'Blue PG passes to SF on the wing.' }] },
      { soon: true, steps: [
        { do: [1], say: 'The guard on that side goes out to the ball.' },
        { do: [2], say: 'The other guard drops to the middle of the free-throw line.' },
        { do: [3], say: 'The center slides across the lane toward the ball.' },
        { do: [4], say: 'The forward on that side steps out toward the corner.' },
        { do: [5], say: 'The far forward moves into the lane.' }] }],
    points: [
      'Every pass moves all five defenders, not only the one next to the ball.',
      'Start to move while the ball is in the air.',
      'The center stays between the ball and the hoop.',
      'Keep your hands up and talk: the one who goes to the ball calls it.'],
    mistakes: [
      { wrong: 'Both guards run to the ball, and the middle is open.', fix: 'Only the near guard goes out; the other one covers the free-throw line.' },
      { wrong: 'The far forward stays outside and watches.', fix: 'When the ball is on the other side, the far forward has a foot in the lane.' }],
    easier: 'Walk through it without shots: pass, shift, freeze, and check all five spots.',
    harder: 'Let the offense pass wherever it wants, also to the corner and across to the other wing, and shift on every pass.',
    related: ['basketball_pick_and_roll', 'basketball_horns', 'basketball_baseline_box'],
  },
  {
    id: 'amfootball_double_slants', sport: 'american-football', slug: 'double-slants', name: 'Double Slants', show: [270, 740],
    title: 'Double Slants: Route Diagram and Steps | CourtDraw',
    description: 'Double slants in football and flag football: a moving route diagram, the throw in one sentence, coaching points, mistakes and two versions.',
    h1: 'Double Slants: A Quick Passing Play',
    when: 'Use it when the cornerbacks play off the line and you need a quick pass; it also works in flag football.',
    key: 'Blue has the ball. There is one slant on each side: both receivers are marked WR. Red CB and LB defend. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: ['0a', '1a'], say: 'Both receivers take three steps straight ahead.' }] },
      { steps: [{ do: ['0b', '1b'], say: 'Both receivers cut inside at an angle.' }, { do: [2], say: 'QB throws to one of them, into the space between the cornerback and the linebacker.' }] }],
    points: [
      'Plant the outside foot and cut hard: a sharp cut makes the space.',
      'QB throws in front of the receiver, so that the catch is made on the run.',
      'Receivers catch with their hands, away from the body, and turn upfield.',
      'QB picks the side with more space before the snap.'],
    mistakes: [
      { wrong: 'The receiver runs a curve instead of a cut.', fix: 'Three steps, plant the outside foot, then go inside.' },
      { wrong: 'QB waits until the receiver is open, and the ball comes late.', fix: 'QB throws while the receiver is on the way to the space.' }],
    easier: 'One QB, one receiver, no defenders: three steps, cut, catch.',
    harder: 'Add the linebacker: QB sees which way the linebacker moves and throws to the other side.',
    related: ['amfootball_inside_run', 'amfootball_flood_right', 'amfootball_cover_2'],
  },
  {
    id: 'icehockey_umbrella', sport: 'ice-hockey', slug: 'umbrella-power-play', name: 'Umbrella Power Play', show: [440, 950], upright: [596, 960],
    title: 'Umbrella Power Play: Diagram and Steps | CourtDraw',
    description: 'The umbrella power play for a 5-on-4: a moving diagram of the passes at the top, the screen and the shot, with coaching points and mistakes.',
    h1: 'Umbrella Power Play for a 5-on-4',
    when: 'Use it in a 5-on-4 to get a shot from the top with two players in front of the net.',
    key: 'Blue has the puck: D in the middle, LW and RW on both sides at the top, C and F near the net. Red kills the penalty. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'LW passes to D in the middle.' }] },
      { steps: [{ do: [1], say: 'D passes on to RW.' }] },
      { steps: [{ do: [3], say: 'F moves in front of the net for a screen or a tip.' }, { do: [4], say: 'C moves closer on the other side for the rebound.' }] },
      { steps: [{ do: [2], say: 'RW shoots.' }] }],
    points: [
      'Pass quickly and flat, so that the penalty killers have to move every time.',
      'D stays in the middle, so that the pass to both sides is open.',
      'F and C keep their sticks on the ice for the tip and the rebound.',
      'RW is ready to shoot before the puck arrives.'],
    mistakes: [
      { wrong: 'C and F stand on the same side of the net.', fix: 'One screens, the other one waits for the rebound on the far side.' },
      { wrong: 'RW shoots into the legs of a defender.', fix: 'Look up first; if the lane is closed, pass back to D.' }],
    easier: 'Take away the four penalty killers and pass once around the top before every shot.',
    harder: 'Let the penalty killers play at full speed, and give RW three choices: shoot, pass back to D or find C.',
    related: ['icehockey_2_on_1', 'icehockey_breakout', 'icehockey_212_forecheck'],
  },
  {
    id: 'fieldhockey_penalty_corner', sport: 'field-hockey', slug: 'penalty-corner', name: 'Penalty Corner', show: [560, 940, 110, 490], upright: [670, 940, 130, 470], beside: [22, -22],
    title: 'Penalty Corner Diagram: Hockey Routine | CourtDraw',
    description: 'Penalty corner diagram for hockey coaches: see the push, the stop, the straight shot and the rebound move, with coaching points and mistakes.',
    h1: 'Penalty Corner (Short Corner): The Straight Shot',
    when: 'Use it as your first penalty corner: one push, one stop, one straight shot.',
    key: 'Blue attacks: INJ pushes the ball in, STP stops it, HIT shoots and FWD follows in. Red defends: D1 to D3 and the goalkeeper (GK). Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'INJ pushes the ball from the back line to STP outside the circle.' }] },
      { steps: [{ do: [1], say: 'STP stops the ball and moves it just inside the circle.' }, { do: [2], say: 'HIT steps in and meets the ball.' }, { do: [5], say: 'D1 runs out towards the ball.' }] },
      { steps: [{ do: [3], say: 'HIT shoots straight at goal.' }, { do: [4], say: 'FWD runs in for the rebound.' }] }],
    points: [
      'Push the ball flat and firm: a bouncing ball is hard to stop.',
      'The ball has to leave the circle before anybody may score, so STP stands just outside the line.',
      'HIT times the steps to arrive together with the ball, not before it.',
      'If the first shot is a hit, keep it low: above the height of the backboard it does not count.'],
    mistakes: [
      { wrong: 'It takes too long, and D1 blocks the shot.', fix: 'Practise push, stop and shot without defenders until there is no pause.' },
      { wrong: 'FWD stands and watches the shot.', fix: 'FWD starts with the shot and runs with the stick on the ground.' }],
    easier: 'Leave out the defenders and the goalkeeper, and shoot at a target in the goal.',
    harder: 'Give STP a choice: move the ball for HIT, or pass it to FWD when D1 runs straight at HIT.',
    related: ['fieldhockey_give_and_go', 'fieldhockey_switch_back', 'fieldhockey_sideline_press'],
  },
  {
    id: 'football_corner_near_post', sport: 'football', slug: 'near-post-corner', name: 'Near-Post Corner', show: [96, 530, 30, 470], upright: [96, 306, 36, 454],
    title: 'Near-Post Corner Routine: Diagram and Steps | CourtDraw',
    description: 'A near-post corner routine for football: a moving diagram of the run, the flick-on and the finish at the back post, with points and mistakes.',
    h1: 'Near-Post Corner: Flick-On to the Back Post',
    when: 'Use it when the goalkeeper stays on the line.',
    key: 'Blue attacks: RW takes the corner, ST runs to the near post, and two centre-backs (CB) come in. Red defends. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'RW plays the corner to the near post.' }, { do: [1], say: 'ST runs to the near post and meets the ball first.' }] },
      { steps: [{ do: [2], say: 'ST flicks the ball on, across the goal.' }, { do: [3], say: 'One CB runs to the back post.' }, { do: [4], say: 'The other CB comes in to the penalty spot.' }] },
      { steps: [{ do: [5], say: 'The CB at the back post finishes from close range.' }] }],
    points: [
      'The corner has to be firm, so that a light touch is enough to send it on.',
      'ST starts as the ball is struck and arrives together with it.',
      'The CB for the back post waits outside and runs in with the flick.',
      'There is no offside from the corner itself, but there is after the flick: the CB stays behind the ball.'],
    mistakes: [
      { wrong: 'ST arrives too early and stands still at the post.', fix: 'ST waits near the edge of the box and runs when the ball is struck.' },
      { wrong: 'The flick goes high over everybody.', fix: 'ST only lets the ball glance off instead of heading it hard.' }],
    easier: 'Throw the ball in from closer and let ST guide it on with the foot; this also suits age groups that do not head the ball.',
    harder: 'Add a defender who fights ST for the first ball, and let RW choose between the near and the back post.',
    related: ['football_overlap_left', 'football_give_and_go', 'football_counter_3v2'],
  },
  {
    id: 'rugby_line_speed', sport: 'rugby-union', slug: 'blitz-defence', name: 'Blitz Defence', show: [190, 730],
    title: 'Blitz Defence in Rugby: Line Speed Diagram | CourtDraw',
    description: 'Blitz defence in rugby: a moving diagram of a defensive line that comes up together, with coaching points for line speed and common mistakes.',
    h1: 'Blitz Defence: Line Speed, Step by Step',
    when: 'Use it to tackle behind the gain line, before the attack has time to play.',
    key: 'Blue defends with 7, 10, 12, 13 and 14 in the line and 15 behind. Red has the ball. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'The attacking 9 passes from the ruck to the attacking 10.' }] },
      { soon: true, steps: [{ do: [1, 2, 3, 4], say: 'Defenders 7, 10, 12 and 13 run forward together as soon as the ball leaves the ruck.' }, { do: [5], say: 'Defender 14 comes up on the outside at the same speed.' }] }],
    points: [
      'Stay behind the back foot of the ruck until the ball is out; whoever goes earlier is offside.',
      'Come forward as one line: a gap opens where somebody is faster or slower.',
      'Keep your shoulders square and look at the player in front of you.',
      '15 stays deep to cover a kick behind the line.'],
    mistakes: [
      { wrong: 'One defender shoots out alone.', fix: 'One voice gives the call, and everybody goes on that call.' },
      { wrong: 'The line runs up, then stops and waits.', fix: 'Keep going until the tackle, with short steps at the end to stay balanced.' }],
    easier: 'Walk it, then jog it, and touch with two hands instead of tackling.',
    harder: 'Let the attack pass wide or kick, so that the line and 15 have to react.',
    related: ['rugby_draw_and_pass', 'rugby_hands_wide', 'rugby_lineout_off_top'],
  },
  {
    id: 'tennis_doubles_poach', sport: 'tennis', slug: 'poaching-in-doubles', name: 'Poaching in Doubles',
    title: 'Poaching in Doubles: Diagram and Steps | CourtDraw',
    description: 'Poaching in tennis doubles: a moving diagram of the serve, the cross at the net and the volley, with coaching points and common mistakes.',
    h1: 'Poaching in Doubles: Cross and Volley',
    when: 'Use it when the returner plays cross-court again and again.',
    key: 'Blue serves: A1 is the server, A2 the net player. Red returns: B1 is the returner, B2 the partner. Players without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'A1 serves down the middle.' }] },
      { steps: [{ do: [1], say: 'B1 returns cross-court.' }, { do: [2], say: 'A2 crosses at the net and cuts the ball off.' }, { do: [3], say: 'A1 covers the side that A2 has left.' }] },
      { steps: [{ do: [4], say: 'A2 volleys into the gap between B1 and B2.' }] }],
    points: [
      'Serve down the middle: it gives the returner less angle.',
      'Agree before the point, with a word or a hand signal, so that A1 knows where to run.',
      'A2 moves forward and across, towards the net, not only sideways.',
      'Volley down into the gap; there is no need to hit it hard.'],
    mistakes: [
      { wrong: 'A2 goes too early, and B1 plays down the line.', fix: 'A2 waits until B1 starts to swing at the ball.' },
      { wrong: 'A2 crosses, but A1 stays, and one side is open.', fix: 'A2 keeps going, and A1 always moves to the other side.' }],
    easier: 'Feed the return by hand, so that A2 only has to cross and volley.',
    harder: 'A2 may also fake the cross and stay; both partners have to know which it is.',
    related: ['tennis_serve_wide', 'tennis_approach_volley', 'tennis_cross_then_line'],
  },
];

const addressOf = p => `/plays/${p.sport}/${p.slug}/`;
// The address of the page of a play: its own, or the short one every play has.
const pageOf = id => { const p = PLAY_PAGES.find(p => p.id === id); return p ? addressOf(p) : null; };

module.exports = { UPDATED, PLAY_PAGES, addressOf, pageOf };
