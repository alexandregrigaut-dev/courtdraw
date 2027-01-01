// The five pages for coaches who look for a planner, and the guide "How to Plan a Training
// Session". The words are in planner-pages-data.js, the trainings in
// src/example-trainings.json, where the app takes them from too. Head, menu, styles and
// footer come from the basketball page, those of the guide from the guide itself.
//
// Written by: node scripts/sync-plays.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { movingDevice } from './ad-pages.mjs';
import { movingPicture, MOVING_SCRIPT, MOVING_STYLE } from './moving-picture.mjs';
import { heading } from './play-pages.mjs';

const require = createRequire(import.meta.url), { EARLY, PAGES, ORDER, GUIDE, UPDATED } = require('./planner-pages-data.js'), { pageOf, FREE_MOVES } = require('./play-pages-data.js');
const SITE = 'https://courtdraw.app', WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const nameOf = key => PAGES.find(p => p.key === key);
const fileOf = address => `${address.slice(1)}index.html`;

const STYLE = `    /* the pages about planning: scripts/planner-pages.mjs */
    .pp { padding: 48px 0; }
    .pp .container { max-width: 900px; }
    .pp h2 { margin-bottom: 14px; font-size: clamp(1.4rem, 3vw, 2rem); font-weight: 800; letter-spacing: -0.03em; line-height: 1.2; }
    .pp p, .pp li { color: #cbd5e1; line-height: 1.65; }
    .pp p { max-width: 68ch; margin-bottom: 14px; }
    .pp p a:not(.btn), .pp td a { color: #93c5fd; text-decoration: underline; text-underline-offset: 3px; }
    .pp p strong, .pp li strong { color: var(--text); }
    .pp .go { margin: 22px 0 0; }
    .pp .btn-primary, .sp-cta .btn-primary { min-height: 52px; padding: 13px 28px; }
    .pp-facts { list-style: none; display: grid; gap: 12px; margin: 0 0 14px; padding: 0; }
    .pp-facts li { max-width: 68ch; padding-left: 16px; border-left: 3px solid #2563eb; }
    .pp-steps { display: grid; gap: 14px; margin: 0 0 18px; padding: 0; list-style: none; counter-reset: step; }
    .pp-steps li { display: grid; grid-template-columns: 34px 1fr; gap: 12px; align-items: start; counter-increment: step; }
    .pp-steps li::before { content: counter(step); width: 34px; height: 34px; border-radius: 50%; background: #1e3a8a; color: #fff; font-weight: 800; line-height: 34px; text-align: center; }
    .pp-steps span { padding-top: 4px; }
    .pp table { width: 100%; margin: 18px 0; border-collapse: collapse; text-align: left; }
    .pp th { padding: 8px 12px; color: #93c5fd; font-size: 0.85rem; font-weight: 700; }
    .pp td { padding: 12px; border-top: 1px solid var(--border2); color: #cbd5e1; font-size: 0.95rem; line-height: 1.5; vertical-align: top; }
    .pp td:first-child, .pp .part { color: var(--text); font-weight: 700; }
    .pp .num { width: 1%; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .pp-numbers td:not(:first-child), .pp-numbers th:not(:first-child) { text-align: center; }
    .pp-plan th:first-child { min-width: 92px; } .pp-plan .part { width: 42%; } .pp-plan .part > span { display: flex; align-items: center; gap: 14px; }
    .pp-plan img { flex: none; width: 120px; height: 72px; border-radius: 8px; background: #122440; object-fit: cover; }
    .moves { display: inline-block; margin: 2px 0; padding: 1px 8px; border-radius: 9px; background: #14532d; color: #dcfce7; font-size: 0.75rem; font-weight: 700; line-height: 1.5; white-space: nowrap; }
    .pp-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 18px; }
    .pp-names { display: flex; flex-wrap: wrap; gap: 4px 22px; } .pp-names a { padding: 11px 0; }
    .says .under-play { flex-direction: column; justify-content: center; }   /* in the middle under the picture, as on the pages of the sports */
    .pp-others { padding: 28px 0; } .pp.pp-others .container { max-width: 1160px; }
    .breadcrumb .bc-list { flex-wrap: wrap; } .bc-list li { white-space: nowrap; }
    .pp-others .pp-names { justify-content: center; max-width: none; margin: 0; }
    @media (max-width: 680px) {   /* every row is a card */
      .pp { padding: 36px 0; }
      .pp-cards, .pp-cards tbody, .pp-cards tr { display: block; } .pp-cards thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      .pp-cards tr { margin-bottom: 10px; padding: 12px 14px; background: var(--bg3); border: 1px solid var(--border2); border-radius: 12px; }
      .pp-cards td, .pp-cards td.num { display: block; width: auto; padding: 0; border: 0; white-space: normal; }
      .pp-cards td + td { margin-top: 6px; } .pp-cards td:empty { display: none; }
      .pp-cards:not(.pp-plan) td[data-of]:not(:first-child)::before { content: attr(data-of) ": "; color: #93c5fd; font-weight: 700; }
      .pp-cards:not(.pp-plan) td[data-of="Step"]::before { content: "Step "; color: inherit; }
      .pp-plan tr { display: grid; grid-template-columns: auto 1fr; gap: 0 6px; }
      .pp-plan td, .pp-plan td.num { margin: 0; } .pp-plan .num { color: #93c5fd; font-size: 0.85rem; font-weight: 700; }
      .pp-plan .at::before { content: "From minute "; } .pp-plan .at::after { content: " ·"; } .pp-plan .min::after { content: " min"; }
      .pp-plan .part, .pp-plan .do { grid-column: 1 / 3; width: auto; } .pp-plan .part { margin-top: 4px; } .pp-plan .do { margin-top: 6px; }
      .pp-plan img { width: 90px; height: 54px; } .pp-plan .moves { margin-left: 0; }
      .pp-numbers td, .pp-numbers th { padding: 10px 4px; font-size: 0.85rem; }
    }
    @media (max-width: 359px) { .pp-numbers th { font-size: 0.75rem; } .pp-numbers td:first-child { padding-left: 0; } }
    /* end of the pages about planning */
`;

