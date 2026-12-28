// The page /install of the app, in a browser: a real button where the browser has one, and
// pictures and words everywhere else. The first script of the page has already
// looked at the address: see scripts/match-day-page.mjs.
import { askToInstall, deviceOf, isHandheld, isOnThisPhone, stepsFor, watchInstall } from '../install.mjs';

const $ = id => document.getElementById(id);
const PICTURES = {
  share: '<path d="M12 15V3.5M8 7l4-3.8L16 7M8.5 10.5H6V21h12V10.5h-2.5"/>',
  add: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
  dots: '<g fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/></g>',
  done: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
const device = deviceOf(navigator);
function showSteps() {
  $('steps').replaceChildren(...stepsFor(device).map(([picture, words, where]) => {
    const li = document.createElement('li'), text = document.createElement('div'), strong = document.createElement('strong'), more = document.createElement('span');
    li.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PICTURES[picture]}</svg>`;
    strong.textContent = words; more.textContent = where; text.append(strong, ' ', more); li.append(text);
    return li;
  }));
}
// One thing at a time: 'button', 'steps', 'done' or 'elsewhere' (a computer).
function showOnly(what) { for (const id of ['button', 'steps', 'done', 'elsewhere']) $(id).hidden = id !== what; }

$('along').textContent = window.hasTeam
  ? 'Your line-up comes along as a copy. The app asks once if you want to keep it. What you change later in the browser stays in the browser.'
  : 'The app starts empty. What you make in the browser stays in the browser.';
showSteps();
showOnly(!isHandheld() ? 'elsewhere' : isOnThisPhone() ? 'done' : 'steps');
$('along').hidden = $('steps').hidden;
if (!device.apple && isHandheld()) watchInstall(() => { showOnly('button'); $('along').hidden = false; }, () => { showOnly('done'); $('along').hidden = true; });
$('button').addEventListener('click', async () => { if (!await askToInstall()) showOnly('steps'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
