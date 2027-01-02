// The country of a visitor, for the currency of a price: it comes from the time zone of the
// device, nothing is asked from another site. Used by app-prices.mjs and pe-page.mjs.

// Runs in the page: [country, its time zones]. A zone that is not here sees euro.
export const COUNTRIES = `[
      ['GB', /^(GB|Europe\\/(London|Belfast|Jersey|Guernsey|Isle_of_Man))$/],
      ['US', /^(US\\/.+|America\\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Nome|Yakutat|Metlakatla|Adak|Menominee|Louisville|Indianapolis|(Indiana|Kentucky|North_Dakota)\\/.+)|Pacific\\/Honolulu)$/],
      ['CA', /^(Canada\\/.+|America\\/(Toronto|Montreal|Vancouver|Edmonton|Calgary|Winnipeg|Regina|Halifax|Moncton|St_Johns|Whitehorse|Yellowknife|Iqaluit|Thunder_Bay|Glace_Bay|Goose_Bay))$/],
      ['AU', /^Australia\\//], ['NZ', /^(NZ|Pacific\\/(Auckland|Chatham))$/]]`;
