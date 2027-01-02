// The service worker of the Match Day app, https://matchday.courtdraw.app/sw.js.
// (courtdraw.app has another one, in the root of the repository.) The app is two
// pages and a few files. All of them are kept at the first visit, so that it
// opens on a pitch without a connection.
//
// Another file or another icon: raise the number. The first names of the icons are
// not kept: no page asks for them any more.
const NAME = 'match-day-v3';
const ASKED_FIRST = ['/', '/install', '/src/privacy-choice.js'];      // an update is never held back
const KEPT = [...ASKED_FIRST, '/manifest.json', '/icons/icon-v2.svg', '/icons/small-v2.svg', '/icons/icon-v2-192.png', '/icons/icon-v2-512.png', '/icons/maskable-v2-512.png', '/icons/apple-touch-icon-v2.png', '/icons/favicon-v2-32.png'];
const PATIENCE = 3000;      // a weak signal on a pitch is worse than none

self.addEventListener('install', event => {
  event.waitUntil(caches.open(NAME).then(cache => cache.addAll(KEPT)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(all => Promise.all(all.filter(n => n !== NAME).map(n => caches.delete(n)))));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const { request } = event, { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin || !KEPT.includes(pathname)) return;
  const kept = caches.open(NAME).then(cache => cache.match(pathname));
  if (!ASKED_FIRST.includes(pathname)) return event.respondWith(kept.then(x => x || fetch(request)));
  const asked = fetch(request).then(async answer => {
    if (answer.ok && !answer.redirected) await (await caches.open(NAME)).put(pathname, answer.clone());
    return answer;
  });
  event.waitUntil(asked.catch(() => {}));
  event.respondWith((async () => {
    const mine = await kept;
    if (!mine) return asked;
    const answer = await Promise.race([asked.catch(() => mine), new Promise(done => setTimeout(done, PATIENCE, mine))]);
    return answer.status >= 500 ? mine : answer;
  })());
});
