// Moves the play on the pages /plays/<sport>/<play>/. What moves stands in the
// page (#pl-moves), written there by scripts/play-pages.mjs. Without this script
// the page shows the whole play as a picture.
(function () {
  var board = document.querySelector('.pl-board'), data = document.getElementById('pl-moves'), bar = document.querySelector('.pl-bar');
  if (!board || !data || !window.requestAnimationFrame) return;
  var moves = JSON.parse(data.textContent), beats = moves.beats, last = beats.length - 1;
  var playButton = document.getElementById('pl-play'), stepButton = document.getElementById('pl-step'), says = [].slice.call(document.querySelectorAll('.pl-steps li'));
  var svgs = [].slice.call(board.querySelectorAll('svg')).filter(function (s) { return s.querySelector('[data-ball]'); });
  var parts = svgs.map(function (s) { var all = function (q) { return [].slice.call(s.querySelectorAll(q)); }; return { players: all('[data-t]'), lines: all('[data-a]'), ball: s.querySelector('[data-ball]'), size: Number(s.querySelector('[data-ball]').getAttribute('data-size')) || 1 }; });
  var still = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var beside = moves.beside, GAP = 350;

  // `from`: the beats before it are done. `starts`: when the others begin.
  var from = 0, starts = [], t = 0, one = false, running = false, begun = false, frame = 0, before = 0, waits = false;
  function plan(k, now) {
    from = k; t = now; starts = [];
    for (var i = k; i <= last; i++) starts[i] = i === k ? 0 : beats[i].soon ? Math.max(t, starts[i - 1] + beats[i - 1].ms * 0.35) : starts[i - 1] + beats[i - 1].ms + GAP;
  }
  function done(i) {
    if (!begun) return 0;
    if (i < from) return 1;
    if (one && i > from) return 0;
    return Math.min(1, Math.max(0, (t - starts[i]) / beats[i].ms));
  }
  var over = function () { return begun && done(last) === 1; };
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
      b.lines.forEach(function (a) { if (q > 0 && q < 1) line[a] = 'now'; else if (q === 1 && line[a] !== 'now') line[a] = 'was'; });
      if (one && i === from && q === 1) b.lines.forEach(function (a) { line[a] = 'now'; });
    });
    var finished = over() && !one;
    parts.forEach(function (p) {
      p.players.forEach(function (g) { var s = shift[g.getAttribute('data-t')] || [0, 0]; g.setAttribute('transform', 'translate(' + s[0].toFixed(1) + ' ' + s[1].toFixed(1) + ')'); });
      p.ball.setAttribute('transform', 'translate(' + (ball[0] + beside[0] * p.size * held).toFixed(1) + ' ' + (ball[1] + beside[1] * p.size * held).toFixed(1) + ')');
      p.lines.forEach(function (g, i) { g.setAttribute('class', line[i] || ''); });
    });
    board.classList.toggle('on', begun && !finished);
    says.forEach(function (li) { var i = Number(li.getAttribute('data-b')), q = done(i), on = !finished && (one ? i === from : q > 0 && q < 1 || q === 1 && i === Math.max.apply(0, beats.map(function (b, k) { return done(k) > 0 ? k : 0; }))); li.classList.toggle('now', !!on && begun); });
    playButton.textContent = running && !one ? 'Pause' : finished || (one && over()) ? 'Play again' : 'Play';
  }
  function tick(now) {
    t += Math.min(60, now - before); before = now;
    if (one ? done(from) === 1 : over()) running = false;
    draw();
    if (running) frame = requestAnimationFrame(tick);
  }
  function go() { cancelAnimationFrame(frame); running = true; before = performance.now(); frame = requestAnimationFrame(tick); draw(); }
  function stop() { cancelAnimationFrame(frame); running = false; draw(); }

  playButton.addEventListener('click', function () {
    waits = false;
    if (running && !one) return stop();
    if (!begun || over()) { begun = true; plan(0, 0); } else if (one) plan(done(from) === 1 ? from + 1 : from, done(from) === 1 ? 0 : t);
    one = false; go();
  });
  stepButton.addEventListener('click', function () {
    waits = false;
    var next = 0;
    if (begun && !over()) { next = from; for (var i = from; i <= last; i++) if (done(i) > 0) next = i + 1; }
    if (next > last) next = 0;
    cancelAnimationFrame(frame); begun = true; one = true; plan(next, 0);
    if (still) { t = beats[next].ms; stop(); } else go();
  });

  board.classList.add('ready'); bar.classList.add('ready'); draw();
  if (still || !window.IntersectionObserver) return;
  // It starts when somebody can see it, rests while it is out of sight, and
  // leaves the buttons to whoever has pressed one.
  var first = true;
  new IntersectionObserver(function (seen) {
    var inView = seen[seen.length - 1].isIntersecting;
    if (inView && first) { first = false; waits = true; setTimeout(function () { if (waits && !begun) { begun = true; plan(0, 0); go(); } }, 500); }
    else if (!inView && running && !one) { waits = true; stop(); }
    else if (inView && waits && begun && !running && !over()) go();
  }, { threshold: 0.5 }).observe(board);
})();
