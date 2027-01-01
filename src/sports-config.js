// src/sports-config.js
// Court coordinate system: x = 0.0 (left) → 1.0 (right), y = 0.0 (top) → 1.0 (bottom)
// SVG viewBox: "0 0 1000 600" — court is landscape orientation
// Team A (blue) attacks right → starts LEFT half (x ≈ 0.08–0.45)
// Team B (red) attacks left  → starts RIGHT half (x ≈ 0.55–0.92)
// Goalkeeper x is sport-specific: placed at the centre of the goal mouth, INSIDE the field.
// Court boundaries vary: handball/futsal x=70–930, football x=130–870, field hockey x=101–899, etc.

export const SPORT_TOKENS = {

  // ─── RACKET / NET SPORTS ────────────────────────────────────────────────────

  tennis_singles: [
    // A: left baseline, B: right baseline
    { team: 'blue', label: 'A', pct: [0.12, 0.50] },
    { team: 'red',  label: 'B', pct: [0.88, 0.50] },
  ],

  tennis_doubles: [
    // Each team: baseline player + net player
    { team: 'blue', label: 'A1', pct: [0.12, 0.35] },
    { team: 'blue', label: 'A2', pct: [0.28, 0.65] },
    { team: 'red',  label: 'B1', pct: [0.88, 0.35] },
    { team: 'red',  label: 'B2', pct: [0.72, 0.65] },
  ],

  padel: [
    // Both pairs behind their service line.
    { team: 'blue', label: 'A1',  pct: [0.165, 0.3417] },
    { team: 'blue', label: 'A2',  pct: [0.165, 0.6583] },
    { team: 'red',  label: 'B1',  pct: [0.835, 0.3417] },
    { team: 'red',  label: 'B2',  pct: [0.835, 0.6583] },
  ],

  pickleball: [
    // 2v2 (doubles is standard); kitchen line + baseline
    { team: 'blue', label: 'A1', pct: [0.30, 0.35] },
    { team: 'blue', label: 'A2', pct: [0.30, 0.65] },
    { team: 'red',  label: 'B1', pct: [0.70, 0.35] },
    { team: 'red',  label: 'B2', pct: [0.70, 0.65] },
  ],

  badminton_singles: [
    { team: 'blue', label: 'A', pct: [0.14, 0.50] },
    { team: 'red',  label: 'B', pct: [0.86, 0.50] },
  ],

  badminton_doubles: [
    // Doubles: one player near net, one at rear — vertically separated
    { team: 'blue', label: 'A1', pct: [0.20, 0.33] },
    { team: 'blue', label: 'A2', pct: [0.10, 0.67] },
    { team: 'red',  label: 'B1', pct: [0.80, 0.33] },
    { team: 'red',  label: 'B2', pct: [0.90, 0.67] },
  ],

  squash: [
    // The front wall is on the left; both players wait near the service boxes.
    { team: 'blue', label: 'A',   pct: [0.606, 0.8] },
    { team: 'red',  label: 'B',   pct: [0.77, 0.3167] },
  ],

  table_tennis: [
    // Behind the table.
    { team: 'blue', label: 'A',   pct: [0.038, 0.5] },
    { team: 'red',  label: 'B',   pct: [0.962, 0.5] },
  ],

  racquetball: [
    // The server is in the service zone.
    { team: 'blue', label: 'A',   pct: [0.446, 0.5] },
    { team: 'red',  label: 'B',   pct: [0.8, 0.5] },
  ],

  beach_tennis: [
    // 2v2 like beach volleyball but smaller court
    { team: 'blue', label: 'A1', pct: [0.18, 0.32] },
    { team: 'blue', label: 'A2', pct: [0.18, 0.68] },
    { team: 'red',  label: 'B1', pct: [0.82, 0.32] },
    { team: 'red',  label: 'B2', pct: [0.82, 0.68] },
  ],

  // ─── TEAM SPORTS — BALL / GOAL ──────────────────────────────────────────────

  handball: [
    // IHF, 7 a side.
    { team: 'blue', label: 'GK',  pct: [0.09, 0.5] },
    { team: 'blue', label: 'LW',  pct: [0.25, 0.1967] },
    { team: 'blue', label: 'LB',  pct: [0.32, 0.3417] },
    { team: 'blue', label: 'CB',  pct: [0.31, 0.5] },
    { team: 'blue', label: 'RB',  pct: [0.32, 0.6583] },
    { team: 'blue', label: 'RW',  pct: [0.25, 0.8033] },
    { team: 'blue', label: 'PV',  pct: [0.405, 0.5] },
    { team: 'red',  label: 'GK',  pct: [0.91, 0.5] },
    { team: 'red',  label: 'LW',  pct: [0.75, 0.8033] },
    { team: 'red',  label: 'LB',  pct: [0.68, 0.6583] },
    { team: 'red',  label: 'CB',  pct: [0.69, 0.5] },
    { team: 'red',  label: 'RB',  pct: [0.68, 0.3417] },
    { team: 'red',  label: 'RW',  pct: [0.75, 0.1967] },
    { team: 'red',  label: 'PV',  pct: [0.595, 0.5] },
  ],

  futsal: [
    // 1-2-1.
    { team: 'blue', label: 'GK',  pct: [0.09, 0.5] },
    { team: 'blue', label: 'FX',  pct: [0.2, 0.5] },
    { team: 'blue', label: 'AL',  pct: [0.31, 0.275] },
    { team: 'blue', label: 'AR',  pct: [0.31, 0.725] },
    { team: 'blue', label: 'PI',  pct: [0.415, 0.5] },
    { team: 'red',  label: 'GK',  pct: [0.91, 0.5] },
    { team: 'red',  label: 'FX',  pct: [0.8, 0.5] },
    { team: 'red',  label: 'AL',  pct: [0.69, 0.725] },
    { team: 'red',  label: 'AR',  pct: [0.69, 0.275] },
    { team: 'red',  label: 'PI',  pct: [0.585, 0.5] },
  ],

  futsal_mini: [
    // 5-a-side: 1-2-1.
    { team: 'blue', label: 'GK',  pct: [0.15, 0.5] },
    { team: 'blue', label: 'DF',  pct: [0.235, 0.5] },
    { team: 'blue', label: 'MF',  pct: [0.325, 0.3333] },
    { team: 'blue', label: 'MF',  pct: [0.325, 0.6667] },
    { team: 'blue', label: 'FW',  pct: [0.43, 0.5] },
    { team: 'red',  label: 'GK',  pct: [0.85, 0.5] },
    { team: 'red',  label: 'DF',  pct: [0.765, 0.5] },
    { team: 'red',  label: 'MF',  pct: [0.675, 0.6667] },
    { team: 'red',  label: 'MF',  pct: [0.675, 0.3333] },
    { team: 'red',  label: 'FW',  pct: [0.57, 0.5] },
  ],

  basketball_full: [
    // Each team back in its own half.
    { team: 'blue', label: 'PG',  pct: [0.42, 0.5] },
    { team: 'blue', label: 'SG',  pct: [0.34, 0.25] },
    { team: 'blue', label: 'SF',  pct: [0.34, 0.75] },
    { team: 'blue', label: 'PF',  pct: [0.225, 0.3417] },
    { team: 'blue', label: 'C',   pct: [0.225, 0.6583] },
    { team: 'red',  label: 'PG',  pct: [0.58, 0.5] },
    { team: 'red',  label: 'SG',  pct: [0.66, 0.75] },
    { team: 'red',  label: 'SF',  pct: [0.66, 0.25] },
    { team: 'red',  label: 'PF',  pct: [0.775, 0.6583] },
    { team: 'red',  label: 'C',   pct: [0.775, 0.3417] },
  ],

  basketball_half: [
    // Blue attacks the basket at (324,300); each red player stands between their own player and the basket.
    { team: 'blue', label: 'PG',  pct: [0.61, 0.5] },
    { team: 'blue', label: 'SG',  pct: [0.53, 0.2167] },
    { team: 'blue', label: 'SF',  pct: [0.53, 0.7833] },
    { team: 'blue', label: 'PF',  pct: [0.415, 0.325] },
    { team: 'blue', label: 'C',   pct: [0.365, 0.6917] },
    { team: 'red',  label: 'PG',  pct: [0.54, 0.5] },
    { team: 'red',  label: 'SG',  pct: [0.47, 0.2833] },
    { team: 'red',  label: 'SF',  pct: [0.47, 0.7167] },
    { team: 'red',  label: 'PF',  pct: [0.365, 0.3867] },
    { team: 'red',  label: 'C',   pct: [0.318, 0.62] },
  ],

  volleyball: [
    // FIVB rotation: 4, 3, 2 at the net, 5, 6, 1 behind.
    { team: 'blue', label: 'P4',  pct: [0.42, 0.25] },
    { team: 'blue', label: 'P3',  pct: [0.42, 0.5] },
    { team: 'blue', label: 'P2',  pct: [0.42, 0.75] },
    { team: 'blue', label: 'P5',  pct: [0.18, 0.25] },
    { team: 'blue', label: 'P6',  pct: [0.16, 0.5] },
    { team: 'blue', label: 'P1',  pct: [0.18, 0.75] },
    { team: 'red',  label: 'P4',  pct: [0.58, 0.75] },
    { team: 'red',  label: 'P3',  pct: [0.58, 0.5] },
    { team: 'red',  label: 'P2',  pct: [0.58, 0.25] },
    { team: 'red',  label: 'P5',  pct: [0.82, 0.75] },
    { team: 'red',  label: 'P6',  pct: [0.84, 0.5] },
    { team: 'red',  label: 'P1',  pct: [0.82, 0.25] },
  ],

  floorball: [
    // IFF, 5 and a keeper.
    { team: 'blue', label: 'GK',  pct: [0.156, 0.5] },
    { team: 'blue', label: 'LD',  pct: [0.24, 0.2833] },
    { team: 'blue', label: 'RD',  pct: [0.24, 0.7167] },
    { team: 'blue', label: 'LW',  pct: [0.36, 0.2833] },
    { team: 'blue', label: 'C',   pct: [0.4, 0.5] },
    { team: 'blue', label: 'RW',  pct: [0.36, 0.7167] },
    { team: 'red',  label: 'GK',  pct: [0.844, 0.5] },
    { team: 'red',  label: 'LD',  pct: [0.76, 0.7167] },
    { team: 'red',  label: 'RD',  pct: [0.76, 0.2833] },
    { team: 'red',  label: 'LW',  pct: [0.64, 0.7167] },
    { team: 'red',  label: 'C',   pct: [0.6, 0.5] },
    { team: 'red',  label: 'RW',  pct: [0.64, 0.2833] },
  ],

  korfball: [
    // IKF: 8v8. Court split into two halves (attack/defense zones).
    // Each team has 4 attackers in opponent half, 4 defenders in own half.
    // Team A: 4 defenders left, 4 attackers right-center
    { team: 'blue', label: 'D1', pct: [0.18, 0.25] },
    { team: 'blue', label: 'D2', pct: [0.18, 0.50] },
    { team: 'blue', label: 'D3', pct: [0.18, 0.75] },
    { team: 'blue', label: 'D4', pct: [0.26, 0.50] },
    { team: 'blue', label: 'A1', pct: [0.62, 0.25] },
    { team: 'blue', label: 'A2', pct: [0.62, 0.50] },
    { team: 'blue', label: 'A3', pct: [0.62, 0.75] },
    { team: 'blue', label: 'A4', pct: [0.70, 0.50] },
    // Team B: 4 defenders right, 4 attackers left-center
    { team: 'red',  label: 'D1', pct: [0.82, 0.25] },
    { team: 'red',  label: 'D2', pct: [0.82, 0.50] },
    { team: 'red',  label: 'D3', pct: [0.82, 0.75] },
    { team: 'red',  label: 'D4', pct: [0.74, 0.50] },
    { team: 'red',  label: 'A1', pct: [0.38, 0.25] },
    { team: 'red',  label: 'A2', pct: [0.38, 0.50] },
    { team: 'red',  label: 'A3', pct: [0.38, 0.75] },
    { team: 'red',  label: 'A4', pct: [0.30, 0.50] },
  ],

  netball: [
    // World Netball: at the centre pass only the two Centres stand in the centre third.
    { team: 'blue', label: 'GK',  pct: [0.11, 0.4533] },
    { team: 'blue', label: 'GD',  pct: [0.195, 0.5967] },
    { team: 'blue', label: 'WD',  pct: [0.298, 0.3867] },
    { team: 'blue', label: 'C',   pct: [0.5, 0.5] },
    { team: 'blue', label: 'WA',  pct: [0.672, 0.7] },
    { team: 'blue', label: 'GA',  pct: [0.76, 0.34] },
    { team: 'blue', label: 'GS',  pct: [0.86, 0.45] },
    { team: 'red',  label: 'GK',  pct: [0.89, 0.5467] },
    { team: 'red',  label: 'GD',  pct: [0.805, 0.4033] },
    { team: 'red',  label: 'WD',  pct: [0.702, 0.6133] },
    { team: 'red',  label: 'C',   pct: [0.562, 0.5] },
    { team: 'red',  label: 'WA',  pct: [0.328, 0.3] },
    { team: 'red',  label: 'GA',  pct: [0.24, 0.66] },
    { team: 'red',  label: 'GS',  pct: [0.14, 0.55] },
  ],

  // ─── FOOTBALL / SOCCER ──────────────────────────────────────────────────────

  football_full: [
    // 4-3-3. The pitch is x=130-870, y=60-540.
    { team: 'blue', label: 'GK',  pct: [0.15, 0.5] },
    { team: 'blue', label: 'LB',  pct: [0.205, 0.2167] },
    { team: 'blue', label: 'CB',  pct: [0.19, 0.4083] },
    { team: 'blue', label: 'CB',  pct: [0.19, 0.5917] },
    { team: 'blue', label: 'RB',  pct: [0.205, 0.7833] },
    { team: 'blue', label: 'LM',  pct: [0.32, 0.3167] },
    { team: 'blue', label: 'CM',  pct: [0.3, 0.5] },
    { team: 'blue', label: 'RM',  pct: [0.32, 0.6833] },
    { team: 'blue', label: 'LW',  pct: [0.42, 0.2083] },
    { team: 'blue', label: 'ST',  pct: [0.42, 0.5] },
    { team: 'blue', label: 'RW',  pct: [0.42, 0.7917] },
    { team: 'red',  label: 'GK',  pct: [0.85, 0.5] },
    { team: 'red',  label: 'LB',  pct: [0.795, 0.7833] },
    { team: 'red',  label: 'CB',  pct: [0.81, 0.5917] },
    { team: 'red',  label: 'CB',  pct: [0.81, 0.4083] },
    { team: 'red',  label: 'RB',  pct: [0.795, 0.2167] },
    { team: 'red',  label: 'LM',  pct: [0.68, 0.6833] },
    { team: 'red',  label: 'CM',  pct: [0.7, 0.5] },
    { team: 'red',  label: 'RM',  pct: [0.68, 0.3167] },
    { team: 'red',  label: 'LW',  pct: [0.58, 0.7917] },
    { team: 'red',  label: 'ST',  pct: [0.58, 0.5] },
    { team: 'red',  label: 'RW',  pct: [0.58, 0.2083] },
  ],

  football_half: [
    // An attack on the left goal: the eight nearest of each team.
    { team: 'blue', label: 'ST',  pct: [0.29, 0.5] },
    { team: 'blue', label: 'RW',  pct: [0.32, 0.15] },
    { team: 'blue', label: 'LW',  pct: [0.32, 0.85] },
    { team: 'blue', label: 'RM',  pct: [0.43, 0.35] },
    { team: 'blue', label: 'CM',  pct: [0.445, 0.5] },
    { team: 'blue', label: 'LM',  pct: [0.43, 0.65] },
    { team: 'blue', label: 'RB',  pct: [0.465, 0.1833] },
    { team: 'blue', label: 'LB',  pct: [0.465, 0.8167] },
    { team: 'red',  label: 'GK',  pct: [0.148, 0.5] },
    { team: 'red',  label: 'LB',  pct: [0.235, 0.2333] },
    { team: 'red',  label: 'CB',  pct: [0.235, 0.4] },
    { team: 'red',  label: 'CB',  pct: [0.235, 0.6] },
    { team: 'red',  label: 'RB',  pct: [0.235, 0.7667] },
    { team: 'red',  label: 'LM',  pct: [0.36, 0.2833] },
    { team: 'red',  label: 'CM',  pct: [0.365, 0.5] },
    { team: 'red',  label: 'RM',  pct: [0.36, 0.7167] },
  ],

  // ─── RUGBY ──────────────────────────────────────────────────────────────────

  rugby_union: [
    // 15 a side, by shirt number.
    { team: 'blue', label: '1',   pct: [0.41, 0.2833] },
    { team: 'blue', label: '2',   pct: [0.41, 0.5] },
    { team: 'blue', label: '3',   pct: [0.41, 0.7167] },
    { team: 'blue', label: '4',   pct: [0.36, 0.4] },
    { team: 'blue', label: '5',   pct: [0.36, 0.6] },
    { team: 'blue', label: '6',   pct: [0.31, 0.3] },
    { team: 'blue', label: '8',   pct: [0.3, 0.5] },
    { team: 'blue', label: '7',   pct: [0.31, 0.7] },
    { team: 'blue', label: '9',   pct: [0.245, 0.4167] },
    { team: 'blue', label: '10',  pct: [0.215, 0.55] },
    { team: 'blue', label: '12',  pct: [0.185, 0.6833] },
    { team: 'blue', label: '13',  pct: [0.185, 0.3333] },
    { team: 'blue', label: '11',  pct: [0.15, 0.2083] },
    { team: 'blue', label: '14',  pct: [0.15, 0.7917] },
    { team: 'blue', label: '15',  pct: [0.098, 0.5] },
    { team: 'red',  label: '1',   pct: [0.59, 0.7167] },
    { team: 'red',  label: '2',   pct: [0.59, 0.5] },
    { team: 'red',  label: '3',   pct: [0.59, 0.2833] },
    { team: 'red',  label: '4',   pct: [0.64, 0.6] },
    { team: 'red',  label: '5',   pct: [0.64, 0.4] },
    { team: 'red',  label: '6',   pct: [0.69, 0.7] },
    { team: 'red',  label: '8',   pct: [0.7, 0.5] },
    { team: 'red',  label: '7',   pct: [0.69, 0.3] },
    { team: 'red',  label: '9',   pct: [0.755, 0.5833] },
    { team: 'red',  label: '10',  pct: [0.785, 0.45] },
    { team: 'red',  label: '12',  pct: [0.815, 0.3167] },
    { team: 'red',  label: '13',  pct: [0.815, 0.6667] },
    { team: 'red',  label: '11',  pct: [0.85, 0.7917] },
    { team: 'red',  label: '14',  pct: [0.85, 0.2083] },
    { team: 'red',  label: '15',  pct: [0.902, 0.5] },
  ],

  rugby_league: [
    // 13 a side, by shirt number.
    { team: 'blue', label: '8',   pct: [0.41, 0.3333] },
    { team: 'blue', label: '9',   pct: [0.41, 0.5] },
    { team: 'blue', label: '10',  pct: [0.41, 0.6667] },
    { team: 'blue', label: '11',  pct: [0.35, 0.25] },
    { team: 'blue', label: '13',  pct: [0.35, 0.5] },
    { team: 'blue', label: '12',  pct: [0.35, 0.75] },
    { team: 'blue', label: '6',   pct: [0.275, 0.4] },
    { team: 'blue', label: '7',   pct: [0.275, 0.6] },
    { team: 'blue', label: '4',   pct: [0.205, 0.3167] },
    { team: 'blue', label: '3',   pct: [0.205, 0.6833] },
    { team: 'blue', label: '5',   pct: [0.165, 0.1833] },
    { team: 'blue', label: '2',   pct: [0.165, 0.8167] },
    { team: 'blue', label: '1',   pct: [0.098, 0.5] },
    { team: 'red',  label: '8',   pct: [0.59, 0.6667] },
    { team: 'red',  label: '9',   pct: [0.59, 0.5] },
    { team: 'red',  label: '10',  pct: [0.59, 0.3333] },
    { team: 'red',  label: '11',  pct: [0.65, 0.75] },
    { team: 'red',  label: '13',  pct: [0.65, 0.5] },
    { team: 'red',  label: '12',  pct: [0.65, 0.25] },
    { team: 'red',  label: '6',   pct: [0.725, 0.6] },
    { team: 'red',  label: '7',   pct: [0.725, 0.4] },
    { team: 'red',  label: '4',   pct: [0.795, 0.6833] },
    { team: 'red',  label: '3',   pct: [0.795, 0.3167] },
    { team: 'red',  label: '5',   pct: [0.835, 0.8167] },
    { team: 'red',  label: '2',   pct: [0.835, 0.1833] },
    { team: 'red',  label: '1',   pct: [0.902, 0.5] },
  ],

  // ─── FIELD HOCKEY ───────────────────────────────────────────────────────────

  field_hockey: [
    // 4-3-3.
    { team: 'blue', label: 'GK',  pct: [0.115, 0.5] },
    { team: 'blue', label: 'LB',  pct: [0.195, 0.2] },
    { team: 'blue', label: 'CB',  pct: [0.18, 0.4] },
    { team: 'blue', label: 'CB',  pct: [0.18, 0.6] },
    { team: 'blue', label: 'RB',  pct: [0.195, 0.8] },
    { team: 'blue', label: 'LM',  pct: [0.3, 0.2833] },
    { team: 'blue', label: 'CM',  pct: [0.3, 0.5] },
    { team: 'blue', label: 'RM',  pct: [0.3, 0.7167] },
    { team: 'blue', label: 'LF',  pct: [0.41, 0.2167] },
    { team: 'blue', label: 'CF',  pct: [0.41, 0.5] },
    { team: 'blue', label: 'RF',  pct: [0.41, 0.7833] },
    { team: 'red',  label: 'GK',  pct: [0.885, 0.5] },
    { team: 'red',  label: 'LB',  pct: [0.805, 0.8] },
    { team: 'red',  label: 'CB',  pct: [0.82, 0.6] },
    { team: 'red',  label: 'CB',  pct: [0.82, 0.4] },
    { team: 'red',  label: 'RB',  pct: [0.805, 0.2] },
    { team: 'red',  label: 'LM',  pct: [0.7, 0.7167] },
    { team: 'red',  label: 'CM',  pct: [0.7, 0.5] },
    { team: 'red',  label: 'RM',  pct: [0.7, 0.2833] },
    { team: 'red',  label: 'LF',  pct: [0.59, 0.7833] },
    { team: 'red',  label: 'CF',  pct: [0.59, 0.5] },
    { team: 'red',  label: 'RF',  pct: [0.59, 0.2167] },
  ],

  indoor_hockey: [
    // FIH Indoor: 6v6 (5 outfield + GK). 2-2-1 formation.
    // Court x=70–930. Goal rect: left x=70 w=20, right x=910 w=20. Centre: left x=80, right x=920.
    { team: 'blue', label: 'GK', pct: [0.08, 0.50] },
    { team: 'blue', label: 'LD', pct: [0.20, 0.30] },
    { team: 'blue', label: 'RD', pct: [0.20, 0.70] },
    { team: 'blue', label: 'LM', pct: [0.30, 0.30] },
    { team: 'blue', label: 'RM', pct: [0.30, 0.70] },
    { team: 'blue', label: 'FW', pct: [0.40, 0.50] },
    { team: 'red',  label: 'GK', pct: [0.92, 0.50] },
    { team: 'red',  label: 'LD', pct: [0.80, 0.70] },
    { team: 'red',  label: 'RD', pct: [0.80, 0.30] },
    { team: 'red',  label: 'LM', pct: [0.70, 0.70] },
    { team: 'red',  label: 'RM', pct: [0.70, 0.30] },
    { team: 'red',  label: 'FW', pct: [0.60, 0.50] },
  ],

  // ─── GAELIC GAMES ───────────────────────────────────────────────────────────

  gaelic_football: [
    // GAA: 15v15. Goalkeeper + 6 backs + 2 midfielders + 6 forwards.
    // Court x=105–895. Goal line at x=105/895. GK at x=115/885 (10px inside boundary).
    // Team A (blue)
    { team: 'blue', label: 'GK', pct: [0.115, 0.50] },
    { team: 'blue', label: 'FB', pct: [0.18, 0.22] },
    { team: 'blue', label: 'FB', pct: [0.18, 0.50] },
    { team: 'blue', label: 'FB', pct: [0.18, 0.78] },
    { team: 'blue', label: 'HB', pct: [0.245, 0.22] },
    { team: 'blue', label: 'HB', pct: [0.245, 0.50] },
    { team: 'blue', label: 'HB', pct: [0.245, 0.78] },
    { team: 'blue', label: 'MF', pct: [0.31, 0.38] },
    { team: 'blue', label: 'MF', pct: [0.31, 0.62] },
    { team: 'blue', label: 'HF', pct: [0.37, 0.22] },
    { team: 'blue', label: 'HF', pct: [0.37, 0.50] },
    { team: 'blue', label: 'HF', pct: [0.37, 0.78] },
    { team: 'blue', label: 'FF', pct: [0.43, 0.22] },
    { team: 'blue', label: 'FF', pct: [0.43, 0.50] },
    { team: 'blue', label: 'FF', pct: [0.43, 0.78] },
    // Team B (red)
    { team: 'red',  label: 'GK', pct: [0.885, 0.50] },
    { team: 'red',  label: 'FB', pct: [0.82, 0.78] },
    { team: 'red',  label: 'FB', pct: [0.82, 0.50] },
    { team: 'red',  label: 'FB', pct: [0.82, 0.22] },
    { team: 'red',  label: 'HB', pct: [0.755, 0.78] },
    { team: 'red',  label: 'HB', pct: [0.755, 0.50] },
    { team: 'red',  label: 'HB', pct: [0.755, 0.22] },
    { team: 'red',  label: 'MF', pct: [0.69, 0.62] },
    { team: 'red',  label: 'MF', pct: [0.69, 0.38] },
    { team: 'red',  label: 'HF', pct: [0.63, 0.78] },
    { team: 'red',  label: 'HF', pct: [0.63, 0.50] },
    { team: 'red',  label: 'HF', pct: [0.63, 0.22] },
    { team: 'red',  label: 'FF', pct: [0.57, 0.78] },
    { team: 'red',  label: 'FF', pct: [0.57, 0.50] },
    { team: 'red',  label: 'FF', pct: [0.57, 0.22] },
  ],

  hurling: [
    // GAA Hurling: same 15v15 structure as Gaelic football.
    // Court x=105–895. GK at x=115/885.
    // Team A (blue)
    { team: 'blue', label: 'GK', pct: [0.115, 0.50] },
    { team: 'blue', label: 'FB', pct: [0.18, 0.22] },
    { team: 'blue', label: 'FB', pct: [0.18, 0.50] },
    { team: 'blue', label: 'FB', pct: [0.18, 0.78] },
    { team: 'blue', label: 'HB', pct: [0.245, 0.22] },
    { team: 'blue', label: 'HB', pct: [0.245, 0.50] },
    { team: 'blue', label: 'HB', pct: [0.245, 0.78] },
    { team: 'blue', label: 'MF', pct: [0.31, 0.38] },
    { team: 'blue', label: 'MF', pct: [0.31, 0.62] },
    { team: 'blue', label: 'HF', pct: [0.37, 0.22] },
    { team: 'blue', label: 'HF', pct: [0.37, 0.50] },
    { team: 'blue', label: 'HF', pct: [0.37, 0.78] },
    { team: 'blue', label: 'FF', pct: [0.43, 0.22] },
    { team: 'blue', label: 'FF', pct: [0.43, 0.50] },
    { team: 'blue', label: 'FF', pct: [0.43, 0.78] },
    // Team B (red)
    { team: 'red',  label: 'GK', pct: [0.885, 0.50] },
    { team: 'red',  label: 'FB', pct: [0.82, 0.78] },
    { team: 'red',  label: 'FB', pct: [0.82, 0.50] },
    { team: 'red',  label: 'FB', pct: [0.82, 0.22] },
    { team: 'red',  label: 'HB', pct: [0.755, 0.78] },
    { team: 'red',  label: 'HB', pct: [0.755, 0.50] },
    { team: 'red',  label: 'HB', pct: [0.755, 0.22] },
    { team: 'red',  label: 'MF', pct: [0.69, 0.62] },
    { team: 'red',  label: 'MF', pct: [0.69, 0.38] },
    { team: 'red',  label: 'HF', pct: [0.63, 0.78] },
    { team: 'red',  label: 'HF', pct: [0.63, 0.50] },
    { team: 'red',  label: 'HF', pct: [0.63, 0.22] },
    { team: 'red',  label: 'FF', pct: [0.57, 0.78] },
    { team: 'red',  label: 'FF', pct: [0.57, 0.50] },
    { team: 'red',  label: 'FF', pct: [0.57, 0.22] },
  ],

  // ─── AMERICAN FOOTBALL ──────────────────────────────────────────────────────

  american_football: [
    // Offence and defence at the snap, on the 50-yard line.
    { team: 'blue', label: 'LT',  pct: [0.468, 0.3533] },
    { team: 'blue', label: 'LG',  pct: [0.468, 0.4267] },
    { team: 'blue', label: 'C',   pct: [0.468, 0.5] },
    { team: 'blue', label: 'RG',  pct: [0.468, 0.5733] },
    { team: 'blue', label: 'RT',  pct: [0.468, 0.6467] },
    { team: 'blue', label: 'TE',  pct: [0.468, 0.72] },
    { team: 'blue', label: 'WR',  pct: [0.468, 0.2417] },
    { team: 'blue', label: 'WR',  pct: [0.44, 0.775] },
    { team: 'blue', label: 'QB',  pct: [0.405, 0.5] },
    { team: 'blue', label: 'FB',  pct: [0.345, 0.5] },
    { team: 'blue', label: 'RB',  pct: [0.285, 0.5] },
    { team: 'red',  label: 'DE',  pct: [0.535, 0.3417] },
    { team: 'red',  label: 'DT',  pct: [0.535, 0.4467] },
    { team: 'red',  label: 'DT',  pct: [0.535, 0.5533] },
    { team: 'red',  label: 'DE',  pct: [0.535, 0.675] },
    { team: 'red',  label: 'LB',  pct: [0.605, 0.3583] },
    { team: 'red',  label: 'LB',  pct: [0.605, 0.5] },
    { team: 'red',  label: 'LB',  pct: [0.605, 0.6417] },
    { team: 'red',  label: 'CB',  pct: [0.56, 0.2417] },
    { team: 'red',  label: 'CB',  pct: [0.56, 0.775] },
    { team: 'red',  label: 'SS',  pct: [0.7, 0.3583] },
    { team: 'red',  label: 'FS',  pct: [0.72, 0.6] },
  ],

  // ─── AUSTRALIAN RULES ───────────────────────────────────────────────────────

  australian_rules: [
    // 18 a side at the centre bounce.
    { team: 'blue', label: 'BP',  pct: [0.165, 0.3583] },
    { team: 'blue', label: 'FB',  pct: [0.15, 0.5] },
    { team: 'blue', label: 'BP',  pct: [0.165, 0.6417] },
    { team: 'blue', label: 'HB',  pct: [0.29, 0.2667] },
    { team: 'blue', label: 'CHB', pct: [0.29, 0.5] },
    { team: 'blue', label: 'HB',  pct: [0.29, 0.7333] },
    { team: 'blue', label: 'W',   pct: [0.468, 0.1833] },
    { team: 'blue', label: 'W',   pct: [0.468, 0.8167] },
    { team: 'blue', label: 'C',   pct: [0.395, 0.4] },
    { team: 'blue', label: 'RK',  pct: [0.47, 0.5] },
    { team: 'blue', label: 'RR',  pct: [0.44, 0.3583] },
    { team: 'blue', label: 'R',   pct: [0.44, 0.6417] },
    { team: 'blue', label: 'HF',  pct: [0.645, 0.2667] },
    { team: 'blue', label: 'CHF', pct: [0.645, 0.5] },
    { team: 'blue', label: 'HF',  pct: [0.645, 0.7333] },
    { team: 'blue', label: 'FP',  pct: [0.765, 0.3583] },
    { team: 'blue', label: 'FF',  pct: [0.785, 0.5] },
    { team: 'blue', label: 'FP',  pct: [0.765, 0.6417] },
    { team: 'red',  label: 'BP',  pct: [0.835, 0.6417] },
    { team: 'red',  label: 'FB',  pct: [0.85, 0.5] },
    { team: 'red',  label: 'BP',  pct: [0.835, 0.3583] },
    { team: 'red',  label: 'HB',  pct: [0.71, 0.7333] },
    { team: 'red',  label: 'CHB', pct: [0.71, 0.5] },
    { team: 'red',  label: 'HB',  pct: [0.71, 0.2667] },
    { team: 'red',  label: 'W',   pct: [0.532, 0.8167] },
    { team: 'red',  label: 'W',   pct: [0.532, 0.1833] },
    { team: 'red',  label: 'C',   pct: [0.605, 0.6] },
    { team: 'red',  label: 'RK',  pct: [0.53, 0.5] },
    { team: 'red',  label: 'RR',  pct: [0.56, 0.6417] },
    { team: 'red',  label: 'R',   pct: [0.56, 0.3583] },
    { team: 'red',  label: 'HF',  pct: [0.355, 0.7333] },
    { team: 'red',  label: 'CHF', pct: [0.355, 0.5] },
    { team: 'red',  label: 'HF',  pct: [0.355, 0.2667] },
    { team: 'red',  label: 'FP',  pct: [0.235, 0.6417] },
    { team: 'red',  label: 'FF',  pct: [0.215, 0.5] },
    { team: 'red',  label: 'FP',  pct: [0.235, 0.3583] },
  ],

  // ─── ICE / ROLLER HOCKEY ────────────────────────────────────────────────────

  ice_hockey: [
    // IIHF: 6v6 (5 skaters + GK). 2-1-2 formation.
    // Court x=70–930. Crease: left x=127 w=40 → centre x=147; right x=833 w=40 → centre x=853.
    { team: 'blue', label: 'GK', pct: [0.15, 0.50] },
    { team: 'blue', label: 'LD', pct: [0.22, 0.30] },
    { team: 'blue', label: 'RD', pct: [0.22, 0.70] },
    { team: 'blue', label: 'C',  pct: [0.32, 0.50] },
    { team: 'blue', label: 'LW', pct: [0.38, 0.25] },
    { team: 'blue', label: 'RW', pct: [0.38, 0.75] },
    { team: 'red',  label: 'GK', pct: [0.85, 0.50] },
    { team: 'red',  label: 'LD', pct: [0.78, 0.70] },
    { team: 'red',  label: 'RD', pct: [0.78, 0.30] },
    { team: 'red',  label: 'C',  pct: [0.68, 0.50] },
    { team: 'red',  label: 'LW', pct: [0.62, 0.75] },
    { team: 'red',  label: 'RW', pct: [0.62, 0.25] },
  ],

  roller_hockey: [
    // FIRS: 5v5 (4 skaters + GK) — no blue lines, more open game.
    // Court x=70–930. Goal rect: left x=70 w=40 → centre x=90; right x=890 w=40 → centre x=910.
    { team: 'blue', label: 'GK', pct: [0.09, 0.50] },
    { team: 'blue', label: 'LD', pct: [0.24, 0.30] },
    { team: 'blue', label: 'RD', pct: [0.24, 0.70] },
    { team: 'blue', label: 'LW', pct: [0.38, 0.28] },
    { team: 'blue', label: 'RW', pct: [0.38, 0.72] },
    { team: 'red',  label: 'GK', pct: [0.91, 0.50] },
    { team: 'red',  label: 'LD', pct: [0.76, 0.70] },
    { team: 'red',  label: 'RD', pct: [0.76, 0.30] },
    { team: 'red',  label: 'LW', pct: [0.62, 0.72] },
    { team: 'red',  label: 'RW', pct: [0.62, 0.28] },
  ],

  // ─── BEACH SPORTS ───────────────────────────────────────────────────────────

  beach_volleyball: [
    // FIVB Beach: 2v2.
    { team: 'blue', label: 'A1', pct: [0.18, 0.30] },
    { team: 'blue', label: 'A2', pct: [0.18, 0.70] },
    { team: 'red',  label: 'B1', pct: [0.82, 0.30] },
    { team: 'red',  label: 'B2', pct: [0.82, 0.70] },
  ],

  beach_handball: [
    // IHF Beach: 4v4 (3 outfield + GK). Rotating GK/field.
    // Court x=176–824. Goal rect: left x=176 w=20 → centre x=186; right x=804 w=20 → centre x=814.
    { team: 'blue', label: 'GK', pct: [0.19, 0.50] },
    { team: 'blue', label: 'LW', pct: [0.25, 0.25] },
    { team: 'blue', label: 'PV', pct: [0.32, 0.50] },
    { team: 'blue', label: 'RW', pct: [0.25, 0.75] },
    { team: 'red',  label: 'GK', pct: [0.81, 0.50] },
    { team: 'red',  label: 'LW', pct: [0.75, 0.75] },
    { team: 'red',  label: 'PV', pct: [0.68, 0.50] },
    { team: 'red',  label: 'RW', pct: [0.75, 0.25] },
  ],

  beach_soccer: [
    // FIFA Beach Soccer: 5v5 (4 outfield + GK).
    // Court x=130–870. Goal rect: left x=130 w=35 → centre x=147; right x=835 w=35 → centre x=852.
    { team: 'blue', label: 'GK', pct: [0.15, 0.50] },
    { team: 'blue', label: 'DF', pct: [0.20, 0.50] },
    { team: 'blue', label: 'LW', pct: [0.30, 0.25] },
    { team: 'blue', label: 'RW', pct: [0.30, 0.75] },
    { team: 'blue', label: 'FW', pct: [0.40, 0.50] },
    { team: 'red',  label: 'GK', pct: [0.85, 0.50] },
    { team: 'red',  label: 'DF', pct: [0.80, 0.50] },
    { team: 'red',  label: 'LW', pct: [0.70, 0.75] },
    { team: 'red',  label: 'RW', pct: [0.70, 0.25] },
    { team: 'red',  label: 'FW', pct: [0.60, 0.50] },
  ],

  padbol: [
    // Padbol (padel + football): 2v2.
    { team: 'blue', label: 'A1', pct: [0.18, 0.32] },
    { team: 'blue', label: 'A2', pct: [0.18, 0.68] },
    { team: 'red',  label: 'B1', pct: [0.82, 0.32] },
    { team: 'red',  label: 'B2', pct: [0.82, 0.68] },
  ],

  // ─── LACROSSE ───────────────────────────────────────────────────────────────

  lacrosse: [
    // World Lacrosse, 10 a side: three attackers stay in the attacking half.
    { team: 'blue', label: 'GK',  pct: [0.175, 0.5] },
    { team: 'blue', label: 'D',   pct: [0.29, 0.2833] },
    { team: 'blue', label: 'D',   pct: [0.27, 0.5] },
    { team: 'blue', label: 'D',   pct: [0.29, 0.7167] },
    { team: 'blue', label: 'M',   pct: [0.455, 0.2167] },
    { team: 'blue', label: 'M',   pct: [0.455, 0.5] },
    { team: 'blue', label: 'M',   pct: [0.455, 0.7833] },
    { team: 'blue', label: 'A',   pct: [0.77, 0.3583] },
    { team: 'blue', label: 'A',   pct: [0.66, 0.5] },
    { team: 'blue', label: 'A',   pct: [0.78, 0.6417] },
    { team: 'red',  label: 'GK',  pct: [0.825, 0.5] },
    { team: 'red',  label: 'D',   pct: [0.71, 0.7167] },
    { team: 'red',  label: 'D',   pct: [0.73, 0.5] },
    { team: 'red',  label: 'D',   pct: [0.71, 0.2833] },
    { team: 'red',  label: 'M',   pct: [0.545, 0.7833] },
    { team: 'red',  label: 'M',   pct: [0.545, 0.5] },
    { team: 'red',  label: 'M',   pct: [0.545, 0.2167] },
    { team: 'red',  label: 'A',   pct: [0.23, 0.6417] },
    { team: 'red',  label: 'A',   pct: [0.34, 0.5] },
    { team: 'red',  label: 'A',   pct: [0.22, 0.3583] },
  ],

  // ─── WATER POLO ─────────────────────────────────────────────────────────────

  water_polo: [
    // FINA: 7v7 (6 field + GK). 3-3 formation.
    // Court x=140–860. Goal rect: left x=140 w=55 → centre x=167; right x=805 w=55 → centre x=832.
    { team: 'blue', label: 'GK', pct: [0.17, 0.50] },
    { team: 'blue', label: 'L1', pct: [0.20, 0.22] },
    { team: 'blue', label: 'C',  pct: [0.22, 0.50] },
    { team: 'blue', label: 'R1', pct: [0.20, 0.78] },
    { team: 'blue', label: 'L2', pct: [0.32, 0.28] },
    { team: 'blue', label: 'CF', pct: [0.38, 0.50] },
    { team: 'blue', label: 'R2', pct: [0.32, 0.72] },
    { team: 'red',  label: 'GK', pct: [0.83, 0.50] },
    { team: 'red',  label: 'L1', pct: [0.80, 0.78] },
    { team: 'red',  label: 'C',  pct: [0.78, 0.50] },
    { team: 'red',  label: 'R1', pct: [0.80, 0.22] },
    { team: 'red',  label: 'L2', pct: [0.68, 0.72] },
    { team: 'red',  label: 'CF', pct: [0.62, 0.50] },
    { team: 'red',  label: 'R2', pct: [0.68, 0.28] },
  ],

  fistball: [
    // IFA standard: 5v5 on a 50m×20m court, net at centre.
    // Court x=70–930, y=124–476. Net at x=500.
    // Formation: 1 back (x≈0.15/0.85) + 2 mid (x≈0.28/0.72) + 2 front (x≈0.41/0.59)
    { team: 'blue', label: 'P1', pct: [0.15, 0.50] },
    { team: 'blue', label: 'P2', pct: [0.28, 0.28] },
    { team: 'blue', label: 'P3', pct: [0.28, 0.72] },
    { team: 'blue', label: 'P4', pct: [0.41, 0.33] },
    { team: 'blue', label: 'P5', pct: [0.41, 0.67] },
    { team: 'red',  label: 'P1', pct: [0.85, 0.50] },
    { team: 'red',  label: 'P2', pct: [0.72, 0.72] },
    { team: 'red',  label: 'P3', pct: [0.72, 0.28] },
    { team: 'red',  label: 'P4', pct: [0.59, 0.67] },
    { team: 'red',  label: 'P5', pct: [0.59, 0.33] },
  ],

  // ─── WHITEBOARD (blank canvas — no default tokens) ────────────────────────
  whiteboard: [],

};

