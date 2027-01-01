const CACHE_NAME = 'courtdraw-v12';
const STATIC_ASSETS = [
  '/manifest.json',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png'
];

// The board and what it loads from this site. Kept after the first visit, and
// always asked from the network first, so an update is never held back.
const BOARD = '/app';
const BOARD_FILES = [
  '/src/privacy-choice.js',
  '/src/kept-session.js',
  '/src/sports-config.js',
  '/src/firebase.js',
  '/src/auth.js',
  '/src/signup-analytics.js',
  '/src/sessions.js',
  '/src/session-run.js',
  '/src/session-share.js',
  '/src/session-print.js',
  '/src/play-motion.js',
  '/tactics-library.js'
];

// Sign-in. Without these a coach has no account when offline, and so no saved
// plays. The version is in the address, so a kept copy is never an old one.
const SIGN_IN_FILES = ['app', 'auth', 'firestore'].map(name =>
  `https://www.gstatic.com/firebasejs/10.12.2/firebase-${name}.js`);

// Kept by path: an advertisement adds its own parameters to the address, and
// the board has three addresses (Netlify leaves .html out of links).
const keyOf = url => /^\/courtdraw-app(\.html)?$/.test(url.pathname) ? BOARD : url.pathname;
// A page that was found, and from the address that was asked for: a browser
// refuses a redirected answer for a page.
const mayBeKept = res => res.ok && !res.redirected && (res.type === 'basic' || res.type === 'cors');

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// The board says that it is open. One visit is then enough to use it offline;
// a visitor of another page does not load it.
self.addEventListener('message', event => {
  if (event.data !== 'keep-board') return;
  event.waitUntil(caches.open(CACHE_NAME).then(cache => Promise.all([BOARD, ...BOARD_FILES, ...SIGN_IN_FILES].map(async path => {
    if (await cache.match(path)) return;
    const res = await fetch(path).catch(() => null);
    if (res && mayBeKept(res)) await cache.put(path, res);
  }))));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET') return;
  if (SIGN_IN_FILES.includes(req.url)) {
    event.respondWith(caches.match(req.url).then(cached => cached || fetch(req)));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Google sign-in. These pages belong to Firebase and carry one-time answers,
  // so they always go straight to the network and are never kept.
  if (url.pathname.startsWith('/__/auth/')) return;
  // Answers of our server are for one person and one moment.
  if (/^\/(api|\.netlify)\//.test(url.pathname)) return;
  // A shared play: the page is made from the parameters. Kept by path, one play
  // would be shown in place of another. No other page is made that way.
  if (/^\/s(\/|$)/.test(url.pathname)) return;

  // Leads to Match Chart, another app (netlify.toml). Nothing here to keep.
  if (/^\/match-chart\/?$/.test(url.pathname)) return;

  const isPage = req.mode === 'navigate'
    || url.pathname.endsWith('.html')
    || url.pathname === '/'
    || /^\/plays\/[^/]+\/[^/]+\/$/.test(url.pathname);   // the app takes the steps of a play from its page

  if (isPage || BOARD_FILES.includes(url.pathname)) {
    const key = keyOf(url);
    const kept = () => caches.open(CACHE_NAME).then(cache => cache.match(key));
    event.respondWith((async () => {
      let res;
      try { res = await fetch(req); }
      catch (offline) {
        res = await kept();
        if (!res) throw offline;
        return res;
      }
      if (mayBeKept(res)) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(key, copy)));
      }
      // The server is broken: what is kept still works.
      return res.status >= 500 ? (await kept()) || res : res;
    })());
    return;
  }

  // Cache-first for all other assets (icons, manifest, fonts, etc.)
  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req))
  );
});
