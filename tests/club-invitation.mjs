// A club's invitation in the browser: the link Club Admin gives, what the page
// does with it, with older links and with one that has ended. And the button
// "Unpublish", which a coach finds on the own plays only.
//
// The answers come from the real functions, over a stand-in for the database.
//
// Run: node tests/club-invitation.mjs [part of a test name]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { world, reset, call } from './lib/fake-server.mjs';

const require = createRequire(import.meta.url), pw = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tests = [], test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const same = (a, b, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1');
await new Promise(r => srv.on('listening', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;

// Who is signed in stands in window.__as; Google's window signs `new` in.
const AUTH = `const make=uid=>({uid,email:uid+'@example.com',displayName:uid,providerData:[],metadata:{},getIdToken:async()=>'token-'+uid}), a={currentUser:window.__as?make(window.__as):null,authStateReady:async()=>{}}, ears=[];
export const getAuth=()=>a, onAuthStateChanged=(x,cb)=>{ears.push(cb);setTimeout(()=>cb(a.currentUser),0);return()=>{}}, getAdditionalUserInfo=()=>({isNewUser:false}); export function GoogleAuthProvider(){this.setCustomParameters=()=>{}}
export const signInWithPopup=async()=>{a.currentUser=make('new');ears.forEach(f=>f(a.currentUser));return{user:a.currentUser}};
const p=async()=>{}; export {p as signOut,p as setPersistence,p as createUserWithEmailAndPassword,p as signInWithEmailAndPassword,p as sendPasswordResetEmail};
export const initializeAuth=()=>a, indexedDBLocalPersistence={}, browserLocalPersistence={},browserSessionPersistence={};`;
const STORE = `export const getFirestore=()=>({}),doc=(d,c,id)=>({at:c+'/'+id}),collection=()=>({}),arrayUnion=()=>({}),onSnapshot=()=>()=>{};
export const getDoc=async r=>{const d=await (await fetch('/test-doc?at='+encodeURIComponent(r.at))).json();return{exists:()=>!!d,data:()=>d||{}}}; export const getDocs=async()=>({forEach(){},docs:[],empty:true});
export const setDoc=async()=>{},deleteDoc=async()=>{};`;
let browser, visitors = 0;
async function open(at, { as = '', accepted = false, width = 390 } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 760 } }), visitor = `192.0.2.${++visitors}`, outside = [];
  await ctx.route(u => u.origin !== BASE, r => { const u = r.request().url(); if (!u.includes('firebasejs')) { outside.push(u); return r.abort(); }
    return r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: u.includes('auth') ? AUTH : u.includes('firestore') ? STORE : 'export const initializeApp=()=>({});' }); });
  await ctx.route(BASE + '/test-doc**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(world.docs[new URL(r.request().url()).searchParams.get('at')] || null) }));
  await ctx.route(/\/(api|\.netlify\/functions)\/[\w-]+/, async r => { const q = r.request(), u = new URL(q.url()), a = await call(u.pathname.split('/').pop(), { method: q.method(), query: Object.fromEntries(u.searchParams), body: q.postDataJSON() ?? undefined, visitor, headers: { authorization: q.headers().authorization || '' } });
    return r.fulfill({ status: a.status, contentType: 'application/json', body: a.body || '' }); });
  await ctx.addInitScript(([as, accepted]) => { window.__as = as; localStorage.setItem('cd_welcomed', '1'); localStorage.setItem('courtdraw_privacy_choice', JSON.stringify({ v: 1, choice: accepted ? 'yes' : 'no', at: new Date().toISOString() })); }, [as, accepted]);
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message)); await page.goto(BASE + at);
  return { ctx, page, outside, errors };
}
const card = (page, id) => page.waitForSelector(`#${id}-card`, { state: 'visible' });
const isIn = uid => world.docs['users/' + uid]?.clubId === 'club_owner' && `clubs/club_owner/members/${uid}` in world.docs;
const begin = () => reset({ 'clubs/club_owner': { ownerId: 'owner', clubName: 'Riverside', clubCode: 'ABC234' }, 'clubs/club_owner/members/coach': { joinedAt: '2026-01-01' }, 'users/owner': { plan: 'club', clubId: 'club_owner' },
  'users/coach': { plan: 'free', clubId: 'club_owner', clubMember: true }, 'users/new': { plan: 'free', username: 'newcomer' } });
