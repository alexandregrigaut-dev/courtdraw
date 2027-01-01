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
const TOO_MANY = 8;                       // rather somebody else, but before a place stays empty
const TRIES = 4000;                       // small teams get many, large ones a few
// The work is counted, not timed: the same team gets the same plan on every
// device. Only large teams with many blocks reach these.
const FILLS = 4e6, EXCHANGES = 5e6;
const PLANS = 10;                          // to keep two lines apart

// players  [{ from, to, noDouble, not }]  there from block `from` until before block
//          `to`; not: lines this player must never be in, also when a place stays empty
// spots    [{ pos, line }]           the places on the court, without the goal
// start    [player, ...]             who starts, one for each spot
// goal     [player, ...]             who is in goal, for each block; or nothing
//
// apart    [line, line]   nobody plays in both of them, first of all who starts in one,
//          as long as the minutes are just as fair without it
//
// court[block][spot] is a player, or null when there are too few.
export function fairPlan(input) {
  const { players, spots, start = [], apart } = input, first = makePlan(input); if (!apart) return first;
  const P = range(players.length), starts = p => apart.indexOf(spots[start.indexOf(p)]?.line);
  const plays = (x, p, line) => x.court.some(row => row.some((who, s) => who === p && spots[s].line === line));
  const inBoth = x => P.filter(p => apart.every(line => plays(x, p, line))).sort((p, q) => (starts(q) >= 0) - (starts(p) >= 0) || p - q);
  const bad = all => all.reduce((a, p) => a + (starts(p) >= 0 ? 100 : 1), 0);
  // How far all are from their targets, how many places stay empty, and who sits twice and must not.
  const unfair = x => x.players.reduce((a, p) => a + (p.target === null ? 0 : (p.total - p.target) ** 2), 0), empty = x => x.missing.reduce((a, k) => a + k, 0);
  const off = (x, p, b) => b >= (players[p].from ?? 0) && b < (players[p].to ?? input.blocks) && !x.court[b].includes(p) && x.goal[b] !== p;
  const twice = x => P.reduce((a, p) => a + (players[p].noDouble ? x.court.filter((_, b) => b && off(x, p, b) && off(x, p, b - 1)).length : 0), 0);
  const asGood = x => unfair(x) <= unfair(first) + 1e-9 && empty(x) <= empty(first) && twice(x) <= twice(first);
  let best = first, least = bad(inBoth(first)), made = 0; const next = [];
  // A plan in which these players, [player, line], are kept out of these lines.
  const without = out => {
    const x = makePlan({ ...input, players: players.map((one, q) => ({ ...one, not: [...(one.not ?? []), ...out.filter(([who]) => who === q).map(([, l]) => l)] })) }); made++;
    if (!asGood(x)) return;
    const all = bad(inBoth(x)); next.push({ plan: x, not: out }); if (all < least) { best = x; least = all; }
  };
  // All who start in one of them at once, then one after the other.
  if (least) without(P.filter(p => starts(p) >= 0).map(p => [p, apart[1 - starts(p)]]));
  for (next.push({ plan: first, not: [] }); least && next.length && made < PLANS;) {
    const { plan, not } = next.shift(), p = inBoth(plan)[0], at = starts(p);
    for (const line of at < 0 ? [...apart].reverse() : [apart[1 - at]]) if (least) without([...not, [p, line]]);
  }
  return best;
}
// How far everybody together is from the targets in the fairest plan for this start, in
// blocks, squared: what another start would change. Without making the plan, so it is quick.
export const unfairness = input => makePlan(input, true);
function makePlan({ players, blocks, spots, start = [], goal = [] }, measure = false) {
  const n = players.length, P = range(n), B = range(blocks);
  let work = 0;
  const there = P.map(p => B.map(b => b >= (players[p].from ?? 0) && b < (players[p].to ?? blocks)));
  const keeper = B.map(b => (there[goal[b]]?.[b] ? goal[b] : null));
  const stays = blocks > 0 && keeper[0] !== null && keeper.every(k => k === keeper[0]) ? keeper[0] : null;
  const names = [...new Set(spots.map(s => s.line))], L = range(names.length);
  const lineOf = spots.map(s => names.indexOf(s.line)), room = L.map(l => lineOf.filter(x => x === l).length);
  const mayBe = P.map(p => L.map(l => !players[p].not?.includes(names[l])));
  const mayPlay = P.map(p => B.map(b => there[p][b] && keeper[b] !== p && p !== stays));

  // ── The targets, in whole numbers: a block is `unit` ─────────────────────
  const sharing = B.map(b => P.filter(p => there[p][b] && p !== stays).length);
  const unit = sharing.reduce((a, k) => (k ? a / gcd(a, k) * k : a), 1);
  const share = B.map(b => {
    const places = spots.length + (keeper[b] !== null && stays === null ? 1 : 0);
    return sharing[b] ? Math.min(places, sharing[b]) * (unit / sharing[b]) : 0;
  });
  const fair = P.map(p => (p === stays ? 0 : B.reduce((a, b) => a + (there[p][b] ? share[b] : 0), 0)));
  // Who had less in the last matches aims higher now: `owed`, in blocks.
  const target = P.map(p => (p === stays ? 0 : fair[p] + Math.round((players[p].owed ?? 0) * unit)));

  // And nobody gets more than one turn above the fair share in one match, the rest comes in
  // the next one. Where that share is a whole number, one more turn takes one from somebody
  // else: then only the player who is furthest behind gets it.
  const owing = players.some(p => p.owed), neediest = owing ? P.reduce((a, p) => ((players[p].owed ?? 0) > (players[a].owed ?? 0) ? p : a), 0) : -1;
  const most = P.map(p => (!owing ? Infinity : fair[p] % unit ? Math.ceil(fair[p] / unit) : fair[p] / unit + (p === neediest && players[p].owed > 0 ? 1 : 0)));

  // Nobody gets less than the whole turns in the fair share either. Where the share is a whole
  // number, it may be one turn less.
  const least = P.map(p => (!owing ? 0 : fair[p] % unit ? Math.floor(fair[p] / unit) : Math.max(0, fair[p] / unit - 1)));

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
    const K = L.length, N = n + blocks * K, line = empty(), done = played(line), free = new Int32Array(blocks * K);
    for (const b of B) for (const l of L) free[b * K + l] = room[l];
    for (const p of P) if (set[p]) free[line[p][0]]--;
    // How far each place is, from where it was reached, and who gets which line there.
    const far = new Float64Array(N), from = new Int32Array(N), who = new Int32Array(N), what = new Int32Array(N), waiting = new Uint8Array(N), queue = new Int32Array(N);
    let head, size;
    const go = (to, d, at, p, l) => {
      if (d >= far[to]) return;
      far[to] = d; from[to] = at; who[to] = p; what[to] = l;
      if (!waiting[to]) { waiting[to] = 1; queue[(head + size++) % N] = to; }
    };
    for (;;) {
      far.fill(Infinity); head = size = 0;
      for (let p = 0; p < n; p++) if (p !== stays) go(p, FAIR * (2 * (done[p] * unit - target[p]) + unit + ((done[p] >= most[p] ? 1 : 0) - (done[p] < least[p] ? 1 : 0)) * TOO_MANY * blocks * unit), -1, p, -1);
      while (size) {
        const at = queue[head], d = far[at]; head = (head + 1) % N; size--; waiting[at] = 0;
        work += at < n ? blocks * K : n;
        if (at < n) {
          for (let b = 0; b < blocks; b++) if (line[at][b] < 0 && mayPlay[at][b]) for (let l = 0; l < K; l++) if (mayBe[at][l]) go(n + b * K + l, d + (home[at] !== l ? PLACE_IN_LINE : 0), at, at, l);
          continue;
        }
        const b = Math.floor((at - n) / K), m = (at - n) % K;
        for (let p = 0; p < n; p++) if (line[p][b] === m && !fixed(p, b)) {
          const back = d - (home[p] !== m ? PLACE_IN_LINE : 0);
          go(p, back, at, p, -1);
          for (let l = 0; l < K; l++) if (l !== m && mayBe[p][l]) go(n + b * K + l, back + (home[p] !== l ? PLACE_IN_LINE : 0), at, p, l);
        }
      }
      let end = -1;
      for (let x = n; x < N; x++) if (free[x - n] && far[x] < (end < 0 ? Infinity : far[end])) end = x;
      if (end < 0) break;
      free[end - n]--;
      const steps = []; let at = end;
      for (; from[at] >= 0; at = from[at]) steps.push([who[at], Math.floor(((at < n ? from[at] : at) - n) / K), what[at]]);
      done[at]++;
      for (const [p, b, l] of steps.reverse()) line[p][b] = l;
    }
    return { line, away: P.reduce((a, p) => a + line[p].filter(l => l >= 0 && l !== home[p]).length, 0) };
  }

  if (measure) {
    const done = played(fill(P.map(p => Math.max(0, first.includes(p) ? lineOf[first.indexOf(p)] : mayBe[p].indexOf(true)))).line);
    return P.reduce((a, p) => a + (p === stays ? 0 : (done[p] - target[p] / unit) ** 2), 0);
  }

  // ── Which line a player of the bench belongs to: all ways to divide them.
  // Players who are there at the same time are the same for this.
  const homes = [], base = P.map(p => (set[p] ? lineOf[first.indexOf(p)] : null));
  const kinds = new Map();
  for (const p of P) if (base[p] === null && p !== stays) { const k = `${mayPlay[p]} ${mayBe[p]}`; kinds.set(k, [...(kinds.get(k) || []), p]); }
  const open = [...kinds.values()];
  (function divide(k, i, l, home) {
    if (homes.length >= 400) return;
    if (k === open.length) { homes.push(home); return; }
    if (i === open[k].length) return divide(k + 1, 0, 0, home);
    for (let m = l; m < L.length; m++) if (mayBe[open[k][i]][m]) divide(k, i + 1, m, home.map((h, p) => (p === open[k][i] ? m : h)));
  })(0, 0, 0, base);
  // First those with as many players for each place in every line.
  const uneven = home => L.reduce((a, l) => a + home.filter(h => h === l).length ** 2 / room[l], 0);
  homes.sort((a, b) => uneven(a) - uneven(b));
  const found = [];
  for (const home of homes) {
    found.push(fill(home));
    if (work > FILLS || found.filter(x => !x.away).length >= 3) break;
  }
  found.sort((a, b) => a.away - b.away);

  // ── Exchanges that leave the minutes as fair as they are ─────────────────
  function polish(line) {
    const on = (p, b) => line[p][b] >= 0 || keeper[b] === p;
    const ofPlayer = p => {
      const row = line[p], here = there[p], again = players[p].noDouble ? MUST : REST_TWICE, more = players[p].noDouble ? MUST : LONG_REST;
      let sum = 0, rest = 0, last = -1;
      for (let b = 0; b < blocks; b++) {
        if (!here[b]) { rest = 0; continue; }
        const l = row[b];
        if (l >= 0) { rest = 0; if (last >= 0 && last !== l) sum += LINE; last = l; }
        else if (keeper[b] === p) rest = 0;
        else if (++rest > 1) sum += rest === 2 ? again : more;
      }
      return sum;
    };
    const joining = b => { let k = 0; for (let p = 0; p < n; p++) if (on(p, b) && !on(p, b - 1)) k++; return k * k; };
    const each = P.map(p => (p === stays ? 0 : ofPlayer(p))), joins = B.map(b => (b ? joining(b) : 0));
    let steps = moved(place(line));
    // Only what an exchange touches is counted again. The positions decide
    // between plans that are equal in everything else.
    const newEach = [...each], newJoins = [...joins];
    const attempt = cells => {
      const was = cells.map(([p, b]) => line[p][b]), who = [], when = [];
      for (const [p, b, l] of cells) {
        line[p][b] = l;
        if (!who.includes(p)) who.push(p);
        if (b && !when.includes(b)) when.push(b);
        if (b + 1 < blocks && !when.includes(b + 1)) when.push(b + 1);
      }
      work += who.length * blocks + when.length * n;
      let more = 0;
      for (const p of who) more += (newEach[p] = ofPlayer(p)) - each[p];
      for (const b of when) more += (newJoins[b] = joining(b)) - joins[b];
      const then = more > 0 ? Infinity : moved(place(line));
      if (more < 0 || (more === 0 && then < steps)) {
        steps = then; for (const p of who) each[p] = newEach[p]; for (const b of when) joins[b] = newJoins[b];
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
      if (work > end) return false;
      const l = line[p][b], m = line[q][b];
      if (p === q || l < 0 || fixed(p, b) || fixed(q, b)) continue;
      if (m >= 0) { if (p < q && l !== m && mayBe[p][m] && mayBe[q][l] && attempt([[p, b, m], [q, b, l]])) made = true; continue; }
      if (!mayPlay[q][b] || !mayBe[q][l]) continue;
      // One block from p to q, when they only change roles by it.
      if (done[q] < most[q] && done[p] > least[p] && (done[p] - done[q]) * unit - target[p] + target[q] === unit && attempt([[p, b, -1], [q, b, l]])) { done[p]--; done[q]++; made = true; continue; }
      for (const c of B) if (c !== b && line[q][c] >= 0 && line[p][c] < 0 && mayPlay[p][c] && mayBe[p][line[q][c]] && !fixed(q, c)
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
      if (done[q] >= most[q] || done[p] <= least[p] || (done[p] - done[q]) * unit - target[p] + target[q] !== unit || r === p || r === q || b === c || [p, q, r].includes(stays)) continue;
      if (line[p][b] < 0 || line[r][b] >= 0 || !mayPlay[r][b] || fixed(p, b) || line[r][c] < 0 || line[q][c] >= 0 || !mayPlay[q][c] || fixed(r, c) || !mayBe[r][line[p][b]] || !mayBe[q][line[r][c]]) continue;
      all.push([[p, b, -1], [r, b, line[p][b]], [r, c, -1], [q, c, line[r][c]]]);
    }
    return all;
  }
  function search(from) {
    let best = polish(from);
    for (let tries = Math.ceil(TRIES / (n * n * blocks)); tries > 0 && best.cost >= LINE && work < end; tries--) {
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
    work += blocks * (n + 4 * spots.length);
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

  let end = work;
  const { line } = found.slice(0, 3).map(f => { end += EXCHANGES / 3; return search(f.line); }).reduce((a, b) => (b.cost < a.cost ? b : a));
  const court = place(line);
  return {
    court, goal: keeper,
    // In blocks. `target` is what a player would get if a block could be divided, and
    // `share`, only when something is owed, the same without that.
    players: P.map(p => {
      const inGoal = keeper.filter(k => k === p).length, field = line[p].filter(l => l >= 0).length;
      return { goal: inGoal, field, total: inGoal + field, target: p === stays ? null : target[p] / unit, ...(target[p] !== fair[p] ? { share: fair[p] / unit } : {}) };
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