export function plannerPages(root, basketball, { esc }) {
  const load = createRequire(path.join(root, 'x.js')), plays = load('./tactics-library.js'), trainings = JSON.parse(fs.readFileSync(path.join(root, 'src/example-trainings.json'), 'utf8'));
  const put = (text, re, to) => { if (!re.test(text)) throw new Error(`planner-pages: ${re} is not there`); return text.replace(re, typeof to === 'function' ? to : () => to); };
  const play = id => { const p = plays.find(x => x.id === id); if (!p) throw new Error(`planner-pages: no play ${id}`); return p; };
  const many = sport => plays.filter(p => p.sport === sport).length, sports = new Set(plays.map(p => p.sport)).size;
  const each = new Set([...new Set(plays.map(p => p.sport))].map(s => plays.filter(p => p.sport === s && FREE_MOVES.includes(p.id)).length)), [free] = each;
  if (each.size !== 1 || !free) throw new Error('planner-pages: not the same number of free moving plays in every sport');
  // The numbers of the library, as a figure or as a word.
  const fill = (text, page) => text.replace(/\{sports\}/g, sports).replace(/\{free\}/g, WORDS[free] || free).replace(/\{n(!?)\}/g, (_, word) => (word && WORDS[many(page.sport)]) || many(page.sport));
  const link = id => `<a href="${pageOf(id)}">${heading(play(id).name)}</a>`;
  const words = (text, page) => fill(String(text), page).replace(/&(?!\w+;)/g, '&amp;').replace(/\[\[(\w+)\]\]/g, (_, id) => link(id));
  const p = (list = [], page) => list.map(t => `    <p>${words(t, page)}</p>\n`).join('');
  const count = (page, button) => ` onclick="gtag('event', 'planner_page_open', { page: '${page}', button: '${button}' })"`;
  const button = (key, what, to, text) => `<a href="${to}" class="btn btn-primary btn-lg"${count(key, what)}>${esc(text)}</a>`;

  // With roles: as cards on a phone the parts of a table are no table to a screen reader otherwise.
  const table = (rows, page, kind = 'pp-cards') => { const [head, ...body] = rows; return `    <table class="${kind}" role="table">
      <thead role="rowgroup"><tr role="row">${head.map(h => `<th role="columnheader" scope="col">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody role="rowgroup">
${body.map(r => `        <tr role="row">${r.map((c, i) => `<td role="cell" data-of="${esc(head[i])}">${words(c, page)}</td>`).join('')}</tr>`).join('\n')}
      </tbody>
    </table>
`; };
  const plan = (t, page, last = 'What to do') => { let at = 0; return `    <table class="pp-cards pp-plan" role="table">
      <thead role="rowgroup"><tr role="row">${['Starts at minute', 'Minutes', 'Part', last].map(h => `<th role="columnheader" scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody role="rowgroup">
${t.plays.map(b => { const from = at; at += b.duration; const id = b.libraryId;
    return `        <tr role="row"><td role="cell" class="num at">${from}</td><td role="cell" class="num min">${b.duration}</td><td role="cell" class="part"><span>${id ? `<img src="/assets/plays/cards/${id}.svg" width="120" height="72" alt="" loading="lazy"><span>${link(id)}${FREE_MOVES.includes(id) ? ' <span class="moves">Moves free</span>' : ''}</span>` : `<span>${heading(b.name)}</span>`}</span></td><td role="cell" class="do">${b.note ? heading(b.note) : ''}</td></tr>`; }).join('\n')}
      </tbody>
    </table>
    <p>${EARLY}</p>
`; };
  const facts = list => `    <ul class="pp-facts">\n${list.map(([a, b]) => `      <li><strong>${heading(a)}</strong> ${esc(b)}</li>`).join('\n')}\n    </ul>\n`;
  const steps = (list, page) => `    <ol class="pp-steps">\n${list.map(t => `      <li><span>${words(t, page)}</span></li>`).join('\n')}\n    </ol>\n`;
  const names = without => `    <p class="pp-names">${ORDER.filter(k => k !== without).map(k => `<a href="${nameOf(k).address}">${esc(nameOf(k).name)}</a>`).join('')}</p>\n`;
  const section = (h2, inside, id) => `<section class="sp-section pp"${id ? ` id="${id}"` : ''}>\n  <div class="container">\n    <h2>${heading(h2)}</h2>\n${inside}  </div>\n</section>\n`;
  const faqOf = list => `<section class="sp-section sp-faq">
  <div class="container">
    <div class="section-header">
      <h2>Questions</h2>
    </div>
    <div class="faq-list">
${list.map(([q, a]) => `      <div class="faq-item">\n        <h3>${heading(q)}</h3>\n        <p>${heading(a)}</p>\n      </div>`).join('\n')}
    </div>
  </div>
</section>
`;
  const device = (id, more) => movingDevice(movingPicture(plays, id, esc), { alt: esc(`${play(id).name}, drawn in CourtDraw. ${play(id).description}`), more }) + '\n    </div>';
  const openOf = name => `/app?training=${name}`;

  // What a page says about itself: title, description, address, the way to it, questions.
  const head = (page, { title, description, address, crumbs, faq, app }) => {
    let h = put(page, /<title>[^<]*</, `<title>${esc(title)}<`);
    for (const [name, value] of [['name="description', description], ['og:title', title], ['twitter:title', title], ['og:description', description], ['twitter:description', description], ['og:url', SITE + address]])
      h = put(h, new RegExp(`(${name}" content=")[^"]*`), (_, a) => a + esc(value));
    h = put(h, /(rel="canonical" href=")[^"]*/, (_, a) => a + SITE + address);
    h = put(h, /(ld\+json">)[\s\S]*?(<\/script>)/, (_, a, z) => a + JSON.stringify({ '@context': 'https://schema.org', '@graph': [
      ...(app ? [{ '@type': 'WebApplication', name: `CourtDraw — ${app}`, applicationCategory: 'SportsApplication', operatingSystem: 'Web', url: SITE + address, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, description }] : []),
      { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + at })) },
      { '@type': 'FAQPage', mainEntity: faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }] }, null, 2).replace(/</g, '\\u003c') + z);
    return put(h, /(<ol class="bc-list">)[\s\S]*?(\n *<\/ol>)/, (_, a, z) => a + crumbs.map(([name, at], i) => `\n        <li>${i < crumbs.length - 1 ? `<a href="${at}">${esc(name)}</a>` : esc(name)}</li>`).join('') + z);
  };

  const page = g => {
    const builder = `/app?${g.court ? `court=${g.court}&amp;` : ''}sessions=1`, faq = g.faq.map(([q, a]) => [q, fill(a, g)]), t = trainings[g.training];
    const part = o => section(o.h2, p(o.text, g) + (o.steps ? steps(o.steps, g) : '') + (o.facts ? facts(o.facts) : '') + (o.numbers ? table(o.numbers, g, 'pp-numbers') : '') + (o.table ? table(o.minutes ? o.table.map((r, i) => (i ? r.map((c, k) => (k ? `${c}\u00a0min` : c)) : r)) : o.table, g) : '') + (o.planners ? names(g.key) : '') + p(o.after, g), o.id);
    const gives = (x, i) => `      <div class="box"><h3>${esc((g.givesWords || ['Free', 'Pro'])[i])}</h3>${Array.isArray(x) ? `<ul>${x.map(l => `<li>${words(l, g)}</li>`).join('')}</ul>` : `<p>${words(x, g)}</p>`}</div>`;
    const main = `<main>
<section class="sp-hero ad-hero">
  <div class="container">
    <div>
      <h1>${esc(g.h1)}</h1>
      <p class="line">${words(g.line, g)}</p>
      ${button(g.key, 'plan', builder, g.plan)}
      <p class="under" style="margin-top:12px;">${esc(g.free)}</p>
    </div>
    ${device(g.play, g.plays)}
  </div>
</section>

${(g.before || []).map(part).join('\n')}
${section(g.example[0], p([g.example[1]], g) + plan(t, g) + `    <p class="go">${button(g.key, 'example', openOf(g.training), g.open)}</p>\n`, 'example')}
${g.own.map(part).join('\n')}
${section('Free and Pro', `    <div class="pp-two">\n${g.gives.map(gives).join('\n')}\n    </div>\n`)}
${faqOf(faq)}
<section class="sp-cta" style="background:var(--bg2);border-top:1px solid var(--border);border-bottom:1px solid var(--border);">
  <div class="container">
    <h2>${esc(g.h1)}</h2>
    <p>${esc(g.free)}</p>
    ${button(g.key, 'plan_below', builder, g.plan)}
  </div>
</section>
${g.key === 'main' ? '' : `\n<section class="pp pp-others">\n  <div class="container">\n${names(g.key)}  </div>\n</section>\n`}
</main>`;
    let h = put(basketball, /<main>[\s\S]*<\/main>/, main);
    h = head(h, { title: g.title, description: fill(g.description, g), address: g.address, faq, app: g.name, crumbs: [['Home', '/'], ...(g.key === 'main' ? [] : [['Training planner', nameOf('main').address]]), [g.short || g.name, g.address]] });
    h = put(h, /href="\/app\?court=basketball_half" class="btn btn-primary" style/, `href="${builder}" class="btn btn-primary" style`);
    return [fileOf(g.address), put(h, /( *<\/style>)/, (_, a) => STYLE + a)];
  };

  const guide = () => {
    const g = GUIDE, file = fileOf(g.address), t = trainings[g.training];
    const step = ([h2, ...rest]) => `      <h2>${h2}</h2>\n${rest.map(x => (Array.isArray(x) ? `      <ul>${x.map(l => `<li>${l}</li>`).join('')}</ul>` : /^“After/.test(x) ? `      <p class="pp-say">${x}</p>` : `      <p>${x}</p>`)).join('\n')}`;
    const main = `<main>
<section class="sp-hero">
  <div class="container">
    <div class="sp-hero-badge">
      <span class="badge"><span class="badge-dot"></span>${g.badge}</span>
    </div>
    <h1>${g.h1}</h1>
    <div class="sp-hero-sub">
${g.top.map(x => `      <p>${x}</p>`).join('\n')}
    </div>
    <div class="sp-hero-actions" style="margin-top:28px;">
      ${button('guide', 'planner', nameOf('main').address, g.plan)}
    </div>
    <p class="sp-hero-fine"><a href="#example" class="pp-see">${g.see}</a></p>
  </div>
</section>

<section class="sp-section sp-content">
  <div class="container">
    <div class="sp-body">
${g.steps.map(step).join('\n\n')}
    </div>
  </div>
</section>

${section(g.example, `    <div class="pp-beside">\n    <div>\n${p(g.before)}    </div>\n    ${device(g.play, g.plays)}\n    </div>\n` + table(g.draft) + p(g.between) + plan(t, g, 'Note') + p(g.after) + `    <p class="go">${button('guide', 'example', openOf(g.training), g.open)}</p>\n`, 'example')}
${section(g.card[0], steps(g.card.slice(1)))}
${section(g.tool[0], p(g.tool.slice(1), {}) + `    <p class="go">${button('guide', 'planner_below', nameOf('main').address, g.plan)}</p>\n`)}
${faqOf(g.faq)}
<section class="sp-section sp-related" style="padding:56px 0;">
  <div class="container">
    <div class="section-header" style="margin-bottom:28px;">
      <h2 style="font-size:1.4rem;">Related</h2>
    </div>
    <div class="related-grid">
${g.related.map(([at, name]) => `      <a href="${at}" class="related-link">${esc(name)}</a>`).join('\n')}
    </div>
  </div>
</section>

</main>`;
    let h = put(fs.readFileSync(path.join(root, file), 'utf8'), /<main>[\s\S]*<\/main>/, main);
    h = head(h, { title: g.title, description: g.description, address: g.address, faq: g.faq, crumbs: [['Home', '/'], ['Guides', '/guides/'], [g.h1, g.address]] });
    const DEVICE = put(basketball, /[\s\S]*?( {4}\.device \{[\s\S]*?\.device \.upright \{[^\n]*\n)[\s\S]*/, (_, a) => a);
    h = h.replace(/ {4}\/\* the pages about planning[\s\S]*?\/\* end of the pages about planning \*\/\n/, '').replace(/\n*<!-- moving -->[\s\S]*?<!-- \/moving -->\n*/, '\n\n');
    h = put(h, /( *<\/style>)/, (_, a) => STYLE.replace(/(?= {4}\/\* end of the pages)/, `${DEVICE}    .says .under-play { display: flex; align-items: center; } .says { max-width: 330px; margin: 0 auto; } .says .under-play a { padding: 12px 0; color: #93c5fd; font-size: 0.9rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
    @media (min-width: 681px) { .device .upright { display: none; } .device .wide { display: block; width: 100%; height: auto; } }
    .pp-beside { display: grid; gap: 12px 36px; align-items: center; margin-bottom: 24px; } @media (min-width: 800px) { .pp-beside { grid-template-columns: 1fr 1.1fr; } } .pp-say { padding: 14px 18px; border-left: 3px solid #2563eb; background: var(--bg2); font-weight: 700; } .sp-body .pp-say { color: var(--text); }
    .sp-hero-sub a, .sp-body p a { color: #93c5fd; text-decoration: underline; text-underline-offset: 3px; } .sp-hero-sub p + p { margin-top: 12px; } .pp-see { display: inline-block; padding: 12px; color: #93c5fd; font-size: 0.95rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
${MOVING_STYLE}`) + a);
    return [file, put(h, /\n*<\/body>/, `\n\n<!-- moving -->\n${MOVING_SCRIPT}\n<!-- /moving -->\n\n</body>`)];
  };
  return [...PAGES.map(page), guide()];
}
// The map of the site, with the five pages in it.
export const plannersInMap = map => map.replace(/\n {2}<!-- planners:[\s\S]*?<!-- \/planners -->/, '').replace(/\n<\/urlset>/, `\n  <!-- planners: scripts/planner-pages.mjs -->${ORDER.map(k => `\n  <url>\n    <loc>${SITE}${nameOf(k).address}</loc>\n    <lastmod>${UPDATED}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.9</priority>\n  </url>`).join('')}\n  <!-- /planners -->\n</urlset>`);
export const PLANNERS = PAGES.map(({ key, address, name, sport }) => ({ key, address, name, sport }));
