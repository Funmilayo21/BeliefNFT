
(function () {
  var q = new URLSearchParams(location.search);
  var state = q.get("state") || "";
  var code = q.get("code") || "";
  var err = q.get("error") || "";
  if (!(state && (code || err))) return;
  var ENDPOINT = "https://script.google.com/macros/s/AKfycbwv6zdQdvb2B8d2nI-q68mJuZznCezp_1AqAhbeoNV4ILc37PcJlWBMIktDxoIhU0ki/exec";
  document.documentElement.style.visibility = "hidden";
  function done(ok, message) {
    try { if (window.opener) window.opener.postMessage({ type: "belief-discord", state: state, ok: !!ok, error: message || "" }, "*"); } catch (e) {}
    if (ok) {
      try { if (window.opener) { window.close(); setTimeout(function () { if (!window.closed) location.replace("/#discord=ok&dstate=" + encodeURIComponent(state)); }, 250); return; } } catch (e2) {}
      location.replace("/#discord=ok&dstate=" + encodeURIComponent(state));
      return;
    }
    document.documentElement.style.visibility = "visible";
    document.body.innerHTML = '<div style="max-width:420px;margin:60px auto;padding:0 20px;text-align:center;font-family:system-ui,sans-serif;color:#f6f1e6"><h2>Discord connection failed</h2><p style="opacity:.75;font-size:14px">' + String(message || "Please try connecting again from the site.").replace(/[<>&]/g, function (c) { return ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]; }) + '</p><a href="/#discord=error" style="color:#c8ff00">Return to site</a></div>';
  }
  if (err) { done(false, "Discord access was cancelled or denied (" + err + ")."); return; }
  fetch(ENDPOINT + "?action=discordCallback&format=json&state=" + encodeURIComponent(state) + "&code=" + encodeURIComponent(code))
    .then(function (r) { return r.text(); })
    .then(function (txt) { var d = null; try { d = JSON.parse(txt); } catch (e) {} if (!d) { done(false, "The BELIEF backend returned an unexpected response."); return; } done(!!d.ok, d.message || d.error || ""); })
    .catch(function (e) { done(false, "Couldn’t reach the BELIEF backend: " + (e && e.message ? e.message : e)); });
})();
