// The buttons of the six rotations: 5-1, 6-2 and 4-2. The places stand in the page
// (#pl-rotation), written there by scripts/play-pages.mjs. Without this script the
// page shows the first rotation and the six pictures. The pages of the 6-2 and the 4-2
// have a play under it with the names `pl-`, so what is here is called `rot-` there.
(function () {
  var box = document.querySelector('.pl-rot'), data = document.getElementById('pl-rotation');
  if (!box || !data || !window.requestAnimationFrame) return;
  var D = JSON.parse(data.textContent), ID = D.id || 'volleyball_51_rotation', TO = D.to || 'Setter to the net', all = function (q) { return [].slice.call(box.querySelectorAll(q)); }, one = function (q) { return box.querySelector(q); };
  var players = []; all('.pl-board [data-t], .rot-board [data-t]').forEach(function (g) { players[Number(g.getAttribute('data-t'))] = g; });
  var arrows = all('.pl-board [data-a], .rot-board [data-a]'), lines = all('.pl-steps li, .rot-steps li'), runButton = one('#rot-run'), say = one('#rot-say'), go = one('.pl-go, .rot-go'), without = go.getAttribute('href');
  var still = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var home = D.rotations[0].order, r = 0, view = 'order', ran = false, frame = 0, at = home.map(function (p) { return p.slice(); });

  function put() { players.forEach(function (g, i) { g.setAttribute('transform', 'translate(' + (at[i][0] - home[i][0]).toFixed(1) + ' ' + (at[i][1] - home[i][1]).toFixed(1) + ')'); }); }
  function between(way, q) {
    var k = Math.min(way.length - 2, Math.floor(q * (way.length - 1))), part = q * (way.length - 1) - k; part = part < 0.5 ? 2 * part * part : 1 - Math.pow(2 - 2 * part, 2) / 2;
    return [way[k][0] + (way[k + 1][0] - way[k][0]) * part, way[k][1] + (way[k + 1][1] - way[k][1]) * part];
  }
  // Everybody glides from where they are now, by way of `over`, to the new place.
  function glide(to, over) {
    cancelAnimationFrame(frame);
    var ways = at.map(function (p, i) { return [p.slice()].concat(over ? over.map(function (o) { return o[i]; }) : [], [to[i]]); }), longest = Math.max.apply(0, ways.map(function (w) { return w.length; })) - 1, start = 0;
    if (still) { at = to.map(function (p) { return p.slice(); }); return put(); }
    frame = requestAnimationFrame(function step(now) {
      if (!start) start = now;
      var q = Math.min(1, (now - start) / (750 * longest));
      at = ways.map(function (w) { return between(w, q); }); put();
      if (q < 1) frame = requestAnimationFrame(step);
    });
  }
  var told = false;
  function tell() { if (!told && window.gtag) { told = true; gtag('event', 'play_watched', { play_id: ID, access: 'free', place: 'page' }); } }
  function show(next, nextView) {
    tell();
    var step = (next - r + 6) % 6, turned = nextView === view && (step === 1 || step === 5), rotation = D.rotations[next];
    // In serve receive they first go to their zones, turn there, and then take their places.
    var over = turned && view === 'receive' ? [D.rotations[r].order, rotation.order] : null;
    r = next; view = nextView; ran = false; glide(rotation[view], over); words();
  }
  function words() {
    var rotation = D.rotations[r];
    players.forEach(function (g, i) { g.setAttribute('class', rotation.rows[view][i]); });
    arrows.forEach(function (a) { a.setAttribute('class', view === 'receive' && Number(a.getAttribute('data-a')) === r ? 'on' : ''); });
    lines.forEach(function (li, i) { li.classList.toggle('now', i === r); });
    all('[data-r]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-r')) === r + 1)); });
    all('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view)); });
    runButton.style.display = view === 'receive' ? '' : 'none'; runButton.style.visibility = rotation.run.length > 1 ? '' : 'hidden'; runButton.textContent = ran ? 'Setter back' : TO;
    say.textContent = rotation.say[view]; go.textContent = 'Open Rotation ' + (r + 1) + ' on the board';
  }
  all('[data-r]').forEach(function (b) { b.addEventListener('click', function () { show(Number(b.getAttribute('data-r')) - 1, view); }); });
  all('[data-view]').forEach(function (b) { b.addEventListener('click', function () { show(r, b.getAttribute('data-view')); }); });
  one('#rot-next').addEventListener('click', function () { show((r + 1) % 6, view); });
  one('#rot-back').addEventListener('click', function () { show((r + 5) % 6, view); });
  runButton.addEventListener('click', function () {
    tell();
    var rotation = D.rotations[r], to = rotation.receive.map(function (p) { return p.slice(); }), who = rotation.setter || 0, back = rotation.run.slice(1, -1).map(function (p) { var o = to.slice(); o[who] = p; return o; });
    ran = !ran; if (ran) to[who] = rotation.run[rotation.run.length - 1]; glide(to, back.length ? back : null); words();
  });

  // The rotation on the screen goes to the board as a play, the way the plays of
  // the community do. In a new tab, or without storage, the address opens the first one.
  go.addEventListener('click', function (e) {
    var rotation = D.rotations[r], rows = rotation.rows[view], keep = window.keepAd || String; go.setAttribute('href', keep(without));
    // A link that is copied later has neither the ad nor the rotation in it.
    setTimeout(function () { go.setAttribute('href', without); }, 0);
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
    try {
      sessionStorage.setItem('courtdraw_queued_play', JSON.stringify({ name: (D.name || '5-1') + ', Rotation ' + (r + 1) + ', ' + (view === 'order' ? 'the order' : 'serve receive'), sport: 'Volleyball', courtId: 'volleyball',
        tokens: D.labels.map(function (l, i) { return { team: 'blue', label: l, pct: [rotation[view][i][0] / 1000, rotation[view][i][1] / 600] }; }).filter(function (t, i) { return rows[i] !== 'out'; }),
        objects: view === 'receive' && rotation.run.length > 1 ? [{ type: 'dashed-arrow', color: '#60a5fa', lineWidth: 4, points: rotation.run }] : [] }));
      go.setAttribute('href', keep('/app?loadplay=1'));
    } catch (err) { /* the first rotation then */ }
  });
  box.classList.add('ready'); words();
})();
