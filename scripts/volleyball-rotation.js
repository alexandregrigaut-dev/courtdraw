// The six rotations of the 5-1, the 6-2 and the 4-2: the order of each rotation, and who
// stands where in serve receive. The serving team is free to stand anywhere (FIVB rules
// 2025-2028, 7.4). The pages of these systems are made from this by play-pages.mjs.
//
// Places in metres, seen by the team: from the left sideline (0 to 9) and from
// the net (0 to 9). On the board the team has the right half of the court.
// tests/rotation.mjs checks every place against the rule of overlapping:
//   - a player of the back row is not closer to the net than the player of the
//     front row in the same column (zone 5 behind 4, 6 behind 3, 1 behind 2);
//   - in each row the players stand in the order left, middle, right.
const ZONES = { 1: [7.4, 9.5], 2: [7.4, 1.3], 3: [4.5, 1.3], 4: [1.6, 1.3], 5: [1.6, 6.4], 6: [4.5, 6.4] }, BENCH = [-0.85, 7.4];
const onBoard = ([left, net]) => [Math.round(500 + net * 430 / 9), Math.round(515 - left * 430 / 9)], isMiddle = label => /^MB/.test(label);

// `order`: zone 1 to 6 in the first rotation. After a rotation zone 1 has the player of zone 2, and so on.
// `receive`: the places of the six rotations. `target`: where the setter sets from. `words`: what the page says.
function system({ labels, order: first, receive, target, words }) {
  const inZone = (r, z) => first[(z + r - 2) % 6], libero = labels.includes('L');
  return { labels, first, rotations: receive.map((places, i) => {
    const r = i + 1, front = [4, 3, 2].map(z => inZone(r, z)), setters = labels.filter(l => /^S\d?$/.test(l)), zoneOf = l => [1, 2, 3, 4, 5, 6].find(z => inZone(r, z) === l);
    const order = {}; for (let z = 1; z <= 6; z++) { const who = inZone(r, z); order[libero && isMiddle(who) && z > 4 ? 'L' : who] = ZONES[z]; }
    // `row`: in front, in the back, the libero, or out of the court for now.
    const row = at => labels.map(l => (!at[l] ? 'out' : l === 'L' ? 'libero' : front.includes(l) ? 'front' : 'back')), all = at => labels.map(l => onBoard(at[l] || BENCH));
    const setter = places.sets || 'S', zone = zoneOf(setter), from = places[setter];
    return { order: all(order), receive: all(places), rows: { order: row(order), receive: row(places) }, run: [from, ...(places.way || []), ...(from === target ? [] : [target])].map(onBoard),
      zone, ...(setters.length > 1 && { setter: labels.indexOf(setter) }), ...words({ r, front, zone, setter, where: places.where, server: inZone(r, 1), next: inZone(r, 2) }) };
  }) };
}

const five = system({
  labels: ['S', 'OH1', 'OH2', 'MB1', 'MB2', 'OPP', 'L'], order: ['S', 'OH1', 'MB1', 'OPP', 'OH2', 'MB2'], target: [6, 0.9],
  receive: [
    { OPP: [1.2, 1.5], MB1: [3.4, 1], OH1: [7.1, 5.6], OH2: [1.7, 6.1], L: [4.5, 6.3], S: [8.4, 7], way: [[8.5, 3.5]], where: 'S waits behind OH1, near the right sideline' },
    { OH2: [1.7, 5.6], OPP: [4.4, 1], MB1: [8, 1], L: [4.4, 6.2], S: [5.9, 2.6], OH1: [7.3, 6.2], where: 'S stands just behind OPP, between L and OH1' },
    { MB2: [0.9, 1], OH2: [1.9, 5.5], OPP: [7.8, 1], S: [3.2, 2.6], OH1: [4.5, 6.2], L: [7.3, 6.2], where: 'S stands behind MB2, to the left of OH1' },
    { S: [1.4, 0.9], MB2: [3, 2.4], OH2: [7.2, 5.6], OH1: [1.7, 6.1], L: [4.5, 6.3], OPP: [8.4, 7.4], where: 'S is at the net already, to the left of MB2' },
    { OH1: [1.7, 5.6], S: [4.4, 0.9], MB2: [8, 1.1], L: [4.4, 6.2], OPP: [5.9, 8], OH2: [7.3, 6.2], where: 'S is at the net already, between OH1 and MB2' },
    { MB1: [0.9, 1.1], OH1: [1.9, 5.5], S: [7.6, 0.9], OPP: [3.1, 8], OH2: [4.5, 6.2], L: [7.3, 6.2], where: 'S is at the net already, to the right of OH1' },
  ],
  words: ({ r, front, zone, where, server, next }) => {
    const many = front.includes('S') ? 'two' : 'three', line = `Front row: ${front[0]}, ${front[1]} and ${front[2]}. The setter has ${many} attackers in front.`;
    return { line, say: { order: `Rotation ${r}, the order: ${server} serves. ${line} Next, everybody moves one place clockwise, and ${next} serves.`, receive: `Rotation ${r}: ${where}${many === 'three' ? ', and runs to the net' : ''}. ${line}` },
      text: `S is in the ${zone === 1 || zone > 4 ? 'back' : 'front'} row, in zone ${zone}. ${line} In serve receive ${where}.` };
  },
});

