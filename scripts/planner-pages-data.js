// The words of the five pages for coaches who look for a planner, and of the guide
// "How to Plan a Training Session". planner-pages.mjs makes the pages from them.
//
// The trainings (names, minutes, notes) are in src/example-trainings.json, where the app
// takes them from as well. In a text, [[id]] is the name of a play with a link to its page,
// {n} and {n!} are the number of plays of the sport as a figure and as a word, {sports} is
// the number of sports with plays, {free} the number of plays in each sport that move for
// everybody, as a word. None of them is ever typed here.
// Under the table of every training.
const EARLY = 'Stop each part one minute early. You need it to change groups and move the cones.';
const PRO = 'Every ready-made play moves, and all your own plays in up to 5 steps.';
const PAGES = [
  {
    key: 'futsal', address: '/futsal-session-planner/', name: 'Futsal session planner', sport: 'Futsal', court: 'futsal', training: 'futsal-pivot', play: 'futsal_pivot_lay_off', plays: '/plays/#futsal',
    title: 'Futsal Session Planner: Free 60-Minute Plan | CourtDraw',
    description: 'Plan a futsal training session with pivot plays, kick-ins and pressing, all drawn for you. Set the minutes, start the clock, print or send it. Free.',
    h1: 'Futsal Session Planner', line: 'Most session planners are made for football. This one has a futsal court and {n!} futsal moves. Set the minutes and start the clock.',
    plan: 'Plan My Free Training', free: 'One training is free. No account, no card.', open: 'Open This Training',
    example: ['A 60-minute futsal training: play through the pivot', 'For ten players, two of them goalkeepers. The pivot holds the ball, somebody else scores. The first two moves are free to watch.'],
    own: [
      { h2: 'Plan it differently from football', facts: [
        ['There is no offside.', 'A player may wait at the far post, so practise that run in nearly every training.'],
        ['Four seconds.', 'Kick-ins, corners, free kicks and the goalkeeper’s throw all have this limit. Count aloud from the first minute, also in the warm-up.'],
        ['The court is small.', 'Two touches are often enough, and the usual way to stop the ball is with the sole.'],
        ['Short and fast.', 'Players change all the time in a match, so plan short, hard parts with a rest in between, and not one long run.']] },
      { h2: 'Ten players, one court', text: ['Use both goals. One group works on each half, with its own goalkeeper: three players on the move, one who waits and then changes in.'], facts: [
        ['Pivot Lay-Off:', 'after the shot, everybody moves one place on. The one who waited passes first.'],
        ['Kick-In Routine:', 'one half kicks in from the left, the other from the right. Change after four minutes.'],
        ['Only one goal free?', 'Let the second group keep the ball in a small square, and change every four minutes.']] }],
    gives: ['One training, as many changes as you like, and all {n!} futsal moves as drawings. The Pivot Lay-Off and the Give-and-Go Down the Line move. Clock, link and print included.',
      `Trainings for the whole season, on all your devices. ${PRO} €6 a month (about £5) or €49 a year, after 7 days free with a card.`],
    faq: [
      ['Which system should I train first, 2-2 or 3-1?', 'The 2-2 is easier to learn: two behind, two in front. Take the 3-1 when you have a pivot who can hold the ball with a defender behind. The training above is made for that player.'],
      ['What if I have no second goalkeeper?', 'Let an outfield player stand in goal and change after every part. Or play the game with two small goals and without goalkeepers.'],
      ['Can I send the training to the players beforehand?', 'Yes. Send the link to the group. It opens without an account, and the {free} free moves play on every phone.'],
      ['Can I change the training for next week?', 'Yes, as often as you like. Swap the Kick-In Routine for the Futsal Corner Routine or for Press the First Pass, and you have a new training in a minute.']],
  },
  {
    key: 'volleyball', address: '/volleyball-practice-planner/', name: 'Volleyball practice planner', sport: 'Volleyball', court: 'volleyball', training: 'volleyball-attack', play: 'volleyball_pass_set_hit', plays: '/plays/#volleyball',
    title: 'Volleyball Practice Planner + Free 1-Hour Plan | CourtDraw',
    description: 'Plan a volleyball practice with plays and rotations that are already drawn. See a 1-hour plan for beginners, then make your own. Print or share it. Free.',
    h1: 'Volleyball Practice Planner', line: 'Gym time is short. Set the minutes for serve receive, attack and the game, and let the clock show you when to move on.',
    plan: 'Plan My Free Training', free: 'One training is free. No account, no card.', open: 'Open This Training',
    example: ['A 1-hour volleyball practice plan for beginners', 'For twelve players and one net. Everything leads to one goal: three touches that end in an attack. Pass, Set, Hit moves for free, so the team can see who runs when.'],
    own: [
      { h2: 'Is it their very first practice?', text: ['Leave the hitting out. A new player has to do three things at once: watch the ball, run and decide. Take one away.'], facts: [
        ['Warm-up:', 'catch and throw only.'],
        ['W Serve Receive:', 'catch the ball instead of passing it, and check if everybody stands in the right place.'],
        ['Pass, Set, Hit:', 'the third player catches the ball in the air and throws it over the net.'],
        ['Free Ball:', 'play only the call. Everybody shouts “Free!” and steps back from the net.'],
        ['Game:', 'throwing and catching counts as a touch.']], after: ['Next week, turn one catch back into a real pass.'] },
      { h2: 'Which rotation comes after this?', text: ['Once the three touches work, your team needs an order. Put one of these into your next practice. Each page shows all six rotations.'],
        table: [['Step', 'Rotation', 'When'],
          ['1', '[[volleyball_42_rotation]]', 'The first real system. One of the two setters is always at the net'],
          ['2', '[[volleyball_51_rotation]] (free to tap through)', 'One player sets in every rotation'],
          ['3', '[[volleyball_62_rotation]]', 'Two good setters who can also attack']] }],
    gives: ['One training to change and use again, all {n!} volleyball plays as drawings, and Pass, Set, Hit in motion. On its own page you can tap through the 5-1 Rotation. The clock, the link and the print come with it.',
      `As many trainings as you like, on all your devices. ${PRO} €6 a month (about $7) or €49 a year, after 7 days free with a card.`],
    faq: [
      ['What should a 1-hour volleyball practice include?', 'A short warm-up with the ball, one part for the first pass, one for the attack, a break and a game. Give the game at least ten minutes. Two skills are enough for one hour.'],
      ['How do I teach volleyball to beginners?', 'Let them catch before they pass. Throw the ball instead of serving it, and use a high, slow ball. When the feet are in the right place, take the catch away.'],
      ['Can I use it with only eight players?', 'Yes. Play 4-on-4 on a smaller court. In W Serve Receive, use three passers and a setter.'],
      ['Can I save the plan as a PDF?', 'Yes. Choose Print, then save it as a PDF. It is one page, with the minutes, your notes and a small drawing of every play.']],
  },
  {
    key: 'basketball', address: '/basketball-practice-planner/', name: 'Basketball practice planner', sport: 'Basketball', court: 'basketball_half', training: 'basketball-layup', play: 'basketball_give_and_go', plays: '/plays/#basketball',
    title: 'Basketball Practice Planner: Free, No Account | CourtDraw',
    description: 'Plan your basketball practice with plays that are already drawn. Set the minutes, run the clock in the gym, print it or send a link. First training free.',
    h1: 'Basketball Practice Planner', line: 'Pick from {n} basketball plays, set the minutes and walk into the gym with a plan. Your phone shows what comes next and how much time is left.',
    plan: 'Plan My Free Training', free: 'One training is free. No account, no card.', open: 'Open This Training',
    example: ['A 60-minute training: pass, cut, layup', 'For ten players and one hoop. One idea runs through the hour: you get open after the pass, not with the dribble. Give and Go moves for free, so you can show it to the team on your phone.'],
    own: [
      { h2: 'Ten players, one hoop', facts: [
        ['Give and Go:', 'make two lines, one on each side of the top. The sides take turns, and after the layup you rebound and join the other line.'],
        ['Backdoor Cut:', 'two groups of three, one on each wing, take turns at the hoop. The other four throw bounce passes in pairs at half court. Every two minutes, change four players.'],
        ['5-Out Pass and Cut:', 'five play, five count the passes out loud. Change after one minute.'],
        ['More than ten?', 'Keep the groups small and change faster, before you make the lines longer.']] },
      { h2: 'Same hour, different goal', text: ['Keep the warm-up, the break, the game and the talk. Only change the three plays in the middle. They fill 32 minutes each time.'],
        table: [['Goal', 'Play 1', 'Play 2', 'Play 3'],
          ['Beat a zone (from age 12)', '[[basketball_23_zone]], 10', '[[basketball_beat_zone]], 12', '[[basketball_pass_and_cut]], 10'],
          ['Play fast (needs the whole court)', '[[basketball_press_break]], 12', '[[basketball_3_on_2]], 10', '[[basketball_give_and_go]], 10'],
          ['The day before a game', '[[basketball_baseline_box]], 10', '[[basketball_sideline_line]], 10', '[[basketball_pick_and_roll]], 12']], minutes: true }],
    gives: ['One training that you can change as often as you like, all {n} basketball plays as drawings, and Give and Go and Pick and Roll in motion. The clock, the link and the print are included.',
      `Trainings for the whole season, on all your devices. ${PRO} €6 a month (about $7) or €49 a year, after 7 days free with a card.`],
    faq: [
      ['How do I build a basketball practice plan?', 'Choose one goal. Give the scrimmage its minutes first. Then pick two or three plays for the goal, start with the easiest one, and add a warm-up and a break. If the minutes don’t fit, take out a play and not the scrimmage.'],
      ['Is there a template I can print?', 'Yes. Open the training above, or make your own, and print it or save it as a PDF. It is one page, with the minutes, the notes and a small drawing of every play.'],
      ['Does this training work for young kids?', 'Take one play out and give the others more time. Each play page has an easier version. For Give and Go that means no defender, only a cone.'],
      ['Can my assistant coach see the plan?', 'Yes. Send the link by text or email. It opens in the browser without an account, and your assistant can run the clock too.']],
  },
  {
    key: 'main', address: '/training-session-planner/', name: 'Training session planner', training: 'tennis-doubles', play: 'tennis_doubles_poach', plays: '/plays/',
    title: 'Free Training Session Planner for Any Sport | CourtDraw',
    description: 'Plan a training or practice in minutes: add plays, set the time for each part, start the clock on court. Print it or send a link. Free, no account.',
    h1: 'Free Training Session Planner', line: 'Put your plays, a warm-up and breaks in order. Give each part its minutes. Then press Start and coach from your phone.',
    plan: 'Plan My Free Training', free: 'One training is free. No account, no card.', open: 'Open This Training',
    before: [
      { h2: 'From an empty page to the court', steps: [
        'Choose the length, from 30 to 120 minutes.',
        'Add plays from {sports} sports, or your own. Add a warm-up, a break, a game or a talk.',
        'Set the minutes. You always see how much time is left.',
        'Press Start. You see one part at a time: the drawing, your note and the clock. Next brings the next one.'],
        after: ['Another coach takes the group? Send the link. It opens without an account. Do you like paper? Print the plan on one page, with a small drawing of every play, or save it as a PDF.'] },
      { h2: 'A template for any sport', id: 'template', text: ['Not sure how long each part should be? Start with these minutes and change them. They are a starting point, not a rule.'],
        numbers: [['Part', '30 min', '45 min', '60 min', '90 min'], ['Warm-up', 5, 7, 8, 12], ['The new thing, without pressure', 8, 12, 16, 24], ['The same thing, against opponents', 7, 10, 14, 20], ['Break', 1, 2, 2, 4], ['Game', 8, 12, 16, 24], ['Talk', 1, 2, 4, 6]],
        after: ['Two habits help with every plan. Put the new thing early, while everybody is fresh. And give the game its minutes first, because it is the part that gets cut when you run late.'] }],
    example: ['Example: 60 minutes of tennis doubles', 'For four players on one court. The goal: get to the net at the right moment. Both plays with a serve move for free.'],
    own: [{ h2: 'Start with a plan for your sport', planners: true, after: ['Your sport is not here? The planner has ready-made plays for {sports} sports, and you can add parts with your own words for any other.'] }],
    gives: [['One training, and you can change it as often as you like', 'Every ready-made play as a drawing; {free} in each sport move', 'The clock on court, the link and the print', 'No end date'],
      ['As many trainings as you like, on all your devices', 'Every ready-made play moves, and all your own plays in up to 5 steps', '€6 a month or €49 a year, after 7 days free with a card']], givesWords: ['What is free', 'What Pro adds'],
    faq: [
      ['Where is my training saved?', 'In this browser, on this device. You don’t need an account for it. If you clear the data of your browser, it is gone. With Pro your trainings are on all your devices.'],
      ['Can I make a second one for free?', 'One at a time. You can change your training every week, or delete it and start a new one. For a whole season of trainings there is Pro.'],
      ['Can another coach use my plan?', 'Yes. Send the link. The other coach sees every part, the minutes and your notes, and can press Start on their own phone, without an account.'],
      ['How many parts can a training have?', 'Up to 20. For one hour, five to eight are enough. Every change takes time too.']],
  },
  {
    key: 'football', address: '/football-session-planner/', name: 'Football training session planner', short: 'Football session planner', sport: 'Football', court: 'football_half', training: 'football-wing', play: 'football_overlap_left', plays: '/plays/#football',
    title: 'Free Football Training Session Planner | CourtDraw',
    description: 'Football session planner with {n} ready-made moves, minutes for every part and a clock for the pitch. Print it or send a link. Free, no account.',
    h1: 'Football Training Session Planner', line: 'Choose your moves, give them minutes and take the training to the pitch on your phone. You see the drawing, your coaching note and the time left.',
    plan: 'Plan My Free Training', free: 'One training is free. No account, no card.', open: 'Open This Training',
    example: ['A 60-minute training: attack down the wing', 'For 12 players on half a pitch. The ball goes wide, a runner goes past, and the last pass stays on the ground. The Overlapping Full-Back moves for free.'],
    own: [
      { h2: '8, 12 or 18 players came?', text: ['You plan for twelve, and it rains, or everybody brings a friend. The minutes stay. Only the groups change.'],
        table: [['Part', '8 players', '12 players', '18 players'],
          ['4v2 Rondo', 'One square. Two players pass to each other beside it and come in after a minute', 'Two squares', 'Three squares'],
          ['Overlapping Full-Back', 'One wing', 'Both wings play at the same time, each into its own small goal, with a line of cones down the middle', 'Two groups on the wings, and a third keeps the ball in a rondo. Change every four minutes'],
          ['Cut-Back from the Byline', 'One winger, two runners, the others collect the balls and change', 'Six at the goal, the other six play 4v2. Change after five minutes', 'Three groups of six: one at the goal, two in the rondo. Change every three minutes'],
          ['Game', '4v4, a goal from wide counts double', '6v6, one of the six in goal', 'Three teams of six. The third team stands in the wide lanes and plays with whoever has the ball. Change every five minutes']] },
      { h2: 'Easier or harder, without a new drill', facts: [
        ['4v2 Rondo.', 'Too hard: make the square larger. Too easy: one touch, or two points for a pass through the middle.'],
        ['Overlapping Full-Back.', 'Too hard: take the defender away. Too easy: the winger decides, pass or go inside.'],
        ['Cut-Back from the Byline.', 'Too hard: dribble round a cone, then cut it back. Too easy: a midfielder chases the runner.']], after: ['Write the one you expect to need into your note. Then you have it on the pitch.'] }],
    gives: ['One training, changed as often as you like, with all {n} football moves as drawings. The Overlapping Full-Back and the Give-and-Go move. You get the clock, the link and the print.',
      `A training for every day on the pitch, on all your devices. ${PRO} €6 a month (about £5) or €49 a year, after 7 days free with a card.`],
    faq: [
      ['How do I plan a football training session?', 'Start with what went wrong in the last match, and choose one thing. Warm up with the ball, practise that thing without pressure, then with opponents, and finish with a game that rewards it. In the training above the game gives double goals for a pass from wide.'],
      ['Is this session planner really free?', 'One training is free for as long as you want, with the clock, the link and the print. A second training at the same time needs Pro.'],
      ['Does it work for soccer?', 'Yes, it is the same pitch and the same moves. Only some words on this page are British.'],
      ['Can I draw my own exercise?', 'Yes. Draw it on the board, save it and add it to the training. Three saved drawings are free.']],
  },
];
// The guide answers "how do I plan a training?"; the pages above are the tool.
const GUIDE = {
  address: '/guides/how-to-build-a-training-session-plan/', training: 'netball-centre-pass', play: 'netball_centre_pass', plays: '/plays/#netball',
  title: 'How to Plan a Training Session in 5 Steps | CourtDraw',
  description: 'How to plan a training session: one goal, the right order, honest minutes, a note for each part. With a netball example, from first draft to final plan.',
  badge: 'Training planning', h1: 'How to Plan a Training Session',
  top: ['A plan is more than a list of drills. It has one goal, an order, and minutes for every part, so that another coach could run it without you.',
    'This guide shows how to think about it, in five steps and with one complete example. Paper and a pencil are enough. If you want to start right away, open the <a href="/training-session-planner/">free training session planner</a>.'],
  plan: 'Plan My Free Training', see: 'See the example', open: 'Open This Training',
  steps: [
    ['Step 1: Choose one goal', 'Think of your last match. What went wrong more than once? Take one thing, and finish this sentence:', '“After this training, my players can ___.”',
      '“Work on passing” is not a goal, because you can’t see when you have reached it. “Find a free player with the first pass” is one. You can watch for it, and your players understand it.',
      'You noticed five things? Write the other four down. They are your next four trainings.'],
    ['Step 2: Put the new thing early', 'Players learn best while they are fresh, so the new thing comes straight after the warm-up. Show it once without opponents. Then add a little pressure. Then let them use it in a game.',
      'The warm-up can help already. If the goal is a first pass, warm up with passes and not with laps.', '<strong>Check:</strong> does every part lead to the same goal? A good drill that belongs to another goal can wait for another day.'],
    ['Step 3: Give the game its minutes first', 'The game at the end is the part that gets cut when you run late. It is also the part where you see if the training worked. So start your sums there: first the minutes for the game, then the new thing, then the rest.',
      'Be honest with the minutes. Players drink, collect balls and change groups, and all of it takes time. If your parts add up to more than you have, take one out. Don’t make all of them a little shorter and hope.',
      'Not sure how long each part should be? Take the minutes from <a href="/training-session-planner/#template">our template for 30, 45, 60 or 90 minutes</a> and change them.'],
    ['Step 4: Write one short note for each part', 'On the court you have no time to read. So write one line for each part: what the players do, or the one thing you watch for. “Break at an angle, hand out” is a good note. Half a page is not.',
      'Add a second line if you can: how to make it easier, and how to make it harder. Then you don’t have to invent it while everybody waits.', '<strong>Check:</strong> could a colleague run this training with your notes alone?'],
    ['Step 5: After training, write three lines', 'Do it before you go home:', ['What worked?', 'Which part was too long or too short?', 'What do we repeat next time?'],
      'Keep the plan and change it, instead of starting with an empty page every week. The second time, your minutes will fit better.']],
  example: 'Example: a 60-minute netball training session',
  before: ['The match on Saturday: our own centre pass got lost again and again. Fourteen players come to training, and we have one court for an hour.', '<strong>The goal:</strong> after this training, we reach the circle from our own centre pass.',
    'This is the first draft. Everything in it is useful. Together it takes 79 minutes.'],
  draft: [['First draft', 'Minutes', 'What happens to it', 'Final plan'], ['Warm-up', 10, 'Passing in threes instead of laps', 8], ['[[netball_centre_pass]]', 15, 'The new thing, so it stays at the front', 14],
    ['[[netball_circle_feed]]', 12, 'The next pass after it. Both circles are used, so nobody waits long', 10], ['[[netball_goal_line_throw_in]]', 10, 'Another goal. It moves to next week', 0], ['Water break', 2, 'Stays', 2],
    ['[[netball_defend_centre_pass]]', 10, 'The same pass, now with pressure', 8], ['Game, 7v7', 15, 'Got its minutes first, and loses only one', 14], ['Talk', 5, 'One question is enough', 4], ['Together', 79, '', 60]],
  between: ['The biggest step was to take one drill out. Ten minutes were free at once. Only then did we make the other parts a little shorter.', 'This is the finished plan, with one note for each part.'],
  after: ['Look at the game. It has one extra rule, and the rule is the goal of the day. You don’t have to shout “centre pass!” for fourteen minutes. The score does it for you.',
    'Three lines after training could look like this: “GA was free more often than WA. Feed the Circle needed more time. Next week: Goal-Line Throw-In, and the centre pass again in the warm-up.”'],
  card: ['The five steps on one card', 'One goal: “After this training, my players can ___.”', 'The new thing early, while everybody is fresh.', 'Minutes for the game first. Too much? Take a part out.', 'One short note for each part.', 'Three lines after training.'],
  tool: ['Do it with the free planner', 'The CourtDraw planner adds up the minutes while you build, and shows how much time is left. You put in ready-made plays from {sports} sports, your own plays, a warm-up, breaks and a game. On court your phone shows one part at a time, with the drawing, your note and the clock. Send the plan to another coach by link, or print it on one page.', 'One training is free, without an account.'],
  faq: [
    ['How long should each part of a training be?', 'It depends on your time and your goal. As a start, give the game about a quarter of the training, and the goal of the day about half, in two or three parts. The template on the planner page has minutes for 30, 45, 60 and 90.'],
    ['How many drills do I need for one hour?', 'Two or three that belong to the same goal. Every new drill has to be explained and set up. Fewer drills mean more time with the ball.'],
    ['What do I do when training runs late?', 'Leave out a drill, not the game. Decide before training which part you would drop, and mark it in your plan.'],
    ['Do I need an app to plan a training?', 'No. Paper works. A planner helps when you want to see the minutes add up, run a clock on court, or hand the plan to somebody else.']],
  related: [['/training-session-planner/', 'Free training session planner'], ['/basketball-practice-planner/', 'Basketball practice planner'], ['/football-session-planner/', 'Football training session planner'], ['/volleyball-practice-planner/', 'Volleyball practice planner'], ['/futsal-session-planner/', 'Futsal session planner'],
    ['/netball-tactics-board/', 'Netball tactics board'], ['/match-day/netball/', 'Fair minutes for a netball match (Match Day)'], ['/guides/how-to-plan-a-junior-tennis-lesson/', 'Plan a junior tennis lesson']],
};
// The order of their names in a line: the one for any sport first.
const ORDER = ['main', 'basketball', 'football', 'volleyball', 'futsal'];

// A line on another page that leads to the planner of a sport; nothing for a sport without one.
const plannerLine = (sport, line) => { const p = PAGES.find(x => x.sport && x.sport.toLowerCase() === sport); return p ? line(p.address) : ''; };

// The day the words changed last, for the map of the site.
const UPDATED = '2027-01-01';

module.exports = { EARLY, PAGES, ORDER, GUIDE, UPDATED, plannerLine };
