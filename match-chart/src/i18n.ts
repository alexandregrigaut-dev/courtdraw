import { createContext, useContext } from 'react';

export type Lang = 'en' | 'hu';

export const ROUNDS = [
  'q', 'r1', 'r2', 'r3', 'r16', 'qf', 'sf', 'f', 'group', 'consolation',
] as const;
export type RoundKey = (typeof ROUNDS)[number];

const en = {
  appName: 'Match Chart',
  newMatch: 'New match',
  resume: 'Resume match',
  inProgress: 'In progress',
  history: 'Match history',
  noMatches: 'No matches yet. Tap “New match” at the court.',
  won: 'Won',
  lost: 'Lost',
  unfinished: 'Unfinished',
  addToHome: 'Add to Home Screen',
  privacyNote: 'All data stays on this device. No accounts, no tracking.',
  // setup
  setupTitle: 'New match',
  tournament: 'Tournament place',
  tournamentPh: 'e.g. Budapest Junior Open',
  date: 'Tournament date',
  round: 'Round',
  roundNone: '—',
  player1: 'Player 1',
  player2: 'Player 2',
  defaultP1: 'Muskétás',
  defaultP2: 'Opponent',
  whoServes: 'Who serves first?',
  start: 'Start match',
  back: 'Back',
  pickServer: 'Choose who serves first',
  // live
  set: 'Set',
  sets: 'sets',
  setsAll: 'Sets 1–1',
  tiebreak: 'Tiebreak',
  superTiebreak: 'Super tiebreak',
  undo: 'Undo',
  menu: 'Menu',
  firstServe: '1st serve',
  secondServe: '2nd serve',
  pointInPlay: 'Point in play',
  oneSetAll: 'One set all · deciding set?',
  thirdSet: '3rd set',
  thirdSetSub: 'to 6 games',
  superTb: 'Super tiebreak',
  superTbSub: 'first to 10',
  in: 'In',
  out: 'Out',
  outDf: 'Out · DF',
  ace: 'Ace',
  winner: 'Winner',
  unforced: 'Unforced error',
  forced: 'Forced error',
  matchOver: 'Game, set and match',
  wins: 'wins',
  saveMatch: 'Save match',
  endSave: 'End & save match',
  endSaveSub: 'Keep it in history as unfinished',
  abandon: 'Abandon match',
  abandonSub: 'Delete it without saving',
  cancel: 'Cancel',
  confirmAbandon: 'Delete this match? This cannot be undone.',
  confirmReplace: 'You have an unfinished match. Starting a new one saves it to history as unfinished. Continue?',
  // call words
  deuce: 'Deuce',
  all: 'all',
  ad: 'Ad',
  // stats
  stats: 'Statistics',
  statsEmpty: 'Stats fill in from the first point',
  pointsWon: 'Points won',
  aces: 'Aces',
  df: 'DF',
  w: 'W',
  ue: 'UE',
  fe: 'FE',
  serve: 'Serve',
  return: 'Return',
  firstInPct: '1st serve in',
  firstWonPct: '1st serve won',
  secondWonPct: '2nd serve won',
  bpSaved: 'Break points saved',
  serviceGames: 'Service games won',
  firstRetWon: '1st return won',
  secondRetWon: '2nd return won',
  retPointsWon: 'Return points won',
  bpConverted: 'Break points converted',
  retGamesWon: 'Return games won',
  bothPlayers: 'Both players',
  firstIn: '1st in',
  // detail
  share: 'Share',
  delete: 'Delete',
  confirmDelete: 'Delete this match from history?',
  copied: 'Copied to clipboard',
  vs: 'vs',
  notFound: 'Match not found.',
  // help
  helpTitle: 'Add to Home Screen',
  helpIntro: 'Install Match Chart like an app: it opens full screen, works offline and keeps your matches on this phone.',
  iphone: 'iPhone / iPad (Safari)',
  iphoneSteps: [
    'Open this page in Safari (not inside another app).',
    'Tap the Share button (square with an arrow) in the toolbar.',
    'Scroll down and tap “Add to Home Screen”.',
    'Tap “Add” in the top-right corner.',
    'Open Match Chart from your Home Screen.',
  ],
  android: 'Android (Chrome)',
  androidSteps: [
    'Open this page in Chrome.',
    'Tap the ⋮ menu (top right).',
    'Tap “Add to Home screen” or “Install app”.',
    'Confirm with “Install”.',
    'Open Match Chart from your Home Screen or app drawer.',
  ],
  installNow: 'Install now',
  dataTitle: 'Your data',
  dataText: 'Matches are stored only in this browser on this device. Nothing is uploaded. Deleting the app or clearing website data deletes your matches. Installing to the Home Screen keeps the data safest on iPhone.',
} as const;

