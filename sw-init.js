(function () {
  // The app always needs the newest app.js/index.html, so disable the old offline cache.
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        for (var i = 0; i < regs.length; i++) { try { regs[i].unregister(); } catch (e) {} }
      }).catch(function () {});
    }
    if (window.caches && caches.keys) {
      caches.keys().then(function (keys) {
        for (var i = 0; i < keys.length; i++) { caches.delete(keys[i]).catch(function () {}); }
      }).catch(function () {});
    }
  } catch (e) {}
})();
