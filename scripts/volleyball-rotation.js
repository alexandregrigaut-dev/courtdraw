// The six rotations of the 5-1: the order of each rotation, and who stands where in
// serve receive. The serving team is free to stand anywhere (FIVB rules 2025-2028, 7.4).
// /plays/volleyball/5-1-rotation/ is made from this by play-pages.mjs.
//
// Places in metres, seen by the team: from the left sideline (0 to 9) and from
// the net (0 to 9). On the board the team has the right half of the court.
// tests/rotation.mjs checks every place against the rule of overlapping:
//   - a player of the back row is not closer to the net than the player of the
//     front row in the same column (zone 5 behind 4, 6 behind 3, 1 behind 2);
//   - in each row the players stand in the order left, middle, right.
const LABELS = ['S', 'OH1', 'OH2', 'MB1', 'MB2', 'OPP', 'L'];
// Zone 1 to 6 in the first rotation. After a rotation zone 1 has the player of zone 2, and so on.
const ORDER = ['S', 'OH1', 'MB1', 'OPP', 'OH2', 'MB2'];
const ZONES = { 1: [7.4, 9.5], 2: [7.4, 1.3], 3: [4.5, 1.3], 4: [1.6, 1.3], 5: [1.6, 6.4], 6: [4.5, 6.4] };
const BENCH = [-0.85, 7.4], TARGET = [6, 0.9];
const RECEIVE = [
  { OPP: [1.2, 1.5], MB1: [3.4, 1], OH1: [7.1, 5.6], OH2: [1.7, 6.1], L: [4.5, 6.3], S: [8.4, 7], way: [[8.5, 3.5]], where: 'S waits behind OH1, near the right sideline' },
  { OH2: [1.7, 5.6], OPP: [4.4, 1], MB1: [8, 1], L: [4.4, 6.2], S: [5.9, 2.6], OH1: [7.3, 6.2], where: 'S stands just behind OPP, between L and OH1' },
  { MB2: [0.9, 1], OH2: [1.9, 5.5], OPP: [7.8, 1], S: [3.2, 2.6], OH1: [4.5, 6.2], L: [7.3, 6.2], where: 'S stands behind MB2, to the left of OH1' },
  { S: [1.4, 0.9], MB2: [3, 2.4], OH2: [7.2, 5.6], OH1: [1.7, 6.1], L: [4.5, 6.3], OPP: [8.4, 7.4], where: 'S is at the net already, to the left of MB2' },
  { OH1: [1.7, 5.6], S: [4.4, 0.9], MB2: [8, 1.1], L: [4.4, 6.2], OPP: [5.9, 8], OH2: [7.3, 6.2], where: 'S is at the net already, between OH1 and MB2' },
  { MB1: [0.9, 1.1], OH1: [1.9, 5.5], S: [7.6, 0.9], OPP: [3.1, 8], OH2: [4.5, 6.2], L: [7.3, 6.2], where: 'S is at the net already, to the right of OH1' },
];

const onBoard = ([left, net]) => [Math.round(500 + net * 430 / 9), Math.round(515 - left * 430 / 9)];
const inZone = (r, z) => ORDER[(z + r - 2) % 6], isMiddle = label => /^MB/.test(label);
const ROTATIONS = RECEIVE.map((places, i) => {
  const r = i + 1, zone = Number(Object.keys(ZONES).find(z => inZone(r, Number(z)) === 'S')), front = [4, 3, 2].map(z => inZone(r, z)), many = front.includes('S') ? 'two' : 'three', server = inZone(r, 1), next = inZone(r, 2);
  const order = {}; for (let z = 1; z <= 6; z++) { const who = inZone(r, z); order[isMiddle(who) && z > 4 ? 'L' : who] = ZONES[z]; }
  // `row`: in front, in the back, the libero, or out of the court for now.
  const row = at => LABELS.map(l => (!at[l] ? 'out' : l === 'L' ? 'libero' : front.includes(l) ? 'front' : 'back')), all = at => LABELS.map(l => onBoard(at[l] || BENCH));
  const line = `Front row: ${front[0]}, ${front[1]} and ${front[2]}. The setter has ${many} attackers in front.`;
  return { order: all(order), receive: all(places), rows: { order: row(order), receive: row(places) }, run: [places.S, ...(places.way || []), TARGET].map(onBoard),
    zone, line, say: { order: `Rotation ${r}, the order: ${server} serves. ${line} Next, everybody moves one place clockwise, and ${next} serves.`, receive: `Rotation ${r}: ${places.where}${many === 'three' ? ', and runs to the net' : ''}. ${line}` },
    text: `S is in the ${zone === 1 || zone > 4 ? 'back' : 'front'} row, in zone ${zone}. ${line} In serve receive ${places.where}.` };
});
module.exports = { LABELS, ROTATIONS };
