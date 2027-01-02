// The prices in the app and on the sign-in page: the euro, and for somebody outside the euro
// countries "about" how much that is. The amounts are the ones of the homepage, the country
// comes from the time zone of the device, as on the pages with lessons. sync-plays.mjs
// writes this between the marks "prices" of the two files.
import fs from 'node:fs';
import path from 'node:path';
import { COUNTRIES } from './visitor-price.mjs';

export const WITH_PRICES = ['courtdraw-app.html', 'login.html'];
// The prices in euro, and the script that says them to a visitor: priceOf('proYearly'). The
// lessons take it from here too (lesson-pages.mjs).
export function priceTable(root) {
  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const all = Object.fromEntries([...home.matchAll(/^\s*(\w{3}): \{ symbol: '([^']+)', proMonthly: (\d+), proYearly: (\d+), club: (\d+) \}/gm)].map(([, c, s, m, y, club]) => [c, { proMonthly: s + m, proYearly: s + y, club: s + club }]));
  const currency = Object.fromEntries([...(home.match(/const COUNTRY_TO_CURRENCY = \{([\s\S]*?)\};/)?.[1] || '').matchAll(/(\w\w): '(\w{3})'/g)].map(([, land, c]) => [land, c]));
  const lands = Object.entries(currency); if (!all.EUR || !lands.length || lands.some(([, c]) => !all[c])) throw new Error('app-prices: the prices of the homepage are not as they were');
  return { euro: all.EUR, script: `const priceOf = (() => {
  const euro = ${JSON.stringify(all.EUR)}, about = ${JSON.stringify(Object.fromEntries(lands.map(([land, c]) => [land, all[c]])))};
  let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* euro */ }
  const country = ${COUNTRIES}.find(c => c[1].test(zone));
  return plan => euro[plan] + (country ? \` (about \${about[country[0]][plan]})\` : '');
})();
` };
}
export function pricesIn(root, text) {
  const [found] = text.match(/( *)\/\/ prices: [^\n]*\n([\s\S]*?)( *)\/\/ \/prices\n/) || []; if (!found) throw new Error('app-prices: no place for the prices');
  const block = `// prices: made by scripts/sync-plays.mjs from the homepage (scripts/app-prices.mjs)
${priceTable(root).script}// /prices
`;
  const indent = found.match(/^ */)[0];
  return text.replace(found, () => block.replace(/^(?=.)/gm, indent));
}
