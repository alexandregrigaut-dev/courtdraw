// The texts of the pages of single plays, /plays/<sport>/<slug>/. The players and
// the lines come from tactics-library.js; here stands what is said about them.
//
//   beats   what moves together. `do` names the lines of the play by their number,
//           '0a' and '0b' are a line up to its first corner and from there on.
//           `soon`: starts while the beat before it is still running.
//   beside  where the ball lies next to the player who has it, if not at [22, 22]
//   show    the part of the court that the play needs, [x, x] or [x, x, y, y];
//           upright: the same for the upright drawing, if it is another one
//   rotation the page of the six rotations: the places are in volleyball-rotation.js
//   holds   who has the ball, by number, in a play without a pass
//   related three other plays of the sport
//
// American words for basketball, volleyball, pickleball, American football and ice hockey, British ones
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
  {
    id: 'volleyball_w_receive', sport: 'volleyball', slug: 'w-serve-receive', name: 'W Serve Receive', beside: [-22, 22],
    title: 'W Serve Receive Formation: Volleyball | CourtDraw',
    description: 'The W serve receive formation in volleyball: a moving diagram of the serve, the pass and the set, with coaching points and common mistakes.',
    h1: 'W Serve Receive Formation, Step by Step',
    when: 'Use it with beginners: everybody passes only a small part of the court.',
    key: 'Blue receives: P1 to P6 stand in the order of the rotation, and P3 is the setter. Red P1 serves. Players without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'Red P1 serves to P1 in the back row.' }] },
      { steps: [{ do: [1], say: 'P1 passes the ball to P3, the setter, near the net.' }] },
      { steps: [{ do: [2], say: 'P4 starts the approach toward the net.' }, { do: [3], say: 'P3 sets the ball to P4 on the left side.' }] }],
    points: [
      'The five passers stand in the shape of a W: three in front and two behind.',
      'Everybody faces the server and watches the ball from the start.',
      'Call the ball early and loud, so that only one player goes for it.',
      'Pass the ball high enough that the setter can get under it.'],
    mistakes: [
      { wrong: 'Two players watch the ball drop between them.', fix: 'Agree before the serve who takes the ball between two players.' },
      { wrong: 'Players leave their spots before the serve, and the order of the rotation is wrong.', fix: 'Stay in the right order until the ball is served, then move.' }],
    easier: 'Throw the ball over the net instead of serving it, and let the setter catch the pass.',
    harder: 'Serve to a different spot every time, and let P4 attack the set.',
    related: ['volleyball_double_block', 'volleyball_pass_set_hit', 'volleyball_quick_middle'],
  },
  {
    id: 'volleyball_double_block', sport: 'volleyball', slug: 'double-block', name: 'Double Block', show: [96, 656],
    title: 'Double Block in Volleyball: Diagram | CourtDraw',
    description: 'The double block in volleyball: a moving diagram of the blockers and the players who cover behind them, with coaching points and mistakes.',
    h1: 'Double Block in Volleyball: Blocking and Covering',
    when: 'Use it against a strong outside hitter.',
    key: 'Blue defends: OPP and MB block, and L, S and the two OH cover. Red S sets, and red OH attacks. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'Red S sets the ball to the outside.' }, { do: [1], say: 'Red OH comes in to attack.' }] },
      { soon: true, steps: [{ do: [2], say: 'MB moves along the net and closes the block next to OPP.' }, { do: [3], say: 'The OH at the net drops back to cover the tip.' }] },
      { steps: [{ do: [4], say: 'Red OH hits cross-court, past the block, to L.' }] }],
    points: [
      'OPP takes the place in front of the hitter, and MB comes to OPP.',
      'MB stops before the jump, so that the block goes straight up.',
      'Both blockers reach over the net, with no gap between them.',
      'L stands beside the block, not behind it, where the hard cross-court ball goes.'],
    mistakes: [
      { wrong: 'There is a gap between the two blockers, and the ball goes through it.', fix: 'MB closes the gap to OPP first and jumps only then.' },
      { wrong: 'OH stays at the net and watches, and the tip drops behind the block.', fix: 'OH starts to move as soon as the set goes to the other side.' }],
    easier: 'Leave out the ball: red OH only jumps, and MB and OPP practice the steps and the jump together.',
    harder: 'Let red S set to either side, so that MB has to watch the set before moving.',
    related: ['volleyball_w_receive', 'volleyball_quick_middle', 'volleyball_pass_set_hit'],
  },
  {
    id: 'futsal_pivot_lay_off', sport: 'futsal', slug: 'pivot-play', name: 'Pivot Lay-Off', show: [430, 960],
    title: 'Futsal Pivot Play: Lay-Off and Shot | CourtDraw',
    description: 'A futsal pivot play: a moving diagram of the pass to the pivot, the lay-off and the shot, with coaching points, common mistakes and two versions.',
    h1: 'Futsal Pivot Play: Lay-Off and Shot',
    when: 'Use it when your pivot is marked from behind.',
    key: 'Blue attacks: FX at the back, AL and AR on the wings and PI, the pivot, in front. Red defends. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'FX plays the ball forward to PI.' }] },
      { soon: true, steps: [{ do: [1], say: 'AR runs inside from the wing.' }] },
      { steps: [{ do: [2], say: 'PI lays the ball off to AR.' }] },
      { steps: [{ do: [3], say: 'AR shoots at goal.' }] }],
    points: [
      'PI has their back to the goal and keeps their body between the defender and the ball.',
      'PI controls the ball with the sole of the foot.',
      'AR starts while the first pass is on its way.',
      'The lay-off is soft, so that AR can shoot with the first touch.'],
    mistakes: [
      { wrong: 'PI tries to turn past the defender every time.', fix: 'Lay the ball off first, and turn only when the defender stands off.' },
      { wrong: 'AR waits in the middle and is marked before the ball comes.', fix: 'AR starts from the wing and arrives together with the lay-off.' }],
    easier: 'Play it without defenders: pass, lay-off, shot, then change places.',
    harder: 'Let PI choose: lay the ball off to AR, find AL on the other side, or turn and shoot.',
    related: ['futsal_corner_edge', 'futsal_give_and_go_line', 'futsal_press_first_pass'],
  },
  {
    id: 'futsal_corner_edge', sport: 'futsal', slug: 'corner-routine', name: 'Futsal Corner Routine', show: [560, 960, 50, 480], beside: [-22, 22],
    title: 'Futsal Corner Routine: Diagram and Steps | CourtDraw',
    description: 'A futsal corner routine: a moving diagram of the pass back, the shot and the run to the far post, with coaching points and common mistakes.',
    h1: 'Futsal Corner: Pass Back and Shot',
    when: 'Use it when the defence stays deep, close to its own goal.',
    key: 'Blue attacks: AL takes the corner, FX shoots and AR goes to the far post. Red defends. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'FX runs into the space in front of the area.' }, { do: [1], say: 'AL plays the corner back to FX.' }] },
      { steps: [{ do: [2], say: 'FX shoots at the far side of the goal.' }, { do: [3], say: 'AR runs around the last defender to the far post, for the rebound.' }] }],
    points: [
      'Take the corner within four seconds: that is the rule.',
      'AL plays the ball firmly along the floor, past the defenders.',
      'FX arrives together with the ball and shoots with the first touch.',
      'AR expects every shot to come back from the goalkeeper or the post.'],
    mistakes: [
      { wrong: 'FX waits in the space before the corner is taken, and is marked.', fix: 'FX starts from further back and arrives late.' },
      { wrong: 'The shot is blocked, and nobody is behind the ball.', fix: 'The fourth outfield player, who is not drawn here, stays back.' }],
    easier: 'Play it without defenders: corner, shot, rebound.',
    harder: 'Let a defender run out to FX, who then shoots or passes to AR at the far post.',
    related: ['futsal_pivot_lay_off', 'futsal_give_and_go_line', 'futsal_press_first_pass'],
  },
  {
    id: 'amfootball_cover_2', sport: 'american-football', slug: 'cover-2-defense', name: 'Cover 2 Defense', show: [180, 650],
    title: 'Cover 2 Defense: Zone Diagram and Steps | CourtDraw',
    description: 'Cover 2 defense in football: a moving diagram of the two deep safeties and the short zones, with coaching points, mistakes and two versions.',
    h1: 'Cover 2 Defense: The Zones, Step by Step',
    when: 'Use it against teams that like to throw short passes to the outside.',
    key: 'Blue defends: four linemen (DE and DT), three LB, two CB and two S. Red has the ball. The offense and the defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0, 1], say: 'Both safeties (S) drop back, and each one covers a deep half of the field.' }] },
      { soon: true, steps: [{ do: [2, 4], say: 'The outside linebackers (LB) drop back and a little to the outside.' }] },
      { soon: true, steps: [{ do: [3], say: 'The middle linebacker drops back in the middle.' }] }],
    points: [
      'S stays deeper than the deepest receiver on that side.',
      'Each CB covers the short zone near the sideline and does not follow a receiver deep.',
      'The four linemen rush QB, and the other seven stay in coverage.',
      'Everybody in a zone watches QB and moves to the ball when it is thrown.'],
    mistakes: [
      { wrong: 'A safety comes up for a short pass, and nobody is behind.', fix: 'S goes back first and comes forward only when the ball is in the air.' },
      { wrong: 'A linebacker runs after one receiver and leaves the zone empty.', fix: 'LB stays in the zone and passes the receiver on to the next defender.' }],
    easier: 'Walk through it without a throw: snap, drop, freeze, and check every zone.',
    harder: 'Send a receiver deep down the middle, between the two safeties: that is the weak spot of this defense.',
    holds: 12,
    related: ['amfootball_double_slants', 'amfootball_flood_right', 'amfootball_inside_run'],
  },
  {
    id: 'icehockey_212_forecheck', sport: 'ice-hockey', slug: '2-1-2-forecheck', name: '2-1-2 Forecheck', show: [500, 960], beside: [6, 30],
    title: '2-1-2 Forecheck: Hockey Diagram | CourtDraw',
    description: 'The 2-1-2 forecheck in hockey: a moving diagram of the two forwards, the center and the defensemen, with coaching points and common mistakes.',
    h1: '2-1-2 Forecheck: Who Goes Where',
    when: 'Use it to win the puck back deep in the other team\'s zone.',
    key: 'Blue forechecks: LW and RW go in first, C follows, and the two D stay behind them. Red has the puck next to its own net. The red players stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'LW goes in deep and pressures the defenseman with the puck.' }] },
      { soon: true, steps: [{ do: [1], say: 'RW goes to the other defenseman and takes that pass away.' }, { do: [2], say: 'C follows and stays high in the middle.' }] },
      { soon: true, steps: [{ do: [3, 4], say: 'Both D move up and hold the blue line.' }] }],
    points: [
      'LW comes from one side, so that the defenseman can only go the other way.',
      'RW goes to the place where the first pass would go.',
      'C stays between the puck and the middle of the ice.',
      'The D keep the puck in at the boards, but skate back when red gets past the forwards.'],
    mistakes: [
      { wrong: 'LW and RW both go to the puck, and the pass to the other side is open.', fix: 'One goes to the puck, the other one takes the pass away.' },
      { wrong: 'C goes in deep too, and the middle is open.', fix: 'C stays high until your team has the puck.' }],
    easier: 'Start without opponents: shoot the puck in, and everybody skates to the right spot.',
    harder: 'Let red pass from one D to the other, and have LW and RW change jobs on that pass.',
    holds: 5,
    related: ['icehockey_umbrella', 'icehockey_breakout', 'icehockey_2_on_1'],
  },
  {
    id: 'pickleball_third_shot_drop', sport: 'pickleball', slug: 'third-shot-drop', name: 'Third Shot Drop',
    title: 'Third Shot Drop in Pickleball: Diagram | CourtDraw',
    description: 'The third shot drop in pickleball: a moving diagram of the soft ball into the kitchen and the way to the net, with coaching points and mistakes.',
    h1: 'Third Shot Drop: How to Get to the Kitchen Line',
    when: 'Use it when both opponents are at the kitchen line and your team is still at the baseline.',
    key: 'Blue has served and is at the baseline. Red has returned and is at the kitchen line. The red players stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'A2 drops the ball softly over the net, into the kitchen in front of B1.' }] },
      { soon: true, steps: [{ do: [1], say: 'A2 moves up to the kitchen line.' }, { do: [2], say: 'A1 moves up at the same time.' }] }],
    points: [
      'Hold the paddle loosely and lift the ball with a short, slow swing.',
      'The ball is highest on your own side of the net and falls into the kitchen.',
      'Aim low into the kitchen, so that the opponents have to hit the ball up.',
      'Move up together, and stop when an opponent hits the ball.'],
    mistakes: [
      { wrong: 'The drop is too high, and the opponents hit it down at your feet.', fix: 'Stay back for that ball and try the drop again with the next one.' },
      { wrong: 'One partner moves up and the other one stays back.', fix: 'Move as a pair, so that there is no gap between you.' }],
    easier: 'Start close to the kitchen line, and take a step back after every good drop.',
    harder: 'Let B1 and B2 play every ball back, and move up only after a good drop.',
    related: ['pickleball_return_and_run', 'pickleball_dink_rally', 'pickleball_middle_poach'],
  },
  {
    id: 'football_overlap_left', sport: 'football', slug: 'overlapping-full-back', name: 'Overlapping Full-Back', show: [480, 910, 40, 470], beside: [22, -22],
    title: 'Overlapping Full-Back: The Overlap Run | CourtDraw',
    description: 'The overlapping full-back in football: a moving diagram of the overlap run, the pass and the cross, with coaching points and common mistakes.',
    h1: 'Overlapping Full-Back: The Overlap Run',
    when: 'Use it when their full-back is alone against your winger.',
    key: 'Blue attacks: LB is the full-back who overlaps, LW has the ball and ST waits in the middle. Red defends. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: ['0a'], say: 'LB runs forward on the outside of LW.' }] },
      { steps: [{ do: ['0b'], say: 'LB keeps running past LW.' }, { do: [1], say: 'LW passes into the space in front of LB.' }] },
      { steps: [{ do: [3], say: 'LB crosses in front of the goal.' }, { do: [2], say: 'ST runs in to meet the cross.' }] }],
    points: [
      'LW keeps the ball and keeps their full-back busy until LB arrives.',
      'LB runs wide, near the touchline, so that one defender cannot cover both.',
      'The pass goes in front of LB, who does not have to slow down.',
      'ST starts with the cross, not before it, and so stays onside.'],
    mistakes: [
      { wrong: 'LW passes too early, and the defender can follow the ball.', fix: 'LW waits until LB is level.' },
      { wrong: 'Nobody covers the space that LB has left.', fix: 'A midfielder stays back on that side until the attack is over.' }],
    easier: 'Play it two against one: LW and LB against RB, and end with the cross.',
    harder: 'Let LW decide: pass to LB, or go inside alone when RB follows the run.',
    related: ['football_corner_near_post', 'football_give_and_go', 'football_counter_3v2'],
  },
  {
    id: 'handball_60_defence', sport: 'handball', slug: '6-0-defence', name: '6-0 Defence', show: [40, 420],
    title: '6-0 Defence in Handball: Diagram | CourtDraw',
    description: 'The 6-0 defence in handball: a moving diagram of the step out and the shift along the 6-metre line, with coaching points and common mistakes.',
    h1: '6-0 Defence in Handball: How It Shifts',
    when: 'Use it to protect the middle in front of your goal.',
    key: 'Blue defends: 1 to 6 along the 6-metre line and GK in goal. Red has the ball: LB, CB and RB. Defenders without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'Red CB passes to LB.' }] },
      { soon: true, steps: [{ do: [1], say: 'Defender 5 steps out to LB.' }, { do: [2], say: 'Defender 4 moves across to close the gap.' }, { do: [3, 4], say: 'Defenders 3 and 2 move the same way.' }] }],
    points: [
      'Start to move while the ball is in the air.',
      '5 steps out with both arms up, against the shot and the pass.',
      '5 goes back to the line as soon as the ball is passed on.',
      'Keep your feet outside the goal area: defending inside it can cost you a 7-metre throw.'],
    mistakes: [
      { wrong: '5 steps out, and the gap stays open.', fix: '4 moves at the same moment as 5, and 3 and 2 follow.' },
      { wrong: 'Two defenders go out to the ball, and somebody is free at the line.', fix: 'Only one goes out; the players on both sides stay at the line.' }],
    easier: 'Play it without shots: red passes slowly from side to side, and the defence shifts on every pass.',
    harder: 'Add a red pivot between 3 and 4, and let red play at full speed.',
    related: ['handball_fast_break', 'handball_parallel_attack', 'handball_pivot_screen'],
  },
  {
    id: 'padel_bandeja', sport: 'padel', slug: 'bandeja', name: 'Bandeja',
    title: 'Bandeja in Padel: Diagram and Steps | CourtDraw',
    description: 'The bandeja in padel: a moving diagram of the lob, the way back, the shot into the corner and the return to the net, with points and mistakes.',
    h1: 'Bandeja in Padel: How to Keep the Net',
    when: 'Use it when a lob is too deep to smash, but you can still hit it before it bounces.',
    key: 'Blue is at the net: A1 and A2. Red is at the back: B1 and B2. Players without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'B2 plays a lob over A2.' }, { do: [1], say: 'A2 moves back under the ball.' }] },
      { steps: [{ do: [2], say: 'A2 plays the bandeja deep into the opposite corner.' }] },
      { soon: true, steps: [{ do: [3], say: 'A2 goes forward to the net again.' }] }],
    points: [
      'A2 turns sideways first and then moves back, so that the ball stays in front.',
      'Hit the ball above your head with slice and control, not with full power.',
      'Aim deep into the corner, so that the ball stays low after the glass.',
      'A1 stays at the net and is ready for the next ball.'],
    mistakes: [
      { wrong: 'A2 tries to smash every lob.', fix: 'Smash the short ones, and play the bandeja when you have to move back.' },
      { wrong: 'A2 stays at the back after the shot.', fix: 'Go forward at once: the bandeja is there to keep the net.' }],
    easier: 'Throw the lob by hand, and let A2 catch the first few before hitting them.',
    harder: 'Let B1 and B2 play the next ball too, with another lob or a low ball at the feet.',
    related: ['padel_lob_take_net', 'padel_back_glass', 'padel_serve_net'],
  },
  // ── Plays that coaches search for ──
  {
    id: 'volleyball_51_rotation', sport: 'volleyball', slug: '5-1-rotation', name: '5-1 Rotation', rotation: true, link: 'See all six rotations',
    title: '5-1 Volleyball Rotation: All Six Rotations | CourtDraw',
    description: 'A volleyball rotation simulator for the 5-1: tap through the order of all six rotations and the places in serve receive, and open each one on the board.',
    h1: 'Volleyball Rotations: All Six in the 5-1 System',
    when: 'Use it to show your team who stands where in every rotation, and why.',
    key: 'S is the setter, OH1 and OH2 the outside hitters, MB1 and MB2 the middle blockers, OPP the opposite and L the libero. We count in the order of the game: after Rotation 1 the setter goes from zone 1 to zone 6. Some coaches name a rotation after the zone of the setter instead.',
    rule: [
      'When the server hits the ball, a back-row player must not be closer to the net than the front-row player of the same column, and the players of each row must stand in the order left, middle and right. Only neighbors count: side by side in a row, and front to back in a column.',
      'After the hit everybody may go anywhere, so the setter waits for that moment and then runs to the net.',
      'By the international rules of 2025 to 2028 only the receiving team has to keep this order. The serving team may stand where it likes, so the first view shows the order of the rotation, not where your team has to stand at its own serve. Some rulebooks are separate, for example the one for US high schools (NFHS), so check the rules of your league.',
      'L plays for the middle blocker of the back row, who waits next to the court. By the international rules L may not serve, so MB1 serves in Rotation 3 and MB2 in Rotation 6, and L comes in when the other team has the serve.'],
    points: [
      'Learn the order first: S, OH1, MB1, OPP, OH2, MB2. Everybody always has the same two neighbors.',
      'OH1, OH2 and L receive in all six rotations. OH1 and OH2 learn a place on the left, in the middle and on the right, L in the middle and on the right.',
      'The setter waits where the first pass does not have to go through, and runs at the hit of the server.',
      'With the setter in front there are only two attackers there, so OPP attacks from behind the 3-meter line as well.'],
    mistakes: [
      { wrong: 'The setter starts too early and stands in front of OPP in Rotation 2.', fix: 'Stay behind OPP until the server hits the ball.' },
      { wrong: 'Players learn only a spot on the floor and are lost after the next rotation.', fix: 'Ask them before the serve: who is in front of you, and who is next to you?' }],
    easier: 'Walk through it without a ball: call a rotation, and everybody goes to the place and names the neighbors.',
    harder: 'Receive a real serve in every rotation, play the attack, and rotate only after a good first pass.',
    related: ['volleyball_w_receive', 'volleyball_pass_set_hit', 'volleyball_double_block'],
  },
  {
    id: 'amfootball_screen_pass', sport: 'american-football', slug: 'screen-pass', name: 'Running Back Screen', show: [250, 740], upright: [270, 740, 150, 505],
    title: 'Screen Pass: Running Back Screen Diagram | CourtDraw',
    description: 'The running back screen pass: a moving diagram of the drop, the rush, the linemen and the catch, with coaching points and common mistakes.',
    h1: 'Screen Pass to the Running Back, Step by Step',
    when: 'Use it against a defense that rushes the quarterback hard.',
    key: 'Blue attacks: QB, RB and five linemen (LT, LG, C, RG and RT). Red defends. The receivers are not drawn. Players without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'QB drops back, deeper than on a normal pass.' }, { do: [1, 2], say: 'One DT and one DE rush after QB, because the line lets them go.' }] },
      { soon: true, steps: [{ do: ['3a', '4a', '5a'], say: 'C, RG and RT slide to the right along the line.' }, { do: [6], say: 'RB slips out to the right, behind them.' }] },
      { steps: [{ do: [7], say: 'QB throws over the rush to RB, who catches the ball behind the line of scrimmage.' }] },
      { steps: [{ do: ['3b', '4b', '5b'], say: 'C, RG and RT go upfield to block LB and CB.' }, { do: [8], say: 'RB runs behind the blockers and then between them.' }] }],
    points: [
      'The linemen block for a moment first, so that it looks like a normal pass.',
      'RB pretends to help with the block and then slips out.',
      'QB keeps looking downfield until the throw.',
      'RB waits for the blockers and runs behind them, not past them.'],
    mistakes: [
      { wrong: 'The linemen leave at once, and the defense sees the screen.', fix: 'Block first, count to two, then go.' },
      { wrong: 'The linemen are downfield before the throw.', fix: 'Stay at the line until RB has the ball. How far a lineman may go before that depends on the rules of your league.' }],
    easier: 'Walk through it without a defense: drop, slide, throw, run.',
    harder: 'Let one defender read the play and cover RB, so that QB has to throw the ball away.',
    related: ['amfootball_double_slants', 'amfootball_inside_run', 'amfootball_flood_right'],
  },
  {
    id: 'pickleball_stacking', sport: 'pickleball', slug: 'stacking', name: 'Stacking',
    title: 'Pickleball Stacking: Diagram and Steps | CourtDraw',
    description: 'Pickleball stacking on the serve: a moving diagram of both partners on one side and where they slide after the serve, with points and mistakes.',
    h1: 'Pickleball Stacking: Where to Stand and When to Slide',
    when: 'Use it when each partner is better on one side of the court and wants to stay there.',
    key: 'Blue serves: A1 is the server, and A2 is the partner. Red receives: B1 returns, and B2 is at the kitchen line. The red players stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'A1 serves from the right side, diagonally to B1, while A2 stands on the same side.' }] },
      { steps: [{ do: [1], say: 'A1 slides to the left side.' }, { do: [2], say: 'A2 takes the right side.' }] }],
    points: [
      'The score decides who serves and from which side. Stacking does not change that.',
      'The partner of the server may stand anywhere on the own side of the net.',
      'Slide right after the serve, and be ready before the return comes.',
      'Stay back at the baseline: the return has to bounce before you hit it.'],
    mistakes: [
      { wrong: 'The wrong player serves, because the partners have changed sides.', fix: 'Remember who started on the right. With an even score that player is on the right side to serve or to receive.' },
      { wrong: 'Both partners go for the return in the middle.', fix: 'Agree before the serve who takes the ball in the middle.' }],
    easier: 'Practice only the serve and the slide, without a return.',
    harder: 'Stack on the return as well: the receiver returns and runs to the kitchen line on the other side.',
    related: ['pickleball_third_shot_drop', 'pickleball_return_and_run', 'pickleball_middle_poach'],
  },
  {
    id: 'basketball_triangle', sport: 'basketball', slug: 'triangle-offense', name: 'Triangle Offense', beside: [22, -22],
    title: 'Triangle Offense: Diagram and First Cut | CourtDraw',
    description: 'The triangle offense in basketball: a moving diagram of the first pass, the cut to the corner and the pass to the post, with coaching points.',
    h1: 'Triangle Offense: The First Pass and Cut',
    when: 'Use it with a team that passes well and wants everybody to touch the ball.',
    key: 'Blue attacks: PG and SG start at the top, SF and PF are on the wings, and C is in the post. The defenders are not drawn. PF stands still here.',
    beats: [
      { steps: [{ do: [0], say: 'PG passes to SF on the wing.' }] },
      { steps: [{ do: [1], say: 'PG cuts past SF to the corner: corner, wing and post are the triangle now.' }, { do: [2], say: 'SG moves to the middle of the top.' }] },
      { steps: [{ do: [3], say: 'SF passes to C in the post.' }] }],
    points: [
      'Keep the three players of the triangle about 15 feet apart, so that one defender cannot guard two of them.',
      'C shows a big target and seals the defender before the pass comes.',
      'SF looks at C first, then at PG in the corner, then at SG at the top.',
      'When C has the ball, SF and PG cut or move to an open spot.'],
    mistakes: [
      { wrong: 'PG stays on the way to the corner and stands too close to SF.', fix: 'Run all the way to the corner.' },
      { wrong: 'Everybody waits for a fixed play.', fix: 'Look at the defenders: the pass goes to the player they leave open.' }],
    easier: 'Play it three against nobody on one side: pass, cut, pass to the post, change places.',
    harder: 'Add defenders who deny the pass to C, so that SF has to find SG and start the triangle on the other side.',
    related: ['basketball_horns', 'basketball_pick_and_roll', 'basketball_give_and_go'],
  },
  {
    id: 'icehockey_131_power_play', sport: 'ice-hockey', slug: '1-3-1-power-play', name: '1-3-1 Power Play', show: [560, 960], beside: [-22, 22],
    title: '1-3-1 Power Play: Hockey Diagram and Steps | CourtDraw',
    description: 'The 1-3-1 power play in hockey: a moving diagram of the passes across the top and the shot from the slot, with coaching points and mistakes.',
    h1: '1-3-1 Power Play, Step by Step',
    when: 'Use it on a 5-on-4 when you have a player with a quick shot in the slot.',
    key: 'Blue has one more player: D at the point, LW, C and RW across the middle, and F in front of the net. Red defends with four players in a box and the goalie, who stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'D passes to LW at the boards.' }] },
      { steps: [{ do: [1], say: 'LW passes back to D.' }] },
      { steps: [{ do: [2], say: 'D passes to RW on the other side.' }] },
      { steps: [{ do: [3], say: 'C moves toward RW, into the gap between the defenders.' }] },
      { steps: [{ do: [4], say: 'RW passes to C.' }] },
      { steps: [{ do: [5], say: 'C shoots at once, while F stands in front of the goalie.' }] }],
    points: [
      'Move the puck faster than the box can move.',
      'LW and RW are ready to shoot as well, so that a defender has to come out to them.',
      'C keeps the stick on the ice and stays in the gap between the four defenders.',
      'F blocks the view of the goalie and looks for the rebound.'],
    mistakes: [
      { wrong: 'Every pass goes around the outside, and the box never has to move.', fix: 'Look for C in the middle after every pass.' },
      { wrong: 'D shoots or passes into a defender, and red skates away with the puck.', fix: 'D is the last player back: pass only through an open lane.' }],
    easier: 'Play it without defenders and call the name before every pass.',
    harder: 'Let the box move and take C away, so that RW has to shoot or play the puck back to D.',
    related: ['icehockey_umbrella', 'icehockey_212_forecheck', 'icehockey_2_on_1'],
  },
  {
    id: 'icehockey_122_trap', sport: 'ice-hockey', slug: 'neutral-zone-trap', name: 'Neutral Zone Trap: 1-2-2', show: [330, 860], beside: [22, -22],
    title: 'Neutral Zone Trap: The 1-2-2, Step by Step | CourtDraw',
    description: 'The 1-2-2 neutral zone trap in hockey: a moving diagram of how the first forward steers the puck to the boards and how the others close the ice.',
    h1: 'Neutral Zone Trap: How the 1-2-2 Works',
    when: 'Use it to slow down a team that is fast with the puck, for example when you are ahead.',
    key: 'Blue defends: C goes first, LW and RW are the second line, and the two D are the third. Red comes out of its own zone. Red players without a line stand still here.',
    beats: [
      { steps: [{ do: [0], say: 'Red D skates up the ice with the puck.' }, { do: [1], say: 'C comes from the middle and steers red D to the boards.' }] },
      { steps: [{ do: [2], say: 'Red D passes to RW at the boards.' }] },
      { soon: true, steps: [{ do: [3], say: 'LW goes to red RW and closes the boards before the center line.' }, { do: [4], say: 'RW moves to the middle and takes that pass away.' }, { do: [5, 6], say: 'Both D move across: one stands behind LW, the other one guards the middle.' }] }],
    points: [
      'C comes from the inside, so that only the way along the boards is open.',
      'C does not chase behind the net: the trap needs everybody in front of the puck.',
      'LW goes when the pass is on its way, not before.',
      'Everybody keeps the stick on the ice in the passing lanes.'],
    mistakes: [
      { wrong: 'C goes straight at the puck, and red D passes through the middle.', fix: 'Skate a curve from the inside and leave only the boards open.' },
      { wrong: 'LW and RW both go to the puck.', fix: 'One goes to the boards, the other one goes to the middle.' }],
    easier: 'Walk through it without a pass: a coach carries the puck to one side, and everybody takes the right spot.',
    harder: 'Let red choose the side, pass back and try the other one.',
    related: ['icehockey_212_forecheck', 'icehockey_breakout', 'icehockey_131_power_play'],
  },
];

const addressOf = p => `/plays/${p.sport}/${p.slug}/`;
// The address of the page of a play: its own, or the short one every play has.
const pageOf = id => { const p = PLAY_PAGES.find(p => p.id === id); return p ? addressOf(p) : null; };

module.exports = { UPDATED, PLAY_PAGES, addressOf, pageOf };
