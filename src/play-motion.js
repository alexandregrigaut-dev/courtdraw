// Moves a play, one beat after another. The pages /plays/<sport>/<play>/ use it,
// and the window of the app that shows the same play. What moves stands in the
// page (#pl-moves), written there by scripts/play-pages.mjs. Without this script
// the page shows the whole play as a picture.
//
// playMotion({ moves, svgs, show, read }): `show` hears of every change; `read`
// is how long each beat stays at least, one after another (without it a beat may
// begin while the one before it still runs).
window.playMotion = function (o) {
  var moves = o.moves, beats = moves.beats, last = beats.length - 1, beside = moves.beside, GAP = 350, parts = [];
  var still = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // `from`: the beats before it are done. `starts`: when the others begin.
  var from = 0, starts = [], t = 0, one = false, running = false, begun = false, frame = 0, before = 0;
  function plan(k, now) {
    from = k; t = now; starts = [];
    for (var i = k; i <= last; i++) starts[i] = i === k ? 0 : o.read ? starts[i - 1] + Math.max(beats[i - 1].ms + GAP, o.read[i - 1]) : beats[i].soon ? Math.max(t, starts[i - 1] + beats[i - 1].ms * 0.35) : starts[i - 1] + beats[i - 1].ms + GAP;
  }
  function done(i) {
    if (!begun) return 0;
    if (i < from) return 1;
    if (one && i > from) return 0;
    return Math.min(1, Math.max(0, (t - starts[i]) / beats[i].ms));
  }
  var over = function () { return begun && done(last) === 1; };
  // The beat that runs, or the last one that has run; -1 before the first.
  function current() { var k = begun && one ? from : -1; if (begun && !one) for (var i = 0; i <= last; i++) if (done(i) > 0) k = i; return k; }
  var ease = function (x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(2 - 2 * x, 2) / 2; };
  function along(points, part) {
    var lengths = [], sum = 0, i;
    for (i = 1; i < points.length; i++) { lengths.push(Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])); sum += lengths[i - 1]; }
    var left = sum * part;
    for (i = 0; i < lengths.length; i++) {
      if (left <= lengths[i] || i === lengths.length - 1) { var q = lengths[i] ? Math.min(1, left / lengths[i]) : 1; return [points[i][0] + (points[i + 1][0] - points[i][0]) * q, points[i][1] + (points[i + 1][1] - points[i][1]) * q]; }
      left -= lengths[i];
    }
    return points[0];
  }
  function draw() {
    var shift = {}, ball = moves.ball, held = 1, line = {}, home = {};
    beats.forEach(function (b, i) {
      var q = done(i);
      b.run.forEach(function (r) { if (!home[r[0]]) home[r[0]] = r[1][0]; if (q > 0) { var p = along(r[1], ease(q)); shift[r[0]] = [p[0] - home[r[0]][0], p[1] - home[r[0]][1]]; } });
      if (b.ball && q > 0) { ball = along(b.ball, ease(q)); held = b.held[0] + (b.held[1] - b.held[0]) * q; }
      b.lines.forEach(function (a) { if (q > 0 && q < 1) line[a] = 1; else if (q === 1 && line[a] !== 1) line[a] = 0.45; });
      if (one && i === from && q === 1 || o.read && !one && i === current()) b.lines.forEach(function (a) { line[a] = 1; });
    });
    var finished = over() && !one;
    parts.forEach(function (p) {
      p.players.forEach(function (g) { var s = shift[g.getAttribute('data-t')] || [0, 0]; g.setAttribute('transform', 'translate(' + s[0].toFixed(1) + ' ' + s[1].toFixed(1) + ')'); });
      p.ball.setAttribute('transform', 'translate(' + (ball[0] + beside[0] * p.size * held).toFixed(1) + ' ' + (ball[1] + beside[1] * p.size * held).toFixed(1) + ')');
      p.lines.forEach(function (g, i) { g.style.opacity = begun && !finished ? line[i] || 0.2 : ''; });
    });
    o.show({ at: current(), runs: beats.map(function (b, i) { var q = done(i); return i === current() || q > 0 && q < 1; }), finished: finished, over: over(), playing: running && !one, one: one, ended: one && !running && done(from) === 1 });
  }
  function tick(now) {
    t += Math.min(60, now - before); before = now;
    if (one ? done(from) === 1 : over()) running = false;
    draw();
    if (running) frame = requestAnimationFrame(tick);
  }
  function go() { cancelAnimationFrame(frame); running = true; before = performance.now(); frame = requestAnimationFrame(tick); draw(); }
  function stop() { cancelAnimationFrame(frame); running = false; draw(); }
  function only(k) {
    cancelAnimationFrame(frame); begun = true; one = true; plan(k, 0);
    if (still) { t = beats[k].ms; stop(); } else go();
  }
  // The drawings that move: of the page both, of the window the one that is there.
  function use(svgs) {
    parts = svgs.map(function (s) { var all = function (q) { return [].slice.call(s.querySelectorAll(q)); }, ball = s.querySelector('[data-ball]'); return { players: all('[data-t]'), lines: all('[data-a]'), ball: ball, size: Number(ball.getAttribute('data-size')) || 1 }; });
    if (!still) parts.forEach(function (p) { p.lines.forEach(function (g) { g.style.transition = 'opacity .2s'; }); });
    draw();
  }
  use(o.svgs);
  return {
    still: still, use: use, stop: stop, over: over,
    begun: function () { return begun; },
    playing: function () { return running && !one; },
    // Goes on where it stands; from the start before the first beat and after the last.
    play: function () {
      if (!begun || over()) { begun = true; plan(0, 0); } else if (one) plan(done(from) === 1 ? from + 1 : from, done(from) === 1 ? 0 : t);
      one = false; go();
    },
    next: function () { only(over() ? 0 : current() + 1); },
    back: function () { only(Math.max(0, current() - 1)); }
  };
};