type Dict = { [K in keyof typeof en]: (typeof en)[K] extends readonly string[] ? readonly string[] : string };

const hu: Dict = {
  appName: 'Meccsnapló',
  newMatch: 'Új meccs',
  resume: 'Meccs folytatása',
  inProgress: 'Folyamatban',
  history: 'Korábbi meccsek',
  noMatches: 'Még nincs meccs. Koppints az „Új meccs” gombra a pályán.',
  won: 'Győzelem',
  lost: 'Vereség',
  unfinished: 'Befejezetlen',
  addToHome: 'Hozzáadás a kezdőképernyőhöz',
  privacyNote: 'Minden adat ezen az eszközön marad. Nincs fiók, nincs követés.',
  setupTitle: 'Új meccs',
  tournament: 'Verseny helyszíne',
  tournamentPh: 'pl. Budapest Junior Open',
  date: 'Verseny dátuma',
  round: 'Forduló',
  roundNone: '—',
  player1: '1. játékos',
  player2: '2. játékos',
  defaultP1: 'Muskétás',
  defaultP2: 'Ellenfél',
  whoServes: 'Ki adogat először?',
  start: 'Meccs indítása',
  back: 'Vissza',
  pickServer: 'Válaszd ki, ki adogat először',
  set: 'Szett',
  sets: 'szettek',
  setsAll: 'Szettek 1–1',
  tiebreak: 'Rövidítés',
  superTiebreak: 'Szuper rövidítés',
  undo: 'Vissza',
  menu: 'Menü',
  firstServe: '1. adogatás',
  secondServe: '2. adogatás',
  pointInPlay: 'Labdamenet',
  oneSetAll: '1–1 szettre · döntő szett?',
  thirdSet: '3. szett',
  thirdSetSub: '6 játékig',
  superTb: 'Szuper rövidítés',
  superTbSub: '10 pontig',
  in: 'Jó',
  out: 'Hiba',
  outDf: 'Hiba · kettős',
  ace: 'Ász',
  winner: 'Nyerő',
  unforced: 'Ki nem kényszerített hiba',
  forced: 'Kikényszerített hiba',
  matchOver: 'Vége a meccsnek',
  wins: 'nyert',
  saveMatch: 'Meccs mentése',
  endSave: 'Befejezés és mentés',
  endSaveSub: 'Befejezetlenként kerül a listába',
  abandon: 'Meccs elvetése',
  abandonSub: 'Törlés mentés nélkül',
  cancel: 'Mégse',
  confirmAbandon: 'Törlöd ezt a meccset? Nem vonható vissza.',
  confirmReplace: 'Van egy befejezetlen meccsed. Új meccs indításakor az befejezetlenként a listába kerül. Folytatod?',
  deuce: 'Egyenlő',
  all: 'mind',
  ad: 'Előny',
  stats: 'Statisztika',
  statsEmpty: 'A statisztika az első ponttól töltődik',
  pointsWon: 'Nyert pontok',
  aces: 'Ász',
  df: 'KH',
  w: 'NY',
  ue: 'KNH',
  fe: 'KKH',
  serve: 'Adogatás',
  return: 'Fogadás',
  firstInPct: '1. adogatás be',
  firstWonPct: '1. adogatásból nyert',
  secondWonPct: '2. adogatásból nyert',
  bpSaved: 'Hárított bréklabdák',
  serviceGames: 'Megnyert adogatójátékok',
  firstRetWon: '1. adogatás fogadásából nyert',
  secondRetWon: '2. adogatás fogadásából nyert',
  retPointsWon: 'Nyert fogadópontok',
  bpConverted: 'Kihasznált bréklabdák',
  retGamesWon: 'Megnyert fogadójátékok',
  bothPlayers: 'Mindkét játékos',
  firstIn: '1. be',
  share: 'Megosztás',
  delete: 'Törlés',
  confirmDelete: 'Törlöd ezt a meccset a listából?',
  copied: 'Vágólapra másolva',
  vs: 'vs',
  notFound: 'A meccs nem található.',
  helpTitle: 'Hozzáadás a kezdőképernyőhöz',
  helpIntro: 'Telepítsd a Meccsnaplót alkalmazásként: teljes képernyőn nyílik, offline is működik, és a meccseid a telefonodon maradnak.',
  iphone: 'iPhone / iPad (Safari)',
  iphoneSteps: [
    'Nyisd meg ezt az oldalt Safariban (ne egy másik alkalmazáson belül).',
    'Koppints a Megosztás gombra (négyzet felfelé mutató nyíllal).',
    'Görgess le, és koppints a „Főképernyőhöz adás” pontra.',
    'Koppints a jobb felső „Hozzáadás” gombra.',
    'Indítsd a Meccsnaplót a kezdőképernyőről.',
  ],
  android: 'Android (Chrome)',
  androidSteps: [
    'Nyisd meg ezt az oldalt Chrome-ban.',
    'Koppints a ⋮ menüre (jobb felül).',
    'Koppints a „Hozzáadás a kezdőképernyőhöz” vagy „Alkalmazás telepítése” pontra.',
    'Erősítsd meg a „Telepítés” gombbal.',
    'Indítsd a Meccsnaplót a kezdőképernyőről vagy az alkalmazások közül.',
  ],
  installNow: 'Telepítés most',
  dataTitle: 'Az adataid',
  dataText: 'A meccsek csak ebben a böngészőben, ezen az eszközön tárolódnak. Semmi nem kerül feltöltésre. Az alkalmazás törlése vagy a webhelyadatok törlése a meccseket is törli. iPhone-on a kezdőképernyőre telepítve a legbiztonságosabb.',
};

