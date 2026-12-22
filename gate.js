/* BELIEF human verification gate.
   The Turnstile challenge is NOT shown at page load. It appears only when the
   claim flow asks for it (window.BeliefGate.require), right before a spot claim
   is submitted. */
(function () {
  var SITE_KEY = "0x4AAAAAAG3OpF4QDzEqg4Br";
  var VERIFY_URL = "/api/verify-turnstile";
  var gate = null, widgetEl = null, statusEl = null, retryBtn = null, titleEl = null;
  var widgetId = null, pendingCb = null, verifying = false, scriptLoading = false;
  var passOnce = false;
  var pollTimer = null, pollTries = 0;

  function $(id) { return document.getElementById(id); }
  function hideGate() { if (gate) { gate.hidden = true; gate.style.display = "none"; } }
  function showGate() {
    if (!gate) return;
    gate.hidden = false;
    gate.style.display = "";
    if (titleEl) titleEl.textContent = "Verify to claim your spot";
  }
  function setStatus(t) { if (statusEl) statusEl.textContent = t; }
  function showRetry(on) { if (retryBtn) retryBtn.style.display = on ? "inline-block" : "none"; }

  function loadScript() {
    if (scriptLoading) return;
    if (window.turnstile && typeof window.turnstile.render === "function") return;
    scriptLoading = true;
    try {
      var old = document.getElementById("tsApiScript");
      if (old && old.parentNode) old.parentNode.removeChild(old);
    } catch (e) {}
    var sc = document.createElement("script");
    sc.id = "tsApiScript";
    sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&retry=" + Date.now();
    sc.async = true; sc.defer = true;
    sc.onload = function () { scriptLoading = false; };
    sc.onerror = function () { scriptLoading = false; setStatus("Couldn’t load the security challenge. Check your connection and press Retry."); showRetry(true); };
    document.head.appendChild(sc);
  }

  function onToken(token) {
    if (verifying || !token) return;
    verifying = true;
    setStatus("Verifying…");
    fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token })
    }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (d) {
        verifying = false;
        if (d && d.ok) {
          hideGate();
          passOnce = true;
          var cb = pendingCb;
          pendingCb = null;
          if (cb) cb();
        } else {
          setStatus("Verification failed. Please retry the challenge.");
          showRetry(true);
          try { if (widgetId !== null && window.turnstile) window.turnstile.reset(widgetId); } catch (e) {}
        }
      })
      .catch(function () {
        verifying = false;
        setStatus("Couldn’t verify right now. Press Retry.");
        showRetry(true);
      });
  }

  function renderWidget() {
    if (!gate) return false;
    if (!window.turnstile || typeof window.turnstile.render !== "function") return false;
    if (widgetId !== null) return true;
    if (!widgetEl) return false;
    widgetEl.innerHTML = "";
    try {
      widgetId = window.turnstile.render(widgetEl, {
        sitekey: SITE_KEY,
        theme: "dark",
        callback: onToken,
        "expired-callback": function () { setStatus("Verification expired. Please retry."); showRetry(true); },
        "error-callback": function () { setStatus("Verification widget error. Please retry the challenge."); showRetry(true); return true; }
      });
      setStatus("Complete the verification above to continue.");
      showRetry(false);
      return true;
    } catch (e) {
      widgetId = null;
      setStatus("Couldn’t start the verification widget. Press Retry.");
      showRetry(true);
      return false;
    }
  }

  function start() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    pollTries = 0;
    loadScript();
    pollTimer = setInterval(function () {
      pollTries++;
      if (renderWidget()) { clearInterval(pollTimer); pollTimer = null; return; }
      if (pollTries === 40 || pollTries === 90) loadScript();
      if (pollTries > 150) {
        clearInterval(pollTimer); pollTimer = null;
        setStatus("Security challenge failed to load. Check your connection and press Retry.");
        showRetry(true);
      }
    }, 100);
  }

  function init() {
    gate = $("turnstileGate");
    widgetEl = $("tsWidget");
    statusEl = $("tsStatus");
    retryBtn = $("tsRetryBtn");
    titleEl = $("tsGateTitle");
    hideGate();
    if (retryBtn) retryBtn.addEventListener("click", function () {
      showRetry(false);
      verifying = false;
      try { if (widgetId !== null && window.turnstile) { window.turnstile.remove(widgetId); } } catch (e) {}
      widgetId = null;
      if (widgetEl) widgetEl.innerHTML = "";
      setStatus("Loading verification challenge…");
      start();
    });
  }

  window.BeliefGate = {
    passed: function () {
      if (passOnce) { passOnce = false; return true; }
      return false;
    },
    require: function (cb) {
      if (!gate) init();
      pendingCb = cb || null;
      widgetId = null;
      verifying = false;
      showGate();
      setStatus("Loading verification challenge…");
      showRetry(false);
      start();
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