const LINK = '/join-club.html?c=club_owner#code=ABC234', OLD = '/join-club.html?c=club_owner';

test('Club Admin gives a link with the code, and a new code gives a new link', async () => {
  begin(); const { ctx, page, errors } = await open('/club-admin.html', { as: 'owner' }); await page.waitForFunction(() => document.getElementById('invite-link').value);
  same(await page.inputValue('#invite-link'), BASE + LINK); let asked; page.on('dialog', d => { asked = d.message(); d.accept(); }); await page.getByRole('button', { name: 'Regenerate' }).click(); await page.waitForFunction(() => !document.getElementById('invite-link').value.includes('ABC234'));
  same(await page.inputValue('#invite-link'), `${BASE}/join-club.html?c=club_owner#code=${world.docs['clubs/club_owner'].clubCode}`); assert(/links you have sent will stop working/.test(asked) && /stay/.test(asked), asked); same(errors, []); await ctx.close();
});
test('Club Admin: after removing a coach the new code and link stand there, and one sentence says it before', async () => {
  begin(); world.docs['clubs/club_owner/members/coach'].email = 'coach@example.com'; const { ctx, page, errors } = await open('/club-admin.html', { as: 'owner' }); await page.waitForSelector('#roster-list .btn-danger'); let asked; page.on('dialog', d => { asked = d.message(); d.accept(); });
  await page.click('#roster-list .btn-danger'); await page.waitForFunction(() => !/ABC234/.test(document.getElementById('invite-link').value)); const { clubCode } = world.docs['clubs/club_owner']; assert(clubCode !== 'ABC234' && !isIn('coach'));
  assert(/Your club gets a new code, so the invite links you sent before will stop working\.$/.test(asked), asked); same([await page.inputValue('#invite-link'), await page.textContent('#club-code-display'), (await page.textContent('#stat-code')).trim()], [`${BASE}/join-club.html?c=club_owner#code=${clubCode}`, clubCode, clubCode]);
  assert(/no longer work/.test(await page.textContent('#code-copy-status'))); await page.waitForFunction(() => /No coaches yet/.test(document.getElementById('roster-list').textContent)); same(errors, []); await ctx.close();
});
test('the link: one tap and a coach is in, signed in already or not', async () => {
  for (const as of ['new', '']) { begin(); const { ctx, page, errors } = await open(LINK, { as }); await card(page, 'join'); assert(await page.getByText('Riverside', { exact: true }).isVisible(), 'the name of the club'); await page.click('#join-btn'); await card(page, 'success'); assert(isIn('new'), 'not in the club'); same(errors, []); await ctx.close(); }
});
test('the link: the code is out of the address at once, and nobody outside is told', async () => {
  begin(); const { ctx, page, outside } = await open(LINK, { accepted: true }); await card(page, 'join'); same(page.url(), BASE + OLD); await page.waitForTimeout(300);
  assert(!/ABC234/i.test(outside.join() + await page.evaluate(() => JSON.stringify([...(window.dataLayer || [])].map(x => [...x])) + document.referrer + [...document.links].map(a => a.href))), 'the code went out'); await ctx.close();
});
test('the link: it still works after signing in by email and after a reload', async () => {
  begin(); const { ctx, page } = await open(LINK); await card(page, 'join'); const to = await page.getAttribute('#email-signin-link', 'href'); await page.goto(BASE + to); same(new URL(page.url()).pathname, '/login.html'); const back = new URL(page.url()).searchParams.get('next');
  await ctx.addInitScript(() => { window.__as = 'new'; }); await page.goto(new URL(back, BASE).href); await card(page, 'join'); await page.click('#join-btn'); await card(page, 'success'); assert(isIn('new')); await ctx.close();
});
test('an older link asks for the code in a friendly sentence, and the code lets the coach in', async () => {
  for (const width of [320, 390, 1280]) { begin(); const { ctx, page, errors } = await open(OLD, { width }); await card(page, 'code'); const says = await page.textContent('#code-sub'); same(says, "You're invited! Type the club code to join Riverside: your Club Admin has it.");
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `wider than ${width}`); same(new URL(await page.evaluate(() => document.getElementById('code-email-link').href)).searchParams.get('next'), BASE + OLD, 'the way by email:');
    await page.fill('#code-input', 'abc234'); await page.click('#code-card .btn-accent'); await card(page, 'success'); assert(isIn('new')); same(errors, []); await ctx.close(); }
});
test('a link with a code that has ended asks for the new one', async () => {
  begin(); world.docs['clubs/club_owner'].clubCode = 'NEW567'; const { ctx, page } = await open(LINK, { as: 'new' }); await card(page, 'join'); await page.click('#join-btn'); await card(page, 'code'); assert(/^This link is from before your club got a new code\. Type the club code to join Riverside/.test(await page.textContent('#code-sub'))); assert(!isIn('new'));
  assert(!await page.locator('#code-email-link').isVisible(), 'asks who is signed in to sign in'); await page.fill('#code-input', 'NEW567'); await page.click('#code-card .btn-accent'); await card(page, 'success'); assert(isIn('new')); await ctx.close();
});
test('who is in the club already is told so, with an older link too', async () => {
  for (const at of [OLD, LINK]) { begin(); const { ctx, page } = await open(at, { as: 'coach' }); await card(page, 'success'); await ctx.close(); }
});
test('a full club and too many tries are said in words', async () => {
  begin(); for (let i = 0; i < 10; i++) world.docs[`clubs/club_owner/members/m${i}`] = { joinedAt: '2026' }; let { ctx, page } = await open(LINK, { as: 'new' }); await card(page, 'join'); await page.click('#join-btn'); await page.waitForFunction(() => document.getElementById('join-status').classList.contains('error')); assert(/^This club has reached its 10-coach limit\./.test(await page.textContent('#join-status')), await page.textContent('#join-status')); await ctx.close();
  begin(); world.docs['limits/clubCode_new'] = { times: Array(10).fill(Date.now()) }; ({ ctx, page } = await open('/join-club.html', { as: 'new' })); await card(page, 'code'); await page.fill('#code-input', 'ABC234'); await page.click('#code-card .btn-accent'); await page.waitForFunction(() => document.getElementById('code-status').classList.contains('error')); assert(/wait an hour/.test(await page.textContent('#code-status'))); await ctx.close();
});
test('"Unpublish" stands on the own plays and on no other', async () => {
  begin(); for (const [id, authorUid] of [['mine000001', 'new'], ['other00001', 'coach']]) world.docs['communityPlays/' + id] = { name: id, courtId: 'tennis_singles', sport: 'Testball', authorUid, authorName: 'x', tokensJson: '[{"team":"blue","label":"1","pct":[0.5,0.5]}]' };
  for (const as of ['', 'new']) { const { ctx, page } = await open('/courtdraw-app.html', { as, width: 1280 }); await page.waitForFunction(() => typeof loadCommPlaysFromServer === 'function'); await page.evaluate(async uid => { window.__currentUser = uid ? { uid, getIdToken: async () => 'token-' + uid } : null; document.getElementById('community-library-modal').classList.add('open'); commLibState.tab = 'community'; commLibState.sport = 'Testball'; commLibState.filter = 'All'; await loadCommPlaysFromServer(); renderCommunityGrid(); }, as);
    await page.waitForFunction(() => /mine000001/.test(document.getElementById('community-library-modal').textContent)); const buttons = () => page.evaluate(() => [...document.querySelectorAll('.comm-unpub-btn')].map(b => b.dataset.playId)); if (as) await page.waitForSelector('.comm-unpub-btn'); else await page.waitForTimeout(300); same(await buttons(), as ? ['mine000001'] : [], as || 'nobody');
    if (as) { page.on('dialog', d => d.accept()); await page.click('.comm-unpub-btn'); await page.waitForFunction(() => !document.querySelector('.comm-unpub-btn')); assert(!('communityPlays/mine000001' in world.docs) && 'communityPlays/other00001' in world.docs, 'the wrong play'); } await ctx.close(); }
});

const only = process.argv[2], engines = (process.env.ENGINES || 'chromium,webkit').split(','); let failed = 0, ran = 0;
for (const engine of engines) { browser = await pw[engine].launch(); for (const { name, fn } of tests) { if (only && !name.includes(only)) continue; ran++; try { await fn(); console.log('✓', `[${engine}]`, name); } catch (e) { failed++; console.log('✗', `[${engine}]`, name, '\n   ', e.message); } } await browser.close(); }
srv.close(); console.log(`\n${ran - failed}/${ran} passed`); process.exit(failed ? 1 : 0);
