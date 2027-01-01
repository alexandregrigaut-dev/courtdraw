// Made by scripts/sync-courts.mjs from the balls in courtdraw-app.html: change them there.
const SPORT_BALL_TYPE = {
  tennis_singles:'tennis', tennis_doubles:'tennis', padel:'tennis',
  pickleball:'tennis', squash:'tennis', racquetball:'tennis', beach_tennis:'tennis',
  badminton_singles:'shuttlecock', badminton_doubles:'shuttlecock',
  table_tennis:'ping_pong',
  football_full:'soccer', football_half:'soccer', futsal:'soccer',
  futsal_mini:'soccer', beach_soccer:'soccer', padbol:'soccer', gaelic_football:'soccer',
  handball:'handball', beach_handball:'handball',
  basketball_full:'basketball', basketball_half:'basketball',
  korfball:'basketball', netball:'netball',
  volleyball:'volleyball', beach_volleyball:'volleyball',
  water_polo:'volleyball', fistball:'volleyball',
  rugby_union:'rugby', rugby_league:'rugby', hurling:'hockey_ball', australian_rules:'rugby',
  american_football:'american_football',
  field_hockey:'hockey_ball', indoor_hockey:'hockey_ball',
  floorball:'hockey_ball', lacrosse:'hockey_ball',
  ice_hockey:'puck', roller_hockey:'hockey_ball',
};

