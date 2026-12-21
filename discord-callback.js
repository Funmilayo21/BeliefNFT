(function () {
  var SITE = "https://beliefnft.vercel.app";
  var ENDPOINT = "https://script.google.com/macros/s/AKfycbwv6zdQdvb2B8d2nI-q68mJuZznCezp_1AqAhbeoNV4ILc37PcJlWBMIktDxoIhU0ki/exec";
  var params = new URLSearchParams(location.search);
  var state = params.get("state") || "";
  var code = params.get("code") || "";
  var err = params.get("error") || "";
  var titleEl = document.getElementById("title");
  var msgEl = document.getElementById("msg");
  var ring = document.getElementById("ring");
  var back = document.getElementById("back");

  function setView(ok, message) {
    ring.textContent = ok ? "✓" : "!";
    ring.style.borderColor = ok ? "#3F7A4E" : "#A8321F";
    ring.style.color = ok ? "#7ee29a" : "#ff9d8c";
    titleEl.textContent = ok ? "Discord connected" : "Discord connection failed";
    msgEl.textContent = message || (ok ? "Returning you to BELIEF…" : "Please try connecting again from the site.");
    back.href = SITE + "/#discord=" + (ok ? "ok" : "error") + (state ? "&dstate=" + encodeURIComponent(state) : "");
  }

  function finish(ok, message) {
    try {
      if (window.opener) {
        window.opener.postMessage({ type: "belief-discord", state: state, ok: !!ok, error: message || "" }, "*");
      }
    } catch (e) {}
    if (ok) {
      // On success go straight back to the site (close the popup or redirect the tab).
      try {
        if (window.opener) {
          window.close();
          setTimeout(function () {
            if (!window.closed) location.replace(SITE + "/#discord=ok&dstate=" + encodeURIComponent(state));
          }, 250);
        } else {
          location.replace(SITE + "/#discord=ok&dstate=" + encodeURIComponent(state));
        }
      } catch (e2) { location.replace(SITE + "/#discord=ok&dstate=" + encodeURIComponent(state)); }
    } else {
      setView(false, message);
    }
  }

  if (err) { finish(false, "Discord access was cancelled or denied (" + err + ")."); return; }
  if (!state || !code) { finish(false, "Missing Discord authorization data. Please connect again from BELIEF."); return; }

  setView(true, "Finishing Discord connection…");
  var url = ENDPOINT + "?action=discordCallback&format=json&state=" + encodeURIComponent(state) + "&code=" + encodeURIComponent(code);
  fetch(url, { method: "GET" })
    .then(function (r) { return r.text(); })
    .then(function (txt) {
      var d = null;
      try { d = JSON.parse(txt); } catch (e) { d = null; }
      if (!d) { finish(false, "The BELIEF backend returned an unexpected response."); return; }
      finish(!!d.ok, d.message || d.error || "");
    })
    .catch(function (e) {
      finish(false, "Couldn’t reach the BELIEF backend: " + (e && e.message ? e.message : e));
    });
})();