// ─── FORMATION PRESETS ────────────────────────────────────────────────────────
// Each entry: { id, name, desc, tokens }, where tokens holds BOTH teams, as in
// SPORT_TOKENS. Places are written in board units (1000 x 600), [label, x, y].
const _at = (team, places) => places.map(([label, x, y]) =>
  ({ team, label, pct: [+(x / 1000).toFixed(4), +(y / 600).toFixed(4)] }));
// Blue, and red as blue turned round by 180 degrees: its left stays its left.
const _m = places => [..._at('blue', places), ..._at('red', places.map(([label, x, y]) => [label, 1000 - x, 600 - y]))];
const _vs = (blue, red) => [..._at('blue', blue), ..._at('red', red)];

const _FB_BACKS = [['GK',150,300], ['LB',205,130], ['CB',190,245], ['CB',190,355], ['RB',205,470]];
// Half a pitch: ten attackers on the left goal, against the keeper and the back four.
const _FH_BACKS = [['RB',465,110], ['CB',480,235], ['CB',480,365], ['LB',465,490]];
const _FH_RED = [['GK',148,300], ['LB',235,140], ['CB',235,240], ['CB',235,360], ['RB',235,460]];
const _HK_BACKS = [['GK',115,300], ['LB',195,120], ['CB',180,240], ['CB',180,360], ['RB',195,480]];
const _AF_LINE = [['LT',468,212], ['LG',468,256], ['C',468,300], ['RG',468,344], ['RT',468,388]];
const _AF_43 = [['DE',535,205], ['DT',535,268], ['DT',535,332], ['DE',535,405], ['LB',605,215], ['LB',605,300], ['LB',605,385],
  ['CB',560,145], ['CB',560,465], ['SS',700,215], ['FS',720,360]];

