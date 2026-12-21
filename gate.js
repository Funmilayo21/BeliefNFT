
/* Cloudflare Turnstile human-verification gate.
   The site key is read from CONFIG.turnstileSiteKey (defined in the main inline script). */
(function () {
  var GATE_KEY = "belief_turnstile_verified";
  var gate = document.getElementById("turnstileGate");
  if (!gate) return;

  function alreadyVerified() {
    try { return sessionStorage.getItem(GATE_KEY) === "1"; } catch (e) { return false; }
  }

  function setUnderlyingInert(inert) {
    try {
      var kids = document.body ? document.body.children : [];
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i];
        if (el === gate || el.tagName === "SCRIPT") continue;
        if (inert) el.setAttribute("inert", "");
        else el.removeAttribute("inert");
      }
    } catch (e) {}
  }

  function unlockScroll() {
    document.documentElement.classList.remove("belief-gate-locked");
    setUnderlyingInert(false);
  }

  function removeGate() {
    unlockScroll();
    if (gate && gate.parentNode) gate.parentNode.removeChild(gate);
    gate = null;
  }

  if (alreadyVerified()) {
    removeGate();
    return;
  }

  document.documentElement.classList.add("belief-gate-locked");
  function lockUnderlying() {
    if (!gate) return;
    document.documentElement.classList.add("belief-gate-locked");
    setUnderlyingInert(true);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", lockUnderlying, { once: true });
  } else {
    lockUnderlying();
  }

  var statusEl = document.getElementById("tsStatus");
  var widgetEl = document.getElementById("tsWidget");
  var widgetId = null;
  var verifying = false;

  function setStatus(msg, isError) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.classList.toggle("ts-error", !!isError);
  }

  function onVerified() {
    try { sessionStorage.setItem(GATE_KEY, "1"); } catch (e) {}
    if (!gate) return;
    gate.classList.add("ts-gate-hide");
    unlockScroll();
    setTimeout(function () {
      if (gate && gate.parentNode) gate.parentNode.removeChild(gate);
      gate = null;
    }, 400);
  }

  function resetWidget() {
    try {
      if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
    } catch (e) {}
  }

  function verifyToken(token) {
    if (verifying) return;
    verifying = true;
    setStatus("Verifying…", false);
    fetch("/api/verify-turnstile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ token: token })
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { status: res.status, data: data };
        });
      })
      .then(function (r) {
        if (r.data && r.data.ok === true) {
          onVerified();
        } else {
          verifying = false;
          var msg = (r.data && r.data.error) ? String(r.data.error) : "Verification failed. Please try again.";
          setStatus(msg, true);
          resetWidget();
        }
      })
      .catch(function () {
        verifying = false;
        setStatus("Verification request failed. Check your connection and try again.", true);
        resetWidget();
      });
  }

  function siteKey() {
    try {
      if (typeof CONFIG !== "undefined" && CONFIG && CONFIG.turnstileSiteKey) return CONFIG.turnstileSiteKey;
    } catch (e) {}
    return "0x4AAAAAAG3OpF4QDzEqg4Br";
  }

  var loadingScript = false;
  function loadTurnstileScript() {
    if (loadingScript) return;
    if (window.turnstile && typeof window.turnstile.render === "function") return;
    loadingScript = true;
    try {
      var old = document.getElementById("tsApiScript");
      if (old && old.parentNode) old.parentNode.removeChild(old);
    } catch (e) {}
    var sc = document.createElement("script");
    sc.id = "tsApiScript";
    sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&retry=" + Date.now();
    sc.async = true; sc.defer = true;
    sc.onload = function () { loadingScript = false; };
    sc.onerror = function () { loadingScript = false; setStatus("Couldn’t load the security challenge. Check your connection and press Retry.", true); showRetry(); };
    document.head.appendChild(sc);
  }
  var retryBtn = document.getElementById("tsRetryBtn");
  function showRetry() { if (retryBtn) retryBtn.style.display = "inline-block"; }
  if (retryBtn) retryBtn.addEventListener("click", function () {
    if (retryBtn) retryBtn.style.display = "none";
    verifying = false;
    widgetId = null;
    if (widgetEl) widgetEl.innerHTML = "";
    setStatus("Loading verification challenge…", false);
    loadTurnstileScript();
    start();
  });
  function renderWidget() {
    if (!gate) return;
    if (!window.turnstile || typeof window.turnstile.render !== "function") {
      setStatus("Security challenge is still loading…", false);
      return false;
    }
    if (widgetId !== null) return true;
    try {
      widgetId = window.turnstile.render(widgetEl, {
        sitekey: siteKey(),
        theme: "dark",
        callback: function (token) {
          if (token) verifyToken(token);
        },
        "error-callback": function () {
          verifying = false;
          setStatus("Verification widget error. Please retry the challenge.", true);
          showRetry();
          return true;
        },
        "expired-callback": function () {
          verifying = false;
          setStatus("Verification expired. Please complete the challenge again.", true);
        },
        "timeout-callback": function () {
          verifying = false;
          setStatus("Verification timed out. Please try again.", true);
        }
      });
      setStatus("Complete the verification above to continue.", false);
      return true;
    } catch (e) {
      setStatus("Could not start verification. Please refresh the page.", true);
      return false;
    }
  }

  function start() {
    if (!gate) return;
    if (renderWidget()) return;
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (!gate) { clearInterval(timer); return; }
      if (renderWidget()) clearInterval(timer);
      else if (tries === 40 || tries === 90) { loadTurnstileScript(); }
      else if (tries > 150) {
        clearInterval(timer);
        setStatus("Security challenge failed to load. Check your connection and press Retry.", true);
        showRetry();
      }
    }, 100);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
