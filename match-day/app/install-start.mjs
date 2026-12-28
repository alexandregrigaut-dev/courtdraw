// The first script of /install, before anything else can read the address.
(function () {
  var h = location.hash, n = navigator, team = h.indexOf('#t=') === 0;
  // From the home screen this page is the app. iOS shows the bar of the browser
  // over every other page, so nothing goes from here to another address.
  window.inApp = n.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (window.inApp) { if (team) window.carriedTeam = h.slice(3); }
  else {
    window.hasTeam = team;
    if (/iphone|ipad|ipod|FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|LinkedInApp|Pinterest|\bLine\/|GSA\/|; wv\)/i.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1)) return;
    // Android: the app reads the same storage as the browser.
    if (team) { try { localStorage.setItem('courtdraw_match_day_carried', h.slice(3)); } catch (e) { window.hasTeam = false; } }
  }
  if (h) history.replaceState(history.state, '', location.pathname + location.search);
  window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); };
  var more = [['script', { src: '/src/privacy-choice.js' }]];
  if (!window.inApp) more.unshift(['link', { rel: 'manifest', href: '/manifest.json?match-day' }]);
  more.forEach(function (x) { document.head.appendChild(Object.assign(document.createElement(x[0]), x[1])); });
})();
