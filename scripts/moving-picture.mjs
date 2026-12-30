// The play that moves at the top of a page: on the homepage and on the pages our
// ads lead to. The drawings, the movements and the sentences are the ones of the
// page of the play; src/play-motion.js moves them, once the page is there.
import { boards, movesOf } from './play-pages.mjs';
import { createRequire } from 'node:module';
const { PLAY_PAGES } = createRequire(import.meta.url)('./play-pages-data.js');

// The names inside a drawing are its own on the whole page.
export const own = (svg, name) => svg.replace(/(\bid="|url\(#)/g, `$1${name}-`);

// `words`: the same steps in other words, for readers who do not know the names of
// the positions. `attributes`: what the page adds to the drawings.
export function movingPicture(plays, id, esc, words) {
  const play = plays.find(p => p.id === id), page = PLAY_PAGES.find(p => p.id === id), moves = movesOf(page, play);
  const [flat, upright] = boards(page, play, moves).split(/\n\s*(?=<svg class="upright")/), box = svg => svg.match(/viewBox="([^"]*)"/)[1];
  const says = page.beats.map(b => b.steps.map(s => s.say)); let no = 0, n = 0;
  if (words && words.length !== says.flat().length) throw new Error(`${id}: ${says.flat().length} steps, ${words.length} sentences`);
  const said = says.map(s => s.map(t => (words ? words[n++] : t)));
  const svg = (from, name, attributes, viewBox = box(from)) => own(`<svg ${attributes} data-moves="" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${from.replace(/^<svg[^>]*>/, '').replace(/<title>[\s\S]*?<\/title>/, '')}`, name).replace(/\n\s*/g, '');
  return {
    flat: (...a) => svg(flat, ...a), upright: (...a) => svg(upright, ...a),
    says: `<div class="hero-say">${said.map(s => `<p>${s.map(t => `<b>${++no}</b> ${esc(t)}`).join(' ')}</p>`).join('')}</div>`,
    again: '<button type="button" id="hero-again">▶ Play again</button>',
    // How long a sentence stays, as in the window of the app.
    data: `<script type="application/json" id="hero-moves">${JSON.stringify({ play: id, ...moves, read: said.map(s => 900 + s.join(' ').length * 42) })}</script>`,
  };
}

export const MOVING_SCRIPT = `<script>
// The play at the top runs once, when the page is there and somebody can see it.
addEventListener('load', function () {
  var picture = document.querySelector('.picture'), again = document.getElementById('hero-again'), says = [].slice.call(document.querySelectorAll('.hero-say p')), moves = JSON.parse(document.getElementById('hero-moves').textContent), s = document.createElement('script');
  s.src = '/src/play-motion.js';
  s.onload = function () {
    var motion = playMotion({ moves: moves, read: moves.read, svgs: [].slice.call(picture.querySelectorAll('[data-moves]')), show: function (now) {
      says.forEach(function (p, i) { p.classList.toggle('now', i === now.at); });
      again.classList.toggle('on', now.over && !now.playing);
    } });
    picture.classList.add('ready');
    again.onclick = function () { again.textContent = '▶ Play again'; gtag('event', 'play_again', { play_id: moves.play }); motion.play(); };
    if (motion.still || !window.IntersectionObserver) { again.textContent = '▶ Play'; again.classList.add('on'); return; }
    // It rests while it is out of sight.
    new IntersectionObserver(function (seen) {
      var inView = seen[seen.length - 1].isIntersecting;
      if (inView && !motion.playing() && !motion.over()) motion.play(); else if (!inView && motion.playing()) motion.stop();
    }, { threshold: 0.5 }).observe(picture);
  };
  document.head.appendChild(s);
});
</script>`;

// The same place for every sentence: the longest gives the height, nothing jumps.
export const MOVING_STYLE = `    .picture [data-ball], .picture:not(.ready) .hero-say, #hero-again { visibility: hidden; }
    .picture.ready [data-ball] { visibility: visible; }
    .hero-say { display: grid; max-width: 330px; margin: 14px auto 0; color: #e2e8f0; font-size: 0.95rem; line-height: 1.4; }
    .hero-say p { grid-area: 1 / 1; visibility: hidden; text-wrap: balance; }
    .hero-say p.now { visibility: visible; }
    .hero-say b { display: inline-block; min-width: 20px; padding: 0 5px; border-radius: 10px; background: #1e3a8a; color: #fff; font-size: 0.8em; line-height: 20px; text-align: center; }
    #hero-again { min-height: 44px; padding: 0 16px; background: none; border: 0; color: #93c5fd; font: inherit; font-size: 0.9rem; font-weight: 700; cursor: pointer; }
    #hero-again.on { visibility: visible; }
`;
