// Shared by community.html and profile.html: turning a published play into
// markup. Everything in a play was typed or drawn by someone else, so text is
// escaped (quotes included), numbers must be numbers and colours must be hex.
(function () {
  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function safeNum(v, fallback) {
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  }
  function safeColor(v, fallback) {
    return typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : fallback;
  }

  // Court background colours keyed by courtId, for a court with no drawing.
  const COURT_BG = {
    tennis_singles:'#1d4ed8', tennis_doubles:'#1d4ed8',
    padel:'#1a4a6e', pickleball:'#1a4a6e', squash:'#c2410c',
    badminton_singles:'#0891b2', badminton_doubles:'#0891b2',
    table_tennis:'#166534', racquetball:'#b45309', beach_tennis:'#d97706',
    football_full:'#15803d', football_half:'#15803d',
    futsal:'#065f46', futsal_mini:'#065f46',
    basketball_full:'#92400e', basketball_half:'#92400e',
    volleyball:'#1e40af', floorball:'#374151',
    korfball:'#166534', netball:'#7c3aed',
    rugby_union:'#15803d', rugby_league:'#15803d',
    field_hockey:'#166534', gaelic_football:'#15803d',
    hurling:'#166534', american_football:'#14532d',
    australian_rules:'#1a3a2a', ice_hockey:'#1e3a5f',
    roller_hockey:'#374151', beach_volleyball:'#b45309',
    beach_handball:'#b45309', beach_soccer:'#0369a1',
    padbol:'#0c4a6e', indoor_hockey:'#065f46',
    lacrosse:'#166534', water_polo:'#1e40af',
    fistball:'#166534', handball:'#0284c7',
    whiteboard:'#1e293b',
  };
  // Sport → emoji mapping
  const SPORT_EMOJI = {
    'football': '⚽', 'soccer': '⚽', 'basketball': '🏀',
    'tennis': '🎾', 'padel': '🎾', 'squash': '🎾', 'badminton': '🏸',
    'pickleball': '🏓', 'table tennis': '🏓',
    'volleyball': '🏐', 'beach volleyball': '🏐',
    'handball': '🤾', 'futsal': '⚽', 'floorball': '🏑',
    'hockey': '🏑', 'field hockey': '🏑', 'ice hockey': '🏒',
    'roller hockey': '🏒', 'indoor hockey': '🏑', 'hurling': '🏑',
    'rugby': '🏉', 'rugby league': '🏉', 'rugby union': '🏉',
    'american football': '🏈', 'gaelic football': '⚽',
    'australian rules': '🏉', 'lacrosse': '🥍',
    'netball': '🏐', 'baseball': '⚾', 'softball': '⚾',
    'cricket': '🏏', 'polo': '🐎',
    'korfball': '🏀', 'fistball': '🏐', 'racquetball': '🎾', 'padbol': '⚽', '5-a-side': '⚽', 'water polo': '🤽',
    'whiteboard': '📋'
  };

  function sportEmoji(sport) {
    if (!sport) return '🏟';
    const s = sport.toLowerCase();
    // The longest name that fits: American football is not football.
    const name = Object.keys(SPORT_EMOJI).filter(k => s.includes(k)).sort((a, b) => b.length - a.length)[0];
    return name ? SPORT_EMOJI[name] : '🏟';
  }

  const own = (obj, key) => (obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : null);
  const items = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);

  // The arrowheads need an id of their own on the whole page.
  let heads = 0;
  function renderThumbSvg(play) {
    // The real court (lines, markings, colours) if there is one, else a flat colour
    const court = own(window.COURT_SVGS, play.courtId)
      || `<rect width="1000" height="600" fill="${own(COURT_BG, play.courtId) || '#1e293b'}"/>`;

    const objects = items(play.objects).map(o => {
      const pts = Array.isArray(o.points) ? o.points.filter(Array.isArray)
        : (o.x1 !== undefined ? [[o.x1, o.y1], [o.x2, o.y2]] : []);
      if (pts.length < 2) return '';
      const w = safeNum(o.lineWidth, 0) || 3, color = safeColor(o.color, '#fff');
      const dashed = (o.type === 'dashed-arrow' || o.type === 'dash') ? 'stroke-dasharray="20,12"' : '';
      const id = o.type === 'line' ? '' : `head${++heads}`;
      const head = id && `<defs><marker id="${id}" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L8,3 z" fill="${color}"/></marker></defs>`;
      const d = pts.map((p, i) => `${i ? ' L' : 'M'}${safeNum(p[0], 0)},${safeNum(p[1], 0)}`).join('');
      return `${head}<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" ${dashed} ${id && `marker-end="url(#${id})"`} stroke-linecap="round"/>`;
    }).join('');

    const tokens = items(play.tokens).map(tk => {
      if (!Array.isArray(tk.pct) || tk.pct.length < 2) return '';
      const cx = safeNum(tk.pct[0], 0) * 1000;
      const cy = safeNum(tk.pct[1], 0) * 600;
      if (tk.team === 'ball') return `<circle cx="${cx}" cy="${cy}" r="16" fill="#f5f5f0" stroke="#78716c" stroke-width="3"/>`;
      const fill = tk.team === 'red' ? '#ef4444' : '#60a5fa';
      const label = String(tk.label == null ? '' : tk.label).slice(0, 4);
      return `<circle cx="${cx}" cy="${cy}" r="26" fill="${fill}" stroke="#fff" stroke-width="5"/>
              <text x="${cx}" y="${cy + 9}" text-anchor="middle" fill="#fff" font-size="20" font-weight="700" font-family="system-ui">${escHtml(label)}</text>`;
    }).join('');

    return `<svg viewBox="0 0 1000 600" xmlns="http://www.w3.org/2000/svg">
      ${court}
      ${objects}
      ${tokens}
    </svg>`;
  }

  window.PlayHtml = { escHtml, safeNum, safeColor, sportEmoji, renderThumbSvg };
})();