const ROUND_LABELS: Record<Lang, Record<RoundKey, string>> = {
  en: {
    q: 'Qualifying', r1: '1st round', r2: '2nd round', r3: '3rd round', r16: 'Round of 16',
    qf: 'Quarterfinal', sf: 'Semifinal', f: 'Final', group: 'Group stage', consolation: 'Consolation',
  },
  hu: {
    q: 'Selejtező', r1: '1. forduló', r2: '2. forduló', r3: '3. forduló', r16: 'Nyolcaddöntő',
    qf: 'Negyeddöntő', sf: 'Elődöntő', f: 'Döntő', group: 'Csoportkör', consolation: 'Vigaszág',
  },
};

export const DICTS: Record<Lang, Dict> = { en: en as unknown as Dict, hu };
export type Strings = Dict;

export function roundLabel(lang: Lang, r: string | undefined): string {
  if (!r) return '';
  return (ROUND_LABELS[lang] as Record<string, string>)[r] ?? r;
}

export function detectLang(): Lang {
  const saved = localStorage.getItem('lang');
  if (saved === 'en' || saved === 'hu') return saved;
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return langs.some((l) => l?.toLowerCase().startsWith('hu')) ? 'hu' : 'en';
}

export function formatDate(lang: Lang, iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(lang === 'hu' ? 'hu-HU' : 'en-GB', {
    year: 'numeric', month: 'short', day: 'numeric',
  }).format(new Date(y, m - 1, d));
}

export interface I18n {
  lang: Lang;
  t: Strings;
  setLang: (l: Lang) => void;
}

export const I18nContext = createContext<I18n>({ lang: 'en', t: DICTS.en, setLang: () => {} });
export const useI18n = () => useContext(I18nContext);
