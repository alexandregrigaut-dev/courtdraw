// How many courts and sports the site may promise: counted from COURTS in
// courtdraw-app.html. Two versions of one sport (singles and doubles, full and
// half) are two courts and one sport. 5-a-side (futsal_mini) is a sport of its own,
// with its own page and plays. The Whiteboard is neither.
//
// The page generators write the numbers from here; tests/words.mjs fails while
// a page says another number.

'use strict';
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, '..', 'courtdraw-app.html'), 'utf8');
const from = app.indexOf('const COURTS = [');
const ids = [...app.slice(from, app.indexOf('\n];', from)).matchAll(/^\s*\{?\s*id:\s*'(\w+)'/gm)].map(m => m[1]).filter(id => id !== 'whiteboard');

const COURTS = ids.length;
const SPORTS = new Set(ids.map(id => id.replace(/_(singles|doubles|full|half)$/, ''))).size;
const fill = text => text.replace(/%%SPORTS%%/g, SPORTS).replace(/%%COURTS%%/g, COURTS);

module.exports = { COURTS, SPORTS, fill };
if (require.main === module) console.log(JSON.stringify({ COURTS, SPORTS }));
