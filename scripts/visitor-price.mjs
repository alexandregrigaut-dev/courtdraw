// The prices as the visitor sees them, for pages that are not the homepage. The amounts are
// read from the homepage, and the currency comes from the time zone of the device: nothing is
// asked from another site. Used by pe-page.mjs and lesson-pages.mjs.
import fs from 'node:fs';
import path from 'node:path';

// Runs in the page: [country, its time zones]. A zone that is not here sees euro.
export const COUNTRIES = `[
      ['GB', /^(GB|Europe\\/(London|Belfast|Jersey|Guernsey|Isle_of_Man))$/],
      ['US', /^(US\\/.+|America\\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Nome|Yakutat|Metlakatla|Adak|Menominee|Louisville|Indianapolis|(Indiana|Kentucky|North_Dakota)\\/.+)|Pacific\\/Honolulu)$/],
      ['CA', /^(Canada\\/.+|America\\/(Toronto|Montreal|Vancouver|Edmonton|Calgary|Winnipeg|Regina|Halifax|Moncton|St_Johns|Whitehorse|Yellowknife|Iqaluit|Thunder_Bay|Glace_Bay|Goose_Bay))$/],
      ['AU', /^Australia\\//], ['NZ', /^(NZ|Pacific\\/(Auckland|Chatham))$/]]`;

// One sentence about Pro for each country, in the words of the price block.
export function proPrices(root) {
  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), get = (re, what) => { const m = home.match(re); if (!m) throw new Error(`visitor-price: ${what} is not on the homepage`); return m[1]; };
  const amounts = Object.fromEntries([...get(/const PRICING = \{([\s\S]*?)\n\s*\};/, 'the amounts').matchAll(/(\w{3}): \{ symbol: '([^']+)', proMonthly: (\d+), proYearly: (\d+)/g)].map(([, c, ...of]) => [c, of]));
  const currency = Object.fromEntries([...get(/const COUNTRY_TO_CURRENCY = \{([\s\S]*?)\};/, 'the list of countries').matchAll(/(\w\w): '(\w{3})'/g)].map(([, land, c]) => [land, c]));
  if (!amounts.EUR || !home.includes('Pro: 7 days free, then')) throw new Error('visitor-price: the price block of the homepage is not as it was');
  const line = c => { const [symbol, month, year] = amounts[c], about = c === 'EUR' ? '' : 'about '; return `Pro: 7 days free, then ${about}${symbol}${month} a month or ${about}${symbol}${year} a year.`; };
  return { euro: line('EUR'), of: Object.fromEntries(Object.entries(currency).map(([land, c]) => [land, line(c)])) };
}
