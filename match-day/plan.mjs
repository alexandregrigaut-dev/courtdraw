// Match Day: who plays when. No page and no names in here: a player is his
// place in the list, so two players called Leo stay two players.
//
// The match is a row of equal blocks. In this order, a plan has:
//   1. fair minutes. In each block the places are divided equally among the
//      players who are there, and a player's target is the sum over his blocks.
//      Nobody can be brought nearer to his target without taking somebody else
//      further away from his. A goalkeeper who changes counts with his time in
//      goal; one who stays for the whole match is outside the calculation.
//   2. nobody sitting twice in a row who must not
//   3. few changes of line (defence, midfield, attack)
//   4. no long rests, few players changing at once, few changes of position

const PLACE_IN_LINE = 1, FAIR = 1000;     // a fair minute always comes before a line
const MUST = 1e9, LINE = 1e6;             // what the exchanges at the end look at
const LONG_REST = 200, REST_TWICE = 6;
const TRIES = 4000;                       // small teams get many, large ones a few

// players  [{ from, to, noDouble }]  there from block `from` until before block `to`
// spots    [{ pos, line }]           the places on the court, without the goal
// start    [player, ...]             who starts, one for each spot
// goal     [player, ...]             who is in goal, for each block; or nothing
//
// court[block][spot] is a player, or null when there are too few.
export function fairPlan({ players, blocks, spots, start = [], goal = [] }) {
  const n = players.length, P = range(n), B = range(blocks);
  const there = P.map(p => B.map(b => b >= (players[p].from ?? 0) && b < (players[p].to ?? blocks)));
  const keeper = B.map(b => (there[goal[b]]?.[b] ? goal[b] : null));
  const stays = blocks > 0 && keeper[0] !== null && keeper.every(k => k === keeper[0]) ? keeper[0] : null;
  const names = [...new Set(spots.map(s => s.line))], L = range(names.length);
  const lineOf = spots.map(s => names.indexOf(s.line)), room = L.map(l => lineOf.filter(x => x === l).length);
  const mayPlay = P.map(p => B.map(b => there[p][b] && keeper[b] !== p && p !== stays));

  // ── The targets, in whole numbers: a block is `unit` ─────────────────────
  const sharing = B.map(b => P.filter(p => there[p][b] && p !== stays).length);
  const unit = sharing.reduce((a, k) => (k ? a / gcd(a, k) * k : a), 1);
  const share = B.map(b => {
    const places = spots.length + (keeper[b] !== null && stays === null ? 1 : 0);
    return sharing[b] ? Math.min(places, sharing[b]) * (unit / sharing[b]) : 0;
  });
  const target = P.map(p => (p === stays ? 0 : B.reduce((a, b) => a + (there[p][b] ? share[b] : 0), 0)));

  // ── The first block, as the coach has set it ─────────────────────────────
  const first = spots.map((_, s) => (mayPlay[start[s]]?.[0] && start.indexOf(start[s]) === s ? start[s] : null));
  const set = P.map(p => first.includes(p));
  const empty = () => P.map(p => B.map(b => (b === 0 && set[p] ? lineOf[first.indexOf(p)] : -1)));
  const played = line => P.map(p => B.filter(b => line[p][b] >= 0 || (keeper[b] === p && p !== stays)).length);
  const fixed = (p, b) => b === 0 && set[p];

  // ── The fairest minutes: every place goes to the player furthest below his
  // target, also when others must move up for that. This is the shortest path in
  // a network of players and places, so the result is the best there is. `home`
  // is the line of each player: a place in another line costs a little, too
  // little to make the minutes less fair.
  function fill(home) {
    const line = empty(), done = played(line), free = B.map(() => [...room]);
    P.forEach(p => { if (set[p]) free[0][line[p][0]]--; });
    const cost = (p, l) => (home[p] !== l ? PLACE_IN_LINE : 0), N = n + blocks * L.length;
    for (;;) {
      const far = Array(N).fill(Infinity), by = Array(N).fill(null), queue = [], waiting = Array(N).fill(false);
      const go = (to, d, step) => { if (d < far[to]) { far[to] = d; by[to] = step; if (!waiting[to]) { waiting[to] = true; queue.push(to); } } };
      for (const p of P) if (p !== stays) go(p, FAIR * (2 * (done[p] * unit - target[p]) + unit), null);
      for (let i = 0; i < queue.length; i++) {
        const at = queue[i], d = far[at]; waiting[at] = false;
        if (at < n) {
          for (const b of B) if (line[at][b] < 0 && mayPlay[at][b]) for (const l of L) go(n + b * L.length + l, d + cost(at, l), { from: at, p: at, b, l });
          continue;
        }
        const b = Math.floor((at - n) / L.length), m = (at - n) % L.length;
        for (const p of P) if (line[p][b] === m && !fixed(p, b)) {
          go(p, d - cost(p, m), { from: at, p, b, l: -1 });
          for (const l of L) if (l !== m) go(n + b * L.length + l, d - cost(p, m) + cost(p, l), { from: at, p, b, l });
        }
      }
      let end = -1;
      for (const b of B) for (const l of L) { const x = n + b * L.length + l; if (free[b][l] && far[x] < (end < 0 ? Infinity : far[end])) end = x; }
      if (end < 0) break;
      free[Math.floor((end - n) / L.length)][(end - n) % L.length]--;
      const steps = []; let at = end;
      while (by[at]) { steps.push(by[at]); at = by[at].from; }
      done[at]++;
      for (const s of steps.reverse()) line[s.p][s.b] = s.l;
    }
    return { line, away: P.reduce((a, p) => a + line[p].filter(l => l >= 0 && l !== home[p]).length, 0) };
  }

  // ── Which line a player of the bench belongs to: all ways to divide them.
  // Players who are there at the same time are the same for this.
  const homes = [], base = P.map(p => (set[p] ? lineOf[first.indexOf(p)] : null));
  const kinds = new Map();
  for (const p of P) if (base[p] === null && p !== stays) { const k = mayPlay[p].join(); kinds.set(k, [...(kinds.get(k) || []), p]); }
  const open = [...kinds.values()];
  (function divide(k, i, l, home) {
    if (homes.length >= 400) return;
    if (k === open.length) { homes.push(home); return; }
    if (i === open[k].length) return divide(k + 1, 0, 0, home);
    for (let m = l; m < L.length; m++) divide(k, i + 1, m, home.map((h, p) => (p === open[k][i] ? m : h)));
  })(0, 0, 0, base);
  // First those with as many players for each place in every line.
  const uneven = home => L.reduce((a, l) => a + home.filter(h => h === l).length ** 2 / room[l], 0);
  homes.sort((a, b) => uneven(a) - uneven(b));
  const found = [];
  for (const home of homes) {
    found.push(fill(home));
    if (found.filter(x => !x.away).length >= 3) break;
  }
  found.sort((a, b) => a.away - b.away);

  // ── Exchanges that leave the minutes as fair as they are ─────────────────
  function polish(line) {
    const on = (p, b) => line[p][b] >= 0 || keeper[b] === p;
    const ofPlayer = p => {
      let sum = 0, rest = 0, last = -1;
      for (const b of B) {
        if (!there[p][b]) { rest = 0; continue; }
        rest = on(p, b) ? 0 : rest + 1;
        if (rest === 2) sum += players[p].noDouble ? MUST : REST_TWICE;
        if (rest > 2) sum += players[p].noDouble ? MUST : LONG_REST;
        if (line[p][b] >= 0) { if (last >= 0 && last !== line[p][b]) sum += LINE; last = line[p][b]; }
      }
      return sum;
    };
    const joining = b => { let k = 0; for (const p of P) if (on(p, b) && !on(p, b - 1)) k++; return k * k; };
    const each = P.map(p => (p === stays ? 0 : ofPlayer(p))), joins = B.map(b => (b ? joining(b) : 0));
    let steps = moved(place(line));
    // Only what an exchange touches is counted again. The positions decide
    // between plans that are equal in everything else.
    const attempt = cells => {
      const was = cells.map(([p, b]) => line[p][b]);
      cells.forEach(([p, b, l]) => { line[p][b] = l; });
      const who = new Set(cells.map(c => c[0])), when = new Set(cells.flatMap(c => [c[1], c[1] + 1]).filter(b => b > 0 && b < blocks));
      let more = 0; const newEach = [], newJoins = [];
      for (const p of who) { const x = ofPlayer(p); newEach.push([p, x]); more += x - each[p]; }
      for (const b of when) { const x = joining(b); newJoins.push([b, x]); more += x - joins[b]; }
      const then = more > 0 ? Infinity : moved(place(line));
      if (more < 0 || (more === 0 && then < steps)) {
        steps = then; newEach.forEach(([p, x]) => { each[p] = x; }); newJoins.forEach(([b, x]) => { joins[b] = x; });
        return true;
      }
      cells.forEach(([p, b], i) => { line[p][b] = was[i]; });
      return false;
    };
    while (exchanges(line, attempt)) { /* until none makes it better */ }
    return { line, cost: [...each, ...joins].reduce((x, y) => x + y, 0) + steps / 1000 };
  }

  // Offers every exchange to `attempt`, which makes it or not. Says if one was made.
  function exchanges(line, attempt) {
    const done = played(line); let made = false;
    for (const p of P) for (const q of P) for (const b of B) {
      const l = line[p][b], m = line[q][b];
      if (p === q || l < 0 || fixed(p, b) || fixed(q, b)) continue;
      if (m >= 0) { if (p < q && l !== m && attempt([[p, b, m], [q, b, l]])) made = true; continue; }
      if (!mayPlay[q][b]) continue;
      // One block from p to q, when they only change roles by it.
      if ((done[p] - done[q]) * unit - target[p] + target[q] === unit && attempt([[p, b, -1], [q, b, l]])) { done[p]--; done[q]++; made = true; continue; }
      for (const c of B) if (c !== b && line[q][c] >= 0 && line[p][c] < 0 && mayPlay[p][c] && !fixed(q, c)
        && attempt([[p, b, -1], [q, b, l], [q, c, -1], [p, c, line[q][c]]])) { made = true; break; }
    }
    return made;
  }

  // Somebody still sits twice who must not, or changes line. Often that cannot be
  // helped, but sometimes only several exchanges at once lead out of it: a few of
  // them by chance, and again from there. The same team always gets the same plan.
  let seed = 1;
  const chance = k => { seed = seed * 48271 % 2147483647; return seed % k; };
  // One block from p to q by way of r, who gives one and gets one. Where players
  // are late, p and q may never be there at the same time.
  function through(line) {
    const done = played(line), all = [];
    for (let i = 0; i < 60; i++) {
      const [p, q, r] = [chance(n), chance(n), chance(n)], [b, c] = [chance(blocks), chance(blocks)];
      if ((done[p] - done[q]) * unit - target[p] + target[q] !== unit || r === p || r === q || b === c || [p, q, r].includes(stays)) continue;
      if (line[p][b] < 0 || line[r][b] >= 0 || !mayPlay[r][b] || fixed(p, b) || line[r][c] < 0 || line[q][c] >= 0 || !mayPlay[q][c] || fixed(r, c)) continue;
      all.push([[p, b, -1], [r, b, line[p][b]], [r, c, -1], [q, c, line[r][c]]]);
    }
    return all;
  }
  function search(from) {
    let best = polish(from);
    for (let tries = Math.ceil(TRIES / (n * n * blocks)); tries > 0 && best.cost >= LINE; tries--) {
      const line = best.line.map(row => [...row]);
      for (let i = 0; i < 4; i++) {
        const all = i % 2 ? through(line) : [];
        if (!all.length) exchanges(line, cells => { all.push(cells); return false; });
        if (all.length) for (const [p, b, l] of all[chance(all.length)]) line[p][b] = l;
      }
      const next = polish(line);
      if (next.cost < best.cost) best = next;
    }
    return best;
  }

  // ── The spots: who stays on keeps his, who comes in gets his old one if it is
  // free, then one of the same name, then any in his line.
  function place(line) {
    const court = [], last = P.map(() => -1);
    for (const b of B) {
      const row = spots.map(() => null), left = [];
      for (const p of P) if (line[p][b] >= 0) {
        const s = fixed(p, b) ? first.indexOf(p) : b && court[b - 1][last[p]] === p && lineOf[last[p]] === line[p][b] ? last[p] : -1;
        if (s >= 0) row[s] = p; else left.push(p);
      }
      const rules = [(p, s) => last[p] === s, (p, s) => last[p] >= 0 && spots[last[p]].pos === spots[s].pos, () => true];
      for (const fits of rules) for (const p of [...left]) {
        const s = spots.findIndex((_, i) => row[i] === null && lineOf[i] === line[p][b] && fits(p, i));
        if (s >= 0) { row[s] = p; left.splice(left.indexOf(p), 1); }
      }
      row.forEach((p, s) => { if (p !== null) last[p] = s; });
      court.push(row);
    }
    return court;
  }
  function moved(court) {
    const last = P.map(() => null); let k = 0;
    for (const row of court) row.forEach((p, s) => { if (p === null) return; if (last[p] !== null && last[p] !== spots[s].pos) k++; last[p] = spots[s].pos; });
    return k;
  }

  const { line } = found.slice(0, 3).map(f => search(f.line)).reduce((a, b) => (b.cost < a.cost ? b : a));
  const court = place(line);
  return {
    court, goal: keeper,
    // In blocks. `target` is what a player would get if a block could be divided.
    players: P.map(p => {
      const inGoal = keeper.filter(k => k === p).length, field = line[p].filter(l => l >= 0).length;
      return { goal: inGoal, field, total: inGoal + field, target: p === stays ? null : target[p] / unit };
    }),
    missing: court.map(row => row.filter(p => p === null).length),
    changes: court.slice(1).map((row, i) => changesBetween(court[i], row, keeper[i], keeper[i + 1])),
  };
}

