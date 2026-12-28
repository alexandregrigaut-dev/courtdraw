// The cookie choice.
//
// Google Analytics and the Meta pixel load from here and nowhere else, and only
// after the visitor has accepted. Until then, and after a refusal, neither is
// contacted and none of their cookies is kept.
//
// A page includes this in its <head>, after the two-line gtag stub that lets
// the rest of the page report events without caring about the answer:
//
//   <script src="/src/privacy-choice.js"></script>             Google Analytics
//   <script src="/src/privacy-choice.js" data-meta></script>   and the Meta pixel
//   <script src="/src/privacy-choice.js" data-none></script>   neither: the page
//       has no trackers and does not ask, but offers "Cookie settings"
//
// Any element with data-cookie-settings opens the question again.
//
// reportToMeta(event) tells Meta about a step before a trial.
//
// It also passes the reference of an advertisement on to our own pages, see
// keepAd() below.
(function () {
  var GA_ID = 'G-9NZSFKFV1N', META_ID = '1749822116171334';
  var KEY = 'courtdraw_privacy_choice', ASK_AGAIN_MS = 180 * 24 * 60 * 60 * 1000;
  var tag = document.currentScript;
  var wantsMeta = tag.hasAttribute('data-meta'), wantsNone = tag.hasAttribute('data-none');
  var isApp = tag.hasAttribute('data-app');
  var started = false, bar = null, thisPageOnly = null;
  // Kept for Meta, only after "Accept": a new account to report from the next
  // page with the pixel (this tab), and that this browser's first drawing was
  // reported.
  var SIGNUP_NOTE = 'courtdraw_meta_signup', DREW = 'courtdraw_meta_first_draw';

  // ── The record: on this device, with its date ──────────────────────────────
  function record() {
    try {
      var r = JSON.parse(localStorage.getItem(KEY)), age = r && Date.now() - Date.parse(r.at);
      if (r && r.v === 1 && (r.choice === 'yes' || r.choice === 'no') && age > -86400000 && age < ASK_AGAIN_MS) return r;
    } catch (e) { /* storage blocked, or not ours */ }
    return thisPageOnly;
  }
  function choice() { var r = record(); return r ? r.choice : null; }
  function remember(c) {
    thisPageOnly = { v: 1, choice: c, at: new Date().toISOString() };
    try { localStorage.setItem(KEY, JSON.stringify(thisPageOnly)); } catch (e) { /* asked again on the next page */ }
  }

  // ── Starting and stopping ──────────────────────────────────────────────────
  function load(src) {
    var s = document.createElement('script');
    s.async = true; s.src = src;
    document.head.appendChild(s);
  }
  function start() {
    if (wantsNone) return;
    window['ga-disable-' + GA_ID] = false;
    if (started) { if (window.fbq) window.fbq('consent', 'grant'); return; }
    started = true;
    window.dataLayer.length = 0;              // nothing from before the choice
    gtag('js', new Date());
    gtag('config', GA_ID, new URLSearchParams(location.search).has('debug_mode') ? { debug_mode: true } : {});
    load('https://www.googletagmanager.com/gtag/js?id=' + GA_ID);
    if (!wantsMeta) return;
    var f = window.fbq = window._fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
    f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    load('https://connect.facebook.net/en_US/fbevents.js');
    f('init', META_ID);
    f('track', 'PageView');
    try {
      if (playInAddress() || window.sharedPlay || !sessionStorage.getItem(SIGNUP_NOTE)) return;
      sessionStorage.removeItem(SIGNUP_NOTE);
      f('track', 'CompleteRegistration');
    } catch (e) { /* storage blocked: there is no note */ }
  }
  // No step is reported while the address holds a shared play.
  function playInAddress() { return location.hash.indexOf('#s=') === 0; }
  // 'CompleteRegistration', 'InitiateCheckout' or 'FirstDraw'. The name is all
  // that is sent. Without an "Accept" the step is dropped, not kept for later.
  // Never throws: a missing or broken pixel must not stop what people are doing.
  function reportToMeta(event) {
    try {
      if (choice() !== 'yes') return;
      if (!window.fbq || playInAddress()) {
        if (event === 'CompleteRegistration') sessionStorage.setItem(SIGNUP_NOTE, '1');
        return;
      }
      if (event !== 'FirstDraw') return window.fbq('track', event);
      if (localStorage.getItem(DREW)) return;
      localStorage.setItem(DREW, '1');
      window.fbq('trackCustom', event);
    } catch (e) { /* storage blocked, or the pixel is broken */ }
  }
  function stop() {
    window['ga-disable-' + GA_ID] = true;
    if (window.fbq) window.fbq('consent', 'revoke');
    removeCookies();
  }
  // The Match Day app has an address of its own and asks for itself. The cookies
  // it finds can come from an "Accept" on courtdraw.app, so while the question is
  // open there, they stay. After a refusal they go, as everywhere.
  function removeUnlessOpen() {
    if (location.hostname !== 'matchday.courtdraw.app' || choice()) removeCookies();
  }
  // And what was kept for Meta. The cookies sit on this address or on the domain
  // above it, and a page is not told which.
  function removeCookies() {
    try { sessionStorage.removeItem(SIGNUP_NOTE); localStorage.removeItem(DREW); } catch (e) { /* storage blocked */ }
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^(_ga|_gid|_gat|_gcl|_fbp|_fbc)/.test(name)) return;
      var gone = name + '=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT', host = location.hostname.split('.');
      document.cookie = gone;
      for (; host.length > 1; host.shift()) document.cookie = gone + '; domain=.' + host.join('.');
    });
  }

  // ── From an advertisement to the board ────────────────────────────────────
  // Google and Meta read their reference from the address of the page they run
  // on. The visitor of an ad often says "Accept" only on the board, so the
  // reference goes there with the click. It is nowhere but in the address:
  // nothing is stored, and after a refusal it is not passed on.
  var FROM_AD = /^(fbclid|gclid|gbraid|wbraid|utm_[a-z_]{1,30})$/, PLAIN = /^[A-Za-z0-9._-]{1,500}$/;
  function adReference() {
    var found = [];
    new URLSearchParams(location.search).forEach(function (value, name) {
      if (FROM_AD.test(name) && PLAIN.test(value) && !found.some(function (f) { return f[0] === name; })) found.push([name, value]);
    });
    return found;
  }
  // The address with the reference, or as it was: for another site (also behind
  // /match-chart, which gets no tracking from us), a file, a shared play, and
  // for what the address says itself. One utm_ of its own is enough, because
  // half of one campaign and half of another says nothing.
  function keepAd(address) {
    try {
      var found = adReference(), to = new URL(address, location.href), own = to.searchParams;
      if (!found.length || choice() === 'no' || playInAddress() || window.sharedPlay) return address;
      if (to.origin !== location.origin || /^\/(s|api|embed|match-chart|\.netlify)(\/|\.html|$)/.test(to.pathname) || /\.(?!html$)[a-z0-9]+$/i.test(to.pathname) || to.hash.indexOf('#s=') === 0) return address;
      var ownUtm = false; own.forEach(function (value, name) { if (/^utm_/.test(name)) ownUtm = true; });
      var more = found.filter(function (f) { return !own.has(f[0]) && !(ownUtm && /^utm_/.test(f[0])); })
        .map(function (f) { return f.join('='); }).join('&');
      if (!more) return address;
      to.search += (to.search ? '&' : '?') + more;
      return to.href;
    } catch (e) { return address; }          // not an address
  }
  // Only for the click itself, also with the middle button. The link is then
  // what it was, so that one that is copied never carries it.
  function passOn(e) {
    var link = e.target.closest && e.target.closest('a[href]'), was = link && link.getAttribute('href');
    if (!was || was.charAt(0) === '#') return;
    var now = keepAd(link.href);
    if (now === link.href) return;
    link.setAttribute('href', now);
    setTimeout(function () { if (link.getAttribute('href') === now) link.setAttribute('href', was); }, 0);
  }
  window.addEventListener('click', passOn, true);
  window.addEventListener('auxclick', passOn, true);
  window.keepAd = keepAd;                    // for a page that goes on by script
  // For an address that somebody is going to copy.
  window.withoutAd = function (address) {
    var u = new URL(address, location.href), names = [];
    u.searchParams.forEach(function (value, name) { if (FROM_AD.test(name)) names.push(name); });
    if (!names.length) return address;
    names.forEach(function (name) { u.searchParams.delete(name); });
    return u.pathname + u.search + u.hash;
  };

  // ── The question ───────────────────────────────────────────────────────────
  // It has a place of its own at the top and pushes the page down, so there is
  // nothing it can cover.
  var CSS = '#pc-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 16px;box-sizing:border-box;'
    + 'width:100%;margin:0;padding:10px 16px;background:#0f172a;border:0;border-bottom:1px solid #475569;text-align:left;outline:none;'
    + 'font:400 14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#f1f5f9}'
    + '#pc-bar p{flex:0 1 auto;margin:0;padding:0;font:inherit;color:inherit;max-width:680px}'
    + '#pc-bar a{color:#93c5fd;font:inherit;text-decoration:underline}'
    + '#pc-bar div{display:flex;gap:10px;margin:0;padding:0}'
    + '#pc-bar button{all:unset;box-sizing:border-box;width:112px;height:44px;border:1px solid #f1f5f9;border-radius:8px;'
    + 'background:#f1f5f9;color:#0f172a;font:600 15px/1 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;cursor:pointer}'
    + '#pc-bar button:focus-visible,#pc-bar a:focus-visible{outline:3px solid #60a5fa;outline-offset:2px}'
    // One row on a phone, so that the page keeps its room.
    + '@media (max-width:480px){#pc-bar{flex-wrap:nowrap;gap:10px;font-size:12.5px;line-height:1.35;padding:6px 10px}'
    + '#pc-bar p{flex:1}#pc-bar .pc-more{display:none}#pc-bar div{flex:none;gap:6px}#pc-bar button{width:68px;font-size:14px}}'
    + '@media (max-height:480px){#pc-bar{flex-wrap:nowrap;font-size:13px;padding:6px 16px}#pc-bar button{width:96px}}'
    // Pages that center their content on the screen.
    + 'body.pc-centered{justify-content:flex-start;flex-direction:column;padding-top:0}'
    + 'body.pc-centered>#pc-bar{width:auto;align-self:stretch;flex:none;margin-bottom:24px}';

  function show(again) {
    if (!document.body) return;
    if (!bar) {
      var style = document.createElement('style');
      style.textContent = CSS;
      document.head.appendChild(style);
      bar = document.createElement('section');
      bar.id = 'pc-bar';
      bar.tabIndex = -1;
      bar.setAttribute('aria-label', 'Cookie choice');
      bar.innerHTML = '<p>May we use Google Analytics and Meta cookies to measure visits and ads? '
        + '<span class="pc-more">Everything works if you refuse. </span><a href="/privacy#cookies">Read more</a> <strong id="pc-now"></strong></p>'
        + '<div><button type="button" id="pc-no">Refuse</button><button type="button" id="pc-yes">Accept</button></div>';
      bar.querySelector('#pc-no').onclick = function () { answer('no'); };
      bar.querySelector('#pc-yes').onclick = function () { answer('yes'); };
    }
    var r = record();
    bar.querySelector('#pc-now').textContent = r ? (r.choice === 'yes' ? 'You accepted.' : 'You refused.') : '';
    document.body.insertBefore(bar, document.body.firstChild);
    var look = getComputedStyle(document.body);
    if (!isApp && look.display === 'flex') {
      bar.style.marginLeft = '-' + look.paddingLeft; bar.style.marginRight = '-' + look.paddingRight;
      document.body.classList.add('pc-centered');
    }
    if (again) { window.scrollTo({ top: 0, behavior: 'instant' }); bar.focus({ preventScroll: true }); }
    changed();
  }
  function hide() {
    if (!bar || !bar.parentNode) return;
    bar.remove();
    document.body.classList.remove('pc-centered');
    changed();
  }
  function changed() { window.dispatchEvent(new Event('cookie-bar')); }

  function answer(c) {
    remember(c);
    hide();
    if (c === 'yes') return start();
    stop();
    // What is already running can be told to be quiet, but only a fresh page is
    // rid of it. The app keeps the drawing across this.
    if (started) location.reload();
  }

  window.cookieChoice = choice;               // 'yes', 'no' or null
  window.reportToMeta = reportToMeta;
  window.openCookieSettings = function () { show(true); };
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('[data-cookie-settings]');
    if (link) { e.preventDefault(); show(true); }
    // Our pages on Instagram, Facebook and X. Google hears of it like of every
    // other event: only after "Accept", and never on a page without trackers.
    var follow = e.target.closest && e.target.closest('a[data-follow]');
    if (follow && !wantsNone && window.gtag) gtag('event', 'follow_click', { network: follow.getAttribute('data-follow'), place: follow.getAttribute('data-place') });
  });
  // Changed in another tab. This one stops at once and is not reloaded, because
  // someone may be drawing in it.
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY || !choice()) return;
    hide();
    if (choice() === 'no') stop();
  });
  // Back to a page the browser had kept, after a change on another one.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || !choice()) return;
    hide();
    if (choice() === 'no' && started) location.reload();
  });
  window.addEventListener('pagehide', function () { if (choice() !== 'yes') removeUnlessOpen(); });

  if (choice() === 'yes') return start();
  removeUnlessOpen();
  if (choice() || wantsNone) return;
  if (document.body) return show();
  // As soon as there is a body, so that the page is laid out once, below it.
  new MutationObserver(function (m, watcher) {
    if (!document.body) return;
    watcher.disconnect();
    if (!choice()) show();
  }).observe(document.documentElement, { childList: true });
})();
