(function () {
  // Register the push-only service worker (no offline cache, so app.js/index.html stay fresh).
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {});
    }
    if (window.caches && caches.keys) {
      caches.keys().then(function (keys) {
        for (var i = 0; i < keys.length; i++) { caches.delete(keys[i]).catch(function () {}); }
      }).catch(function () {});
    }
  } catch (e) {}
})();
