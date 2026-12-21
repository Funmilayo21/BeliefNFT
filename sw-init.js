
(function () {
  try {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "https:") return;
    window.addEventListener("load", function () {
      try {
        navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {});
      } catch (e) {}
    });
  } catch (e) {}
})();
