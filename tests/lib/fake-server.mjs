// The server's functions with stand-ins for the database, the accounts and the
// mail service. Everything is kept in `docs`, by its path.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), Module = require('module');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
Object.assign(process.env, { FIREBASE_PROJECT_ID: 'x', FIREBASE_CLIENT_EMAIL: 'x', FIREBASE_PRIVATE_KEY: 'x', RESEND_API_KEY: 'x', INTERNAL_SECRET: 's3cret',
  STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'x', PUBLIC_URL: 'https://courtdraw.test', URL: 'https://courtdraw.test',
  STRIPE_PRICE_ID_PRO_MONTHLY: 'price_m', STRIPE_PRICE_ID_PRO_YEARLY: 'price_y', STRIPE_PRICE_ID_CLUB: 'price_c' });

export const world = { docs: {}, down: null, mails: [], accounts: {}, stripe: [] };
export function reset(docs = {}) { Object.assign(world, { docs: structuredClone(docs), down: null, mails: [], stripe: [], accounts: {} }); }
const check = () => { if (world.down) throw new Error(world.down); };
const OP = Symbol('op'), op = (kind, n) => ({ [OP]: kind, n });
function write(at, data, merge) {
  const now = merge ? { ...world.docs[at] } : {};
  for (const [k, v] of Object.entries(data)) {
    const kind = v && v[OP];
    if (kind === 'delete') delete now[k]; else if (kind === 'add') now[k] = (now[k] || 0) + v.n; else if (kind === 'now') now[k] = new Date(); else now[k] = v;
  }
  world.docs[at] = now;
}
const snap = at => ({ id: at.split('/').pop(), exists: at in world.docs, data: () => world.docs[at] && structuredClone(world.docs[at]), ref: doc(at) });
function doc(at) {
  return { id: at.split('/').pop(), path: at, collection: c => list(`${at}/${c}`),
    async get() { check(); return snap(at); },
    async set(d, o) { check(); write(at, d, o && o.merge); },
    async update(d) { check(); if (!(at in world.docs)) throw Object.assign(new Error(`5 NOT_FOUND: ${at}`), { code: 5 }); write(at, d, true); },
    async create(d) { check(); if (at in world.docs) throw Object.assign(new Error('6 ALREADY_EXISTS'), { code: 6 }); write(at, d); },
    async delete() { check(); delete world.docs[at]; } };
}
function list(at, tests = [], max = Infinity) {
  return { doc: id => doc(`${at}/${id}`), where: (f, how, v) => list(at, [...tests, [f, how, v]], max), orderBy: () => list(at, tests, max), limit: n => list(at, tests, n),
    async add(d) { const id = `new${Object.keys(world.docs).length}`; await doc(`${at}/${id}`).set(d); return doc(`${at}/${id}`); },
    async get() { check();
      const docs = Object.keys(world.docs).filter(k => k.startsWith(at + '/') && !k.slice(at.length + 1).includes('/')).map(snap)
        .filter(d => tests.every(([f, , v]) => d.data()[f] === v)).slice(0, max);
      return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f) }; } };
}
// One change after the other, as the real one promises.
let line = Promise.resolve();
const db = { collection: c => list(c), batch: () => { const all = []; return { set: (r, d, o) => all.push(() => r.set(d, o)), update: (r, d) => all.push(() => r.update(d)), delete: r => all.push(() => r.delete()), async commit() { check(); const was = structuredClone(world.docs); try { for (const f of all) await f(); } catch (e) { world.docs = was; throw e; } } }; },
  runTransaction(f) { const mine = line.then(() => f({ get: r => r.get(), set: (r, d, o) => write(r.path, d, o && o.merge), update: (r, d) => write(r.path, d, true), delete: r => { delete world.docs[r.path]; } })); line = mine.catch(() => {}); return mine; } };
const auth = { async verifyIdToken(t) { if (!/^token-/.test(t)) throw new Error('bad token'); return { uid: t.slice(6), email: `${t.slice(6)}@example.com` }; },
  async getUserByEmail(e) { check(); const a = world.accounts[e]; if (!a) throw Object.assign(new Error('no user'), { code: 'auth/user-not-found' }); return a; },
  async getUser(uid) { check(); return { uid, email: `${uid}@example.com`, metadata: {} }; },
  async listUsers() { check(); return { users: [] }; },
  async generatePasswordResetLink(e) { check(); if (!world.accounts[e]) throw Object.assign(new Error('no user'), { code: 'auth/user-not-found' }); return `https://courtdraw.test/reset?for=${encodeURIComponent(e)}`; } };
const firestore = Object.assign(() => db, { FieldValue: { increment: n => op('add', n), delete: () => op('delete'), serverTimestamp: () => op('now'), arrayUnion: (...v) => v }, Timestamp: { now: () => new Date(), fromDate: d => d } });
const admin = { apps: [{}], initializeApp() {}, credential: { cert: () => ({}) }, auth: () => auth, firestore };
const stripe = () => { const call = name => async (...a) => { world.stripe.push([name, ...a]); check(); return { id: 'x', url: 'https://checkout.stripe.test/x', data: [] }; };
  return new Proxy({}, { get: (_, group) => new Proxy({}, { get: (_2, what) => what === 'constructEvent' ? () => { throw new Error(world.down || 'bad signature'); } : what === 'sessions'
    ? new Proxy({}, { get: (_3, w) => call(`${String(group)}.sessions.${String(w)}`) }) : call(`${String(group)}.${String(what)}`) }) }); };
const real = Module._load;
Module._load = function (name) {
  if (name === 'firebase-admin') return admin;
  if (name === 'stripe') return stripe;
  if (name === 'resend') return { Resend: class { emails = { send: async m => { check(); world.mails.push(m); return { data: { id: 'x' } }; } }; } };
  return real.apply(this, arguments);
};
export const load = name => require(path.join(ROOT, 'netlify/functions', name + '.js'));
// `visitor` is the address Netlify writes into the request.
export async function call(name, { as, body, method = 'POST', query = {}, visitor = '203.0.113.1', headers = {} } = {}) {
  const r = await load(name).handler({ httpMethod: method, path: `/.netlify/functions/${name}`, queryStringParameters: query, body: body === undefined ? null : JSON.stringify(body),
    headers: { 'x-nf-client-connection-ip': visitor, ...(as && { authorization: `Bearer token-${as}` }), ...headers } }, {});
  let json = null; try { json = JSON.parse(r.body); } catch { /* text */ }
  return { status: r.statusCode, body: r.body, json };
}
