// The first script of /install, before anything else can read the address.
(function () {
  var h = location.hash, n = navigator, team = h.indexOf('#t=') === 0;
  // Opened from the home screen of an iPhone: on to the app, with the line-up.
  if (n.standalone === true || matchMedia('(display-mode: standalone)').matches) { location.replace('/' + (team ? h : '')); return; }
  window.hasTeam = team;
  if (/iphone|ipad|ipod|FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|LinkedInApp|Pinterest|\bLine\/|GSA\/|; wv\)/i.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1)) return;
  // Android: the app reads the same storage as the browser.
  if (team) { try { localStorage.setItem('courtdraw_match_day_carried', h.slice(3)); } catch (e) { window.hasTeam = false; } history.replaceState(null, '', location.pathname + location.search); }
  window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
  [['link', { rel: 'manifest', href: '/manifest.json?match-day' }], ['script', { src: '/src/privacy-choice.js' }]].forEach(function (x) { document.head.appendChild(Object.assign(document.createElement(x[0]), x[1])); });
})();