function ballSvg(courtId) {
  const type = (Object.hasOwn(SPORT_BALL_TYPE, courtId) && SPORT_BALL_TYPE[courtId]) || 'soccer';
  const svgs = {
    soccer: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" fill="white" stroke="#222" stroke-width="1.5"/>
      <polygon points="12,2 14.5,7.5 12,10 9.5,7.5" fill="#111"/>
      <polygon points="19,9 20,14 16.5,15.5 14,12 16,8" fill="#111"/>
      <polygon points="18,18 14.5,21 11.5,19.5 12.5,15.5 16,15.5" fill="#111"/>
      <polygon points="9.5,19.5 6,21 4.5,17 7.5,15 10.5,15.5" fill="#111"/>
      <polygon points="4.5,9 8.5,8 10,11.5 7.5,15 4,13.5" fill="#111"/>
    </svg>`,
    basketball: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" fill="#E06010" stroke="#111" stroke-width="1.5"/>
      <path d="M1 12 Q6 8,12 8 Q18 8,23 12" stroke="#111" stroke-width="1.5" fill="none"/>
      <path d="M1 12 Q6 16,12 16 Q18 16,23 12" stroke="#111" stroke-width="1.5" fill="none"/>
      <path d="M12 1 Q16 6,16 12 Q16 18,12 23" stroke="#111" stroke-width="1.5" fill="none"/>
      <path d="M12 1 Q8 6,8 12 Q8 18,12 23" stroke="#111" stroke-width="1.5" fill="none"/>
    </svg>`,
    netball: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" fill="#FFF4DC" stroke="#333" stroke-width="1.5"/>
      <path d="M12 1 V23 M1 12 H23" stroke="#0E7490" stroke-width="1.6" fill="none"/>
      <path d="M4 4.4 Q9 12,4 19.6 M20 4.4 Q15 12,20 19.6" stroke="#0E7490" stroke-width="1.6" fill="none"/>
    </svg>`,
    volleyball: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" fill="white" stroke="#AAA" stroke-width="1.5"/>
      <path d="M12 1 Q19 5,22 12" stroke="#1B73E8" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M22 12 Q19 19,12 23" stroke="#E84040" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M12 23 Q5 19,2 12" stroke="#F5A623" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M2 12 Q5 5,12 1" stroke="#1B73E8" stroke-width="2" fill="none" stroke-linecap="round"/>
    </svg>`,
    tennis: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" fill="#C6E847" stroke="#9BAF1A" stroke-width="1.5"/>
      <path d="M2 9 Q8 12,12 12 Q16 12,22 9" stroke="white" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <path d="M2 15 Q8 12,12 12 Q16 12,22 15" stroke="white" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    </svg>`,
    shuttlecock: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="12" cy="19.5" rx="4" ry="3" fill="#F5ECD7" stroke="#AAA" stroke-width="1.2"/>
      <line x1="12" y1="16" x2="7" y2="4" stroke="#D4C4A0" stroke-width="1.5"/>
      <line x1="12" y1="16" x2="12" y2="3" stroke="#D4C4A0" stroke-width="1.5"/>
      <line x1="12" y1="16" x2="17" y2="4" stroke="#D4C4A0" stroke-width="1.5"/>
      <path d="M7 4 Q12 2,17 4" stroke="#D4C4A0" stroke-width="1" fill="none"/>
      <path d="M7.5 7 Q12 5,16.5 7" stroke="#DDD" stroke-width="0.8" fill="none"/>
      <path d="M8 10 Q12 8,16 10" stroke="#DDD" stroke-width="0.8" fill="none"/>
      <path d="M8.5 13 Q12 11,15.5 13" stroke="#DDD" stroke-width="0.8" fill="none"/>
    </svg>`,
    ping_pong: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" fill="white" stroke="#DDD" stroke-width="1.5"/>
      <circle cx="9" cy="9" r="2.5" fill="rgba(255,255,255,0.65)" stroke="rgba(220,220,220,0.5)" stroke-width="0.5"/>
    </svg>`,
    rugby: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="12" cy="12" rx="10" ry="6.5" fill="#7B3F00" stroke="#3D1C00" stroke-width="1.5"/>
      <line x1="12" y1="5.5" x2="12" y2="18.5" stroke="white" stroke-width="1.5"/>
      <line x1="9" y1="11" x2="15" y2="11" stroke="white" stroke-width="1"/>
      <line x1="9" y1="13" x2="15" y2="13" stroke="white" stroke-width="1"/>
    </svg>`,
    american_football: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="12" cy="12" rx="10" ry="6" fill="#7B3F00" stroke="#3D1C00" stroke-width="1.5" transform="rotate(-25,12,12)"/>
      <line x1="9.5" y1="9.5" x2="14.5" y2="14.5" stroke="white" stroke-width="1.5" transform="rotate(-25,12,12)"/>
      <line x1="8" y1="11" x2="12" y2="11" stroke="white" stroke-width="0.9" transform="rotate(-25,12,12)"/>
      <line x1="8.8" y1="13" x2="12.8" y2="13" stroke="white" stroke-width="0.9" transform="rotate(-25,12,12)"/>
    </svg>`,
    puck: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="12" cy="14.5" rx="10" ry="7" fill="#111" stroke="#333" stroke-width="1"/>
      <ellipse cx="12" cy="12" rx="10" ry="5.5" fill="#1A1A1A" stroke="#444" stroke-width="1"/>
      <ellipse cx="12" cy="11.5" rx="7" ry="3" fill="#252525"/>
    </svg>`,
    hockey_ball: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="9" fill="white" stroke="#CCC" stroke-width="1.5"/>
      <circle cx="9.5" cy="9.5" r="2" fill="rgba(255,255,255,0.7)"/>
    </svg>`,
    handball: `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="11" fill="white" stroke="#0B2A6B" stroke-width="1.5"/>
      <polygon points="12,7.6 16.2,10.6 14.6,15.5 9.4,15.5 7.8,10.6" fill="#1D4ED8"/>
      <path d="M12 7.6 V4.2 M16.2 10.6 L19.3 12.1 M14.6 15.5 L15.2 18.3 M9.4 15.5 L8.8 18.3 M7.8 10.6 L4.7 12.1" stroke="#1D4ED8" stroke-width="0.8"/>
      <path d="M8.3 1.9 L12 4.2 L15.7 1.9 Q12 0.6,8.3 1.9 Z M22.4 9.1 L19.3 12.1 L20.3 16.3 Q23.4 12.9,22.4 9.1 Z M16.6 21.5 L15.2 18.3 L19 17.6 Q18.2 20.2,16.6 21.5 Z M7.4 21.5 L8.8 18.3 L5 17.6 Q5.8 20.2,7.4 21.5 Z M1.6 9.1 L4.7 12.1 L3.7 16.3 Q0.6 12.9,1.6 9.1 Z" fill="#1D4ED8"/>
    </svg>`,
  };
  return svgs[type] || svgs.soccer;
}

module.exports = { ballSvg };
