// Is somebody signed in on this browser? Firebase is sure, but only once it has
// loaded and asked its server. Until then a page can look here, so that it does
// not show what it would have to take back. It reads what Firebase keeps in the
// browser and changes nothing. It is a hint and never a permission: a session
// that has ended is still kept here.
//
// window.keptSession gives the id of the account, null when there is none, and
// undefined when it cannot be told.
(function () {
  var NAME = /^firebase:authUser:/;
  function inStore(store) {
    for (var i = 0; i < store.length; i++) {
      if (NAME.test(store.key(i))) return JSON.parse(store.getItem(store.key(i))).uid;
    }
  }
  window.keptSession = new Promise(function (tell) {
    setTimeout(tell, 700);   // a browser that does not answer
    try {
      var uid = inStore(localStorage) || inStore(sessionStorage);
      if (uid) return tell(uid);
      var ask = indexedDB.open('firebaseLocalStorageDb'), isNew = false;
      // Not there yet: leave no empty one behind for Firebase.
      ask.onupgradeneeded = function () { isNew = true; ask.transaction.abort(); };
      ask.onerror = function (e) { e.preventDefault(); tell(isNew ? null : undefined); };
      ask.onsuccess = function () {
        var db = ask.result;
        try {
          var all = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
          all.onerror = function () { tell(); };
          all.onsuccess = function () {
            var kept = all.result.find(function (x) { return NAME.test(x.fbase_key); });
            tell((kept && kept.value && kept.value.uid) || null);
          };
        } catch (e) { tell(); }
        db.close();
      };
    } catch (e) { tell(); }
  });
})();