export const FORMATIONS = {

  football_full: [
    { id:'4-3-3',   name:'4-3-3',   desc:'Classic / Pressing', tokens: _m([..._FB_BACKS,
      ['LM',320,190], ['CM',300,300], ['RM',320,410], ['LW',420,125], ['ST',420,300], ['RW',420,475]]) },
    { id:'4-4-2',   name:'4-4-2',   desc:'Flat Midfield', tokens: _m([..._FB_BACKS,
      ['LM',310,120], ['CM',300,235], ['CM',300,365], ['RM',310,480], ['ST',420,235], ['ST',420,365]]) },
    { id:'4-2-3-1', name:'4-2-3-1', desc:'Double Pivot', tokens: _m([..._FB_BACKS,
      ['DM',270,240], ['DM',270,360], ['LM',355,120], ['AM',350,300], ['RM',355,480], ['ST',440,300]]) },
    { id:'3-5-2',   name:'3-5-2',   desc:'Wing-Backs', tokens: _m([
      ['GK',150,300], ['CB',200,170], ['CB',195,300], ['CB',200,430],
      ['LWB',290,90], ['CM',300,200], ['CM',300,300], ['CM',300,400], ['RWB',290,510], ['ST',420,235], ['ST',420,365]]) },
    { id:'4-1-4-1', name:'4-1-4-1', desc:'Low Block', tokens: _m([..._FB_BACKS,
      ['DM',270,300], ['LM',360,110], ['CM',360,230], ['CM',360,370], ['RM',360,490], ['ST',440,300]]) },
    { id:'5-3-2',   name:'5-3-2',   desc:'Defensive', tokens: _m([
      ['GK',150,300], ['LWB',220,80], ['CB',200,190], ['CB',195,300], ['CB',200,410], ['RWB',220,520],
      ['LM',300,170], ['CM',300,300], ['RM',300,430], ['ST',420,235], ['ST',420,365]]) },
  ],

  // Blue attacks to the left here, so its left side is the lower one.
  football_half: [
    { id:'4-3-3',   name:'4-3-3',   desc:'Classic / Pressing', tokens: _vs([
      ['RW',310,110], ['ST',290,300], ['LW',310,490], ['RM',390,200], ['CM',400,300], ['LM',390,400], ..._FH_BACKS], _FH_RED) },
    { id:'4-4-2',   name:'4-4-2',   desc:'Flat Midfield', tokens: _vs([
      ['ST',290,240], ['ST',290,360], ['RM',390,110], ['CM',390,240], ['CM',390,360], ['LM',390,490], ..._FH_BACKS], _FH_RED) },
    { id:'4-2-3-1', name:'4-2-3-1', desc:'Double Pivot', tokens: _vs([
      ['ST',290,300], ['RM',345,120], ['AM',355,300], ['LM',345,480], ['DM',415,235], ['DM',415,365], ..._FH_BACKS], _FH_RED) },
    { id:'3-5-2',   name:'3-5-2',   desc:'Wing-Backs', tokens: _vs([
      ['ST',290,240], ['ST',290,360], ['RWB',400,95], ['CM',380,200], ['CM',370,300], ['CM',380,400], ['LWB',400,505],
      ['CB',480,180], ['CB',480,300], ['CB',480,420]], _FH_RED) },
    { id:'4-1-4-1', name:'4-1-4-1', desc:'Low Block', tokens: _vs([
      ['ST',290,300], ['RM',350,110], ['CM',355,230], ['CM',355,370], ['LM',350,490], ['DM',420,300], ..._FH_BACKS], _FH_RED) },
    { id:'5-3-2',   name:'5-3-2',   desc:'Defensive', tokens: _vs([
      ['ST',290,240], ['ST',290,360], ['RM',375,180], ['CM',375,300], ['LM',375,420],
      ['RWB',455,95], ['CB',480,190], ['CB',480,300], ['CB',480,410], ['LWB',455,505]], _FH_RED) },
  ],

  // The basket is at (118,300), the three-point line 207 from it.
  basketball_full: [
    { id:'man',   name:'Man-to-Man', desc:'Standard 5v5', tokens: _m([
      ['PG',420,300], ['SG',340,150], ['SF',340,450], ['PF',225,205], ['C',225,395]]) },
    { id:'2-3',   name:'2-3 Zone',   desc:'Paint Protection', tokens: _m([
      ['G',270,216], ['G',270,384], ['F',180,110], ['C',140,300], ['F',180,490]]) },
    { id:'1-3-1', name:'1-3-1 Zone', desc:'Trapping', tokens: _m([
      ['G',300,300], ['W',220,132], ['H',200,300], ['W',220,468], ['C',130,300]]) },
    { id:'5-out', name:'5-Out',      desc:'Perimeter Spacing', tokens: _m([
      ['PG',350,300], ['SG',290,140], ['SF',290,460], ['PF',130,84], ['C',130,516]]) },
    { id:'horns', name:'Horns',      desc:'Pick & Roll', tokens: _m([
      ['PG',350,300], ['SG',130,84], ['SF',130,516], ['PF',250,225], ['C',250,375]]) },
  ],

  // The basket is at (324,300). Against man-to-man defence the red players are
  // listed in the order of the blue player each of them guards.
  basketball_half: [
    { id:'man',   name:'Man-to-Man', desc:'Standard', tokens: _vs(
      [['PG',610,300], ['SG',530,130], ['SF',530,470], ['PF',415,195], ['C',365,415]],
      [['G',540,300], ['G',470,170], ['F',470,430], ['F',365,232], ['C',318,372]]) },
    { id:'2-3',   name:'2-3 Zone',   desc:'Paint Protection', tokens: _vs(
      [['PG',590,300], ['SG',540,140], ['SF',540,460], ['PF',330,92], ['C',430,300]],
      [['G',480,235], ['G',480,365], ['F',385,170], ['C',365,300], ['F',385,430]]) },
    { id:'1-3-1', name:'1-3-1 Zone', desc:'Trapping', tokens: _vs(
      [['PG',600,300], ['SG',530,140], ['SF',530,460], ['PF',475,235], ['C',340,400]],
      [['G',520,300], ['W',420,165], ['H',430,300], ['W',420,435], ['C',350,300]]) },
    { id:'5-out', name:'5-Out',      desc:'Perimeter Spacing', tokens: _vs(
      [['PG',590,300], ['SG',520,140], ['SF',520,460], ['PF',335,88], ['C',335,512]],
      [['G',525,300], ['G',465,185], ['F',465,415], ['F',332,154], ['C',332,446]]) },
    { id:'horns', name:'Horns',      desc:'Pick & Roll', tokens: _vs(
      [['PG',590,300], ['SG',330,88], ['SF',330,512], ['PF',465,225], ['C',465,375]],
      [['G',525,300], ['G',328,157], ['F',328,443], ['F',409,255], ['C',409,345]]) },
  ],

  // From the top: positions 4, 3, 2 at the net, then 5, 6, 1 behind.
  volleyball: [
    { id:'5-1',  name:'5-1',         desc:'One Setter System', tokens: _m([
      ['OPP',420,150], ['MB',420,300], ['OH',420,450], ['OH',180,150], ['MB',160,300], ['S',180,450]]) },
    { id:'6-2',  name:'6-2',         desc:'Two Setter System', tokens: _m([
      ['S',420,150], ['MB',420,300], ['OH',420,450], ['OH',180,150], ['MB',160,300], ['S',180,450]]) },
    { id:'4-2',  name:'4-2',         desc:'Four Hitters', tokens: _m([
      ['OH',420,150], ['S',420,300], ['OH',420,450], ['OH',180,150], ['S',160,300], ['OH',180,450]]) },
    // Five receive in a W; the setter, in position 3, waits at the net.
    { id:'recv', name:'Receive (W)', desc:'Serve Receive', tokens: _m([
      ['OH',290,140], ['S',450,300], ['MB',290,460], ['L',160,220], ['OPP',290,300], ['OH',160,380]]) },
  ],

  handball: [
    { id:'atk-42pv', name:'Attack 4-2', desc:'Standard Attack', tokens: _m([
      ['GK',90,300], ['LW',250,118], ['LB',320,205], ['CB',310,300], ['RB',320,395], ['RW',250,482], ['PV',405,300]]) },
    { id:'atk-33',   name:'Attack 3-3', desc:'3 Back, 3 Front', tokens: _m([
      ['GK',90,300], ['LW',260,112], ['PV',280,300], ['RW',260,488], ['LB',360,168], ['CB',360,300], ['RB',360,432]]) },
    { id:'def-60',   name:'Def 6-0',    desc:'Flat Defense', tokens: _m([
      ['GK',90,300], ['LW',160,130], ['LB',222,180], ['CB',228,262], ['CB',228,338], ['RB',222,420], ['RW',160,470]]) },
    { id:'def-51',   name:'Def 5-1',    desc:'One Floater', tokens: _m([
      ['GK',90,300], ['LW',160,130], ['LB',220,198], ['CB',228,300], ['RB',220,402], ['RW',160,470], ['CB',300,300]]) },
    { id:'def-42',   name:'Def 4-2',    desc:'Two Advanced', tokens: _m([
      ['GK',90,300], ['LW',165,140], ['CB',226,238], ['CB',226,362], ['RW',165,460], ['LB',300,192], ['RB',300,408]]) },
  ],

  ice_hockey: [
    { id:'2-1-2',  name:'2-1-2',       desc:'Standard 5v5', tokens: _m([
      ['GK',150,300], ['LD',220,180], ['RD',220,420], ['C',320,300], ['LW',380,150], ['RW',380,450]]) },
    { id:'1-2-2',  name:'1-2-2 Trap',  desc:'Neutral Zone Trap', tokens: _m([
      ['GK',150,300], ['D',260,300], ['LW',320,168], ['RW',320,432], ['C',380,228], ['F',380,372]]) },
    // The red player marked P serves a penalty, beside the rink.
    { id:'pp-umb', name:'Umbrella PP', desc:'Power Play 5v4', tokens: _vs(
      [['GK',150,300], ['D',630,300], ['LW',680,120], ['C',720,300], ['RW',680,480], ['F',800,300]],
      [['GK',850,300], ['F',720,192], ['F',720,408], ['D',780,192], ['D',780,408], ['P',500,60]]) },
    { id:'pk-box', name:'Box PK',      desc:'Penalty Kill 4v5', tokens: _vs(
      [['GK',150,300], ['D',630,300], ['LW',680,132], ['RW',680,468], ['F',735,255], ['F',735,345]],
      [['GK',850,300], ['F',700,210], ['F',700,390], ['D',770,210], ['D',770,390], ['P',500,60]]) },
  ],

  field_hockey: [
    { id:'4-3-3',   name:'4-3-3',   desc:'Classic', tokens: _m([..._HK_BACKS,
      ['LM',300,170], ['CM',300,300], ['RM',300,430], ['LF',410,130], ['CF',410,300], ['RF',410,470]]) },
    { id:'4-4-2',   name:'4-4-2',   desc:'Flat Midfield', tokens: _m([..._HK_BACKS,
      ['LM',300,120], ['CM',300,230], ['CM',300,370], ['RM',300,480], ['ST',400,230], ['ST',400,370]]) },
    { id:'3-4-3',   name:'3-4-3',   desc:'Attacking', tokens: _m([
      ['GK',115,300], ['CB',180,170], ['CB',180,300], ['CB',180,430],
      ['LWB',250,90], ['LM',300,210], ['RM',300,390], ['RWB',250,510], ['LF',400,120], ['CF',400,300], ['RF',400,480]]) },
    { id:'3-3-3-1', name:'3-3-3-1', desc:'Diamond Attack', tokens: _m([
      ['GK',115,300], ['CB',160,168], ['CB',160,300], ['CB',160,432],
      ['LM',260,132], ['CM',260,300], ['RM',260,468], ['LF',350,168], ['CF',350,300], ['RF',350,432], ['ST',430,300]]) },
  ],

  // The snap is on the 50-yard line, x=500; seven of blue stand on the line.
  american_football: [
    { id:'shotgun-43', name:'Shotgun vs 4-3', desc:'Spread Offense', tokens: _vs([..._AF_LINE,
      ['TE',468,432], ['WR',468,145], ['WR',440,465], ['QB',405,300], ['RB',405,240], ['FB',405,360]], _AF_43) },
    { id:'i-form-43',  name:'I-Form vs 4-3',  desc:'Power Run', tokens: _vs([..._AF_LINE,
      ['TE',468,432], ['WR',468,145], ['WR',440,465], ['QB',420,300], ['FB',360,300], ['HB',300,300]], _AF_43) },
    { id:'trips-nic',  name:'Trips vs Nickel', desc:'3-Wide Receiver', tokens: _vs([..._AF_LINE,
      ['WR',468,118], ['WR',440,150], ['WR',430,190], ['WR',468,480], ['QB',405,300], ['RB',405,360]],
      [['DE',535,205], ['DT',535,268], ['DT',535,332], ['DE',535,405], ['LB',605,255], ['LB',605,350],
       ['NB',580,165], ['CB',560,120], ['CB',560,480], ['SS',700,215], ['FS',720,360]]) },
    { id:'pistol-34',  name:'Pistol vs 3-4',  desc:'Option Play', tokens: _vs([..._AF_LINE,
      ['TE',468,432], ['WR',468,145], ['WR',440,465], ['QB',405,300], ['RB',345,300], ['FB',405,360]],
      [['DE',535,225], ['NT',535,300], ['DE',535,375], ['OLB',580,190], ['ILB',605,260], ['ILB',605,340], ['OLB',580,415],
       ['CB',560,145], ['CB',560,465], ['SS',700,215], ['FS',720,330]]) },
  ],

  futsal: [
    // As in our play "3-1 Rotation": the wingers a little in front of the last player, one up front.
    { id:'3-1',   name:'3-1 With Pivot', desc:'Attack', tokens: _m([
      ['GK',90,300], ['FX',195,300], ['AL',240,140], ['AR',240,460], ['PI',405,300]]) },
    // Nobody in front: four across the court, 11 metres from their own goal line.
    { id:'4-0',   name:'4-0 Line',      desc:'No Pivot', tokens: _m([
      ['GK',90,300], ['AL',306,145], ['FL',306,248], ['FR',306,352], ['AR',306,455]]) },
    { id:'2-2',   name:'2-2 Flat',      desc:'Balanced Attack', tokens: _m([
      ['GK',90,300], ['FL',200,210], ['FR',200,390], ['AL',360,210], ['AR',360,390]]) },
    { id:'1-2-1', name:'1-2-1 Diamond', desc:'Balanced', tokens: _m([
      ['GK',90,300], ['FX',200,300], ['AL',310,165], ['AR',310,435], ['PI',415,300]]) },
    { id:'1-3',   name:'1-3 Press',     desc:'High Pressure', tokens: _m([
      ['GK',90,300], ['FX',180,300], ['AL',280,150], ['PI',320,300], ['AR',280,450]]) },
  ],

  rugby_union: [
    { id:'open-play', name:'Open Play', desc:'Attacking Spread', tokens: _m([
      ['1',400,168], ['2',400,300], ['3',400,432], ['4',350,228], ['5',350,372], ['6',300,180], ['8',300,300], ['7',300,420],
      ['9',250,260], ['10',220,330], ['12',160,210], ['13',160,390], ['11',120,125], ['14',120,475], ['15',98,300]]) },
    { id:'def-line',  name:'Def Line',  desc:'Flat Line Defense', tokens: _m([
      ['1',350,180], ['2',350,300], ['3',350,420], ['4',320,240], ['5',320,360], ['6',280,192], ['8',280,300], ['7',280,408],
      ['9',235,255], ['10',210,325], ['12',180,210], ['13',180,390], ['11',140,125], ['14',140,475], ['15',98,300]]) },
    // The packs meet at x=500: front row, second row with the flankers, number 8.
    { id:'scrum',     name:'Scrum',     desc:'Set Piece', tokens: _m([
      ['1',478,256], ['2',478,300], ['3',478,344], ['6',436,234], ['4',436,278], ['5',436,322], ['7',436,366], ['8',394,300],
      ['9',478,205], ['10',300,240], ['12',240,190], ['13',210,390], ['11',160,125], ['14',160,475], ['15',98,300]]) },
  ],

};