// Who comes in and who goes out. A goalkeeper who goes on in the field does neither.
export function changesBetween(before, after, goalBefore = null, goalAfter = null) {
  const was = [...before, goalBefore].filter(p => p !== null), is = [...after, goalAfter].filter(p => p !== null);
  return { in: is.filter(p => !was.includes(p)), out: was.filter(p => !is.includes(p)) };
}

// How many changes a period can have: blocks of whole or half minutes, not
// shorter than two, and not more of them than fit on the sheet.
export function possibleChanges(periods, minutes) {
  return [0, 1, 2, 3, 4, 5].filter(c => Number.isInteger(minutes * 2 / (c + 1)) && (c === 0 || (minutes / (c + 1) >= 2 && periods * (c + 1) <= 16)));
}

// Two players with one name: the second Leo is "Leo (2)" on the page.
export function tellApart(names) {
  const taken = new Set(names), seen = new Set();
  return names.map(name => {
    if (!seen.has(name)) { seen.add(name); return name; }
    let k = 2; while (taken.has(`${name} (${k})`)) k++;
    taken.add(`${name} (${k})`);
    return `${name} (${k})`;
  });
}

function range(k) { return Array.from({ length: k }, (_, i) => i); }
function gcd(a, b) { return b ? gcd(b, a % b) : a; }
