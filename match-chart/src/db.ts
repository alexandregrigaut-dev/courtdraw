import Dexie, { type EntityTable } from 'dexie';
import { type Action, type MatchState, type Player, replay, scoreLine } from './engine/match';

export interface MatchMeta {
  tournament: string;
  date: string; // YYYY-MM-DD
  round: string; // RoundKey or ''
  p1: string;
  p2: string;
  firstServer: Player;
}

export interface MatchRecord {
  id: string;
  status: 'live' | 'done';
  meta: MatchMeta;
  actions: Action[];
  /** denormalised for the history list */
  score: string;
  winner: Player | null;
  createdAt: number;
  updatedAt: number;
}

class MatchDB extends Dexie {
  matches!: EntityTable<MatchRecord, 'id'>;
  constructor() {
    super('match-chart');
    this.version(1).stores({ matches: 'id, status, updatedAt, createdAt' });
  }
}

export const db = new MatchDB();

const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export function finalState(rec: MatchRecord): MatchState {
  const states = replay(rec.meta.firstServer, rec.actions);
  return states[states.length - 1];
}

export async function getLive(): Promise<MatchRecord | undefined> {
  return db.matches.where('status').equals('live').first();
}

/** Finish any in-progress match as "unfinished", then start a new one. */
export async function startMatch(meta: MatchMeta): Promise<string> {
  const now = Date.now();
  const id = uid();
  await db.transaction('rw', db.matches, async () => {
    await db.matches.where('status').equals('live').modify({ status: 'done', updatedAt: now });
    await db.matches.add({
      id, status: 'live', meta, actions: [], score: '', winner: null, createdAt: now, updatedAt: now,
    });
  });
  return id;
}

export async function saveProgress(id: string, actions: Action[], state: MatchState) {
  await db.matches.update(id, {
    actions,
    score: scoreLine(state, true),
    winner: state.winner,
    updatedAt: Date.now(),
  });
}

export async function finishMatch(id: string) {
  await db.matches.update(id, { status: 'done', updatedAt: Date.now() });
}

export async function deleteMatch(id: string) {
  await db.matches.delete(id);
}

/** Ask the browser not to evict our data under storage pressure. */
export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => {});
}