// The page of a play.
(function () {
  var board = document.querySelector('.pl-board'), data = document.getElementById('pl-moves'), bar = document.querySelector('.pl-bar');
  if (!board || !data || !bar || !window.requestAnimationFrame) return;
  var playButton = document.getElementById('pl-play'), stepButton = document.getElementById('pl-step'), says = [].slice.call(document.querySelectorAll('.pl-steps li')), waits = false, told = false;
  var motion = window.playMotion({ moves: JSON.parse(data.textContent), svgs: [].slice.call(board.querySelectorAll('.lying, .upright')), show: function (s) {
    says.forEach(function (li) { li.classList.toggle('now', !s.finished && s.runs[Number(li.getAttribute('data-b'))]); });
    playButton.textContent = s.playing ? 'Pause' : s.over ? 'Play again' : 'Play';
    if (!told && (s.playing || s.one) && window.gtag) { told = true; gtag('event', 'play_watched', { play_id: board.getAttribute('data-play'), access: 'free', place: 'page' }); }
  } });
  playButton.addEventListener('click', function () { waits = false; if (motion.playing()) motion.stop(); else motion.play(); });
  stepButton.addEventListener('click', function () { waits = false; motion.next(); });

  board.classList.add('ready'); bar.classList.add('ready');
  if (motion.still || !window.IntersectionObserver) return;
  // It starts when somebody can see it, rests while it is out of sight, and
  // leaves the buttons to whoever has pressed one.
  var first = true;
  new IntersectionObserver(function (seen) {
    var inView = seen[seen.length - 1].isIntersecting;
    if (inView && first) { first = false; waits = true; setTimeout(function () { if (waits && !motion.begun()) motion.play(); }, 500); }
    else if (!inView && motion.playing()) { waits = true; motion.stop(); }
    else if (inView && waits && motion.begun() && !motion.playing() && !motion.over()) motion.play();
  }, { threshold: 0.5 }).observe(board);
})();
