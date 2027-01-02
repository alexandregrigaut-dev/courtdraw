// From the phone to the computer at school: the share window of the phone, else the link is
// copied, else its address is said. Nobody is asked for an address, nothing is sent by us.
//
// sendLink({ button, url, title, say }): `say` shows a sentence to whoever pressed the button.
window.sendLink = function (o) {
  function copied() { o.say('Link copied. Paste it into a message to yourself.'); }
  function oldWay() {
    var box = document.createElement('textarea'), ok = false; box.value = o.url; box.readOnly = true; box.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'; document.body.appendChild(box); box.select();
    try { ok = document.execCommand('copy'); } catch (e) { /* said below */ }
    box.remove(); if (ok) copied(); else o.say('On your computer, open ' + o.url.replace(/^https:\/\/|\/$/g, ''));
  }
  function copy() { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(o.url).then(copied, oldWay); else oldWay(); }
  o.button.onclick = function () { if (navigator.share) navigator.share({ title: o.title, url: o.url }).catch(function (e) { if (e.name !== 'AbortError') copy(); }); else copy(); };
};
// The browsers inside Facebook and Instagram: "Print" may do nothing there.
window.sendLink.inApp = /FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent || '');