// In both of these everybody has a partner three zones away, so the second half of
// the rotations is the first half with the partners in each other's places.
const twice = (half, pairs) => [...half, ...half.map(places => {
  const other = l => pairs.flatMap(([a, b]) => [[a, b], [b, a]]).find(([a]) => a === l)?.[1] || l;
  return Object.fromEntries(Object.entries(places).map(([k, v]) => [other(k), k === 'sets' ? other(v) : k === 'where' ? v.replace(/\b[A-Z]{1,2}\d\b/g, other) : v]));
})];
const TO_SIX = [6, 0.9], MIDDLE = [4.5, 0.9];
const six = system({
  labels: ['S1', 'S2', 'OH1', 'OH2', 'MB1', 'MB2', 'L'], order: ['S1', 'OH1', 'MB1', 'S2', 'OH2', 'MB2'], target: TO_SIX,
  receive: twice([
    { sets: 'S1', S2: [1.2, 1.5], MB1: [3.4, 1], OH1: [7.1, 5.6], OH2: [1.7, 6.1], L: [4.5, 6.3], S1: [8.4, 7], way: [[8.5, 3.5]], where: 'S1 hides behind OH1 on the right' },
    { sets: 'S1', OH2: [1.7, 5.6], S2: [4.4, 1], MB1: [8, 1], L: [4.4, 6.2], S1: [5.9, 2.6], OH1: [7.3, 6.2], where: 'S1 is one step behind S2, a little to the right' },
    { sets: 'S1', MB2: [0.9, 1], OH2: [1.9, 5.5], S2: [7.8, 1], S1: [3.2, 2.6], OH1: [4.5, 6.2], L: [7.3, 6.2], where: 'S1 is on the left, close behind MB2' },
  ], [['S1', 'S2'], ['OH1', 'OH2'], ['MB1', 'MB2']]),
  words: ({ r, front, zone, setter, where, server, next }) => {
    const line = `Front row: ${front[0]}, ${front[1]} and ${front[2]}, and all three can attack.`;
    return { line, say: { order: `Rotation ${r}, the order: ${server} serves, and ${setter} sets from the back row. ${line} After the next rotation ${next} serves.`, receive: `Rotation ${r}: ${where}, and runs to the net at the hit. ${line}` },
      text: `${setter} sets, from zone ${zone} in the back row. ${line} In serve receive ${where}.` };
  },
});
const four = system({
  labels: ['S1', 'S2', 'A1', 'A2', 'A3', 'A4'], order: ['S2', 'A1', 'A2', 'S1', 'A3', 'A4'], target: MIDDLE,
  receive: twice([
    { sets: 'S1', S1: [0.9, 0.9], A2: [1.9, 4.6], A1: [7.1, 4.6], A4: [4.5, 5.2], A3: [2.9, 7.2], S2: [6.1, 7.2], where: 'S1 waits at the net on the left and slides to the middle' },
    { sets: 'S1', S1: MIDDLE, A3: [1.9, 4.6], A2: [7.1, 4.6], S2: [4.5, 5.2], A4: [2.9, 7.2], A1: [6.1, 7.2], where: 'S1 is in the middle of the net already and stays there' },
    { sets: 'S1', S1: [8.1, 0.9], A4: [1.9, 4.6], A3: [7.1, 4.6], A1: [4.5, 5.2], S2: [2.9, 7.2], A2: [6.1, 7.2], where: 'S1 waits at the net on the right and slides to the middle' },
  ], [['S1', 'S2'], ['A1', 'A3'], ['A2', 'A4']]),
  words: ({ r, front, zone, setter, where, server, next }) => {
    const [a, b] = front.filter(l => l !== setter), line = `${setter} sets, and ${a} and ${b} attack at the net.`;
    return { line, say: { order: `Rotation ${r}, the order: ${server} serves. ${line} One rotation later it is the turn of ${next} to serve.`, receive: `Rotation ${r}: ${where}. ${line}` },
      text: `Front row: ${front[0]}, ${front[1]} and ${front[2]}. ${line} In serve receive ${where}.` };
  },
});
module.exports = { SYSTEMS: { '5-1': five, '6-2': six, '4-2': four } };
