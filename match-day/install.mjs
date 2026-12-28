// Match Day on the home screen: what the page, the app and the page /install of
// the app have in common. The app has an address of its own, because inside the
// one of CourtDraw a phone with CourtDraw installed never offers it.
export const APP = 'https://matchday.courtdraw.app';
const NO_OFFER = 'courtdraw_match_day_no_install', INSTALLED = 'courtdraw_match_day_installed';

export function deviceOf({ userAgent: ua = '', platform = '', maxTouchPoints = 0 }) {
  const small = /iphone|ipod/i.test(ua), ipad = !small && (/ipad/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1)), apple = small || ipad;
  // The browser inside another app cannot install anything.
  const inside = /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|LinkedInApp|Pinterest|\bLine\/|GSA\/|; wv\)/i.test(ua);
  return { apple, ipad, inside, browser: /CriOS/.test(ua) ? 'chrome' : /FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo/.test(ua) ? 'other' : 'safari' };
}
// What to tap: [picture, words, where it is].
export function stepsFor({ apple, ipad, inside, browser }) {
  const add = [['add', 'Tap Add to Home Screen', 'Not in sight? Scroll down, or tap View More.'], ['done', 'Tap Add', 'If you see “Open as Web App”, leave it on.']];
  const menu = [['dots', 'Open the menu of your browser', 'The three dots.'], ['add', 'Tap Install app or Add to Home screen', 'Then confirm.']];
  if (inside) return [['dots', `Open this page in ${apple ? 'Safari' : 'Chrome'} first`, `You are inside another app. Tap its menu, then Open in ${apple ? 'Safari' : 'Chrome'} or Open in browser.`], ...(apple ? [['share', 'Then tap Share', 'And follow the steps that you see there.']] : [['add', 'Then tap Install', 'You find the button on this page.']])];
  if (!apple) return menu;
  if (browser === 'chrome') return [['share', 'Tap Share', 'In the address bar of Chrome.'], ...add];
  if (browser === 'other') return [['share', 'Tap Share', 'In the address bar or the menu of your browser.'], ...add];
  return [['share', 'Tap Share', ipad ? 'At the top right of Safari.' : 'Not in sight? Tap the menu button next to the address, or the three dots, then Share.'], ...add];
}

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isHandheld = () => matchMedia('(pointer: coarse)').matches;
const flag = (key, on) => { try { if (on === undefined) return localStorage.getItem(key) === '1'; if (on) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch { /* storage blocked */ } return false; };
export const offerIsClosed = () => flag(NO_OFFER), closeOffer = () => flag(NO_OFFER, true), isOnThisPhone = () => flag(INSTALLED);

// Counted like the installs of CourtDraw, only after "Accept", with the name of the app.
export function countInstall(what, more = {}) { if (window.cookieChoice?.() === 'yes') gtag('event', what, { event_category: 'install', app: 'match_day', ...more }); }

// The button of Android. ready(true) when the browser can install the app;
// installed() once it is.
let installer = null;
export function watchInstall(ready, installed) {
  let told = false;
  const done = () => { if (told) return; told = true; flag(INSTALLED, true); countInstall('app_install', { platform: 'android' }); installed(); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = { event: e, done }; flag(INSTALLED, false); ready(true); });
  addEventListener('appinstalled', done);
}
export const canInstall = () => !!installer;
// true when somebody said yes. The browser lets us ask once for each event.
export async function askToInstall() {
  const { event, done } = installer; installer = null;
  event.prompt();
  const yes = (await event.userChoice).outcome === 'accepted';
  if (yes) done();
  return yes;
}