/**
 * Returns a deep copy of the default token list for the given court ID.
 * Falls back to basketball_full if the courtId is not recognised.
 * Whiteboard intentionally has no tokens — coaches start fresh.
 *
 * @param {string} courtId
 * @returns {{ team: string, label: string, pct: [number, number] }[]}
 */
// Sports that have a ball/puck/shuttlecock token added by default.
// Whiteboard is excluded; all other supported sports get a ball at court centre.
const BALL_SPORTS = new Set([
  'tennis_singles','tennis_doubles','padel','pickleball','badminton_singles','badminton_doubles',
  'squash','table_tennis','racquetball','beach_tennis',
  'handball','futsal','futsal_mini','basketball_full','basketball_half','volleyball','floorball',
  'korfball','netball','football_full','football_half','rugby_union','rugby_league','field_hockey',
  'indoor_hockey','gaelic_football','hurling','american_football','australian_rules',
  'ice_hockey','roller_hockey','beach_volleyball','beach_handball','beach_soccer','padbol',
  'lacrosse','water_polo','fistball',
]);

// Where the ball lies when a board opens: in the centre, unless the game starts elsewhere.
const BALL_START = {
  netball: [0.525, 0.4667],   // in the hands of the blue Centre
  basketball_half: [0.64, 0.53],   // beside the blue point guard
};

/**
 * Returns the formation presets for the given court ID, or null if none defined.
 * Tokens in each formation are deep copies so callers can mutate safely.
 * @param {string} courtId
 * @returns {Array|null}
 */
export function getFormations(courtId) {
  const list = FORMATIONS[courtId];
  if (!list) return null;
  return list.map(f => ({
    ...f,
    tokens: f.tokens.map(t => ({ ...t, pct: [...t.pct] })),
  }));
}

export function getDefaultTokens(courtId) {
  if (courtId === 'whiteboard') return [];
  const tokens = (SPORT_TOKENS[courtId] || SPORT_TOKENS['basketball_full'])
    .map(t => ({ ...t, pct: [...t.pct] }));
  // Add a sport-specific ball token at centre court for all ball sports
  if (BALL_SPORTS.has(courtId)) {
    tokens.push({ team: 'ball', label: '', pct: [...(BALL_START[courtId] || [0.5, 0.5])] });
  }
  return tokens;
}
