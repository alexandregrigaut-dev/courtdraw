// Written by scripts/sync-courts.mjs from COURTS in courtdraw-app.html: change a
// court there, then run the script. Used for library thumbnails and play pages.
// Loaded two ways: as a classic <script> by community.html, which reads it off
// window, and as a CommonJS module by the Netlify function that renders a play
// page server-side. Assigning straight to window broke the second, and keeping
// a second copy for the server would have let the two drift.
const COURT_SVGS = {
  tennis_singles: `<rect width="1000" height="600" fill="#0f2040"/>
      <rect x="70" y="151" width="860" height="298" fill="#1d4ed8"/>
      <rect x="70" y="151" width="860" height="298" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="151" x2="500" y2="449" stroke="white" stroke-width="6"/>
      <line x1="268" y1="151" x2="268" y2="449" stroke="white" stroke-width="2"/>
      <line x1="732" y1="151" x2="732" y2="449" stroke="white" stroke-width="2"/>
      <line x1="268" y1="300" x2="732" y2="300" stroke="white" stroke-width="2"/>
      <line x1="70" y1="295" x2="70" y2="305" stroke="white" stroke-width="3"/>
      <line x1="930" y1="295" x2="930" y2="305" stroke="white" stroke-width="3"/>
      <text x="500" y="548" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">TENNIS — SINGLES</text>`,
  tennis_doubles: `<rect width="1000" height="600" fill="#0f2040"/>
      <rect x="70" y="102" width="860" height="396" fill="#1d4ed8"/>
      <rect x="70" y="102" width="860" height="396" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="102" x2="500" y2="498" stroke="rgba(255,255,255,0.5)" stroke-width="6" stroke-dasharray="8,5"/>
      <line x1="268" y1="152" x2="268" y2="448" stroke="white" stroke-width="2"/>
      <line x1="732" y1="152" x2="732" y2="448" stroke="white" stroke-width="2"/>
      <line x1="70" y1="152" x2="930" y2="152" stroke="white" stroke-width="2"/>
      <line x1="70" y1="448" x2="930" y2="448" stroke="white" stroke-width="2"/>
      <line x1="268" y1="300" x2="500" y2="300" stroke="white" stroke-width="2"/>
      <line x1="500" y1="300" x2="732" y2="300" stroke="white" stroke-width="2"/>
      <line x1="70" y1="295" x2="70" y2="305" stroke="white" stroke-width="3"/>
      <line x1="930" y1="295" x2="930" y2="305" stroke="white" stroke-width="3"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">TENNIS — DOUBLES</text>`,
  padel: `<rect width="1000" height="600" fill="#0d2233"/>
      <rect x="70" y="85" width="860" height="430" fill="#1a4a6e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="#7dd3fc" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="3"/>
      <line x1="201" y1="85" x2="201" y2="515" stroke="white" stroke-width="2"/>
      <line x1="799" y1="85" x2="799" y2="515" stroke="white" stroke-width="2"/>
      <line x1="192" y1="300" x2="808" y2="300" stroke="white" stroke-width="2"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="#7dd3fc" stroke-width="5" rx="0"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">PADEL</text>`,
  pickleball: `<rect width="1000" height="600" fill="#0d2233"/>
      <rect x="70" y="104" width="860" height="392" fill="#1a4a6e"/>
      <rect x="70" y="104" width="860" height="392" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="104" x2="500" y2="496" stroke="white" stroke-width="3"/>
      <line x1="363" y1="104" x2="363" y2="496" stroke="white" stroke-width="2"/>
      <line x1="637" y1="104" x2="637" y2="496" stroke="white" stroke-width="2"/>
      <rect x="363" y="104" width="274" height="392" fill="rgba(255,255,255,0.06)"/>
      <line x1="70" y1="300" x2="363" y2="300" stroke="white" stroke-width="2"/>
      <line x1="637" y1="300" x2="930" y2="300" stroke="white" stroke-width="2"/>
      <text x="500" y="556" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">PICKLEBALL</text>`,
  badminton_singles: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="70" y="134" width="860" height="332" fill="#5c3a1e"/>
      <rect x="70" y="134" width="860" height="332" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="134" x2="500" y2="466" stroke="rgba(255,255,255,0.5)" stroke-width="4" stroke-dasharray="6,4"/>
      <line x1="373" y1="134" x2="373" y2="466" stroke="white" stroke-width="2"/>
      <line x1="627" y1="134" x2="627" y2="466" stroke="white" stroke-width="2"/>
      <line x1="70" y1="300" x2="373" y2="300" stroke="white" stroke-width="2"/>
      <line x1="627" y1="300" x2="930" y2="300" stroke="white" stroke-width="2"/>
      <text x="500" y="548" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">BADMINTON — SINGLES</text>`,
  badminton_doubles: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="70" y="104" width="860" height="392" fill="#5c3a1e"/>
      <rect x="70" y="104" width="860" height="392" fill="none" stroke="white" stroke-width="3"/>
      <line x1="120" y1="104" x2="120" y2="496" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"/>
      <line x1="880" y1="104" x2="880" y2="496" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"/>
      <line x1="500" y1="104" x2="500" y2="496" stroke="rgba(255,255,255,0.4)" stroke-width="4" stroke-dasharray="6,4"/>
      <line x1="373" y1="104" x2="373" y2="496" stroke="white" stroke-width="2"/>
      <line x1="627" y1="104" x2="627" y2="496" stroke="white" stroke-width="2"/>
      <line x1="70" y1="134" x2="930" y2="134" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"/>
      <line x1="70" y1="466" x2="930" y2="466" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"/>
      <line x1="120" y1="300" x2="373" y2="300" stroke="white" stroke-width="2"/>
      <line x1="627" y1="300" x2="880" y2="300" stroke="white" stroke-width="2"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">BADMINTON — DOUBLES</text>`,
  squash: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="135" y="60" width="730" height="480" fill="#5c3a1e"/>
      <rect x="135" y="60" width="730" height="480" fill="none" stroke="white" stroke-width="3"/>
      <line x1="135" y1="60" x2="135" y2="540" stroke="#ef4444" stroke-width="8"/>
      <text x="112" y="300" transform="rotate(-90 112 300)" text-anchor="middle" font-family="system-ui" font-size="13" fill="#ff9b9b" font-weight="600">FRONT WALL</text>
      <line x1="546" y1="60" x2="546" y2="540" stroke="white" stroke-width="2"/>
      <line x1="546" y1="300" x2="865" y2="300" stroke="white" stroke-width="2"/>
      <rect x="546" y="60" width="120" height="120" fill="none" stroke="white" stroke-width="2"/>
      <rect x="546" y="420" width="120" height="120" fill="none" stroke="white" stroke-width="2"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">SQUASH</text>`,
  table_tennis: `<rect width="1000" height="600" fill="#0a1525"/>
      <rect x="70" y="61" width="860" height="478" fill="#1565c0"/>
      <rect x="70" y="61" width="860" height="478" fill="none" stroke="white" stroke-width="4"/>
      <line x1="500" y1="61" x2="500" y2="539" stroke="white" stroke-width="3" stroke-dasharray="10,6"/>
      <line x1="70" y1="300" x2="930" y2="300" stroke="rgba(255,255,255,0.3)" stroke-width="2"/>
      <text x="500" y="575" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">TABLE TENNIS</text>`,
  racquetball: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="70" y="74" width="860" height="452" fill="#5c3a1e"/>
      <rect x="70" y="74" width="860" height="452" fill="none" stroke="white" stroke-width="3"/>
      <line x1="393" y1="74" x2="393" y2="526" stroke="white" stroke-width="2.5"/>
      <line x1="500" y1="74" x2="500" y2="526" stroke="white" stroke-width="2.5"/>
      <line x1="608" y1="74" x2="608" y2="526" stroke="rgba(255,255,255,0.5)" stroke-width="1.5" stroke-dasharray="5,4"/>
      <line x1="70" y1="74" x2="70" y2="526" stroke="#ef4444" stroke-width="8"/>
      <line x1="393" y1="108" x2="500" y2="108" stroke="white" stroke-width="1.5"/>
      <line x1="393" y1="142" x2="500" y2="142" stroke="white" stroke-width="1.5"/>
      <line x1="393" y1="458" x2="500" y2="458" stroke="white" stroke-width="1.5"/>
      <line x1="393" y1="492" x2="500" y2="492" stroke="white" stroke-width="1.5"/>
      <text x="446" y="545" text-anchor="middle" font-family="system-ui" font-size="11" fill="rgba(255,255,255,0.7)">SERVICE ZONE</text>
      <text x="500" y="58" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">RACQUETBALL</text>`,
  beach_tennis: `<rect width="1000" height="600" fill="#644b26"/>
      <rect x="70" y="85" width="860" height="430" fill="#a1824a"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="4"/>
      <line x1="339" y1="71" x2="339" y2="85" stroke="white" stroke-width="3"/>
      <line x1="339" y1="515" x2="339" y2="529" stroke="white" stroke-width="3"/>
      <line x1="661" y1="71" x2="661" y2="85" stroke="white" stroke-width="3"/>
      <line x1="661" y1="515" x2="661" y2="529" stroke="white" stroke-width="3"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.8)" font-weight="600">BEACH TENNIS</text>`,
  handball: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="70" y="85" width="860" height="430" fill="#4a2e1e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="45" fill="none" stroke="white" stroke-width="2"/>
      <rect x="70" y="267" width="20" height="66" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <rect x="910" y="267" width="20" height="66" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <path d="M70,139 A129,129 0 0,1 199,268 L199,332 A129,129 0 0,1 70,461" fill="none" stroke="white" stroke-width="2"/>
      <path d="M930,139 A129,129 0 0,0 801,268 L801,332 A129,129 0 0,0 930,461" fill="none" stroke="white" stroke-width="2"/>
      <path d="M150,85 A199,199 0 0,1 269,268 L269,332 A199,199 0 0,1 150,515" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1.5" stroke-dasharray="8,5"/>
      <path d="M850,85 A199,199 0 0,0 731,268 L731,332 A199,199 0 0,0 850,515" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1.5" stroke-dasharray="8,5"/>
      <circle cx="221" cy="300" r="5" fill="white"/>
      <circle cx="779" cy="300" r="5" fill="white"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">HANDBALL</text>`,
  futsal: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="70" y="85" width="860" height="430" fill="#4a2e1e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="64.5" fill="none" stroke="white" stroke-width="2"/>
      <path d="M70,139 A129,129 0 0,1 199,268 L199,332 A129,129 0 0,1 70,461" fill="none" stroke="white" stroke-width="2"/>
      <path d="M930,139 A129,129 0 0,0 801,268 L801,332 A129,129 0 0,0 930,461" fill="none" stroke="white" stroke-width="2"/>
      <rect x="70" y="268" width="20" height="64" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <rect x="910" y="268" width="20" height="64" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <circle cx="199" cy="300" r="5" fill="white"/>
      <circle cx="801" cy="300" r="5" fill="white"/>
      <circle cx="285" cy="300" r="4" fill="white" opacity="0.7"/>
      <circle cx="715" cy="300" r="4" fill="white" opacity="0.7"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">FUTSAL</text>`,
  basketball_full: `<rect width="1000" height="600" fill="#3a2010"/>
      <rect x="70" y="70" width="860" height="460" fill="#8B5e3c"/>
      <rect x="70" y="70" width="860" height="460" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="70" x2="500" y2="530" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="55" fill="none" stroke="white" stroke-width="2"/>
      <rect x="70" y="225" width="178" height="150" fill="rgba(255,255,255,0.07)" stroke="white" stroke-width="2"/>
      <rect x="752" y="225" width="178" height="150" fill="rgba(255,255,255,0.07)" stroke="white" stroke-width="2"/>
      <path d="M248,245 A55,55 0 0,1 248,355" fill="none" stroke="white" stroke-width="2"/>
      <path d="M752,245 A55,55 0 0,0 752,355" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="118" cy="300" r="8" fill="none" stroke="white" stroke-width="1.5"/>
      <circle cx="882" cy="300" r="8" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M70,98 H163 A207,207 0 0,1 163,502 H70" fill="none" stroke="white" stroke-width="2"/>
      <path d="M930,98 H837 A207,207 0 0,0 837,502 H930" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="4" fill="white"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">BASKETBALL</text>`,
  basketball_half: `<rect width="1000" height="600" fill="#3a2010"/>
      <rect x="276" y="70" width="448" height="460" fill="#8B5e3c"/>
      <rect x="276" y="70" width="448" height="460" fill="none" stroke="white" stroke-width="3"/>
      <line x1="276" y1="70" x2="276" y2="530" stroke="white" stroke-width="3"/>
      <rect x="276" y="225" width="178" height="150" fill="rgba(255,255,255,0.07)" stroke="white" stroke-width="2"/>
      <path d="M454,245 A55,55 0 0,1 454,355" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="324" cy="300" r="8" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M276,98 H369 A207,207 0 0,1 369,502 H276" fill="none" stroke="white" stroke-width="2"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">BASKETBALL — HALF COURT</text>`,
  volleyball: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="70" y="85" width="860" height="430" fill="#5a3a2e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="4"/>
      <line x1="357" y1="85" x2="357" y2="515" stroke="white" stroke-width="2" stroke-dasharray="6,4"/>
      <line x1="643" y1="85" x2="643" y2="515" stroke="white" stroke-width="2" stroke-dasharray="6,4"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="rgba(255,255,255,0.3)" stroke-width="1.5" stroke-dasharray="4,4"/>
      <circle cx="490" cy="300" r="5" fill="white"/>
      <circle cx="510" cy="300" r="5" fill="white"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">VOLLEYBALL</text>`,
  floorball: `<rect width="1000" height="600" fill="#0d1525"/>
      <rect x="70" y="85" width="860" height="430" fill="#1e2a3e" rx="20"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3" rx="20"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="2"/>
      <rect x="131" y="246" width="86" height="108" fill="none" stroke="white" stroke-width="2"/>
      <rect x="783" y="246" width="86" height="108" fill="none" stroke="white" stroke-width="2"/>
      <rect x="131" y="283" width="14" height="34" fill="rgba(255,255,255,0.15)" stroke="white" stroke-width="1.5"/>
      <rect x="855" y="283" width="14" height="34" fill="rgba(255,255,255,0.15)" stroke="white" stroke-width="1.5"/>
      <rect x="145" y="273" width="22" height="54" fill="none" stroke="white" stroke-width="1.5"/>
      <rect x="833" y="273" width="22" height="54" fill="none" stroke="white" stroke-width="1.5"/>
      <circle cx="500" cy="300" r="4" fill="white"/>
      <circle cx="145" cy="117" r="4" fill="white"/>
      <circle cx="145" cy="483" r="4" fill="white"/>
      <circle cx="500" cy="117" r="4" fill="white"/>
      <circle cx="500" cy="483" r="4" fill="white"/>
      <circle cx="855" cy="117" r="4" fill="white"/>
      <circle cx="855" cy="483" r="4" fill="white"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">FLOORBALL</text>`,
  korfball: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="70" y="85" width="860" height="430" fill="#2d5a3e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="2.5"/>
      <circle cx="213" cy="300" r="18" fill="none" stroke="white" stroke-width="2.5"/>
      <circle cx="213" cy="300" r="5" fill="white"/>
      <circle cx="267" cy="300" r="54" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="267" cy="300" r="4" fill="white"/>
      <circle cx="787" cy="300" r="18" fill="none" stroke="white" stroke-width="2.5"/>
      <circle cx="787" cy="300" r="5" fill="white"/>
      <circle cx="733" cy="300" r="54" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="733" cy="300" r="4" fill="white"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">KORFBALL</text>`,
  netball: `<rect width="1000" height="600" fill="#0d2233"/>
      <rect x="70" y="85" width="860" height="430" fill="#1a4a6e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="357" y1="85" x2="357" y2="515" stroke="white" stroke-width="2"/>
      <line x1="643" y1="85" x2="643" y2="515" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="13" fill="none" stroke="white" stroke-width="2"/>
      <path d="M70,162 A138,138 0 0,1 208,300 A138,138 0 0,1 70,438" fill="none" stroke="white" stroke-width="2"/>
      <path d="M930,162 A138,138 0 0,0 792,300 A138,138 0 0,0 930,438" fill="none" stroke="white" stroke-width="2"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">NETBALL</text>`,
  futsal_mini: `<rect width="1000" height="600" fill="#2a1a0e"/>
      <rect x="140" y="110" width="720" height="380" fill="#4a2e1e"/>
      <rect x="140" y="110" width="720" height="380" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="110" x2="500" y2="490" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="60" fill="none" stroke="white" stroke-width="2"/>
      <path d="M140,180 A120,120 0 0,1 140,420" fill="none" stroke="white" stroke-width="2"/>
      <path d="M860,180 A120,120 0 0,0 860,420" fill="none" stroke="white" stroke-width="2"/>
      <rect x="140" y="272" width="20" height="56" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <rect x="840" y="272" width="20" height="56" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <circle cx="260" cy="300" r="3" fill="white"/>
      <circle cx="740" cy="300" r="3" fill="white"/>
      <text x="500" y="555" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">FUTSAL MINI / 5-A-SIDE</text>`,
  football_full: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="130" y="60" width="740" height="480" fill="#2d6a4f"/>
      <rect x="130" y="60" width="740" height="480" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="60" x2="500" y2="540" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="65" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="4" fill="white"/>
      <rect x="130" y="158" width="116" height="284" fill="none" stroke="white" stroke-width="2"/>
      <rect x="754" y="158" width="116" height="284" fill="none" stroke="white" stroke-width="2"/>
      <rect x="130" y="235" width="39" height="130" fill="none" stroke="white" stroke-width="2"/>
      <rect x="831" y="235" width="39" height="130" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="208" cy="300" r="5" fill="white"/>
      <circle cx="792" cy="300" r="5" fill="white"/>
      <path d="M246,247 A65,65 0 0,1 246,353" fill="none" stroke="white" stroke-width="2"/>
      <path d="M754,247 A65,65 0 0,0 754,353" fill="none" stroke="white" stroke-width="2"/>
      <path d="M130,60 A10,10 0 0,1 140,70" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M870,60 A10,10 0 0,0 860,70" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M130,540 A10,10 0 0,0 140,530" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M870,540 A10,10 0 0,1 860,530" fill="none" stroke="white" stroke-width="1.5"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">FOOTBALL / SOCCER</text>`,
  football_half: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="130" y="60" width="370" height="480" fill="#2d6a4f"/>
      <rect x="130" y="60" width="370" height="480" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="60" x2="500" y2="540" stroke="white" stroke-width="2"/>
      <path d="M500,235 A65,65 0 0,0 500,365" fill="none" stroke="white" stroke-width="2" stroke-dasharray="8,5"/>
      <rect x="130" y="158" width="116" height="284" fill="none" stroke="white" stroke-width="2"/>
      <rect x="130" y="235" width="39" height="130" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="208" cy="300" r="5" fill="white"/>
      <path d="M246,247 A65,65 0 0,1 246,353" fill="none" stroke="white" stroke-width="2"/>
      <path d="M130,60 A10,10 0 0,1 140,70" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M130,540 A10,10 0 0,0 140,530" fill="none" stroke="white" stroke-width="1.5"/>
      <text x="315" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">FOOTBALL — HALF PITCH</text>`,
  rugby_union: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="70" y="91" width="860" height="418" fill="#2d6a4f"/>
      <rect x="70" y="91" width="860" height="418" fill="none" stroke="white" stroke-width="3"/>
      <line x1="131" y1="91" x2="131" y2="509" stroke="white" stroke-width="2.5"/>
      <line x1="869" y1="91" x2="869" y2="509" stroke="white" stroke-width="2.5"/>
      <line x1="500" y1="91" x2="500" y2="509" stroke="white" stroke-width="2"/>
      <line x1="294" y1="91" x2="294" y2="509" stroke="white" stroke-width="1.5"/>
      <line x1="706" y1="91" x2="706" y2="509" stroke="white" stroke-width="1.5"/>
      <line x1="426" y1="91" x2="426" y2="509" stroke="rgba(255,255,255,0.5)" stroke-width="1.5" stroke-dasharray="5,4"/>
      <line x1="574" y1="91" x2="574" y2="509" stroke="rgba(255,255,255,0.5)" stroke-width="1.5" stroke-dasharray="5,4"/>
      <text x="500" y="572" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">RUGBY UNION</text>`,
  rugby_league: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="70" y="76" width="860" height="448" fill="#2d6a4f"/>
      <rect x="70" y="76" width="860" height="448" fill="none" stroke="white" stroke-width="3"/>
      <line x1="130" y1="76" x2="130" y2="524" stroke="white" stroke-width="2.5"/>
      <line x1="870" y1="76" x2="870" y2="524" stroke="white" stroke-width="2.5"/>
      <line x1="500" y1="76" x2="500" y2="524" stroke="white" stroke-width="2"/>
      <line x1="204" y1="76" x2="204" y2="524" stroke="white" stroke-width="1.5"/>
      <line x1="278" y1="76" x2="278" y2="524" stroke="white" stroke-width="1.5"/>
      <line x1="352" y1="76" x2="352" y2="524" stroke="white" stroke-width="1.5"/>
      <line x1="426" y1="76" x2="426" y2="524" stroke="white" stroke-width="1.5"/>
      <line x1="574" y1="76" x2="574" y2="524" stroke="white" stroke-width="1.5"/>
      <line x1="648" y1="76" x2="648" y2="524" stroke="white" stroke-width="1.5"/>
      <line x1="722" y1="76" x2="722" y2="524" stroke="white" stroke-width="1.5"/>
      <line x1="796" y1="76" x2="796" y2="524" stroke="white" stroke-width="1.5"/>
      <path d="M198,142h12 M198,208h12 M198,392h12 M198,458h12 M272,142h12 M272,208h12 M272,392h12 M272,458h12 M346,142h12 M346,208h12 M346,392h12 M346,458h12 M420,142h12 M420,208h12 M420,392h12 M420,458h12 M494,142h12 M494,208h12 M494,392h12 M494,458h12 M568,142h12 M568,208h12 M568,392h12 M568,458h12 M642,142h12 M642,208h12 M642,392h12 M642,458h12 M716,142h12 M716,208h12 M716,392h12 M716,458h12 M790,142h12 M790,208h12 M790,392h12 M790,458h12" fill="none" stroke="white" stroke-width="1.5"/>
      <line x1="130" y1="282" x2="130" y2="318" stroke="white" stroke-width="8"/>
      <line x1="870" y1="282" x2="870" y2="318" stroke="white" stroke-width="8"/>
      <text x="500" y="572" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">RUGBY LEAGUE</text>`,
  field_hockey: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="101" y="60" width="798" height="480" fill="#2d6a4f"/>
      <rect x="101" y="60" width="798" height="480" fill="none" stroke="white" stroke-width="3"/>
      <line x1="145" y1="54" x2="145" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="145" y1="540" x2="145" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="188" y1="54" x2="188" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="188" y1="540" x2="188" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="232" y1="54" x2="232" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="232" y1="540" x2="232" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="276" y1="54" x2="276" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="276" y1="540" x2="276" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="319" y1="54" x2="319" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="319" y1="540" x2="319" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="363" y1="54" x2="363" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="363" y1="540" x2="363" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="407" y1="54" x2="407" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="407" y1="540" x2="407" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="450" y1="54" x2="450" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="450" y1="540" x2="450" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="494" y1="54" x2="494" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="494" y1="540" x2="494" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="538" y1="54" x2="538" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="538" y1="540" x2="538" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="581" y1="54" x2="581" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="581" y1="540" x2="581" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="625" y1="54" x2="625" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="625" y1="540" x2="625" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="669" y1="54" x2="669" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="669" y1="540" x2="669" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="712" y1="54" x2="712" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="712" y1="540" x2="712" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="756" y1="54" x2="756" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="756" y1="540" x2="756" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="800" y1="54" x2="800" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="800" y1="540" x2="800" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="843" y1="54" x2="843" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="843" y1="540" x2="843" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="887" y1="54" x2="887" y2="60" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="887" y1="540" x2="887" y2="546" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/>
      <line x1="95" y1="104" x2="101" y2="104" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="104" x2="905" y2="104" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="147" x2="101" y2="147" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="147" x2="905" y2="147" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="191" x2="101" y2="191" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="191" x2="905" y2="191" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="235" x2="101" y2="235" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="235" x2="905" y2="235" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="278" x2="101" y2="278" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="278" x2="905" y2="278" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="322" x2="101" y2="322" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="322" x2="905" y2="322" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="365" x2="101" y2="365" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="365" x2="905" y2="365" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="409" x2="101" y2="409" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="409" x2="905" y2="409" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="453" x2="101" y2="453" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="453" x2="905" y2="453" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="95" y1="496" x2="101" y2="496" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/><line x1="899" y1="496" x2="905" y2="496" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"/>
      <line x1="500" y1="60" x2="500" y2="540" stroke="white" stroke-width="2"/>
      <line x1="301" y1="60" x2="301" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="699" y1="60" x2="699" y2="540" stroke="white" stroke-width="1.5"/>
      <circle cx="500" cy="300" r="3" fill="white"/>
      <path d="M101,156 A128,128 0 0,1 229,284 L229,316 A128,128 0 0,1 101,444" fill="none" stroke="white" stroke-width="2"/>
      <path d="M101,121 A163,163 0 0,1 264,284 L264,316 A163,163 0 0,1 101,479" fill="none" stroke="white" stroke-width="1.5" stroke-dasharray="10,8"/>
      <path d="M899,156 A128,128 0 0,0 771,284 L771,316 A128,128 0 0,0 899,444" fill="none" stroke="white" stroke-width="2"/>
      <path d="M899,121 A163,163 0 0,0 736,284 L736,316 A163,163 0 0,0 899,479" fill="none" stroke="white" stroke-width="1.5" stroke-dasharray="10,8"/>
      <rect x="101" y="284" width="16" height="32" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <rect x="883" y="284" width="16" height="32" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <circle cx="157" cy="300" r="4" fill="white"/>
      <circle cx="843" cy="300" r="4" fill="white"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">FIELD HOCKEY</text>`,
  gaelic_football: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="105" y="60" width="790" height="480" fill="#2d6a4f"/>
      <rect x="105" y="60" width="790" height="480" fill="none" stroke="white" stroke-width="3"/>
      <line x1="176" y1="60" x2="176" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="824" y1="60" x2="824" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="214" y1="60" x2="214" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="786" y1="60" x2="786" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="350" y1="60" x2="350" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="650" y1="60" x2="650" y2="540" stroke="white" stroke-width="1.5"/>
      <rect x="105" y="248" width="71" height="104" fill="none" stroke="white" stroke-width="2"/>
      <rect x="824" y="248" width="71" height="104" fill="none" stroke="white" stroke-width="2"/>
      <rect x="105" y="262" width="25" height="76" fill="none" stroke="white" stroke-width="2"/>
      <rect x="870" y="262" width="25" height="76" fill="none" stroke="white" stroke-width="2"/>
      <path d="M214,229 A71,71 0 0,1 214,371" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M786,229 A71,71 0 0,0 786,371" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M214,111 A218,218 0 0,1 214,489" fill="none" stroke="white" stroke-width="2.5"/>
      <path d="M786,111 A218,218 0 0,0 786,489" fill="none" stroke="white" stroke-width="2.5"/>
      <circle cx="165" cy="300" r="3" fill="white"/>
      <circle cx="835" cy="300" r="3" fill="white"/>
      <line x1="500" y1="273" x2="500" y2="327" stroke="white" stroke-width="2.5"/>
      <line x1="500" y1="245" x2="500" y2="60" stroke="white" stroke-width="2" stroke-dasharray="27 27"/>
      <line x1="500" y1="355" x2="500" y2="540" stroke="white" stroke-width="2" stroke-dasharray="27 27"/>
      <line x1="105" y1="282" x2="105" y2="318" stroke="white" stroke-width="8"/>
      <line x1="895" y1="282" x2="895" y2="318" stroke="white" stroke-width="8"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">GAELIC FOOTBALL</text>`,
  hurling: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="105" y="60" width="790" height="480" fill="#2d6a4f"/>
      <rect x="105" y="60" width="790" height="480" fill="none" stroke="white" stroke-width="3"/>
      <line x1="176" y1="60" x2="176" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="824" y1="60" x2="824" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="214" y1="60" x2="214" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="786" y1="60" x2="786" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="459" y1="60" x2="459" y2="540" stroke="white" stroke-width="1.5"/>
      <line x1="541" y1="60" x2="541" y2="540" stroke="white" stroke-width="1.5"/>
      <rect x="105" y="248" width="71" height="104" fill="none" stroke="white" stroke-width="2"/>
      <rect x="824" y="248" width="71" height="104" fill="none" stroke="white" stroke-width="2"/>
      <rect x="105" y="262" width="25" height="76" fill="none" stroke="white" stroke-width="2"/>
      <rect x="870" y="262" width="25" height="76" fill="none" stroke="white" stroke-width="2"/>
      <path d="M214,229 A71,71 0 0,1 214,371" fill="none" stroke="white" stroke-width="1.5"/>
      <path d="M786,229 A71,71 0 0,0 786,371" fill="none" stroke="white" stroke-width="1.5"/>
      <line x1="500" y1="273" x2="500" y2="327" stroke="white" stroke-width="2.5"/>
      <line x1="105" y1="282" x2="105" y2="318" stroke="white" stroke-width="8"/>
      <line x1="895" y1="282" x2="895" y2="318" stroke="white" stroke-width="8"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">HURLING / CAMOGIE</text>`,
  american_football: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="70" y="109" width="860" height="382" fill="#2d6a4f"/>
      <rect x="70" y="109" width="860" height="382" fill="none" stroke="white" stroke-width="3"/>
      <line x1="142" y1="109" x2="142" y2="491" stroke="white" stroke-width="2.5"/><line x1="177.8" y1="109" x2="177.8" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="213.6" y1="109" x2="213.6" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="249.4" y1="109" x2="249.4" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="285.2" y1="109" x2="285.2" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="321" y1="109" x2="321" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="356.8" y1="109" x2="356.8" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="392.6" y1="109" x2="392.6" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="428.4" y1="109" x2="428.4" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="464.2" y1="109" x2="464.2" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="500" y1="109" x2="500" y2="491" stroke="white" stroke-width="3"/><line x1="535.8" y1="109" x2="535.8" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="571.6" y1="109" x2="571.6" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="607.4" y1="109" x2="607.4" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="643.2" y1="109" x2="643.2" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="679" y1="109" x2="679" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="714.8" y1="109" x2="714.8" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="750.6" y1="109" x2="750.6" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="786.4" y1="109" x2="786.4" y2="491" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><line x1="822.2" y1="109" x2="822.2" y2="491" stroke="rgba(255,255,255,0.35)" stroke-width="1"/><line x1="858" y1="109" x2="858" y2="491" stroke="white" stroke-width="2.5"/>
      <line x1="142" y1="236" x2="858" y2="236" stroke="rgba(255,255,255,0.6)" stroke-width="8" stroke-dasharray="1.2 5.96"/>
      <line x1="142" y1="364" x2="858" y2="364" stroke="rgba(255,255,255,0.6)" stroke-width="8" stroke-dasharray="1.2 5.96"/>
      <g text-anchor="middle" font-family="system-ui" font-size="20" font-weight="700"><text x="213.6" y="478" fill="rgba(255,255,255,0.8)">10</text><text x="285.2" y="478" fill="rgba(255,255,255,0.8)">20</text><text x="356.8" y="478" fill="rgba(255,255,255,0.8)">30</text><text x="428.4" y="478" fill="rgba(255,255,255,0.8)">40</text><text x="500" y="478" fill="rgba(255,255,255,0.8)">50</text><text x="571.6" y="478" fill="rgba(255,255,255,0.8)">40</text><text x="643.2" y="478" fill="rgba(255,255,255,0.8)">30</text><text x="714.8" y="478" fill="rgba(255,255,255,0.8)">20</text><text x="786.4" y="478" fill="rgba(255,255,255,0.8)">10</text><text x="213.6" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">10</text><text x="285.2" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">20</text><text x="356.8" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">30</text><text x="428.4" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">40</text><text x="500" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">50</text><text x="571.6" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">40</text><text x="643.2" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">30</text><text x="714.8" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">20</text><text x="786.4" y="478" fill="rgba(255,255,255,0.8)" transform="rotate(180 500 300)">10</text></g>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">AMERICAN FOOTBALL</text>`,
  australian_rules: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <ellipse cx="500" cy="300" rx="430" ry="240" fill="#2d6a4f"/>
      <ellipse cx="500" cy="300" rx="430" ry="240" fill="none" stroke="white" stroke-width="3"/>
      <rect x="370" y="170" width="260" height="260" fill="none" stroke="white" stroke-width="2"/>
      <rect x="72" y="283" width="46" height="34" fill="rgba(255,255,255,0.08)" stroke="white" stroke-width="2"/>
      <rect x="882" y="283" width="46" height="34" fill="rgba(255,255,255,0.08)" stroke="white" stroke-width="2"/>
      <path d="M244,107 A260,260 0 0,1 244,493" fill="none" stroke="white" stroke-width="2"/>
      <path d="M756,107 A260,260 0 0,0 756,493" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="26" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="500" cy="300" r="8" fill="none" stroke="white" stroke-width="2"/>
      <line x1="500" y1="274" x2="500" y2="326" stroke="white" stroke-width="2"/>
      <line x1="70" y1="283" x2="46" y2="283" stroke="white" stroke-width="3"/>
      <line x1="930" y1="283" x2="954" y2="283" stroke="white" stroke-width="3"/>
      <line x1="70" y1="317" x2="46" y2="317" stroke="white" stroke-width="3"/>
      <line x1="930" y1="317" x2="954" y2="317" stroke="white" stroke-width="3"/>
      <line x1="79" y1="250" x2="62" y2="250" stroke="white" stroke-width="3"/>
      <line x1="921" y1="250" x2="938" y2="250" stroke="white" stroke-width="3"/>
      <line x1="79" y1="350" x2="62" y2="350" stroke="white" stroke-width="3"/>
      <line x1="921" y1="350" x2="938" y2="350" stroke="white" stroke-width="3"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">AUSTRALIAN RULES FOOTBALL</text>`,
  ice_hockey: `<rect width="1000" height="600" fill="#0a1525"/>
      <rect x="70" y="85" width="860" height="430" fill="#bde8ff" rx="60"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="#1a4a6e" stroke-width="3" rx="60"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="#ef4444" stroke-width="3"/>
      <line x1="374" y1="85" x2="374" y2="515" stroke="#1a4ad4" stroke-width="2.5"/>
      <line x1="626" y1="85" x2="626" y2="515" stroke="#1a4ad4" stroke-width="2.5"/>
      <line x1="127" y1="85" x2="127" y2="515" stroke="#ef4444" stroke-width="2"/>
      <line x1="873" y1="85" x2="873" y2="515" stroke="#ef4444" stroke-width="2"/>
      <circle cx="500" cy="300" r="45" fill="none" stroke="#1a4a6e" stroke-width="2"/>
      <circle cx="500" cy="300" r="6" fill="#1a4a6e"/>
      <circle cx="223" cy="200" r="65" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <circle cx="223" cy="400" r="65" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <circle cx="777" cy="200" r="65" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <circle cx="777" cy="400" r="65" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <circle cx="223" cy="200" r="5" fill="#ef4444"/>
      <circle cx="223" cy="400" r="5" fill="#ef4444"/>
      <circle cx="777" cy="200" r="5" fill="#ef4444"/>
      <circle cx="777" cy="400" r="5" fill="#ef4444"/>
      <path d="M70,200 A57,57 0 0,1 127,257" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <path d="M70,400 A57,57 0 0,0 127,343" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <path d="M930,200 A57,57 0 0,0 873,257" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <path d="M930,400 A57,57 0 0,1 873,343" fill="none" stroke="#ef4444" stroke-width="1.5"/>
      <rect x="127" y="262" width="40" height="76" fill="rgba(26,74,110,0.1)" stroke="#1a4a6e" stroke-width="1.5"/>
      <rect x="833" y="262" width="40" height="76" fill="rgba(26,74,110,0.1)" stroke="#1a4a6e" stroke-width="1.5"/>
      <circle cx="500" cy="300" r="5" fill="#ef4444"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">ICE HOCKEY</text>`,
  roller_hockey: `<rect width="1000" height="600" fill="#0a1525"/>
      <rect x="70" y="85" width="860" height="430" fill="#d8eeff" rx="50"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="#1a4a6e" stroke-width="3" rx="50"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="#1a4a6e" stroke-width="3"/>
      <circle cx="500" cy="300" r="64.5" fill="none" stroke="#1a4a6e" stroke-width="2"/>
      <rect x="134.5" y="203.25" width="116" height="193.5" fill="none" stroke="#1a4a6e" stroke-width="2"/>
      <rect x="749.5" y="203.25" width="116" height="193.5" fill="none" stroke="#1a4a6e" stroke-width="2"/>
      <path d="M134.5,281.75 A18.25,18.25 0 0,1 134.5,318.25" fill="none" stroke="#1a4a6e" stroke-width="2"/>
      <path d="M865.5,281.75 A18.25,18.25 0 0,0 865.5,318.25" fill="none" stroke="#1a4a6e" stroke-width="2"/>
      <rect x="114.5" y="281.75" width="20" height="36.5" fill="rgba(26,74,110,0.1)" stroke="#1a4a6e" stroke-width="1.5"/>
      <rect x="865.5" y="281.75" width="20" height="36.5" fill="rgba(26,74,110,0.1)" stroke="#1a4a6e" stroke-width="1.5"/>
      <circle cx="250.5" cy="300" r="4" fill="#1a4a6e"/>
      <circle cx="293.5" cy="300" r="4" fill="#1a4a6e"/>
      <circle cx="706.5" cy="300" r="4" fill="#1a4a6e"/>
      <circle cx="749.5" cy="300" r="4" fill="#1a4a6e"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">ROLLER HOCKEY</text>`,
  beach_volleyball: `<rect width="1000" height="600" fill="#644b26"/>
      <rect x="70" y="85" width="860" height="430" fill="#a1824a"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="4"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.8)" font-weight="600">BEACH VOLLEYBALL</text>`,
  beach_handball: `<rect width="1000" height="600" fill="#644b26"/>
      <rect x="176" y="85" width="648" height="430" fill="#a1824a"/>
      <rect x="176" y="85" width="648" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="2" stroke-dasharray="10,7"/>
      <line x1="320" y1="85" x2="320" y2="515" stroke="white" stroke-width="2"/>
      <line x1="680" y1="85" x2="680" y2="515" stroke="white" stroke-width="2"/>
      <rect x="152" y="264" width="24" height="72" fill="rgba(255,255,255,0.15)" stroke="white" stroke-width="1.5"/>
      <rect x="824" y="264" width="24" height="72" fill="rgba(255,255,255,0.15)" stroke="white" stroke-width="1.5"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.8)" font-weight="600">BEACH HANDBALL</text>`,
  beach_soccer: `<rect width="1000" height="600" fill="#644b26"/>
      <rect x="130" y="76" width="740" height="448" fill="#a1824a"/>
      <rect x="130" y="76" width="740" height="448" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="76" x2="500" y2="524" stroke="white" stroke-width="2" stroke-dasharray="10,7"/>
      <line x1="315" y1="76" x2="315" y2="524" stroke="white" stroke-width="2" stroke-dasharray="10,7"/>
      <line x1="685" y1="76" x2="685" y2="524" stroke="white" stroke-width="2" stroke-dasharray="10,7"/>
      <circle cx="315" cy="300" r="4" fill="white"/>
      <circle cx="685" cy="300" r="4" fill="white"/>
      <rect x="99" y="254" width="31" height="92" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <rect x="870" y="254" width="31" height="92" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <text x="500" y="566" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.8)" font-weight="600">BEACH SOCCER</text>`,
  padbol: `<rect width="1000" height="600" fill="#0d2233"/>
      <rect x="70" y="85" width="860" height="430" fill="#1a4a6e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="#7dd3fc" stroke-width="3"/>
      <rect x="414" y="85" width="172" height="430" fill="rgba(239,68,68,0.28)"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="3"/>
      <line x1="220.5" y1="85" x2="220.5" y2="515" stroke="white" stroke-width="2"/>
      <line x1="779.5" y1="85" x2="779.5" y2="515" stroke="white" stroke-width="2"/>
      <line x1="220.5" y1="300" x2="500" y2="300" stroke="white" stroke-width="2"/>
      <line x1="500" y1="300" x2="779.5" y2="300" stroke="white" stroke-width="2"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">PADBOL</text>`,
  indoor_hockey: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <clipPath id="ih_clip"><rect x="70" y="85" width="860" height="430"/></clipPath>
      <rect x="70" y="85" width="860" height="430" fill="#2d5a3e"/>
      <rect x="70" y="85" width="860" height="430" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="2"/>
      <path d="M70,74 A194,194 0 0,1 264,268 L264,333 A194,194 0 0,1 70,527" fill="none" stroke="white" stroke-width="2" clip-path="url(#ih_clip)"/>
      <path d="M930,74 A194,194 0 0,0 736,268 L736,333 A194,194 0 0,0 930,527" fill="none" stroke="white" stroke-width="2" clip-path="url(#ih_clip)"/>
      <rect x="70" y="268" width="20" height="65" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <rect x="910" y="268" width="20" height="65" fill="rgba(255,255,255,0.1)" stroke="white" stroke-width="1.5"/>
      <circle cx="220.5" cy="300" r="4" fill="white"/>
      <circle cx="779.5" cy="300" r="4" fill="white"/>
      <text x="500" y="558" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">INDOOR HOCKEY</text>`,
  lacrosse: `<rect width="1000" height="600" fill="#1a3a2a"/>
      <rect x="70" y="68" width="860" height="464" fill="#2d6a4f"/>
      <rect x="70" y="68" width="860" height="464" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="68" x2="500" y2="532" stroke="white" stroke-width="2"/>
      <circle cx="175" cy="300" r="23" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="825" cy="300" r="23" fill="none" stroke="white" stroke-width="2"/>
      <path d="M175,292 L175,308 L160,300 Z" fill="rgba(255,255,255,0.2)" stroke="white" stroke-width="1.5"/>
      <path d="M825,292 L825,308 L840,300 Z" fill="rgba(255,255,255,0.2)" stroke="white" stroke-width="1.5"/>
      <line x1="344" y1="68" x2="344" y2="532" stroke="rgba(255,255,255,0.4)" stroke-width="1.5" stroke-dasharray="5,4"/>
      <line x1="656" y1="68" x2="656" y2="532" stroke="rgba(255,255,255,0.4)" stroke-width="1.5" stroke-dasharray="5,4"/>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">LACROSSE</text>`,
  water_polo: `<rect width="1000" height="600" fill="#0a1830"/>
      <rect x="140" y="85" width="720" height="430" fill="#1a4a6e"/>
      <rect x="140" y="85" width="720" height="430" fill="none" stroke="#7dd3fc" stroke-width="3"/>
      <line x1="500" y1="85" x2="500" y2="515" stroke="white" stroke-width="2.5"/>
      <line x1="198" y1="85" x2="198" y2="515" stroke="#ef4444" stroke-width="2"/>
      <line x1="802" y1="85" x2="802" y2="515" stroke="#ef4444" stroke-width="2"/>
      <line x1="313" y1="85" x2="313" y2="515" stroke="#facc15" stroke-width="2" stroke-dasharray="10,6"/>
      <line x1="687" y1="85" x2="687" y2="515" stroke="#facc15" stroke-width="2" stroke-dasharray="10,6"/>
      <line x1="284" y1="85" x2="284" y2="103" stroke="#ef4444" stroke-width="4"/>
      <line x1="284" y1="497" x2="284" y2="515" stroke="#ef4444" stroke-width="4"/>
      <line x1="716" y1="85" x2="716" y2="103" stroke="#ef4444" stroke-width="4"/>
      <line x1="716" y1="497" x2="716" y2="515" stroke="#ef4444" stroke-width="4"/>
      <rect x="118" y="257" width="22" height="86" fill="rgba(255,255,255,0.15)" stroke="white" stroke-width="2.5"/>
      <rect x="860" y="257" width="22" height="86" fill="rgba(255,255,255,0.15)" stroke="white" stroke-width="2.5"/>
      <text x="198" y="535" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.75)">2 m</text>
      <text x="802" y="535" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.75)">2 m</text>
      <text x="280" y="535" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.75)">5 m</text>
      <text x="720" y="535" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.75)">5 m</text>
      <text x="317" y="535" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.75)">6 m</text>
      <text x="683" y="535" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.75)">6 m</text>
      <text x="500" y="574" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.55)" font-weight="600">WATER POLO</text>`,
  fistball: `<rect width="1000" height="600" fill="#1a3a0a"/>
      <rect x="70" y="124" width="860" height="352" fill="#2d5a1b"/>
      <rect x="70" y="124" width="860" height="352" fill="none" stroke="white" stroke-width="3"/>
      <line x1="500" y1="124" x2="500" y2="476" stroke="white" stroke-width="3"/>
      <circle cx="500" cy="124" r="5" fill="white"/>
      <circle cx="500" cy="476" r="5" fill="white"/>
      <line x1="500" y1="112" x2="500" y2="124" stroke="white" stroke-width="2" stroke-dasharray="4,3"/>
      <line x1="500" y1="476" x2="500" y2="488" stroke="white" stroke-width="2" stroke-dasharray="4,3"/>
      <line x1="448.5" y1="124" x2="448.5" y2="476" stroke="white" stroke-width="2"/>
      <line x1="551.5" y1="124" x2="551.5" y2="476" stroke="white" stroke-width="2"/>
      <text x="500" y="578" text-anchor="middle" font-family="system-ui" font-size="13" fill="rgba(255,255,255,0.6)" font-weight="600">FISTBALL</text>
      <text x="260" y="578" text-anchor="middle" font-family="system-ui" font-size="10" fill="rgba(255,255,255,0.6)">25m</text>
      <text x="740" y="578" text-anchor="middle" font-family="system-ui" font-size="10" fill="rgba(255,255,255,0.6)">25m</text>`,
  whiteboard: `<rect width="1000" height="600" fill="#0f1724"/>
      <rect x="30" y="30" width="940" height="540" fill="#1e293b" rx="6"/>
      <line x1="30" y1="30" x2="30" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="124" y1="30" x2="124" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="218" y1="30" x2="218" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="312" y1="30" x2="312" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="406" y1="30" x2="406" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="500" y1="30" x2="500" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="594" y1="30" x2="594" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="688" y1="30" x2="688" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="782" y1="30" x2="782" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="876" y1="30" x2="876" y2="570" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
      <line x1="30" y1="30" x2="970" y2="30" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="30" y1="120" x2="970" y2="120" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="30" y1="210" x2="970" y2="210" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="30" y1="300" x2="970" y2="300" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="30" y1="390" x2="970" y2="390" stroke="rgba(255,255,255,0.04)" stroke-width="1"/><line x1="30" y1="480" x2="970" y2="480" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
      <text x="500" y="590" text-anchor="middle" font-family="system-ui" font-size="12" fill="rgba(255,255,255,0.55)" font-weight="600">WHITEBOARD</text>`,
};

if (typeof window !== 'undefined') window.COURT_SVGS = COURT_SVGS;
if (typeof module !== 'undefined' && module.exports) module.exports = COURT_SVGS;
