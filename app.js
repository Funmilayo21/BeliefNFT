
/* ==========================================================
   BELIEF — UI sound effects (short synthesized clips in /sounds)
   - Only plays after a user gesture (browser autoplay rules).
   - Mute state persists in localStorage ("belief_sound_muted").
   ========================================================== */
/* ==========================================================
   BELIEF — Web Push notifications (campaigns going live)
   - Registers /sw.js (push only), subscribes with the VAPID key,
     stores the subscription in the backend (PushSubscriptions sheet).
   - Bell button in the header toggles notifications on/off.
   ========================================================== */
(function () {
  var VAPID_PUBLIC_KEY = "BOm4EINC01Vfj7OPp6ES3r7apaY55Pi_gaJ6bGPqrhhWR7DxWOy5KycB1HWAvyl9QVs_wVQvRHhc_5jEqCWyasw";
  var LS = "belief_push_on";
  function supported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }
  function b64ToU8(str) {
    var pad = "=".repeat((4 - (str.length % 4)) % 4);
    var bin = atob((str + pad).replace(/-/g, "+").replace(/_/g, "/"));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function api(action, params) {
    return new Promise(function (resolve) {
      if (!CONFIG.endpoint) { resolve({ ok: false }); return; }
      var flat = { action: action };
      Object.keys(params || {}).forEach(function (k) { flat[k] = params[k]; });
      var qs = new URLSearchParams(flat).toString();
      fetch(CONFIG.endpoint + (CONFIG.endpoint.indexOf("?") === -1 ? "?" : "&") + qs, { method: "GET" })
        .then(function (r) { return r.json(); }).then(resolve).catch(function () { resolve({ ok: false }); });
    });
  }
  function updateBtn(on) {
    var b = document.getElementById("navBellBtn");
    if (!b) return;
    b.classList.toggle("off", !on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    var ico = b.querySelector(".nav-bell-ico");
    if (ico) ico.textContent = on ? "🔔" : "🔕";
    b.title = on ? "Notifications on — click to turn off" : "Notifications off — click to get alerted when a campaign goes live";
  }
  function saveSub(sub) {
    var j = sub.toJSON ? sub.toJSON() : sub;
    return api("pushSubscribe", { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 180) });
  }
  function enable() {
    if (!supported()) { alert("This browser does not support push notifications."); return Promise.resolve(false); }
    return Notification.requestPermission().then(function (perm) {
      if (perm !== "granted") { updateBtn(false); return false; }
      return navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(function () {
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub) return sub;
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(VAPID_PUBLIC_KEY) });
        });
      }).then(function (sub) {
        return saveSub(sub).then(function (r) {
          if (r && r.ok) { try { localStorage.setItem(LS, "1"); } catch (e) {} updateBtn(true); return true; }
          return false;
        });
      }).catch(function () { updateBtn(false); return false; });
    });
  }
  function disable() {
    try { localStorage.setItem(LS, "0"); } catch (e) {}
    updateBtn(false);
    if (!supported()) return Promise.resolve();
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      if (!sub) return;
      var ep = sub.endpoint;
      return sub.unsubscribe().then(function () { return api("pushUnsubscribe", { endpoint: ep }); });
    }).catch(function () {});
  }
  function init() {
    var b = document.getElementById("navBellBtn");
    if (!supported()) { if (b) b.style.display = "none"; return; }
    updateBtn(false);
    if (Notification.permission === "granted") {
      navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
        if (sub) {
          updateBtn(true);
          if (CONFIG.endpoint) saveSub(sub);
        } else if (localStorage.getItem(LS) === "1") {
          enable();
        }
      }).catch(function () {});
    }
    if (b) b.addEventListener("click", function () {
      var on = b.getAttribute("aria-pressed") === "true";
      if (on) disable(); else enable();
    });
  }
  window.BeliefPush = { enable: enable, disable: disable };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

(function () {
  var SOUNDS = ["click", "connect", "claim", "win", "lose", "swap", "error"];
  var cache = {};
  var muted = false;
  try { muted = localStorage.getItem("belief_sound_muted") === "1"; } catch (e) {}
  function preload() {
    SOUNDS.forEach(function (n) {
      try {
        var a = new Audio("/" + n + ".mp3");
        a.preload = "auto";
        a.volume = n === "click" ? 0.35 : 0.6;
        cache[n] = a;
      } catch (e) {}
    });
  }
  function play(name) {
    if (muted) return;
    var a = cache[name];
    if (!a) return;
    try {
      var c = a.cloneNode ? a.cloneNode(true) : a;
      c.volume = a.volume;
      var pr = c.play();
      if (pr && pr.catch) pr.catch(function () {});
    } catch (e) {}
  }
  function updateBtn() {
    var b = document.getElementById("navSoundBtn");
    if (!b) return;
    b.classList.toggle("off", muted);
    b.setAttribute("aria-pressed", muted ? "false" : "true");
    var ico = b.querySelector(".nav-sound-ico");
    if (ico) ico.textContent = muted ? "🔇" : "🔊";
  }
  var bg = null;
  var bgStarted = false;
  function startBg() {
    if (bgStarted || muted) return;
    bgStarted = true;
    try {
      if (!bg) {
        bg = new Audio("/bg-music.mp3");
        bg.loop = true;
        bg.preload = "auto";
        bg.volume = 0;
      }
      var pr = bg.play();
      if (pr && pr.then) {
        pr.then(function () {
          // gentle fade-in to 0.22
          var v = 0;
          var iv = setInterval(function () {
            v = Math.min(0.22, v + 0.015);
            try { bg.volume = v; } catch (e) {}
            if (v >= 0.22) clearInterval(iv);
          }, 80);
        }).catch(function () { bgStarted = false; });
      }
    } catch (e) { bgStarted = false; }
  }
  function stopBg() {
    if (!bg) return;
    try { bg.pause(); } catch (e) {}
  }
  function toggle() {
    muted = !muted;
    try { localStorage.setItem("belief_sound_muted", muted ? "1" : "0"); } catch (e) {}
    updateBtn();
    if (muted) stopBg();
    else { startBg(); play("click"); }
  }
  window.BeliefSound = { play: play, toggle: toggle, isMuted: function () { return muted; }, startBg: startBg };
  /* ---- result popup (flip / swap / stake) ---- */
  var popupTimer = null;
  function showPopup(opts) {
    opts = opts || {};
    var ov = document.getElementById("beliefPopup");
    if (!ov) return;
    var card = document.getElementById("beliefPopupCard");
    var badge = document.getElementById("beliefPopupBadge");
    var title = document.getElementById("beliefPopupTitle");
    var msg = document.getElementById("beliefPopupMsg");
    var type = opts.type || "success";
    card.className = "bp-card" + (type === "win" ? " win" : type === "lose" ? " lose" : "");
    badge.textContent = type === "win" ? "🏆" : type === "lose" ? "✕" : type === "error" ? "!" : "✓";
    title.textContent = opts.title || "Done";
    msg.textContent = opts.message || "";
    ov.classList.add("on");
    if (popupTimer) clearTimeout(popupTimer);
    popupTimer = setTimeout(hidePopup, opts.stay ? 12000 : 6500);
    if (opts.sound) play(opts.sound);
  }
  function hidePopup() {
    var ov = document.getElementById("beliefPopup");
    if (ov) ov.classList.remove("on");
    if (popupTimer) { clearTimeout(popupTimer); popupTimer = null; }
  }
  window.BeliefPopup = { show: showPopup, hide: hidePopup };

  document.addEventListener("DOMContentLoaded", function () {
    preload();
    updateBtn();
    var b = document.getElementById("navSoundBtn");
    if (b) b.addEventListener("click", toggle);
    var pClose = document.getElementById("beliefPopupClose");
    if (pClose) pClose.addEventListener("click", hidePopup);
    var pOv = document.getElementById("beliefPopup");
    if (pOv) pOv.addEventListener("click", function (e) { if (e.target === pOv) hidePopup(); });
    // background piano starts after the first user gesture (browser autoplay rule)
    var kick = function () {
      startBg();
      document.removeEventListener("pointerdown", kick, true);
      document.removeEventListener("keydown", kick, true);
    };
    document.addEventListener("pointerdown", kick, true);
    document.addEventListener("keydown", kick, true);
    // pause when the tab/app is in the background
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopBg();
      else if (bgStarted && !muted) { try { bg.play().catch(function () {}); } catch (e) {} }
    });
    // soft click on primary buttons/links
    document.addEventListener("click", function (e) {
      var el = e.target && e.target.closest ? e.target.closest("button, .btn, .chip, .nav-cta, .nav-wallet, .tab, a.btn") : null;
      if (!el || el.id === "navSoundBtn") return;
      play("click");
    }, true);
  });
})();

/* ==========================================================
   BELIEF — ONE-FILE SITE  (landing + claim + admin + stake)
   ----------------------------------------------------------
   OWNER: the CONFIG block right below is the ONLY place you
   normally need to edit. Everything else is design/logic.
   - endpoint: paste your Apps Script Web App /exec URL to save
     claims to a Google Sheet (leave "" to try it locally).
   - admin login: verified server-side by the Apps Script backend (see Code.gs).
   - stakingContract: paste the deployed Staking.sol address
     when staking is ready (leave "" to show "opens soon").
   - rpcUrl: leave as-is, or paste a private/Alchemy Robinhood
     Chain RPC URL if the public one feels slow.
   - fcfsThreshold / gtdThreshold / fcfsCap / gtdCap: tier rules.
   - tweetUrl: your pinned post.
   - TASKS: the task list holders tick after verification.
   - openseaUrl: the OpenSea collection link shown to holders who
     do not yet hold enough BELIEF (the "Buy BELIEF" button).
   ========================================================== */
const CONFIG = {
  // Cloudflare Turnstile site key (public). Paste the site key from the Cloudflare dashboard.
  // Until a real key is pasted, the gate widget will not pass verification.
  turnstileSiteKey: "0x4AAAAAAG3OpF4QDzEqg4Br",
  chainId: 4663,
  chainIdHex: "0x1237",
  chainName: "Robinhood Chain",
  rpcUrl: "https://rpc.mainnet.chain.robinhood.com",
  // Verified public Robinhood Chain (chainId 4663) RPC endpoints used for read-only calls.
  rpcUrls: [
    "https://rpc.mainnet.chain.robinhood.com",
    "https://robinhood-rpc.publicnode.com",
    "https://robinhood.drpc.org",
    "https://robinhood-mainnet.gateway.tatum.io",
    "https://rpc.degenprotocol.io/robinhood",
    "https://robinhood.api.pocket.network"
  ],
  walletConnectProjectId: "59e574b87caaa26efbc2f126070c3e3d", // ← WalletConnect / Reown Project ID
  explorer: "https://robinhoodchain.blockscout.com",
  contract: "0x968ea8873213a6d6ffd9dc52f900dc374290263b",
  handle: "ThebeliefNFT",
  tweetUrl: "https://x.com/ThebeliefNFT/status/2128761837134975030",
  openseaUrl: "https://opensea.io/collection/belief-faith-identity",

  endpoint: "https://script.google.com/macros/s/AKfycbx_aFLZsEaTM3efXb5Vd70zZRT-u5FLWg18vEeZ3mCaDhl7qZryizuerJMlqAvKgcX5/exec", // ← Apps Script /exec URL
  // Admin login is verified server-side by the Apps Script backend (password is not stored in this page).
  stakingContract: "0xA49dA151cbdbC73e54d81C4d105ac5d220fA0F77",       // ← deployed Staking.sol address (leave "" until ready)
  treasuryWallet: "0x1248f23130eb1cd1d0c8b757c0e1e9018c30093b",       // ← treasury wallet: losing NFTs go here; wins are paid from here
  ownerWallet: "0x1248f23130eb1cd1d0c8b757c0e1e9018c30093b",          // ← BELIEF owner wallet (pinned in every campaign claims/winner list)
  flipVault: "0xde3b087290ce912c1a50ca0d61577d28e3678f1c",            // ← deployed FlipVault.sol address (automatic on-chain NFT flips + swaps + batch upgrades)            // ← deployed FlipVault.sol address (automatic on-chain NFT flips + swaps + batch upgrades)            // ← deployed FlipVault.sol address (automatic on-chain NFT flips + swaps)            // ← deployed FlipVault.sol address (automatic on-chain NFT flips)            // ← optional deployed FlipVault.sol address (automatic on-chain flips) — leave "" to use the treasury wallet flow

  fcfsThreshold: 5,
  gtdThreshold: 10,
  pointsPerDay: 4, // points each staked BELIEF NFT earns per 24 hours
  swapUpgrade: 3, // how many NFTs of one tier equal one NFT of the next tier (Common -> Uncommon -> Rare -> Epic -> Legendary)

  // Projects holders can claim a spot for. Status: "live" | "soon" | "ended".
  // gtdCap / fcfsCap: 0 = unlimited spots; any other number caps that tier.
  projects: [
    { id: "belief", name: "BELIEF · Genesis Mint", description: "Holder mint for the BELIEF collection. 10+ BELIEF gets a guaranteed spot, 5+ gets first come, first served.", status: "live", gtdCap: 0, fcfsCap: 0, url: "", logo: "", xUrl: "https://x.com/ThebeliefNFT", rtUrl: "https://x.com/ThebeliefNFT/status/2128761837134975030", endAt: "", gtdThreshold: 0, fcfsThreshold: 0, burnEnabled: false, burnPct: 30 }
  ],

  note: "Complete every task before the snapshot — accounts that didn’t finish the tasks are removed from the list.",

  TASKS: [
    { id: "follow",  label: "Follow @ThebeliefNFT on X",                              url: "https://x.com/ThebeliefNFT", type: "follow" },
    { id: "partner", label: "Follow the partner account this spot came from",         url: "https://x.com/ThebeliefNFT", type: "follow" },
    { id: "repost",  label: "Like & RT the pinned post",                              url: "https://x.com/ThebeliefNFT/status/2128761837134975030", type: "repost" }
  ]
};

/* ==========================================================
   Desktop menu drawer (desktop only). Opens from the hamburger
   button in the nav; closes on link click, backdrop, Esc or route change.
   ========================================================== */
(function navDrawerInit() {
  function wire() {
    var btn = document.getElementById("navBurgerBtn");
    var drawer = document.getElementById("navDrawer");
    if (!btn || !drawer || btn.__drawerBound) return;
    btn.__drawerBound = true;
    function clearScrollLocks() {
      document.body.classList.remove("drawer-open");
      document.documentElement.classList.remove("drawer-open");
      try {
        document.body.style.removeProperty("overflow");
        document.documentElement.style.removeProperty("overflow");
      } catch (e) {}
    }
    function open() {
      clearScrollLocks();
      drawer.classList.add("open");
      drawer.setAttribute("aria-hidden", "false");
      btn.setAttribute("aria-expanded", "true");
      document.body.classList.add("drawer-open");
    }
    function close() {
      drawer.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      btn.setAttribute("aria-expanded", "false");
      clearScrollLocks();
    }
    window.__navDrawerClose = close;
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (drawer.classList.contains("open")) close(); else open();
    });
    drawer.querySelectorAll("[data-drawer-close]").forEach(function (el) { el.addEventListener("click", close); });
    drawer.querySelectorAll("[data-drawer-link]").forEach(function (a) {
      a.addEventListener("click", function () { close(); setTimeout(close, 60); });
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && drawer.classList.contains("open")) close(); });
    var panel = drawer.querySelector(".nav-drawer-panel");
    var scroller = drawer.querySelector(".nav-drawer-scroll");
    function wheelDelta(e) {
      var dy = Number(e.deltaY) || 0;
      if (e.deltaMode === 1) dy *= 16;
      else if (e.deltaMode === 2) dy *= (window.innerHeight || 600);
      return dy;
    }
    // Mouse wheel / trackpad over the drawer list must always scroll the list itself.
    // Over the transparent backdrop (or at the list's edge) the event is left alone so the page can scroll.
    drawer.addEventListener("wheel", function (e) {
      if (!drawer.classList.contains("open")) return;
      if (!scroller || !panel || !panel.contains(e.target)) return;
      var dy = wheelDelta(e);
      if (!dy) return;
      var max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 1) return;
      var before = scroller.scrollTop;
      var next = Math.max(0, Math.min(max, before + dy));
      if (next === before) return;
      e.preventDefault();
      scroller.scrollTop = next;
    }, { passive: false });
    // Keyboard arrows / PageUp / PageDown / Home / End scroll the open menu list too.
    document.addEventListener("keydown", function (e) {
      if (!drawer.classList.contains("open")) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key;
      if (k !== "ArrowDown" && k !== "ArrowUp" && k !== "PageDown" && k !== "PageUp" && k !== "Home" && k !== "End") return;
      var t = e.target;
      if (t && t.tagName && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (!scroller) return;
      var max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 1) return;
      var page = Math.max(120, scroller.clientHeight * 0.85);
      var before = scroller.scrollTop;
      var next = before;
      if (k === "ArrowDown") next = before + 48;
      else if (k === "ArrowUp") next = before - 48;
      else if (k === "PageDown") next = before + page;
      else if (k === "PageUp") next = before - page;
      else if (k === "Home") next = 0;
      else if (k === "End") next = max;
      next = Math.max(0, Math.min(max, next));
      if (next === before) return; // at an edge: let the page scroll natively
      e.preventDefault();
      scroller.scrollTop = next;
    });
    // Clicking anywhere outside the panel (or the burger) also closes the drawer.
    document.addEventListener("click", function (e) {
      if (!drawer.classList.contains("open")) return;
      if (drawer.contains(e.target) || btn.contains(e.target)) return;
      close();
    });
    // Never leave the drawer state behind on navigation / back-forward / bfcache restore.
    window.addEventListener("hashchange", close);
    window.addEventListener("popstate", close);
    window.addEventListener("pageshow", close);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && !drawer.classList.contains("open")) clearScrollLocks();
    });
    // highlight the current page link
    function markActive() {
      var r = (window.currentRoute || "home");
      drawer.querySelectorAll("[data-drawer-link]").forEach(function (a) {
        var id = (a.getAttribute("href") || "").replace(/^#/, "");
        a.classList.toggle("on", id === r || (r === "campaign" && id === "campaigns"));
      });
    }
    var mo = new MutationObserver(function () { if (drawer.classList.contains("open")) markActive(); });
    markActive();
    window.__navDrawerMark = markActive;
  }
  document.addEventListener("DOMContentLoaded", wire);
  if (document.readyState !== "loading") wire();
})();

/* ==========================================================
   Accent colour switcher — visitors can change the site's accent
   colour (lime, sienna/brown, gold, cyan, violet, rose, sky, mint).
   The choice is saved in this browser.
   ========================================================== */
(function accentThemeInit() {
  var K = "belief_accent_color_v1";
  var PALETTES = [
    { id: "lime", name: "Lime", color: "#C8FF00" },
    { id: "sienna", name: "Sienna brown", color: "#E07A3F" },
    { id: "gold", name: "Gold", color: "#FFC83D" },
    { id: "cyan", name: "Cyan", color: "#2EE6F0" },
    { id: "violet", name: "Violet", color: "#B79CFF" },
    { id: "rose", name: "Rose", color: "#FF7EB6" },
    { id: "sky", name: "Sky blue", color: "#5AB8FF" },
    { id: "mint", name: "Mint", color: "#5CF2B0" }
  ];
  function apply(id) {
    var p = PALETTES.filter(function (x) { return x.id === id; })[0] || PALETTES[0];
    if (p.id === "lime") document.documentElement.removeAttribute("data-accent");
    else document.documentElement.setAttribute("data-accent", p.id);
    try { localStorage.setItem(K, p.id); } catch (e) {}
    return p;
  }
  function current() {
    try { return localStorage.getItem(K) || "lime"; } catch (e) { return "lime"; }
  }
  try { apply(current()); } catch (e) {}
  document.addEventListener("DOMContentLoaded", wire);
  if (document.readyState !== "loading") wire();
  function wire() {
    var btn = document.getElementById("navThemeBtn");
    if (!btn || btn.__accentBound) return;
    btn.__accentBound = true;
    var pop = null;
    function close() { if (pop) { pop.hidden = true; } }
    function open() {
      if (pop) { pop.hidden = !pop.hidden; return; }
      pop = document.createElement("div");
      pop.className = "accent-pop";
      var cur = current();
      pop.innerHTML = '<h5>Accent colour</h5><div class="accent-grid">' + PALETTES.map(function (p) {
        return '<button class="accent-sw' + (p.id === cur ? " on" : "") + '" type="button" data-accent-id="' + p.id + '" title="' + p.name + '" aria-label="' + p.name + '" style="background:' + p.color + '"></button>';
      }).join("") + '</div><div class="accent-name">' + (PALETTES.filter(function (x) { return x.id === cur; })[0] || PALETTES[0]).name + '</div>';
      document.body.appendChild(pop);
      var nameEl = pop.querySelector(".accent-name");
      pop.querySelectorAll("[data-accent-id]").forEach(function (sw) {
        sw.addEventListener("click", function (ev) {
          ev.stopPropagation();
          var p = apply(sw.dataset.accentId);
          pop.querySelectorAll(".accent-sw").forEach(function (x) { x.classList.toggle("on", x === sw); });
          if (nameEl) nameEl.textContent = p.name;
        });
      });
      document.addEventListener("click", function onDoc(ev) {
        if (!pop || pop.hidden) { document.removeEventListener("click", onDoc); return; }
        if (pop.contains(ev.target) || ev.target === btn || btn.contains(ev.target)) return;
        close();
        document.removeEventListener("click", onDoc);
      });
    }
    btn.addEventListener("click", function (ev) { ev.stopPropagation(); open(); });
  }
  window.__beliefAccent = { apply: apply, list: PALETTES, current: current };
})();

/* ==========================================================
   Fast, resilient read-only RPC layer (Robinhood Chain)
   - races verified public endpoints with a short timeout
   - dedupes concurrent requests, caches small reads
   - remembers last known balance per address in localStorage
   ========================================================== */
const RPC_ENDPOINTS = (function () {
  const raw = [CONFIG.rpcUrl].concat(CONFIG.rpcUrls || []);
  const out = [];
  raw.forEach((u) => { if (u && /^https:\/\//i.test(u) && out.indexOf(u) === -1) out.push(u); });
  return out.length ? out : ["https://rpc.mainnet.chain.robinhood.com"];
})();
const RPC_TIMEOUT_MS = 5000;
const _rpcCache = new Map();
const _rpcInflight = new Map();
const BAL_CACHE_KEY = "belief_balance_cache_v1";

function _rpcRace(body, timeoutMs) {
  const urls = RPC_ENDPOINTS.slice();
  const ctrls = [];
  const timers = [];
  let settled = false;
  return new Promise((resolve, reject) => {
    let remaining = urls.length;
    let firstErr = null;
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      timers.forEach((t) => clearTimeout(t));
      ctrls.forEach((c) => { try { c.abort(); } catch (e) {} });
      fn(val);
    };
    const launch = (url, delay) => {
      const t = setTimeout(() => {
        if (settled) return;
        const ctrl = new AbortController();
        ctrls.push(ctrl);
        const timer = setTimeout(() => ctrl.abort(), timeoutMs || RPC_TIMEOUT_MS);
        timers.push(timer);
        fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: ctrl.signal
        }).then((res) => {
          if (!res.ok) throw new Error("RPC HTTP " + res.status);
          return res.json();
        }).then((j) => {
          if (j && j.error) throw new Error(j.error.message || "RPC error");
          if (!j || j.result === undefined) throw new Error("Unexpected RPC response");
          const meth = body && body.method;
          // Receipts are JSON objects (or null while still pending) — allow them.
          if (meth === "eth_getTransactionReceipt" || meth === "eth_getBlockByNumber" || meth === "eth_getLogs") {
            done(resolve, j.result);
            return;
          }
          if (typeof j.result !== "string") throw new Error("Unexpected RPC response");
          done(resolve, j.result);
        }).catch((err) => {
          if (!firstErr) firstErr = err;
          remaining--;
          if (remaining === 0) done(reject, firstErr || new Error("RPC unavailable"));
        });
      }, delay);
      timers.push(t);
    };
    if (!urls.length) { reject(new Error("No RPC endpoints configured")); return; }
    urls.forEach((url, i) => launch(url, Math.min(i * 180, 900)));
  });
}

async function beliefRpc(method, params, opts) {
  opts = opts || {};
  const timeout = opts.timeout || RPC_TIMEOUT_MS;
  const cacheKey = opts.cacheKey || null;
  const ttl = opts.ttl != null ? opts.ttl : 0;
  if (cacheKey && ttl > 0) {
    const c = _rpcCache.get(cacheKey);
    if (c && Date.now() - c.at < ttl) return c.value;
  }
  const dedupeKey = opts.dedupeKey || cacheKey || (method + ":" + JSON.stringify(params || []));
  if (_rpcInflight.has(dedupeKey)) return _rpcInflight.get(dedupeKey);
  const p = _rpcRace({ jsonrpc: "2.0", id: 1, method: method, params: params || [] }, timeout).then((value) => {
    if (cacheKey) _rpcCache.set(cacheKey, { at: Date.now(), value: value });
    return value;
  });
  _rpcInflight.set(dedupeKey, p);
  try { return await p; } finally { _rpcInflight.delete(dedupeKey); }
}

function beliefRpcBatch(calls, opts) {
  opts = opts || {};
  const timeout = opts.timeout || RPC_TIMEOUT_MS;
  const body = calls.map((c, i) => ({ jsonrpc: "2.0", id: c.id != null ? c.id : i + 1, method: c.method, params: c.params || [] }));
  const urls = RPC_ENDPOINTS.slice();
  return new Promise((resolve, reject) => {
    const ctrls = [];
    const timers = [];
    let settled = false;
    let remaining = urls.length;
    let firstErr = null;
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      timers.forEach((t) => clearTimeout(t));
      ctrls.forEach((c) => { try { c.abort(); } catch (e) {} });
      fn(val);
    };
    const launch = (url, delay) => {
      const t = setTimeout(() => {
        if (settled) return;
        const ctrl = new AbortController();
        ctrls.push(ctrl);
        const timer = setTimeout(() => ctrl.abort(), timeout);
        timers.push(timer);
        fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: ctrl.signal
        }).then((res) => {
          if (!res.ok) throw new Error("RPC HTTP " + res.status);
          return res.json();
        }).then((j) => {
          if (!Array.isArray(j)) throw new Error("Unexpected RPC batch response");
          const map = {};
          j.forEach((item) => { if (item && item.id != null) map[item.id] = item; });
          const out = body.map((b) => {
            const item = map[b.id];
            if (!item || item.error) throw new Error((item && item.error && item.error.message) || "RPC batch error");
            if (item.result === undefined) throw new Error("Unexpected RPC response");
            const bm = b && b.method;
            if (bm === "eth_getTransactionReceipt" || bm === "eth_getBlockByNumber" || bm === "eth_getLogs") return item.result;
            if (typeof item.result !== "string") throw new Error("Unexpected RPC response");
            return item.result;
          });
          done(resolve, out);
        }).catch((err) => {
          if (!firstErr) firstErr = err;
          remaining--;
          if (remaining === 0) done(reject, firstErr || new Error("RPC unavailable"));
        });
      }, delay);
      timers.push(t);
    };
    if (!urls.length) { reject(new Error("No RPC endpoints configured")); return; }
    urls.forEach((url, i) => launch(url, Math.min(i * 180, 900)));
  });
}

function ethCallRpc(to, data, opts) {
  opts = opts || {};
  return beliefRpc("eth_call", [{ to: to, data: data }, "latest"], opts);
}

function _readBalCache() {
  try {
    const raw = localStorage.getItem(BAL_CACHE_KEY);
    const o = raw ? JSON.parse(raw) : {};
    return o && typeof o === "object" ? o : {};
  } catch (e) { return {}; }
}
function cachedBalance(addr) {
  if (!EVM.test(addr || "")) return null;
  const o = _readBalCache();
  const rec = o[String(addr).toLowerCase()];
  return rec && typeof rec.v === "number" ? rec.v : null;
}
function storeBalance(addr, val) {
  if (!EVM.test(addr || "") || typeof val !== "number" || !isFinite(val)) return;
  try {
    const o = _readBalCache();
    o[String(addr).toLowerCase()] = { v: val, at: Date.now() };
    const keys = Object.keys(o);
    if (keys.length > 60) {
      keys.sort((a, b) => o[a].at - o[b].at);
      keys.slice(0, keys.length - 60).forEach((k) => delete o[k]);
    }
    localStorage.setItem(BAL_CACHE_KEY, JSON.stringify(o));
  } catch (e) {}
}
async function fetchBalanceRpc(addr, contract) {
  const caddr = (contract && EVM.test(contract)) ? contract : CONFIG.contract;
  const data = "0x70a08231" + String(addr).toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const res = await ethCallRpc(caddr, data, {
    timeout: 5000,
    cacheKey: "bal:" + String(addr).toLowerCase() + ":" + caddr.toLowerCase(),
    ttl: 4000
  });
  const val = parseInt(res, 16) || 0;
  storeBalance(addr, val);
  return val;
}

/* ==========================================================
   Unified wallet layer — EIP-6963, legacy injected, WalletConnect
   - NEVER overwrites or wraps window.ethereum (extensions stay intact).
   - One shared account state for header, claim, stake, flip, swap.
   - Restores the connected account on reload via eth_accounts.
   - WalletConnect is lazy-loaded only on a user click.
   ========================================================== */
(function () {
  // v2.11.3 is the last line whose UMD bundle ships the official
  // WalletConnect QR modal (2.21.x requires @reown/appkit and fails).
  const WC_UMD_URL = "https://cdn.jsdelivr.net/npm/@walletconnect/ethereum-provider@2.11.3/dist/index.umd.js";
  const LS_LAST_WALLET = "belief_last_wallet_v1";
  const LS_LAST_ACCOUNT = "belief_last_account_v1";
  const LS_MANUAL_DISC = "belief_wallet_manual_disconnect_v1";
  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function withTimeout(promise, ms, message) {
    let timer = null;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message || "Wallet request timed out. Open your wallet app and try again.")), ms || 90000);
    });
    return Promise.race([Promise.resolve(promise), timeout]).finally(() => { if (timer) clearTimeout(timer); });
  }
  function friendlyWalletError(err) {
    const code = err && (err.code != null ? err.code : (err.data && err.data.originalError && err.data.originalError.code));
    const raw = String((err && (err.message || err.reason)) || "");
    if (code === 4001 || /user rejected|user denied|rejected the request|denied/i.test(raw)) return new Error("Wallet connection was cancelled in your wallet.");
    if (code === -32002 || /already pending|already processing/i.test(raw)) return new Error("A wallet request is already open — check your wallet extension or app and approve it.");
    if (code === 4900 || /disconnected/i.test(raw)) return new Error("Wallet is disconnected. Unlock your wallet and try again.");
    if (/no browser wallet|No wallet available/i.test(raw)) return new Error("No browser wallet detected. Open this page in MetaMask / Rabby / Trust wallet browser or use WalletConnect.");
    return new Error(raw || "Couldn’t connect your wallet. Please try again.");
  }
  const listeners = { accountsChanged: [], chainChanged: [], disconnect: [], connect: [], providersChanged: [] };
  const discovered = new Map();
  const wired = new WeakSet();
  let activeProvider = null;
  let activeMeta = null;
  let account = null;
  let chainId = null;
  let manualDisconnected = lsGet(LS_MANUAL_DISC) === "1";
  let connectInFlight = null;
  let restoreInFlight = null;
  let restoreDone = false;
  let wcProvider = null;
  let wcAdapter = null;
  let wcInitPromise = null;
  let wcScriptPromise = null;

  function emit(ev, payload) {
    (listeners[ev] || []).slice().forEach((fn) => { try { fn(payload); } catch (e) {} });
  }
  function on(ev, fn) { if (!listeners[ev]) listeners[ev] = []; listeners[ev].push(fn); return () => off(ev, fn); }
  function off(ev, fn) { if (listeners[ev]) listeners[ev] = listeners[ev].filter((x) => x !== fn); }

  function isUsableProvider(p) { return !!(p && typeof p.request === "function"); }
  function legacyProvider() {
    const p = window.ethereum;
    if (isUsableProvider(p) && !p.isBeliefRouter && !p.isWalletConnect) return p;
    return null;
  }
  function providerName(p) {
    if (!p) return "Browser wallet";
    if (p.isRabby) return "Rabby";
    if (p.isCoinbaseWallet) return "Coinbase Wallet";
    if (p.isTrust || p.isTrustWallet) return "Trust Wallet";
    if (p.isMetaMask) return "MetaMask";
    return "Browser wallet";
  }
  function detectInjected() {
    let last = "";
    try { last = localStorage.getItem(LS_LAST_WALLET) || ""; } catch (e) {}
    if (last && discovered.has(last)) return discovered.get(last);
    if (activeProvider && activeMeta && activeMeta.type !== "wc" && isUsableProvider(activeProvider)) {
      return { id: activeMeta.id || "injected", name: activeMeta.name || providerName(activeProvider), icon: activeMeta.icon || "", provider: activeProvider, type: "injected" };
    }
    const legacy = legacyProvider();
    if (legacy) return { id: "injected", name: providerName(legacy), icon: "", provider: legacy, type: "injected" };
    for (const e of discovered.values()) return e;
    return null;
  }
  function listProviders() {
    const out = [];
    const seen = new Set();
    discovered.forEach((e) => { if (!seen.has(e.provider)) { out.push(e); seen.add(e.provider); } });
    const legacy = legacyProvider();
    if (legacy && !seen.has(legacy)) out.push({ id: "legacy", name: providerName(legacy), icon: "", provider: legacy, type: "injected" });
    return out;
  }

  function wire(p) {
    if (!p || typeof p.on !== "function" || wired.has(p)) return;
    wired.add(p);
    try {
      p.on("accountsChanged", (accts) => {
        if (p !== activeProvider) return;
        const a = accts && accts[0] ? accts[0] : null;
        setAccount(a, true);
      });
      p.on("chainChanged", (id) => {
        if (p !== activeProvider) return;
        chainId = id;
        emit("chainChanged", id);
      });
      p.on("disconnect", (err) => {
        if (p !== activeProvider) return;
        setAccount(null, true);
        emit("disconnect", err);
      });
      p.on("connect", (info) => { if (p === activeProvider) emit("connect", info); });
    } catch (e) {}
  }
  function setAccount(a, shouldEmit) {
    const next = a || null;
    const changed = String(next || "").toLowerCase() !== String(account || "").toLowerCase();
    account = next;
    if (next) lsSet(LS_LAST_ACCOUNT, next);
    else if (changed) lsSet(LS_LAST_ACCOUNT, null);
    if (shouldEmit && (changed || next)) emit("accountsChanged", account ? [account] : []);
  }
  async function syncChain(provider) {
    if (!isUsableProvider(provider)) return;
    try {
      const cid = await withTimeout(provider.request({ method: "eth_chainId" }), 4000, "Chain check timed out");
      if (cid) { chainId = cid; emit("chainChanged", cid); }
    } catch (e) {}
  }
  function setActive(provider, meta) {
    activeProvider = provider;
    activeMeta = meta || { id: "wallet", name: providerName(provider), type: provider && provider.isWalletConnect ? "wc" : "injected", icon: "" };
    if (provider) wire(provider);
    try { if (activeMeta.id) localStorage.setItem(LS_LAST_WALLET, activeMeta.id); } catch (e) {}
  }

  // EIP-6963 discovery (all injected wallets announce themselves here)
  window.addEventListener("eip6963:announceProvider", (ev) => {
    const d = ev && ev.detail;
    if (!d || !d.info || !isUsableProvider(d.provider)) return;
    const key = d.info.rdns || d.info.uuid || d.info.name;
    if (!key) return;
    discovered.set(key, {
      id: d.info.rdns || d.info.uuid || key,
      uuid: d.info.uuid || "",
      rdns: d.info.rdns || "",
      name: d.info.name || "Browser wallet",
      icon: d.info.icon || "",
      provider: d.provider,
      type: "injected"
    });
    emit("providersChanged");
    // Some wallets only announce via EIP-6963 — silently restore an already
    // authorized account as soon as they appear (never prompts).
    if (!account && !manualDisconnected) {
      try {
        Promise.resolve(d.provider.request({ method: "eth_accounts" })).then((accts) => {
          if (!activeProvider && !account && accts && accts[0]) {
            const meta = discovered.get(key);
            setActive(d.provider, meta);
            setAccount(accts[0], true);
            syncChain(d.provider);
          }
        }).catch(() => {});
      } catch (e) {}
    }
  });
  try { window.dispatchEvent(new Event("eip6963:requestProvider")); } catch (e) {}

  // WalletConnect — lazy, user gesture only
  function loadWCScript() {
    if (window["@walletconnect/ethereum-provider"]) return Promise.resolve();
    if (wcScriptPromise) return wcScriptPromise;
    wcScriptPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = WC_UMD_URL;
      sc.async = true;
      sc.crossOrigin = "anonymous";
      sc.onload = () => resolve();
      sc.onerror = () => { wcScriptPromise = null; reject(new Error("Couldn’t load WalletConnect. Check your connection and try again.")); };
      document.head.appendChild(sc);
    });
    return wcScriptPromise;
  }
  function makeWCAdapter(p) {
    const ls = {};
    const ad = {
      isWalletConnect: true,
      isMetaMask: false,
      async request({ method, params }) {
        if (method === "eth_accounts") {
          if (!p.session) return [];
          try { return await p.request({ method: method, params: params }); } catch (e) { return []; }
        }
        if (method === "eth_chainId" || method === "net_version") {
          if (!p.session) return method === "eth_chainId" ? CONFIG.chainIdHex : String(CONFIG.chainId);
        }
        if (method === "eth_requestAccounts") {
          if (!p.session) {
            const accts = await p.connect();
            if (accts && accts.length) return accts;
          }
          return p.request({ method: method, params: params });
        }
        if (!p.session) await p.connect();
        return p.request({ method: method, params: params });
      },
      on(ev, fn) { (ls[ev] = ls[ev] || []).push(fn); return ad; },
      addListener(ev, fn) { return ad.on(ev, fn); },
      removeListener(ev, fn) { if (ls[ev]) ls[ev] = ls[ev].filter((x) => x !== fn); return ad; },
      off(ev, fn) { return ad.removeListener(ev, fn); },
      removeAllListeners(ev) { if (ev) delete ls[ev]; else Object.keys(ls).forEach((k) => delete ls[k]); return ad; },
      async disconnect() { try { await p.disconnect(); } catch (e) {} },
      _emit(ev, payload) { (ls[ev] || []).slice().forEach((fn) => { try { fn(payload); } catch (e) {} }); }
    };
    try {
      p.on("accountsChanged", (accts) => ad._emit("accountsChanged", accts || []));
      p.on("chainChanged", (id) => ad._emit("chainChanged", id));
      p.on("disconnect", (err) => ad._emit("disconnect", err));
      p.on("connect", (info) => ad._emit("connect", info));
    } catch (e) {}
    return ad;
  }
  async function initWalletConnect() {
    if (wcAdapter) return wcAdapter;
    if (wcInitPromise) return wcInitPromise;
    const projectId = String(CONFIG.walletConnectProjectId || "").trim();
    if (!projectId) throw new Error("WalletConnect Project ID is not configured.");
    wcInitPromise = (async () => {
      await loadWCScript();
      const pkg = window["@walletconnect/ethereum-provider"] || {};
      const EthereumProvider = pkg.EthereumProvider || pkg.default;
      if (!EthereumProvider || typeof EthereumProvider.init !== "function") throw new Error("WalletConnect failed to load.");
      const origin = (location.origin && /^https?:/i.test(location.origin)) ? location.origin : "https://belief.local";
      const provider = await EthereumProvider.init({
        projectId: projectId,
        optionalChains: [CONFIG.chainId],
        rpcMap: { [CONFIG.chainId]: CONFIG.rpcUrl },
        showQrModal: true,
        metadata: {
          name: "BELIEF",
          description: "BELIEF — holder verification on Robinhood Chain. Read-only balance checks; never asks for a seed phrase, private key, or signature.",
          url: origin,
          icons: []
        }
      });
      wcProvider = provider;
      wcAdapter = makeWCAdapter(provider);
      return wcAdapter;
    })();
    try { return await wcInitPromise; }
    catch (err) { wcInitPromise = null; wcScriptPromise = null; throw err; }
  }

  async function connect(provider, meta) {
    if (!isUsableProvider(provider)) throw friendlyWalletError(new Error("No wallet available."));
    if (connectInFlight) return connectInFlight;
    const _connectPromise = (async () => {
      try {
        const accts = await withTimeout(provider.request({ method: "eth_requestAccounts" }), 120000, "Wallet connection timed out. Open your wallet app, approve the connection and try again.");
        const acct = accts && accts[0] ? accts[0] : null;
        if (!acct) throw new Error("No account returned. Unlock your wallet and try again.");
        manualDisconnected = false;
        lsSet(LS_MANUAL_DISC, null);
        setActive(provider, meta);
        setAccount(acct, true);
        await syncChain(provider);
        restoreDone = true;
        return acct;
      } catch (err) {
        throw friendlyWalletError(err);
      }
    })();
    connectInFlight = _connectPromise;
    _connectPromise.then(() => { if (connectInFlight === _connectPromise) connectInFlight = null; }, () => { if (connectInFlight === _connectPromise) connectInFlight = null; });
    return _connectPromise;
  }
  async function connectInjected() {
    const e = detectInjected();
    if (!e) throw friendlyWalletError(new Error("No browser wallet detected. Open this page in MetaMask / Rabby / Trust wallet browser."));
    return connect(e.provider, e);
  }
  async function connectWalletConnect(onStatus) {
    if (onStatus) onStatus("Loading WalletConnect…");
    const ad = await initWalletConnect();
    if (onStatus) onStatus("Scan the QR code or open your wallet app…");
    return connect(ad, { id: "wc", name: "WalletConnect", type: "wc", icon: "" });
  }
  async function disconnect() {
    const p = activeProvider;
    const meta = activeMeta;
    if (p) {
      try {
        if (meta && meta.type === "wc") {
          if (typeof p.disconnect === "function") await p.disconnect();
        } else if (typeof p.request === "function") {
          try { await p.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }); } catch (e) {}
        }
      } catch (e) {}
    }
    manualDisconnected = true;
    lsSet(LS_MANUAL_DISC, "1");
    activeProvider = null;
    activeMeta = null;
    chainId = null;
    account = null;
    lsSet(LS_LAST_ACCOUNT, null);
    emit("accountsChanged", []);
    emit("disconnect", null);
  }
  function getProvider() {
    if (activeProvider && isUsableProvider(activeProvider)) return activeProvider;
    const e = detectInjected();
    if (e && isUsableProvider(e.provider)) return e.provider;
    if (wcAdapter) return wcAdapter;
    return null;
  }
  function getAccount() { return account; }
  function getMeta() { return activeMeta; }
  function restore() {
    if (manualDisconnected) return Promise.resolve(null);
    if (account && activeProvider) return Promise.resolve(account);
    if (restoreInFlight) return restoreInFlight;
    const _restorePromise = (async () => {
        const lastWallet = lsGet(LS_LAST_WALLET);
        // Build candidate injected providers, preferring the last wallet used.
        const cands = [];
        const seen = new Set();
        const add = (entry) => {
          if (!entry || !entry.provider || !isUsableProvider(entry.provider) || seen.has(entry.provider)) return;
          seen.add(entry.provider);
          cands.push(entry);
        };
        if (lastWallet && discovered.has(lastWallet)) add(discovered.get(lastWallet));
        const legacy = legacyProvider();
        if (legacy) add({ id: "injected", name: providerName(legacy), icon: "", provider: legacy, type: "injected" });
        discovered.forEach((entry) => add(entry));
        // Sort last-used wallet to the front when present.
        if (lastWallet) {
          cands.sort((a, b) => (String(a.id) === lastWallet ? -1 : 0) - (String(b.id) === lastWallet ? -1 : 0));
        }
        for (const e of cands) {
          if (account && activeProvider) break;
          wire(e.provider);
          try {
            const accts = await withTimeout(e.provider.request({ method: "eth_accounts" }), 2500, "silent check");
            if (accts && accts[0]) {
              setActive(e.provider, e);
              setAccount(accts[0], true);
              await syncChain(e.provider);
              restoreDone = true;
              return accts[0];
            }
          } catch (err) { /* try next provider */ }
        }
        // WalletConnect: restore silently only if a prior WC session exists.
        if (lastWallet === "wc" && !account) {
          try {
            const hasWC = Object.keys(localStorage).some((k) => /^wc@|walletconnect/i.test(k));
            if (hasWC) {
              const ad = await withTimeout(initWalletConnect(), 7000, "WalletConnect restore timed out");
              const accts = await withTimeout(ad.request({ method: "eth_accounts" }), 3000, "WalletConnect check timed out");
              if (accts && accts[0]) {
                setActive(ad, { id: "wc", name: "WalletConnect", type: "wc", icon: "" });
                setAccount(accts[0], true);
                await syncChain(ad);
                restoreDone = true;
                return accts[0];
              }
            }
          } catch (err) { /* ignore — user can reconnect manually */ }
        }
        return null;
    })();
    restoreInFlight = _restorePromise;
    _restorePromise.then(() => { if (restoreInFlight === _restorePromise) restoreInFlight = null; }, () => { if (restoreInFlight === _restorePromise) restoreInFlight = null; });
    return _restorePromise;
  }
  function scheduleRestore() {
    if (manualDisconnected) return;
    const delays = [0, 250, 800, 1800, 3500, 6500];
    delays.forEach((d) => setTimeout(() => { if (!account && !manualDisconnected) restore().catch(() => {}); }, d));
  }
  try { window.addEventListener("ethereum#initialized", () => { if (!account && !manualDisconnected) restore().catch(() => {}); }); } catch (e) {}
  try {
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !account && !manualDisconnected) restore().catch(() => {}); });
    window.addEventListener("focus", () => { if (!account && !manualDisconnected) restore().catch(() => {}); });
    window.addEventListener("pageshow", () => { if (!account && !manualDisconnected) restore().catch(() => {}); });
  } catch (e) {}

  const api = {
    on: on,
    off: off,
    onAccount: (fn) => on("accountsChanged", fn),
    getProvider: getProvider,
    getAccount: getAccount,
    getMeta: getMeta,
    listProviders: listProviders,
    detectInjected: detectInjected,
    initWalletConnect: initWalletConnect,
    connect: connect,
    connectInjected: connectInjected,
    connectWalletConnect: connectWalletConnect,
    disconnect: disconnect,
    restore: restore,
    _setAccount: (a) => setAccount(a, true)
  };
  api.getLastAccount = () => lsGet(LS_LAST_ACCOUNT);
  window.BeliefWallet = api;
  window.__beliefWC = { init: initWalletConnect, get provider() { return wcProvider; }, available: true };
  scheduleRestore();
})();

function beliefEth() {
  return (window.BeliefWallet && window.BeliefWallet.getProvider && window.BeliefWallet.getProvider()) ||
    (window.ethereum && typeof window.ethereum.request === "function" ? window.ethereum : null);
}

/* ==========================================================
   Embedded art + reel (do not edit)
   ========================================================== */
const ART = [{"name":"BELIEF #902","tier":"Legendary","src":"art-1.jpeg"},{"name":"BELIEF #653","tier":"Legendary","src":"art-2.jpeg"},{"name":"BELIEF #163","tier":"Rare","src":"art-3.jpeg"},{"name":"BELIEF #212","tier":"Uncommon","src":"art-4.jpeg"},{"name":"BELIEF #1990","tier":"Common","src":"art-5.jpeg"},{"name":"BELIEF #477","tier":"Common","src":"art-6.jpeg"},{"name":"BELIEF #328","tier":"Uncommon","src":"art-7.jpeg"},{"name":"BELIEF #985","tier":"Legendary","src":"art-8.jpeg"}];
const REEL_MP4 = "reel.mp4";
const REEL_WEBM = "reel.webm";

/* ==========================================================
   Shared helpers
   ========================================================== */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EVM = /^0x[a-fA-F0-9]{40}$/;
const SOL_ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SOL_RPCS = ["https://solana.leorpc.com/?api_key=FREE", "https://solana-rpc.publicnode.com", "https://solana.publicnode.com", "https://solana.drpc.org", "https://api.mainnet-beta.solana.com"];
function isSolanaAddr(a) { return SOL_ADDR.test(String(a || "").trim()); }
async function solRpc(method, params, timeout) {
  let lastErr = null;
  for (let round = 0; round < 2; round++) {
    for (const url of SOL_RPCS) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeout || 8000);
      try {
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: ctrl.signal });
        if (res.status === 429 || res.status === 403 || res.status >= 500) { lastErr = new Error("RPC " + res.status); continue; }
        if (!res.ok) { lastErr = new Error("Solana RPC HTTP " + res.status); continue; }
        const j = await res.json();
        if (j && j.error) { lastErr = new Error(j.error.message || "Solana RPC error"); continue; }
        return j && j.result;
      } catch (e) { lastErr = e; }
      finally { clearTimeout(timer); }
    }
    if (round === 0) await new Promise((r) => setTimeout(r, 300));
  }
  throw lastErr || new Error("Solana RPC unavailable");
}
async function fetchSolanaNfts(owner, mintFilter) {
  const TOKEN_PROG = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
  const r = await solRpc("getTokenAccountsByOwner", [owner, { programId: TOKEN_PROG }, { encoding: "jsonParsed" }], 9000);
  const accounts = (r && r.value) || [];
  const mints = [];
  for (const acc of accounts) {
    const info = acc && acc.account && acc.account.data && acc.account.data.parsed && acc.account.data.parsed.info;
    if (!info || !info.mint) continue;
    const dec = Number(info.tokenAmount && info.tokenAmount.decimals);
    const amt = Number(info.tokenAmount && info.tokenAmount.uiAmount);
    if (dec !== 0 || amt !== 1) continue;
    if (mintFilter && info.mint !== mintFilter) continue;
    mints.push(info.mint);
  }
  return mints;
}
const X_HANDLE = /^@?[A-Za-z0-9_]{2,15}$/;
const K_SETTINGS = "belief_v2_settings";
const K_CLAIMS = "belief_v2_claims";
const K_UNLOCK = "belief_v2_admin_unlocked"; // stores the admin session token (not the password)
function adminToken() { try { return sessionStorage.getItem(K_UNLOCK) || ""; } catch (e) { return ""; } }
async function adminApi(params) {
  const p = Object.assign({}, params, { token: adminToken() });
  const r = await jsonp(p, 60000);
  if (r && r.ok === false && r.error === "unauthorized") {
    try { sessionStorage.removeItem(K_UNLOCK); } catch (e) {}
    throw new Error("Session expired — please unlock the admin again.");
  }
  if (r && r.ok) { try { if (window.beliefClearPublicCache) window.beliefClearPublicCache(); } catch (e) {} }
  return r;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fmt(n) { return Number(n).toLocaleString("en-US"); }
function normHandle(v) { return "@" + String(v || "").trim().replace(/^@+/, "").toLowerCase(); }
function shortAddr(a) { return a.length > 14 ? a.slice(0, 6) + "…" + a.slice(-4) : a; }
function ownerWallet() {
  try { const v = localStorage.getItem("belief_owner_wallet") || ""; if (EVM.test(v.trim())) return v.trim().toLowerCase(); } catch (e) {}
  if (typeof currentSettings !== "undefined" && currentSettings && EVM.test(String(currentSettings.ownerWallet || ""))) return String(currentSettings.ownerWallet).trim().toLowerCase();
  const c = (CONFIG.ownerWallet || CONFIG.treasuryWallet || "");
  return EVM.test(c) ? c.toLowerCase() : c;
}

// Swap records can arrive from the backend with multi-token IDs concatenated
// (e.g. "194221592162" instead of "1942,2159,2162"). Recover the real IDs from
// the human-readable note ("player gives #…", "send BELIEF #…") when that happens.
function swapIdsFromRecord(raw, note, role) {
  const text = String(raw == null ? "" : raw).trim();
  const parseList = (str) => String(str || "").split(/[^0-9]+/).map((x) => x.trim()).filter(Boolean);
  if (text.indexOf(",") >= 0 || text.indexOf("|") >= 0 || text.indexOf(" ") >= 0) {
    const list = parseList(text);
    if (list.length) return list;
  }
  const n = String(note || "");
  const patterns = role === "give"
    ? [/player gives\s+([#0-9+\s]+)/i, /gives\s+([#0-9+\s]+)/i]
    : [/send(?:\s+you)?\s+BELIEF\s+([#0-9+\s]+)/i, /send\s+([#0-9+\s]+)/i];
  for (const re of patterns) {
    const m = n.match(re);
    if (m) {
      const list = parseList(m[1]);
      if (list.length) return list;
    }
  }
  const direct = parseList(text);
  // Last resort: IDs are 1..2222, so a long unseparated string is usually
  // 4-digit token IDs stuck together (e.g. 194221592162 -> 1942,2159,2162).
  if (direct.length === 1 && /^\d{5,}$/.test(direct[0]) && direct[0].length % 4 === 0) {
    const chunks = [];
    for (let i = 0; i < direct[0].length; i += 4) {
      const n = Number(direct[0].slice(i, i + 4));
      if (n < 1 || n > 2222) return direct;
      chunks.push(String(n));
    }
    return chunks;
  }
  return direct;
}
function swapIdsLabel(list) {
  return (list || []).map((t) => "#" + esc(t)).join(" + ");
}
function readLocal(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function writeLocal(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} }
function clone(o) { return JSON.parse(JSON.stringify(o)); }

/* ==========================================================
   Minimal .xlsx (Office Open XML) writer — no external library.
   Produces a real stored-ZIP workbook that opens natively in Google Sheets,
   Excel and LibreOffice. Used by Admin/Manager "Export for Google Sheets".
   ========================================================== */
function _xlsxUtf8(str) {
  str = String(str == null ? "" : str);
  var out = [];
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
      var c2 = str.charCodeAt(i + 1);
      if (c2 >= 0xDC00 && c2 <= 0xDFFF) { c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00); i++; }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F));
    else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
    else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 0x3F), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
  }
  return new Uint8Array(out);
}
var _xlsxCrcTable = null;
function _xlsxCrc32(bytes) {
  if (!_xlsxCrcTable) {
    _xlsxCrcTable = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      _xlsxCrcTable[n] = c >>> 0;
    }
  }
  var crc = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i++) crc = _xlsxCrcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function _xlsxEsc(v) {
  return String(v == null ? "" : v)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function _xlsxColName(i) {
  var s = "";
  i = Number(i) || 0;
  do { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; } while (i >= 0);
  return s;
}
function _xlsxZip(files) {
  // files: [{ name, data: Uint8Array }] -> Uint8Array (stored / method 0, UTF-8 names)
  var now = new Date();
  var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  var yr = Math.max(1980, now.getFullYear());
  var dosDate = (((yr - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  var chunks = [], central = [], offset = 0;
  function u16(n) { return [n & 255, (n >>> 8) & 255]; }
  function u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
  files.forEach(function (f) {
    var name = _xlsxUtf8(f.name), data = f.data, crc = _xlsxCrc32(data);
    var lh = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(dosTime), u16(dosDate), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
    chunks.push(new Uint8Array(lh), name, data);
    var cd = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(dosTime), u16(dosDate), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset));
    central.push(new Uint8Array(cd), name);
    offset += lh.length + name.length + data.length;
  });
  var cdStart = offset, cdSize = 0;
  central.forEach(function (c) { cdSize += c.length; });
  var eocd = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdSize), u32(cdStart), u16(0)));
  var total = cdStart + cdSize + eocd.length;
  var out = new Uint8Array(total), pos = 0;
  chunks.concat(central, [eocd]).forEach(function (c) { out.set(c, pos); pos += c.length; });
  return out;
}
function beliefXlsxBlob(sheetName, columns, rows, opts) {
  var cols = Array.isArray(columns) ? columns : [];
  var body = Array.isArray(rows) ? rows : [];
  var safeSheet = String(sheetName || "Wallets").replace(/[\[\]:*?\/\\]/g, " ").trim().slice(0, 31) || "Wallets";
  var cellXml = function (ci, ri, val, style) {
    return '<c r="' + _xlsxColName(ci) + ri + '"' + (style ? ' s="' + style + '"' : '') + ' t="inlineStr"><is><t xml:space="preserve">' + _xlsxEsc(val) + '</t></is></c>';
  };
  var colXml = '<cols>' + cols.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (Number(c.width) || 18) + '" customWidth="1"/>'; }).join("") + '</cols>';
  var rowsXml = "";
  var rowNum = 1;
  if (!(opts && opts.noHeader)) {
    rowsXml += '<row r="1">' + cols.map(function (c, i) { return cellXml(i, 1, c.label, 1); }).join("") + '</row>';
    rowNum = 2;
  }
  body.forEach(function (r) {
    var rn = rowNum++;
    if (r && r.blank) { rowsXml += '<row r="' + rn + '"/>'; return; }
    if (r && r.section) {
      rowsXml += '<row r="' + rn + '">' + cellXml(0, rn, r.section, 2) + '</row>';
      return;
    }
    if (r && r.header) {
      rowsXml += '<row r="' + rn + '">' + cols.map(function (c, ci) { return cellXml(ci, rn, r.header[ci] != null ? r.header[ci] : "", 1); }).join("") + '</row>';
      return;
    }
    rowsXml += '<row r="' + rn + '">' + cols.map(function (c, ci) { return cellXml(ci, rn, r && r[ci] != null ? r[ci] : "", 0); }).join("") + '</row>';
  });
  var sheetXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    colXml + '<sheetData>' + rowsXml + '</sheetData></worksheet>';
  var workbookXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="' + _xlsxEsc(safeSheet) + '" sheetId="1" r:id="rId1"/></sheets></workbook>';
  var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';
  var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
    '</Relationships>';
  var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    '</Types>';
  var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';
  var coreXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dc:creator>BELIEF</dc:creator><cp:lastModifiedBy>BELIEF</cp:lastModifiedBy></cp:coreProperties>';
  var appXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
    '<Application>BELIEF</Application></Properties>';
  var files = [
    { name: "[Content_Types].xml", data: _xlsxUtf8(contentTypes) },
    { name: "_rels/.rels", data: _xlsxUtf8(rootRels) },
    { name: "docProps/core.xml", data: _xlsxUtf8(coreXml) },
    { name: "docProps/app.xml", data: _xlsxUtf8(appXml) },
    { name: "xl/workbook.xml", data: _xlsxUtf8(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", data: _xlsxUtf8(wbRels) },
    { name: "xl/styles.xml", data: _xlsxUtf8(stylesXml) },
    { name: "xl/worksheets/sheet1.xml", data: _xlsxUtf8(sheetXml) }
  ];
  var bytes = _xlsxZip(files);
  return new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
/* Sectioned export helpers: when category = ALL, wallets are grouped as
   "GTD Wallets" first, then "FCFS Wallets" (and "Spot Wallets" if present). */
function beliefExportSectionsCsv(groups, columns, csvCellFn) {
  var cell = csvCellFn || function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
  var headerLine = columns.map(function (c) { return cell(c.label); }).join(",");
  var lines = [];
  (groups || []).forEach(function (g, gi) {
    if (gi) lines.push("");
    lines.push(g.title);
    lines.push(headerLine);
    (g.rows || []).forEach(function (r) {
      lines.push(columns.map(function (c) { return cell(r[c.key]); }).join(","));
    });
  });
  return lines.join("\r\n");
}
function beliefExportSectionsXlsxRows(groups, columns) {
  var out = [];
  (groups || []).forEach(function (g, gi) {
    if (gi) out.push({ blank: true });
    out.push({ section: g.title });
    out.push({ header: columns.map(function (c) { return c.label; }) });
    (g.rows || []).forEach(function (r) {
      out.push(columns.map(function (c) { return r[c.key] != null ? r[c.key] : ""; }));
    });
  });
  return out;
}
/* ---------- Google Sheets link export (backend action: createWalletSheet) ---------- */
function beliefSheetUrlSafe(url) {
  try {
    var u = new URL(String(url));
    if (u.protocol === "https:" && /(^|\.)google\.com$/i.test(u.hostname)) return u.href;
  } catch (e) {}
  return "";
}
function beliefSheetLinkMissingAction(res, err) {
  var raw = String((res && (res.error || res.message)) || (err && err.message) || "").toLowerCase();
  return /unknown action|invalid action|unsupported action|unrecognized action|action.*(?:not|un).*(?:found|recognized|supported|implemented)|createwalletsheet|not implemented/.test(raw);
}
function beliefSheetMissingActionMessage(raw) {
  var hint = "The Google Sheets function is not set up yet on the backend. Paste apps-script-export-sheet.gs into Apps Script (add the new createWalletSheet function and the one-line doPost router entry), deploy a new version, then try again. CSV export still works in the meantime.";
  return hint + (raw ? " (Backend said: " + raw + ")" : "");
}
async function beliefCreateWalletSheet(payload) {
  var body = Object.assign({ action: "createWalletSheet" }, payload || {});
  var res;
  try { res = await postBackend(body, 90000); }
  catch (e) {
    if (beliefSheetLinkMissingAction(null, e)) {
      throw new Error(beliefSheetMissingActionMessage(String((e && e.message) || e)));
    }
    throw e;
  }
  if (!res || res.ok !== true) {
    var raw = String((res && (res.error || res.message)) || "").trim();
    if (beliefSheetLinkMissingAction(res, null) || !raw) {
      throw new Error(beliefSheetMissingActionMessage(raw));
    }
    throw new Error(raw);
  }
  var url = beliefSheetUrlSafe(res.url);
  if (!url) throw new Error("The backend did not return a valid Google Sheets link.");
  return { url: url, id: String(res.id || ""), title: String(res.title || (payload && payload.title) || "") };
}
function beliefShowSheetLink(el, url, message) {
  if (!el) return;
  var safe = beliefSheetUrlSafe(url);
  el.className = "msg show ok";
  el.innerHTML = "";
  el.removeAttribute("data-sheet-url");
  if (!safe) { el.textContent = "The backend did not return a valid Google Sheets link."; el.className = "msg show err"; return; }
  el.setAttribute("data-sheet-url", safe);
  var box = document.createElement("div");
  box.style.cssText = "padding:12px 14px;border:1px solid rgba(0,0,0,.12);border-radius:12px;background:rgba(0,0,0,.02);text-align:left";
  var head = document.createElement("div");
  head.style.cssText = "font-size:12.5px;font-weight:700;margin-bottom:8px";
  head.textContent = String(message || "Google Sheet ready:").replace(/:\s*$/, "");
  box.appendChild(head);
  var row = document.createElement("div");
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
  var a = document.createElement("a");
  a.href = safe;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = safe;
  a.style.cssText = "font-size:12.5px;font-weight:600;word-break:break-all;flex:1 1 220px;text-decoration:underline";
  row.appendChild(a);
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-ghost btn-sm";
  btn.textContent = "Copy link";
  btn.addEventListener("click", function () {
    var done = function () { btn.textContent = "Copied!"; setTimeout(function () { btn.textContent = "Copy link"; }, 1200); };
    var fallback = function () { try { window.prompt("Copy Google Sheets link:", safe); } catch (e) {} };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        var p = navigator.clipboard.writeText(safe);
        if (p && typeof p.then === "function") p.then(done, fallback); else done();
        return;
      }
    } catch (e) {}
    fallback();
  });
  row.appendChild(btn);
  box.appendChild(row);
  var note = document.createElement("div");
  note.className = "copy-hint";
  note.style.marginTop = "8px";
  note.textContent = "Anyone with the link can view";
  box.appendChild(note);
  el.appendChild(box);
}
function beliefShowSheetError(el, err, onCsv) {
  var raw = String((err && err.message) || err || "Couldn’t create the Google Sheet.").trim();
  var hint = "The Google Sheets function is not set up yet on the backend. Paste apps-script-export-sheet.gs into Apps Script (add the new createWalletSheet function and the one-line doPost router entry), deploy a new version, then try again.";
  var msg = raw.indexOf("not set up yet on the backend") !== -1 ? raw : hint + (raw ? " (" + raw + ")" : "");
  if (!el) return msg;
  el.className = "msg show err";
  el.innerHTML = "";
  el.removeAttribute("data-sheet-url");
  var t = document.createElement("div");
  t.textContent = msg;
  el.appendChild(t);
  if (typeof onCsv === "function") {
    var row = document.createElement("div");
    row.style.marginTop = "10px";
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-dark btn-sm";
    b.textContent = "Download CSV instead";
    b.addEventListener("click", onCsv);
    row.appendChild(b);
    el.appendChild(row);
  }
  return msg;
}

async function jsonp(params, timeoutMs) {
  if (!CONFIG.endpoint) throw new Error("no-endpoint");
  const flat = {};
  Object.keys(params || {}).forEach((k) => {
    const v = params[k];
    if (v === undefined || v === null) return;
    flat[k] = Array.isArray(v) ? v.join(" | ") : (typeof v === "object" ? JSON.stringify(v) : String(v));
  });
  // Cache-bust via a query param only. Do NOT pass fetch `cache: "no-store"` here:
  // browsers add Cache-Control/Pragma request headers, which trigger a CORS
  // preflight that Google Apps Script does not allow (breaks all backend reads).
  flat._ts = String(Date.now());
  const qs = new URLSearchParams(flat);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 20000);
  try {
    const res = await fetch(CONFIG.endpoint + (CONFIG.endpoint.indexOf("?") === -1 ? "?" : "&") + qs.toString(), { method: "GET", signal: ctrl.signal });
    if (!res.ok) throw new Error("Backend HTTP " + res.status);
    const txt = await res.text();
    try { return JSON.parse(txt); } catch { var snip = String(txt || "").replace(/\s+/g, " ").slice(0, 140); throw new Error("Backend error: " + (snip || "unexpected response")); }
  } catch (e) {
    if (e && (e.name === "AbortError" || /abort/i.test(String(e.message || "")))) {
      throw new Error("The server took too long to respond (timeout after " + Math.round((timeoutMs || 20000) / 1000) + "s). Please try again.");
    }
    throw e;
  } finally { clearTimeout(timer); }
}

/* ==========================================================
   Shared public read cache + request de-duplication
   Apps Script takes ~1-3s per call and has tight concurrency limits.
   The ticker, home page and route views all ask for the same public data:
   share one in-flight request, keep short-lived memory + localStorage copies
   so pages paint instantly, and revalidate quietly in the background.
   ========================================================== */
const PUBLIC_READ_DEFS = {
  getSettings:         { ttl: 30000, ls: "belief_cache_settings_v2",      timeout: 15000 },
  listAnnouncements:   { ttl: 30000, ls: "belief_cache_announcements_v2", timeout: 15000 },
  listPublicCampaigns: { ttl: 45000, ls: "belief_cache_campaigns_v2",    timeout: 15000 },
  publicPointsStats:   { ttl: 60000, ls: "belief_public_points_v1",      timeout: 8000 },
  stats:               { ttl: 15000, ls: "belief_cache_stats_v2",        timeout: 15000 }
};
const _publicReadMem = new Map();
function _publicReadKey(action, params) {
  return action + ":" + String((params && params.visitorId) || "");
}
function beliefReadStored(action) {
  const def = PUBLIC_READ_DEFS[action];
  if (!def || !def.ls) return null;
  try {
    const raw = localStorage.getItem(def.ls);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || typeof o !== "object") return null;
    if (o.value && typeof o.value === "object") return o.value;
    return o;
  } catch (e) { return null; }
}
function beliefWriteStored(action, value) {
  const def = PUBLIC_READ_DEFS[action];
  if (!def || !def.ls) return;
  try { localStorage.setItem(def.ls, JSON.stringify({ at: Date.now(), value: value })); } catch (e) {}
}
function beliefClearPublicCache(action) {
  if (action) {
    const def = PUBLIC_READ_DEFS[action];
    if (def && def.ls) { try { localStorage.removeItem(def.ls); } catch (e) {} }
    Array.from(_publicReadMem.keys()).forEach((k) => { if (k.indexOf(action + ":") === 0) _publicReadMem.delete(k); });
    return;
  }
  _publicReadMem.clear();
  Object.keys(PUBLIC_READ_DEFS).forEach((a) => {
    const d = PUBLIC_READ_DEFS[a];
    if (d.ls) { try { localStorage.removeItem(d.ls); } catch (e) {} }
  });
}
function beliefPublicRead(action, params, opts) {
  opts = opts || {};
  const def = PUBLIC_READ_DEFS[action] || { ttl: 0, timeout: 15000 };
  const key = _publicReadKey(action, params);
  const now = Date.now();
  const entry = _publicReadMem.get(key);
  if (entry && entry.promise) return entry.promise;
  const ttl = opts.ttlMs != null ? opts.ttlMs : def.ttl;
  if (!opts.force && entry && entry.value && (now - entry.at) < ttl) {
    return Promise.resolve(entry.value);
  }
  const req = Object.assign({}, params || {}, { action: action });
  const attempt = (n) => jsonp(req, opts.timeoutMs || def.timeout).then((r) => {
    if (r && r.ok) return r;
    throw new Error((r && r.error) || "Request failed");
  }).catch((err) => {
    if (/no-endpoint/.test(String((err && err.message) || ""))) throw err;
    if (n < 1) return new Promise((res) => setTimeout(res, 650)).then(() => attempt(n + 1));
    throw err;
  });
  const p = attempt(0).then((r) => {
    const prev = _publicReadMem.get(key);
    if (prev && prev.promise === p) _publicReadMem.set(key, { at: Date.now(), value: r, promise: null });
    beliefWriteStored(action, r);
    return r;
  }).catch((err) => {
    const prev = _publicReadMem.get(key);
    if (prev && prev.promise === p) {
      if (prev.value) _publicReadMem.set(key, { at: prev.at || 0, value: prev.value, promise: null });
      else _publicReadMem.delete(key);
    }
    throw err;
  });
  _publicReadMem.set(key, { at: entry ? entry.at : 0, value: entry ? entry.value : null, promise: p });
  return p;
}
function beliefCachePublicValue(action, value, params) {
  // Update a cached public read after a successful mutation (e.g. reaction/reply).
  const key = _publicReadKey(action, params);
  _publicReadMem.set(key, { at: Date.now(), value: value, promise: null });
  beliefWriteStored(action, value);
}
function beliefVisitorId() {
  const K = "belief_visitor_id";
  let v = "";
  try { v = localStorage.getItem(K) || ""; } catch (e) {}
  if (!v || v.length < 8) {
    try { const m = document.cookie.match(/(?:^|; )belief_visitor_id=([^;]+)/); if (m) v = decodeURIComponent(m[1]); } catch (e) {}
  }
  if (!v || v.length < 8) {
    v = "v-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem(K, v); } catch (e) {}
    try { document.cookie = K + "=" + encodeURIComponent(v) + "; path=/; max-age=" + (400 * 24 * 3600) + "; SameSite=Lax"; } catch (e) {}
  }
  return v;
}
try {
  window.beliefPublicRead = beliefPublicRead;
  window.beliefReadStored = beliefReadStored;
  window.beliefClearPublicCache = beliefClearPublicCache;
  window.beliefCachePublicValue = beliefCachePublicValue;
  window.beliefVisitorId = beliefVisitorId;
} catch (e) {}

async function postToBackend(payload) {
  if (!CONFIG.endpoint) return { ok: true };
  return backendAction(payload);
}

/* POST JSON to the Apps Script web app. Large payloads (image uploads, settings
   with logos) cannot travel in a GET query string — Google rejects long URLs,
   which used to surface as "check your connection". POST avoids that limit.
   Falls back to the old GET path when a browser blocks cross-origin POST. */
async function postBackend(params, timeoutMs) {
  if (!CONFIG.endpoint) throw new Error("no-endpoint");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 45000);
  try {
    // Keep this a CORS "simple" request: no cache option (it adds non-safelisted
    // Cache-Control/Pragma headers and triggers a preflight Apps Script rejects).
    const bust = (CONFIG.endpoint.indexOf("?") === -1 ? "?" : "&") + "_ts=" + Date.now();
    const res = await fetch(CONFIG.endpoint + bust, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(params || {}),
      signal: ctrl.signal,
      redirect: "follow"
    });
    if (!res.ok) throw new Error("Backend HTTP " + res.status);
    const txt = await res.text();
    let j;
    try { j = JSON.parse(txt); } catch (e) { throw new Error("Backend error: " + String(txt || "").replace(/\s+/g, " ").slice(0, 120)); }
    return j;
  } catch (e) {
    if (e && (e.name === "AbortError" || /abort/i.test(String(e.message || "")))) {
      throw new Error("The server took too long to respond. Please try again.");
    }
    throw e;
  } finally { clearTimeout(timer); }
}
const _backendReadCache = new Map();
const _BACKEND_READ_TTL = {
  adminDiscordChannels: 600000, managerDiscordChannels: 600000,
  adminDiscordRoles: 600000, managerDiscordRoles: 600000,
  adminDiscordGuilds: 120000, managerDiscordGuilds: 120000,
  discordStatus: 60000
};
function clearBackendReadCache() {
  _backendReadCache.clear();
  try { if (window.beliefClearReadCache) window.beliefClearReadCache(); } catch (e) {}
  try { if (window.beliefClearPublicCache) window.beliefClearPublicCache(); } catch (e) {}
}
async function backendAction(params, timeoutMs) {
  if (!CONFIG.endpoint) return { ok: true };
  const act = params && params.action;
  const ttl = _BACKEND_READ_TTL[act] || 0;
  if (ttl) {
    const key = act + ":" + (params.guildId || "") + ":" + (params.panelRole || "");
    const hit = _backendReadCache.get(key);
    if (hit && (Date.now() - hit.at) < ttl) return hit.value;
    const val = await backendActionRaw(params, timeoutMs);
    if (val && val.ok) _backendReadCache.set(key, { at: Date.now(), value: val });
    return val;
  }
  return backendActionRaw(params, timeoutMs);
}
async function backendActionRaw(params, timeoutMs) {
  const done = (r) => { try { if (window.beliefClearReadCache) window.beliefClearReadCache(); } catch (e) {} return r; };
  try { return done(await postBackend(params, timeoutMs)); }
  catch (e) {
    // Only fall back to GET for small payloads; a base64 image cannot fit in a URL.
    const size = JSON.stringify(params || {}).length;
    if (size > 6000) throw e;
    return done(await jsonp(params, timeoutMs));
  }
}

/* ---------- settings (shared by claim + admin) ---------- */
function normalizeProjects(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((p) => p && typeof p === "object" && String(p.name || "").trim()).map((p, i) => ({
    id: String(p.id || ("project-" + (i + 1))).replace(/[^A-Za-z0-9_-]/g, "-"),
    name: String(p.name).trim(),
    description: String(p.description || ""),
    status: ["live", "soon", "ended"].indexOf(String(p.status || "").toLowerCase()) >= 0 ? String(p.status).toLowerCase() : "soon",
    gtdCap: Math.max(0, Math.floor(Number(p.gtdCap) || 0)),
    fcfsCap: Math.max(0, Math.floor(Number(p.fcfsCap) || 0)),
    url: String(p.url || ""),
    logo: String(p.logo || ""),
    xUrl: String(p.xUrl || ""),
    rtUrl: String(p.rtUrl || ""),
    endAt: String(p.endAt || ""),
    gtdThreshold: Math.max(0, Math.floor(Number(p.gtdThreshold) || 0)),
    fcfsThreshold: Math.max(0, Math.floor(Number(p.fcfsThreshold) || 0)),
    gtdPoints: Math.max(0, Math.floor(Number(p.gtdPoints) || 0)),
    fcfsPoints: Math.max(0, Math.floor(Number(p.fcfsPoints) || 0)),
    spotMode: (function () { const m = String(p.spotMode || "").toLowerCase(); return (m === "gtd" || m === "fcfs" || m === "spot") ? m : "both"; })(),
    spotCap: Math.max(0, Math.floor(Number(p.spotCap) || 0)),
    spotThreshold: Math.max(0, Math.floor(Number(p.spotThreshold) || 0)),
    spotPoints: Math.max(0, Math.floor(Number(p.spotPoints) || 0)),
    solMint: String(p.solMint || "").trim(),
    burnEnabled: !!p.burnEnabled,
    burnPct: Math.min(50, Math.max(20, Math.round(Number(p.burnPct) || 30))),
    tasks: Array.isArray(p.tasks) ? p.tasks.filter((t) => t && typeof t === "object" && String(t.label || "").trim()).map((t, j) => {
      const ty = ["follow", "like", "repost", "comment", "tag", "discord", "telegram", "other"].indexOf(String(t.type || "")) >= 0 ? String(t.type) : "other";
      const item = {
        id: String(t.id || ("ptask-" + (i + 1) + "-" + (j + 1))),
        label: String(t.label).trim(),
        url: String(t.url || ""),
        type: ty
      };
      if (ty === "tag") item.tagCount = Math.max(1, Math.min(10, Math.floor(Number(t.tagCount) || 1)));
      if (ty === "discord") {
        item.role = String(t.role || "").trim().slice(0, 400);
        item.roleId = String(t.roleId || "").trim().slice(0, 400);
        item.guildId = String(t.guildId || "").trim();
        item.guildName = String(t.guildName || "").trim();
        item.verify = !(t.verify === false || t.verify === "false" || t.verify === 0 || t.verify === "0");
      }
      return item;
    }) : []
  }));
}

function projectCardArt(p) {
  if (p && p.logo) return p.logo;
  try {
    if (p && (p.id === "belief" || !p.id) && typeof ART !== "undefined" && ART && ART[0] && ART[0].src) return ART[0].src;
  } catch (e) {}
  return "";
}
function projectCardSplitHtml(p, statusLabel, statusCls, metaText, ctaText, isButton, attrs) {
  const art = projectCardArt(p);
  const initial = String((p && p.name) || "?").trim().charAt(0).toUpperCase() || "?";
  const artHtml = art
    ? '<div class="pc-split-art"><img src="' + esc(art) + '" alt="' + esc(p.name) + ' artwork" loading="lazy"></div>'
    : '<div class="pc-split-art"><div class="pc-mono" aria-hidden="true">' + esc(initial) + '</div></div>';
  const tag = isButton ? "button" : "div";
  const btnAttrs = (isButton && String(attrs || "").indexOf("type=") === -1) ? ' type="button"' : "";
  return "<" + tag + ' class="project-card pc-split"' + btnAttrs + (attrs || "") + ">" +
    artHtml +
    '<div class="pc-split-body">' +
      '<div class="pc-top"><div class="pc-title"><b>' + esc(p.name) + '</b></div><span class="status-pill ' + esc(statusCls) + '">' + esc(statusLabel) + '</span></div>' +
      (p.description ? '<p class="pc-desc">' + esc(p.description) + '</p>' : "") +
      (metaText ? '<div class="pc-meta">' + metaText + '</div>' : "") +
      (ctaText ? '<div class="pc-split-cta">' + esc(ctaText) + ' →</div>' : "") +
    '</div>' +
  "</" + tag + ">";
}

function spotLeftLabel(kind, count, used) {
  // Static tier size: the number of spots the manager is sharing (no countdown).
  const total = Number(count) || 0;
  if (total <= 0) return kind + " off";
  return kind + " " + total;
}
function joinedLabel(count) {
  const n = Number(count) || 0;
  return n + (n === 1 ? " entry" : " entries");
}
function endPresetOptions() {
  return [["none", "No end time"], ["1h", "1 hour"], ["12h", "12 hours"], ["1d", "1 day"], ["2d", "2 days"], ["custom", "Custom date…"]];
}
function endPresetSelectHtml(prefix, iso) {
  const has = !!iso;
  const opts = endPresetOptions().map(function (o) {
    const sel = (has && o[0] === "custom") ? " selected" : "";
    return '<option value="' + o[0] + '"' + sel + '>' + o[1] + '</option>';
  }).join("");
  return '<select class="input ' + prefix + 'preset" id="' + prefix + 'Preset" aria-label="Campaign duration">' + opts + '</select>';
}
function endValueFromPreset(preset, customVal) {
  if (!preset || preset === "none") return "";
  if (preset === "custom") {
    if (!customVal) return "";
    const d = new Date(customVal);
    return isNaN(d) ? "" : d.toISOString();
  }
  const ms = { "1h": 3600 * 1000, "12h": 12 * 3600 * 1000, "1d": 24 * 3600 * 1000, "2d": 48 * 3600 * 1000 }[preset] || 0;
  if (!ms) return "";
  return new Date(Date.now() + ms).toISOString();
}

function xHandleFromUrl(url) {
  const m = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(?:[/?#]|$)/i.exec(String(url || "").trim());
  return m ? m[1] : "";
}
function autoTaskLabel(type, url, tagCount, extra) {
  const h = xHandleFromUrl(url);
  const at = h ? "@" + h : "this account";
  const n = Math.max(1, Math.min(10, Number(tagCount) || 1));
  const t = String(type || "").toLowerCase();
  const role = typeof extra === "string" ? extra.trim() : (extra && extra.role ? String(extra.role).trim() : "");
  if (t === "follow") return "Follow " + at + " on X";
  if (t === "like") return "Like " + at + "’s post";
  if (t === "repost") return "Like and retweet " + at + "’s post";
  if (t === "comment") return "Comment on " + at + "’s post";
  if (t === "tag") return "Comment on " + at + "’s post and tag " + n + " friend" + (n === 1 ? "" : "s");
  if (t === "discord") return "Join Discord" + (role ? " and get the " + role + " role" : "");
  if (t === "telegram") {
    const tm = /^https?:\/\/(?:t\.me|telegram\.me)\/([A-Za-z0-9_+]{2,64})/i.exec(String(url || "").trim());
    if (tm && tm[1] && !/^joinchat$/i.test(tm[1])) return "Join Telegram @" + tm[1];
    return "Join our Telegram";
  }
  return url ? "Open " + url : "Complete this task";
}

/* ---------- Discord task invite helpers (shared by claim + campaign views) ---------- */
function discordInviteUrl(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  if (/^(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite)/i.test(s)) s = "https://" + s;
  if (!/^https?:\/\//i.test(s)) return "";
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "discord.gg" && u.pathname.replace(/\/+$/, "").length > 1) return u.href;
    if ((host === "discord.com" || host === "discordapp.com") && /^\/(?:invite|events)\//i.test(u.pathname)) return u.href;
  } catch (e) {}
  return "";
}
function discordInviteForTask(t, ctx) {
  const list = [t && t.url, t && t.inviteUrl, t && t.invite, t && t.discordInviteUrl, t && t.discordInviteLink, t && t.discordInvite];
  if (t && t.discord && typeof t.discord === "object") list.push(t.discord.url, t.discord.invite, t.discord.inviteUrl);
  if (ctx) {
    list.push(ctx.discordInviteUrl, ctx.discordInviteLink, ctx.discordInvite, ctx.inviteUrl, ctx.invite);
    if (ctx.discord && typeof ctx.discord === "object") list.push(ctx.discord.url, ctx.discord.invite, ctx.discord.inviteUrl);
    if (ctx.camp) {
      list.push(ctx.camp.discordInviteUrl, ctx.camp.discordInviteLink, ctx.camp.discordInvite, ctx.camp.inviteUrl, ctx.camp.invite);
      if (ctx.camp.discord && typeof ctx.camp.discord === "object") list.push(ctx.camp.discord.url, ctx.camp.discord.invite, ctx.camp.discord.inviteUrl);
    }
    if (ctx.project) {
      list.push(ctx.project.discordInviteUrl, ctx.project.discordInviteLink, ctx.project.discordInvite, ctx.project.inviteUrl, ctx.project.invite);
      if (ctx.project.discord && typeof ctx.project.discord === "object") list.push(ctx.project.discord.url, ctx.project.discord.invite, ctx.project.discord.inviteUrl);
    }
  }
  try {
    const st = (typeof settings !== "undefined" && settings) || (typeof currentSettings !== "undefined" && currentSettings) || {};
    list.push(st.discordInviteUrl, st.discordInviteLink, st.discordInvite, st.inviteUrl, st.invite);
  } catch (e) {}
  try {
    const cfg = (typeof CONFIG !== "undefined" && CONFIG) || {};
    list.push(cfg.discordInviteUrl, cfg.discordInviteLink, cfg.discordInvite);
  } catch (e) {}
  for (let i = 0; i < list.length; i++) {
    const u = discordInviteUrl(list[i]);
    if (u) return u;
  }
  return "";
}
function discordTaskServerName(t, ctx) {
  let n = (t && (t.guildName || t.serverName)) || "";
  if (!n && ctx) {
    if (ctx.camp) n = ctx.camp.discordGuildName || "";
    if (!n && ctx.project) n = ctx.project.discordGuildName || "";
  }
  return String(n || "").trim();
}
function discordInviteWarningText(raw, extra) {
  const s = String(raw || "").trim();
  if (!s) return extra || "Add an invite link so users can join";
  if (!discordInviteUrl(s)) return "Enter a valid Discord invite link (discord.gg/… or https://discord.com/invite/…)";
  return "";
}
async function discordAutoCreateInvite(apiFn, kind, guildId, preferredChannelId, campaignId) {
  guildId = String(guildId || "").trim();
  if (!/^[0-9]{5,25}$/.test(guildId)) return { ok: false, error: "Pick a Discord server first." };
  const channelsAction = kind === "admin" ? "adminDiscordChannels" : "managerDiscordChannels";
  const inviteAction = kind === "admin" ? "adminDiscordInvite" : "managerDiscordInvite";
  try {
    const cr = await apiFn({ action: channelsAction, guildId: guildId });
    if (!cr || !cr.ok) return { ok: false, error: (cr && cr.error) || "Couldn’t read this server’s channels." };
    const channels = Array.isArray(cr.channels) ? cr.channels : [];
    if (!channels.length) return { ok: false, error: "No text channels found in this server." };
    let pick = preferredChannelId ? channels.find((c) => String(c.id) === String(preferredChannelId)) : null;
    if (!pick) pick = channels.find((c) => /general|chat|main|welcome/i.test(String(c.name || ""))) || channels[0];
    const payload = { action: inviteAction, channelId: pick.id };
    if (kind === "manager" && campaignId) payload.campaignId = campaignId;
    const ir = await apiFn(payload);
    if (ir && ir.ok && ir.url) return { ok: true, url: ir.url, channelId: pick.id, channelName: pick.name || "" };
    return { ok: false, error: (ir && ir.error) || "Couldn’t create an invite link for this server." };
  } catch (e) {
    return { ok: false, error: (e && e.message) || "Couldn’t create an invite link for this server." };
  }
}
function discordJoinLinkHtml(t, ctx, attrs) {
  const invite = discordInviteForTask(t, ctx);
  const name = discordTaskServerName(t, ctx);
  if (!invite) {
    return '<span class="chip discord-join-missing" aria-disabled="true" title="Discord invite link not set">Join Discord unavailable</span>' +
      '<span class="copy-hint discord-invite-missing">Add an invite link so users can join' + (name ? " (" + esc(name) + ")" : "") + '.</span>';
  }
  return '<a class="chip discord-join" href="' + esc(invite) + '" target="_blank" rel="noopener"' + (name ? ' title="Join ' + esc(name) + ' on Discord"' : '') + (attrs || '') + '>Join Discord' +
    ' <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M9 7h8v8"/></svg></a>';
}

/* ---------- Discord OAuth helper (shared by claim + campaign views) ---------- */
const BeliefDiscord = (function () {
  let cfg = null;
  let cfgPromise = null;
  const pending = {};
  window.addEventListener("message", (ev) => {
    const d = ev && ev.data;
    if (!d || d.type !== "belief-discord") return;
    const cb = pending[d.state];
    if (cb) cb(d);
  });
  async function getStatus(force) {
    if (cfg && !force) return cfg;
    if (cfgPromise && !force) return cfgPromise;
    cfgPromise = jsonp({ action: "discordStatus" }).then((r) => {
      cfg = (r && r.ok) ? r : { ok: true, configured: false, oauthConfigured: false };
      return cfg;
    }).catch(() => { cfg = { ok: true, configured: false, oauthConfigured: false }; return cfg; });
    return cfgPromise;
  }
  function configured() { return !!(cfg && cfg.configured); }
  function oauthConfigured() { return !!(cfg && (cfg.oauthConfigured || cfg.configured)); }
  function roleText(role) { return role ? ("role: " + role) : ""; }
  function connect(role, onUpdate, guildId) {
    // On phones a popup opens a separate tab and the original tab ends up showing a
    // stale "cancelled" error. Force the same-tab flow there: the return handler
    // brings the user back to this campaign with the task already verified.
    if (window.innerWidth < 820 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || "")) {
      try {
        var __origOpen = window.open;
        window.open = function () { return null; };
        setTimeout(function () { try { window.open = __origOpen; } catch (e) {} }, 4000);
      } catch (e) {}
    }
    // Re-check the backend once when the popup closes or times out: the user may
    // have completed the verification in another tab.
    var finalRecheck = function () {
      jsonp({ action: "discordCheck", state: state, role: role || "" }).then(function (r) {
        if (r && r.ok && r.connected && r.memberOk && r.roleOk) {
          finish({ ok: true, configured: true, state: state, username: r.username || "", discordId: r.discordId || "", memberOk: true, roleOk: true });
        } else if (r && r.ok && r.memberOk && !r.roleOk) {
          finish({ ok: true, configured: true, state: state, username: r.username || "", discordId: r.discordId || "", memberOk: true, roleOk: false });
        } else if (r && r.ok && !r.memberOk) {
          finish({ ok: true, configured: true, state: state, username: r.username || "", discordId: r.discordId || "", memberOk: false, roleOk: false });
        } else {
          finish({ ok: false, error: "Discord connection was cancelled or failed." });
        }
      }).catch(function () { finish({ ok: false, error: "Discord connection was cancelled or failed." }); });
    };
    return new Promise(async (resolve) => {
      // Open the popup synchronously inside the click so browsers do not block it.
      let win = null;
      try { win = window.open("about:blank", "belief_discord", "width=520,height=720"); } catch (e) { win = null; }
      try {
        const params = { action: "discordAuthUrl", role: role || "" };
        if (guildId) params.guildId = guildId;
        const r = await jsonp(params);
        if (!r || !r.ok || !r.configured) {
          if (win) { try { win.close(); } catch (e) {} }
          resolve({ ok: false, configured: false, error: (r && r.error) || "Discord verification is not configured yet." });
          return;
        }
        const state = r.state;
        let done = false, timer = null, poll = null, closeWatch = null;
        const onFocus = () => { if (!done) pollOnce(); };
        const onVis = () => { if (!done && document.visibilityState === "visible") pollOnce(); };
        const finish = (res) => {
          if (done) return;
          done = true;
          if (timer) clearTimeout(timer);
          if (poll) clearInterval(poll);
          if (closeWatch) clearInterval(closeWatch);
          window.removeEventListener("focus", onFocus);
          document.removeEventListener("visibilitychange", onVis);
          delete pending[state];
          resolve(res);
        };
        let checking = false;
        const pollOnce = async () => {
          if (done || checking) return;
          checking = true;
          try {
            const c = await jsonp({ action: "discordCheck", state: state, role: role || "" });
            if (c && c.ok && c.connected) {
              finish({ ok: true, configured: true, state: state, username: c.username || c.discordUsername || "", discordId: c.discordId || "", memberOk: !!c.memberOk, roleOk: !!c.roleOk, role: c.role || role || "" });
            }
          } catch (e) {}
          finally { checking = false; }
        };
        pending[state] = (msg) => {
          if (!msg || msg.state !== state) return;
          if (msg.ok) pollOnce();
          else finish({ ok: false, configured: true, error: "Discord connection was cancelled or failed." });
        };
        if (!win) {
          resolve({ ok: false, configured: true, blocked: true, error: "Popup blocked — allow popups for this site and try again.", url: r.url });
          return;
        }
        try { win.location.href = r.url; } catch (e) { win = window.open(r.url, "belief_discord", "width=520,height=720"); }
        if (!win) { finish({ ok: false, configured: true, blocked: true, error: "Popup blocked — allow popups for this site and try again.", url: r.url }); return; }
        if (onUpdate) onUpdate("Waiting for Discord authorization…");
        setTimeout(pollOnce, 2500);
        poll = setInterval(pollOnce, 600);
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onVis);
        let closedAt = 0, closedChecks = 0;
        closeWatch = setInterval(async () => {
          if (done) return;
          let isClosed = false;
          try { isClosed = !!(win && win.closed); } catch (e) { isClosed = false; }
          if (!isClosed) { closedAt = 0; closedChecks = 0; return; }
          if (!closedAt) closedAt = Date.now();
          if (Date.now() - closedAt < 200) return;
          closedChecks++;
          await pollOnce();
          if (done) return;
          if (closedChecks >= 4) finish({ ok: false, configured: true, error: "The Discord window closed before verification finished. Please press Connect Discord and try again." });
        }, 900);
        timer = setTimeout(async () => {
          await pollOnce();
          finish({ ok: false, configured: true, error: "Discord connection timed out. Please try again." });
        }, 300000);
      } catch (e) {
        if (win) { try { win.close(); } catch (e2) {} }
        resolve({ ok: false, error: (e && e.message) || "Discord connection failed." });
      }
    });
  }
  return { getStatus, configured, oauthConfigured, connect, roleText };
})();

/* Per-user Discord connection for the manager console and admin panel.
   Uses panelDiscordAuthUrl / panelDiscordStatus and the same OAuth callback. */
const BeliefDiscordPanel = (function () {
  const pending = {};
  window.addEventListener("message", (ev) => {
    const d = ev && ev.data;
    if (!d || d.type !== "belief-discord") return;
    const cb = pending[d.state];
    if (cb) cb(d);
  });
  function connect(api, panelRole, onUpdate) {
    return new Promise(async (resolve) => {
      // Open the popup synchronously inside the click so browsers do not block it.
      let win = null;
      const winName = "belief_discord_conn_" + Date.now();
      try { win = window.open("about:blank", winName, "width=520,height=720"); } catch (e) { win = null; }
      try {
        const r = await api({ action: "panelDiscordAuthUrl", panelRole: panelRole });
        if (!r || !r.ok) {
          if (win) { try { win.close(); } catch (e) {} }
          resolve({ ok: false, error: (r && r.error) || "Couldn’t start Discord connection." });
          return;
        }
        if (!r.configured) {
          if (win) { try { win.close(); } catch (e) {} }
          resolve({ ok: false, configured: false, error: r.error || "Discord OAuth is not configured yet." });
          return;
        }
        const state = r.state;
        let done = false, timer = null, poll = null, closeWatch = null;
        const onFocus = () => { if (!done) pollOnce(); };
        const onVis = () => { if (!done && document.visibilityState === "visible") pollOnce(); };
        const finish = (res) => {
          if (done) return;
          done = true;
          if (timer) clearTimeout(timer);
          if (poll) clearInterval(poll);
          if (closeWatch) clearInterval(closeWatch);
          window.removeEventListener("focus", onFocus);
          document.removeEventListener("visibilitychange", onVis);
          delete pending[state];
          resolve(res);
        };
        let checking = false;
        const pollOnce = async () => {
          if (done || checking) return;
          checking = true;
          try {
            const c = await api({ action: "panelDiscordStatus", panelRole: panelRole, fresh: "1" });
            if (c && c.ok && c.connected) finish({ ok: true, connection: c });
            else if (c && c.ok && !c.connected && c.error && c.lastState === state) finish({ ok: false, error: c.error });
          } catch (e) {}
          finally { checking = false; }
        };
        pending[state] = (msg) => {
          if (!msg || msg.state !== state) return;
          if (msg.ok) {
            // Callback finished: give the sheet a moment, then poll a few times fast.
            let tries = 0;
            const kick = () => { if (done) return; tries++; pollOnce().then(() => { if (!done && tries < 6) setTimeout(kick, 500); }); };
            kick();
          } else finalRecheck();
        };
        if (!win) {
          resolve({ ok: false, error: "Popup blocked — allow popups for this site and try again.", url: r.url });
          return;
        }
        try { win.location.href = r.url; } catch (e) { win = window.open(r.url, winName, "width=520,height=720"); }
        if (!win) { finish({ ok: false, error: "Popup blocked — allow popups for this site and try again.", url: r.url }); return; }
        if (onUpdate) onUpdate("Waiting for Discord authorization…");
        poll = setInterval(pollOnce, 1200);
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onVis);
        // When the popup closes, check status immediately a few times (mobile tabs freeze timers).
        let closedAt = 0;
        closeWatch = setInterval(async () => {
          if (done) return;
          let isClosed = false;
          try { isClosed = !!(win && win.closed); } catch (e) { isClosed = false; }
          if (!isClosed) { closedAt = 0; return; }
          if (!closedAt) closedAt = Date.now();
          // Mobile browsers report the popup/tab as closed even while the user is
          // still authorizing. Keep polling for 60s before giving up.
          if (Date.now() - closedAt < 60000) { pollOnce(); return; }
          await pollOnce();
          if (done) return;
          finish({ ok: false, error: "Discord was not authorized in time. Press Connect Discord and try again." });
        }, 1500);
        timer = setTimeout(async () => {
          await pollOnce();
          finish({ ok: false, error: "Discord connection timed out. Please try again." });
        }, 300000);
      } catch (e) {
        if (win) { try { win.close(); } catch (e2) {} }
        resolve({ ok: false, error: (e && e.message) || "Discord connection failed." });
      }
    });
  }
  return { connect };
})();

/* ---------- Discord verification memory (campaign page) ----------
   Remembers which campaign/task started a Discord verification and the
   verified result, so returning from Discord (even in a new tab on mobile)
   lands back on the campaign page with the task already verified. */
const DCPending = {
  save(o) { try { localStorage.setItem("belief_dc_pending", JSON.stringify(Object.assign({ at: Date.now() }, o))); } catch (e) {} },
  read() { try { const o = JSON.parse(localStorage.getItem("belief_dc_pending") || "null"); if (!o || Date.now() - (o.at || 0) > 20 * 60000) return null; return o; } catch (e) { return null; } },
  clear() { try { localStorage.removeItem("belief_dc_pending"); } catch (e) {} }
};
/* Remembers where the user was (verified wallet, ticked tasks, handle) while
   they are away authorizing Discord, so the return lands back on the same
   campaign/claim page with the task already verified instead of starting over. */
const DCResume = {
  key(slug) { return "belief_dc_resume_" + String(slug || "").toLowerCase(); },
  save(slug, data) { try { if (!slug) return; localStorage.setItem(this.key(slug), JSON.stringify(Object.assign({ at: Date.now() }, data || {}))); } catch (e) {} },
  read(slug) { try { const o = JSON.parse(localStorage.getItem(this.key(slug)) || "null"); if (!o || Date.now() - (o.at || 0) > 30 * 60000) return null; return o; } catch (e) { return null; } },
  clear(slug) { try { localStorage.removeItem(this.key(slug)); } catch (e) {} }
};
/* One claim per device: remembers which wallet was used to submit for a
   campaign or project on this browser, and blocks a second submission with a
   different wallet. */
const DeviceLock = {
  K: "belief_v2_device_claims",
  all() { try { const v = JSON.parse(localStorage.getItem(this.K) || "{}"); return (v && typeof v === "object") ? v : {}; } catch (e) { return {}; } },
  get(scope) { const a = this.all(); return a[scope] || null; },
  set(scope, wallet) { try { const a = this.all(); a[scope] = { wallet: String(wallet || ""), at: Date.now() }; localStorage.setItem(this.K, JSON.stringify(a)); } catch (e) {} },
  check(scope, wallet) {
    const rec = this.get(scope);
    if (!rec || !rec.wallet) return null;
    if (String(rec.wallet).toLowerCase() === String(wallet || "").toLowerCase()) return null;
    return "You have already submitted a claim with another wallet on this device. Only one claim is allowed per device.";
  }
};
function dcVerifiedRead(slug) {
  try { const o = JSON.parse(localStorage.getItem("belief_dc_verified_" + String(slug || "").toLowerCase()) || "{}"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; }
}
function dcVerifiedSave(slug, key, data) {
  try {
    const o = dcVerifiedRead(slug);
    o[String(key)] = Object.assign({ at: Date.now() }, data);
    localStorage.setItem("belief_dc_verified_" + String(slug || "").toLowerCase(), JSON.stringify(o));
  } catch (e) {}
}
function dcVerifiedGet(slug, key) {
  const o = dcVerifiedRead(slug);
  const v = o[String(key)];
  if (!v || Date.now() - (v.at || 0) > 25 * 60000) return null;
  return v;
}
/* Return from Discord OAuth: /#discord=ok&dstate=… or /?discord=ok&dstate=… (or discord=error) */
async function handleDiscordReturnHash() {
  const h = String(location.hash || "");
  const s = String(location.search || "");
  const q = {};
  let has = false;
  if (h.indexOf("#discord=") === 0) {
    has = true;
    h.replace(/^#/, "").split("&").forEach((kv) => { const i = kv.indexOf("="); if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
  } else if (/[?&]discord=/.test(s)) {
    has = true;
    new URLSearchParams(s).forEach((v, k) => { q[k] = v; });
  }
  if (!has) return false;
  const okFlag = q.discord === "ok" || q.ok === "ok";
  const pend = DCPending.read();
  if (!pend || !pend.slug) {
    try { history.replaceState(null, "", "/campaigns"); } catch (e) {}
    try { if (typeof onRouteChange === "function") onRouteChange(); } catch (e) {}
    return true;
  }
  const isClaim = String(pend.slug).indexOf("__claim") === 0;
  const goCamp = (extraQuery) => {
    if (isClaim) {
      try { history.replaceState(null, "", "/claim"); } catch (e) {}
      try { if (typeof onRouteChange === "function") onRouteChange(); } catch (e) {}
      return;
    }
    try { history.replaceState(null, "", "/c/" + encodeURIComponent(pend.slug) + (extraQuery || "")); } catch (e) {}
    // onRouteChange paints the campaign view and opens the campaign once.
    try { if (typeof onRouteChange === "function") onRouteChange(); } catch (e) {}
  };
  if (okFlag && q.dstate) {
    try {
      const c = await jsonp({ action: "discordCheck", state: q.dstate, role: pend.role || "" });
      if (c && c.ok && c.connected && c.memberOk && c.roleOk) {
        dcVerifiedSave(pend.slug, pend.taskId || pend.idx, { discordState: q.dstate, discordUsername: c.username || c.discordUsername || "", discordId: c.discordId || "", role: pend.role || "" });
        DCPending.clear();
        goCamp();
        return true;
      }
      DCPending.clear();
      goCamp("?dcmsg=" + encodeURIComponent(c && c.error ? c.error : "Discord verification failed — please press Connect Discord again."));
      return true;
    } catch (e) {
      DCPending.clear();
      goCamp("?dcmsg=" + encodeURIComponent("Couldn’t confirm Discord verification — press Connect Discord again."));
      return true;
    }
  }
  DCPending.clear();
  goCamp("?dcmsg=" + encodeURIComponent("Discord connection was cancelled. Press Connect Discord to try again."));
  return true;
}
var _tierPickCb = null;
function openTierModal(opts) {
  opts = opts || {};
  const ov = document.getElementById("tierModal");
  if (!ov) return;
  _tierPickCb = typeof opts.onPick === "function" ? opts.onPick : null;
  const t = document.getElementById("tierModalTitle");
  const sub = document.getElementById("tierModalSub");
  const g = document.getElementById("tierModalGtd");
  const f = document.getElementById("tierModalFcfs");
  if (t) t.textContent = opts.title || "Pick the spot type";
  if (sub) sub.textContent = opts.sub || "Mark this claim as GTD or FCFS.";
  if (g) { g.disabled = opts.allowGtd === false; g.style.display = opts.allowGtd === false ? "none" : ""; }
  if (f) { f.disabled = opts.allowFcfs === false; f.style.display = opts.allowFcfs === false ? "none" : ""; }
  ov.classList.add("on");
}
function closeTierModal() {
  const ov = document.getElementById("tierModal");
  if (ov) ov.classList.remove("on");
  _tierPickCb = null;
}
function pickTier(tier) {
  const cb = _tierPickCb;
  closeTierModal();
  if (cb) cb(tier);
}
document.addEventListener("click", function (e) {
  const t = e.target;
  if (!t || !t.closest) return;
  if (t.closest("#tierModalGtd")) { pickTier("gtd"); return; }
  if (t.closest("#tierModalFcfs")) { pickTier("fcfs"); return; }
  if (t.closest("#tierModalCancel")) { closeTierModal(); return; }
  if (t.id === "tierModal") { closeTierModal(); }
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeTierModal(); });
document.addEventListener("change", function (e) {
  const t = e.target;
  if (!t || !t.id) return;
  if (t.id === "cbEndPreset") {
    const w = document.getElementById("cbEndCustomWrap");
    if (w) w.hidden = t.value !== "custom";
  }
  if (t.classList && t.classList.contains("pendpreset")) {
    const row = t.closest(".project-edit");
    const pe = row ? row.querySelector(".pend") : null;
    if (pe) pe.style.display = t.value === "custom" ? "" : "none";
  }
});

function projectEnded(p) {
  if (!p) return true;
  if (p.status === "ended") return true;
  if (p.endAt) {
    const t = Date.parse(p.endAt);
    if (!isNaN(t) && Date.now() >= t) return true;
  }
  return false;
}
function projectStatus(p) {
  if (projectEnded(p)) return "ended";
  return p && p.status === "live" ? "live" : "soon";
}
function projectThresholds(p) {
  const fcfs = Number(p && p.fcfsThreshold) || 0;
  const gtd = Number(p && p.gtdThreshold) || 0;
  const spot = Number(p && p.spotThreshold) || 0;
  const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
  return {
    fcfs: fcfs > 0 ? fcfs : (Number(cs && cs.fcfsThreshold) || Number(CONFIG.fcfsThreshold) || 5),
    gtd: gtd > 0 ? gtd : (Number(cs && cs.gtdThreshold) || Number(CONFIG.gtdThreshold) || 10),
    spot: spot > 0 ? spot : (Number(cs && cs.gtdThreshold) || Number(CONFIG.gtdThreshold) || 10)
  };
}
function projectSpotMode(p) {
  const m = String((p && p.spotMode) || "both").toLowerCase();
  return (m === "gtd" || m === "fcfs" || m === "spot") ? m : "both";
}
function projectHasTier(p, tier) {
  const m = projectSpotMode(p);
  if (m === "spot") return tier === "spot";
  if (m === "gtd") return tier === "gtd";
  if (m === "fcfs") return tier === "fcfs";
  return tier === "gtd" || tier === "fcfs";
}
function projectTierKeys(p) {
  const m = projectSpotMode(p);
  if (m === "spot") return ["spot"];
  if (m === "gtd") return ["gtd"];
  if (m === "fcfs") return ["fcfs"];
  return ["gtd", "fcfs"];
}
function tierName(t) { return t === "gtd" ? "GTD" : t === "fcfs" ? "FCFS" : t === "spot" ? "SPOT" : "Spot"; }

function projectBurnRule(p) {
  if (!p || !p.burnEnabled) return null;
  const pct = Math.min(50, Math.max(20, Math.round(Number(p.burnPct) || 30)));
  return { pct: pct };
}
function burnRequirement(p, threshold) {
  const rule = projectBurnRule(p);
  if (!rule || !(Number(threshold) > 0)) return null;
  const total = Math.floor(Number(threshold));
  const burn = Math.max(1, Math.ceil((total * rule.pct) / 100));
  // Standalone per-tier burn: burning `burn` NFTs alone qualifies; hold is not required.
  return { pct: rule.pct, burn: burn, hold: 0, total: total };
}

/* ---------- flip points configuration (3/6/9/12/15 pts, weighted) ---------- */
const FLIP_PTS_DEFAULT = { lose: 55, p3: 15, p6: 12, p9: 8, p12: 6, p15: 4 };
const FLIP_PTS_KEYS = ["flipPtsLosePct", "flipPts3Pct", "flipPts6Pct", "flipPts9Pct", "flipPts12Pct", "flipPts15Pct"];
const FLIP_PTS_VALUES = [3, 6, 9, 12, 15];
function clampPct(v, dflt) {
  const n = Math.round(Number(v));
  if (!isFinite(n)) return dflt;
  return Math.max(0, Math.min(100, n));
}
function flipPtsConfig(c) {
  const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : {};
  const src = c || cs;
  const enabled = c
    ? (c.flipPtsEnabled !== undefined ? !!c.flipPtsEnabled : true)
    : (cs.flipPtsEnabled !== undefined ? !!cs.flipPtsEnabled : true);
  const w = FLIP_PTS_KEYS.map((k, i) => clampPct(src[k] !== undefined ? src[k] : Object.values(FLIP_PTS_DEFAULT)[i], Object.values(FLIP_PTS_DEFAULT)[i]));
  return { enabled, weights: w, total: w.reduce((a, b) => a + b, 0) };
}
function flipPtsPctsValid(w) {
  return Array.isArray(w) && w.length === 6 &&
    w.every((x) => isFinite(Number(x)) && Number(x) >= 0) &&
    w.reduce((a, b) => a + Number(b), 0) === 100;
}
function flipPtsLoseHighest(w) {
  return Array.isArray(w) && w.length === 6 && Number(w[0]) >= Math.max.apply(null, w.slice(1).map(Number));
}

function defaultSettings() {
  return {
    fcfsThreshold: Number(CONFIG.fcfsThreshold) || 5,
    gtdThreshold: Number(CONFIG.gtdThreshold) || 10,
    pinnedTweetUrl: CONFIG.tweetUrl || "",
    note: CONFIG.note || "",
    tasks: Array.isArray(CONFIG.TASKS) ? clone(CONFIG.TASKS) : [],
    projects: normalizeProjects(CONFIG.projects || []),
    stakingContract: CONFIG.stakingContract || "",
    treasuryWallet: CONFIG.treasuryWallet || "",
    ownerWallet: CONFIG.ownerWallet || CONFIG.treasuryWallet || "",
    flipVault: CONFIG.flipVault || "",
    swapUpgrade: Number(CONFIG.swapUpgrade) || 3,
    pointsPerDay: Number(CONFIG.pointsPerDay) || 4,
    flipPtsEnabled: true,
    flipPtsLosePct: 55,
    flipPts3Pct: 15,
    flipPts6Pct: 12,
    flipPts9Pct: 8,
    flipPts12Pct: 6,
    flipPts15Pct: 4,
    swapCollections: []
  };
}

function normalizeSettings(s) {
  const base = defaultSettings();
  if (!s || typeof s !== "object") return base;
  const out = Object.assign({}, base);
  ["fcfsThreshold", "gtdThreshold"].forEach((k) => {
    if (s[k] !== undefined && isFinite(Number(s[k]))) out[k] = Math.max(0, Math.floor(Number(s[k])));
  });
  if (Array.isArray(s.projects)) out.projects = normalizeProjects(s.projects);
  if (typeof s.pinnedTweetUrl === "string") out.pinnedTweetUrl = s.pinnedTweetUrl;
  if (typeof s.note === "string") out.note = s.note;
  if (typeof s.stakingContract === "string") out.stakingContract = s.stakingContract.trim();
  if (typeof s.treasuryWallet === "string") out.treasuryWallet = s.treasuryWallet.trim();
  if (typeof s.ownerWallet === "string") out.ownerWallet = s.ownerWallet.trim();
  if (typeof s.flipVault === "string") out.flipVault = s.flipVault.trim();
  if (s.swapUpgrade !== undefined && isFinite(Number(s.swapUpgrade))) out.swapUpgrade = Math.max(1, Math.floor(Number(s.swapUpgrade)));
  if (s.pointsPerDay !== undefined && isFinite(Number(s.pointsPerDay))) out.pointsPerDay = Math.max(1, Number(s.pointsPerDay));
  if (!(out.pointsPerDay > 0)) out.pointsPerDay = Number(CONFIG.pointsPerDay) || 4;
  if (s.flipPtsEnabled !== undefined) out.flipPtsEnabled = !!s.flipPtsEnabled;
  FLIP_PTS_KEYS.forEach((k, i) => {
    if (s[k] !== undefined && isFinite(Number(s[k]))) out[k] = clampPct(s[k], Object.values(FLIP_PTS_DEFAULT)[i]);
  });
  if (Array.isArray(s.swapCollections)) {
    out.swapCollections = s.swapCollections.filter((c) => c && typeof c === "object" && String(c.name || "").trim() && EVM.test(String(c.nftContract || ""))).map((c, i) => ({
      id: String(c.id || ("swapcol-" + (i + 1))).replace(/[^A-Za-z0-9_-]/g, "-"),
      name: String(c.name).trim(),
      nftContract: String(c.nftContract).trim(),
      vaultContract: String(c.vaultContract || "").trim(),
      tierTrait: String(c.tierTrait || "Rarity").trim() || "Rarity",
      upgradeRate: Math.max(1, Math.floor(Number(c.upgradeRate) || 3)),
      logo: String(c.logo || "").trim(),
      flipEnabled: !!c.flipEnabled,
      flipWinPct: Math.min(95, Math.max(1, Math.round(Number(c.flipWinPct) || 50))),
      flipPtsEnabled: c.flipPtsEnabled !== undefined ? !!c.flipPtsEnabled : true,
      flipPtsLosePct: clampPct(c.flipPtsLosePct !== undefined ? c.flipPtsLosePct : 55, 55),
      flipPts3Pct: clampPct(c.flipPts3Pct !== undefined ? c.flipPts3Pct : 15, 15),
      flipPts6Pct: clampPct(c.flipPts6Pct !== undefined ? c.flipPts6Pct : 12, 12),
      flipPts9Pct: clampPct(c.flipPts9Pct !== undefined ? c.flipPts9Pct : 8, 8),
      flipPts12Pct: clampPct(c.flipPts12Pct !== undefined ? c.flipPts12Pct : 6, 6),
      flipPts15Pct: clampPct(c.flipPts15Pct !== undefined ? c.flipPts15Pct : 4, 4),
      flipLogo: String(c.flipLogo || "").trim(),
      enabled: c.enabled !== false
    }));
  }
  if (Array.isArray(s.tasks)) {
    out.tasks = s.tasks.filter((t) => t && typeof t === "object").map((t, i) => {
      const ty = ["follow", "like", "repost", "comment", "tag", "discord", "telegram", "other"].indexOf(t.type) >= 0 ? t.type : "other";
      const item = {
        id: String(t.id || ("task-" + (i + 1))),
        label: String(t.label || "Task"),
        url: String(t.url || ""),
        type: ty
      };
      if (ty === "tag") item.tagCount = Math.max(1, Math.min(10, Math.floor(Number(t.tagCount) || 1)));
      if (ty === "discord") {
        item.role = String(t.role || "").trim().slice(0, 400);
        item.roleId = String(t.roleId || "").trim().slice(0, 400);
        item.guildId = String(t.guildId || "").trim();
        item.guildName = String(t.guildName || "").trim();
        item.verify = !(t.verify === false || t.verify === "false" || t.verify === 0 || t.verify === "0");
      }
      return item;
    });
  }
  return out;
}

let currentSettings = normalizeSettings(readLocal(K_SETTINGS, null));
let _settingsCacheAt = 0;
const SETTINGS_TTL = 30000;

async function loadSettings(force) {
  if (!force && _settingsCacheAt && (Date.now() - _settingsCacheAt) < SETTINGS_TTL) return currentSettings;
  if (CONFIG.endpoint) {
    try {
      const r = await beliefPublicRead("getSettings", {}, { force: !!force, ttlMs: SETTINGS_TTL });
      if (r && r.ok && r.settings) {
        currentSettings = normalizeSettings(r.settings);
        writeLocal(K_SETTINGS, currentSettings);
        _settingsCacheAt = Date.now();
        return currentSettings;
      }
    } catch { /* fall through to local/defaults */ }
  }
  currentSettings = normalizeSettings(readLocal(K_SETTINGS, null));
  return currentSettings;
}

function localClaims() {
  const c = readLocal(K_CLAIMS, []);
  return Array.isArray(c) ? c : [];
}

let _statsCache = null, _statsCacheAt = 0;
async function getStats(force) {
  if (!force && _statsCache && (Date.now() - _statsCacheAt) < 15000) return _statsCache;
  if (CONFIG.endpoint) {
    try {
      const r = await beliefPublicRead("stats", {}, { force: !!force, ttlMs: 15000 });
      if (r && r.ok) {
        const bt = r.byTier || {};
        _statsCache = { fcfs: Number(bt.fcfs) || 0, gtd: Number(bt.gtd) || 0, byProject: r.byProject || {} };
        _statsCacheAt = Date.now();
        return _statsCache;
      }
    } catch { /* fall through to local counts */ }
  }
  const active = localClaims().filter((c) => c && c.status !== "removed");
  const byProject = {};
  active.forEach((c) => {
    const pid = c.project || "belief";
    if (!byProject[pid]) byProject[pid] = { fcfs: 0, gtd: 0, spot: 0 };
    if (c.tier === "fcfs" || c.tier === "gtd" || c.tier === "spot") byProject[pid][c.tier]++;
  });
  return {
    fcfs: active.filter((c) => c.tier === "fcfs").length,
    gtd: active.filter((c) => c.tier === "gtd").length,
    spot: active.filter((c) => c.tier === "spot").length,
    byProject: byProject
  };
}
async function getCounts() { return getStats(); }

/* ---------- staking points (shared by claim + stake views) ---------- */
function stakingContractAddr() {
  const fromSettings = currentSettings && EVM.test(currentSettings.stakingContract || "") ? currentSettings.stakingContract : "";
  return fromSettings || (EVM.test(CONFIG.stakingContract || "") ? CONFIG.stakingContract : "");
}
/* Staking points: read stakedTokensOf + stakedAt in ONE batched RPC request,
   retry transient/empty responses, and fall back to the backend's
   action=stakingPoints (which retries across RPC endpoints server-side).
   Previously each token was a separate parallel eth_call whose failure was
   silently treated as 0 points, so some holders saw no points at all. */
async function computeStakingPoints(wallet) {
  const staking = stakingContractAddr();
  if (!staking || !EVM.test(wallet || "")) return { points: 0, staked: 0 };
  let rate = Number(currentSettings && currentSettings.pointsPerDay != null ? currentSettings.pointsPerDay : CONFIG.pointsPerDay);
  if (!isFinite(rate) || rate <= 0) rate = Number(CONFIG.pointsPerDay) || 4; // never let a 0 setting stop accrual
  const pad = (a) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const fromServer = async () => {
    if (!CONFIG.endpoint) return null;
    try {
      const r = await backendAction({ action: "stakingPoints", wallet: wallet }, 30000);
      if (r && r.ok) return { points: Number(r.points) || 0, staked: Number(r.staked) || 0, rate: Number(r.rate) || rate };
    } catch (e) {}
    return null;
  };
  try {
    let res = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await ethCallRpc(staking, "0xab08d4fc" + pad(wallet), { timeout: 6000, dedupeKey: "stakedTokensOf:" + wallet.toLowerCase() + ":" + attempt });
      if (res && res.replace(/^0x/, "").length >= 128) break;
      res = "";
      await new Promise((r) => setTimeout(r, 300 + attempt * 400));
    }
    if (!res) { const srv = await fromServer(); return srv || { points: 0, staked: 0, error: true }; }
    const h = res.replace(/^0x/, "");
    const len = Number(BigInt("0x" + h.slice(64, 128)));
    if (len === 0) return { points: 0, staked: 0, rate: rate };
    const now = Math.floor(Date.now() / 1000);
    const ids = [];
    for (let i = 0; i < len; i++) {
      const word = h.slice(128 + i * 64, 128 + (i + 1) * 64);
      if (word.length < 64) break;
      ids.push(word);
    }
    let sinceList = null;
    for (let attempt = 0; attempt < 2 && !sinceList; attempt++) {
      try {
        const calls = ids.map((word, i) => ({
          id: i + 1,
          method: "eth_call",
          params: [{ to: staking, data: "0xa8acbad5" + word }, "latest"]
        }));
        const out = await beliefRpcBatch(calls, { timeout: 7000 });
        sinceList = out.map((at) => {
          const atH = String(at || "").replace(/^0x/, "");
          return atH.length >= 64 ? Number(BigInt("0x" + atH.slice(0, 64))) : 0;
        });
      } catch (err) { sinceList = null; }
    }
    if (!sinceList) { const srv = await fromServer(); return srv || { points: 0, staked: ids.length, error: true }; }
    let points = 0;
    let missing = 0;
    sinceList.forEach((since) => {
      if (since > 0 && now > since) points += ((now - since) * rate) / 86400;
      else if (!since) missing++;
    });
    if (missing > 0) {
      // Some tokens had no stakedAt timestamp from this RPC — let the backend retry.
      const srv = await fromServer();
      if (srv && srv.points > points) return srv;
    }
    return { points: points, staked: ids.length, rate: rate };
  } catch (err) {
    const srv = await fromServer();
    return srv || { points: 0, staked: 0, error: true };
  }
}
function fmtPoints(n) {
  const v = Number(n) || 0;
  if (v >= 100 || Math.abs(v - Math.round(v)) < 0.05) return String(Math.round(v));
  return v.toFixed(1);
}

async function computeFlipPointsNet(wallet) {
  if (!CONFIG.endpoint || !EVM.test(wallet || "")) return { net: 0 };
  try {
    const r = await jsonp({ action: "getFlips", wallet: wallet });
    if (r && r.ok) return { net: Number(r.netPoints) || 0 };
  } catch (e) { /* backend unreachable — count staking points only */ }
  return { net: 0 };
}

/* ---------- spent points ledger (claims + raffle entries consume points) ----------
   Points used to enter a claim or campaign raffle are:
     1. recorded locally immediately (offline fallback + instant UI update),
     2. synced to the backend action `spendPoints` (idempotent per claim ref) so
        the deduction follows the wallet across devices/browsers, and
     3. read back via `getPointsSpent` + the wallet's existing claim records
        (checkWalletClaims), so claims made before the ledger existed are also
        subtracted when the backend stored their pointsUsed/pointsSpent value.
   The spend is NEVER returned: a claim that is later rejected/removed still
   keeps its points spent, matching the previous localStorage behaviour. */
const K_POINTS_SPENT = "belief_points_spent_v1";
function _spentAll() {
  try { const o = JSON.parse(localStorage.getItem(K_POINTS_SPENT) || "{}"); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; }
}
function _spentSave(o) { try { localStorage.setItem(K_POINTS_SPENT, JSON.stringify(o)); } catch (e) {} }

/* How many points a tier actually costs. Points are charged only when the
   wallet does NOT qualify by holding the NFT threshold. A tier configured with
   NFT threshold 0 and a points cost (e.g. a "5-point claim spot") is qualified
   by points, so it costs its points. Both 0 means free qualification. */
function computePointsCost(tierPts, tierNft, count, points) {
  const pts = Math.max(0, Math.floor(Number(tierPts) || 0));
  const needNft = Math.max(0, Math.floor(Number(tierNft) || 0));
  const haveNft = Math.max(0, Math.floor(Number(count) || 0));
  const avail = Math.max(0, Math.floor(Number(points) || 0));
  if (pts <= 0 || avail < pts) return 0;
  if (needNft > 0 && haveNft >= needNft) return 0;
  return pts;
}
/* Eligibility for one tier: no requirement qualifies; otherwise either the NFT
   threshold (when > 0) or the points cost (when > 0) qualifies. */
function tierQualifies(count, needNft, needPts, points) {
  const nft = Math.max(0, Math.floor(Number(needNft) || 0));
  const pts = Math.max(0, Math.floor(Number(needPts) || 0));
  const haveNft = Math.max(0, Math.floor(Number(count) || 0));
  const avail = Math.max(0, Math.floor(Number(points) || 0));
  if (nft <= 0 && pts <= 0) return true;
  if (nft > 0 && haveNft >= nft) return true;
  if (pts > 0 && avail >= pts) return true;
  return false;
}

function _spentEntriesLocal(wallet) {
  const w = String(wallet || "").toLowerCase();
  if (!EVM.test(w)) return [];
  const all = _spentAll();
  const list = Array.isArray(all[w]) ? all[w] : [];
  return list.filter((x) => x && typeof x === "object").map((x) => ({
    id: String(x.id || ""),
    points: Math.max(0, Math.floor(Number(x.points) || 0)),
    project: String(x.project || ""),
    campaign: String(x.campaign || ""),
    at: Number(x.at) || 0,
    synced: !!x.synced
  }));
}
function recordPointsSpent(wallet, entry) {
  const w = String(wallet || "").toLowerCase();
  const pts = Math.max(0, Math.floor(Number(entry && entry.points) || 0));
  if (!EVM.test(w) || pts <= 0) return null;
  const all = _spentAll();
  const list = Array.isArray(all[w]) ? all[w] : [];
  const id = String((entry && entry.id) || ("sp-" + Date.now()));
  let rec = list.find((x) => x && String(x.id) === id);
  if (!rec) {
    rec = { id: id, points: pts, project: String((entry && entry.project) || ""), campaign: String((entry && entry.campaign) || ""), at: Date.now(), synced: false };
    list.push(rec);
    all[w] = list;
    _spentSave(all);
  }
  return rec;
}
function localSpentPoints(wallet) {
  return _spentEntriesLocal(wallet).reduce((n, x) => n + Math.max(0, Math.floor(Number(x && x.points) || 0)), 0);
}

const _serverSpentCache = new Map();
const _spentFlushInFlight = new Map();
/* Push any not-yet-synced local spend records to the backend ledger. Safe to
   call repeatedly: spendPoints is idempotent per ref (claim id). */
function flushPendingSpends(wallet) {
  const w = String(wallet || "").toLowerCase();
  if (!CONFIG.endpoint || !EVM.test(w)) return Promise.resolve();
  if (_spentFlushInFlight.has(w)) return _spentFlushInFlight.get(w);
  const p = (async function () {
    const all = _spentAll();
    const list = Array.isArray(all[w]) ? all[w] : [];
    let changed = false;
    for (const e of list) {
      if (!e || e.synced) continue;
      if (e.lastTry && (Date.now() - e.lastTry) < 60000) continue;
      try {
        const r = await backendAction({ action: "spendPoints", wallet: w, points: e.points, amount: e.points, ref: String(e.id || ""), reason: e.reason || "claim", project: e.project || "", campaign: e.campaign || "", timestamp: new Date(e.at || Date.now()).toISOString() }, 8000);
        if (r && r.ok) { e.synced = true; delete e.lastTry; delete e.syncError; changed = true; }
        else { e.lastTry = Date.now(); e.syncError = String((r && r.error) || "error"); changed = true; }
      } catch (err) {
        e.lastTry = Date.now(); changed = true;
      }
    }
    if (changed) _spentSave(all);
  })();
  _spentFlushInFlight.set(w, p);
  return p.then(function (v) { try { _spentFlushInFlight.delete(w); } catch (e) {} return v; }, function (err) { try { _spentFlushInFlight.delete(w); } catch (e) {} throw err; });
}

function _normSpentEntry(e) {
  if (!e || typeof e !== "object") return null;
  const pts = Math.floor(Number(e.points != null ? e.points : (e.amount != null ? e.amount : e.pointsSpent)) || 0);
  if (!(pts > 0)) return null;
  const id = String(e.ref || e.id || e.claimId || "").trim();
  if (!id) return null;
  return { id: id, points: pts, project: String(e.project || ""), campaign: String(e.campaign || "") };
}
function _claimPointsUsed(c) {
  if (!c || typeof c !== "object") return 0;
  const raw = c.pointsUsed != null ? c.pointsUsed : (c.pointsSpent != null ? c.pointsSpent : (c.points_used != null ? c.points_used : (c.points_spent != null ? c.points_spent : c.pointsCost)));
  return Math.max(0, Math.floor(Number(raw) || 0));
}
function _serverSpentFromResponse(r) {
  if (!r || !r.ok) return { entries: [], total: 0 };
  const entries = [];
  const list = Array.isArray(r.entries) ? r.entries : (Array.isArray(r.rows) ? r.rows : []);
  list.forEach((e) => { const n = _normSpentEntry(e); if (n) entries.push(n); });
  const total = Math.max(0, Math.floor(Number(r.pointsSpent != null ? r.pointsSpent : (r.spentPoints != null ? r.spentPoints : (r.total != null ? r.total : r.spent))) || 0));
  return { entries: entries, total: total };
}
/* Existing claim records may already carry pointsUsed/pointsSpent. Derive the
   spend from them so claims made before the PointsSpent ledger existed still
   reduce the balance on every device. */
async function _derivedClaimSpends(wallet) {
  if (!CONFIG.endpoint || !EVM.test(wallet || "")) return [];
  try {
    const r = await jsonp({ action: "checkWalletClaims", wallet: wallet }, 6000);
    if (!r || !r.ok) return [];
    try { seedCommentUsageFromClaimRecords((Array.isArray(r.projectClaims) ? r.projectClaims : []).concat(Array.isArray(r.campaignClaims) ? r.campaignClaims : [])); } catch (e) {}
    const out = [];
    const add = function (c, kind) {
      if (!c || typeof c !== "object") return;
      const pts = _claimPointsUsed(c);
      if (!(pts > 0)) return;
      const id = String(c.id || c.claimId || ((kind === "campaign" ? "camp:" : "claim:") + (c.project || c.slug || c.campaignSlug || "") + ":" + (c.wallet || ""))).trim();
      if (!id) return;
      out.push({ id: id, points: pts, project: kind === "project" ? String(c.project || "belief") : "campaign", campaign: kind === "campaign" ? String(c.slug || c.campaignSlug || "") : "" });
    };
    (Array.isArray(r.projectClaims) ? r.projectClaims : []).forEach(function (c) { add(c, "project"); });
    (Array.isArray(r.campaignClaims) ? r.campaignClaims : []).forEach(function (c) { add(c, "campaign"); });
    return out;
  } catch (e) { return []; }
}
/* Merge every source by ref so a spend recorded in more than one place (local
   mirror + server ledger + claim record) is only counted once. */
function _mergeSpentTotals(localList, serverEntries, derivedEntries, serverTotal) {
  const map = new Map();
  const sameScope = function (a, b) {
    return a.points === b.points && String(a.project || "") === String(b.project || "") && String(a.campaign || "") === String(b.campaign || "");
  };
  const add = function (e, source) {
    const id = String(e.id || "").trim();
    if (!id || !(e.points > 0)) return;
    const cur = map.get(id);
    if (cur) { if (e.points > cur.points) cur.points = e.points; return; }
    // Same spend seen through another source with a different ref (e.g. a
    // legacy local "claim-<ts>" mirroring a backend claim id) is counted once.
    // A wallet can only hold one claim per project / one entry per campaign.
    const norm = { id: id, points: e.points, project: String(e.project || ""), campaign: String(e.campaign || "") };
    for (const m of map.values()) {
      if (m.source !== source && sameScope(m, norm)) return;
    }
    norm.source = source;
    map.set(id, norm);
  };
  (derivedEntries || []).forEach(function (e) { add(e, "derived"); });
  (serverEntries || []).forEach(function (e) { add(e, "server"); });
  (localList || []).forEach(function (e) { add(e, "local"); });
  let sum = 0;
  map.forEach(function (m) { sum += m.points; });
  return Math.max(sum, Math.max(0, Math.floor(Number(serverTotal) || 0)));
}
async function getSpentPoints(wallet) {
  const w = String(wallet || "").toLowerCase();
  if (!CONFIG.endpoint || !EVM.test(w)) return localSpentPoints(w);
  const hit = _serverSpentCache.get(w);
  if (hit && (Date.now() - hit.at) < 10000) return hit.points;
  // Retry any pending local spends first (no-op when the backend action is not deployed yet).
  try { await flushPendingSpends(w); } catch (e) {}
  const localList = _spentEntriesLocal(w);
  const results = await Promise.all([
    jsonp({ action: "getPointsSpent", wallet: w }, 5000).catch(function () { return null; }),
    _derivedClaimSpends(w).catch(function () { return []; })
  ]);
  const srv = _serverSpentFromResponse(results[0]);
  const total = _mergeSpentTotals(localList, srv.entries, results[1] || [], srv.total);
  _serverSpentCache.set(w, { at: Date.now(), points: total });
  return total;
}
function invalidateSpentPointsCache(wallet) {
  try { _serverSpentCache.delete(String(wallet || "").toLowerCase()); } catch (e) {}
}
/* Notify the staking / flip views (and any other listener) that a wallet's
   spent points changed, so the displayed balance updates without a reload. */
function notifyPointsChanged(wallet) {
  const w = String(wallet || "").toLowerCase();
  try { invalidateSpentPointsCache(w); } catch (e) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("belief:points-changed", { detail: { wallet: w } }));
    }
  } catch (e) {}
}
/* Record the spend locally immediately, refresh views, and sync it to the
   backend ledger in the background (pending records retry on the next load).
   Never throws: a missing/undeployed backend action falls back to local only. */
async function commitPointsSpend(wallet, entry) {
  const rec = recordPointsSpent(wallet, entry);
  if (!rec) return null;
  notifyPointsChanged(wallet);
  try { flushPendingSpends(wallet).catch(function () {}); } catch (e) {}
  return rec;
}
async function computeAvailablePoints(wallet) {
  const [pts, flip, spent] = await Promise.all([
    computeStakingPoints(wallet).catch(() => ({ points: 0, staked: 0 })),
    computeFlipPointsNet(wallet).catch(() => ({ net: 0 })),
    getSpentPoints(wallet).catch(() => localSpentPoints(wallet))
  ]);
  const earned = Number(pts && pts.points) || 0;
  const net = Number(flip && flip.net) || 0;
  const spentN = Number(spent) || 0;
  return { points: Math.max(0, Math.floor(earned + net - spentN)), earned: earned, net: net, spent: spentN, staked: Number(pts && pts.staked) || 0 };
}

/* ---------- owned BELIEF token IDs (multicall) & project-used tokens ---------- */
const MULTICALL3_ADDR = "0xcA11bde05977b3631167028862bE2a173976CA11";
function _pad32(hex) { const h = String(hex).replace(/^0x/, ""); return h + "0".repeat((64 - (h.length % 64)) % 64); }
function _encAddr(a) { return String(a).toLowerCase().replace(/^0x/, "").padStart(64, "0"); }
function _encUint(n) { return BigInt(n).toString(16).padStart(64, "0"); }
function _encodeOwnerOfCalls(ids, contract) {
  const n = ids.length;
  const caddr = contract || CONFIG.contract;
  const tuples = ids.map((id) => {
    const data = "6352211e" + _encUint(id);
    const bytes = _pad32(_encUint(data.length / 2) + data);
    return _encAddr(caddr) + _encUint(1) + _encUint(0x60) + bytes;
  });
  let cur = 32 * n;
  const offsets = [];
  tuples.forEach((t) => { offsets.push(cur); cur += t.length / 2; });
  return "0x82ad56cb" + _encUint(0x20) + _encUint(n) + offsets.map(_encUint).join("") + tuples.join("");
}
function _decodeOwnerOfResults(hex, ids) {
  const h = String(hex || "").replace(/^0x/, "");
  if (h.length < 128) return [];
  const arrOff = Number(BigInt("0x" + h.slice(0, 64))) * 2;
  const n = Number(BigInt("0x" + h.slice(arrOff, arrOff + 64)));
  const base = arrOff + 64;
  const out = [];
  for (let i = 0; i < n && i < ids.length; i++) {
    const off = Number(BigInt("0x" + h.slice(base + i * 64, base + (i + 1) * 64))) * 2 + base;
    const succ = Number(BigInt("0x" + h.slice(off, off + 64)));
    if (!succ) continue;
    const bOff = Number(BigInt("0x" + h.slice(off + 64, off + 128))) * 2 + off;
    const bLen = Number(BigInt("0x" + h.slice(bOff, bOff + 64)));
    if (bLen < 32) continue;
    const data = h.slice(bOff + 64, bOff + 64 + bLen * 2);
    const addr = "0x" + data.slice(24, 64).toLowerCase();
    if (addr !== "0x0000000000000000000000000000000000000000") out.push({ id: ids[i], owner: addr });
  }
  return out;
}
let _totalSupplyMemo = null;
const _totalSupplyByContract = {};
const _ownedCache = {};
const MAX_SUPPLY = 2222;
const SUPPLY_CACHE_KEY = "belief_supply_v1";
const _supplyCache = { total: null, at: 0, inflight: null, gen: 0 };
(function _restoreSupplyCache() {
  try {
    const o = JSON.parse(localStorage.getItem(SUPPLY_CACHE_KEY) || "null");
    if (o && typeof o.total === "number" && o.total >= 0 && o.total <= 100000) {
      _supplyCache.total = o.total;
      _supplyCache.at = Number(o.at) || 0;
      _totalSupplyMemo = o.total;
      _totalSupplyByContract[String(CONFIG.contract || "").toLowerCase()] = o.total;
    }
  } catch (e) {}
})();
function applySupplyToDom(total) {
  if (typeof total !== "number" || !isFinite(total) || total < 0) return;
  const remaining = Math.max(0, Math.min(MAX_SUPPLY, Math.round(total)));
  const burned = Math.max(0, MAX_SUPPLY - remaining);
  const elS = document.getElementById("statSupply");
  if (elS) { elS.textContent = remaining.toLocaleString("en-US"); elS.dataset.live = "1"; elS.removeAttribute("data-count"); }
  const elH = document.getElementById("statSupplyHero");
  if (elH) elH.textContent = remaining.toLocaleString("en-US");
  const elB = document.getElementById("statBurned");
  if (elB) { elB.textContent = burned.toLocaleString("en-US"); elB.dataset.live = "1"; }
  _totalSupplyMemo = total;
  _totalSupplyByContract[String(CONFIG.contract || "").toLowerCase()] = total;
}
function invalidateSupplyCache() {
  _supplyCache.at = 0;
  _supplyCache.inflight = null;
  _supplyCache.gen++;
  try { _rpcCache.delete("totalSupplyLive"); } catch (e) {}
}
function refreshTotalSupply(force) {
  const now = Date.now();
  if (!force && _supplyCache.total != null && (now - _supplyCache.at) < 8000) {
    applySupplyToDom(_supplyCache.total);
    return Promise.resolve(_supplyCache.total);
  }
  if (_supplyCache.inflight) return _supplyCache.inflight;
  const gen = _supplyCache.gen;
  const p = (async () => {
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const raw = await ethCallRpc(CONFIG.contract, "0x18160ddd", {
          timeout: 5000,
          cacheKey: force ? null : "totalSupplyLive",
          ttl: force ? 0 : 8000,
          dedupeKey: "totalSupply:" + attempt + ":" + (force ? Date.now() : "std")
        });
        if (typeof raw === "string" && /^0x[0-9a-fA-F]+$/.test(raw)) {
          const total = Number(BigInt(raw));
          if (total > 0 && total <= 100000) {
            if (gen !== _supplyCache.gen) return _supplyCache.total;
            _supplyCache.total = total;
            _supplyCache.at = Date.now();
            try { localStorage.setItem(SUPPLY_CACHE_KEY, JSON.stringify({ total: total, at: _supplyCache.at })); } catch (e2) {}
            applySupplyToDom(total);
            return total;
          }
        }
      } catch (e) { lastErr = e; }
      if (attempt < 2) await new Promise((r) => setTimeout(r, 300 + attempt * 450));
    }
    if (_supplyCache.total != null) { applySupplyToDom(_supplyCache.total); return _supplyCache.total; }
    throw lastErr || new Error("Could not read total supply");
  })();
  _supplyCache.inflight = p;
  p.then(() => { if (_supplyCache.inflight === p) _supplyCache.inflight = null; }, () => { if (_supplyCache.inflight === p) _supplyCache.inflight = null; });
  return p;
}
async function getTotalSupply(force) {
  try { return await refreshTotalSupply(force); }
  catch (e) { return _supplyCache.total != null ? _supplyCache.total : MAX_SUPPLY; }
}
async function fetchOwnedTokenIds(wallet, contract) {
  const me = String(wallet || "").toLowerCase();
  if (!EVM.test(me)) return [];
  const caddr = (contract && EVM.test(contract)) ? contract : CONFIG.contract;
  const cacheKey = me + ":" + caddr.toLowerCase();
  const cached = _ownedCache[cacheKey];
  if (cached && Date.now() - cached.at < 30000) return cached.ids.slice();
  const call = (to, data, timeoutMs) => ethCallRpc(to, data, { timeout: timeoutMs || 8000 });
  let total = await getTotalSupply();
  if (!total || total > 50000) total = MAX_SUPPLY;
  _totalSupplyByContract[caddr.toLowerCase()] = total;
  const CHUNK = 400;
  const chunks = [];
  for (let start = 1; start <= total; start += CHUNK) {
    const ids = [];
    for (let id = start; id <= Math.min(total, start + CHUNK - 1); id++) ids.push(id);
    chunks.push(ids);
  }
  const results = await Promise.all(chunks.map(async (ids) => {
    const data = _encodeOwnerOfCalls(ids, caddr);
    let result = null, lastErr = null;
    for (let attempt = 0; attempt < 3 && result === null; attempt++) {
      try { result = await call(MULTICALL3_ADDR, data, 12000); }
      catch (err) { lastErr = err; await new Promise((r) => setTimeout(r, 600 + attempt * 800)); }
    }
    if (result === null) throw lastErr || new Error("RPC busy");
    return _decodeOwnerOfResults(result, ids).filter((o) => o.owner === me).map((o) => String(o.id));
  }));
  const found = [];
  results.forEach((list) => list.forEach((id) => found.push(id)));
  found.sort((a, b) => Number(a) - Number(b));
  _ownedCache[cacheKey] = { ids: found, at: Date.now() };
  return found;
}
async function fetchUsedTokenIds(projectId) {
  const used = new Set();
  if (CONFIG.endpoint) {
    try {
      const r = await jsonp({ action: "usedTokens", project: projectId });
      if (r && r.ok && Array.isArray(r.tokenIds)) r.tokenIds.forEach((t) => used.add(String(t)));
      return used;
    } catch (e) { /* fall through to local */ }
  }
  localClaims().forEach((c) => {
    if (!c || c.status === "removed" || (c.project || "belief") !== projectId) return;
    String(c.tokenIds || "").split(/[\s,|]+/).filter(Boolean).forEach((t) => used.add(String(t)));
  });
  return used;
}

/* ---------- low-fee transaction helper (chain gas is ~0.02 gwei; avoid wallet over-quotes) ---------- */
async function rpcGasPrice() {
  try {
    const r = await beliefRpc("eth_gasPrice", [], { timeout: 4000 });
    if (typeof r === "string") return BigInt(r);
  } catch (e) { /* ignore */ }
  return 20000000n;
}
async function rpcEstimateGas(from, to, data) {
  try {
    const r = await beliefRpc("eth_estimateGas", [{ from: from, to: to, data: data }], { timeout: 5000 });
    if (typeof r === "string") return BigInt(r);
  } catch (e) { /* ignore */ }
  return null;
}
async function ensureVaultApproval(owner, operator, onStatus, contract) {
  const nftContract = (contract && EVM.test(contract)) ? contract : CONFIG.contract;
  // ERC721 setApprovalForAll(operator, true) — needed once before the vault can pull your NFTs (flip/swap).
  const isApproved = async () => {
    const r = await ethCallRpc(nftContract, "0xe985e9c5" + owner.toLowerCase().replace(/^0x/, "").padStart(64, "0") + operator.toLowerCase().replace(/^0x/, "").padStart(64, "0"), { timeout: 5000 });
    return typeof r === "string" && BigInt(r) !== 0n;
  };
  if (await isApproved()) return true;
  if (onStatus) onStatus("Step 1 of 2 — approve the vault in your wallet to move your BELIEF NFTs…");
  const data = "0xa22cb465" + operator.toLowerCase().replace(/^0x/, "").padStart(64, "0") + "1".padStart(64, "0");
  const txHash = await sendTxLowFee(owner, nftContract, data);
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, i < 4 ? 700 : 1500));
    let j = null;
    try { const raw = await beliefRpc("eth_getTransactionReceipt", [txHash], { timeout: 4000 }); j = { result: raw }; } catch (e) {}
    if (j && j.result) {
      if (j.result.status === "0x0") throw new Error("Approval transaction reverted on-chain.");
      break;
    }
  }
  return true;
}

async function sendTxLowFee(from, to, data) {
  const fee = (await rpcGasPrice()) * 12n / 10n + 1000000n;
  const tx = { from: from, to: to, data: data, gasPrice: "0x" + fee.toString(16) };
  const est = await rpcEstimateGas(from, to, data);
  if (est) tx.gas = "0x" + ((est * 13n) / 10n).toString(16);
  const eth = beliefEth();
  if (!eth) throw new Error("No wallet detected. Connect a wallet first.");
  return eth.request({ method: "eth_sendTransaction", params: [tx] });
}

/* ==========================================================
   Hash router + nav
   ========================================================== */
const ROUTES = ["home", "claim", "stake", "flip", "swap", "campaigns", "announcements", "roadmap", "activity", "myclaims", "admin", "manager"];
const ALL_VIEWS = ROUTES.concat(["campaign"]);
let currentRoute = "";

/* Clean path router.
   Real URLs: /, /claim, /stake, /flip, /swap, /campaigns, /announcements,
   /roadmap, /activity, /myclaims, /manager, /admin and /c/<slug>.
   Old #hash links (#claim, #c/<slug>, ...) still open the right page and are
   silently rewritten to the clean path. Home-page anchors (#gallery, #how,
   #faq) stay as hashes. */
function _legacyHashTarget() {
  const h = String(location.hash || "").replace(/^#/, "");
  if (!h) return null;
  if (h.indexOf("c/") === 0) {
    const s = h.slice(2).split("?")[0];
    try { return { route: "campaign", slug: decodeURIComponent(s).trim() }; } catch (e) { return { route: "campaign", slug: s.trim() }; }
  }
  const clean = h.split("?")[0];
  if (clean.indexOf("flip/") === 0) return { route: "flip", slug: "" };
  if (ROUTES.indexOf(clean) >= 0) return { route: clean, slug: "" };
  return null;
}

function campaignSlugFromHash() {
  const m = /^\/c\/([^\/?#]+)/.exec(location.pathname || "");
  if (m) { try { return decodeURIComponent(m[1]).trim(); } catch (e) { return m[1].trim(); } }
  const lg = _legacyHashTarget();
  return (lg && lg.route === "campaign") ? lg.slug : "";
}

/* Fortune Spin wheel URLs: /flip/wheel plus aliases. Old game URLs still open the wheel. */
const FLIP_GAME_SLUGS = { wheel: "wheel" };
const FLIP_SLUG_GAMES = {
  "wheel": "wheel", "fortune-spin": "wheel", "belief-spin": "wheel", "belief-wheel": "wheel", "spin": "wheel", "prize-wheel": "wheel", "wheel-of-fortune": "wheel",
  "coin-toss": "wheel", "coin": "wheel", "flip-your-luck": "wheel", "reel": "wheel",
  "mystery-box": "wheel", "box": "wheel", "card-pick": "wheel", "cards": "wheel"
};
function flipSlugForGame(game) { return FLIP_GAME_SLUGS[game] || ""; }
function flipGameFromPath(pathname) {
  const seg = String(pathname || location.pathname || "").replace(/^\/+|\/+$/g, "").toLowerCase();
  const m = /^flip\/([^\/?#]+)/.exec(seg);
  if (!m) return "";
  const raw = m[1];
  try { return FLIP_SLUG_GAMES[decodeURIComponent(raw)] || ""; } catch (e) { return FLIP_SLUG_GAMES[raw] || ""; }
}
function flipGameFromLocation() {
  const g = flipGameFromPath(location.pathname);
  if (g) return g;
  const h = String(location.hash || "").replace(/^#/, "");
  const m = /^flip\/([^\/?#]+)/.exec(h.toLowerCase());
  if (m) return FLIP_SLUG_GAMES[m[1]] || "";
  return "";
}
function setFlipGameUrl(game, replace) {
  try {
    const slug = flipSlugForGame(game);
    const target = slug ? "/flip/" + slug : "/flip";
    if ((location.pathname + location.search + location.hash) === target) return;
    if (replace) history.replaceState({ flipGame: game || "" }, "", target);
    else history.pushState({ flipGame: game || "" }, "", target);
  } catch (e) {}
}

try {
  window.__flipSetGameUrl = setFlipGameUrl;
  window.__flipGameFromLocation = flipGameFromLocation;
  window.__flipSlugForGame = flipSlugForGame;
} catch (e) {}

function routeFromHash() {
  const seg = String(location.pathname || "/").replace(/^\/+|\/+$/g, "").toLowerCase();
  if (seg.indexOf("c/") === 0) return "campaign";
  if (seg.indexOf("flip/") === 0) return "flip";
  if (ROUTES.indexOf(seg) >= 0) return seg;
  const lg = _legacyHashTarget();
  if (lg) return lg.route;
  if (/^flip\//.test(String(location.hash || "").replace(/^#/, "").toLowerCase())) return "flip";
  return "home";
}

function pathForRoute(route, slug) {
  if (route === "campaign") return "/c/" + encodeURIComponent(slug || "");
  if (route === "flip" && slug) return "/flip/" + encodeURIComponent(slug);
  if (!route || route === "home") return "/";
  return "/" + route;
}

/* Rewrite old #hash URLs (and /home) to the clean path without reloading. */
function normalizeUrl(route, slug) {
  try {
    let want = pathForRoute(route, slug || campaignSlugFromHash());
    if (route === "flip" && !slug) {
      const g = flipGameFromLocation();
      if (g) want = pathForRoute("flip", flipSlugForGame(g));
    }
    const search = location.search || "";
    const cur = location.pathname + search + location.hash;
    const keepQuery = (route === "manager" || route === "announcements" || route === "claim" || route === "campaign");
    const target = want + (keepQuery ? search : "");
    if (route === "home") {
      // keep an in-page anchor (#gallery, #how ...) on the home page
      const lg = _legacyHashTarget();
      const anchor = lg ? "" : (location.hash && location.hash !== "#home" ? location.hash : "");
      const t2 = "/" + anchor;
      if (cur !== t2) history.replaceState(null, "", t2);
      return;
    }
    if (cur !== target) history.replaceState(null, "", target);
  } catch (e) {}
}

/* Page-transition wrapper: native View Transitions crossfade when supported,
   plus a light sweep overlay on every route change. */
function beliefSweep() {
  try {
    if (reduceMotion) return;
    const old = document.querySelector(".belief-sweep");
    if (old) old.remove();
    const el = document.createElement("div");
    el.className = "belief-sweep";
    document.body.appendChild(el);
    setTimeout(() => { try { el.remove(); } catch (e) {} }, 460);
  } catch (e) {}
}
function paintRoute(route) {
  const _prev = window.__lastPaintedRoute || "";
  // Always close the desktop menu on any route paint (even when re-painting the same route),
  // and clear any stale scroll-lock class that could block mouse-wheel scrolling.
  try { if (window.__navDrawerClose) window.__navDrawerClose(); } catch (eD) {}
  try {
    document.body.classList.remove("drawer-open");
    document.documentElement.classList.remove("drawer-open");
    document.body.style.removeProperty("overflow");
    document.documentElement.style.removeProperty("overflow");
    var _gateEl = document.getElementById("turnstileGate");
    if (!_gateEl || _gateEl.hidden || _gateEl.style.display === "none") {
      document.documentElement.classList.remove("belief-gate-open");
    }
  } catch (eL) {}
  if (_prev && _prev !== route) {
    try { if (window.__navDrawerMark) window.__navDrawerMark(); } catch (eM) {}
    try { beliefSweep(); } catch (e) {}
  }
  paintRouteInner(route);
}
function paintRouteInner(route) {
  // Animate the view that was showing out briefly (skip on first paint / reduced motion).
  const prevRoute = window.__lastPaintedRoute || "";
  window.__lastPaintedRoute = route;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prevRoute && prevRoute !== route && !reduce) {
    const oldV = $("#view-" + prevRoute);
    if (oldV && oldV.classList.contains("on")) {
      oldV.classList.remove("on");
      oldV.classList.add("view-leaving");
      setTimeout(() => oldV.classList.remove("view-leaving"), 110);
    }
  }
  ALL_VIEWS.forEach((r) => {
    const v = $("#view-" + r);
    if (!v) return;
    if (r === route) {
      // restart the entry animation on every navigation
      v.classList.remove("view-leaving");
      v.classList.remove("on");
      void v.offsetWidth;
      v.classList.add("on");
    } else if (!v.classList.contains("view-leaving")) {
      v.classList.remove("on");
    }
  });
  $$(".nav-links a, .bnav a[data-route]").forEach((a) => {
    const on = a.dataset.route === route;
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  updateNavStyle();
  if (route === "claim" && window.__claimOnShow) window.__claimOnShow();
  if (route === "admin" && window.__adminOnShow) window.__adminOnShow();
  if (route === "stake" && window.__stakeOnShow) window.__stakeOnShow();
  if (route === "flip" && window.__flipOnShow) window.__flipOnShow();
  if (route === "swap" && window.__swapOnShow) window.__swapOnShow();
  if (route === "campaigns" && window.__campaignsOnShow) window.__campaignsOnShow();
  if (route === "announcements" && window.__announcementsOnShow) window.__announcementsOnShow();
  if (route === "home" && window.__homeNewsLoad) window.__homeNewsLoad();
  if (route === "home" && window.__homeCampaignsRefresh) window.__homeCampaignsRefresh();
  if (route === "manager" && window.__managerOnShow) window.__managerOnShow();
  if (route === "campaign" && window.__campaignOnShow) window.__campaignOnShow(campaignSlugFromHash());
  if (route === "activity" && window.__activityOnShow) window.__activityOnShow();
  if (route === "myclaims" && window.__myclaimsOnShow) window.__myclaimsOnShow();
  if (typeof window.__swapFloatSync === "function") { try { window.__swapFloatSync(); } catch (eF) {} }
}

function updateNavStyle() {
  const nav = $("#nav");
  const over = currentRoute === "home" && window.scrollY <= 12;
  nav.classList.toggle("over", over);
  nav.classList.toggle("scrolled", !over);
}

function syncPathForRoute() {
  normalizeUrl(currentRoute, campaignSlugFromHash());
}
function onRouteChange() {
  const lg = _legacyHashTarget();
  const route = routeFromHash();
  const changed = route !== currentRoute;
  currentRoute = route;
  if (route === "campaign") normalizeUrl("campaign", campaignSlugFromHash());
  else if (route === "flip") {
    const g = flipGameFromLocation();
    normalizeUrl("flip", g ? flipSlugForGame(g) : "");
  }
  else if (lg || route !== "home") normalizeUrl(route);
  paintRoute(route);
  try { if (typeof window.__flipSyncRoute === "function") window.__flipSyncRoute(); } catch (e) {}
  if (lg || route === "campaign") {
    if (changed) window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  } else if (route !== "home") {
    if (changed) window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  } else {
    // in-page anchor on home (e.g. #gallery, #how, #faq)
    const raw = String(location.hash || "").replace(/^#/, "");
    const target = raw ? document.getElementById(raw) : null;
    if (target) {
      setTimeout(() => target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }), 30);
    } else if (changed) {
      window.scrollTo(0, 0);
    }
  }
}

window.addEventListener("hashchange", function () {
  if (/^#discord=/.test(location.hash || "")) { handleDiscordReturnHash().then(function (handled) { if (!handled) onRouteChange(); }); return; }
  onRouteChange();
});
window.addEventListener("popstate", function () {
  if (/^#discord=/.test(location.hash || "")) return;
  onRouteChange();
});

// Direct route switching: works even where hash navigation or history.replaceState is blocked
// (sandboxed previews, embedded browsers, some hosts). The view changes immediately; the URL is best-effort.
function setUrlHash(id) {
  // Route ids become clean paths; anything else stays an in-page hash anchor.
  try {
    if (ROUTES.indexOf(id) >= 0 || String(id).indexOf("c/") === 0 || String(id).indexOf("flip/") === 0) {
      const isC = String(id).indexOf("c/") === 0;
      const isFG = String(id).indexOf("flip/") === 0;
      const target = isC ? "/c/" + encodeURIComponent(id.slice(2)) : isFG ? "/flip/" + id.slice(5) : pathForRoute(id);
      const cur = location.pathname + (location.search || "") + location.hash;
      if (cur !== target) history.pushState(null, "", target);
      return;
    }
    const target = "/" + (location.pathname === "/" ? "" : "") + "#" + id;
    if (location.hash !== "#" + id) history.replaceState(null, "", "/#" + id);
  } catch (err) { /* ignore */ }
}
function navigateTo(id) {
  if (ROUTES.indexOf(id) >= 0 || String(id).indexOf("c/") === 0 || String(id).indexOf("flip/") === 0) {
    const isCamp = String(id).indexOf("c/") === 0;
    const isFlipGame = String(id).indexOf("flip/") === 0;
    const route = isCamp ? "campaign" : isFlipGame ? "flip" : id;
    const changed = currentRoute !== route;
    currentRoute = route;
    try {
      if (isCamp) history.pushState(null, "", "/c/" + encodeURIComponent(id.slice(2)));
      else if (isFlipGame) {
        const g = flipGameFromPath(id);
        history.pushState({ flipGame: g || "" }, "", g ? "/flip/" + flipSlugForGame(g) : "/flip");
      }
      else if (id === "home") history.pushState(null, "", "/");
      else history.pushState(null, "", pathForRoute(id));
    } catch (e) {}
    paintRoute(route);
    if (changed) window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    return true;
  }
  const t = document.getElementById(id);
  if (t) {
    if (currentRoute !== "home") { currentRoute = "home"; paintRoute("home"); }
    setUrlHash(id);
    t.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    return true;
  }
  return false;
}

document.addEventListener("click", (e) => {
  // Clean-path links (/swap, /claim, /c/<slug> ...) navigate in-app (no reload).
  const pa = e.target && e.target.closest ? e.target.closest('a[href^="/"]') : null;
  if (pa && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && pa.target !== "_blank" && !pa.hasAttribute("download")) {
    const href = pa.getAttribute("href") || "";
    let path = href.split("?")[0].split("#")[0];
    const seg = path.replace(/^\/+|\/+$/g, "");
    if (path === "/" || ROUTES.indexOf(seg) >= 0 || seg.indexOf("c/") === 0 || seg.indexOf("flip/") === 0) {
      e.preventDefault();
      const q = href.indexOf("?") >= 0 ? href.slice(href.indexOf("?")) : "";
      if (seg.indexOf("c/") === 0) navigateTo("c/" + decodeURIComponent(seg.slice(2)));
      else if (seg.indexOf("flip/") === 0) navigateTo("flip/" + seg.slice(5));
      else navigateTo(seg || "home");
      if (q) { try { history.replaceState(null, "", (seg.indexOf("c/") === 0 ? "/c/" + seg.slice(2) : (seg ? "/" + seg : "/")) + q); } catch (e2) {} }
      return;
    }
  }
  const a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
  if (!a) return;
  const id = (a.getAttribute("href") || "").slice(1);
  if (!id) return;
  if (ROUTES.indexOf(id) >= 0 || id.indexOf("c/") === 0 || a.hasAttribute("data-route")) {
    e.preventDefault();
    navigateTo(id);
    return;
  }
  if (a.hasAttribute("data-scroll")) return; // handled by the data-scroll listener
  const target = document.getElementById(id);
  if (target && !target.closest(".view:not(.on)")) {
    e.preventDefault();
    navigateTo(id);
  }
}, true);

window.addEventListener("scroll", updateNavStyle, { passive: true });
/* bottom nav replaces the old hamburger menu */
$$("[data-scroll]").forEach((a) => {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    const id = a.dataset.scroll;
    if (currentRoute !== "home") {
      navigateTo("home");
      setTimeout(() => { const t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
    } else {
      const t = document.getElementById(id);
      if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
      try { history.replaceState(null, "", "/#" + id); } catch (e2) {}
    }
  });
});

/* ==========================================================
   HOME view — reel, gallery, counters, reveal, marquee
   ========================================================== */
(function homeInit() {
  // Paint the last known supply immediately, then refresh from chain in parallel with everything else.
  if (_supplyCache.total != null) applySupplyToDom(_supplyCache.total);
  refreshTotalSupply(false).catch(() => {});
  const v = $("#reelVideo");
  if (v) {
    const s1 = document.createElement("source");
    s1.src = REEL_WEBM || REEL_MP4;
    s1.type = REEL_WEBM ? "video/webm" : "video/mp4";
    const s2 = document.createElement("source");
    s2.src = REEL_MP4;
    s2.type = "video/mp4";
    v.appendChild(s1);
    v.appendChild(s2);
    v.addEventListener("playing", () => v.classList.add("on"), { once: true });
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }

  const grid = $("#galleryGrid");
  if (grid) {
    const items = ART.slice(0, 6);
    grid.innerHTML = items.map((a) =>
      '<figure class="gal-item"><img src="' + a.src + '" alt="' + esc(a.name || "BELIEF piece") + '" loading="lazy">' +
      '<figcaption class="gal-cap"><b>' + esc(a.name || "BELIEF") + '</b><i>' + esc(a.tier || "") + '</i></figcaption></figure>'
    ).join("");
    const gc = $("#galCount");
    if (gc) gc.textContent = items.length;
  }

  const a0 = ART[0];
  if (a0) {
    const img = $("#bandArt");
    if (img) img.src = a0.src;
    const b = $("#bandBadge");
    if (b) b.textContent = a0.name || "Holder piece";
  }
  // Live projects + thresholds on the home page (from the backend settings).
  async function loadHomeLive() {
    let st = null;
    try { st = await loadSettings(); } catch (e) { st = null; }
    const list = normalizeProjects((st && st.projects) || []);
    const live = list.filter((p) => projectStatus(p) === "live");
    const wrap = $("#homeProjects");
    const tf = $("#tierFcfs"), tg = $("#tierGtd"), fc = $("#tierFcfsCap"), gc2 = $("#tierGtdCap");
    const statF = $("#statFcfs"), statG = $("#statGtd");
    if (live.length) {
      const p0 = live[0];
      const th0 = projectThresholds(p0);
      const m0t = projectSpotMode(p0);
      const hasFt = m0t === "both" || m0t === "fcfs";
      const hasGt = m0t === "both" || m0t === "gtd";
      if (tf) tf.textContent = hasFt ? (th0.fcfs + "+ BELIEF") : "—";
      if (tg) tg.textContent = hasGt ? (th0.gtd + "+ BELIEF") : "—";
      if (fc) fc.textContent = hasFt ? (th0.fcfs + "+ BELIEF holders · " + (p0.fcfsCap ? "capped " + p0.fcfsCap : "open spots") + (p0.fcfsPoints ? " · or " + p0.fcfsPoints + "+ points" : "")) : "Not offered on this campaign";
      if (gc2) gc2.textContent = hasGt ? (th0.gtd + "+ BELIEF holders · " + (p0.gtdCap ? "capped " + p0.gtdCap : "open spots") + (p0.gtdPoints ? " · or " + p0.gtdPoints + "+ points" : "")) : "Not offered on this campaign";
      const m0 = projectSpotMode(p0);
      const hasF = m0 === "both" || m0 === "fcfs";
      const hasG = m0 === "both" || m0 === "gtd";
      if (statF) statF.textContent = hasF ? String(th0.fcfs) : "—";
      if (statG) statG.textContent = hasG ? String(th0.gtd) : "—";
    } else {
      if (tf) tf.textContent = "FCFS";
      if (tg) tg.textContent = "GTD";
      if (fc) fc.textContent = "No live projects right now";
      if (gc2) gc2.textContent = "No live projects right now";
      if (statF) statF.textContent = "—";
      if (statG) statG.textContent = "—";
    }
    // Current total supply — updates automatically as NFTs are burned (live from the contract).
    if (_supplyCache.total != null) applySupplyToDom(_supplyCache.total);
    try { await refreshTotalSupply(false); } catch (eSup) { /* keep last known supply */ }
    // Total NFTs staked in the staking contract (live from chain).
    try {
      const sa = stakingContractAddr();
      if (sa) {
        const rawStaked = await ethCallRpc(sa, "0x817b1cd2", { timeout: 5000, cacheKey: "stakedTotal", ttl: 10000 });
        if (typeof rawStaked === "string") {
          const staked = Number(BigInt(rawStaked));
          const el = $("#statStaked");
          if (el) el.textContent = staked.toLocaleString("en-US");
        }
      }
    } catch (e) { /* leave — */ }

    if (!wrap) return;
    if (!live.length) {
      if (wrap.dataset.sig !== "empty") {
        wrap.dataset.sig = "empty";
        wrap.innerHTML = '<span class="token-empty">No live projects right now — check back soon.</span>';
      }
      return;
    }
    const html = live.map((p) => {
      const th = projectThresholds(p);
      const logo = p.logo ? '<img class="pc-logo" src="' + esc(p.logo) + '" alt="' + esc(p.name) + ' logo" loading="lazy">' : "";
      const bits = [];
      const pmode = projectSpotMode(p);
      if (pmode === "spot") {
        bits.push("Spots" + (p.spotCap ? " " + p.spotCap : ""));
        bits.push("Min " + th.spot + "+");
        if (p.spotPoints) bits.push("or " + p.spotPoints + "+ pts");
        if (p.burnEnabled) { const sb = burnRequirement(p, th.spot); if (sb) bits.push("Burn " + sb.burn + " (no hold)"); }
      } else {
        if (pmode !== "gtd") { bits.push("FCFS " + th.fcfs + "+"); if (p.fcfsCap) bits.push("FCFS cap " + p.fcfsCap); if (p.fcfsPoints) bits.push("or " + p.fcfsPoints + "+ pts"); }
        if (pmode !== "fcfs") { bits.push("GTD " + th.gtd + "+"); if (p.gtdCap) bits.push("GTD cap " + p.gtdCap); if (p.gtdPoints) bits.push("or " + p.gtdPoints + "+ pts"); }
        if (p.burnEnabled) {
          const gb = pmode !== "fcfs" ? burnRequirement(p, th.gtd) : null;
          const fb = pmode !== "gtd" ? burnRequirement(p, th.fcfs) : null;
          if (gb && fb) bits.push("Burn " + gb.burn + " for GTD / " + fb.burn + " for FCFS (no hold)");
          else if (gb) bits.push("Burn " + gb.burn + " for GTD (no hold)");
          else if (fb) bits.push("Burn " + fb.burn + " for FCFS (no hold)");
        }
      }
      if (p.endAt) {
        const t = Date.parse(p.endAt);
        if (!isNaN(t)) bits.push("Ends " + new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }));
      }
      return projectCardSplitHtml(p, "Live", "live", bits.join(" · "), "Claim your spot", true, ' data-home-project="' + esc(p.id) + '"');
    }).join("");
    if (wrap.dataset.sig === html) return;
    wrap.dataset.sig = html;
    wrap.innerHTML = html;
    $$("[data-home-project]", wrap).forEach((el) => {
      el.addEventListener("click", () => {
        const pid = el.dataset.homeProject;
        if (window.__openClaimSpotModal) { window.__openClaimSpotModal({ projectId: pid, mode: "claim" }); return; }
        window.__claimPreselect = pid;
        navigateTo("claim");
      });
    });
  }
  loadHomeLive();
  window.__homeLiveRefresh = loadHomeLive;
  // Keep supply/burn counters and live project cards fresh automatically.
  setInterval(() => {
    if (document.hidden) return;
    refreshTotalSupply(false).catch(() => {});
    if (currentRoute === "home") loadHomeLive();
  }, 12000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    refreshTotalSupply(false).catch(() => {});
    if (currentRoute === "home") loadHomeLive();
  });

  // counters
  const nodes = $$("[data-count]").filter((n) => n.id !== "statSupply" && n.dataset.live !== "1");
  if (reduceMotion) {
    nodes.forEach((n) => (n.textContent = fmt(+n.dataset.count)));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        if (el.id === "statSupply" || el.dataset.live === "1") { io.unobserve(el); return; }
        const target = +el.dataset.count;
        const start = performance.now(), dur = 1100;
        function step(t) {
          const p = Math.min(1, (t - start) / dur);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = fmt(Math.round(target * eased));
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
        io.unobserve(el);
      });
    }, { threshold: 0.4 });
    nodes.forEach((n) => io.observe(n));
  }

  // reveal on scroll
  const els = $$(".rv");
  if (reduceMotion) {
    els.forEach((e) => e.classList.add("in"));
  } else {
    const io2 = new IntersectionObserver((entries) => {
      entries.forEach((en, i) => {
        if (en.isIntersecting) {
          setTimeout(() => en.target.classList.add("in"), Math.min(i * 70, 280));
          io2.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    els.forEach((e) => io2.observe(e));
  }

  // marquee
  const traits = ["Faith", "Identity", "Unity", "Coexistence", "Veils & kufis", "Prayer beads",
    "Stained glass", "Starfields", "Crosses", "Zellige tile", "Hand-inked", "2,222 faces"];
  const track = $("#mq");
  if (track) {
    const html = traits.map((t) => "<span>" + t + "</span>").join("");
    track.innerHTML = html + html;
  }

  const h = CONFIG.handle.replace(/^@+/, "");
  const fx = $("#footX"); if (fx) fx.href = "https://x.com/" + h;
  const yr = $("#yr"); if (yr) yr.textContent = new Date().getFullYear();
  const ch = $("#claimHandleHint"); if (ch) ch.textContent = "@" + h;
})();

/* ==========================================================
   CLAIM view
   ========================================================== */
/* ==========================================================
   Task link countdown (15 seconds)
   Simple link tasks (follow / like / repost / telegram / other) can no
   longer be ticked by hand. Opening the task link starts a 15-second
   countdown; when it ends the task ticks itself. The start time is kept
   in localStorage so leaving the tab or reloading the page keeps it going.
   Discord, Comment and Tag tasks are not touched by this.
   ========================================================== */
const TASK_WAIT_MS = 15000;
const K_TASK_PENDING = "belief_v2_task_pending";
const _taskScopes = {};
let _taskTimer = null;
function _taskPendingAll() { try { const v = JSON.parse(localStorage.getItem(K_TASK_PENDING) || "{}"); return (v && typeof v === "object") ? v : {}; } catch (e) { return {}; } }
function _taskPendingSave(all) { try { localStorage.setItem(K_TASK_PENDING, JSON.stringify(all)); } catch (e) {} }
function taskPendingSet(scope, i, url) {
  // Re-clicking the link does NOT restart the countdown: keep the first start time.
  const all = _taskPendingAll();
  const k = scope + ":" + i;
  if (all[k] && typeof all[k].at === "number") return all[k];
  all[k] = { at: Date.now(), url: url || "" };
  _taskPendingSave(all);
  return all[k];
}
const K_TASK_DONE = "belief_v2_task_done";
function _taskDoneAll() { try { const v = JSON.parse(localStorage.getItem(K_TASK_DONE) || "{}"); return (v && typeof v === "object") ? v : {}; } catch (e) { return {}; } }
function _taskDoneSave(all) { try { localStorage.setItem(K_TASK_DONE, JSON.stringify(all)); } catch (e) {} }
function taskDoneGet(scope, id) { const all = _taskDoneAll(); return all[scope + ":" + id] || null; }
function taskDoneSet(scope, id, url) { const all = _taskDoneAll(); all[scope + ":" + id] = { at: Date.now(), url: url || "" }; _taskDoneSave(all); }
/* ==========================================================
   Task comment ownership — one X comment can be credited to
   only ONE task. A comment is identified by its X status ID.
   Tracked locally (localStorage) and, when the additive backend
   snippet apps-script-task-comments.gs is deployed, on the
   backend too (actions: checkCommentUse / recordCommentUse /
   getUsedComments) so reuse across devices/browsers is caught.
   ========================================================== */
const K_COMMENT_USE = "belief_v2_comment_use";
const TASK_COMMENT_REUSE_MSG = "This comment was already used for another task. Please leave a fresh comment on this task's post.";
const TASK_COMMENT_SAME_TASK_MSG = "This comment was already used for this task. Please leave a fresh comment on this task's post.";
const TASK_COMMENT_WRONG_POST_MSG = "That comment isn't a reply to this task's post. Open this task's post on X, leave a fresh comment there, then paste the link to your comment.";

function parseXCommentLink(raw) {
  const s = String(raw || "").trim();
  const m = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/([0-9]+)/i.exec(s);
  if (!m) return null;
  return { handle: m[1].toLowerCase(), statusId: m[2] };
}
function commentTaskKey(scope, task, index) {
  const id = (task && task.id != null && String(task.id).trim()) ? String(task.id).trim() : ("idx-" + index);
  return String(scope || "task") + ":" + id;
}
function _commentUseAll() {
  try { const v = JSON.parse(localStorage.getItem(K_COMMENT_USE) || "{}"); return (v && typeof v === "object") ? v : {}; } catch (e) { return {}; }
}
function _commentUseSave(all) { try { localStorage.setItem(K_COMMENT_USE, JSON.stringify(all)); } catch (e) {} }
function _commentUseRecordLocal(statusId, taskKey, url, wallet) {
  if (!statusId) return;
  const all = _commentUseAll();
  const cur = all[statusId];
  if (cur && cur.taskKey && cur.taskKey !== taskKey) return; // first owner keeps the comment
  all[statusId] = {
    taskKey: String(taskKey || ""),
    url: String(url || ""),
    wallet: String(wallet || "").toLowerCase(),
    at: (cur && cur.at) || Date.now(),
    derived: !!(cur && cur.derived)
  };
  _commentUseSave(all);
}
/* Extract comment status IDs from an existing claim/task record returned by the
   backend (or stored locally). Only comment-type tasks are considered so a
   task's target post link is never mistaken for a comment. */
function _commentLinksFromClaimRecord(c) {
  const out = [];
  if (!c || typeof c !== "object") return out;
  const scope = String(c.campaignSlug || c.slug || c.campaign || c.project || "claim");
  const keyPrefix = (c.campaignSlug || c.slug || c.campaign) ? "campaign:" : "project:";
  let parsed = c.tasksJson;
  if (typeof parsed === "string" && parsed.trim()) {
    try { parsed = JSON.parse(parsed); } catch (e) { parsed = null; }
  }
  if (Array.isArray(parsed)) {
    parsed.forEach(function (it, idx) {
      if (!it || typeof it !== "object") return;
      if (String(it.type || "").toLowerCase() !== "comment") return;
      const link = String(it.link || it.url || it.commentUrl || "");
      const p = parseXCommentLink(link);
      if (!p) return;
      out.push({ statusId: p.statusId, taskKey: keyPrefix + scope + ":" + String(it.id || idx), url: link });
    });
  }
  const taskTexts = Array.isArray(c.tasks) ? c.tasks : (typeof c.tasks === "string" ? c.tasks.split(/\n|\|\|/) : []);
  taskTexts.forEach(function (line, idx) {
    const s = String(line || "");
    if (!/\bcomment\b/i.test(s)) return;
    const urls = s.match(/https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/[A-Za-z0-9_]+\/status(?:es)?\/[0-9]+/ig) || [];
    urls.forEach(function (u, j) {
      const p = parseXCommentLink(u);
      if (p) out.push({ statusId: p.statusId, taskKey: keyPrefix + scope + ":legacy-" + idx + "-" + j, url: u });
    });
  });
  return out;
}
function seedCommentUsageFromClaimRecords(records) {
  const list = Array.isArray(records) ? records : (records ? [records] : []);
  if (!list.length) return;
  const all = _commentUseAll();
  let changed = false;
  list.forEach(function (c) {
    if (!c || typeof c !== "object") return;
    _commentLinksFromClaimRecord(c).forEach(function (x) {
      if (!x.statusId || all[x.statusId]) return;
      all[x.statusId] = { taskKey: x.taskKey, url: x.url, wallet: String(c.wallet || "").toLowerCase(), at: Date.parse(c.timestamp || c.ts || "") || 0, derived: true };
      changed = true;
    });
  });
  if (changed) _commentUseSave(all);
}
function _commentUsageSeedFromLocalClaims() {
  try { seedCommentUsageFromClaimRecords(localClaims()); } catch (e) {}
  return _commentUseAll();
}
function checkCommentReuseLocal(statusId, taskKey) {
  if (!statusId) return null;
  const all = _commentUsageSeedFromLocalClaims();
  const rec = all[statusId];
  if (!rec) return null;
  if (rec.taskKey === taskKey) return { sameTask: true, rec: rec };
  return { sameTask: false, rec: rec };
}
function _taskCommentsBackendCall(action, params, timeoutMs) {
  if (typeof CONFIG === "undefined" || !CONFIG || !CONFIG.endpoint) return Promise.resolve({ ok: false, unavailable: true });
  const req = Object.assign({ action: action }, params || {});
  let p;
  try { p = backendAction(req, timeoutMs || 8000); } catch (e) { return Promise.resolve({ ok: false, unavailable: true }); }
  return Promise.resolve(p).catch(function () { return { ok: false, unavailable: true }; });
}
async function checkCommentUseRemote(statusId, taskKey, targetStatusId, xHandle, commentUrl) {
  const r = await _taskCommentsBackendCall("checkCommentUse", {
    commentStatusId: statusId,
    taskKey: taskKey,
    targetStatusId: targetStatusId || "",
    xHandle: xHandle || "",
    commentUrl: commentUrl || ""
  }, 8000);
  if (!r || typeof r !== "object") return { available: false };
  if (r.ok === false) {
    if (r.code === "already_used" || r.code === "wrong_post") {
      return { available: true, used: r.code === "already_used", sameTask: false, wrongPost: r.code === "wrong_post", message: r.message || r.error || "", usedFor: r.usedFor || null };
    }
    return { available: false }; // unknown action / backend not deployed yet
  }
  return { available: true, used: !!r.used, sameTask: !!r.sameTask, wrongPost: !!r.wrongPost, message: r.message || "", usedFor: r.usedFor || null };
}
function recordCommentUseRemote(wallet, taskKey, taskId, statusId, targetStatusId, commentUrl, xHandle, scope) {
  return _taskCommentsBackendCall("recordCommentUse", {
    wallet: wallet || "",
    taskKey: taskKey || "",
    taskId: taskId || "",
    commentStatusId: statusId || "",
    targetStatusId: targetStatusId || "",
    commentUrl: commentUrl || "",
    xHandle: xHandle || "",
    scope: scope || ""
  }, 8000);
}
async function verifyCommentLinkForTask(opts) {
  opts = opts || {};
  const raw = String(opts.raw || "").trim();
  const task = opts.task || {};
  const taskKey = String(opts.taskKey || "");
  const allowSameTask = !!opts.allowSameTask;
  const pasted = parseXCommentLink(raw);
  if (!pasted || !pasted.statusId) return { ok: false, error: "Paste a valid link to your comment (https://x.com/…/status/…)." };
  const target = parseXCommentLink(task.url || "");
  if (!target || !target.statusId) return { ok: false, error: "This comment task has no post link configured, so the comment can't be verified." };
  if (pasted.statusId === target.statusId) return { ok: false, error: "That is the original post, not your comment. Open the post, write your comment, then paste the link to your comment." };
  const me = String(opts.userHandle || "").replace(/^@+/, "").toLowerCase();
  if (me && pasted.handle && pasted.handle !== me) return { ok: false, error: "That comment is from @" + pasted.handle + ", but your handle is @" + me + ". Comment from the account you are claiming with." };
  // The link must not be another task's target post (a post link, not a comment).
  const otherTasks = Array.isArray(opts.otherTasks) ? opts.otherTasks : [];
  for (let k = 0; k < otherTasks.length; k++) {
    const ot = otherTasks[k];
    if (!ot || ot.type !== "comment") continue;
    const op = parseXCommentLink(ot.url || "");
    if (op && op.statusId && op.statusId === pasted.statusId) {
      return { ok: false, error: TASK_COMMENT_WRONG_POST_MSG };
    }
  }
  const otherLinks = Array.isArray(opts.otherLinks) ? opts.otherLinks : [];
  for (let k = 0; k < otherLinks.length; k++) {
    const ol = parseXCommentLink(otherLinks[k]);
    if (ol && ol.statusId === pasted.statusId) return { ok: false, error: TASK_COMMENT_REUSE_MSG };
  }
  const local = checkCommentReuseLocal(pasted.statusId, taskKey);
  if (local && !(allowSameTask && local.sameTask)) {
    return { ok: false, error: local.sameTask ? TASK_COMMENT_SAME_TASK_MSG : TASK_COMMENT_REUSE_MSG };
  }
  const remote = await checkCommentUseRemote(pasted.statusId, taskKey, target.statusId, me, raw);
  if (remote && remote.available) {
    if (remote.wrongPost) return { ok: false, error: remote.message || TASK_COMMENT_WRONG_POST_MSG };
    if (remote.used && !(allowSameTask && remote.sameTask)) {
      return { ok: false, error: remote.sameTask ? TASK_COMMENT_SAME_TASK_MSG : (remote.message && /another task/i.test(remote.message) ? remote.message : TASK_COMMENT_REUSE_MSG) };
    }
  }
  return { ok: true, statusId: pasted.statusId, targetStatusId: target.statusId, handle: pasted.handle || me, url: raw };
}
async function validateTaskCommentLinksForSubmit(tasks, state, userHandle, wallet, scopeKey) {
  const list = Array.isArray(tasks) ? tasks : [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const st = state && state[i];
    if (!t || t.type !== "comment" || !st || !st.done || !st.link) continue;
    const taskKey = commentTaskKey(scopeKey, t, i);
    const otherTasks = list.filter(function (_, j) { return j !== i; });
    const otherLinks = list.map(function (tt, j) { return (j !== i && tt.type === "comment" && state[j] && state[j].link) ? state[j].link : ""; }).filter(Boolean);
    const res = await verifyCommentLinkForTask({ raw: st.link, task: t, taskKey: taskKey, userHandle: userHandle, wallet: wallet, otherTasks: otherTasks, otherLinks: otherLinks, allowSameTask: true });
    if (!res.ok) return { ok: false, index: i, error: res.error };
    _commentUseRecordLocal(res.statusId, taskKey, st.link, wallet);
    try { recordCommentUseRemote(wallet, taskKey, t.id || String(i), res.statusId, res.targetStatusId, st.link, userHandle, scopeKey); } catch (e) {}
  }
  return { ok: true };
}
function taskPendingScope(scope) { const all = _taskPendingAll(); const out = []; Object.keys(all).forEach((k) => { if (k.indexOf(scope + ":") === 0) out.push({ key: k, i: k.slice(scope.length + 1), rec: all[k] }); }); return out; }
function taskScopeRegister(scope, handlers) {
  // Only one campaign scope is active at a time.
  if (scope.indexOf("c:") === 0) Object.keys(_taskScopes).forEach((k) => { if (k.indexOf("c:") === 0 && k !== scope) delete _taskScopes[k]; });
  _taskScopes[scope] = handlers;
  taskCountdownRun();
}
function taskCountdownRun() {
  if (_taskTimer) { clearInterval(_taskTimer); _taskTimer = null; }
  const step = () => {
    const all = _taskPendingAll();
    let any = false;
    Object.keys(_taskScopes).forEach((scope) => {
      const h = _taskScopes[scope];
      taskPendingScope(scope).forEach((p) => {
        if (!p.rec || typeof p.rec.at !== "number") { delete all[p.key]; return; }
        const left = TASK_WAIT_MS - (Date.now() - p.rec.at);
        if (left <= 0) {
          delete all[p.key];
          try { h.onDone(p.i, p.rec); } catch (e) {}
        } else {
          any = true;
          try { h.onTick(p.i, p.rec, left); } catch (e) {}
        }
      });
    });
    _taskPendingSave(all);
    if (!any && _taskTimer) { clearInterval(_taskTimer); _taskTimer = null; }
  };
  step();
  const still = Object.keys(_taskScopes).some((scope) => taskPendingScope(scope).length > 0);
  if (still && !_taskTimer) _taskTimer = setInterval(step, 250);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) taskCountdownRun(); });
window.addEventListener("focus", () => taskCountdownRun());
window.addEventListener("pageshow", () => taskCountdownRun());

(function claimInit() {
  const C = {
    projectStep: $("#projectStep"),
    projectList: $("#projectList"),
    projectMsg: $("#projectMsg"),
    stepWallet: $("#stepWallet"),
    pickedProject: $("#pickedProject"),
    wallet: $("#walletInput"),
    verifyBtn: $("#verifyBtn"),
    connectBtn: $("#connectBtn"),
    chainEvmBtn: $("#chainEvmBtn"),
    chainSolBtn: $("#chainSolBtn"),
    walletSub: $("#walletSub"),
    walletHint: $("#walletHint"),
    nftCountLabel: $("#nftCountLabel"),
    walletMsg: $("#walletMsg"),
    walletWarn: $("#walletWarn"),
    rpcError: $("#rpcError"),
    rpcErrorDetail: $("#rpcErrorDetail"),
    retryRpcBtn: $("#retryRpcBtn"),
    verifyResult: $("#verifyResult"),
    nftCount: $("#nftCount"),
    tierBadge: $("#tierBadge"),
    verifiedAddr: $("#verifiedAddr"),
    verifyCopy: $("#verifyCopy"),
    blockedBox: $("#blockedBox"),
    buyNftBtn: $("#buyNftBtn"),
    blockedBadge: $("#blockedBadge"),
    blockedCopy: $("#blockedCopy"),
    tryAnotherBtn: $("#tryAnotherBtn"),
    blockedChangeProjectBtn: $("#blockedChangeProjectBtn"),
    burnBox: $("#burnBox"),
    burnBadge: $("#burnBadge"),
    burnCopy: $("#burnCopy"),
    burnBtn: $("#burnBtn"),
    burnAnotherBtn: $("#burnAnotherBtn"),
    burnChangeProjectBtn: $("#burnChangeProjectBtn"),
    taskStep: $("#taskStep"),
    taskList: $("#taskList"),
    taskProgress: $("#taskProgress"),
    taskNote: $("#taskNote"),
    handleStep: $("#handleStep"),
    handleInput: $("#handleInput"),
    handleMsg: $("#handleMsg"),
    formMsg: $("#formMsg"),
    submitBtn: $("#submitBtn"),
    successBox: $("#successBox"),
    progressHead: $("#progressHead"),
    rcProject: $("#rcProject"),
    sideProjectBox: $("#sideProjectBox"),
    sideProjectName: $("#sideProjectName"),
    sideGtd: $("#sideGtd"),
    sideGtdCap: $("#sideGtdCap"),
    sideFcfs: $("#sideFcfs"),
    sideFcfsCap: $("#sideFcfsCap")
  };
  if (!C.wallet) return;

  let verified = null;
  let taskState = {};
  let submitting = false;
  let claimChain = "evm";
  let settings = currentSettings;
  let projects = [];
  let selectedProject = null;
  let stats = { fcfs: 0, gtd: 0, byProject: {} };

  function setMsg(node, text, kind) {
    if (!node) return;
    node.textContent = text || "";
    node.className = "msg" + (text ? " show " + (kind || "err") : "");
  }

  function statusInfo(st) {
    if (st === "live") return { key: "live", label: "Live", cls: "live" };
    if (st === "ended") return { key: "ended", label: "Ended", cls: "ended" };
    return { key: "soon", label: "Coming soon", cls: "soon" };
  }

  function renderProjects() {
    if (!projects.length) {
      C.projectList.innerHTML = '<span class="token-empty">No projects are listed yet. Check back soon.</span>';
      return;
    }
    const order = { live: 0, soon: 1, ended: 2 };
    const sorted = projects.slice().sort((a, b) => (order[projectStatus(a)] - order[projectStatus(b)]));
    const html = sorted.map((p) => {
      const eff = projectStatus(p);
      const si = statusInfo(eff);
      const live = eff === "live";
      const tag = live ? "button" : "div";
      const attrs = live ? ' type="button" data-project="' + esc(p.id) + '"' : "";
      const th = projectThresholds(p);
      const caps = [];
      const pmode = projectSpotMode(p);
      if (pmode === "spot") {
        caps.push("Spots" + (p.spotCap ? " (cap " + p.spotCap + ")" : ""));
        caps.push("Min " + th.spot + "+");
        if (p.spotPoints) caps.push("or " + p.spotPoints + "+ pts");
        if (p.burnEnabled) { const sb = burnRequirement(p, th.spot); if (sb) caps.push("Burn " + sb.burn + " (no hold)"); }
      } else {
        if (pmode !== "gtd") { caps.push("FCFS " + th.fcfs + "+ " + (p.fcfsCap ? "(cap " + p.fcfsCap + ")" : "")); if (p.fcfsPoints) caps.push("or " + p.fcfsPoints + "+ pts"); }
        if (pmode !== "fcfs") { caps.push("GTD " + th.gtd + "+ " + (p.gtdCap ? "(cap " + p.gtdCap + ")" : "")); if (p.gtdPoints) caps.push("or " + p.gtdPoints + "+ pts"); }
        if (p.burnEnabled) {
          const gb = pmode !== "fcfs" ? burnRequirement(p, th.gtd) : null;
          const fb = pmode !== "gtd" ? burnRequirement(p, th.fcfs) : null;
          if (gb && fb) caps.push("Burn " + gb.burn + " for GTD / " + fb.burn + " for FCFS (no hold)");
          else if (gb) caps.push("Burn " + gb.burn + " for GTD (no hold)");
          else if (fb) caps.push("Burn " + fb.burn + " for FCFS (no hold)");
        }
      }
      if (p.endAt && eff !== "ended") {
        const t = Date.parse(p.endAt);
        if (!isNaN(t)) caps.push("Ends " + new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }));
      }
      const logo = p.logo ? '<img class="pc-logo" src="' + esc(p.logo) + '" alt="' + esc(p.name) + ' logo" loading="lazy">' : "";
      return projectCardSplitHtml(p, si.label, si.cls, caps.join(" · "), live ? "Claim your spot" : "", live, attrs) + (live ? "" : "");
    }).join("");
    if (C.projectList.dataset.sig === html) return;
    C.projectList.dataset.sig = html;
    C.projectList.innerHTML = html;
    $$("[data-project]", C.projectList).forEach((el) => {
      el.addEventListener("click", () => {
        const p = projects.find((x) => x.id === el.dataset.project);
        if (!p) return;
        if (window.__openClaimSpotModal) window.__openClaimSpotModal({ projectId: p.id, mode: "claim" });
        else selectProject(p);
      });
    });
  }

  async function loadStats() {
    try { stats = await getStats(); } catch { stats = { fcfs: 0, gtd: 0, byProject: {} }; }
  }

  function projCounts(id) {
    const b = stats.byProject || {};
    const v = b[id] || {};
    return { fcfs: v.fcfs || 0, gtd: v.gtd || 0, spot: v.spot || 0 };
  }

  function spotsLine(p, pc) {
    const rows = [];
    const pmode = projectSpotMode(p);
    const one = (label, cap, used) => {
      if (cap > 0) {
        const left = Math.max(0, cap - (used || 0));
        rows.push('<div class="req-row"><div class="rl"><b>' + label + '</b><small>' + (left > 0 ? left + ' remaining' : 'Full') + '</small></div><div class="rv' + (left > 0 ? ' free' : '') + '">' + (used || 0) + ' / ' + cap + ' claimed</div></div>');
      } else {
        rows.push('<div class="req-row"><div class="rl"><b>' + label + '</b><small>Open — no cap</small></div><div class="rv free">' + (used || 0) + ' claimed</div></div>');
      }
    };
    if (pmode === "spot") {
      one("Spots", Number(p.spotCap) || 0, pc.spot || 0);
    } else {
      if (pmode !== "fcfs") one("GTD spots", Number(p.gtdCap) || 0, pc.gtd || 0);
      if (pmode !== "gtd") one("FCFS spots", Number(p.fcfsCap) || 0, pc.fcfs || 0);
    }
    return rows.join("");
  }

  function renderProjectDetails(p) {
    const pc = projCounts(p.id);
    let deadline = "";
    if (p.endAt) {
      const t = Date.parse(p.endAt);
      if (!isNaN(t)) deadline = '<div class="req-deadline">Claiming ends ' + new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + '</div>';
    }
    const links = [];
    if (p.xUrl) links.push('<a class="chip" href="' + esc(p.xUrl) + '" target="_blank" rel="noopener">Project on X ↗</a>');
    if (p.url) links.push('<a class="chip" href="' + esc(p.url) + '" target="_blank" rel="noopener">Website ↗</a>');
    const art = projectCardArt(p);
    const initial = String((p && p.name) || "?").trim().charAt(0).toUpperCase() || "?";
    const artHtml = art
      ? '<div class="pp-art"><img src="' + esc(art) + '" alt="' + esc(p.name) + ' artwork"></div>'
      : '<div class="pp-art"><div class="pc-mono" aria-hidden="true">' + esc(initial) + '</div></div>';
    return artHtml + '<div class="pp-body">' +
      '<div class="pp-head"><span><b>' + esc(p.name) + '</b><br><span style="font-family:var(--mono);font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">Claiming for</span></span>' +
      '<button class="link-btn" type="button" id="changeProjectBtn">Change project</button></div>' +
      (p.description ? '<p class="pp-desc">' + esc(p.description) + '</p>' : "") +
      '<div class="req-list">' + spotsLine(p, pc) + '</div>' + deadline +
      (links.length ? '<div class="row" style="margin-top:12px">' + links.join("") + '</div>' : "") +
      (p.burnEnabled ? (function(){
        const bth = projectThresholds(p);
        const pm = projectSpotMode(p);
        const parts = [];
        if (pm === "spot") { const sb = burnRequirement(p, bth.spot); if (sb) parts.push('burn ' + sb.burn + ' for Spot (no need to hold ' + sb.total + ')'); }
        else {
          const gb = pm !== "fcfs" ? burnRequirement(p, bth.gtd) : null;
          const fb = pm !== "gtd" ? burnRequirement(p, bth.fcfs) : null;
          if (gb) parts.push('burn ' + gb.burn + ' for GTD (no need to hold ' + gb.total + ')');
          if (fb) parts.push('burn ' + fb.burn + ' for FCFS (no need to hold ' + fb.total + ')');
        }
        if (!parts.length) return "";
        const pct = (burnRequirement(p, bth.spot) || burnRequirement(p, bth.gtd) || burnRequirement(p, bth.fcfs) || {}).pct || 30;
        return '<div class="req-note" style="margin-top:8px"><b>Burn option (' + pct + '%, standalone):</b> ' + parts.join(' · ') + '.</div>';
      })() : "") +
      '<div class="req-note">See the tasks to complete in the <b>Project requirements</b> card on the right. Then enter your wallet below to verify your BELIEF holdings.</div>' +
    '</div>';
  }

  function refreshPickedSpots() {
    if (!selectedProject) return;
    const pc = projCounts(selectedProject.id);
    const box = C.pickedProject;
    if (!box || box.hidden) return;
    const list = box.querySelector(".req-list");
    if (list) list.innerHTML = spotsLine(selectedProject, pc);
  }

  function paintSideReqs(p) {
    const title = $("#sideReqsTitle"), body = $("#sideReqsBody");
    if (!title || !body) return;
    if (!p) {
      title.textContent = "Pick a project";
      body.innerHTML = '<p class="req-note">Choose a live project on the left to see the tasks you need to complete to claim its spot.</p>';
      return;
    }
    title.textContent = p.name;
    const tasks = getProjectTasks(p);
    const taskHtml = tasks.map((t, i) => {
      const isDiscord = t.type === "discord";
      const linkText = t.type === "follow" ? "Follow on X" : t.type === "like" ? "Like on X" : t.type === "repost" ? "Repost on X" : t.type === "comment" ? "Open post" : isDiscord ? "Join Discord" : "Open link";
      const link = isDiscord
        ? discordJoinLinkHtml(t, { project: p }, "")
        : (t.url
          ? '<a class="chip" href="' + esc(t.url) + '" target="_blank" rel="noopener">' + esc(linkText) +
            ' <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M9 7h8v8"/></svg></a>'
          : "");
      const kind = isDiscord ? "Join Discord, then press Verify after wallet check" : (t.type === "comment" ? "Paste your comment link & verify" : "Tick Done after completing");
      return '<div class="req-row"><div class="rl"><b>' + (i + 1) + '. ' + esc(t.label) + '</b><small>' + esc(kind) + '</small></div><div class="rv">' + link + '</div></div>';
    }).join("");
    body.innerHTML = '<div class="req-list">' + taskHtml + '</div>' +
      (p.endAt ? (function(){ const t = Date.parse(p.endAt); return isNaN(t) ? "" : '<div class="req-deadline">Ends ' + new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) + '</div>'; })() : "") +
      '<div class="req-note">Complete each task on X, then confirm it after verifying your wallet. A token ID used to claim this project can’t be used again for it by another wallet.</div>';
  }

  function paintProjectCounts() {
    if (!selectedProject) { paintSideReqs(null); return; }
    paintSideReqs(selectedProject);
    refreshPickedSpots();
    const pc = projCounts(selectedProject.id);
    C.sideProjectBox.hidden = false;
    C.sideProjectName.textContent = selectedProject.name;
    const sl = $("#sideProjectLogo");
    if (sl) {
      if (selectedProject.logo) { sl.src = selectedProject.logo; sl.alt = selectedProject.name + " logo"; sl.hidden = false; }
      else { sl.hidden = true; sl.removeAttribute("src"); }
    }
    C.sideGtd.textContent = pc.gtd;
    C.sideFcfs.textContent = pc.fcfs;
    C.sideGtdCap.textContent = selectedProject.gtdCap ? selectedProject.gtdCap : "∞";
    C.sideFcfsCap.textContent = selectedProject.fcfsCap ? selectedProject.fcfsCap : "∞";
    const th = projectThresholds(selectedProject);
    try {
      const sp = projectSpotMode(selectedProject);
      const sg = $("#sideGtdRow"), sf = $("#sideFcfsRow"), ss = $("#sideSpotRow");
      if (sg) sg.hidden = sp === "fcfs" || sp === "spot";
      if (sf) sf.hidden = sp === "gtd" || sp === "spot";
      if (ss) ss.hidden = sp !== "spot";
      const st = $("#sideSpotTh"); if (st) st.textContent = th.spot + "+";
      const sc = $("#sideSpot"); if (sc) sc.textContent = pc.spot || 0;
      const scc = $("#sideSpotCap"); if (scc) scc.textContent = selectedProject.spotCap ? selectedProject.spotCap : "∞";
      const spp = $("#sideSpotPts"); if (spp) { spp.hidden = !selectedProject.spotPoints; spp.textContent = selectedProject.spotPoints ? "or " + selectedProject.spotPoints + "+ staking points" : ""; }
    } catch (e) {}
    const gt = $("#sideGtdTh"), ft = $("#sideFcfsTh");
    if (gt) gt.textContent = th.gtd + "+";
    if (ft) ft.textContent = th.fcfs + "+";
    const gp = $("#sideGtdPts"), fp = $("#sideFcfsPts");
    if (gp) { gp.hidden = !selectedProject.gtdPoints; gp.textContent = selectedProject.gtdPoints ? "or " + selectedProject.gtdPoints + "+ staking points" : ""; }
    if (fp) { fp.hidden = !selectedProject.fcfsPoints; fp.textContent = selectedProject.fcfsPoints ? "or " + selectedProject.fcfsPoints + "+ staking points" : ""; }
  }

  async function refreshCounts() {
    await loadStats();
    paintProjectCounts();
  }

  function resetPanels() {
    C.rpcError.hidden = true;
    C.verifyResult.hidden = true;
    C.blockedBox.hidden = true;
    if (C.burnBox) C.burnBox.hidden = true;
    C.taskStep.hidden = true;
    C.handleStep.hidden = true;
    C.successBox.hidden = true;
    C.walletMsg.className = "msg";
    C.walletMsg.textContent = "";
    C.formMsg.className = "msg";
    C.formMsg.textContent = "";
    C.walletWarn.className = "msg";
    C.walletWarn.textContent = "";
  }

  function backToProjects() {
    verified = null;
    selectedProject = null;
    paintSideReqs(null);
    resetPanels();
    C.stepWallet.hidden = true;
    C.pickedProject.hidden = true;
    C.projectStep.hidden = false;
    C.sideProjectBox.hidden = true;
    C.progressHead.textContent = "Step 1 of 4";
    setMsg(C.projectMsg, "");
  }

  function selectProject(p) {
    if (projectStatus(p) !== "live") return;
    selectedProject = p;
    verified = null;
    resetPanels();
    C.projectStep.hidden = true;
    C.stepWallet.hidden = false;
    C.pickedProject.hidden = false;
    C.pickedProject.innerHTML = renderProjectDetails(p);
    const cp = $("#changeProjectBtn");
    if (cp) cp.addEventListener("click", backToProjects);
    C.progressHead.textContent = "Step 2 of 4";
    paintProjectCounts();
    loadStats().then(paintProjectCounts).catch(() => {});
    setMsg(C.walletMsg, "");
    setMsg(C.walletWarn, "");
    C.wallet.focus();
  }

  function showBlocked(badge, html, variant) {
    verified = null;
    C.verifyResult.hidden = true;
    C.taskStep.hidden = true;
    C.handleStep.hidden = true;
    C.blockedBox.hidden = false;
    if (C.burnBox) C.burnBox.hidden = true;
    if (C.buyNftBtn) {
      const url = CONFIG.openseaUrl || "https://opensea.io/collection/belief-faith-identity";
      C.buyNftBtn.hidden = !url;
      if (url) C.buyNftBtn.href = url;
    }
    C.blockedBadge.textContent = badge;
    C.blockedBadge.className = "tier-badge " + (variant === "approved" ? "approved" : variant === "pending" ? "pending" : "no");
    C.blockedCopy.innerHTML = html;
  }

  function claimStatusView(info, project) {
    // info: { tier, status, projectName } from local claim or backend checkClaim
    const st = String((info && info.status) || "pending").toLowerCase();
    const tierRaw = String((info && info.tier) || "").toLowerCase();
    const tierTxt = tierRaw === "gtd" ? "GTD" : tierRaw === "fcfs" ? "FCFS" : tierRaw === "spot" ? "SPOT" : "";
    const proj = (info && info.projectName) || (project && project.name) || "this project";
    const w = info && info.wallet ? shortAddr(info.wallet) : "";
    if (st === "approved") {
      const forTier = tierTxt || "your";
      return {
        badge: "Approved for " + (tierTxt || "your spot"),
        variant: "approved",
        html: "You have been approved for <b>" + esc(forTier) + "</b> for <b>" + esc(proj) + "</b>." +
          (w ? ' Your wallet <span class="mono">' + esc(w) + '</span> is on the list.' : ' Your wallet is on the list.') +
          '<div class="claim-status-note"><b>Approved.</b> Keep this wallet ready — it’s the one you’ll mint with.</div>'
      };
    }
    return {
      badge: "Already claimed · pending",
      variant: "pending",
      html: "Your claim for <b>" + esc(proj) + "</b> is submitted and <b>pending approval</b>. You will be approved shortly — check back with this wallet." +
        (tierTxt ? ' <span class="mono">' + esc(tierTxt) + '</span>' : "")
    };
  }

  let burnCtx = null;
  let burning = false;

  async function waitBurnReceipt(hash) {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, i < 4 ? 700 : 1500));
      try {
        let j = null;
        try { j = { result: await beliefRpc("eth_getTransactionReceipt", [hash], { timeout: 4000 }) }; } catch (e) {}
        if (j && j.result) {
          if (j.result.status === "0x0") throw new Error("Burn transaction reverted on-chain.");
          return j.result;
        }
      } catch (e) { if (e && /reverted/.test(e.message)) throw e; }
    }
    throw new Error("Burn transaction is taking a while — check your wallet / explorer.");
  }

  async function ensureBurnChain() {
    const cur = await beliefEth().request({ method: "eth_chainId" });
    if (String(cur).toLowerCase() === CONFIG.chainIdHex.toLowerCase()) return;
    try {
      await beliefEth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] });
    } catch (err) {
      const code = err && (err.code || (err.data && err.data.originalError && err.data.originalError.code));
      if (code === 4902 || code === -32603) {
        await beliefEth().request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: CONFIG.chainIdHex,
            chainName: CONFIG.chainName,
            nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
            rpcUrls: [CONFIG.rpcUrl],
            blockExplorerUrls: [CONFIG.explorer]
          }]
        });
      } else throw err;
    }
  }

  function showBurn(tier, burn, count, project, ctx) {
    verified = null;
    C.verifyResult.hidden = true;
    C.blockedBox.hidden = true;
    C.taskStep.hidden = true;
    C.handleStep.hidden = true;
    if (C.burnBox) C.burnBox.hidden = false;
    const label = tier === "gtd" ? "GTD · guaranteed" : tier === "fcfs" ? "FCFS · first come" : "Spot";
    burnCtx = Object.assign({ tier: tier, burn: burn, count: count, project: project }, ctx || {});
    if (C.burnBadge) C.burnBadge.textContent = "Burn to qualify · " + label;
    if (C.burnCopy) {
      C.burnCopy.innerHTML = "This wallet holds <b>" + count + "</b> eligible BELIEF NFT" + (count === 1 ? "" : "s") + ". " +
        "For <b>" + esc(project.name) + "</b>, a " + (tier === "gtd" ? "GTD" : tier === "fcfs" ? "FCFS" : "Spot") + " spot normally needs <b>" + burn.total + "+</b> BELIEF — or you can <b>burn " + burn.burn + " NFT" + (burn.burn === 1 ? "" : "s") + " to qualify (no need to hold the rest)</b>. " +
        "Burn option: " + burn.pct + "% of " + burn.total + " → burn <b>" + burn.burn + "</b> BELIEF NFT" + (burn.burn === 1 ? "" : "s") + " from this wallet. " +
        "Burning is on-chain and permanent — those NFTs are destroyed and can’t be recovered.";
    }
    if (C.burnBtn) {
      C.burnBtn.disabled = false;
      C.burnBtn.textContent = "Burn " + burn.burn + " BELIEF now";
    }
  }

  async function doBurn() {
    if (burning || !burnCtx) return;
    const ctx = burnCtx;
    if (!beliefEth()) { setMsg(C.walletMsg, "No wallet detected. Connect a wallet to burn."); return; }
    const ids = (ctx.tokenIds || []).slice(0, ctx.burn.burn);
    if (ids.length < ctx.burn.burn) {
      setMsg(C.walletMsg, "Not enough eligible token IDs in this wallet to burn.");
      return;
    }
    burning = true;
    if (C.burnBtn) C.burnBtn.disabled = true;
    try {
      const accts = await beliefEth().request({ method: "eth_requestAccounts" });
      const account = accts && accts[0];
      if (!account) throw new Error("No account returned.");
      if (String(account).toLowerCase() !== String(ctx.wallet).toLowerCase()) throw new Error("Connected wallet doesn’t match the verified wallet.");
      await ensureBurnChain();
      const hashes = [];
      for (let i = 0; i < ids.length; i++) {
        if (C.burnBtn) C.burnBtn.textContent = "Burning " + (i + 1) + " of " + ids.length + "…";
        const data = "0x42966c68" + BigInt(ids[i]).toString(16).padStart(64, "0");
        const h = await sendTxLowFee(account, CONFIG.contract, data);
        hashes.push(h);
        await waitBurnReceipt(h);
      }
      const burnedSet = new Set(ids.map(String));
      const remaining = (ctx.tokenIds || []).filter((id) => !burnedSet.has(String(id)));
      const newCount = Math.max(0, ctx.count - ids.length);
      // Burn confirmed on-chain: refresh supply/burned counters and drop stale caches immediately.
      invalidateSupplyCache();
      try { delete _ownedCache[String(ctx.wallet || "").toLowerCase() + ":" + String(CONFIG.contract || "").toLowerCase()]; } catch (e) {}
      try { localStorage.removeItem(BAL_CACHE_KEY); } catch (e) {}
      refreshTotalSupply(true).catch(() => {});
      if (window.__homeLiveRefresh) { try { window.__homeLiveRefresh(); } catch (e) {} }
      verified = {
        wallet: ctx.wallet,
        count: newCount,
        heldCount: ctx.heldCount,
        blockedByUse: ctx.blockedByUse,
        tier: ctx.tier,
        points: ctx.points || 0,
        tokenIds: remaining,
        project: ctx.project.id,
        projectName: ctx.project.name,
        burn: { count: ids.length, pct: ctx.burn.pct, txHashes: hashes }
      };
      if (C.burnBox) C.burnBox.hidden = true;
      C.verifyResult.hidden = false;
      C.nftCount.textContent = newCount;
      C.tierBadge.textContent = tierLabel(ctx.tier);
      C.tierBadge.className = "tier-badge " + ctx.tier;
      C.verifiedAddr.textContent = ctx.wallet;
      C.verifyCopy.innerHTML = "Burned <b>" + ids.length + "</b> BELIEF NFT" + (ids.length === 1 ? "" : "s") + " on-chain (" + ctx.burn.pct + "%). " +
        "You qualify for a <b>" + (ctx.tier === "gtd" ? "guaranteed (GTD)" : ctx.tier === "fcfs" ? "first-come (FCFS)" : "Spot") + "</b> spot for <b>" + esc(ctx.project.name) + "</b> — burning " + ids.length + " alone qualifies, no need to hold the rest. " +
        "Eligible BELIEF remaining: <b>" + newCount + "</b>.";
      renderTasks();
      C.taskStep.hidden = false;
      C.handleStep.hidden = false;
      C.progressHead.textContent = getProjectTasks(ctx.project).length ? "Step 3 of 4" : "Step 4 of 4";
      refreshSubmit();
      C.taskStep.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    } catch (err) {
      const m = (err && err.message) ? err.message : "Burn failed.";
      setMsg(C.walletMsg, /user rejected|denied/i.test(m) ? "Burn cancelled in wallet." : m);
    } finally {
      burning = false;
      if (C.burnBtn) {
        C.burnBtn.disabled = false;
        C.burnBtn.textContent = "Burn " + ctx.burn.burn + " BELIEF now";
      }
    }
  }

  function tierLabel(t) { return t === "gtd" ? "GTD · guaranteed" : t === "fcfs" ? "FCFS · first come" : t === "spot" ? "Spot" : "Not eligible"; }


  function getProjectTasks(project) {
    const list = [];
    // Every project requires following the BELIEF NFT X account.
    list.push({ id: "follow-belief", label: "Follow @" + CONFIG.handle.replace(/^@+/, "") + " on X", url: "https://x.com/" + CONFIG.handle.replace(/^@+/, ""), type: "follow" });
    if (project) {
      if (project.xUrl) list.push({ id: "follow-project-" + project.id, label: "Follow " + project.name + " on X", url: project.xUrl, type: "follow" });
      if (project.rtUrl) {
        list.push({ id: "rt-project-" + project.id, label: "Like & repost " + project.name + "’s pinned post on X", url: project.rtUrl, type: "repost" });
        list.push({ id: "comment-project-" + project.id, label: "Comment under " + project.name + "’s post on X", url: project.rtUrl, type: "comment" });
      }
      (project.tasks || []).forEach((t) => list.push(t));
    }
    const extras = (settings.tasks || []).filter((t) => !/follow .*belief/i.test(t.label || ""));
    extras.forEach((t) => list.push(t));
    return list;
  }

  function parseXLink(raw) {
    let u;
    try { u = new URL(String(raw || "").trim()); } catch (e) { return null; }
    const host = u.hostname.toLowerCase().replace(/^www\./, "").replace(/^mobile\./, "");
    if (host !== "x.com" && host !== "twitter.com") return null;
    const parts = u.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;
    const reserved = ["i", "home", "search", "explore", "intent", "share", "hashtag", "settings", "notifications", "messages"];
    let handle = null, statusId = null;
    if (reserved.indexOf(parts[0].toLowerCase()) < 0) handle = parts[0].replace(/^@/, "").toLowerCase();
    const si = parts.findIndex((p) => p.toLowerCase() === "status" || p.toLowerCase() === "statuses");
    if (si >= 0 && parts[si + 1] && /^\d+$/.test(parts[si + 1])) statusId = parts[si + 1];
    return { handle, statusId };
  }

  function taskTarget(t) {
    const parsed = parseXLink(t.url || "");
    return parsed || { handle: null, statusId: null };
  }

  function verifyTaskLink(task, raw, userHandle, taskKey) {
    const pasted = parseXLink(raw);
    if (!pasted) return { ok: false, error: "Paste a valid X link (https://x.com/…)." };
    const target = taskTarget(task);
    const me = String(userHandle || "").replace(/^@+/, "").toLowerCase();
    if (task.type === "comment") {
      if (!pasted.statusId) return { ok: false, error: "Paste the link to your comment on the post (it contains /status/…)." };
      if (!target.statusId) return { ok: false, error: "This comment task has no post link configured, so the comment can't be verified." };
      if (pasted.statusId === target.statusId) return { ok: false, error: "That is the original post, not your comment. Open the post, write your comment, then paste the link to your comment." };
      if (me && pasted.handle && pasted.handle !== me) return { ok: false, error: "That comment is from @" + pasted.handle + ", but your handle is @" + me + ". Comment from the account you are claiming with." };
      const key = taskKey || commentTaskKey("comment", task, 0);
      const local = checkCommentReuseLocal(pasted.statusId, key);
      if (local && !local.sameTask) return { ok: false, error: TASK_COMMENT_REUSE_MSG };
      return { ok: true, note: "Comment verified for @" + (pasted.handle || me || "your account") + ". Follow, like and repost are confirmed with it." };
    }
    if (task.type === "repost") {
      if (!target.statusId) return { ok: true, note: "Link accepted." };
      if (!pasted.statusId) return { ok: false, error: "Paste the link to your repost (it contains /status/…)." };
      if (pasted.statusId !== target.statusId) return { ok: false, error: "That post isn’t the required post. Open the task link, repost it, then paste the link from your repost." };
      if (me && pasted.handle && pasted.handle !== me) return { ok: false, error: "That repost is from @" + pasted.handle + ", but your handle is @" + me + ". Repost from the account you are claiming with." };
      return { ok: true, note: "Repost confirmed for @" + (pasted.handle || me || "your account") + "." };
    }
    if (task.type === "like") {
      if (target.statusId && pasted.statusId !== target.statusId) return { ok: false, error: "That link isn’t the required post. Like the post from the task link, then paste that post’s link." };
      return { ok: true, note: "Post link matches the task. We’ll check the like on review." };
    }
    if (task.type === "follow") {
      if (target.handle && pasted.handle !== target.handle) return { ok: false, error: "That link isn’t @" + target.handle + "’s profile. Follow @" + target.handle + " and paste their profile link." };
      return { ok: true, note: "Profile link matches @" + (target.handle || pasted.handle) + ". Follow is checked on review." };
    }
    return { ok: true, note: "Link accepted." };
  }

  function tasksDone() {
    const n = getProjectTasks(selectedProject).length;
    let done = 0;
    for (let i = 0; i < n; i++) if (taskState[i] && taskState[i].done) done++;
    return { done, total: n };
  }

  function renderTasks() {
    const tasks = getProjectTasks(selectedProject);
    const _taskScope = (typeof selectedProject !== "undefined" && selectedProject && selectedProject.id) ? ("__claim_" + selectedProject.id) : "__claim__";
    const _discordCtx = { project: (typeof selectedProject !== "undefined" ? selectedProject : null) };
    taskState = {};
    const discordOn = BeliefDiscord.configured();
    if (!tasks.length) {
      C.taskList.innerHTML = '<p class="sub" style="padding:8px 0">No tasks configured yet — you can submit your claim directly.</p>';
    } else {
      C.taskList.innerHTML = tasks.map((t, i) => {
        const isDiscord = t.type === "discord";
        // Discord tasks always expose a Join Discord link (task invite or fallback)
        // and a Verify button that checks membership + required role.
        const discordVerify = isDiscord && discordOn && t.verify !== false;
        const discordInvite = isDiscord ? discordInviteForTask(t, _discordCtx) : "";
        const discordServer = isDiscord ? discordTaskServerName(t, _discordCtx) : "";
        const linkText = t.type === "follow" ? "Follow on X" : t.type === "like" ? "Like on X" : t.type === "repost" ? "Repost on X" : t.type === "comment" ? "Comment on X" : isDiscord ? "Join Discord" : t.type === "telegram" ? "Join Telegram" : "Open link";
        const simpleTask = t.type === "follow" || t.type === "like" || t.type === "repost" || t.type === "telegram" || t.type === "other";
        const autoWait = simpleTask && !!t.url;
        const link = isDiscord
          ? discordJoinLinkHtml(t, _discordCtx, "")
          : (t.url
            ? '<a class="chip" href="' + esc(t.url) + '" target="_blank" rel="noopener"' + (t.type === "comment" ? ' data-tlinkopen="' + i + '"' : (simpleTask ? ' data-tlinkdone="' + i + '"' : '')) + '>' + esc(linkText) +
              ' <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M9 7h8v8"/></svg></a>'
            : "");
        const extInvite = !!discordInvite;
        const hint = isDiscord
          ? ((discordServer ? "Server: " + discordServer + ". " : "") +
              (extInvite
                ? "Join the Discord server using the Join Discord button" + (t.role ? " and get the “" + t.role + "” role" : "") + ", then press Verify — we check that you joined" + (t.role ? " and have the role" : "") + "."
                : "Press Verify to check your Discord membership" + (t.role ? " and the “" + t.role + "” role" : "") + ", or ask the campaign manager to add this server’s invite link."))
          : t.type === "comment" ? "Click “Comment on X” to open the post, write your comment from the account you are claiming with, then paste the link to your comment below and press Verify."
          : t.type === "follow" ? "Click “Follow on X” and follow — the task ticks itself 15 seconds after you open the link."
          : t.type === "like" ? "Click “Like on X” and like the post — the task ticks itself 15 seconds after you open the link."
          : t.type === "repost" ? "Click “Repost on X” and repost it — the task ticks itself 15 seconds after you open the link."
          : t.type === "tag" ? "Write a post tagging the required friends, paste your post link and the tagged @handles, then press Verify."
          : t.type === "telegram" ? "Click “Join Telegram” and join — the task ticks itself 15 seconds after you open the link."
          : "Open the link to complete this task — the task ticks itself 15 seconds after you open it.";
        let verifyBlock;
        if (isDiscord) {
          verifyBlock = '<div class="row" style="margin-top:10px;flex-wrap:wrap;gap:8px"><button class="btn btn-dark btn-sm" type="button" data-tdiscord="' + i + '">Verify</button>' +
            (!discordVerify ? '<label class="chip chip-done"><input type="checkbox" data-tcheck="' + i + '">Done</label>' : '') +
            '</div><div class="task-status" data-tstatus="' + i + '"></div>';
        } else if (t.type === "comment") {
          verifyBlock = '<div class="task-verify"><input class="input mono" type="url" data-tlink="' + i + '" placeholder="Paste the link to your comment (https://x.com/…/status/…)" autocomplete="off" spellcheck="false">' +
            '<button class="btn btn-dark btn-sm" type="button" data-tverify="' + i + '">Verify</button></div>' +
            '<div class="task-status" data-tstatus="' + i + '"></div>';
        } else {
          verifyBlock = '<div class="row"><label class="chip chip-done"><input type="checkbox" data-tcheck="' + i + '"' + (autoWait ? ' disabled' : '') + '>Done</label></div>' +
            '<div class="task-status" data-tstatus="' + i + '"></div>';
        }
        return '<div class="task" data-task="' + i + '">' +
          '<div class="num">' + (i + 1) + '</div>' +
          '<div><h4>' + esc(t.label) + '</h4>' +
          '<div class="hint">' + esc(hint) + '</div>' +
          '<div class="row" style="margin-top:10px">' + link + '</div>' +
          verifyBlock + '</div></div>';
      }).join("");
    }
    $$("[data-tcheck]", C.taskList).forEach((c) => {
      c.addEventListener("change", () => {
        if (c.disabled) { paintTasks(); return; }
        taskState[c.dataset.tcheck] = c.checked ? { done: true, link: "" } : null;
        paintTasks();
        refreshSubmit();
      });
    });
    $$("[data-tlinkopen]", C.taskList).forEach((a) => {
      a.addEventListener("click", () => {
        const i = a.dataset.tlinkopen;
        setTimeout(() => {
          const inp = $('[data-tlink="' + i + '"]', C.taskList);
          if (inp) { try { inp.focus(); } catch (e) {} }
          const st = $('[data-tstatus="' + i + '"]', C.taskList);
          if (st && !st.textContent) { st.className = "task-status"; st.textContent = "Opened on X — comment there, then paste the link to your comment here."; }
        }, 350);
      });
    });
    $$("[data-tlinkdone]", C.taskList).forEach((a) => {
      a.addEventListener("click", () => {
        const i = a.dataset.tlinkdone;
        const task = tasks[i];
        if (!task) return;
        // Already completed: opening the link again changes nothing.
        if (taskState[i] && taskState[i].done) return;
        const rec = taskPendingSet(_taskScope, i, task.url || "");
        const left = TASK_WAIT_MS - (Date.now() - (rec.at || Date.now()));
        const st = $('[data-tstatus="' + i + '"]', C.taskList);
        if (st) { st.className = "task-status"; st.textContent = "Link opened — verifying in " + Math.max(1, Math.ceil(left / 1000)) + "s…"; }
        paintTasks();
        refreshSubmit();
        taskCountdownRun();
      });
    });
    $$("[data-tverify]", C.taskList).forEach((btn) => {
      btn.addEventListener("click", async () => {
        const i = btn.dataset.tverify;
        const task = tasks[i];
        const input = $('[data-tlink="' + i + '"]', C.taskList);
        const status = $('[data-tstatus="' + i + '"]', C.taskList);
        const rawHandle = C.handleInput.value.trim();
        if (!X_HANDLE.test(rawHandle)) {
          if (status) { status.className = "task-status err"; status.textContent = "Enter your X handle in Step 04 first, then verify your tasks."; }
          C.handleInput.classList.add("bad");
          C.handleInput.focus();
          return;
        }
        const scopeKey = "project:" + ((selectedProject && selectedProject.id) || "belief");
        const taskKey = commentTaskKey(scopeKey, task, Number(i));
        if (task && task.type === "comment") {
          const rawLink = input ? input.value : "";
          btn.disabled = true;
          if (status) { status.className = "task-status"; status.textContent = "Checking comment link…"; }
          const otherTasks = tasks.filter((_, j) => Number(j) !== Number(i));
          const otherLinks = tasks.map((tt, j) => (Number(j) !== Number(i) && tt.type === "comment" && taskState[j] && taskState[j].link) ? taskState[j].link : "").filter(Boolean);
          const res = await verifyCommentLinkForTask({ raw: rawLink, task: task, taskKey: taskKey, userHandle: rawHandle, wallet: (verified && verified.wallet) || "", otherTasks: otherTasks, otherLinks: otherLinks });
          btn.disabled = false;
          if (!res.ok) {
            taskState[i] = null;
            if (status) { status.className = "task-status err"; status.textContent = res.error; }
          } else {
            taskState[i] = { done: true, link: rawLink.trim(), handle: normHandle(rawHandle), commentStatusId: res.statusId, taskKey: taskKey };
            _commentUseRecordLocal(res.statusId, taskKey, rawLink.trim(), (verified && verified.wallet) || "");
            recordCommentUseRemote((verified && verified.wallet) || "", taskKey, task.id || String(i), res.statusId, res.targetStatusId, rawLink.trim(), normHandle(rawHandle), scopeKey);
            if (status) { status.className = "task-status ok"; status.textContent = "✓ Verified — comment verified for @" + (res.handle || normHandle(rawHandle)) + "."; }
          }
          paintTasks();
          refreshSubmit();
          return;
        }
        const res = verifyTaskLink(task, input ? input.value : "", rawHandle, taskKey);
        if (!res.ok) {
          taskState[i] = null;
          if (status) { status.className = "task-status err"; status.textContent = res.error; }
        } else {
          taskState[i] = { done: true, link: (input ? input.value : "").trim(), handle: normHandle(rawHandle) };
          if (status) { status.className = "task-status ok"; status.textContent = "✓ Verified — " + res.note; }
        }
        paintTasks();
        refreshSubmit();
      });
    });
    // Restore Discord tasks verified earlier (after returning from Discord in another tab).
    (function () {
      const _claimSlug2 = (typeof selectedProject !== "undefined" && selectedProject && selectedProject.id) ? ("__claim_" + selectedProject.id) : "__claim__";
      tasks.forEach((t, i) => {
        if (t.type !== "discord") return;
        const cur = taskState[i];
        if (cur && cur.done && !cur.discordState) return;
        const v = (cur && cur.discordState) ? cur : dcVerifiedGet(_claimSlug2, t.id || String(i));
        if (v && v.discordState) {
          if (!cur || !cur.done) taskState[i] = { done: true, link: t.url || "", discordState: v.discordState, discordUsername: v.discordUsername || "", discordId: v.discordId || "", discordRoleOk: "true", role: v.role || t.role || "" };
          const st = $('[data-tstatus="' + i + '"]', C.taskList);
          if (st) { st.className = "task-status ok"; st.textContent = "✓ Connected as @" + (v.discordUsername || "you") + " — " + (t.role ? "role verified" : "server membership verified") + "."; }
        }
      });
    })();
    $$("[data-tdiscord]", C.taskList).forEach((btn) => {
      btn.addEventListener("click", async () => {
        const i = Number(btn.dataset.tdiscord);
        const task = tasks[i];
        const status = $('[data-tstatus="' + i + '"]', C.taskList);
        btn.disabled = true;
        const oldTxt = btn.textContent;
        btn.textContent = "Connecting…";
        if (status) { status.className = "task-status"; status.textContent = "Opening Discord…"; }
        const taskInvite = discordInviteForTask(task, _discordCtx);
        const _claimSlug = (typeof selectedProject !== "undefined" && selectedProject && selectedProject.id) ? ("__claim_" + selectedProject.id) : "__claim__";
        DCPending.save({ slug: _claimSlug, idx: i, taskId: task.id || String(i), role: task.role || "" });
        DCResume.save("__claim_page", {
          projectId: (selectedProject && selectedProject.id) || "",
          verified: verified,
          taskState: taskState,
          wallet: C.wallet.value,
          handle: C.handleInput.value
        });
        const res = await BeliefDiscord.connect(task.role || "", (m) => {
          if (status) { status.className = "task-status"; status.textContent = m; }
        }, taskInvite || task.guildId || "");
        btn.disabled = false;
        btn.textContent = oldTxt;
        if (!res.ok) {
          if (res.blocked && res.url) { if (status) { status.className = "task-status"; status.textContent = "Opening Discord…"; } location.href = res.url; return; }
          taskState[i] = null;
          if (status) { status.className = "task-status err"; status.textContent = res.error || "Discord connection failed."; }
        } else if (!res.memberOk) {
          taskState[i] = null;
          if (status) { status.className = "task-status err"; status.textContent = "Connected as @" + res.username + " — you haven’t joined the required Discord server yet."; }
        } else if (!res.roleOk) {
          taskState[i] = null;
          if (status) { status.className = "task-status err"; status.textContent = "Connected as @" + res.username + " — joined the server, but the required role is missing" + (task.role ? " (“" + task.role + "”)" : "") + "."; }
        } else {
          taskState[i] = { done: true, link: task.url || "", discordState: res.state, discordUsername: res.username, discordId: res.discordId, discordRoleOk: "true", role: task.role || "" };
          dcVerifiedSave(_claimSlug, task.id || String(i), { discordState: res.state, discordUsername: res.username, discordId: res.discordId, role: task.role || "" });
          DCPending.clear();
          if (status) { status.className = "task-status ok"; status.textContent = "✓ Connected as @" + res.username + " — " + (task.role ? "role verified" : "server membership verified") + "."; }
        }
        paintTasks();
        refreshSubmit();
      });
    });
    // Restore simple tasks completed earlier (survives a page refresh).
    tasks.forEach((t, i) => {
      const simple = t.type === "follow" || t.type === "like" || t.type === "repost" || t.type === "telegram" || t.type === "other";
      if (!simple || !t.url) return;
      if (taskState[i] && taskState[i].done) return;
      const d = taskDoneGet(_taskScope, t.id || String(i));
      if (!d) return;
      taskState[i] = { done: true, link: d.url || t.url || "" };
      const st = $('[data-tstatus="' + i + '"]', C.taskList);
      if (st) { st.className = "task-status ok"; st.textContent = "✓ Task completed."; }
    });
    taskScopeRegister(_taskScope, {
      onTick: (i, rec, left) => {
        if (taskState[i] && taskState[i].done) return;
        const st = $('[data-tstatus="' + i + '"]', C.taskList);
        if (st) { st.className = "task-status"; st.textContent = "Link opened — verifying in " + Math.ceil(left / 1000) + "s…"; }
      },
      onDone: (i, rec) => {
        const t = getProjectTasks(selectedProject)[i];
        if (!t) return;
        taskState[i] = { done: true, link: rec.url || t.url || "" };
        taskDoneSet(_taskScope, t.id || String(i), rec.url || t.url || "");
        const st = $('[data-tstatus="' + i + '"]', C.taskList);
        if (st) { st.className = "task-status ok"; st.textContent = "✓ Task completed."; }
        paintTasks();
        refreshSubmit();
      }
    });
    C.taskNote.innerHTML = "<span>" + esc(settings.note || CONFIG.note || "Uncompleted tasks are removed before the snapshot.") + "</span>";
    paintTasks();
  }

  function paintTasks() {
    const { done, total } = tasksDone();
    $$(".task", C.taskList).forEach((t) => t.classList.toggle("done", !!(taskState[t.dataset.task] && taskState[t.dataset.task].done)));
    $$("[data-tcheck]", C.taskList).forEach((c) => { c.checked = !!(taskState[c.dataset.tcheck] && taskState[c.dataset.tcheck].done); });
    C.taskProgress.textContent = done + " of " + total + " tasks done";
    if (C.progressHead && verified) C.progressHead.textContent = done === total ? "Step 4 of 4" : "Step 3 of 4";
  }

  function handleOK() { return X_HANDLE.test(C.handleInput.value.trim()); }

  function refreshSubmit() {
    const { done, total } = tasksDone();
    const ok = !!verified && done === total && handleOK() && !submitting;
    C.submitBtn.disabled = !ok;
    C.submitBtn.textContent = submitting ? "Sealing…" : "Seal my claim";
  }

  async function fetchBalance(addr) {
    const data = "0x70a08231" + addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
    const caddr = CONFIG.contract;
    const [balRes] = await Promise.all([
      ethCallRpc(caddr, data, { timeout: 5000, cacheKey: "bal:" + String(addr).toLowerCase() + ":" + caddr.toLowerCase(), ttl: 4000 }),
      refreshTotalSupply(false).catch(() => null)
    ]);
    if (typeof balRes !== "string" || !/^0x[0-9a-fA-F]+$/.test(balRes)) throw new Error("Unexpected RPC response");
    const bal = parseInt(balRes, 16) || 0;
    storeBalance(addr, bal);
    return bal;
  }

  function setClaimChain(chain) {
    claimChain = chain === "solana" ? "solana" : "evm";
    if (C.chainEvmBtn) { C.chainEvmBtn.classList.toggle("on", claimChain === "evm"); C.chainEvmBtn.classList.toggle("btn-dark", claimChain === "evm"); C.chainEvmBtn.classList.toggle("btn-ghost", claimChain !== "evm"); }
    if (C.chainSolBtn) { C.chainSolBtn.classList.toggle("on", claimChain === "solana"); C.chainSolBtn.classList.toggle("btn-dark", claimChain === "solana"); C.chainSolBtn.classList.toggle("btn-ghost", claimChain !== "solana"); }
    if (C.wallet) { C.wallet.placeholder = claimChain === "solana" ? "Solana address (e.g. 7xKX…) — EVM 0x… also works" : "0x… or Solana address"; C.wallet.classList.remove("bad", "good"); }
    if (C.walletSub) C.walletSub.innerHTML = claimChain === "solana"
      ? "Paste your Solana wallet address. We read your NFT token accounts from the public Solana RPC. Nothing is signed and no gas is spent."
      : "Paste your wallet address. We call <span class=\"mono\">balanceOf</span> on the BELIEF contract. Nothing is signed and no gas is spent.";
    if (C.walletHint) C.walletHint.textContent = claimChain === "solana"
      ? "Solana address (base58). We never ask for a seed phrase or a signature."
      : "Standard 0x address on Robinhood Chain. We never ask for a seed phrase or a signature.";
    if (C.connectBtn) C.connectBtn.hidden = claimChain === "solana";
    if (C.nftCountLabel) C.nftCountLabel.textContent = claimChain === "solana" ? "NFTs held" : "BELIEF held";
    if (C.wallet) C.wallet.value = "";
    setMsg(C.walletMsg, ""); setMsg(C.walletWarn, "");
  }
  if (C.chainEvmBtn) C.chainEvmBtn.addEventListener("click", () => setClaimChain("evm"));
  if (C.chainSolBtn) C.chainSolBtn.addEventListener("click", () => setClaimChain("solana"));

  async function verify() {
    if (!selectedProject) { backToProjects(); return; }
    const wallet = C.wallet.value.trim();
    // All wallet verification results are shown in the popup modal, never inline
    // on the claim page (unless we are continuing from the popup with a verified wallet).
    if (!window.__claimFlowContinue && window.__openClaimSpotModal) {
      window.__openClaimSpotModal({ projectId: selectedProject && selectedProject.id, mode: "claim", wallet: wallet, autoVerify: !!wallet });
      return;
    }
    C.wallet.classList.remove("bad", "good");
    setMsg(C.walletMsg, "");
    setMsg(C.walletWarn, "");
    // Accept either wallet type: auto-detect from the address itself.
    const detectedChain = (!EVM.test(wallet) && isSolanaAddr(wallet)) ? "solana" : "evm";
    if (detectedChain === "solana") {
      if (!isSolanaAddr(wallet)) {
        C.wallet.classList.add("bad");
        setMsg(C.walletMsg, "Enter a valid Solana wallet address (base58, 32–44 characters).");
        return;
      }
    } else if (!EVM.test(wallet)) {
      C.wallet.classList.add("bad");
      setMsg(C.walletMsg, "Enter a valid EVM (0x…) or Solana wallet address.");
      return;
    }
    const claimChainUse = detectedChain;
    C.wallet.classList.add("good");
    resetPanels();
    verified = null;
    C.verifyBtn.disabled = true;
    C.verifyBtn.textContent = "Verifying…";
    const _cachedBal = cachedBalance(wallet);
    if (_cachedBal !== null) setMsg(C.walletMsg, "Last known balance: " + fmt(_cachedBal) + " BELIEF — refreshing…");

    let balance = 0;
    let ownedIds = [];
    let tokensReliable = true;
    const project = selectedProject;
    let usedTokens = new Set();
    let ptsInfo = { points: 0, staked: 0 };
    try {
      if (claimChainUse === "solana") {
        await loadStats().catch(() => null);
        ownedIds = await fetchSolanaNfts(wallet, String(project.solMint || "").trim());
        balance = ownedIds.length;
        usedTokens = new Set();
        ptsInfo = { points: 0, staked: 0 };
      } else {
        const [balRes, ownRes, usedRes, ptsRes, spentRes] = await Promise.all([
          fetchBalance(wallet),
          fetchOwnedTokenIds(wallet).then((v) => ({ ok: true, v })).catch(() => ({ ok: false, v: null })),
          fetchUsedTokenIds(project.id).catch(() => new Set()),
          computeStakingPoints(wallet).catch(() => ({ points: 0, staked: 0 })),
          getSpentPoints(wallet).catch(() => localSpentPoints(wallet))
        ]);
        balance = balRes;
        if (ownRes.ok) ownedIds = ownRes.v; else { ownedIds = null; tokensReliable = false; }
        usedTokens = usedRes || new Set();
        ptsInfo = ptsRes || { points: 0, staked: 0 };
        ptsInfo.spent = Number(spentRes) || 0;
      }
    } catch (err) {
      C.verifyBtn.disabled = false;
      C.verifyBtn.textContent = "Verify holdings";
      C.rpcError.hidden = false;
      C.rpcErrorDetail.textContent = (err && err.name === "AbortError") ? "Request timed out." : (err && err.message ? err.message : "");
      return;
    }
    C.verifyBtn.disabled = false;
    C.verifyBtn.textContent = "Verify holdings";
    setMsg(C.walletMsg, "");

    if (projectEnded(project)) {
      showBlocked("Ended", "Claiming for <b>" + esc(project.name) + "</b> has ended.");
      refreshCounts();
      return;
    }
    let eligibleIds = [];
    if (tokensReliable) {
      eligibleIds = ownedIds.filter((id) => !usedTokens.has(String(id)));
    } else {
      // Couldn't list token IDs — fall back to balance minus previously used tokens (best effort).
      const fallback = Math.max(0, balance - usedTokens.size);
      eligibleIds = [];
      for (let i = 0; i < fallback; i++) eligibleIds.push("fallback-" + i);
    }
    const heldCount = tokensReliable ? ownedIds.length : balance;
    const blockedByUse = tokensReliable ? (ownedIds.length - eligibleIds.length) : 0;
    const count = eligibleIds.length;
    const th = projectThresholds(project);
    const pmode = projectSpotMode(project);
    const fcfsT = th.fcfs;
    const gtdT = th.gtd;
    const spotT = th.spot;
    let flipPtsNet = 0;
    if (claimChainUse !== "solana") { try { flipPtsNet = (await computeFlipPointsNet(wallet)).net || 0; } catch (e) { flipPtsNet = 0; } }
    const points = Math.max(0, Math.floor((ptsInfo.points || 0) + flipPtsNet - (Number(ptsInfo.spent) || 0)));
    const gtdPts = Number(project.gtdPoints) || 0;
    const fcfsPts = Number(project.fcfsPoints) || 0;
    const spotPts = Number(project.spotPoints) || 0;
    paintProjectCounts();
    const pc = projCounts(project.id);
    const gtdCap = Number(project.gtdCap) || 0;
    const fcfsCap = Number(project.fcfsCap) || 0;
    const spotCap = Number(project.spotCap) || 0;
    const gtdOpen = gtdCap === 0 || pc.gtd < gtdCap;
    const fcfsOpen = fcfsCap === 0 || pc.fcfs < fcfsCap;
    const spotOpen = spotCap === 0 || pc.spot < spotCap;

    const gtdByPoints = gtdPts > 0 && points >= gtdPts;
    const fcfsByPoints = fcfsPts > 0 && points >= fcfsPts;
    const spotByPoints = spotPts > 0 && points >= spotPts;
    const gtdQual = tierQualifies(count, gtdT, gtdPts, points);
    const fcfsQual = tierQualifies(count, fcfsT, fcfsPts, points);
    const spotQual = tierQualifies(count, spotT, spotPts, points);
    const gtdBurn = claimChainUse === "solana" ? null : burnRequirement(project, gtdT);
    const fcfsBurn = claimChainUse === "solana" ? null : burnRequirement(project, fcfsT);
    const spotBurn = claimChainUse === "solana" ? null : burnRequirement(project, spotT);
    // Standalone per-tier burn: burning the tier's burn amount alone qualifies.
    const gtdBurnQual = !!gtdBurn && count >= gtdBurn.burn;
    const fcfsBurnQual = !!fcfsBurn && count >= fcfsBurn.burn;
    const spotBurnQual = !!spotBurn && count >= spotBurn.burn;

    let tier = null;
    let fellBack = false;
    let burnReq = null;
    if (pmode === "spot") {
      if (spotQual && spotOpen) tier = "spot";
      else if (spotBurnQual && spotOpen) { tier = "spot"; burnReq = spotBurn; }
    } else if (pmode === "gtd") {
      if (gtdQual && gtdOpen) tier = "gtd";
      else if (gtdBurnQual && gtdOpen) { tier = "gtd"; burnReq = gtdBurn; }
    } else if (pmode === "fcfs") {
      if (fcfsQual && fcfsOpen) tier = "fcfs";
      else if (fcfsBurnQual && fcfsOpen) { tier = "fcfs"; burnReq = fcfsBurn; }
    } else {
      if (gtdQual && gtdOpen) tier = "gtd";
      else if (fcfsQual && fcfsOpen) {
        tier = "fcfs";
        if (gtdQual) fellBack = true;
      } else if (gtdBurnQual && gtdOpen) {
        tier = "gtd"; burnReq = gtdBurn;
      } else if (fcfsBurnQual && fcfsOpen) {
        tier = "fcfs"; burnReq = fcfsBurn;
      }
    }

    // Points consumed only when the tier was qualified via staking/flip points
    // rather than holding enough NFTs. A tier with NFT threshold 0 and a points
    // cost (e.g. a 5-point claim spot) IS qualified by points and costs points.
    let pointsUsed = 0;
    if (tier) {
      const tierPts = tier === "gtd" ? gtdPts : tier === "fcfs" ? fcfsPts : tier === "spot" ? spotPts : 0;
      const tierNft = tier === "gtd" ? gtdT : tier === "fcfs" ? fcfsT : tier === "spot" ? spotT : 0;
      pointsUsed = computePointsCost(tierPts, tierNft, count, points);
    }
    if (!tier) {
      if (pmode === "spot") {
        if (spotQual) {
          showBlocked("Spots full", "The <b>Spots</b> for <b>" + esc(project.name) + "</b> are full (" + pc.spot + (spotCap ? " / " + spotCap : "") + "). No more spots are available for this project right now.");
        } else {
          let msg = "";
          if (blockedByUse > 0) {
            msg += "This wallet holds <b>" + heldCount + "</b> BELIEF NFT" + (heldCount === 1 ? "" : "s") + ", but <b>" + blockedByUse + "</b> of them " + (blockedByUse === 1 ? "has" : "have") + " already been used to claim <b>" + esc(project.name) + "</b> with another wallet. <b>" + count + "</b> eligible BELIEF NFT" + (count === 1 ? "" : "s") + " remain";
          } else {
            msg += "This wallet holds <b>" + count + "</b> BELIEF NFT" + (count === 1 ? "" : "s");
          }
          msg += " and has <b>" + points + "</b> point" + (points === 1 ? "" : "s") + " (staking + flips). You need at least <b>" + spotT + "</b> eligible BELIEF for a Spot" + (spotT - count > 0 ? " — <b>" + (spotT - count) + "</b> more" : "") + ".";
          if (spotPts > 0) msg += " Or <b>" + spotPts + "</b> points qualifies.";
          if (spotBurn) msg += " Burn option (" + spotBurn.pct + "%): burn <b>" + spotBurn.burn + "</b> BELIEF to qualify (no need to hold the rest).";
          showBlocked("Not eligible", msg);
        }
        return;
      }
      if (fcfsQual || gtdQual) {
        showBlocked("Spots full",
          "The <b>" + (pmode === "gtd" || (pmode === "both" && count >= gtdT) ? "GTD" : "FCFS") + "</b> spots for <b>" + esc(project.name) + "</b> are full (" +
          (pmode === "gtd" || (pmode === "both" && count >= gtdT) ? pc.gtd + (gtdCap ? " / " + gtdCap : "") : pc.fcfs + (fcfsCap ? " / " + fcfsCap : "")) + "). " +
          (pmode === "both" && gtdQual && fcfsOpen ? "An FCFS spot is still open — try again in a moment." : "No more spots are available for this project right now."));
      } else {
        const need = Math.max(0, fcfsT - count);
        let msg = "";
        if (blockedByUse > 0) {
          msg += "This wallet holds <b>" + heldCount + "</b> BELIEF NFT" + (heldCount === 1 ? "" : "s") + ", but <b>" + blockedByUse + "</b> of them " + (blockedByUse === 1 ? "has" : "have") + " already been used to claim <b>" + esc(project.name) + "</b> with another wallet, so " + (blockedByUse === 1 ? "it can’t" : "they can’t") + " be used again for this project. ";
          msg += "<b>" + count + "</b> eligible BELIEF NFT" + (count === 1 ? "" : "s") + " remain";
        } else {
          msg += "This wallet holds <b>" + count + "</b> BELIEF NFT" + (count === 1 ? "" : "s");
        }
        msg += " and has <b>" + points + "</b> point" + (points === 1 ? "" : "s") + " (staking + flips). ";
        if (pmode === "gtd") {
          msg += "You need at least <b>" + gtdT + "</b> eligible BELIEF for a GTD spot" + (gtdT - count > 0 ? " — <b>" + (gtdT - count) + "</b> more" : "") + ".";
          if (gtdPts > 0) msg += " Or <b>" + gtdPts + "</b> points qualifies.";
          if (gtdBurn) msg += " Burn option (" + gtdBurn.pct + "%): burn <b>" + gtdBurn.burn + "</b> BELIEF to qualify for GTD (no need to hold the rest).";
        } else if (pmode === "fcfs") {
          msg += "You need at least <b>" + fcfsT + "</b> eligible BELIEF for an FCFS spot" + (fcfsT - count > 0 ? " — <b>" + (fcfsT - count) + "</b> more" : "") + ".";
          if (fcfsPts > 0) msg += " Or <b>" + fcfsPts + "</b> points qualifies.";
          if (fcfsBurn) msg += " Burn option (" + fcfsBurn.pct + "%): burn <b>" + fcfsBurn.burn + "</b> BELIEF to qualify for FCFS (no need to hold the rest).";
        } else {
          msg += "You need at least <b>" + fcfsT + "</b> eligible BELIEF for an FCFS spot" + (need > 0 ? " — <b>" + need + "</b> more" : "") + " — or <b>" + gtdT + "+</b> eligible BELIEF for a guaranteed spot.";
          if (fcfsPts > 0) msg += " Staking and flips earn points: <b>" + fcfsPts + "</b> points qualifies for FCFS" + (gtdPts > 0 ? " and <b>" + gtdPts + "</b> for GTD" : "") + ".";
          if (fcfsBurn) msg += " Burn option (" + fcfsBurn.pct + "%): burn <b>" + fcfsBurn.burn + "</b> BELIEF to qualify for FCFS (no need to hold the rest)" + (gtdBurn ? ", or burn <b>" + gtdBurn.burn + "</b> for GTD." : ".");
        }
        showBlocked("Not eligible", msg);
      }
      return;
    }

    // duplicate check — local first (one claim per wallet per project)
    const existingLocal = localClaims().find((c) => c && String(c.wallet || "").toLowerCase() === wallet.toLowerCase() && (c.project || "belief") === project.id && c.status !== "removed");
    if (existingLocal) {
      const vLocal = claimStatusView({
        tier: existingLocal.tier,
        status: existingLocal.status || "pending",
        projectName: existingLocal.projectName || project.name,
        wallet: wallet
      }, project);
      showBlocked(vLocal.badge, vLocal.html, vLocal.variant);
      return;
    }

    // duplicate check — backend
    if (CONFIG.endpoint) {
      try {
        const chk = await jsonp({ action: "checkClaim", wallet: wallet, project: project.id });
        if (chk && chk.ok && chk.registered) {
          const vBack = claimStatusView({
            tier: chk.tier || (chk.claim && chk.claim.tier),
            status: chk.status || (chk.claim && chk.claim.status) || "pending",
            projectName: chk.projectName || (chk.claim && chk.claim.projectName) || project.name,
            wallet: wallet
          }, project);
          showBlocked(vBack.badge, vBack.html, vBack.variant);
          return;
        }
      } catch {
        setMsg(C.walletWarn, "Couldn’t reach the claim backend to pre-check duplicates — we’ll check again when you submit.", "warn");
      }
    }

    if (burnReq) {
      showBurn(tier, burnReq, count, project, {
        wallet: wallet,
        heldCount: heldCount,
        blockedByUse: blockedByUse,
        points: points,
        tokenIds: eligibleIds.filter((x) => /^\d+$/.test(String(x)))
      });
      return;
    }

    verified = { wallet, count, heldCount, blockedByUse, tier, points, pointsUsed, chain: claimChainUse, tokenIds: claimChainUse === "solana" ? [] : eligibleIds.filter((x) => /^\d+$/.test(String(x))), project: project.id, projectName: project.name };
    C.verifyResult.hidden = false;
    C.nftCount.textContent = count;
    C.tierBadge.textContent = tierLabel(tier);
    C.tierBadge.className = "tier-badge " + tier;
    C.verifiedAddr.textContent = (claimChainUse === "solana" ? "Solana · " : "EVM · ") + wallet;
    const remaining = (gtdCap || fcfsCap || spotCap)
      ? (tier === "gtd" ? Math.max(0, gtdCap - pc.gtd - 1) : tier === "fcfs" ? Math.max(0, fcfsCap - pc.fcfs - 1) : Math.max(0, spotCap - pc.spot - 1))
      : null;
    C.verifyCopy.innerHTML = "Verified on-chain. You qualify for a <b>" + (tier === "gtd" ? "guaranteed (GTD)" : tier === "fcfs" ? "first-come (FCFS)" : "Spot") +
      "</b> spot for <b>" + esc(project.name) + "</b>. " +
      "Eligible BELIEF: <b>" + count + "</b>" + (blockedByUse > 0 ? " (" + blockedByUse + " already used on this project)" : "") + (points > 0 ? " and <b>" + points + "</b> points" : "") + ". " +
      (pointsUsed > 0 ? "Qualified via points — " + pointsUsed + " point" + (pointsUsed === 1 ? "" : "s") + " will be deducted when you submit. " : "") +
      (fellBack ? "The GTD spots are full, so this is an FCFS spot. " : "") +
      (remaining !== null ? (remaining > 0 ? remaining + " spot" + (remaining === 1 ? "" : "s") + " will remain in this tier after yours." : "This is the last spot in this tier.") : "");

    try { await BeliefDiscord.getStatus(); } catch (e) {}
    renderTasks();
    C.taskStep.hidden = false;
    C.handleStep.hidden = false;
    C.progressHead.textContent = getProjectTasks(project).length ? "Step 3 of 4" : "Step 4 of 4";
    refreshSubmit();
    C.taskStep.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  /* After a claim is submitted: clear the wallet, handle, ticked tasks and
     saved progress so the next wallet on this browser starts from scratch. */
  function claimResetAfterSubmit() {
    const pid = (selectedProject && selectedProject.id) || "";
    const scope = "__claim_" + pid;
    try {
      const all = _taskDoneAll();
      Object.keys(all).forEach((k) => { if (k.indexOf(scope + ":") === 0) delete all[k]; });
      _taskDoneSave(all);
    } catch (e) {}
    try {
      const all = _taskPendingAll();
      Object.keys(all).forEach((k) => { if (k.indexOf(scope + ":") === 0) delete all[k]; });
      _taskPendingSave(all);
    } catch (e) {}
    try { localStorage.removeItem("belief_dc_verified_" + String(scope).toLowerCase()); } catch (e) {}
    try { DCResume.clear("__claim_page"); } catch (e) {}
    verified = null;
    taskState = {};
    if (C.wallet) { C.wallet.value = ""; C.wallet.classList.remove("bad", "good"); }
    if (C.handleInput) { C.handleInput.value = ""; C.handleInput.classList.remove("bad"); }
    C.taskStep.hidden = true;
    C.handleStep.hidden = true;
    C.verifyResult.hidden = true;
    if (C.stepWallet) C.stepWallet.hidden = false;
    if (C.progressHead) C.progressHead.textContent = "Step 2 of 4";
    try { paintTasks(); refreshSubmit(); } catch (e) {}
  }

  function finishSuccess() {
    submitting = false;
    try { if (verified) DeviceLock.set("p:" + (verified.project || ""), verified.wallet); } catch (e) {}
    C.taskStep.hidden = true;
    C.handleStep.hidden = true;
    C.verifyResult.hidden = true;
    C.blockedBox.hidden = true;
    C.successBox.hidden = false;
    try { DCResume.clear("__claim_page"); } catch (e) {}
    if (window.BeliefPopup) BeliefPopup.show({ type: "success", title: "Submitted!", message: "Your claim is submitted and pending approval. You will be approved shortly — check back with this wallet.", sound: "claim" });
    C.progressHead.textContent = "Sealed";
    C.rcProject.textContent = verified.projectName || verified.project;
    $("#rcWallet").textContent = shortAddr(verified.wallet);
    $("#rcWallet").title = verified.wallet;
    $("#rcCount").textContent = verified.count;
    $("#rcTier").textContent = tierLabel(verified.tier);
    $("#rcHandle").textContent = normHandle(C.handleInput.value);
    const tierShort = verified.tier === "gtd" ? "GTD" : verified.tier === "fcfs" ? "FCFS" : "Spot";
    $("#rcStatus").textContent = tierShort + " · pending approval";
    const note = $("#successPendingNote");
    if (note) {
      note.className = "claim-status-note pending";
      note.innerHTML = "Your spot is reserved as <b>" + tierShort + "</b> and is <b>pending approval</b>. You’ll be approved shortly — come back and verify this wallet again to see your approval status.";
    }
    $("#successX").href = "https://x.com/" + CONFIG.handle.replace(/^@+/, "");
    claimResetAfterSubmit();
    C.successBox.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    refreshCounts();
  }

  async function submitClaim() {
  if (window.BeliefGate && !window.BeliefGate.passed()) { window.BeliefGate.require(function () { submitClaim(); }); return; }
    if (!verified || submitting) return;
    const { done, total } = tasksDone();
    if (done !== total) { setMsg(C.formMsg, "Complete and tick every task first."); return; }
    const handle = normHandle(C.handleInput.value);
    if (!X_HANDLE.test(C.handleInput.value.trim())) {
      C.handleInput.classList.add("bad");
      setMsg(C.handleMsg, "Enter a valid X handle, e.g. @yourname");
      return;
    }
    C.handleInput.classList.remove("bad");
    setMsg(C.handleMsg, "");
    setMsg(C.formMsg, "");
    // Enforce one comment per task: verify each comment link targets its own
    // post and has not been used for another task (local + backend).
    const _checkTasks = getProjectTasks(selectedProject);
    const _checkScope = "project:" + ((selectedProject && selectedProject.id) || "belief");
    const _commentCheck = await validateTaskCommentLinksForSubmit(_checkTasks, taskState, C.handleInput.value, verified.wallet, _checkScope);
    if (!_commentCheck.ok) {
      if (_commentCheck.index != null) taskState[_commentCheck.index] = null;
      setMsg(C.formMsg, _commentCheck.error);
      paintTasks();
      refreshSubmit();
      return;
    }
    const _dlp = DeviceLock.check("p:" + (verified.project || (selectedProject && selectedProject.id) || ""), verified.wallet);
    if (_dlp) {
      setMsg(C.formMsg, _dlp);
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Already submitted", message: _dlp, sound: "error" });
      return;
    }

    submitting = true;
    refreshSubmit();

    const taskList = getProjectTasks(selectedProject);
    let discordState = "", discordUsername = "", discordId = "", discordRoleOk = "";
    const taskNames = taskList.map((t, i) => {
      const st = taskState[i];
      if (t.type === "discord" && st && st.discordState) {
        discordState = st.discordState;
        discordUsername = st.discordUsername || "";
        discordId = st.discordId || "";
        discordRoleOk = st.discordRoleOk || "";
        return t.label + (st.discordUsername ? " [discord @" + st.discordUsername + "]" : "");
      }
      return t.label + (st && st.link ? " [" + st.link + "]" : "");
    });
    if (projectEnded(selectedProject)) {
      submitting = false; refreshSubmit();
      showBlocked("Ended", "Claiming for <b>" + esc(selectedProject.name) + "</b> has ended.");
      return;
    }
    const payload = {
      action: "submitClaim",
      xHandle: handle,
      wallet: verified.wallet,
      chain: verified.chain || "evm",
      nftCount: verified.count,
      tokenIds: (verified.tokenIds || []).join(","),
      points: verified.points || 0,
      pointsUsed: verified.pointsUsed || 0,
      pointsSpent: verified.pointsUsed || 0,
      tier: verified.tier,
      project: verified.project,
      projectName: verified.projectName,
      burnCount: verified.burn ? verified.burn.count : 0,
      burnPct: verified.burn ? verified.burn.pct : 0,
      burnTxs: verified.burn ? (verified.burn.txHashes || []).join(",") : "",
      tasks: taskNames,
      discordState: discordState,
      discordUsername: discordUsername,
      discordId: discordId,
      discordRoleOk: discordRoleOk,
      source: "claim",
      page: location.href,
      ua: navigator.userAgent,
      ts: new Date().toISOString()
    };

    try {
      if (!CONFIG.endpoint) {
        const claims = localClaims();
        const dupLocal = claims.find((c) => c && String(c.wallet || "").toLowerCase() === verified.wallet.toLowerCase() && (c.project || "belief") === verified.project && c.status !== "removed");
        if (dupLocal) {
          submitting = false; refreshSubmit();
          const vDup = claimStatusView({ tier: dupLocal.tier, status: dupLocal.status || "pending", projectName: dupLocal.projectName || verified.projectName, wallet: verified.wallet }, selectedProject);
          showBlocked(vDup.badge, vDup.html, vDup.variant);
          return;
        }
        const localClaimId = "local-" + Date.now();
        claims.push({
          id: localClaimId,
          timestamp: payload.ts,
          xHandle: handle,
          wallet: verified.wallet,
          chain: verified.chain || "evm",
          nftCount: verified.count,
          points: verified.points || 0,
          pointsUsed: verified.pointsUsed || 0,
          tokenIds: (verified.tokenIds || []).join(","),
          tier: verified.tier,
          project: verified.project,
          projectName: verified.projectName,
          status: "pending",
          tasks: taskNames,
          source: "claim",
          userAgent: navigator.userAgent.slice(0, 400)
        });
        writeLocal(K_CLAIMS, claims);
        if (verified.pointsUsed > 0) await commitPointsSpend(verified.wallet, { id: localClaimId, points: verified.pointsUsed, project: verified.project });
        finishSuccess();
        return;
      }

      let res;
      try {
        res = await postToBackend(payload);
      } catch (err) {
        throw new Error("Couldn’t reach the claim server" + (err && err.message ? " (" + err.message + ")" : "") + ". Check your connection and try again.");
      }
      if (!res || res.ok !== true) {
        const why = res && res.error ? String(res.error) : "unknown error";
        throw new Error("Your claim wasn’t saved — the claim server refused it (" + why + "). Please contact the site owner.");
      }
      if (verified.pointsUsed > 0) {
        await commitPointsSpend(verified.wallet, { id: (res.claim && (res.claim.id || res.claim.claimId)) || (res.id || ("claim-" + Date.now())), points: verified.pointsUsed, project: verified.project });
      }
      finishSuccess();
    } catch (err) {
      submitting = false;
      refreshSubmit();
      setMsg(C.formMsg, (err && err.message) ? err.message : "Something went wrong — check your connection and try again.");
    }
  }

  async function connectWallet() {
    try {
      const acct = await window.BeliefWallet.connectInjected();
      if (acct) {
        if (window.BeliefSound) BeliefSound.play("connect");
        C.wallet.value = acct;
        setMsg(C.walletMsg, "");
        await verify();
      }
    } catch (err) {
      setMsg(C.walletMsg, (err && err.message) ? err.message : "Wallet connection was cancelled.");
    }
  }

  C.verifyBtn.addEventListener("click", verify);
  C.retryRpcBtn.addEventListener("click", verify);
  C.wallet.addEventListener("keydown", (e) => { if (e.key === "Enter") verify(); });
  C.wallet.addEventListener("input", () => { C.wallet.classList.remove("bad", "good"); setMsg(C.walletMsg, ""); });
  window.__claimWalletConnected = async function (account) {
    if (!account) return;
    C.wallet.value = account;
    C.wallet.classList.remove("bad", "good");
    setMsg(C.walletMsg, "");
    await verify();
  };
  C.connectBtn.addEventListener("click", connectWallet);
  // Unified wallet state: auto-fill the connected account and re-verify when it changes.
  if (window.BeliefWallet) {
    window.BeliefWallet.onAccount((accts) => {
      const acct = accts && accts[0] ? accts[0] : null;
      if (acct) {
        const cur = C.wallet.value.trim();
        if (cur.toLowerCase() !== acct.toLowerCase()) {
          C.wallet.value = acct;
          C.wallet.classList.remove("bad", "good");
          setMsg(C.walletMsg, "");
          if (selectedProject) verify();
        }
      } else if (verified && String(verified.wallet || "").toLowerCase() === C.wallet.value.trim().toLowerCase()) {
        resetPanels();
      }
    });
  }

  /* ---------- my claim status lookup ---------- */
  const MC = {
    wallet: $("#mcWallet"),
    btn: $("#mcCheckBtn"),
    msg: $("#mcMsg"),
    list: $("#mcList"),
    head: $("#mcHead")
  };
  function mcBadge(kind, text) {
    return '<span class="mc-badge ' + kind + '">' + esc(text) + '</span>';
  }
  function mcRowHtml(r) {
      var status = r.status;
      var badge;
      var sub;
      if (status === "gtd_approved") { badge = mcBadge("gtd", "Approved · GTD"); sub = "You were approved for a guaranteed (GTD) spot."; }
      else if (status === "fcfs_approved") { badge = mcBadge("fcfs", "Approved · FCFS"); sub = "You were approved for a first-come (FCFS) spot."; }
      else if (status === "spot_approved") { badge = mcBadge("gtd", "Approved · Spot"); sub = "You were approved for a spot."; }
      else if (status === "approved") { badge = mcBadge("gtd", "Approved"); sub = "Your spot was approved."; }
      else if (status === "pending") { badge = mcBadge("pending", "Pending approval"); sub = "Claim submitted — waiting for approval." + (r.tier ? " Tier: " + (r.tier === "gtd" ? "GTD" : r.tier === "fcfs" ? "FCFS" : "Spot") + "." : ""); }
      else if (status === "rejected" || status === "removed") { badge = mcBadge("ended", "Not approved"); sub = "This claim was not approved."; }
      else if (status === "none") { badge = mcBadge("none", "Not on the list"); sub = r.ended ? "Project ended — no claim found for this wallet." : "No claim found for this wallet yet."; }
      else { badge = mcBadge("none", "Not on the list"); sub = "No claim found for this wallet."; }
      return '<div class="mc-row"><div class="mc-name">' + esc(r.name) + '<small>' + esc(sub) + '</small></div>' + badge + '</div>';
  }
  function mcOpenPopup(rows, wallet) {
    var ov = document.getElementById("mcPopup");
    if (!ov) return;
    var wl = document.getElementById("mcPopupWallet");
    var ls = document.getElementById("mcPopupList");
    if (wl) wl.textContent = shortAddr(wallet) + " · " + rows.length + " project" + (rows.length === 1 ? "" : "s");
    if (ls) ls.innerHTML = rows.length ? rows.map(mcRowHtml).join("") : '<p class="copy-hint">No projects are listed yet.</p>';
    ov.classList.add("on");
  }
  function mcClosePopup() {
    var ov = document.getElementById("mcPopup");
    if (ov) ov.classList.remove("on");
    if (MC.list) MC.list.innerHTML = '<p class="copy-hint" style="margin-top:10px">Press Check status to view your claim status.</p>';
  }
  function mcRender(rows, wallet, showPopup) {
    if (!showPopup) return;
    mcOpenPopup(rows, wallet);
    if (MC.list) MC.list.innerHTML = '<p class="copy-hint" style="margin-top:10px">Status shown in the pop-up — press Check status to view it again.</p>';
    if (MC.head) MC.head.textContent = shortAddr(wallet);
  }
  async function mcCheck(showPopup) {
    if (!MC.wallet) return;
    if (showPopup !== true) showPopup = false;
    var w = MC.wallet.value.trim();
    setMsg(MC.msg, "");
    if (!EVM.test(w) && !isSolanaAddr(w)) {
      setMsg(MC.msg, "Enter a valid EVM (0x…) or Solana wallet address.");
      MC.wallet.classList.add("bad");
      return;
    }
    MC.wallet.classList.remove("bad");
    MC.btn.disabled = true;
    MC.btn.textContent = "Checking…";
    try {
      var list = projects && projects.length ? projects : [];
      if (!list.length) {
        try { var st = await loadSettings(); if (st && Array.isArray(st.projects)) list = st.projects; } catch (e) {}
      }
      var rows = await Promise.all(list.map(async function (p) {
        var eff = projectStatus(p);
        var local = localClaims().find(function (c) { return c && String(c.wallet || "").toLowerCase() === w.toLowerCase() && (c.project || "belief") === p.id && c.status !== "removed"; });
        var found = null;
        if (local) found = { tier: local.tier, status: local.status || "pending" };
        if (!found && CONFIG.endpoint) {
          try {
            var chk = await jsonp({ action: "checkClaim", wallet: w, project: p.id });
            if (chk && chk.ok && chk.registered) {
              found = {
                tier: chk.tier || (chk.claim && chk.claim.tier) || "",
                status: chk.status || (chk.claim && chk.claim.status) || "pending"
              };
            }
          } catch (e) {}
        }
        var status = "none";
        if (found) {
          var stl = String(found.status || "pending").toLowerCase();
          var tr = String(found.tier || "").toLowerCase();
          if (stl === "approved") status = tr === "gtd" ? "gtd_approved" : tr === "fcfs" ? "fcfs_approved" : tr === "spot" ? "spot_approved" : "approved";
          else if (stl === "pending") status = "pending";
          else if (stl === "rejected" || stl === "removed") status = "rejected";
          else status = stl;
        }
        return { name: p.name, status: status, tier: found ? String(found.tier || "").toLowerCase() : "", ended: eff === "ended" };
      }));
      try {
        var cw = await jsonp({ action: "checkWalletClaims", wallet: w });
        if (cw && cw.ok && cw.campaignClaims && cw.campaignClaims.length) {
          for (var ci = 0; ci < cw.campaignClaims.length; ci++) {
            var cc = cw.campaignClaims[ci];
            var cst = String(cc.status || "pending").toLowerCase();
            var ctier = String(cc.tier || "").toLowerCase();
            var stv = cst === "approved" ? (ctier === "gtd" ? "gtd_approved" : ctier === "fcfs" ? "fcfs_approved" : "spot_approved") : cst;
            rows.push({ name: "Campaign · " + (cc.campaignName || cc.slug || "Campaign"), status: stv, tier: ctier ? ctier.toUpperCase() : "" });
          }
        }
      } catch (eCw) {}
      mcRender(rows, w, showPopup);
    } catch (err) {
      setMsg(MC.msg, "Couldn’t check your claim status right now — try again in a moment.");
    } finally {
      MC.btn.disabled = false;
      MC.btn.textContent = "Check status";
    }
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest("#mcPopupClose")) { mcClosePopup(); return; }
    if (t.id === "mcPopup") { mcClosePopup(); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") mcClosePopup(); });
  if (MC.btn) {
    MC.btn.addEventListener("click", function () { mcCheck(true); });
    MC.wallet.addEventListener("keydown", function (e) { if (e.key === "Enter") mcCheck(true); });
    MC.wallet.addEventListener("input", function () { MC.wallet.classList.remove("bad"); setMsg(MC.msg, ""); });
  }
  // auto-fill and auto-check when a wallet connects or verifies
  if (window.BeliefWallet) {
    window.BeliefWallet.onAccount(function (accts) {
      var acct = accts && accts[0] ? accts[0] : null;
      if (acct && MC.wallet && !MC.wallet.value.trim()) {
        MC.wallet.value = acct;
      }
    });
  }
  window.__claimStatusCheck = mcCheck;

  const _claimAgain = document.getElementById("claimAgainBtn");
  if (_claimAgain) _claimAgain.addEventListener("click", () => {
    C.successBox.hidden = true;
    if (C.stepWallet) C.stepWallet.hidden = false;
    if (C.progressHead) C.progressHead.textContent = "Step 2 of 4";
    if (C.wallet) { try { C.wallet.focus(); } catch (e) {} }
  });
  C.tryAnotherBtn.addEventListener("click", () => { resetPanels(); C.wallet.focus(); });
  if (C.blockedChangeProjectBtn) C.blockedChangeProjectBtn.addEventListener("click", backToProjects);
  if (C.burnBtn) C.burnBtn.addEventListener("click", doBurn);
  if (C.burnAnotherBtn) C.burnAnotherBtn.addEventListener("click", () => { resetPanels(); C.wallet.focus(); });
  if (C.burnChangeProjectBtn) C.burnChangeProjectBtn.addEventListener("click", backToProjects);
  C.handleInput.addEventListener("input", () => {
    C.handleInput.classList.remove("bad");
    setMsg(C.handleMsg, "");
    // Re-check verified tasks against the new handle (a repost link must come from this handle).
    const tasks = getProjectTasks(selectedProject);
    Object.keys(taskState).forEach((k) => {
      const st = taskState[k];
      if (!st || !st.done || !st.link) return;
      const t = tasks[k];
      if (!t) return;
      const scopeKey = "project:" + ((selectedProject && selectedProject.id) || "belief");
      const res = verifyTaskLink(t, st.link, C.handleInput.value, commentTaskKey(scopeKey, t, Number(k)));
      const status = $('[data-tstatus="' + k + '"]', C.taskList);
      if (!res.ok) {
        taskState[k] = null;
        if (status) { status.className = "task-status err"; status.textContent = res.error; }
      } else if (status) {
        status.className = "task-status ok";
        status.textContent = "✓ Verified — " + res.note;
      }
    });
    paintTasks();
    refreshSubmit();
  });
  C.submitBtn.addEventListener("click", submitClaim);

  C.connectBtn.hidden = false;

  // Soft refresh: pick up backend settings/count changes without resetting the wallet/tasks.
  window.__claimSoftRefresh = async function () {
    if (currentRoute !== "claim") return;
    settings = await loadSettings();
    const next = normalizeProjects(settings.projects);
    const listChanged = JSON.stringify(next.map((p) => [p.id, p.name, p.description, p.status, p.gtdCap, p.fcfsCap, p.spotCap, p.gtdThreshold, p.fcfsThreshold, p.spotThreshold, p.gtdPoints, p.fcfsPoints, p.spotPoints, p.spotMode, p.endAt, p.logo, p.xUrl, p.rtUrl, p.burnEnabled, p.burnPct, p.tasks])) !== JSON.stringify(projects.map((p) => [p.id, p.name, p.description, p.status, p.gtdCap, p.fcfsCap, p.spotCap, p.gtdThreshold, p.fcfsThreshold, p.spotThreshold, p.gtdPoints, p.fcfsPoints, p.spotPoints, p.spotMode, p.endAt, p.logo, p.xUrl, p.rtUrl, p.burnEnabled, p.burnPct, p.tasks]));
    projects = next;
    if (listChanged) renderProjects();
    await loadStats();
    if (selectedProject) {
      const fresh = projects.find((p) => p.id === selectedProject.id);
      if (fresh && projectStatus(fresh) === "live") {
        selectedProject = fresh;
        paintSideReqs(selectedProject);
        paintProjectCounts();
      } else if (!fresh || projectStatus(fresh) !== "live") {
        backToProjects();
        renderProjects();
      }
    }
  };
  // Auto-close projects when their end time passes while the page is open.
  setInterval(() => {
    if (currentRoute === "claim" && projects.length) {
      if (window.__claimSoftRefresh) window.__claimSoftRefresh().catch(() => {});
      else renderProjects();
    }
  }, 20000);

  window.__claimOnShow = async function () {
    settings = await loadSettings();
    projects = normalizeProjects(settings.projects);
    await loadStats();
    renderProjects();
    if (!C.wallet.value.trim() && window.BeliefWallet && window.BeliefWallet.getAccount()) {
      C.wallet.value = window.BeliefWallet.getAccount();
    }
    let preselectedNow = false;
    if (window.__claimPreselect) {
      const want = window.__claimPreselect;
      window.__claimPreselect = null;
      const target = projects.find((p) => p.id === want && projectStatus(p) === "live");
      if (target) {
        preselectedNow = true;
        selectedProject = target;
        selectProject(target);
        const wp = window.__claimWalletPreselect;
        window.__claimWalletPreselect = null;
        if (wp) {
          C.wallet.value = wp;
          try { verify(); } catch (e) {}
        }
      }
    }
    if (selectedProject) {
      const fresh = projects.find((p) => p.id === selectedProject.id);
      if (fresh && projectStatus(fresh) === "live") {
        selectedProject = fresh;
        if (!preselectedNow) {
          // Refresh requirements/counts without resetting the current wallet/task state.
          paintSideReqs(selectedProject);
          paintProjectCounts();
        }
      } else backToProjects();
    } else if (!preselectedNow) {
      try { await claimRestoreResume(); } catch (e) {}
    }
  };

  /* Back from Discord on the claim page: reselect the project, restore the
     verified wallet and ticked tasks so the Discord task shows as done. */
  async function claimRestoreResume() {
    const r = DCResume.read("__claim_page");
    if (!r || !r.projectId) return;
    const p = projects.find((x) => x.id === r.projectId && projectStatus(x) === "live");
    if (!p) return;
    if (selectedProject && selectedProject.id === p.id && verified) return;
    selectedProject = p;
    selectProject(p);
    if (!r.verified) return;
    verified = r.verified;
    if (r.wallet) C.wallet.value = r.wallet;
    C.verifyResult.hidden = false;
    C.nftCount.textContent = verified.count;
    C.tierBadge.textContent = tierLabel(verified.tier);
    C.tierBadge.className = "tier-badge " + verified.tier;
    C.verifiedAddr.textContent = (verified.chain === "solana" ? "Solana · " : "EVM · ") + verified.wallet;
    C.verifyCopy.innerHTML = "Verified on-chain. You qualify for a <b>" + (verified.tier === "gtd" ? "guaranteed (GTD)" : verified.tier === "fcfs" ? "first-come (FCFS)" : "Spot") + "</b> spot for <b>" + esc(p.name) + "</b>. Eligible BELIEF: <b>" + verified.count + "</b>.";
    if (r.handle) C.handleInput.value = r.handle;
    try { await BeliefDiscord.getStatus(); } catch (e) {}
    renderTasks();
    if (r.taskState && typeof r.taskState === "object") {
      Object.keys(r.taskState).forEach((k) => {
        const st = r.taskState[k];
        if (st && st.done && !(taskState[k] && taskState[k].done)) taskState[k] = st;
      });
    }
    C.taskStep.hidden = false;
    C.handleStep.hidden = false;
    C.progressHead.textContent = getProjectTasks(p).length ? "Step 3 of 4" : "Step 4 of 4";
    paintTasks();
    refreshSubmit();
  }

  window.__claimOpenWith = function (projectId, wallet) {
    window.__claimPreselect = projectId || "";
    window.__claimWalletPreselect = wallet || "";
    if (currentRoute === "claim") {
      try { window.__claimOnShow(); } catch (e) {}
    } else {
      navigateTo("claim");
    }
  };

  (async function init() {
    settings = await loadSettings();
    projects = normalizeProjects(settings.projects);
    const q = new URLSearchParams(location.search);
    if (q.get("wallet") && EVM.test(q.get("wallet"))) C.wallet.value = q.get("wallet");
    renderProjects();
  })();
})();

/* ==========================================================
   STAKE view
   ========================================================== */
(function stakeInit() {
  const SEL = {
    balanceOf: "0x70a08231",
    stake: "0x0fbf0a93",
    unstake: "0xe449f341",
    stakedTokensOf: "0xab08d4fc",
    totalStaked: "0x817b1cd2",
    isApprovedForAll: "0xe985e9c5",
    setApprovalForAll: "0xa22cb465"
  };
  const stakingAddr = () => stakingContractAddr();
  const hasStaking = () => EVM.test(stakingAddr());
  let account = (window.BeliefWallet && window.BeliefWallet.getAccount()) || null;
  let ownedIds = [];
  let stakeCount = 0;

  function pad32(hex) { return hex.replace(/^0x/, "").toLowerCase().padStart(64, "0"); }
  function encAddress(a) { return pad32(a); }
  function encUint(n) { return pad32(BigInt(n).toString(16)); }
  function encUintArray(ids) { return pad32("20") + encUint(ids.length) + ids.map((n) => encUint(n)).join(""); }
  function hexToBigInt(h) { return BigInt(h || "0x0"); }

  function parseIds(raw) {
    const parts = String(raw || "").split(/[\s,]+/).filter(Boolean);
    const ids = [];
    for (const p of parts) {
      if (!/^\d+$/.test(p)) return null;
      ids.push(p);
    }
    return ids.length ? Array.from(new Set(ids)) : null;
  }

  async function rpcCall(to, data) {
    return ethCallRpc(to, data, { timeout: 5000 });
  }

  function decodeUintArray(hex) {
    const h = hex.replace(/^0x/, "");
    if (h.length < 128) return [];
    const len = Number(BigInt("0x" + h.slice(64, 128)));
    const out = [];
    for (let i = 0; i < len; i++) {
      const word = h.slice(128 + i * 64, 128 + (i + 1) * 64);
      if (word.length < 64) break;
      out.push(BigInt("0x" + word).toString());
    }
    return out;
  }

  function setMsg(sel, text, kind) {
    const n = $(sel);
    if (!n) return;
    n.textContent = text || "";
    n.className = "msg" + (text ? " show " + (kind || "err") : "");
  }

  async function ensureChain() {
    if (!beliefEth()) throw new Error("No browser wallet detected.");
    const cur = await beliefEth().request({ method: "eth_chainId" });
    if (String(cur).toLowerCase() === CONFIG.chainIdHex.toLowerCase()) return;
    try {
      await beliefEth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] });
    } catch (err) {
      const code = err && (err.code || (err.data && err.data.originalError && err.data.originalError.code));
      if (code === 4902 || code === -32603) {
        await beliefEth().request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: CONFIG.chainIdHex,
            chainName: CONFIG.chainName,
            nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
            rpcUrls: [CONFIG.rpcUrl],
            blockExplorerUrls: [CONFIG.explorer]
          }]
        });
      } else {
        throw err;
      }
    }
  }

  function paintWallet() {
    const btn = $("#stConnectBtn");
    const pill = $("#stWalletPill");
    const head = $("#stWalletHead");
    if (account) {
      if (btn) { btn.textContent = shortAddr(account); btn.disabled = false; btn.classList.add("is-connected"); }
      if (pill) { pill.hidden = false; pill.textContent = shortAddr(account); pill.title = account; }
      if (head) head.textContent = shortAddr(account);
    } else {
      if (btn) { btn.textContent = "Connect wallet"; btn.disabled = false; btn.classList.remove("is-connected"); }
      if (pill) pill.hidden = true;
      if (head) head.textContent = "Not connected";
    }
  }

  async function connect() {
    setMsg("#stWalletMsg", "");
    setMsg("#stWalletWarn", "");
    try {
      const acct = await window.BeliefWallet.connectInjected();
      if (!acct) throw new Error("No account returned.");
      account = acct;
      paintWallet();
      try { await ensureChain(); }
      catch (e) { setMsg("#stWalletWarn", "Wallet is on a different network. Switch to Robinhood Chain to stake.", "warn"); }
      await refresh();
    } catch (err) {
      setMsg("#stWalletMsg", (err && err.message) ? err.message : "Wallet connection was cancelled.");
    }
  }

  async function switchChain() {
    setMsg("#stWalletMsg", "");
    try {
      await ensureChain();
      setMsg("#stWalletWarn", "Connected to Robinhood Chain.", "warn");
    } catch (err) {
      setMsg("#stWalletMsg", (err && err.message) ? err.message : "Couldn’t switch network.");
    }
  }

  async function rpcBatch(calls) {
    const body = calls.map((c, i) => ({ id: i + 1, method: "eth_call", params: [{ to: c.to, data: c.data }, "latest"] }));
    const out = await beliefRpcBatch(body, { timeout: 6000 });
    return calls.map((c, i) => ({ id: i + 1, result: out[i] }));
  }

  function addrFromWord(hex) {
    const h = String(hex || "").replace(/^0x/, "");
    if (h.length < 64) return "";
    return "0x" + h.slice(24, 64).toLowerCase();
  }

  const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";

  function padRight32(hex) {
    const h = hex.replace(/^0x/, "");
    return h + "0".repeat((64 - (h.length % 64)) % 64);
  }

  function encodeAggregate3OwnerOf(ids) {
    // aggregate3((address target,bool allowFailure,bytes callData)[])
    const n = ids.length;
    const tuples = ids.map((id) => {
      const data = "6352211e" + encUint(id);
      const bytes = padRight32(encUint(data.length / 2) + data);
      return encAddress(CONFIG.contract) + encUint(1) + encUint(0x60) + bytes;
    });
    let cur = 32 * n;
    const offsets = [];
    tuples.forEach((t) => { offsets.push(cur); cur += t.length / 2; });
    const arr = encUint(n) + offsets.map(encUint).join("") + tuples.join("");
    return "0x82ad56cb" + encUint(0x20) + arr;
  }

  function decodeAggregate3Owners(hex, ids) {
    const h = String(hex || "").replace(/^0x/, "");
    if (h.length < 128) return [];
    const arrOff = Number(BigInt("0x" + h.slice(0, 64))) * 2;
    const n = Number(BigInt("0x" + h.slice(arrOff, arrOff + 64)));
    const base = arrOff + 64;
    const owners = [];
    for (let i = 0; i < n && i < ids.length; i++) {
      const offWord = h.slice(base + i * 64, base + (i + 1) * 64);
      const off = Number(BigInt("0x" + offWord)) * 2 + base;
      const succ = Number(BigInt("0x" + h.slice(off, off + 64)));
      if (!succ) continue;
      const bOff = Number(BigInt("0x" + h.slice(off + 64, off + 128))) * 2 + off;
      const bLen = Number(BigInt("0x" + h.slice(bOff, bOff + 64)));
      if (bLen < 32) continue;
      const data = h.slice(bOff + 64, bOff + 64 + bLen * 2);
      const addr = "0x" + data.slice(24, 64).toLowerCase();
      if (addr !== "0x0000000000000000000000000000000000000000") owners.push({ id: ids[i], owner: addr });
    }
    return owners;
  }

  async function rpcCallOnce(to, data, timeoutMs) {
    return ethCallRpc(to, data, { timeout: timeoutMs || 8000 });
  }

  async function loadOwnedIds() {
    const listEl = $("#stOwnedList");
    const countEl = $("#stOwnedCount");
    if (!account) {
      ownedIds = []; stakeCount = 0;
      listEl.textContent = "Connect a wallet to see how many BELIEF NFTs you hold.";
      if (countEl) countEl.textContent = "";
      const ci = $("#stStakeCount");
      if (ci) { ci.value = ""; ci.disabled = true; ci.max = "0"; }
      updateStakeButton();
      return;
    }
    listEl.textContent = "Reading the BELIEF contract for the NFTs you hold…";
    try {
      let total = await getTotalSupply();
      if (!total || total > 20000) total = MAX_SUPPLY;
      const me = account.toLowerCase();
      const found = [];
      const CHUNK = 400;
      for (let start = 1; start <= total; start += CHUNK) {
        const ids = [];
        for (let id = start; id <= Math.min(total, start + CHUNK - 1); id++) ids.push(id);
        const data = encodeAggregate3OwnerOf(ids);
        let result = null;
        let lastErr = null;
        for (let attempt = 0; attempt < 3 && result === null; attempt++) {
          try {
            result = await rpcCallOnce(MULTICALL3, data, 40000);
          } catch (err) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, 700 + attempt * 900));
          }
        }
        if (result === null) throw lastErr || new Error("RPC busy");
        const owners = decodeAggregate3Owners(result, ids);
        owners.forEach((o) => { if (o.owner === me) found.push(String(o.id)); });
      }
      found.sort((a, b) => Number(a) - Number(b));
      ownedIds = found;
      const ci = $("#stStakeCount");
      if (ci) { ci.max = String(ownedIds.length); ci.disabled = ownedIds.length === 0; if (Number(ci.value) > ownedIds.length) ci.value = String(ownedIds.length); }
      if (stakeCount > ownedIds.length) stakeCount = ownedIds.length;
      renderOwned();
    } catch (err) {
      listEl.textContent = "Couldn’t read your BELIEF tokens right now — the public RPC may be busy. Reconnect or press Refresh to try again.";
    }
  }

  function renderOwned() {
    const listEl = $("#stOwnedList");
    listEl.textContent = ownedIds.length
      ? "You hold " + ownedIds.length + " BELIEF NFT" + (ownedIds.length === 1 ? "" : "s") + "."
      : "This wallet holds no BELIEF NFTs.";
    updateStakeButton();
  }

  function currentStakeCount() {
    const ci = $("#stStakeCount");
    if (!ci) return 0;
    const n = Math.floor(Number(ci.value));
    return (n > 0 && ownedIds.length) ? Math.min(n, ownedIds.length) : 0;
  }

  function updateStakeButton() {
    const countEl = $("#stOwnedCount");
    const live = hasStaking();
    const n = currentStakeCount();
    stakeCount = n;
    $("#stStakeBtn").disabled = !(live && account && n > 0);
    if (countEl) {
      countEl.textContent = account
        ? (ownedIds.length + " BELIEF held" + (n > 0 ? " · you will stake " + n : "") + (live ? "" : " · staking opens soon"))
        : "";
    }
  }

  async function refreshPublicPoints() {
    const availEl = $("#stStatClaimPoints"), usedEl = $("#stStatUsedPoints"), note = $("#stPointsNote");
    if (!availEl || !usedEl) return;
    if (account) {
      try {
        const [av, spent] = await Promise.all([
          computeAvailablePoints(account),
          getSpentPoints(account)
        ]);
        availEl.textContent = fmtPoints(av.points);
        usedEl.textContent = fmtPoints(spent);
        if (note) note.textContent = "Your claim points available = staking + flip points − used points. Used points are points spent entering raffles.";
      } catch (e) {
        availEl.textContent = "0"; usedEl.textContent = "0";
      }
      return;
    }
    // Public view: show numbers for everyone even without a connected wallet.
    let pub = null;
    try {
      const cached = beliefReadStored("publicPointsStats");
      if (cached && typeof cached === "object") pub = cached;
    } catch (e) {}
    const paintPub = function () {
      const avail = pub ? Math.max(0, Math.floor(Number(pub.availablePoints != null ? pub.availablePoints : (pub.available != null ? pub.available : pub.claimPoints)) || 0)) : 0;
      const used = pub ? Math.max(0, Math.floor(Number(pub.usedPoints != null ? pub.usedPoints : (pub.used != null ? pub.used : pub.spentPoints)) || 0)) : 0;
      availEl.textContent = fmtPoints(avail);
      usedEl.textContent = fmtPoints(used);
      if (note) note.textContent = pub ? "Network totals across all wallets. Connect a wallet to see your personal claim points." : "Claim points available: 0 · Used points: 0. Connect a wallet to see your personal balance.";
    };
    if (pub) paintPub();
    try {
      if (CONFIG.endpoint) {
        const r = await beliefPublicRead("publicPointsStats", {});
        if (r && r.ok) { pub = r; paintPub(); }
      }
    } catch (e) { if (!pub) paintPub(); }
  }

  // A claim/raffle spend changes the available balance — repaint immediately.
  window.addEventListener("belief:points-changed", function () {
    try { if (account) refreshPublicPoints(); } catch (e) {}
  });

  async function refresh() {
    paintWallet();
    if (account || currentRoute === "stake") refreshPublicPoints();
    const live = hasStaking();
    $("#stSoonBox").hidden = live;
    $("#stLiveBox").hidden = !live;
    $("#stStatusChip").className = "chip-tag" + (live ? " ok" : "");
    $("#stStatusChip").innerHTML = "<i></i>" + (live ? "Staking live" : "Staking opens soon");
    $("#stStakingAddr").textContent = live ? stakingAddr() : "Not deployed yet";
    $("#stStakingAddr").className = live ? "mono" : "";
    const ci = $("#stStakeCount");
    if (ci) ci.disabled = !(account && ownedIds.length > 0);
    $("#stStakeBtn").disabled = !(live && account && currentStakeCount() > 0);
    $("#stUnstakeBtn").disabled = !(live && account);
    $("#stStakeBtn").title = live ? "" : "Staking contract not deployed yet";

    if (!account) {
      $("#stStatBalance").textContent = "—";
      $("#stStatStaked").textContent = "—";
      $("#stStatTotal").textContent = "—";
      if ($("#stStatPoints")) $("#stStatPoints").textContent = "—";
      $("#stStakedList").textContent = "Connect a wallet to see how many BELIEF NFTs you have staked.";
      const ui0 = $("#stUnstakeCount"); if (ui0) { ui0.value = ""; ui0.disabled = true; ui0.max = "0"; }
      await loadOwnedIds();
      return;
    }

    const _stCached = cachedBalance(account);
    if (_stCached !== null) $("#stStatBalance").textContent = String(_stCached);
    try {
      const bal = await rpcCall(CONFIG.contract, SEL.balanceOf + encAddress(account));
      const balNum = Number(hexToBigInt(bal));
      storeBalance(account, balNum);
      $("#stStatBalance").textContent = String(balNum);
    } catch (err) {
      if (_stCached === null) $("#stStatBalance").textContent = "—";
      setMsg("#stWalletWarn", "Couldn’t read your BELIEF balance — RPC may be busy. Retry in a moment.", "warn");
    }

    await loadOwnedIds();

    if (!live) {
      $("#stStatStaked").textContent = "—";
      $("#stStatTotal").textContent = "—";
      if ($("#stStatPoints")) $("#stStatPoints").textContent = "0";
      refreshPublicPoints();
      $("#stStakedList").textContent = "Staking opens soon — your staked NFTs will appear here.";
      return;
    }

    try {
      const tot = await rpcCall(stakingAddr(), SEL.totalStaked);
      $("#stStatTotal").textContent = hexToBigInt(tot).toString();
    } catch { $("#stStatTotal").textContent = "—"; }

    try {
      const res = await rpcCall(stakingAddr(), SEL.stakedTokensOf + encAddress(account));
      const ids = decodeUintArray(res);
      $("#stStatStaked").textContent = ids.length;
      $("#stStakedList").textContent = ids.length
        ? "You have " + ids.length + " BELIEF NFT" + (ids.length === 1 ? "" : "s") + " staked."
        : "No BELIEF staked yet.";
      const ui = $("#stUnstakeCount");
      if (ui) { ui.max = String(ids.length); ui.disabled = ids.length === 0; if (Number(ui.value) > ids.length) ui.value = String(ids.length); }
      $("#stUnstakeBtn").disabled = !(live && account && ids.length > 0);
      const pts = await computeStakingPoints(account);
      if ($("#stStatPoints")) $("#stStatPoints").textContent = pts.error ? "—" : fmtPoints(pts.points);
      refreshPublicPoints();
    } catch (err) {
      $("#stStatStaked").textContent = "—";
      if ($("#stStatPoints")) $("#stStatPoints").textContent = "—";
      $("#stStakedList").textContent = "Couldn’t read staked NFTs from the contract.";
    }
  }

  async function waitReceipt(hash) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, i < 4 ? 700 : 1500));
      try {
        let j = null;
        try { j = { result: await beliefRpc("eth_getTransactionReceipt", [hash], { timeout: 4000 }) }; } catch (e) {}
        if (j && j.result) {
          if (j.result.status === "0x0") throw new Error("Transaction reverted on-chain.");
          return j.result;
        }
      } catch (err) {
        if (err && /reverted/.test(err.message)) throw err;
      }
    }
    throw new Error("Transaction is taking a while to confirm — check your wallet / explorer.");
  }

  async function sendTx(to, data) {
    if (!beliefEth() || !account) throw new Error("Connect your wallet first.");
    return sendTxLowFee(account, to, data);
  }

  async function stake() {
    setMsg("#stStakeMsg", "");
    if (!hasStaking()) { setMsg("#stStakeMsg", "Staking opens soon — the contract is not deployed yet."); return; }
    if (!account) { setMsg("#stStakeMsg", "Connect your wallet first."); return; }
    const n = currentStakeCount();
    if (n <= 0) { setMsg("#stStakeMsg", "Enter how many BELIEF NFTs you want to stake (you hold " + ownedIds.length + ")."); return; }
    const ids = ownedIds.slice(0, n);
    const btn = $("#stStakeBtn");
    btn.disabled = true;
    btn.textContent = "Staking…";
    try {
      await ensureChain();
      const approvedHex = await rpcCall(CONFIG.contract, SEL.isApprovedForAll + encAddress(account) + encAddress(stakingAddr()));
      const approved = hexToBigInt(approvedHex) !== 0n;
      if (!approved) {
        setMsg("#stStakeMsg", "Step 1 of 2 — approve the staking contract in your wallet…", "ok");
        const ah = await sendTx(CONFIG.contract, SEL.setApprovalForAll + encAddress(stakingAddr()) + encUint(1));
        await waitReceipt(ah);
      }
      setMsg("#stStakeMsg", "Step 2 of 2 — confirm the stake transaction in your wallet…", "ok");
      const sh = await sendTx(stakingAddr(), SEL.stake + encUintArray(ids));
      await waitReceipt(sh);
      setMsg("#stStakeMsg", "Staked token" + (ids.length === 1 ? "" : "s") + " " + ids.map((i) => "#" + i).join(", ") + ".", "ok");
      if (window.BeliefPopup) BeliefPopup.show({ type: "success", title: "Staked!", message: "Staked token" + (ids.length === 1 ? "" : "s") + " " + ids.map((i) => "#" + i).join(", ") + ". You’re now earning points.", sound: "claim" });
      const ci2 = $("#stStakeCount");
      if (ci2) ci2.value = "";
      await refresh();
    } catch (err) {
      const msg = err && err.message ? err.message : "Stake failed.";
      setMsg("#stStakeMsg", /user rejected|denied/i.test(msg) ? "Transaction cancelled in wallet." : msg);
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Stake didn’t go through", message: /user rejected|denied/i.test(msg) ? "Transaction cancelled in wallet." : msg, sound: "error" });
    } finally {
      btn.textContent = "Stake";
      updateStakeButton();
    }
  }

  async function unstake() {
    setMsg("#stUnstakeMsg", "");
    if (!hasStaking()) { setMsg("#stUnstakeMsg", "Staking opens soon — the contract is not deployed yet."); return; }
    if (!account) { setMsg("#stUnstakeMsg", "Connect your wallet first."); return; }
    const wantN = Math.floor(Number($("#stUnstakeCount").value));
    if (!wantN || wantN <= 0) { setMsg("#stUnstakeMsg", "Enter how many staked BELIEF NFTs you want to unstake."); return; }
    const btn = $("#stUnstakeBtn");
    btn.disabled = true;
    btn.textContent = "Unstaking…";
    try {
      await ensureChain();
      const resU = await rpcCall(stakingAddr(), SEL.stakedTokensOf + encAddress(account));
      const stakedIds = decodeUintArray(resU);
      if (wantN > stakedIds.length) { setMsg("#stUnstakeMsg", "You only have " + stakedIds.length + " staked BELIEF NFT" + (stakedIds.length === 1 ? "" : "s") + "."); return; }
      const ids = stakedIds.slice(0, wantN);
      setMsg("#stUnstakeMsg", "Confirm the unstake transaction in your wallet…", "ok");
      const h = await sendTx(stakingAddr(), SEL.unstake + encUintArray(ids));
      await waitReceipt(h);
      setMsg("#stUnstakeMsg", "Unstaked token" + (ids.length === 1 ? "" : "s") + " " + ids.map((i) => "#" + i).join(", ") + ". They’re back in your wallet.", "ok");
      if (window.BeliefPopup) BeliefPopup.show({ type: "success", title: "Unstaked!", message: "Unstaked token" + (ids.length === 1 ? "" : "s") + " " + ids.map((i) => "#" + i).join(", ") + ". They’re back in your wallet.", sound: "claim" });
      const uci = $("#stUnstakeCount"); if (uci) uci.value = "";
      await refresh();
    } catch (err) {
      const msg = err && err.message ? err.message : "Unstake failed.";
      setMsg("#stUnstakeMsg", /user rejected|denied/i.test(msg) ? "Transaction cancelled in wallet." : msg);
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Unstake didn’t go through", message: /user rejected|denied/i.test(msg) ? "Transaction cancelled in wallet." : msg, sound: "error" });
    } finally {
      btn.textContent = "Unstake";
      btn.disabled = !(hasStaking() && account);
    }
  }

  $("#stConnectBtn").addEventListener("click", connect);
  $("#stSwitchBtn").addEventListener("click", switchChain);
  $("#stStakeBtn").addEventListener("click", stake);
  const scInput = $("#stStakeCount");
  if (scInput) scInput.addEventListener("input", () => { setMsg("#stStakeMsg", ""); updateStakeButton(); });
  $("#stUnstakeBtn").addEventListener("click", unstake);

  if (window.BeliefWallet) {
    window.BeliefWallet.onAccount((accts) => {
      account = accts && accts[0] ? accts[0] : null;
      paintWallet();
      refresh();
    });
    window.BeliefWallet.on("chainChanged", () => refresh());
  }

  if (!beliefEth()) $("#stNoWalletHint").hidden = false;
  $("#stBeliefAddr").textContent = CONFIG.contract;
  $("#stBeliefAddr").title = CONFIG.contract;
  $("#stExplorerLink").href = CONFIG.explorer;
  window.__stakeOnShow = async function () {
    if (!account && window.BeliefWallet && window.BeliefWallet.getAccount()) {
      account = window.BeliefWallet.getAccount();
    }
    if (!account && beliefEth() && beliefEth().request) {
      try {
        const accts = await beliefEth().request({ method: "eth_accounts" });
        if (accts && accts[0]) { account = accts[0]; paintWallet(); }
      } catch (err) { /* ignore */ }
    }
    paintWallet();
    refresh();
  };
  paintWallet();
  refresh();
})();

/* ==========================================================
   FLIP view
   ========================================================== */
(function flipInit() {
  const F = {
    connectBtn: $("#flConnectBtn"),
    switchBtn: $("#flSwitchBtn"),
    pill: $("#flWalletPill"),
    head: $("#flWalletHead"),
    walletMsg: $("#flWalletMsg"),
    walletWarn: $("#flWalletWarn"),
    earned: $("#flEarned"),
    net: $("#flNet"),
    available: $("#flAvailable"),
    coin: $("#flCoin"),
    result: $("#flResult"),
    resultSub: $("#flResultSub"),
    amount: $("#flAmount"),
    pointsBtn: $("#flPointsBtn"),
    pointsMsg: $("#flPointsMsg"),
    quick: $("#flQuick"),
    nftBtn: $("#flNftBtn"),
    nftMsg: $("#flNftMsg"),
    treasuryHint: $("#flTreasuryHint"),
    history: $("#flHistory")
  };
  if (!F.connectBtn) return;

  let account = (window.BeliefWallet && window.BeliefWallet.getAccount()) || null;
  let earnedPoints = 0;
  let spentPoints = 0;
  let netPoints = 0;
  let flips = [];
  let busy = false;
  let flipOwnedIds = [];
  let flipPickId = "";
  const picked = { points: "heads", nft: "heads" }; // side called per flip type: "heads" or "tails"

  const treasuryAddr = () => {
    const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
    const t = (cs && cs.treasuryWallet) || CONFIG.treasuryWallet || "";
    return EVM.test(t) ? t : "";
  };
  let activeFlipCollectionId = "belief";
  function flipCollectionsList() {
    const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
    const beliefVault = (cs && cs.flipVault) || CONFIG.flipVault || "";
    const bcfg = flipPtsConfig(null);
    const list = [{
      id: "belief",
      name: "BELIEF",
      contract: CONFIG.contract,
      vault: EVM.test(beliefVault) ? beliefVault : "",
      winPct: 5,
      ptsEnabled: bcfg.enabled,
      ptsWeights: bcfg.weights,
      logo: "",
      flipLogo: ""
    }];
    const cols = (cs && Array.isArray(cs.swapCollections)) ? cs.swapCollections : [];
    cols.forEach((c) => {
      if (!c || c.enabled === false || !c.flipEnabled) return;
      if (!EVM.test(String(c.nftContract || "")) || !EVM.test(String(c.vaultContract || ""))) return;
      const ccfg = flipPtsConfig(c);
      list.push({
        id: String(c.id || c.name),
        name: String(c.name || "Collection"),
        contract: String(c.nftContract),
        vault: String(c.vaultContract),
        winPct: Math.min(95, Math.max(1, Math.round(Number(c.flipWinPct) || 50))),
        ptsEnabled: ccfg.enabled,
        ptsWeights: ccfg.weights,
        logo: String(c.logo || "").trim(),
        flipLogo: String(c.flipLogo || "").trim() || String(c.logo || "").trim()
      });
    });
    return list;
  }
  function activeFlipCollection() {
    const list = flipCollectionsList();
    return list.find((c) => c.id === activeFlipCollectionId) || list[0];
  }
  const vaultAddr = () => activeFlipCollection().vault || "";
  let _beliefCoinLogo = null;
  function applyFlipCoinLogo() {
    const im = document.querySelector("#flNftCoin .coin-face.logo.front img");
    if (!im) return;
    if (_beliefCoinLogo === null) _beliefCoinLogo = im.getAttribute("src") || "";
    const fcol = activeFlipCollection();
    im.src = (fcol.id !== "belief" && fcol.flipLogo) ? fcol.flipLogo : _beliefCoinLogo;
    im.alt = fcol.name + " logo";
  }
  function renderFlipCollections() {
    const wrap = $("#flCollections");
    if (!wrap) return;
    const list = flipCollectionsList();
    if (list.length <= 1) { wrap.innerHTML = ""; return; }
    wrap.innerHTML = list.map((c) => '<button type="button" class="sw-col-btn' + (c.id === activeFlipCollectionId ? " sel" : "") + '" data-flip-col="' + esc(c.id) + '">' + (c.logo ? '<img src="' + esc(c.logo) + '" alt="" style="width:18px;height:18px;border-radius:50%;object-fit:cover;margin-right:7px;vertical-align:-4px">' : "") + esc(c.name) + '</button>').join("");
    $$("[data-flip-col]", wrap).forEach((b) => {
      b.addEventListener("click", async () => {
        if (b.dataset.flipCol === activeFlipCollectionId) return;
        activeFlipCollectionId = b.dataset.flipCol;
        flipOwnedIds = []; flipPickId = "";
        setMsg(F.nftMsg, "");
        renderFlipCollections();
        const col = activeFlipCollection();
        const h = $("#flNftHeading");
        if (h) h.textContent = "Wager a " + col.name + " NFT.";
        applyFlipCoinLogo();
        updateButtons();
        paintFlipOdds();
        await loadFlipOwned();
      });
    });
  }
  const FLIP_TOPIC = "0xa7dca083af9d4a18995955808b492a05018568056be61b7abedebaa03c7c5872";
  const FLIP_SELECTOR = "0x221e885d"; // flip(uint256) on BeliefFlipVault
  const FLIP_POINTS_TOPIC = "0x699e05d2b70e0b8bec7142cd39f988af23bb4e55f0040001a32e7c1825e0dad8"; // FlipPointsResult(address,uint256,uint8,bool)
  const FLIP_POINTS_SELECTOR = "0x080b6cca"; // flipPoints(uint256) on FlipVault V4
  const PTS_WEIGHTS_SELECTOR = "0x17576f02"; // pointsWeights() on FlipVault V4
  const FLIP_MIXED_SELECTOR = "0xd3c72d66"; // flipMixed(uint256) on FlipVault V5
  const FLIP_WEIGHTS_SELECTOR = "0xe6aa5a1c"; // getFlipWeights() on FlipVault V5
  const FLIP_MIXED_TOPIC = "0xa2f1b967bb311965176aff6735c894547aacf087c14f6157532989134f2137a3"; // FlipMixedResult(address,uint256,uint8,uint8,uint256)
  const vaultPtsCache = {};
  const vaultMixCache = {};
  /* FlipVault V5 weights: [lose, nftWin, 3pts, 6pts, 9pts, 12pts, 15pts] in % (null if not a V5 vault). */
  async function vaultMixedWeights(vault) {
    if (!vault) return null;
    if (Object.prototype.hasOwnProperty.call(vaultMixCache, vault)) return vaultMixCache[vault];
    try {
      const hex = await rpc(vault, FLIP_WEIGHTS_SELECTOR);
      const h = String(hex || "").replace(/^0x/, "");
      if (h.length < 64 * 7) { vaultMixCache[vault] = null; return null; }
      const w = [];
      for (let i = 0; i < 7; i++) w.push(Math.round(Number(BigInt("0x" + h.slice(i * 64, (i + 1) * 64)) / 100n)));
      const total = w.reduce((a, b) => a + b, 0);
      vaultMixCache[vault] = (total === 100 && w[0] > 0) ? w : null;
      return vaultMixCache[vault];
    } catch (e) { delete vaultMixCache[vault]; return null; }
  }
  function mixedOddsText(w) {
    return "Odds: " + w[0] + "% lose · " + w[1] + "% NFT win · " + w[2] + "% +3 pts · " + w[3] + "% +6 pts · " + w[4] + "% +9 pts · " + w[5] + "% +12 pts · " + w[6] + "% +15 pts";
  }
  function parseFlipMixedLog(receipt) {
    const logs = (receipt && receipt.logs) || [];
    for (const lg of logs) {
      if (!lg.topics || !lg.topics[0] || String(lg.topics[0]).toLowerCase() !== FLIP_MIXED_TOPIC) continue;
      const data = String(lg.data || "").replace(/^0x/, "");
      if (data.length < 192) continue;
      const outcome = Number(BigInt("0x" + data.slice(0, 64)));
      const points = Number(BigInt("0x" + data.slice(64, 128)));
      const payoutId = BigInt("0x" + data.slice(128, 192)).toString();
      const player = "0x" + String(lg.topics[1] || "").slice(26).toLowerCase();
      const tokenId = BigInt(lg.topics[2] || "0x0").toString();
      return { outcome, points, payoutId, player, tokenId };
    }
    return null;
  }
  async function vaultPointsWeights(vault) {
    if (!vault) return null;
    if (Object.prototype.hasOwnProperty.call(vaultPtsCache, vault)) return vaultPtsCache[vault];
    try {
      const hex = await rpc(vault, PTS_WEIGHTS_SELECTOR);
      const h = String(hex || "").replace(/^0x/, "");
      if (h.length < 64 * 6) { vaultPtsCache[vault] = null; return null; }
      const w = [];
      for (let i = 0; i < 6; i++) w.push(Math.round(Number(BigInt("0x" + h.slice(i * 64, (i + 1) * 64)) / 100n)));
      vaultPtsCache[vault] = w;
      return w;
    } catch (e) { delete vaultPtsCache[vault]; return null; }
  }
  function parseFlipPointsLog(receipt) {
    const logs = (receipt && receipt.logs) || [];
    for (const lg of logs) {
      if (!lg.topics || !lg.topics[0] || String(lg.topics[0]).toLowerCase() !== FLIP_POINTS_TOPIC) continue;
      const data = String(lg.data || "").replace(/^0x/, "");
      if (data.length < 128) continue;
      const points = Number(BigInt("0x" + data.slice(0, 64)));
      const lost = BigInt("0x" + data.slice(64, 128)) !== 0n;
      const player = "0x" + String(lg.topics[1] || "").slice(26).toLowerCase();
      const tokenId = BigInt(lg.topics[2] || "0x0").toString();
      return { points, lost, player, tokenId };
    }
    return null;
  }
  function flipOddsText(w) {
    return "Points odds: " + w[0] + "% lose · " + w[1] + "% +3 pts · " + w[2] + "% +6 pts · " + w[3] + "% +9 pts · " + w[4] + "% +12 pts · " + w[5] + "% +15 pts";
  }
  let _oddsSeq = 0;
  async function paintFlipOdds() {
    const el = $("#flPtsOdds");
    if (!el) return;
    const seq = ++_oddsSeq;
    const fcol = activeFlipCollection();
    if (!fcol.ptsEnabled) {
      el.innerHTML = "<b>Points flips are off</b> for " + esc(fcol.name) + " — classic flip: " + (fcol.winPct || 5) + "% NFT win · " + (100 - (fcol.winPct || 5)) + "% lose.";
      return;
    }
    if (fcol.vault) {
      const mw = await vaultMixedWeights(fcol.vault);
      if (seq !== _oddsSeq) return;
      if (mw) {
        el.innerHTML = "<b>" + esc(fcol.name) + " NFT flip:</b> " + esc(mixedOddsText(mw)) + " · on-chain (FlipVault V5). NFT win pays from the vault; on a points win your NFT stays in your wallet.";
        return;
      }
    }
    let w = null;
    if (fcol.vault) w = await vaultPointsWeights(fcol.vault);
    if (seq !== _oddsSeq) return;
    if (w && flipPtsPctsValid(w)) {
      el.innerHTML = "<b>" + esc(fcol.name) + " NFT flip:</b> " + esc(flipOddsText(w)) + " · on-chain (FlipVault V4). On a points win your NFT stays in your wallet.";
    } else {
      el.innerHTML = "<b>Points flips need FlipVault V4</b> — this " + esc(fcol.name) + " vault is the classic vault (" + (fcol.winPct || 5) + "% NFT win · " + (100 - (fcol.winPct || 5)) + "% lose). Deploy FlipVault V4 to enable points outcomes.";
    }
  }
  function parseFlipLog(receipt) {
    const logs = (receipt && receipt.logs) || [];
    for (const lg of logs) {
      if (!lg.topics || !lg.topics[0] || String(lg.topics[0]).toLowerCase() !== FLIP_TOPIC) continue;
      const won = BigInt("0x" + String(lg.data).replace(/^0x/, "").slice(0, 64)) !== 0n;
      const payoutId = BigInt("0x" + String(lg.data).replace(/^0x/, "").slice(64, 128)).toString();
      const player = "0x" + String(lg.topics[1] || "").slice(26).toLowerCase();
      const tokenId = BigInt(lg.topics[2] || "0x0").toString();
      return { won, payoutId, player, tokenId };
    }
    return null;
  }

  function setMsg(node, text, kind) {
    if (!node) return;
    node.textContent = text || "";
    node.className = "msg" + (text ? " show " + (kind || "err") : "");
  }

  function available() { return Math.max(0, Math.floor(earnedPoints + netPoints - spentPoints)); }

  function paintWallet() {
    if (account) {
      F.connectBtn.textContent = shortAddr(account);
      F.connectBtn.disabled = false;
      F.pill.hidden = false;
      F.pill.textContent = shortAddr(account);
      F.pill.title = account;
      F.head.textContent = shortAddr(account);
    } else {
      F.connectBtn.textContent = "Connect wallet";
      F.connectBtn.disabled = false;
      F.pill.hidden = true;
      F.head.textContent = "Not connected";
    }
    if (typeof renderFlipOwned === "function") renderFlipOwned(); else updateButtons();
  }

  function updateButtons() {
    const v = vaultAddr();
    const t = treasuryAddr();
    const fcol = activeFlipCollection();
    const winPct = fcol.winPct || 5;
    F.treasuryHint.textContent = v
      ? fcol.name + " flip vault: " + v + " — " + winPct + "% chance to win: the vault sends you a " + fcol.name + " NFT automatically in the same transaction."
      : (t && fcol.id === "belief"
        ? "Treasury wallet: " + t + " — if you lose, your NFT is sent straight there. If you win (" + winPct + "%), the treasury sends you a BELIEF NFT."
        : "Flip vault is not set yet — " + fcol.name + " flips are disabled until the owner sets it in Admin → Settings.");
    F.pointsBtn.disabled = !(account && !busy && available() > 0);
    F.nftBtn.disabled = !(account && !busy && !!(v || t) && !!flipPickId);
    paintFlipOdds();
  }

  function renderFlipOwned() {
    const list = F.ownedList, cnt = F.ownedCount;
    if (!list) return;
    if (!account) {
      list.innerHTML = '<span class="token-empty">Connect a wallet to see the ' + activeFlipCollection().name + ' NFTs you hold.</span>';
      if (cnt) cnt.textContent = "";
      updateButtons();
      return;
    }
    if (!flipOwnedIds.length) {
      list.innerHTML = '<span class="token-empty">This wallet holds no ' + activeFlipCollection().name + ' NFTs to flip.</span>';
      if (cnt) cnt.textContent = "";
      updateButtons();
      return;
    }
    list.innerHTML = flipOwnedIds.map((id) =>
      '<button type="button" class="token-pill token-pick' + (String(flipPickId) === String(id) ? " sel" : "") + '" data-flip-pick="' + esc(id) + '"><i></i>#' + esc(id) + '</button>'
    ).join("");
    $$("[data-flip-pick]", list).forEach((b) => {
      b.addEventListener("click", () => {
        flipPickId = String(b.dataset.flipPick);
        setMsg(F.nftMsg, "");
        renderFlipOwned();
      });
    });
    if (cnt) cnt.textContent = account ? (flipOwnedIds.length + " " + activeFlipCollection().name + " held" + (flipPickId ? " · selected #" + flipPickId : " · tap one to select")) : "";
    updateButtons();
  }

  async function loadFlipOwned() {
    if (!account) { flipOwnedIds = []; flipPickId = ""; renderFlipOwned(); return; }
    const fcol = activeFlipCollection();
    if (F.ownedList) F.ownedList.innerHTML = '<span class="token-empty">Reading the ' + fcol.name + ' contract for the NFTs you hold…</span>';
    try {
      flipOwnedIds = await fetchOwnedTokenIds(account, fcol.contract);
    } catch (e) {
      flipOwnedIds = [];
      if (F.ownedList) F.ownedList.innerHTML = '<span class="token-empty">Couldn’t read your ' + fcol.name + ' NFTs right now — the public RPC may be busy. Reconnect or switch tabs to retry.</span>';
      updateButtons();
      return;
    }
    if (!flipOwnedIds.includes(String(flipPickId))) flipPickId = "";
    renderFlipOwned();
  }

  function paintStats() {
    F.earned.textContent = account ? String(earnedPoints) : "—";
    F.net.textContent = account ? (netPoints >= 0 ? "+" : "") + String(netPoints) : "—";
    F.available.textContent = account ? String(available()) : "—";
    updateButtons();
  }

  function paintHistory() {
    if (!account) {
      F.history.innerHTML = '<span class="token-empty">Connect a wallet to see your flip history.</span>';
      return;
    }
    if (!flips.length) {
      F.history.innerHTML = '<span class="token-empty">No flips yet.</span>';
      return;
    }
    F.history.innerHTML = flips.slice(0, 20).map((f) => {
      const isPtsWin = f.mode === "nft" && f.result === "points";
      const win = f.result === "win" || isPtsWin;
      const label = isPtsWin
        ? "Won +" + f.amount + " points — NFT returned to your wallet"
        : f.mode === "nft"
          ? (win ? "Won — treasury owes you 1 BELIEF NFT (payout pending)" : "Lost — BELIEF #" + f.amount + " went to the treasury")
          : (win ? "Won +" + f.amount + " points" : "Lost " + f.amount + " points");
      const d = new Date(f.timestamp);
      const when = isNaN(d) ? "" : d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
      return '<div class="flip-row"><span>' + esc(f.mode === "nft" ? (f.result === "points" ? "Points flip" : "NFT #" + f.amount) : "Points") + '<small>' + esc(when) + (f.status && f.mode === "nft" ? " · " + esc(String(f.status).replace("_", " ")) : "") + '</small></span><b class="' + (win ? "win" : "lose") + '">' + esc(label) + '</b></div>';
    }).join("");
  }

  async function rpc(to, data, timeoutMs) {
    return ethCallRpc(to, data, { timeout: timeoutMs || 6000 });
  }

  async function ensureChain() {
    if (!beliefEth()) throw new Error("No browser wallet detected.");
    const cur = await beliefEth().request({ method: "eth_chainId" });
    if (String(cur).toLowerCase() === CONFIG.chainIdHex.toLowerCase()) return;
    try {
      await beliefEth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] });
    } catch (err) {
      const code = err && (err.code || (err.data && err.data.originalError && err.data.originalError.code));
      if (code === 4902 || code === -32603) {
        await beliefEth().request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: CONFIG.chainIdHex, chainName: CONFIG.chainName,
            nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
            rpcUrls: [CONFIG.rpcUrl], blockExplorerUrls: [CONFIG.explorer]
          }]
        });
      } else { throw err; }
    }
  }

  async function waitReceipt(hash) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, i < 4 ? 700 : 1500));
      try {
        let j = null;
        try { j = { result: await beliefRpc("eth_getTransactionReceipt", [hash], { timeout: 4000 }) }; } catch (e) {}
        if (j && j.result) {
          if (j.result.status === "0x0") throw new Error("Transaction reverted on-chain.");
          return j.result;
        }
      } catch (err) {
        if (err && /reverted/.test(err.message)) throw err;
      }
    }
    throw new Error("Transaction is taking a while to confirm — check your wallet / explorer.");
  }

  let flipDataSeq = 0;
  let walletLoadPromise = null;
  let walletLoadedAt = 0;
  let walletLoadedFor = "";
  async function loadWalletData() {
    if (!account) {
      earnedPoints = 0; netPoints = 0; spentPoints = 0; flips = [];
      paintStats(); paintHistory();
      renderFlipOwned();
      return;
    }
    if (walletLoadPromise) return walletLoadPromise;
    const mySeq = ++flipDataSeq;
    const acct = account;
    const p = (async function () {
      F.earned.textContent = "…";
      try {
        const pts = await computeStakingPoints(acct);
        if (mySeq !== flipDataSeq) return;
        earnedPoints = pts.points || 0;
      } catch (e) { if (mySeq === flipDataSeq) earnedPoints = 0; }
      try {
        const sp = await getSpentPoints(acct);
        if (mySeq !== flipDataSeq) return;
        spentPoints = sp;
      } catch (e) { if (mySeq === flipDataSeq) spentPoints = localSpentPoints(acct); }
      if (CONFIG.endpoint) {
        try {
          const r = await jsonp({ action: "getFlips", wallet: acct });
          if (mySeq !== flipDataSeq) return;
          if (r && r.ok) { flips = r.flips || []; netPoints = Number(r.netPoints) || 0; }
        } catch (e) { if (mySeq === flipDataSeq) setMsg(F.walletWarn, "Couldn’t load your flip history — check your connection.", "warn"); }
      } else {
        if (mySeq !== flipDataSeq) return;
        flips = []; netPoints = 0;
      }
      if (mySeq !== flipDataSeq) return;
      walletLoadedAt = Date.now();
      walletLoadedFor = acct;
      paintStats();
      paintHistory();
      await loadFlipOwned();
    })();
    walletLoadPromise = p;
    try { await p; } finally { if (walletLoadPromise === p) walletLoadPromise = null; }
  }

  // A claim/raffle spend changes the available balance — reload the flip stats.
  window.addEventListener("belief:points-changed", function (ev) {
    try {
      const w = (ev && ev.detail && ev.detail.wallet) || "";
      if (account && (!w || String(account).toLowerCase() === String(w).toLowerCase())) loadWalletData();
    } catch (e) {}
  });

  async function connect() {
    setMsg(F.walletMsg, "");
    setMsg(F.walletWarn, "");
    try {
      const acct = await window.BeliefWallet.connectInjected();
      if (!acct) throw new Error("No account returned.");
      account = acct;
      try { await ensureChain(); } catch (e) { setMsg(F.walletWarn, "Wallet is on a different network. Switch to Robinhood Chain.", "warn"); }
      paintWallet();
      await loadWalletData();
    } catch (err) {
      setMsg(F.walletMsg, (err && err.message) ? err.message : "Wallet connection was cancelled.");
    }
  }

  async function switchChain() {
    setMsg(F.walletMsg, "");
    try { await ensureChain(); setMsg(F.walletWarn, "Connected to Robinhood Chain.", "warn"); }
    catch (err) { setMsg(F.walletMsg, (err && err.message) ? err.message : "Couldn’t switch network."); }
  }

  F.coinWrap = $("#flCoinWrap");
  F.nftCoinWrap = $("#flNftCoinWrap");
  F.nftCoin = $("#flNftCoin");
  F.nftResult = $("#flNftResult");
  F.nftResultSub = $("#flNftResultSub");
  function paintSidePick() {
    $$("[data-side-group]").forEach((grp) => {
      const mode = grp.dataset.sideGroup === "nft" ? "nft" : "points";
      $$(".side-btn", grp).forEach((b) => b.classList.toggle("sel", b.dataset.side === picked[mode]));
    });
  }
  $$("[data-side-group]").forEach((grp) => {
    const mode = grp.dataset.sideGroup === "nft" ? "nft" : "points";
    grp.addEventListener("click", (e) => {
      const b = e.target.closest("[data-side]");
      if (!b) return;
      picked[mode] = b.dataset.side === "tails" ? "tails" : "heads";
      paintSidePick();
      // Preview the called side on this block's coin when idle.
      const c = coinOf(mode);
      if (!c.classList.contains("spin")) setCoin(null, undefined, mode);
    });
  });
  paintSidePick();

  function coinOf(mode) { return mode === "nft" ? F.nftCoin : F.coin; }
  function coinWrapOf(mode) { return mode === "nft" ? F.nftCoinWrap : F.coinWrap; }

  // state: "spin" (flipping while the transaction/server runs) or "win"/"lose" (landed) or null (idle, show the called side)
  function setCoin(state, side, mode) {
    const m = mode === "nft" ? "nft" : "points";
    const coin = coinOf(m), wrap = coinWrapOf(m);
    coin.classList.remove("spin");
    if (coin._spinTimer) { clearTimeout(coin._spinTimer); coin._spinTimer = null; }
    wrap.classList.remove("win", "lose");
    if (state === "spin") {
      coin.classList.add("spin");
      // safety watchdog: the coin can never roll forever
      coin._spinTimer = setTimeout(function () {
        if (coin.classList.contains("spin")) {
          coin.classList.remove("spin");
          if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Still confirming…", message: "This transaction is taking longer than usual. Check your wallet or the explorer — your flip history will update once it confirms.", sound: "error" });
        }
      }, 75000);
      return;
    }
    if (state === "win" || state === "lose") {
      wrap.classList.add(state);
      const land = side === "tails" ? "tails" : "heads";
      // land on the called side when winning, on the other side when losing
      coin.style.transform = "rotateY(" + (land === "tails" ? 180 : 0) + "deg)";
      return;
    }
    // idle: show the side called for this flip type
    coin.style.transform = "rotateY(" + (picked[m] === "tails" ? 180 : 0) + "deg)";
  }
  const MIN_SPIN_MS = 2600; // minimum time the coin keeps rolling before the result is shown
  function spinStart() { return performance.now(); }
  async function finishSpin(startedAt) {
    const elapsed = performance.now() - startedAt;
    if (elapsed < MIN_SPIN_MS) await new Promise((r) => setTimeout(r, MIN_SPIN_MS - elapsed));
  }

  function landSide(won, mode) {
    const m = mode === "nft" ? "nft" : "points";
    if (won) return picked[m];
    return picked[m] === "heads" ? "tails" : "heads";
  }

  async function flipPoints() {
    setMsg(F.pointsMsg, "");
    if (busy) { setMsg(F.pointsMsg, "Hold on — your previous flip is still finishing…"); return; }
    if (!account) { setMsg(F.pointsMsg, "Connect your wallet first."); return; }
    if (!CONFIG.endpoint) { setMsg(F.pointsMsg, "Flips need the claim server — this page has no endpoint configured."); return; }
    const amt = Math.floor(Number(F.amount.value));
    if (!amt || amt <= 0) { setMsg(F.pointsMsg, "Enter how many points you want to flip."); return; }
    if (amt > available()) { setMsg(F.pointsMsg, "You only have " + available() + " points available to flip."); return; }
    busy = true;
    updateButtons();
    setMsg(F.pointsMsg, "Flipping…", "ok");
    const spinT0 = spinStart();
    let needWalletRefresh = false;
    setCoin("spin", undefined, "points");
    F.result.className = "flip-result";
    F.result.textContent = "Flipping…";
    F.resultSub.textContent = "You called " + picked.points + " — points flip: 30% win · 70% lose.";
    try {
      const r = await jsonp({ action: "flipPoints", wallet: account, amount: amt, earned: earnedPoints });
      if (!r || !r.ok) throw new Error((r && r.error) ? r.error : "Flip failed.");
      await finishSpin(spinT0);
      netPoints = Number(r.netPoints) || 0;
      earnedPoints = Math.max(0, (Number(r.available) || 0) - netPoints);
      if (r.result === "win") {
        setCoin("win", landSide(true, "points"), "points");
        F.result.className = "flip-result win";
        F.result.textContent = "You called " + picked.points + " — it landed " + landSide(true, "points") + ". You won +" + amt + " points!";
        F.resultSub.textContent = "Your wager doubled. Flip balance: " + (netPoints >= 0 ? "+" : "") + netPoints + " points.";
        if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "You won!", message: "You called " + picked.points + " — it landed " + landSide(true, "points") + ". You won +" + amt + " points! Flip balance: " + (netPoints >= 0 ? "+" : "") + netPoints + " points.", sound: "win" });
      } else {
        setCoin("lose", landSide(false, "points"), "points");
        F.result.className = "flip-result lose";
        F.result.textContent = "You called " + picked.points + " — it landed " + landSide(false, "points") + ". You lost " + amt + " points";
        F.resultSub.textContent = "The wager went to the treasury. Better luck next flip.";
        if (window.BeliefPopup) BeliefPopup.show({ type: "lose", title: "You lost", message: "You called " + picked.points + " — it landed " + landSide(false, "points") + ". You lost " + amt + " points. Better luck next flip.", sound: "lose" });
      }
      F.amount.value = "";
      setMsg(F.pointsMsg, "");
      needWalletRefresh = true;
      flipDataSeq++;
      paintStats();
    } catch (err) {
      setCoin(null, undefined, "points");
      F.result.className = "flip-result";
      F.result.textContent = "Flip didn’t go through.";
      F.resultSub.textContent = "";
      setMsg(F.pointsMsg, (err && err.message) ? err.message : "Flip failed — try again.");
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Flip didn’t go through", message: (err && err.message) ? err.message : "Flip failed — try again.", sound: "error" });
    } finally {
      if (F.coin && F.coin.classList.contains("spin")) setCoin(null, undefined, "points");
      busy = false;
      updateButtons();
      if (needWalletRefresh) {
        needWalletRefresh = false;
        // Refresh history/owned NFTs in the background — never hold the next spin hostage.
        walletLoadPromise = null;
        setTimeout(function () { if (account) loadWalletData().catch(function () {}); }, 0);
      }
    }
  }

  async function flipNft() {
    setMsg(F.nftMsg, "");
    if (busy) { setMsg(F.nftMsg, "Hold on — your previous flip is still finishing…"); return; }
    if (!account) { setMsg(F.nftMsg, "Connect your wallet first."); return; }
    const fcol = activeFlipCollection();
    const nftContract = fcol.contract;
    const winPct = fcol.winPct || 5;
    const losePct = Math.max(0, 100 - winPct);
    const v = vaultAddr();
    const t = fcol.id === "belief" ? treasuryAddr() : "";
    if (!v && !t) { setMsg(F.nftMsg, "The flip vault isn’t set yet — NFT flips are disabled."); return; }
    const rawId = String(flipPickId || "").trim();
    if (!/^\d+$/.test(rawId) || Number(rawId) <= 0) { setMsg(F.nftMsg, "Tap one of the " + fcol.name + " NFTs above to pick the one you want to flip."); return; }
    if (!beliefEth()) { setMsg(F.nftMsg, "No browser wallet detected."); return; }
    busy = true;
    let needWalletRefresh = false;
    updateButtons();
    try {
      setMsg(F.nftMsg, "Checking that you own " + fcol.name + " #" + rawId + "…", "ok");
      const ownerHex = await rpc(nftContract, "0x6352211e" + BigInt(rawId).toString(16).padStart(64, "0"));
      const owner = "0x" + ownerHex.replace(/^0x/, "").slice(24, 64).toLowerCase();
      if (owner !== account.toLowerCase()) {
        throw new Error("This wallet doesn’t hold " + fcol.name + " #" + rawId + " (or it is staked). Pick a token you hold.");
      }
      await ensureChain();

      const spinT0 = spinStart();
      setCoin("spin", undefined, "nft");
      F.nftResult.className = "flip-result";
      F.nftResult.textContent = "Flipping…";
      F.nftResultSub.textContent = "You called " + picked.nft + " — confirm the transaction in your wallet.";
      const mixW = (fcol.ptsEnabled && v) ? await vaultMixedWeights(v) : null;
      const ptsW = (fcol.ptsEnabled && v && !mixW) ? await vaultPointsWeights(v) : null;
      const ptsMode = !!(fcol.ptsEnabled && v && ptsW && flipPtsPctsValid(ptsW));
      if (fcol.ptsEnabled && v && !mixW && !ptsMode) {
        setMsg(F.nftMsg, "Points flips need FlipVault V4 — this vault is the classic vault. Using the classic NFT-win flip.", "warn");
      }
      if (mixW) {
        // FlipVault V5: one flip → lose, NFT win (from reserve) or points win.
        const wUse = mixW;
        await ensureVaultApproval(account, v, (t) => setMsg(F.nftMsg, t, "ok"), nftContract);
        setMsg(F.nftMsg, "Confirm in your wallet: flipping " + fcol.name + " #" + rawId + "…", "ok");
        const data = FLIP_MIXED_SELECTOR + BigInt(rawId).toString(16).padStart(64, "0");
        const txHash = await sendTxLowFee(account, v, data);
        setMsg(F.nftMsg, "Waiting for the flip to confirm on-chain…", "ok");
        const receipt = await waitReceipt(txHash);
        const parsed = parseFlipMixedLog(receipt);
        if (!parsed) throw new Error("The flip transaction confirmed but no result was found. Check the explorer for tx " + txHash + ".");
        F.nftResultSub.textContent = mixedOddsText(wUse) + ".";
        if (parsed.outcome === 0) {
          if (CONFIG.endpoint) { try { await jsonp({ action: "recordNftFlip", wallet: account, tokenId: rawId, txHash: txHash, treasury: v, result: "lose", payoutTokenId: "" }); } catch (e) { /* best effort */ } }
          await finishSpin(spinT0);
          setCoin("lose", landSide(false, "nft"), "nft");
          F.nftResult.className = "flip-result lose";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". You lost — " + fcol.name + " #" + rawId + " went to the treasury";
          F.nftResultSub.textContent = "Better luck next flip.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "lose", title: "You lost", message: "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". You lost — " + fcol.name + " #" + rawId + " went to the treasury. Better luck next flip.", sound: "lose" });
        } else if (parsed.outcome === 1) {
          if (CONFIG.endpoint) { try { await jsonp({ action: "recordNftFlip", wallet: account, tokenId: rawId, txHash: txHash, treasury: v, result: "win", payoutTokenId: parsed.payoutId || "" }); } catch (e) { /* best effort */ } }
          await finishSpin(spinT0);
          setCoin("win", landSide(true, "nft"), "nft");
          F.nftResult.className = "flip-result win";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won! " + fcol.name + " #" + parsed.payoutId + " was sent to your wallet";
          F.nftResultSub.textContent = "The vault paid out automatically in the same transaction. Check your wallet — it’s already yours.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "You won!", message: "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won! " + fcol.name + " #" + parsed.payoutId + " was sent to your wallet.", sound: "win" });
        } else {
          let recorded = true;
          if (CONFIG.endpoint) {
            try {
              const rr = await jsonp({ action: "recordNftFlip", wallet: account, tokenId: rawId, txHash: txHash, treasury: v, result: "points", points: parsed.points });
              if (!rr || !rr.ok) {
                recorded = false;
                setMsg(F.nftMsg, "Points flip confirmed on-chain, but the ledger couldn’t record it: " + ((rr && rr.error) || "unknown error") + " (tx " + txHash + ")", "warn");
              }
            } catch (e) {
              recorded = false;
              setMsg(F.nftMsg, "Points flip confirmed on-chain, but the ledger record failed. Tx: " + txHash, "warn");
            }
          }
          await finishSpin(spinT0);
          setCoin("win", landSide(true, "nft"), "nft");
          F.nftResult.className = "flip-result win";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won +" + parsed.points + " points! Your NFT #" + rawId + " stayed in your wallet.";
          F.nftResultSub.textContent = recorded
            ? "Points were added to your balance and can be used toward claiming spots. Your NFT never left your wallet."
            : "Your NFT never left your wallet. The points are confirmed on-chain — contact the site owner with tx " + txHash + " if they don’t show up.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "You won!", message: "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won +" + parsed.points + " points! Your " + fcol.name + " #" + rawId + " stayed in your wallet.", sound: "win" });
        }
      } else if (ptsMode) {
        const wUse = ptsW || fcol.ptsWeights;
        await ensureVaultApproval(account, v, (t) => setMsg(F.nftMsg, t, "ok"), nftContract);
        setMsg(F.nftMsg, "Confirm in your wallet: flipping " + fcol.name + " #" + rawId + " for points…", "ok");
        const data = FLIP_POINTS_SELECTOR + BigInt(rawId).toString(16).padStart(64, "0");
        const txHash = await sendTxLowFee(account, v, data);
        setMsg(F.nftMsg, "Waiting for the flip to confirm on-chain…", "ok");
        const receipt = await waitReceipt(txHash);
        const parsed = parseFlipPointsLog(receipt);
        if (!parsed) throw new Error("The flip transaction confirmed but no points result was found. Check the explorer for tx " + txHash + ".");
        F.nftResultSub.textContent = flipOddsText(wUse) + ".";
        await finishSpin(spinT0);
        if (parsed.lost) {
          setCoin("lose", landSide(false, "nft"), "nft");
          F.nftResult.className = "flip-result lose";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". No points — " + fcol.name + " #" + rawId + " went to the treasury";
          F.nftResultSub.textContent = "Better luck next flip.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "lose", title: "You lost", message: "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". No points — " + fcol.name + " #" + rawId + " went to the treasury. Better luck next flip.", sound: "lose" });
        } else {
          let recorded = true;
          if (CONFIG.endpoint) {
            try {
              const rr = await jsonp({ action: "recordNftFlip", wallet: account, tokenId: rawId, txHash: txHash, treasury: v, result: "points", points: parsed.points });
              if (!rr || !rr.ok) {
                recorded = false;
                setMsg(F.nftMsg, "Points flip confirmed on-chain, but the ledger couldn’t record it: " + ((rr && rr.error) || "unknown error") + " (tx " + txHash + ")", "warn");
              }
            } catch (e) {
              recorded = false;
              setMsg(F.nftMsg, "Points flip confirmed on-chain, but the ledger record failed. Tx: " + txHash, "warn");
            }
          }
          setCoin("win", landSide(true, "nft"), "nft");
          F.nftResult.className = "flip-result win";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won +" + parsed.points + " points! Your NFT #" + rawId + " was returned to your wallet.";
          F.nftResultSub.textContent = recorded
            ? "Points were added to your balance and can be used toward claiming spots. Your NFT never left your wallet."
            : "Your NFT never left your wallet. The points are confirmed on-chain — contact the site owner with tx " + txHash + " if they don’t show up.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "You won!", message: "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won +" + parsed.points + " points! Your " + fcol.name + " #" + rawId + " was returned to your wallet.", sound: "win" });
        }
      } else if (v) {
        await ensureVaultApproval(account, v, (t) => setMsg(F.nftMsg, t, "ok"), nftContract);
        setMsg(F.nftMsg, "Confirm in your wallet: flipping " + fcol.name + " #" + rawId + "…", "ok");
        const data = FLIP_SELECTOR + BigInt(rawId).toString(16).padStart(64, "0");
        const txHash = await sendTxLowFee(account, v, data);
        setMsg(F.nftMsg, "Waiting for the flip to confirm on-chain…", "ok");
        const receipt = await waitReceipt(txHash);
        const parsed = parseFlipLog(receipt);
        if (!parsed) throw new Error("The flip transaction confirmed but no result was found. Check the explorer for tx " + txHash + ".");
        F.nftResultSub.textContent = fcol.name + " flip: " + winPct + "% win · " + losePct + "% lose.";
        if (CONFIG.endpoint) {
          try {
            await jsonp({ action: "recordNftFlip", wallet: account, tokenId: rawId, txHash: txHash, treasury: v, result: parsed.won ? "win" : "lose", payoutTokenId: parsed.payoutId || "" });
          } catch (e) { /* ledger record is best effort */ }
        }
        await finishSpin(spinT0);
        if (parsed.won) {
          setCoin("win", landSide(true, "nft"), "nft");
          F.nftResult.className = "flip-result win";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won! " + fcol.name + " #" + parsed.payoutId + " was sent to your wallet";
          F.nftResultSub.textContent = "The vault paid out automatically in the same transaction. Check your wallet — it’s already yours.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "You won!", message: "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won! " + fcol.name + " #" + parsed.payoutId + " was sent to your wallet.", sound: "win" });
        } else {
          setCoin("lose", landSide(false, "nft"), "nft");
          F.nftResult.className = "flip-result lose";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". You lost — " + fcol.name + " #" + rawId + " went to the treasury";
          F.nftResultSub.textContent = "Better luck next flip.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "lose", title: "You lost", message: "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". You lost — " + fcol.name + " #" + rawId + " went to the treasury. Better luck next flip.", sound: "lose" });
        }
      } else {
        // Treasury-wallet flip: the NFT is sent to the treasury wallet, then the result is drawn (5% win / 95% lose).
        setMsg(F.nftMsg, "Confirm in your wallet: sending " + fcol.name + " #" + rawId + " to the treasury…", "ok");
        const data = "0x23b872dd" + account.toLowerCase().replace(/^0x/, "").padStart(64, "0") + t.toLowerCase().replace(/^0x/, "").padStart(64, "0") + BigInt(rawId).toString(16).padStart(64, "0");
        const txHash = await sendTxLowFee(account, nftContract, data);
        setMsg(F.nftMsg, "Waiting for the transfer to confirm…", "ok");
        await waitReceipt(txHash);
        F.nftResultSub.textContent = fcol.name + " flip: " + winPct + "% win · " + losePct + "% lose.";
        let res = null;
        if (CONFIG.endpoint) {
          res = await jsonp({ action: "recordNftFlip", wallet: account, tokenId: rawId, txHash: txHash, treasury: t });
        }
        if (!res || !res.ok) throw new Error((res && res.error) ? res.error : "Couldn’t record the flip — contact the site owner with tx " + txHash + ".");
        await finishSpin(spinT0);
        if (res.result === "win") {
          setCoin("win", landSide(true, "nft"), "nft");
          F.nftResult.className = "flip-result win";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won! The treasury owes you 1 BELIEF NFT";
          F.nftResultSub.textContent = "Payout is pending — the team will send you a BELIEF NFT from the treasury.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "You won!", message: "You called " + picked.nft + " — it landed " + landSide(true, "nft") + ". You won! The treasury owes you 1 BELIEF NFT — the team will send it shortly.", sound: "win" });
        } else {
          setCoin("lose", landSide(false, "nft"), "nft");
          F.nftResult.className = "flip-result lose";
          F.nftResult.textContent = "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". You lost — " + fcol.name + " #" + rawId + " went to the treasury";
          F.nftResultSub.textContent = "Better luck next flip.";
          if (window.BeliefPopup) BeliefPopup.show({ type: "lose", title: "You lost", message: "You called " + picked.nft + " — it landed " + landSide(false, "nft") + ". You lost — " + fcol.name + " #" + rawId + " went to the treasury. Better luck next flip.", sound: "lose" });
        }
      }
      flipPickId = "";
      setMsg(F.nftMsg, "");
      needWalletRefresh = true;
    } catch (err) {
      const msg = (err && err.message) ? err.message : "NFT flip failed.";
      if (F.coin.classList.contains("spin")) setCoin(null, undefined, "points");
      if (F.nftCoin && F.nftCoin.classList.contains("spin")) setCoin(null, undefined, "nft");
      setMsg(F.nftMsg, /user rejected|denied/i.test(msg) ? "Transaction cancelled in wallet." : msg);
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Flip didn’t go through", message: /user rejected|denied/i.test(msg) ? "Transaction cancelled in wallet." : msg, sound: "error" });
    } finally {
      if (F.nftCoin && F.nftCoin.classList.contains("spin")) setCoin(null, undefined, "nft");
      if (F.coin && F.coin.classList.contains("spin")) setCoin(null, undefined, "points");
      busy = false;
      updateButtons();
      if (needWalletRefresh) {
        needWalletRefresh = false;
        flipDataSeq++;
        walletLoadPromise = null;
        // Refresh balances/history in the background so the next spin is never blocked.
        setTimeout(function () { if (account) loadWalletData().catch(function () {}); }, 0);
      }
    }
  }

  F.connectBtn.addEventListener("click", connect);
  F.switchBtn.addEventListener("click", switchChain);
  F.pointsBtn.addEventListener("click", flipPoints);
  F.nftBtn.addEventListener("click", flipNft);
  F.amount.addEventListener("input", () => setMsg(F.pointsMsg, ""));
  F.ownedList = $("#flOwnedList");
  F.ownedCount = $("#flOwnedCount");
  F.quick.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fq]");
    if (!b) return;
    const pct = Number(b.dataset.fq) || 0;
    const amt = pct === 100 ? available() : Math.floor(available() * pct / 100);
    F.amount.value = amt > 0 ? String(amt) : "";
    setMsg(F.pointsMsg, "");
  });

  if (window.BeliefWallet) {
    window.BeliefWallet.onAccount((accts) => {
      account = accts && accts[0] ? accts[0] : null;
      paintWallet();
      loadWalletData();
    });
    window.BeliefWallet.on("chainChanged", () => updateButtons());
  }

  window.__flipOnShow = async function () {
    try { await loadSettings(); } catch (e) { /* use cached/default settings */ }
    renderFlipCollections();
    const fcol0 = activeFlipCollection();
    const h0 = $("#flNftHeading");
    if (h0) h0.textContent = "Wager a " + fcol0.name + " NFT.";
    applyFlipCoinLogo();
    if (typeof currentSettings !== "undefined" && currentSettings) { /* settings loaded by claim view init */ }
    if (!account && window.BeliefWallet && window.BeliefWallet.getAccount()) {
      account = window.BeliefWallet.getAccount();
    }
    if (!account && beliefEth() && beliefEth().request) {
      try {
        const accts = await beliefEth().request({ method: "eth_accounts" });
        if (accts && accts[0]) { account = accts[0]; }
      } catch (e) { /* ignore */ }
    }
    paintWallet();
    // Don't re-run the heavy RPC/backend wallet refresh before every spin; only
    // when the account changed or the data is stale (older than 15s).
    if (!account || account !== walletLoadedFor || !walletLoadedAt || (Date.now() - walletLoadedAt) > 15000) {
      try { await loadWalletData(); } catch (e) {}
    }
    paintFlipOdds();
  };

  paintWallet();
  paintStats();
  paintHistory();
  setCoin(null, undefined, "points");
  setCoin(null, undefined, "nft");
})();

/* ==========================================================
   SWAP view
   ========================================================== */
(function swapInit() {
  const S = {
    connectBtn: $("#swConnectBtn"),
    switchBtn: $("#swSwitchBtn"),
    pill: $("#swWalletPill"),
    head: $("#swWalletHead"),
    walletMsg: $("#swWalletMsg"),
    walletWarn: $("#swWalletWarn"),
    giveHint: $("#swGiveHint"),
    wantHint: $("#swWantHint"),
    ownedList: $("#swOwnedList"),
    wantList: $("#swWantList"),
    vaultGrid: $("#swVaultGrid"),
    swapBtn: $("#swSwapBtn"),
    summary: $("#swSummary"),
    msg: $("#swMsg"),
    history: $("#swHistory")
  };
  if (!S.connectBtn) return;

  const IPFS_GATEWAYS = ["https://ipfs.filebase.io/ipfs/", "https://ipfs.io/ipfs/", "https://dweb.link/ipfs/", "https://w3s.link/ipfs/", "https://gateway.pinata.cloud/ipfs/"];
  let account = (window.BeliefWallet && window.BeliefWallet.getAccount()) || null;
  let ownedIds = [];
  let giveIds = [];   // selected token ids to give (several for an upgrade)
  let wantIds = [];   // selected vault token ids to receive (several allowed, e.g. 3 Commons for 1 Uncommon)
  let vaultIds = [];
  let vaultHeldUnregistered = 0;
  let vaultMeta = {}; // id -> { image, name, tier, traits, loaded }
  let vaultSupportsMany = false; // vault has swapMany() — upgrades settle in one transaction
  let vaultSupportsExact = false; // vault has swapExact() — any multi-in / multi-out swap in one transaction
  let vaultSupportsSwap = false;
  let busy = false;
  let swaps = [];
  let activeCollectionId = "belief";

  function collectionsList() {
    const list = [{
      id: "belief",
      name: "BELIEF",
      contract: CONFIG.contract,
      vault: vaultAddr(),
      tierTrait: "Rarity",
      upgradeRate: upgradeRateBase(),
      logo: ""
    }];
    const cs = (typeof currentSettings !== "undefined" && currentSettings && Array.isArray(currentSettings.swapCollections)) ? currentSettings.swapCollections : [];
    cs.forEach((c) => {
      if (!c || c.enabled === false || !EVM.test(String(c.nftContract || ""))) return;
      list.push({
        id: String(c.id || c.name),
        name: String(c.name || "Collection"),
        contract: String(c.nftContract),
        vault: EVM.test(String(c.vaultContract || "")) ? String(c.vaultContract) : "",
        tierTrait: String(c.tierTrait || "Rarity"),
        upgradeRate: Math.max(1, Math.floor(Number(c.upgradeRate) || 3)),
        logo: String(c.logo || "").trim()
      });
    });
    return list;
  }
  function currentCollection() {
    const list = collectionsList();
    return list.find((c) => c.id === activeCollectionId) || list[0];
  }
  function renderCollections() {
    const wrap = $("#swCollections");
    if (!wrap) return;
    const list = collectionsList();
    if (list.length <= 1) { wrap.innerHTML = ""; return; }
    wrap.innerHTML = list.map((c) => '<button type="button" class="sw-col-btn' + (c.id === activeCollectionId ? " sel" : "") + '" data-sw-col="' + esc(c.id) + '">' + (c.logo ? '<img src="' + esc(c.logo) + '" alt="" style="width:18px;height:18px;border-radius:50%;object-fit:cover;margin-right:7px;vertical-align:-4px">' : "") + esc(c.name) + '</button>').join("");
    $$("[data-sw-col]", wrap).forEach((b) => {
      b.addEventListener("click", async () => {
        if (b.dataset.swCol === activeCollectionId) return;
        activeCollectionId = b.dataset.swCol;
        ownedIds = []; giveIds = []; wantIds = []; vaultIds = []; vaultMeta = {}; swaps = [];
        setMsg(S.msg, ""); setMsg(S.walletMsg, "");
        renderCollections();
        paintWallet();
        await Promise.all([loadOwned(), loadVault(), loadHistory()]);
      });
    });
  }

  const TIERS = ["Common", "Uncommon", "Rare", "Epic", "Legendary"];
  function tierIndexOf(name) {
    const n = String(name || "").toLowerCase();
    return TIERS.findIndex((t) => t.toLowerCase() === n);
  }
  function upgradeRateBase() {
    const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
    const r = Number((cs && cs.swapUpgrade) || CONFIG.swapUpgrade) || 3;
    return Math.max(1, Math.floor(r));
  }
  function upgradeRate() { return currentCollection().upgradeRate || upgradeRateBase(); }
  function tierValue(idx) { return Math.pow(upgradeRate(), idx); }
  function tierOfToken(id) {
    const m = vaultMeta[String(id)];
    return (m && m.loaded && m.tier) ? tierIndexOf(m.tier) : -1;
  }

  const treasuryAddr = () => {
    const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
    const t = (cs && cs.treasuryWallet) || CONFIG.treasuryWallet || "";
    return EVM.test(t) ? t : "";
  };
  const vaultAddr = () => {
    const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
    const v = (cs && cs.flipVault) || CONFIG.flipVault || "";
    return EVM.test(v) ? v : "";
  };
  const SWAP_SELECTOR = "0xd96073cf"; // swap(uint256,uint256)
  const SWAP_MANY_SELECTOR = "0xb9d0c2fb"; // swapMany(uint256[],uint256)
  const SWAP_EXACT_SELECTOR = "0x1bb631d1"; // swapExact(uint256[],uint256[])
  function encodeSwapExact(give, want) {
    // swapExact(uint256[] giveTokenIds, uint256[] wantTokenIds)
    const giveArr = _encUint(give.length) + give.map((x) => _encUint(x)).join("");
    const wantArr = _encUint(want.length) + want.map((x) => _encUint(x)).join("");
    const giveOffset = 64; // two head words
    const wantOffset = 64 + giveArr.length / 2;
    return SWAP_EXACT_SELECTOR + _encUint(giveOffset) + _encUint(wantOffset) + giveArr + wantArr;
  }
  function encodeSwapMany(ids, want) {
    // swapMany(uint256[] giveTokenIds, uint256 wantTokenId)
    const n = ids.length;
    const offset = 64; // head is 2 words (offset to array, want)
    const arr = _encUint(n) + ids.map((x) => _encUint(x)).join("");
    return SWAP_MANY_SELECTOR + _encUint(offset) + _encUint(want) + arr;
  }
  const SWAP_TOPIC = "0x"; // not needed — receipt status is enough

  function setMsg(node, text, kind) {
    if (!node) return;
    node.textContent = text || "";
    node.className = "msg" + (text ? " show " + (kind || "err") : "");
  }

  async function rpc(to, data, timeoutMs) {
    return ethCallRpc(to, data, { timeout: timeoutMs || 6000 });
  }

  async function ensureChain() {
    if (!beliefEth()) throw new Error("No browser wallet detected.");
    const cur = await beliefEth().request({ method: "eth_chainId" });
    if (String(cur).toLowerCase() === CONFIG.chainIdHex.toLowerCase()) return;
    try {
      await beliefEth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] });
    } catch (err) {
      const code = err && (err.code || (err.data && err.data.originalError && err.data.originalError.code));
      if (code === 4902 || code === -32603) {
        await beliefEth().request({
          method: "wallet_addEthereumChain",
          params: [{ chainId: CONFIG.chainIdHex, chainName: CONFIG.chainName, nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 }, rpcUrls: [CONFIG.rpcUrl], blockExplorerUrls: [CONFIG.explorer] }]
        });
      } else { throw err; }
    }
  }

  async function waitReceipt(hash) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, i < 4 ? 700 : 1500));
      try {
        let j = null;
        try { j = { result: await beliefRpc("eth_getTransactionReceipt", [hash], { timeout: 4000 }) }; } catch (e) {}
        if (j && j.result) {
          if (j.result.status === "0x0") throw new Error("Transaction reverted on-chain.");
          return j.result;
        }
      } catch (err) { if (err && /reverted/.test(err.message)) throw err; }
    }
    throw new Error("Transaction is taking a while to confirm — check your wallet / explorer.");
  }

  function paintWallet() {
    if (account) {
      S.connectBtn.textContent = shortAddr(account);
      S.connectBtn.disabled = false;
      S.pill.hidden = false;
      S.pill.textContent = shortAddr(account);
      S.pill.title = account;
      S.head.textContent = shortAddr(account);
    } else {
      S.connectBtn.textContent = "Connect wallet";
      S.connectBtn.disabled = false;
      S.pill.hidden = true;
      S.head.textContent = "Not connected";
    }
    updateButtons();
  }

  function tierCountsLabel(ids) {
    const counts = {};
    ids.forEach((id) => {
      const t = tierOfToken(id);
      if (t >= 0) counts[t] = (counts[t] || 0) + 1;
    });
    return Object.keys(counts).map((k) => counts[k] + " " + TIERS[k]).join(" + ");
  }
  function tierExample(idx) {
    if (idx <= 0) return TIERS[0];
    const r = upgradeRate();
    return "1 " + TIERS[idx] + " = " + r + " " + TIERS[idx - 1] + (idx > 1 ? " (or " + Math.pow(r, idx) + " " + TIERS[0] + ")" : "");
  }
  function swapEvaluation() {
    if (!account) return { ok: false, text: "Connect your wallet first." };
    if (!giveIds.length && !wantIds.length) return { ok: false, text: "Pick the NFT(s) you give and the vault NFT(s) you want." };
    if (!wantIds.length) return { ok: false, text: "You picked " + giveIds.length + " NFT" + (giveIds.length === 1 ? "" : "s") + " to give (" + tierCountsLabel(giveIds) + "), but nothing from the vault to receive. Pick the vault NFT you want in return." };
    if (!giveIds.length) return { ok: false, text: "You picked " + wantIds.length + " vault NFT" + (wantIds.length === 1 ? "" : "s") + " to receive (" + tierCountsLabel(wantIds) + "), but nothing from your wallet to give. Pick the NFT(s) from your wallet that match that value." };
    const missing = [];
    let giveVal = 0, wantVal = 0;
    for (const gid of giveIds) {
      if (wantIds.map(String).includes(String(gid))) return { ok: false, text: "Pick two different NFTs." };
      const gt = tierOfToken(gid);
      if (gt < 0) { missing.push(gid); continue; }
      giveVal += tierValue(gt);
    }
    for (const wid of wantIds) {
      const wt = tierOfToken(wid);
      if (wt < 0) { missing.push(wid); continue; }
      wantVal += tierValue(wt);
    }
    if (missing.length) return { ok: false, text: "Reading the tier of BELIEF #" + missing[0] + "…" };
    if (wantVal > giveVal) {
      let extra = "";
      const highestWant = Math.max.apply(null, wantIds.map((id) => tierOfToken(id)));
      if (highestWant > 0) extra = " To get " + tierCountsLabel(wantIds) + ", give the same value from your wallet — " + tierExample(highestWant) + ".";
      return { ok: false, text: "Your picks don’t tally. You give " + giveVal + " (" + tierCountsLabel(giveIds) + ") but you’re asking for " + wantVal + " (" + tierCountsLabel(wantIds) + "). Add " + (wantVal - giveVal) + " more value to your side or pick a lower-tier NFT from the vault." + extra };
    }
    const leave = giveVal - wantVal;
    const atomic = vaultSupportsExact || (wantIds.length === 1 && (vaultSupportsMany || (giveIds.length === 1 && vaultSupportsSwap)));
    return {
      ok: true, atomic: atomic,
      text: "Swap " + giveIds.map((x) => "#" + x).join(" + ") + " (" + tierCountsLabel(giveIds) + ") → " + wantIds.map((x) => "#" + x).join(" + ") + " (" + tierCountsLabel(wantIds) + ")" +
        (leave > 0 ? " · ⚠ " + leave + " value left behind is not refunded" : "") +
        (atomic ? " · one transaction on-chain" : " · request (vault upgrade needed for 1-tx)")
    };
  }

  const floatBar = document.getElementById("swFloat");
  const floatText = document.getElementById("swFloatText");
  const floatBtn = document.getElementById("swFloatBtn");
  // Keep the floating bar a direct child of <body> so no transformed/animated view ancestor
  // can become its containing block and make it stick to the page content instead of the viewport.
  if (floatBar && floatBar.parentNode !== document.body) {
    try { document.body.appendChild(floatBar); } catch (e) {}
  }
  function swapActionInView() {
    if (!S.swapBtn || !S.swapBtn.getBoundingClientRect) return false;
    const r = S.swapBtn.getBoundingClientRect();
    const vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
    return r.bottom > 0 && r.top < vh;
  }
  function updateFloatBar(ev) {
    if (!floatBar) return;
    ev = ev || swapEvaluation();
    const onSwapRoute = (typeof currentRoute === "undefined") || currentRoute === "swap";
    const hasSel = giveIds.length > 0 || wantIds.length > 0;
    // Show only while a selection exists, on the swap page, and the real Swap button is off-screen.
    const show = onSwapRoute && !!account && hasSel && !swapActionInView();
    floatBar.classList.toggle("on", show);
    floatBar.setAttribute("aria-hidden", show ? "false" : "true");
    if (floatText) floatText.textContent = ev.text || "";
    if (floatBtn) {
      floatBtn.disabled = !!busy;
      floatBtn.textContent = busy ? "Swapping…" : (ev.ok ? "Swap NFTs" : "Check selection");
    }
  }
  function updateButtons() {
    const ev = swapEvaluation();
    const hasSel = giveIds.length > 0 || wantIds.length > 0;
    S.swapBtn.disabled = !(account && !busy && hasSel);
    S.summary.textContent = ev.text || "";
    S.summary.style.color = (account && ev.ok) ? "var(--ok)" : "";
    updateFloatBar(ev);
  }

  function renderOwned() {
    if (!account) {
      S.ownedList.innerHTML = "";
      S.giveHint.textContent = "Connect a wallet to see the " + (currentCollection().name || "BELIEF") + " NFTs you hold.";
      updateButtons();
      return;
    }
    const colName = currentCollection().name || "BELIEF";
    S.giveHint.textContent = ownedIds.length
      ? ("You hold " + ownedIds.length + " " + colName + " NFT" + (ownedIds.length === 1 ? "" : "s") + " — tap the ones you want to give (same tier = 1; higher tier = several lower-tier NFTs).")
      : "This wallet holds no " + colName + " NFTs to swap.";
    S.ownedList.innerHTML = ownedIds.map((id) => {
      const m = vaultMeta[String(id)];
      const tier = m && m.loaded && m.tier ? m.tier : (m && m.loaded ? "—" : "…");
      const sel = giveIds.map(String).includes(String(id));
      return '<button type="button" class="token-pill token-pick' + (sel ? " sel" : "") + '" data-sw-give="' + esc(id) + '" title="' + esc(tier) + '"><i></i>#' + esc(id) + ' · ' + esc(tier) + '</button>';
    }).join("");
    $$("[data-sw-give]", S.ownedList).forEach((b) => {
      b.addEventListener("click", () => {
        const id = String(b.dataset.swGive);
        if (giveIds.map(String).includes(id)) giveIds = giveIds.filter((x) => String(x) !== id);
        else giveIds.push(id);
        setMsg(S.msg, "");
        renderOwned(); updateButtons();
      });
    });
    updateButtons();
  }

  function renderVault() {
    if (!vaultIds.length) {
      const _vaddr = currentCollection().vault || (currentCollection().id === "belief" ? vaultAddr() : "");
      S.vaultGrid.innerHTML = '<span class="token-empty">' + (!_vaddr ? "The vault is not set yet." : (vaultHeldUnregistered > 0 ? "The vault holds " + vaultHeldUnregistered + " NFT(s), but they are not registered in its reserve yet — the owner needs to rescue &amp; re-deposit them on the deploy page (/deploy) before swaps can use them." : "The vault has no NFTs to swap right now.")) + '</span>';
      S.wantHint.textContent = "Pick one or more of the NFTs held in the vault below.";
      S.wantList.innerHTML = "";
      const pv0 = $("#swPreview"); if (pv0) pv0.innerHTML = "";
      updateButtons();
      return;
    }
    S.vaultGrid.innerHTML = vaultIds.map((id) => {
      const meta = vaultMeta[id] || {};
      const img = meta.image
        ? '<img src="' + esc(meta.image) + '" alt="BELIEF #' + esc(id) + '" loading="lazy" data-img-id="' + esc(id) + '">' +
          '<div class="vph" style="display:none">B</div>'
        : '<div class="vph">' + (meta.loaded ? "B" : "…") + '</div>';
      const tier = meta.tier ? '<div style="font-family:var(--mono);font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:var(--sienna-deep);margin-top:2px">' + esc(meta.tier) + '</div>' : "";
      return '<button type="button" class="vault-card' + (wantIds.map(String).includes(String(id)) ? " sel" : "") + '" data-sw-want="' + esc(id) + '">' + img + '<b>#' + esc(id) + '</b>' + tier + '</button>';
    }).join("");
    // image fallback across gateways
    $$("img[data-img-id]", S.vaultGrid).forEach((im) => {
      im.addEventListener("error", () => {
        const id = im.dataset.imgId;
        const list = (vaultMeta[id] && vaultMeta[id].images) || [];
        const idx = Number(im.dataset.gi || 0) + 1;
        if (idx < list.length) { im.dataset.gi = String(idx); im.src = list[idx]; }
        else { im.style.display = "none"; const ph = im.nextElementSibling; if (ph) { ph.style.display = "grid"; ph.textContent = "B"; } }
      });
    });
    $$("[data-sw-want]", S.vaultGrid).forEach((b) => {
      b.addEventListener("click", () => {
        const id = String(b.dataset.swWant);
        if (wantIds.map(String).includes(id)) wantIds = wantIds.filter((x) => String(x) !== id);
        else wantIds.push(id);
        setMsg(S.msg, "");
        renderVault(); renderWant(); updateButtons();
      });
    });
    renderWant();
  }

  function renderWant() {
    if (!wantIds.length) {
      S.wantHint.textContent = "Pick one or more of the NFTs held in the vault below (tap several to receive several).";
      S.wantList.innerHTML = "";
      const pv = $("#swPreview"); if (pv) pv.innerHTML = "";
      return;
    }
    let wantVal = 0;
    wantIds.forEach((id) => { const t = tierOfToken(id); if (t >= 0) wantVal += tierValue(t); });
    S.wantHint.textContent = "You will receive " + wantIds.length + " vault NFT" + (wantIds.length === 1 ? "" : "s") + (wantVal > 0 ? " (total value " + wantVal + ")" : "") + ".";
    S.wantList.innerHTML = wantIds.map((id) => {
      const t = tierOfToken(id);
      return '<span class="token-pill token-pick sel"><i></i>#' + esc(id) + (t >= 0 ? ' · ' + esc(TIERS[t]) : "") + '</span>';
    }).join("");
    renderPreview(wantIds[wantIds.length - 1]);
  }

  function renderPreview(id) {
    const box = $("#swPreview");
    if (!box) return;
    if (!id) { box.innerHTML = ""; return; }
    const meta = vaultMeta[id] || {};
    if (!meta.loaded) {
      box.innerHTML = '<div class="swap-preview"><div class="sp-ph">…</div><div class="sp-info"><div class="sp-name">BELIEF #' + esc(id) + '</div><div class="copy-hint" style="margin-top:6px">Loading artwork and traits…</div></div></div>';
      fetchMeta(id).then(() => { if (String(wantIds[wantIds.length - 1]) === String(id)) renderPreview(id); renderVault(); });
      return;
    }
    const img = meta.image
      ? '<img src="' + esc(meta.image) + '" alt="BELIEF #' + esc(id) + '" data-prev-id="' + esc(id) + '">'
      : '<div class="sp-ph">B</div>';
    const traits = (meta.traits || []).map((t) => '<span class="trait"><b>' + esc(t.trait_type) + '</b>' + esc(t.value) + '</span>').join("");
    box.innerHTML = '<div class="swap-preview">' + img +
      '<div class="sp-info"><div class="sp-name">' + esc(meta.name || ("BELIEF #" + id)) + '</div>' +
      (meta.tier ? '<span class="sp-tier">' + esc(meta.tier) + ' tier</span>' : "") +
      (traits ? '<div class="sp-traits">' + traits + '</div>' : '<div class="copy-hint" style="margin-top:8px">No traits found for this NFT.</div>') +
      '<div class="copy-hint" style="margin-top:10px">You will receive ' + (wantIds.length > 1 ? ("this NFT and " + (wantIds.length - 1) + " more") : "this NFT") + ' from the vault when you swap.</div></div></div>';
    const im = box.querySelector("img[data-prev-id]");
    if (im) {
      im.addEventListener("error", () => {
        const list = meta.images || [];
        const idx = Number(im.dataset.gi || 0) + 1;
        if (idx < list.length) { im.dataset.gi = String(idx); im.src = list[idx]; }
      });
    }
  }

  function ipfsToHttp(uri) {
    if (!uri) return "";
    const u = String(uri).trim();
    if (/^https?:\/\//i.test(u)) return u;
    const m = u.match(/^ipfs:\/\/(.+)$/i);
    if (m) return IPFS_GATEWAYS[0] + m[1].replace(/^ipfs\//, "");
    return u;
  }

  async function fetchMeta(id) {
    const cached = vaultMeta[id];
    if (cached && cached.loaded) return cached;
    const col = currentCollection();
    const metaContract = col.contract;
    const tierTrait = col.tierTrait || "Rarity";
    vaultMeta[id] = { loaded: false, images: [] };
    const set = (o) => { vaultMeta[id] = Object.assign({ loaded: true, images: [] }, o); return vaultMeta[id]; };
    try {
      const uriHex = await rpc(metaContract, "0xc87b56dd" + BigInt(id).toString(16).padStart(64, "0"));
      const h = uriHex.replace(/^0x/, "");
      if (h.length < 128) return set({});
      const len = Number(BigInt("0x" + h.slice(64, 128)));
      let uri = "";
      try { uri = hexToStr(h.slice(128, 128 + len * 2)); } catch (e) { uri = ""; }
      if (!uri) return set({});
      let meta = null;
      const candidates = /^ipfs:\/\//i.test(uri) ? IPFS_GATEWAYS.map((g) => g + uri.replace(/^ipfs:\/\//i, "")) : [ipfsToHttp(uri)];
      for (const url of candidates) {
        try {
          const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 8000);
          const res = await fetch(url, { signal: ctrl.signal });
          clearTimeout(t);
          if (!res.ok) continue;
          const txt = await res.text();
          try { meta = JSON.parse(txt); } catch (e) { continue; }
          if (meta) break;
        } catch (e) { /* try next gateway */ }
      }
      if (!meta) return set({});
      let images = [];
      const rawImg = meta.image || "";
      if (rawImg) {
        if (/^ipfs:\/\//i.test(rawImg)) {
          const path = rawImg.replace(/^ipfs:\/\//i, "").replace(/^ipfs\//, "");
          images = IPFS_GATEWAYS.map((g) => g + path);
        } else { images = [ipfsToHttp(rawImg)]; }
      }
      const attrs = Array.isArray(meta.attributes) ? meta.attributes : [];
      let tier = "";
      const tierRe = new RegExp(String(tierTrait).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      attrs.forEach((a) => { if (a && tierRe.test(String(a.trait_type || ""))) tier = String(a.value || ""); });
      const traits = attrs.filter((a) => a && !tierRe.test(String(a.trait_type || "")) && String(a.value || "") !== "").map((a) => ({ trait_type: String(a.trait_type || ""), value: String(a.value || "") }));
      return set({ image: images[0] || "", images: images, name: String(meta.name || ((col.name || "NFT") + " #" + id)), tier: tier, traits: traits });
    } catch (e) { return set({}); }
  }

  function hexToStr(h) {
    const bytes = [];
    for (let i = 0; i < h.length; i += 2) {
      const c = parseInt(h.substr(i, 2), 16);
      if (c === 0) break;
      bytes.push(c);
    }
    return new TextDecoder().decode(new Uint8Array(bytes));
  }

  function decodeIds(hex) {
    const h = String(hex || "").replace(/^0x/, "");
    if (h.length < 128) return [];
    const len = Number(BigInt("0x" + h.slice(64, 128)));
    const out = [];
    for (let i = 0; i < len; i++) {
      const w = h.slice(128 + i * 64, 128 + (i + 1) * 64);
      if (w.length < 64) break;
      out.push(BigInt("0x" + w).toString());
    }
    return out;
  }

  async function loadVault() {
    const col = currentCollection();
    const v = col.vault || (col.id === "belief" ? vaultAddr() : "");
    if (!v) { vaultIds = []; vaultSupportsMany = false; vaultSupportsSwap = false; vaultSupportsExact = false; renderVault(); return; }
    try {
      let cj = null; try { cj = { result: await beliefRpc("eth_getCode", [v, "latest"], { timeout: 4000 }) }; } catch (e) { cj = null; }
      const code = (cj && typeof cj.result === "string") ? cj.result : "";
      vaultSupportsMany = code.indexOf("b9d0c2fb") >= 0;
      vaultSupportsSwap = code.indexOf("d96073cf") >= 0;
      vaultSupportsExact = code.indexOf("1bb631d1") >= 0;
    } catch (e) { vaultSupportsMany = false; vaultSupportsSwap = false; vaultSupportsExact = false; }
    S.vaultGrid.innerHTML = '<span class="token-empty">Loading the vault…</span>';
    try {
      const hex = await rpc(v, "0x39d06f05"); // reserveIds()
      vaultIds = decodeIds(hex);
    } catch (e) { vaultIds = []; }
    vaultHeldUnregistered = 0;
    if (!vaultIds.length) {
      try {
        const balHex = await rpc(col.contract, "0x70a08231" + String(v).toLowerCase().replace(/^0x/, "").padStart(64, "0"));
        const held = Number(BigInt(balHex || "0x0"));
        if (held > 0) vaultHeldUnregistered = held;
      } catch (e) {}
    }
    wantIds = wantIds.filter((x) => vaultIds.map(String).includes(String(x)));
    renderVault();
    // load artwork + traits for every vault NFT
    await Promise.all(vaultIds.map((id) => fetchMeta(id)));
    renderVault();
    if (wantIds.length) renderPreview(wantIds[wantIds.length - 1]);
  }

  async function loadHistory() {
    if (!account) { S.history.innerHTML = '<span class="token-empty">Connect a wallet to see your swaps.</span>'; return; }
    if (!CONFIG.endpoint) { S.history.innerHTML = '<span class="token-empty">No swap history.</span>'; return; }
    try {
      const r = await jsonp({ action: "getSwaps", wallet: account });
      swaps = (r && r.ok && Array.isArray(r.swaps)) ? r.swaps : [];
    } catch (e) { swaps = []; }
    if (!swaps.length) { S.history.innerHTML = '<span class="token-empty">No swaps yet.</span>'; return; }
    S.history.innerHTML = swaps.slice(0, 20).map((x) => {
      const d = new Date(x.timestamp);
      const when = isNaN(d) ? "" : d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
      const st = x.status === "paid" ? "Completed" : x.status === "cancelled" ? "Cancelled" : "Pending — treasury is sending your NFT";
      const gaveList = swapIdsFromRecord(x.giveTokenId, x.note, "give");
      const wantList = swapIdsFromRecord(x.wantTokenId, x.note, "want");
      return '<div class="flip-row"><span>Gave ' + swapIdsLabel(gaveList) + ' → got ' + swapIdsLabel(wantList) + '<small>' + esc(when) + ' · ' + esc(st) + '</small></span><b class="' + (x.status === "paid" ? "win" : "") + '">' + esc(x.status === "paid" ? "Completed" : "Pending") + '</b></div>';
    }).join("");
  }

  async function loadOwned() {
    if (!account) { ownedIds = []; giveIds = []; renderOwned(); return; }
    const col = currentCollection();
    S.giveHint.textContent = "Reading the " + col.name + " contract for the NFTs you hold…";
    try { ownedIds = await fetchOwnedTokenIds(account, col.contract); }
    catch (e) { ownedIds = []; S.giveHint.textContent = "Couldn’t read your " + col.name + " NFTs right now — the public RPC may be busy. Reconnect to retry."; renderOwned(); return; }
    giveIds = giveIds.filter((x) => ownedIds.map(String).includes(String(x)));
    renderOwned();
    // load tier metadata for owned NFTs (in parallel, cached)
    Promise.all(ownedIds.map((id) => fetchMeta(id))).then(() => { if (currentRoute === "swap") { renderOwned(); updateButtons(); } });
  }

  async function connect() {
    setMsg(S.walletMsg, ""); setMsg(S.walletWarn, "");
    try {
      const acct = await window.BeliefWallet.connectInjected();
      if (!acct) throw new Error("No account returned.");
      account = acct;
      try { await ensureChain(); } catch (e) { setMsg(S.walletWarn, "Wallet is on a different network. Switch to Robinhood Chain.", "warn"); }
      paintWallet();
      await Promise.all([loadOwned(), loadVault(), loadHistory()]);
    } catch (err) { setMsg(S.walletMsg, (err && err.message) ? err.message : "Wallet connection was cancelled."); }
  }

  async function switchChain() {
    setMsg(S.walletMsg, "");
    try { await ensureChain(); setMsg(S.walletWarn, "Connected to Robinhood Chain.", "warn"); }
    catch (err) { setMsg(S.walletMsg, (err && err.message) ? err.message : "Couldn’t switch network."); }
  }

  async function doSwap() {
    setMsg(S.msg, "");
    if (!account || busy) return;
    const ev = swapEvaluation();
    if (!ev.ok) {
      setMsg(S.msg, ev.text);
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Swap can’t go through", message: ev.text, sound: "error" });
      return;
    }
    const col = currentCollection();
    const nftContract = col.contract;
    const isBelief = col.id === "belief";
    const v = col.vault || (isBelief ? vaultAddr() : "");
    const t = isBelief ? treasuryAddr() : "";
    if (!v && !t) { setMsg(S.msg, "The vault / treasury is not configured yet."); return; }
    busy = true; updateButtons();
    S.swapBtn.textContent = "Swapping…";
    try {
      await ensureChain();
      for (const gid of giveIds) {
        const ownerHex = await rpc(nftContract, "0x6352211e" + BigInt(gid).toString(16).padStart(64, "0"));
        const owner = "0x" + ownerHex.replace(/^0x/, "").slice(24, 64).toLowerCase();
        if (owner !== account.toLowerCase()) throw new Error("This wallet doesn’t hold " + col.name + " #" + gid + " (or it is staked).");
      }
      if (v) {
        const resHex = await rpc(v, "0x39d06f05");
        const ids = decodeIds(resHex);
        for (const wid of wantIds) {
          if (!ids.includes(String(wid))) throw new Error(col.name + " #" + wid + " is no longer in the vault. Pick another one.");
        }
        let code = "";
        try {
          let cj = null; try { cj = { result: await beliefRpc("eth_getCode", [v, "latest"], { timeout: 4000 }) }; } catch (e) { cj = null; }
          code = (cj && typeof cj.result === "string") ? cj.result : "";
        } catch (e) { code = ""; }
        const hasExact = code.indexOf("1bb631d1") >= 0;
        const hasMany = code.indexOf("b9d0c2fb") >= 0;
        const hasSingle = code.indexOf("d96073cf") >= 0;
        let data = null;
        if (hasExact) {
          data = encodeSwapExact(giveIds, wantIds);
        } else if (hasMany && wantIds.length === 1) {
          data = encodeSwapMany(giveIds, wantIds[0]);
        } else if (hasSingle && giveIds.length === 1 && wantIds.length === 1 && tierOfToken(giveIds[0]) === tierOfToken(wantIds[0])) {
          data = SWAP_SELECTOR + BigInt(giveIds[0]).toString(16).padStart(64, "0") + BigInt(wantIds[0]).toString(16).padStart(64, "0");
        }
        if (data) {
          await ensureVaultApproval(account, v, (t2) => setMsg(S.msg, t2, "ok"), nftContract);
          setMsg(S.msg, "Confirm in your wallet: swap " + giveIds.map((x) => "#" + x).join(" + ") + " for " + wantIds.map((x) => "#" + x).join(" + ") + "…", "ok");
          const txHash = await sendTxLowFee(account, v, data);
          setMsg(S.msg, "Waiting for the swap to confirm on-chain…", "ok");
          await waitReceipt(txHash);
          let ptsMsg = "";
          const ptsGiven = giveIds.length;
          if (CONFIG.endpoint) {
            try {
              const rp = await jsonp({ action: "recordSwapOnchain", wallet: account, giveTokenId: giveIds.join(","), wantTokenId: wantIds.join(","), txHash: txHash });
              if (rp && rp.ok && rp.pointsEarned > 0) ptsMsg = " You earned +" + rp.pointsEarned + " point" + (rp.pointsEarned === 1 ? "" : "s") + " (swap balance: " + (rp.netPoints >= 0 ? "+" : "") + rp.netPoints + ").";
              else if (rp && rp.ok) ptsMsg = " You earned +" + ptsGiven + " point" + (ptsGiven === 1 ? "" : "s") + ".";
            } catch (e) { ptsMsg = " You earned +" + ptsGiven + " point" + (ptsGiven === 1 ? "" : "s") + "."; }
          } else {
            ptsMsg = " You earned +" + ptsGiven + " point" + (ptsGiven === 1 ? "" : "s") + ".";
          }
          setMsg(S.msg, "Swapped! " + wantIds.map((x) => col.name + " #" + x).join(" + ") + " " + (wantIds.length === 1 ? "is" : "are") + " now in your wallet. Your " + giveIds.map((x) => "#" + x).join(", ") + " joined the vault." + ptsMsg, "ok");
          if (window.BeliefPopup) BeliefPopup.show({ type: "success", title: "Swap complete!", message: "Swapped! " + wantIds.map((x) => col.name + " #" + x).join(" + ") + " " + (wantIds.length === 1 ? "is" : "are") + " now in your wallet. Your " + giveIds.map((x) => "#" + x).join(", ") + " joined the vault." + ptsMsg, sound: "swap" });
          giveIds = []; wantIds = [];
          await Promise.all([loadOwned(), loadVault()]);
          return;
        }
      }
      // Request flow (vault without swapExact): send the given NFT(s) to the treasury wallet,
      // then the team sends the chosen vault NFT(s) from Admin → Swaps.
      if (!isBelief) throw new Error(col.name + " swaps need a vault with swapExact/swapMany. Ask the project owner to upgrade their vault.");
      if (!t) throw new Error("Treasury wallet is not set.");
      const hashes = [];
      for (let i = 0; i < giveIds.length; i++) {
        const gid = giveIds[i];
        setMsg(S.msg, "Confirm in your wallet (" + (i + 1) + " of " + giveIds.length + "): sending BELIEF #" + gid + " to the treasury…", "ok");
        const data = "0x23b872dd" + account.toLowerCase().replace(/^0x/, "").padStart(64, "0") + t.toLowerCase().replace(/^0x/, "").padStart(64, "0") + BigInt(gid).toString(16).padStart(64, "0");
        const txHash = await sendTxLowFee(account, nftContract, data);
        setMsg(S.msg, "Waiting for transfer " + (i + 1) + " of " + giveIds.length + " to confirm…", "ok");
        await waitReceipt(txHash);
        hashes.push(txHash);
      }
      let res = null;
      if (CONFIG.endpoint) res = await jsonp({ action: "requestSwap", wallet: account, giveTokenId: giveIds.join(","), wantTokenId: wantIds.join(","), txHash: hashes[hashes.length - 1] });
      if (!res || !res.ok) throw new Error((res && res.error) ? res.error : "Couldn’t record the swap — contact the site owner with tx " + hashes[hashes.length - 1] + ".");
      const reqPts = (res && Number(res.pointsEarned)) || giveIds.length;
      const reqPtsMsg = " You earned +" + reqPts + " point" + (reqPts === 1 ? "" : "s") + ".";
      setMsg(S.msg, "Swap requested! Your BELIEF " + giveIds.map((x) => "#" + x).join(", ") + " " + (giveIds.length === 1 ? "is" : "are") + " in the treasury. The team will send you BELIEF " + wantIds.map((x) => "#" + x).join(", ") + " shortly." + reqPtsMsg, "ok");
      if (window.BeliefPopup) BeliefPopup.show({ type: "success", title: "Swap requested!", message: "Your BELIEF " + giveIds.map((x) => "#" + x).join(", ") + " " + (giveIds.length === 1 ? "is" : "are") + " in the treasury. The team will send you BELIEF " + wantIds.map((x) => "#" + x).join(", ") + " shortly." + reqPtsMsg, sound: "swap" });
      giveIds = []; wantIds = [];
      await Promise.all([loadOwned(), loadVault(), loadHistory()]);
    } catch (err) {
      const m = (err && err.message) ? err.message : "Swap failed.";
      setMsg(S.msg, /user rejected|denied/i.test(m) ? "Transaction cancelled in wallet." : m);
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Swap didn’t go through", message: /user rejected|denied/i.test(m) ? "Transaction cancelled in wallet." : m, sound: "error" });
    } finally {
      busy = false;
      S.swapBtn.textContent = "Swap NFTs";
      updateButtons();
    }
  }

  S.connectBtn.addEventListener("click", connect);
  S.switchBtn.addEventListener("click", switchChain);
  S.swapBtn.addEventListener("click", doSwap);
  if (floatBtn) floatBtn.addEventListener("click", doSwap);
  window.addEventListener("scroll", function () { updateFloatBar(); }, { passive: true });
  window.addEventListener("resize", function () { updateFloatBar(); });
  window.__swapFloatSync = function () { updateFloatBar(); };

  if (window.BeliefWallet) {
    window.BeliefWallet.onAccount((accts) => {
      account = accts && accts[0] ? accts[0] : null;
      paintWallet();
      loadOwned(); loadHistory();
    });
    window.BeliefWallet.on("chainChanged", () => updateButtons());
  }

  window.__swapOnShow = async function () {
    try { await loadSettings(); } catch (e) { /* use cached/default settings */ }
    renderCollections();
    if (!account && window.BeliefWallet && window.BeliefWallet.getAccount()) {
      account = window.BeliefWallet.getAccount();
    }
    if (!account && beliefEth() && beliefEth().request) {
      try {
        const accts = await beliefEth().request({ method: "eth_accounts" });
        if (accts && accts[0]) account = accts[0];
      } catch (e) { /* ignore */ }
    }
    paintWallet();
    await loadVault();
    if (account) { await loadOwned(); await loadHistory(); } else { renderOwned(); }
  };

  paintWallet();
  renderOwned();
})();

/* ==========================================================
   ADMIN view
   ========================================================== */
(function adminInit() {
  const TASK_TYPES = ["follow", "like", "repost", "comment", "tag", "discord", "telegram", "other"];
  let adSettings = defaultSettings();
  let adClaims = [];
  let adFlips = [];
  let adSwaps = [];

  async function adLoadSwaps() {
    if (CONFIG.endpoint) {
      try {
        const r = await adminApi({ action: "listSwaps" });
        if (r && r.ok && Array.isArray(r.swaps)) { adSwaps = r.swaps; return; }
      } catch (e) { /* fall through */ }
    }
    adSwaps = [];
  }

  function renderSwaps() {
    const body = $("#adSwapsBody");
    if (!body) return;
    const total = adSwaps.length;
    $("#adSwapCountTab").textContent = total ? "(" + total + ")" : "";
    $("#adSwapsMeta").textContent = total + " swap" + (total === 1 ? "" : "s") + " · " + adSwaps.filter((x) => x.status === "pending").length + " pending";
    if (!total) {
      body.innerHTML = '<tr class="empty-row"><td colspan="7">No swap requests yet.</td></tr>';
      return;
    }
    body.innerHTML = adSwaps.map((x) => {
      const stCls = x.status === "paid" ? "approved" : x.status === "cancelled" ? "removed" : "pending";
      const tx = x.giveTxHash ? '<a href="https://robinhoodchain.blockscout.com/tx/' + esc(x.giveTxHash) + '" target="_blank" rel="noopener" style="color:var(--sienna-deep);font-weight:600">give tx ↗</a>' : '—';
      const giveList = swapIdsFromRecord(x.giveTokenId, x.note, "give");
      const wantList = swapIdsFromRecord(x.wantTokenId, x.note, "want");
      const acts = x.status === "pending"
        ? '<button class="btn btn-sienna btn-sm" type="button" data-swap-pay="' + esc(x.id) + '" data-to="' + esc(x.wallet) + '" data-want="' + esc(wantList.join(",")) + '">Send NFT</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-swap-paid="' + esc(x.id) + '">Mark paid</button>'
        : '<span style="color:var(--muted);font-size:11px">—</span>';
      return '<tr>' +
        '<td class="time">' + esc(fmtTime(x.timestamp)) + '</td>' +
        '<td class="wallet" title="' + esc(x.wallet) + '">' + esc(x.wallet) + '</td>' +
        '<td><b>' + swapIdsLabel(giveList) + '</b></td>' +
        '<td><b>' + swapIdsLabel(wantList) + '</b></td>' +
        '<td><span class="status-pill ' + stCls + '">' + esc(x.status) + '</span></td>' +
        '<td>' + tx + '</td>' +
        '<td><div class="row-actions">' + acts + '</div></td>' +
      '</tr>';
    }).join("");
  }

  async function adMarkSwap(id, status, payoutTxHash) {
    try {
      const params = { action: "updateSwapStatus", id: id, status: status };
      if (payoutTxHash) params.payoutTxHash = payoutTxHash;
      const r = await adminApi(params);
      if (r && r.ok) { await adLoadSwaps(); renderSwaps(); adMsg("Swap updated.", "ok"); }
      else adMsg("Couldn’t update swap: " + ((r && r.error) || "unknown"), "err");
    } catch (e) { adMsg("Couldn’t update swap — check your connection.", "err"); }
  }

  const VAULT_V3_BYTECODE = "0x60a060405234801561000f575f80fd5b5060405162001e6038038062001e6083398101604081905261003091610094565b6001600160a01b0381166100725760405162461bcd60e51b815260206004820152600560248201526406e66743d360dc1b604482015260640160405180910390fd5b6001600160a01b03166080525f80546001600160a01b031916331790556100c1565b5f602082840312156100a4575f80fd5b81516001600160a01b03811681146100ba575f80fd5b9392505050565b608051611d08620001585f395f81816101d5015281816103b401528181610491015281816105180152818161066c015281816108fc01528181610977015281816109fe01528181610b7901528181610ccb01528181610dfa01528181610f40015281816110b40152818161124a01528181611355015281816113e70152818161153f0152818161166801526116e30152611d085ff3fe608060405234801561000f575f80fd5b50600436106100cb575f3560e01c80636a3ef05711610088578063b9d0c2fb11610063578063b9d0c2fb146101bd578063d0e1e87f146101d0578063d96073cf146101f7578063f024d2c41461020a575f80fd5b80636a3ef0571461016d5780638da5cb5b14610180578063983d95ce146101aa575f80fd5b8063150b7a02146100cf57806316317c211461010c5780631bb631d11461011d578063221e885d1461013257806339d06f0514610145578063598b8e711461015a575b5f80fd5b6100ee6100dd366004611884565b630a85bd0160e11b95945050505050565b6040516001600160e01b031990911681526020015b60405180910390f35b600154604051908152602001610103565b61013061012b366004611963565b61023c565b005b6101306101403660046119ca565b61060c565b61014d610aab565b60405161010391906119e1565b610130610168366004611a24565b610b01565b61013061017b366004611a24565b610d82565b5f54610192906001600160a01b031681565b6040516001600160a01b039091168152602001610103565b6101306101b8366004611a24565b610fbf565b6101306101cb366004611a63565b611160565b6101927f000000000000000000000000000000000000000000000000000000000000000081565b610130610205366004611aab565b6114b6565b61022c6102183660046119ca565b60026020525f908152604090205460ff1681565b6040519015158152602001610103565b826102785760405162461bcd60e51b81526020600482015260076024820152666e6f206769766560c81b60448201526064015b60405180910390fd5b806102af5760405162461bcd60e51b81526020600482015260076024820152661b9bc81dd85b9d60ca1b604482015260640161026f565b5f5b81811015610339575f8383838181106102cc576102cc611acb565b602090810292909201355f81815260029093526040909220549192505060ff166103085760405162461bcd60e51b815260040161026f90611adf565b5f818152600260205260409020805460ff191690556103268161178a565b508061033181611b20565b9150506102b1565b505f5b8381101561050b575f85858381811061035757610357611acb565b602090810292909201355f81815260029093526040909220549192505060ff16156103945760405162461bcd60e51b815260040161026f90611b38565b6040516331a9108f60e11b81526004810182905233906001600160a01b037f00000000000000000000000000000000000000000000000000000000000000001690636352211e90602401602060405180830381865afa1580156103f9573d5f803e3d5ffd5b505050506040513d601f19601f8201168201806040525081019061041d9190611b61565b6001600160a01b0316146104435760405162461bcd60e51b815260040161026f90611b83565b5f81815260026020526040808220805460ff191660019081179091558054808201825592525f80516020611cb3833981519152909101829055516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd906104ca90339030908690600401611ba6565b5f604051808303815f87803b1580156104e1575f80fd5b505af11580156104f3573d5f803e3d5ffd5b5050505050808061050390611b20565b91505061033c565b505f5b818110156105be577f00000000000000000000000000000000000000000000000000000000000000006001600160a01b03166323b872dd303386868681811061055957610559611acb565b905060200201356040518463ffffffff1660e01b815260040161057e93929190611ba6565b5f604051808303815f87803b158015610595575f80fd5b505af11580156105a7573d5f803e3d5ffd5b5050505080806105b690611b20565b91505061050e565b50336001600160a01b03167fcefeaabb8d8935ab46a4edc744cd01cb71de0332261bdb963e090bf67a83338b858585856040516105fe9493929190611bfa565b60405180910390a250505050565b60015461064c5760405162461bcd60e51b815260206004820152600e60248201526d747265617375727920656d70747960901b604482015260640161026f565b6040516331a9108f60e11b81526004810182905233906001600160a01b037f00000000000000000000000000000000000000000000000000000000000000001690636352211e90602401602060405180830381865afa1580156106b1573d5f803e3d5ffd5b505050506040513d601f19601f820116820180604052508101906106d59190611b61565b6001600160a01b0316146106fb5760405162461bcd60e51b815260040161026f90611b83565b5f8181526002602052604090205460ff161561074f5760405162461bcd60e51b8152602060048201526013602482015272746f6b656e20697320696e207265736572766560681b604482015260640161026f565b604080514460208083019190915242828401524360608084019190915233901b6bffffffffffffffffffffffff1916608083015260948083018590528351808403909101815260b490920190925280519101205f6107ae601483611c2b565b1590505f81156109e557600154604080516020810186905290810182905233606090811b6bffffffffffffffffffffffff1916908201525f9190607401604051602081830303815290604052805190602001205f1c61080d9190611c2b565b90506001818154811061082257610822611acb565b905f5260205f2001549150600180808054905061083f9190611c4a565b8154811061084f5761084f611acb565b905f5260205f2001546001828154811061086b5761086b611acb565b5f91825260209091200155600180548061088757610887611c63565b5f828152602080822083015f19908101839055909201909255838252600290526040808220805460ff19908116909155878352818320805490911660019081179091558054808201825592525f80516020611cb3833981519152909101869055516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd9061093590339030908a90600401611ba6565b5f604051808303815f87803b15801561094c575f80fd5b505af115801561095e573d5f803e3d5ffd5b50506040516323b872dd60e01b81526001600160a01b037f00000000000000000000000000000000000000000000000000000000000000001692506323b872dd91506109b290309033908790600401611ba6565b5f604051808303815f87803b1580156109c9575f80fd5b505af11580156109db573d5f803e3d5ffd5b5050505050610a66565b5f546040516323b872dd60e01b81526001600160a01b037f00000000000000000000000000000000000000000000000000000000000000008116926323b872dd92610a3892339216908990600401611ba6565b5f604051808303815f87803b158015610a4f575f80fd5b505af1158015610a61573d5f803e3d5ffd5b505050505b60408051831515815260208101839052859133917fa7dca083af9d4a18995955808b492a05018568056be61b7abedebaa03c7c5872910160405180910390a350505050565b60606001805480602002602001604051908101604052809291908181526020018280548015610af757602002820191905f5260205f20905b815481526020019060010190808311610ae3575b5050505050905090565b5f546001600160a01b03163314610b2a5760405162461bcd60e51b815260040161026f90611b83565b80610b475760405162461bcd60e51b815260040161026f90611c77565b5f5b81811015610d45575f838383818110610b6457610b64611acb565b905060200201359050336001600160a01b03167f00000000000000000000000000000000000000000000000000000000000000006001600160a01b0316636352211e836040518263ffffffff1660e01b8152600401610bc591815260200190565b602060405180830381865afa158015610be0573d5f803e3d5ffd5b505050506040513d601f19601f82011682018060405250810190610c049190611b61565b6001600160a01b031614610c2a5760405162461bcd60e51b815260040161026f90611b83565b5f8181526002602052604090205460ff1615610c7d5760405162461bcd60e51b8152602060048201526012602482015271616c726561647920696e207265736572766560701b604482015260640161026f565b5f81815260026020526040808220805460ff191660019081179091558054808201825592525f80516020611cb3833981519152909101829055516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd90610d0490339030908690600401611ba6565b5f604051808303815f87803b158015610d1b575f80fd5b505af1158015610d2d573d5f803e3d5ffd5b50505050508080610d3d90611b20565b915050610b49565b507eb9b3e6b8733108e01c82f8299e72463304643e8caf35b4c1bbaf5792aa60298282604051610d76929190611c97565b60405180910390a15050565b5f546001600160a01b03163314610dab5760405162461bcd60e51b815260040161026f90611b83565b80610dc85760405162461bcd60e51b815260040161026f90611c77565b5f5b81811015610fba575f838383818110610de557610de5611acb565b905060200201359050306001600160a01b03167f00000000000000000000000000000000000000000000000000000000000000006001600160a01b0316636352211e836040518263ffffffff1660e01b8152600401610e4691815260200190565b602060405180830381865afa158015610e61573d5f803e3d5ffd5b505050506040513d601f19601f82011682018060405250810190610e859190611b61565b6001600160a01b031614610ecb5760405162461bcd60e51b815260206004820152600d60248201526c6e6f742068656c64206865726560981b604482015260640161026f565b5f8181526002602052604090205460ff1615610f295760405162461bcd60e51b815260206004820152601960248201527f696e2072657365727665202d2075736520776974686472617700000000000000604482015260640161026f565b6040516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd90610f7990309033908690600401611ba6565b5f604051808303815f87803b158015610f90575f80fd5b505af1158015610fa2573d5f803e3d5ffd5b50505050508080610fb290611b20565b915050610dca565b505050565b5f546001600160a01b03163314610fe85760405162461bcd60e51b815260040161026f90611b83565b806110055760405162461bcd60e51b815260040161026f90611c77565b5f5b8181101561112e575f83838381811061102257611022611acb565b602090810292909201355f81815260029093526040909220549192505060ff1661107f5760405162461bcd60e51b815260206004820152600e60248201526d6e6f7420696e207265736572766560901b604482015260640161026f565b5f818152600260205260409020805460ff1916905561109d8161178a565b6040516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd906110ed90309033908690600401611ba6565b5f604051808303815f87803b158015611104575f80fd5b505af1158015611116573d5f803e3d5ffd5b5050505050808061112690611b20565b915050611007565b507fe4a89c2fd8abdaaa42cc3ada5c56153a42333915aaba31649fea86da16ef02788282604051610d76929190611c97565b8161117d5760405162461bcd60e51b815260040161026f90611c77565b5f8181526002602052604090205460ff166111aa5760405162461bcd60e51b815260040161026f90611adf565b5f818152600260205260409020805460ff191690556111c88161178a565b5f5b828110156113cf575f8484838181106111e5576111e5611acb565b90506020020135905082810361122a5760405162461bcd60e51b815260206004820152600a60248201526939b0b6b2903a37b5b2b760b11b604482015260640161026f565b6040516331a9108f60e11b81526004810182905233906001600160a01b037f00000000000000000000000000000000000000000000000000000000000000001690636352211e90602401602060405180830381865afa15801561128f573d5f803e3d5ffd5b505050506040513d601f19601f820116820180604052508101906112b39190611b61565b6001600160a01b0316146112d95760405162461bcd60e51b815260040161026f90611b83565b5f8181526002602052604090205460ff16156113075760405162461bcd60e51b815260040161026f90611b38565b5f81815260026020526040808220805460ff191660019081179091558054808201825592525f80516020611cb3833981519152909101829055516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd9061138e90339030908690600401611ba6565b5f604051808303815f87803b1580156113a5575f80fd5b505af11580156113b7573d5f803e3d5ffd5b505050505080806113c790611b20565b9150506111ca565b506040516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd9061142090309033908690600401611ba6565b5f604051808303815f87803b158015611437575f80fd5b505af1158015611449573d5f803e3d5ffd5b50505050336001600160a01b03167f3a9a9f34f5831e9c8ecb66ab3aa308b2ff31eaca434615f6c9cadc656a9af71c84845f81811061148a5761148a611acb565b90506020020135836040516114a9929190918252602082015260400190565b60405180910390a2505050565b8082036114f25760405162461bcd60e51b815260206004820152600a60248201526939b0b6b2903a37b5b2b760b11b604482015260640161026f565b5f8181526002602052604090205460ff1661151f5760405162461bcd60e51b815260040161026f90611adf565b6040516331a9108f60e11b81526004810183905233906001600160a01b037f00000000000000000000000000000000000000000000000000000000000000001690636352211e90602401602060405180830381865afa158015611584573d5f803e3d5ffd5b505050506040513d601f19601f820116820180604052508101906115a89190611b61565b6001600160a01b0316146115ce5760405162461bcd60e51b815260040161026f90611b83565b5f8281526002602052604090205460ff16156115fc5760405162461bcd60e51b815260040161026f90611b38565b5f818152600260205260409020805460ff1916905561161a8161178a565b5f82815260026020526040808220805460ff191660019081179091558054808201825592525f80516020611cb3833981519152909101839055516323b872dd60e01b81526001600160a01b037f000000000000000000000000000000000000000000000000000000000000000016906323b872dd906116a190339030908790600401611ba6565b5f604051808303815f87803b1580156116b8575f80fd5b505af11580156116ca573d5f803e3d5ffd5b50506040516323b872dd60e01b81526001600160a01b037f00000000000000000000000000000000000000000000000000000000000000001692506323b872dd915061171e90309033908690600401611ba6565b5f604051808303815f87803b158015611735575f80fd5b505af1158015611747573d5f803e3d5ffd5b505060408051858152602081018590523393507f3a9a9f34f5831e9c8ecb66ab3aa308b2ff31eaca434615f6c9cadc656a9af71c92500160405180910390a25050565b5f5b6001548110156118385781600182815481106117aa576117aa611acb565b905f5260205f2001540361182657600180546117c7908290611c4a565b815481106117d7576117d7611acb565b905f5260205f200154600182815481106117f3576117f3611acb565b5f91825260209091200155600180548061180f5761180f611c63565b600190038181905f5260205f20015f905590555050565b8061183081611b20565b91505061178c565b5060405162461bcd60e51b81526020600482015260096024820152681b9bdd08199bdd5b9960ba1b604482015260640161026f565b6001600160a01b0381168114611881575f80fd5b50565b5f805f805f60808688031215611898575f80fd5b85356118a38161186d565b945060208601356118b38161186d565b935060408601359250606086013567ffffffffffffffff808211156118d6575f80fd5b818801915088601f8301126118e9575f80fd5b8135818111156118f7575f80fd5b896020828501011115611908575f80fd5b9699959850939650602001949392505050565b5f8083601f84011261192b575f80fd5b50813567ffffffffffffffff811115611942575f80fd5b6020830191508360208260051b850101111561195c575f80fd5b9250929050565b5f805f8060408587031215611976575f80fd5b843567ffffffffffffffff8082111561198d575f80fd5b6119998883890161191b565b909650945060208701359150808211156119b1575f80fd5b506119be8782880161191b565b95989497509550505050565b5f602082840312156119da575f80fd5b5035919050565b602080825282518282018190525f9190848201906040850190845b81811015611a18578351835292840192918401916001016119fc565b50909695505050505050565b5f8060208385031215611a35575f80fd5b823567ffffffffffffffff811115611a4b575f80fd5b611a578582860161191b565b90969095509350505050565b5f805f60408486031215611a75575f80fd5b833567ffffffffffffffff811115611a8b575f80fd5b611a978682870161191b565b909790965060209590950135949350505050565b5f8060408385031215611abc575f80fd5b50508035926020909101359150565b634e487b7160e01b5f52603260045260245ffd5b60208082526013908201527277616e74206e6f7420696e207265736572766560681b604082015260600190565b634e487b7160e01b5f52601160045260245ffd5b5f60018201611b3157611b31611b0c565b5060010190565b6020808252600f908201526e6769766520696e207265736572766560881b604082015260600190565b5f60208284031215611b71575f80fd5b8151611b7c8161186d565b9392505050565b6020808252600990820152683737ba1037bbb732b960b91b604082015260600190565b6001600160a01b039384168152919092166020820152604081019190915260600190565b8183525f6001600160fb1b03831115611be1575f80fd5b8260051b80836020870137939093016020019392505050565b604081525f611c0d604083018688611bca565b8281036020840152611c20818587611bca565b979650505050505050565b5f82611c4557634e487b7160e01b5f52601260045260245ffd5b500690565b81810381811115611c5d57611c5d611b0c565b92915050565b634e487b7160e01b5f52603160045260245ffd5b6020808252600690820152656e6f2069647360d01b604082015260600190565b602081525f611caa602083018486611bca565b94935050505056feb10e2d527612073b26eecdfd717e6a320cf44b4afac2b0732d9fcbe2b7fa0cf6a2646970667358221220e94bb9382a9588c4279a5945b25cc5bbf7e82f3db312771c505ac4c0081742c464736f6c63430008140033";

  function adDecodeIds(hex) {
    const h = String(hex || "").replace(/^0x/, "");
    if (h.length < 128) return [];
    const len = Number(BigInt("0x" + h.slice(64, 128)));
    const out = [];
    for (let i = 0; i < len; i++) {
      const w = h.slice(128 + i * 64, 128 + (i + 1) * 64);
      if (w.length < 64) break;
      out.push(BigInt("0x" + w).toString());
    }
    return out;
  }

  async function adRpcCall(to, data) {
    return ethCallRpc(to, data, { timeout: 6000 });
  }

  function adArrayData(selector, ids) {
    return selector + _encUint(0x20) + _encUint(ids.length) + ids.map((x) => _encUint(x)).join("");
  }

  async function adUpgradeVault() {
    const msg = $("#adUpgradeVaultMsg");
    const set = (t, kind) => { if (msg) { msg.textContent = t; msg.className = "msg" + (t ? " show " + (kind || "ok") : ""); } };
    if (!beliefEth()) { set("No wallet detected. Connect the owner wallet in a browser wallet.", "err"); return; }
    const oldVault = (($("#adFlipVault") && $("#adFlipVault").value.trim()) || adSettings.flipVault || CONFIG.flipVault || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(oldVault)) { set("Old vault address is missing.", "err"); return; }
    const btn = $("#adUpgradeVaultBtn");
    if (btn) btn.disabled = true;
    try {
      const accts = await beliefEth().request({ method: "eth_requestAccounts" });
      const from = accts && accts[0];
      if (!from) throw new Error("No account returned.");
      const cur = await beliefEth().request({ method: "eth_chainId" });
      if (String(cur).toLowerCase() !== CONFIG.chainIdHex.toLowerCase()) {
        try { await beliefEth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] }); }
        catch (e) { throw new Error("Switch your wallet to Robinhood Chain and try again."); }
      }
      const ownerHex = await adRpcCall(oldVault, "0x8da5cb5b");
      const ownerAddr = "0x" + ownerHex.replace(/^0x/, "").slice(24, 64).toLowerCase();
      if (ownerAddr !== String(from).toLowerCase()) throw new Error("Connected wallet is not the vault owner (" + ownerAddr + ").");

      set("Step 1 of 4 — deploying the new vault…", "ok");
      const deployData = VAULT_V3_BYTECODE + _encAddr(CONFIG.contract);
      let gas = 4000000;
      try {
        const gr = await beliefRpc("eth_estimateGas", [{ from: from, data: deployData }], { timeout: 5000 });
        if (typeof gr === "string") gas = Math.ceil(Number(BigInt(gr)) * 1.3);
      } catch (e) { /* use default gas */ }
      const fee = (await rpcGasPrice()) * 12n / 10n + 1000000n;
      const deployHash = await beliefEth().request({ method: "eth_sendTransaction", params: [{ from: from, data: deployData, gas: "0x" + gas.toString(16), gasPrice: "0x" + fee.toString(16) }] });
      const dr = await waitReceiptAdmin(deployHash);
      const newVault = dr.contractAddress;
      if (!newVault) throw new Error("Deployment succeeded but no contract address was returned.");
      set("New vault deployed at " + shortAddr(newVault) + ". Reading vault NFTs…", "ok");

      const reserveHex = await adRpcCall(oldVault, "0x39d06f05");
      const ids = adDecodeIds(reserveHex);

      if (ids.length) {
        set("Step 2 of 4 — moving " + ids.length + " vault NFT" + (ids.length === 1 ? "" : "s") + " out of the old vault…", "ok");
        const approvedHex = await adRpcCall(CONFIG.contract, "0xe985e9c5" + _encAddr(from) + _encAddr(newVault));
        if (BigInt(approvedHex) === 0n) {
          const ah = await sendTxLowFee(from, CONFIG.contract, "0xa22cb465" + _encAddr(newVault) + _encUint(1));
          await waitReceiptAdmin(ah);
        }
        for (let i = 0; i < ids.length; i += 10) {
          const batch = ids.slice(i, i + 10);
          const wh = await sendTxLowFee(from, oldVault, adArrayData("0x983d95ce", batch));
          await waitReceiptAdmin(wh);
        }
        set("Step 3 of 4 — depositing the NFTs into the new vault…", "ok");
        for (let i = 0; i < ids.length; i += 10) {
          const batch = ids.slice(i, i + 10);
          const dh = await sendTxLowFee(from, newVault, adArrayData("0x598b8e71", batch));
          await waitReceiptAdmin(dh);
        }
      } else {
        set("No NFTs in the old vault to migrate.", "ok");
      }

      set("Step 4 of 4 — saving the new vault address…", "ok");
      if ($("#adFlipVault")) $("#adFlipVault").value = newVault;
      adSettings.flipVault = newVault;
      await adSaveSettings();
      set("Done. New vault " + shortAddr(newVault) + " is live — swaps now settle automatically.", "ok");
    } catch (err) {
      const m = (err && err.message) ? err.message : "Upgrade failed.";
      set(/user rejected|denied/i.test(m) ? "Upgrade cancelled in wallet." : "Upgrade failed: " + m, "err");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // One click payout for a swap: withdraw the wanted NFT from the vault to the owner wallet, then send it to the holder.
  async function adPaySwap(id, to, wantId) {
    if (!beliefEth()) { adMsg("Connect your wallet (Rabby/MetaMask) in this browser to send an NFT.", "err"); return; }
    const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
    const vault = ((cs && cs.flipVault) || CONFIG.flipVault || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(vault)) { adMsg("Set the flip vault contract in Settings first.", "err"); return; }
    try {
      const accts = await beliefEth().request({ method: "eth_requestAccounts" });
      const from = accts && accts[0];
      if (!from) { adMsg("Wallet returned no account.", "err"); return; }
      const cur = await beliefEth().request({ method: "eth_chainId" });
      if (String(cur).toLowerCase() !== CONFIG.chainIdHex.toLowerCase()) {
        try { await beliefEth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] }); }
        catch (e) { adMsg("Switch your wallet to Robinhood Chain and try again.", "err"); return; }
      }
      let wantList = String(wantId || "").split(",").map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
      if (!wantList.length) {
        const rec = (adSwaps || []).find((x) => String(x.id) === String(id));
        if (rec) wantList = swapIdsFromRecord(rec.wantTokenId, rec.note, "want").filter((x) => /^\d+$/.test(x));
      }
      if (!wantList.length) { adMsg("This swap has no token ID to send.", "err"); return; }
      adMsg("Step 1 of 2 — confirm in your wallet: withdraw " + wantList.map((x) => "BELIEF #" + x).join(", ") + " from the vault…", "ok");
      const withdrawData = "0x983d95ce" + _encUint(0x20) + _encUint(wantList.length) + wantList.map((x) => _encUint(x)).join("");
      const h1 = await sendTxLowFee(from, vault, withdrawData);
      adMsg("Waiting for the withdraw to confirm…", "ok");
      await waitReceiptAdmin(h1);
      let lastHash = h1;
      for (const wid of wantList) {
        adMsg("Step 2 of 2 — confirm in your wallet: send BELIEF #" + wid + " to " + shortAddr(to) + "…", "ok");
        const tData = "0x23b872dd" + from.toLowerCase().replace(/^0x/, "").padStart(64, "0") + to.toLowerCase().replace(/^0x/, "").padStart(64, "0") + BigInt(wid).toString(16).padStart(64, "0");
        lastHash = await sendTxLowFee(from, CONFIG.contract, tData);
        adMsg("Waiting for the transfer of #" + wid + " to confirm…", "ok");
        await waitReceiptAdmin(lastHash);
      }
      await adMarkSwap(id, "paid", lastHash);
    } catch (err) {
      const m = (err && err.message) ? err.message : "Payout failed.";
      adMsg(/user rejected|denied/i.test(m) ? "Payout cancelled in wallet." : "Payout failed: " + m, "err");
    }
  }

  async function waitReceiptAdmin(hash) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, i < 4 ? 700 : 1500));
      try {
        const rr = { result: await beliefRpc("eth_getTransactionReceipt", [hash], { timeout: 4000 }) };
        if (rr.result) { if (rr.result.status === "0x0") throw new Error("Transaction reverted on-chain."); return rr.result; }
      } catch (e) { if (e && /reverted/.test(e.message)) throw e; }
    }
    throw new Error("Transaction is taking a while to confirm — check the explorer.");
  }

  async function adLoadFlips() {
    if (CONFIG.endpoint) {
      try {
        const r = await adminApi({ action: "listFlips" });
        if (r && r.ok && Array.isArray(r.flips)) { adFlips = r.flips; return; }
      } catch (e) { /* fall through */ }
    }
    adFlips = [];
  }

  function renderFlips() {
    const body = $("#adFlipsBody");
    if (!body) return;
    const total = adFlips.length;
    $("#adFlipCountTab").textContent = total ? "(" + total + ")" : "";
    $("#adFlipsMeta").textContent = total + " flip" + (total === 1 ? "" : "s") + " · " + adFlips.filter((f) => f.status === "pending_payout").length + " pending payout";
    if (!total) {
      body.innerHTML = '<tr class="empty-row"><td colspan="8">No flips yet. Points and NFT flips will appear here.</td></tr>';
      return;
    }
    body.innerHTML = adFlips.map((f) => {
      const res = f.result === "win" ? '<span class="status-pill approved">win</span>' : '<span class="status-pill removed">lose</span>';
      const stCls = f.status === "paid" ? "approved" : f.status === "pending_payout" ? "pending" : "removed";
      const tx = f.txHash ? '<a href="https://robinhoodchain.blockscout.com/tx/' + esc(f.txHash) + '" target="_blank" rel="noopener" style="color:var(--sienna-deep);font-weight:600">tx ↗</a>' : '—';
      const acts = f.mode === "nft" && f.status === "pending_payout"
        ? '<button class="btn btn-sienna btn-sm" type="button" data-flip-pay="' + esc(f.id) + '" data-to="' + esc(f.wallet) + '">Pay NFT</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-flip-paid="' + esc(f.id) + '">Mark paid</button>'
        : '<span style="color:var(--muted);font-size:11px">—</span>';
      return '<tr>' +
        '<td class="time">' + esc(fmtTime(f.timestamp)) + '</td>' +
        '<td class="wallet" title="' + esc(f.wallet) + '">' + esc(f.wallet) + '</td>' +
        '<td>' + esc(f.mode) + '</td>' +
        '<td><b>' + esc(f.amount) + '</b></td>' +
        '<td>' + res + '</td>' +
        '<td><span class="status-pill ' + stCls + '">' + esc(f.status.replace("_", " ")) + '</span></td>' +
        '<td>' + tx + '</td>' +
        '<td><div class="row-actions">' + acts + '</div></td>' +
      '</tr>';
    }).join("");
  }

  async function markFlipPaid(id, txHash) {
    try {
      const params = { action: "updateFlipStatus", id: id, status: "paid" };
      if (txHash) params.txHash = txHash;
      const r = await adminApi(params);
      if (r && r.ok) { await adLoadFlips(); renderFlips(); adMsg("Flip marked paid.", "ok"); }
      else adMsg("Couldn’t update flip: " + ((r && r.error) || "unknown"), "err");
    } catch (e) { adMsg("Couldn’t update flip — check your connection.", "err"); }
  }

  // One-click payout: the admin's wallet must be the treasury wallet (or hold the NFT).
  // Sends one BELIEF NFT from the treasury to the winning wallet, then marks the flip paid.
  async function payFlipNft(id, to) {
    if (!beliefEth()) { adMsg("Connect your wallet (Rabby/MetaMask) in this browser to pay out an NFT.", "err"); return; }
    const cs = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : null;
    const treasury = ((cs && cs.treasuryWallet) || CONFIG.treasuryWallet || "").trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(treasury)) { adMsg("Set the treasury wallet in Settings first.", "err"); return; }
    const tokenId = window.prompt("Which BELIEF token ID (held by the treasury wallet) should be sent to " + shortAddr(to) + "?", "");
    if (tokenId === null) return;
    const tid = String(tokenId).trim();
    if (!/^\d+$/.test(tid) || Number(tid) <= 0) { adMsg("Enter a valid token ID.", "err"); return; }
    try {
      const accts = await beliefEth().request({ method: "eth_requestAccounts" });
      const from = accts && accts[0];
      if (!from) { adMsg("Wallet returned no account.", "err"); return; }
      if (from.toLowerCase() !== treasury.toLowerCase()) {
        adMsg("The connected wallet (" + shortAddr(from) + ") is not the treasury wallet (" + shortAddr(treasury) + "). Switch to the treasury wallet and try again.", "err");
        return;
      }
      const cur = await beliefEth().request({ method: "eth_chainId" });
      if (String(cur).toLowerCase() !== CONFIG.chainIdHex.toLowerCase()) {
        try { await beliefEth().request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] }); }
        catch (e) { adMsg("Switch your wallet to Robinhood Chain and try again.", "err"); return; }
      }
      const ownerData = "0x6352211e" + BigInt(tid).toString(16).padStart(64, "0");
      const ownerHex = await ethCallRpc(CONFIG.contract, ownerData, { timeout: 5000 });
      const owner = "0x" + String(ownerHex || "").replace(/^0x/, "").slice(24, 64).toLowerCase();
      if (owner !== treasury.toLowerCase()) { adMsg("The treasury wallet doesn’t hold BELIEF #" + tid + ". Pick another token ID.", "err"); return; }
      const data = "0x23b872dd" + treasury.toLowerCase().replace(/^0x/, "").padStart(64, "0") + to.toLowerCase().replace(/^0x/, "").padStart(64, "0") + BigInt(tid).toString(16).padStart(64, "0");
      adMsg("Confirm in your wallet: sending BELIEF #" + tid + " to " + shortAddr(to) + "…", "ok");
      const txHash = await sendTxLowFee(treasury, CONFIG.contract, data);
      adMsg("Waiting for confirmation…", "ok");
      let done = false;
      for (let i = 0; i < 40 && !done; i++) {
        await new Promise((r) => setTimeout(r, i < 4 ? 700 : 1500));
        try {
          const rr = { result: await beliefRpc("eth_getTransactionReceipt", [txHash], { timeout: 4000 }) };
          if (rr.result) { if (rr.result.status === "0x0") throw new Error("Transaction reverted on-chain."); done = true; }
        } catch (e) { if (e && /reverted/.test(e.message)) throw e; }
      }
      if (!done) { adMsg("Transaction sent (" + txHash + ") but not confirmed yet — check the explorer, then Mark paid.", "warn"); return; }
      await markFlipPaid(id, txHash);
    } catch (err) {
      const m = (err && err.message) ? err.message : "Payout failed.";
      adMsg(/user rejected|denied/i.test(m) ? "Payout cancelled in wallet." : "Payout failed: " + m, "err");
    }
  }

  function adMsg(text, kind) {
    const n = $("#adSaveMsg");
    n.textContent = text || "";
    n.className = "msg" + (text ? " show " + (kind || "ok") : "");
    if (text) n.style.marginTop = "0";
  }

  async function tryUnlock() {
    const pass = $("#adPassInput").value;
    if (!pass) { $("#adPassMsg").textContent = "Enter the admin password."; $("#adPassMsg").className = "msg show err"; return; }
    const btn = $("#adUnlockBtn");
    btn.disabled = true; btn.textContent = "Checking…";
    $("#adPassMsg").className = "msg";
    try {
      const r = await jsonp({ action: "adminLogin", pass: pass });
      if (r && r.ok && r.token) {
        sessionStorage.setItem(K_UNLOCK, r.token);
        $("#adGate").hidden = true;
        $("#adApp").hidden = false;
        $("#adPassInput").value = "";
        adBoot();
      } else {
        $("#adPassMsg").textContent = (r && r.error === "wrong password") ? "Wrong password. Try again." : "Couldn’t verify the password — check your connection and try again.";
        $("#adPassMsg").className = "msg show err";
      }
    } catch (err) {
      $("#adPassMsg").textContent = "Couldn’t reach the admin server — check your connection.";
      $("#adPassMsg").className = "msg show err";
    } finally {
      btn.disabled = false; btn.textContent = "Unlock";
    }
  }

  function adLock() {
    const tok = adminToken();
    if (tok) { try { jsonp({ action: "adminLogout", token: tok }).catch(() => {}); } catch (e) { /* ignore */ } }
    sessionStorage.removeItem(K_UNLOCK);
    $("#adGate").hidden = false;
    $("#adApp").hidden = true;
    $("#adPassInput").value = "";
    $("#adPassMsg").className = "msg";
  }

  function renderTasksEditor() {
    const wrap = $("#adTaskRows");
    const tasks = adSettings.tasks;
    if (!tasks.length) {
      wrap.innerHTML = '<p class="sub" style="padding:14px 0">No tasks — holders can submit right after verification. Add one above.</p>';
      return;
    }
    wrap.innerHTML = tasks.map((t, i) => {
      const isDiscord = t.type === "discord";
      const gid = String(t.guildId || "");
      const guild = adGuildById(gid);
      const joinOnly = isDiscord && gid && (!guild || adGuildJoinOnly(guild));
      const verifyOn = t.verify === false ? false : (joinOnly ? false : true);
      const noteText = !isDiscord ? "" : joinOnly
        ? (guild && guild.botIn === false
            ? "Join only (no role required) — the bot isn’t in this server."
            : (guild && guild.canManage === false
                ? "Join only (no role required) — no role permission in this server."
                : "Join only (no role required) — this server isn’t in your connected Discord list."))
        : (gid ? "" : "Pick a server to load its roles, or leave it empty for join-only (no role required).");
      return '<div class="task-edit" data-idx="' + i + '" data-guild-id="' + esc(gid) + '" data-guild-name="' + esc(t.guildName || "") + '">' +
        '<span class="tnum">' + String(i + 1).padStart(2, "0") + '</span>' +
        '<span class="tlabel tlabel-auto" aria-label="Task label">' + esc(autoTaskLabel(t.type, t.url, t.tagCount, { role: joinOnly ? "" : (t.role || "") })) + '</span>' +
        '<input class="input turl' + (isDiscord && !discordInviteUrl(t.url) ? " bad" : "") + '" type="url" value="' + esc(t.url) + '" placeholder="' + (isDiscord ? "Discord invite link (https://discord.gg/…)" : "https://x.com/…") + '" aria-label="' + (isDiscord ? "Discord invite link" : "Task link URL") + '" title="' + (isDiscord ? "Discord server invite link for this row" : "Task link URL") + '">' +
        '<span class="copy-hint discord-invite-warn" data-af="invitewarn"' + (isDiscord && !discordInviteUrl(t.url) ? "" : " hidden") + '>' + esc(isDiscord ? discordInviteWarningText(t.url) : "") + '</span>' +
        '<select class="input ttype" data-af="type" aria-label="Task type">' +
          TASK_TYPES.map((v) => '<option value="' + v + '"' + (t.type === v ? " selected" : "") + '>' + v + '</option>').join("") +
        '</select>' +
        '<select class="input tguild" data-af="guild" aria-label="Discord server"' + (isDiscord ? "" : " hidden") + '>' + adServerOptionsHtml(gid, t.guildName || "") + '</select>' +
        '<select class="input trole" data-af="role" multiple size="4" aria-label="Required Discord role" data-saved-role="' + esc(t.role || "") + '" data-saved-role-id="' + esc(t.roleId || "") + '"' + (isDiscord ? "" : " hidden") + (joinOnly ? " disabled" : "") + '>' + (joinOnly ? '<option value="">No role / join only</option>' : adRowRoleOptionsHtml(t)) + '</select>' +
        '<span class="copy-hint textnote" data-af="note" style="margin:0"' + (isDiscord ? "" : " hidden") + '>' + esc(noteText) + '</span>' +
        '<label class="tverifywrap" data-af="verifywrap"' + (isDiscord ? "" : " hidden") + '><input type="checkbox" class="tverify" data-af="verify"' + (verifyOn ? " checked" : "") + (joinOnly ? " disabled" : "") + '> Verify</label>' +
        '<div class="tbtns">' +
          '<button class="icon-btn" type="button" data-act="up" title="Move up" aria-label="Move up">↑</button>' +
          '<button class="icon-btn" type="button" data-act="down" title="Move down" aria-label="Move down">↓</button>' +
          '<button class="icon-btn danger" type="button" data-act="del" title="Remove" aria-label="Remove">✕</button>' +
        '</div>' +
      '</div>';
    }).join("");
    adInitTaskRows();
  }

  function renderProjectsEditor() {
    const wrap = $("#adProjectRows");
    const list = adSettings.projects || [];
    if (!list.length) {
      wrap.innerHTML = '<p class="sub" style="padding:14px 0">No projects yet. Add one above.</p>';
      return;
    }
    wrap.innerHTML = list.map((p, i) =>
      '<div class="project-block">' +
      '<div class="project-edit" data-idx="' + i + '" data-pid="' + esc(p.id) + '">' +
        '<input class="input pname" type="text" value="' + esc(p.name) + '" placeholder="Project name" aria-label="Project name">' +
        '<select class="input pstatus" aria-label="Project status">' +
          '<option value="live"' + (p.status === "live" ? " selected" : "") + '>Live</option>' +
          '<option value="soon"' + (p.status === "soon" ? " selected" : "") + '>Coming soon</option>' +
          '<option value="ended"' + (p.status === "ended" ? " selected" : "") + '>Ended</option>' +
        '</select>' +
        '<select class="input pspotmode" aria-label="Spot type">' +
          '<option value="both"' + (projectSpotMode(p) === "both" ? " selected" : "") + '>GTD &amp; FCFS</option>' +
          '<option value="gtd"' + (projectSpotMode(p) === "gtd" ? " selected" : "") + '>GTD only</option>' +
          '<option value="fcfs"' + (projectSpotMode(p) === "fcfs" ? " selected" : "") + '>FCFS only</option>' +
          '<option value="spot"' + (projectSpotMode(p) === "spot" ? " selected" : "") + '>Spot only</option>' +
        '</select>' +
        '<input class="input pgtdth pgtden" type="number" min="0" step="1" value="' + esc(p.gtdThreshold || 0) + '" placeholder="GTD min NFTs (0 = default)" aria-label="GTD threshold"' + (projectSpotMode(p) === "fcfs" || projectSpotMode(p) === "spot" ? " hidden" : "") + '>' +
        '<input class="input pfcfs_th pfcfsen" type="number" min="0" step="1" value="' + esc(p.fcfsThreshold || 0) + '" placeholder="FCFS min NFTs (0 = default)" aria-label="FCFS threshold"' + (projectSpotMode(p) === "gtd" || projectSpotMode(p) === "spot" ? " hidden" : "") + '>' +
        '<input class="input pgtd pgtden" type="number" min="0" step="1" value="' + esc(p.gtdCap) + '" placeholder="GTD cap (0 = ∞)" aria-label="GTD cap"' + (projectSpotMode(p) === "fcfs" || projectSpotMode(p) === "spot" ? " hidden" : "") + '>' +
        '<input class="input pfcfs pfcfsen" type="number" min="0" step="1" value="' + esc(p.fcfsCap) + '" placeholder="FCFS cap (0 = ∞)" aria-label="FCFS cap"' + (projectSpotMode(p) === "gtd" || projectSpotMode(p) === "spot" ? " hidden" : "") + '>' +
        '<input class="input pgtdpts pgtden" type="number" min="0" step="1" value="' + esc(p.gtdPoints || 0) + '" placeholder="GTD points (0 = off)" aria-label="GTD points required"' + (projectSpotMode(p) === "fcfs" || projectSpotMode(p) === "spot" ? " hidden" : "") + '>' +
        '<input class="input pfcfspts pfcfsen" type="number" min="0" step="1" value="' + esc(p.fcfsPoints || 0) + '" placeholder="FCFS points (0 = off)" aria-label="FCFS points required"' + (projectSpotMode(p) === "gtd" || projectSpotMode(p) === "spot" ? " hidden" : "") + '>' +
        '<input class="input pspotcap pspoton" type="number" min="0" step="1" value="' + esc(p.spotCap || 0) + '" placeholder="Spots count (0 = ∞)" aria-label="Spots count"' + (projectSpotMode(p) === "spot" ? "" : " hidden") + '>' +
        '<input class="input pspotth pspoton" type="number" min="0" step="1" value="' + esc(p.spotThreshold || 0) + '" placeholder="Min NFTs to qualify (0 = default)" aria-label="Spot threshold"' + (projectSpotMode(p) === "spot" ? "" : " hidden") + '>' +
        '<input class="input pspotpts pspoton" type="number" min="0" step="1" value="' + esc(p.spotPoints || 0) + '" placeholder="Points to qualify (0 = off)" aria-label="Spot points required"' + (projectSpotMode(p) === "spot" ? "" : " hidden") + '>' +
        '<input class="input psolmint" type="text" value="' + esc(p.solMint || "") + '" placeholder="Solana NFT mint / collection (optional, for Solana wallets)" aria-label="Solana NFT mint">' +
        '<div class="pburnwrap">' +
          '<label><input type="checkbox" class="pburnon"' + (p.burnEnabled ? " checked" : "") + '> Burn option</label>' +
          '<input class="input pburnpct" type="number" min="20" max="50" step="1" value="' + esc(p.burnPct || 30) + '" placeholder="Burn % (20-50)" aria-label="Burn percentage (20-50)">' +
          '<span class="copy-hint pburnhint" style="margin:0"></span>' +
        '</div>' +
        '<div class="pendwrap"><label class="copy-hint" style="margin:0 0 4px;display:block">Campaign ends</label>' + endPresetSelectHtml("pend", p.endAt || "") + '<input class="input pend" type="datetime-local" value="' + esc(p.endAt || "") + '" aria-label="Ends at" title="Ends at (leave empty for no end time)" style="margin-top:6px' + (p.endAt ? "" : ";display:none") + '"></div>' +
        '<div class="logo-pick"><input class="input plogo" type="text" value="' + esc(p.logo || "") + '" placeholder="Logo image URL or choose a file" aria-label="Logo image URL"><button class="btn btn-ghost btn-sm logo-choose" type="button">Choose image</button><input class="logo-file" type="file" accept="image/*" hidden><img class="logo-prev" alt="" ' + (p.logo ? 'src="' + esc(p.logo) + '"' : "hidden") + '></div>' +
        '<input class="input px" type="url" value="' + esc(p.xUrl || "") + '" placeholder="X profile link (https://x.com/…)" aria-label="X profile link">' +
        '<input class="input prt" type="url" value="' + esc(p.rtUrl || "") + '" placeholder="Retweet / pinned post link (https://x.com/…/status/…)" aria-label="Retweet link">' +
        '<input class="input purl" type="url" value="' + esc(p.url) + '" placeholder="Project website (optional)" aria-label="Project link">' +
        '<input class="input pdesc" type="text" value="' + esc(p.description) + '" placeholder="Short description" aria-label="Description">' +
        '<div class="pbtns"><button class="icon-btn danger" type="button" data-pact="del" title="Remove project" aria-label="Remove project">✕</button></div>' +
      '</div>' +
      '<div class="project-tasks">' +
        '<div class="pt-head"><span>Tasks for this project</span><span class="row" style="gap:6px"><button class="btn btn-ghost btn-sm" type="button" data-pact="addtask">+ Add task</button><button class="btn btn-ghost btn-sm" type="button" data-pact="adddiscordtask">+ Add Discord server</button></span></div>' +
        ((p.tasks || []).length ? (p.tasks || []).map((t, j) => {
          const isDiscord = t.type === "discord";
          const gid = String(t.guildId || "");
          const guild = adGuildById(gid);
          const joinOnly = isDiscord && gid && (!guild || adGuildJoinOnly(guild));
          const verifyOn = t.verify === false ? false : (joinOnly ? false : true);
          const noteText = !isDiscord ? "" : joinOnly
            ? (guild && guild.botIn === false
                ? "Join only (no role required) — the bot isn’t in this server."
                : (guild && guild.canManage === false
                    ? "Join only (no role required) — no role permission in this server."
                    : "Join only (no role required) — this server isn’t in your connected Discord list."))
            : (gid ? "" : "Pick a server to load its roles, or leave it empty for join-only (no role required).");
          return '<div class="ptask" data-tidx="' + j + '" data-guild-id="' + esc(gid) + '" data-guild-name="' + esc(t.guildName || "") + '">' +
            '<span class="ptlabel ptlabel-auto" aria-label="Task label">' + esc(autoTaskLabel(t.type, t.url, t.tagCount, { role: joinOnly ? "" : (t.role || "") })) + '</span>' +
            '<input class="input pturl' + (isDiscord && !discordInviteUrl(t.url) ? " bad" : "") + '" type="url" value="' + esc(t.url) + '" placeholder="' + (isDiscord ? "Discord invite link (https://discord.gg/…)" : "Link (https://x.com/…)") + '" aria-label="' + (isDiscord ? "Discord invite link" : "Task link") + '" title="' + (isDiscord ? "Discord server invite link for this row" : "Task link") + '">' +
            '<span class="copy-hint discord-invite-warn" data-af="invitewarn"' + (isDiscord && !discordInviteUrl(t.url) ? "" : " hidden") + '>' + esc(isDiscord ? discordInviteWarningText(t.url) : "") + '</span>' +
            '<select class="input pttype" data-af="type" aria-label="Task type">' +
              ['follow', 'like', 'repost', 'comment', 'tag', 'discord', 'telegram', 'other'].map((v) => '<option value="' + v + '"' + (t.type === v ? " selected" : "") + '>' + v + '</option>').join("") +
            '</select>' +
            '<select class="input ptguild" data-af="guild" aria-label="Discord server"' + (isDiscord ? "" : " hidden") + '>' + adServerOptionsHtml(gid, t.guildName || "") + '</select>' +
            '<select class="input ptrole" data-af="role" multiple size="4" aria-label="Required Discord role" data-saved-role="' + esc(t.role || "") + '" data-saved-role-id="' + esc(t.roleId || "") + '"' + (isDiscord ? "" : " hidden") + (joinOnly ? " disabled" : "") + '>' + (joinOnly ? '<option value="">No role / join only</option>' : adRowRoleOptionsHtml(t)) + '</select>' +
            '<span class="copy-hint ptextnote" data-af="note" style="margin:0"' + (isDiscord ? "" : " hidden") + '>' + esc(noteText) + '</span>' +
            '<label class="ptverifywrap" data-af="verifywrap"' + (isDiscord ? "" : " hidden") + '><input type="checkbox" class="ptverify" data-af="verify"' + (verifyOn ? " checked" : "") + (joinOnly ? " disabled" : "") + '> Verify</label>' +
            '<button class="icon-btn danger" type="button" data-pact="deltask" title="Remove task" aria-label="Remove task">✕</button>' +
          '</div>';
        }).join("") : '<p class="sub" style="margin:6px 0 0;font-size:13px">No extra tasks yet. Every project always asks holders to follow @' + esc(CONFIG.handle.replace(/^@+/, "")) + ' on X.</p>') +
      '</div>' +
      '</div>'
    ).join("");
    updateProjectBurnHints();
    adInitTaskRows();
  }

  function updateProjectBurnHints() {
    const gtdDef = Math.max(0, Math.floor(Number($("#adGtdThreshold") && $("#adGtdThreshold").value) || 0));
    const fcfsDef = Math.max(0, Math.floor(Number($("#adFcfsThreshold") && $("#adFcfsThreshold").value) || 0));
    $$("#adProjectRows .project-block").forEach((block) => {
      const row = block.querySelector(".project-edit");
      const hint = block.querySelector(".pburnhint");
      if (!row || !hint) return;
      const pct = Math.min(50, Math.max(20, Math.round(Number(row.querySelector(".pburnpct") && row.querySelector(".pburnpct").value) || 30)));
      const modeEl = row.querySelector(".pspotmode");
      const mode = modeEl ? String(modeEl.value || "both") : "both";
      if (mode === "spot") {
        const spotT = Math.max(0, Math.floor(Number(row.querySelector(".pspotth") && row.querySelector(".pspotth").value) || 0)) || (gtdDef || Number(adSettings.gtdThreshold) || 10);
        const sb = Math.max(1, Math.ceil(spotT * pct / 100));
        hint.textContent = pct + "% standalone burn (no need to hold the rest): Spot " + spotT + " → burn " + sb + ".";
        return;
      }
      const gtdT = Math.max(0, Math.floor(Number(row.querySelector(".pgtdth") && row.querySelector(".pgtdth").value) || 0)) || (gtdDef || Number(adSettings.gtdThreshold) || 10);
      const fcfsT = Math.max(0, Math.floor(Number(row.querySelector(".pfcfs_th") && row.querySelector(".pfcfs_th").value) || 0)) || (fcfsDef || Number(adSettings.fcfsThreshold) || 5);
      const gb = Math.max(1, Math.ceil(gtdT * pct / 100));
      const fb = Math.max(1, Math.ceil(fcfsT * pct / 100));
      if (mode === "gtd") { hint.textContent = pct + "% standalone burn (no need to hold the rest): GTD " + gtdT + " → burn " + gb + "."; return; }
      if (mode === "fcfs") { hint.textContent = pct + "% standalone burn (no need to hold the rest): FCFS " + fcfsT + " → burn " + fb + "."; return; }
      hint.textContent = pct + "% standalone burn (no need to hold the rest): GTD " + gtdT + " → burn " + gb + " · FCFS " + fcfsT + " → burn " + fb + ".";
    });
  }

  function readProjectsForm() {
    return $$("#adProjectRows .project-block").map((block, i) => {
      const row = block.querySelector(".project-edit");
      const tasks = $$(".ptask", block).map((tr, j) => {
        const ty = tr.querySelector(".pttype").value;
        const roleEl = tr.querySelector(".ptrole");
        const guildEl = tr.querySelector(".ptguild");
        const joinOnly = tr.dataset.rolesState === "join_only" || !!(roleEl && roleEl.disabled);
        const role = joinOnly ? "" : adRoleValue(roleEl).slice(0, 400);
        const roleId = joinOnly ? "" : Array.from((roleEl && roleEl.selectedOptions) || []).map((o) => o.getAttribute("data-role-id") || "").filter(Boolean).join(",");
        const verifyEl = tr.querySelector(".ptverify");
        const verify = verifyEl ? (!!verifyEl.checked && !verifyEl.disabled) : true;
        const rawUrl = tr.querySelector(".pturl").value.trim();
        const t = {
          id: (adSettings.projects[i] && adSettings.projects[i].tasks && adSettings.projects[i].tasks[j] && adSettings.projects[i].tasks[j].id) || ("ptask-" + Date.now() + "-" + i + "-" + j),
          label: autoTaskLabel(ty, rawUrl, 1, { role: role }),
          url: ty === "discord" ? (discordInviteUrl(rawUrl) || rawUrl) : rawUrl,
          type: ty
        };
        if (ty === "discord") {
          t.role = role;
          t.roleId = roleId;
          t.verify = verify;
          const gid = guildEl ? String(guildEl.value || "") : (tr.dataset.guildId || "");
          if (gid) {
            const opt = guildEl && guildEl.selectedIndex >= 0 ? guildEl.options[guildEl.selectedIndex] : null;
            t.guildId = gid;
            t.guildName = (opt && opt.dataset ? opt.dataset.guildName : "") || tr.dataset.guildName || (adGuildById(gid) || {}).name || gid;
          }
        }
        return t;
      }).filter((t) => t.label);
      return {
      id: row.dataset.pid || ("project-" + Date.now() + "-" + i),
      name: row.querySelector(".pname").value.trim(),
      status: row.querySelector(".pstatus").value,
      spotMode: (function () { const el = row.querySelector(".pspotmode"); const m = el ? String(el.value || "both").toLowerCase() : "both"; return (m === "gtd" || m === "fcfs" || m === "spot") ? m : "both"; })(),
      gtdCap: (function () { const el = row.querySelector(".pgtd"); return el && !el.hidden ? Math.max(0, Math.floor(Number(el.value) || 0)) : 0; })(),
      fcfsCap: (function () { const el = row.querySelector(".pfcfs"); return el && !el.hidden ? Math.max(0, Math.floor(Number(el.value) || 0)) : 0; })(),
      gtdThreshold: (function () { const el = row.querySelector(".pgtdth"); return el && !el.hidden ? Math.max(0, Math.floor(Number(el.value) || 0)) : 0; })(),
      fcfsThreshold: (function () { const el = row.querySelector(".pfcfs_th"); return el && !el.hidden ? Math.max(0, Math.floor(Number(el.value) || 0)) : 0; })(),
      gtdPoints: (function () { const el = row.querySelector(".pgtdpts"); return el && !el.hidden ? Math.max(0, Math.floor(Number(el.value) || 0)) : 0; })(),
      fcfsPoints: (function () { const el = row.querySelector(".pfcfspts"); return el && !el.hidden ? Math.max(0, Math.floor(Number(el.value) || 0)) : 0; })(),
      spotCap: Math.max(0, Math.floor(Number((row.querySelector(".pspotcap") || {}).value) || 0)),
      spotThreshold: Math.max(0, Math.floor(Number((row.querySelector(".pspotth") || {}).value) || 0)),
      spotPoints: Math.max(0, Math.floor(Number((row.querySelector(".pspotpts") || {}).value) || 0)),
      solMint: ((row.querySelector(".psolmint") || {}).value || "").trim(),
      burnEnabled: !!(row.querySelector(".pburnon") && row.querySelector(".pburnon").checked),
      burnPct: Math.min(50, Math.max(20, Math.round(Number(row.querySelector(".pburnpct") && row.querySelector(".pburnpct").value) || 30))),
      endAt: endValueFromPreset((row.querySelector(".pendpreset") ? row.querySelector(".pendpreset").value : "none"), row.querySelector(".pend") ? row.querySelector(".pend").value : ""),
      url: row.querySelector(".purl").value.trim(),
      description: row.querySelector(".pdesc").value.trim(),
      logo: row.querySelector(".plogo").value.trim(),
      xUrl: row.querySelector(".px").value.trim(),
      rtUrl: row.querySelector(".prt").value.trim(),
      tasks: tasks
      };
    }).filter((p) => p.name);
  }

  function renderSwapCollectionsEditor() {
    const wrap = $("#adSwapCollections");
    if (!wrap) return;
    const list = (adSettings && Array.isArray(adSettings.swapCollections)) ? adSettings.swapCollections : [];
    if (!list.length) {
      wrap.innerHTML = '<p class="sub" style="margin:0">No partner collections yet. BELIEF is always shown on the Swap page.</p>';
      return;
    }
    wrap.innerHTML = list.map((c, i) =>
      '<div class="project-block" data-cidx="' + i + '">' +
        '<div class="project-edit" style="margin-top:0">' +
          '<input class="input scname" type="text" value="' + esc(c.name || "") + '" placeholder="Collection name (e.g. Fancy)" aria-label="Collection name">' +
          '<input class="input scnft" type="text" value="' + esc(c.nftContract || "") + '" placeholder="NFT contract 0x…" aria-label="NFT contract">' +
          '<div class="logo-pick"><input class="input sclogo" type="text" value="' + esc(c.logo || "") + '" placeholder="Logo image URL or choose a file" aria-label="Collection logo URL"><button class="btn btn-ghost btn-sm logo-choose" type="button">Choose image</button><input class="logo-file" type="file" accept="image/*" hidden><img class="logo-prev" alt="" ' + (c.logo ? 'src="' + esc(c.logo) + '"' : "hidden") + '></div>' +
          '<input class="input scvault" type="text" value="' + esc(c.vaultContract || "") + '" placeholder="Vault contract 0x… (optional)" aria-label="Vault contract">' +
          '<input class="input sctier" type="text" value="' + esc(c.tierTrait || "Rarity") + '" placeholder="Tier trait name (Rarity)" aria-label="Tier trait">' +
          '<input class="input scrate" type="number" min="1" step="1" value="' + esc(c.upgradeRate || 3) + '" placeholder="Upgrade rate (3)" aria-label="Upgrade rate">' +
          '<label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ink-soft);font-family:var(--mono)"><input type="checkbox" class="scflip"' + (c.flipEnabled ? " checked" : "") + '> Flip enabled</label>' +
          '<input class="input scwinpct" type="number" min="1" max="95" step="1" value="' + esc(c.flipWinPct || 50) + '" placeholder="Flip win % (e.g. 50)" aria-label="Flip win percentage">' +
          '<label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ink-soft);font-family:var(--mono)"><input type="checkbox" class="scflippts"' + (c.flipPtsEnabled !== false ? " checked" : "") + '> Points flips (FlipVault V4)</label>' +
          '<div class="scflpwrap">' +
            '<input class="input scflplose" type="number" min="0" max="100" step="1" value="' + esc(c.flipPtsLosePct !== undefined ? c.flipPtsLosePct : 55) + '" placeholder="Lose %" aria-label="Lose percentage">' +
            '<input class="input scflp3" type="number" min="0" max="100" step="1" value="' + esc(c.flipPts3Pct !== undefined ? c.flipPts3Pct : 15) + '" placeholder="+3 pts %" aria-label="+3 points percentage">' +
            '<input class="input scflp6" type="number" min="0" max="100" step="1" value="' + esc(c.flipPts6Pct !== undefined ? c.flipPts6Pct : 12) + '" placeholder="+6 pts %" aria-label="+6 points percentage">' +
            '<input class="input scflp9" type="number" min="0" max="100" step="1" value="' + esc(c.flipPts9Pct !== undefined ? c.flipPts9Pct : 8) + '" placeholder="+9 pts %" aria-label="+9 points percentage">' +
            '<input class="input scflp12" type="number" min="0" max="100" step="1" value="' + esc(c.flipPts12Pct !== undefined ? c.flipPts12Pct : 6) + '" placeholder="+12 pts %" aria-label="+12 points percentage">' +
            '<input class="input scflp15" type="number" min="0" max="100" step="1" value="' + esc(c.flipPts15Pct !== undefined ? c.flipPts15Pct : 4) + '" placeholder="+15 pts %" aria-label="+15 points percentage">' +
            '<span class="scflptotal">Total: 100%</span>' +
          '</div>' +
          '<div class="logo-pick"><input class="input scfliplogo" type="text" value="' + esc(c.flipLogo || "") + '" placeholder="Flip coin logo URL or choose a file (optional — uses collection logo)" aria-label="Flip coin logo URL"><button class="btn btn-ghost btn-sm logo-choose" type="button">Choose image</button><input class="logo-file" type="file" accept="image/*" hidden><img class="logo-prev" alt="" ' + (c.flipLogo ? 'src="' + esc(c.flipLogo) + '"' : "hidden") + '></div>' +
          '<label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ink-soft);font-family:var(--mono)"><input type="checkbox" class="scenabled"' + (c.enabled !== false ? " checked" : "") + '> Enabled</label>' +
          '<div class="pbtns"><button class="icon-btn danger" type="button" data-sc-del title="Remove collection" aria-label="Remove collection">✕</button></div>' +
        '</div>' +
      '</div>'
    ).join("");
    updateSwapColPtsTotals();
  }

  function readPctFrom(row, sel, dflt) {
    const el = row.querySelector(sel);
    if (!el) return dflt;
    const n = Math.round(Number(el.value));
    if (!isFinite(n)) return dflt;
    return Math.max(0, Math.min(100, n));
  }
  function updateSwapColPtsTotals() {
    $$("#adSwapCollections .project-block").forEach((block) => {
      const row = block.querySelector(".project-edit") || block;
      const out = block.querySelector(".scflptotal");
      if (!out) return;
      const w = [readPctFrom(row, ".scflplose", 55), readPctFrom(row, ".scflp3", 15), readPctFrom(row, ".scflp6", 12), readPctFrom(row, ".scflp9", 8), readPctFrom(row, ".scflp12", 6), readPctFrom(row, ".scflp15", 4)];
      const total = w.reduce((a, b) => a + b, 0);
      const ok = total === 100 && flipPtsLoseHighest(w);
      out.textContent = "Points total: " + total + "%" + (total === 100 ? (flipPtsLoseHighest(w) ? " ✓" : " — lose % must be the highest") : " — must be 100%");
      out.className = "scflptotal" + (ok ? "" : " bad");
    });
  }
  function updateAdFlipPtsTotal() {
    const w = ["#adFlipPtsLosePct", "#adFlipPts3Pct", "#adFlipPts6Pct", "#adFlipPts9Pct", "#adFlipPts12Pct", "#adFlipPts15Pct"].map((sel) => {
      const el = $(sel);
      const n = Math.round(Number(el && el.value));
      return isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
    });
    const el = $("#adFlipPtsTotal");
    if (!el) return;
    const total = w.reduce((a, b) => a + b, 0);
    const ok = total === 100 && flipPtsLoseHighest(w);
    el.textContent = "Total: " + total + "%" + (total === 100 ? (flipPtsLoseHighest(w) ? " ✓" : " — lose % must be the highest") : " — must be 100%");
    el.className = "adflptotal" + (ok ? "" : " bad");
  }

  function readSwapCollectionsForm() {
    return $$("#adSwapCollections .project-block").map((block, i) => {
      const row = block;
      return {
        id: (adSettings && adSettings.swapCollections && adSettings.swapCollections[i] && adSettings.swapCollections[i].id) || ("swapcol-" + Date.now() + "-" + i),
        name: row.querySelector(".scname").value.trim(),
        nftContract: row.querySelector(".scnft").value.trim(),
        vaultContract: row.querySelector(".scvault").value.trim(),
        tierTrait: row.querySelector(".sctier").value.trim() || "Rarity",
        upgradeRate: Math.max(1, Math.floor(Number(row.querySelector(".scrate").value) || 3)),
        logo: row.querySelector(".sclogo").value.trim(),
        flipEnabled: !!(row.querySelector(".scflip") && row.querySelector(".scflip").checked),
        flipWinPct: Math.min(95, Math.max(1, Math.round(Number(row.querySelector(".scwinpct") && row.querySelector(".scwinpct").value) || 50))),
        flipPtsEnabled: !!(row.querySelector(".scflippts") && row.querySelector(".scflippts").checked),
        flipPtsLosePct: readPctFrom(row, ".scflplose", 55),
        flipPts3Pct: readPctFrom(row, ".scflp3", 15),
        flipPts6Pct: readPctFrom(row, ".scflp6", 12),
        flipPts9Pct: readPctFrom(row, ".scflp9", 8),
        flipPts12Pct: readPctFrom(row, ".scflp12", 6),
        flipPts15Pct: readPctFrom(row, ".scflp15", 4),
        flipLogo: row.querySelector(".scfliplogo") ? row.querySelector(".scfliplogo").value.trim() : "",
        enabled: !!(row.querySelector(".scenabled") && row.querySelector(".scenabled").checked)
      };
    }).filter((c) => c.name && c.nftContract);
  }

  function readSettingsForm() {
    const tasks = $$("#adTaskRows .task-edit").map((row, i) => {
      const ty = row.querySelector(".ttype").value;
      const roleEl = row.querySelector(".trole");
      const guildEl = row.querySelector(".tguild");
      const joinOnly = row.dataset.rolesState === "join_only" || !!(roleEl && roleEl.disabled);
      const role = joinOnly ? "" : adRoleValue(roleEl).slice(0, 400);
      const roleId = joinOnly ? "" : Array.from((roleEl && roleEl.selectedOptions) || []).map((o) => o.getAttribute("data-role-id") || "").filter(Boolean).join(",");
      const verifyEl = row.querySelector(".tverify");
      const verify = verifyEl ? (!!verifyEl.checked && !verifyEl.disabled) : true;
      const rawUrl = row.querySelector(".turl").value.trim();
      const t = {
        id: (adSettings.tasks[i] && adSettings.tasks[i].id) || ("task-" + Date.now() + "-" + i),
        label: autoTaskLabel(ty, rawUrl, 1, { role: role }),
        url: ty === "discord" ? (discordInviteUrl(rawUrl) || rawUrl) : rawUrl,
        type: ty
      };
      if (ty === "discord") {
        t.role = role;
        t.roleId = roleId;
        t.verify = verify;
        const gid = guildEl ? String(guildEl.value || "") : (row.dataset.guildId || "");
        if (gid) {
          const opt = guildEl && guildEl.selectedIndex >= 0 ? guildEl.options[guildEl.selectedIndex] : null;
          t.guildId = gid;
          t.guildName = (opt && opt.dataset ? opt.dataset.guildName : "") || row.dataset.guildName || (adGuildById(gid) || {}).name || gid;
        }
      }
      return t;
    }).filter((t) => t.label);
    return {
      fcfsThreshold: Math.max(0, Math.floor(Number($("#adFcfsThreshold").value) || 0)),
      gtdThreshold: Math.max(0, Math.floor(Number($("#adGtdThreshold").value) || 0)),
      pinnedTweetUrl: $("#adPinnedTweetUrl").value.trim(),
      pointsPerDay: Math.max(0, Number($("#adPointsPerDay").value) || 0),
      swapUpgrade: Math.max(1, Math.floor(Number($("#adSwapUpgrade").value) || 3)),
      note: $("#adNote").value.trim(),
      tasks: tasks,
      projects: readProjectsForm(),
      stakingContract: $("#adStakingContract").value.trim(),
      treasuryWallet: $("#adTreasuryWallet").value.trim(),
      ownerWallet: ($("#adOwnerWallet") ? $("#adOwnerWallet").value.trim() : (CONFIG.ownerWallet || "")),
      flipVault: $("#adFlipVault").value.trim(),
      flipPtsEnabled: !!($("#adFlipPtsEnabled") && $("#adFlipPtsEnabled").checked),
      flipPtsLosePct: readPctFrom(document, "#adFlipPtsLosePct", 55),
      flipPts3Pct: readPctFrom(document, "#adFlipPts3Pct", 15),
      flipPts6Pct: readPctFrom(document, "#adFlipPts6Pct", 12),
      flipPts9Pct: readPctFrom(document, "#adFlipPts9Pct", 8),
      flipPts12Pct: readPctFrom(document, "#adFlipPts12Pct", 6),
      flipPts15Pct: readPctFrom(document, "#adFlipPts15Pct", 4),
      swapCollections: readSwapCollectionsForm()
    };
  }

  function fillSettingsForm() {
    $("#adFcfsThreshold").value = adSettings.fcfsThreshold;
    $("#adGtdThreshold").value = adSettings.gtdThreshold;
    $("#adPinnedTweetUrl").value = adSettings.pinnedTweetUrl;
    if ($("#adPointsPerDay")) $("#adPointsPerDay").value = adSettings.pointsPerDay;
    if ($("#adSwapUpgrade")) $("#adSwapUpgrade").value = adSettings.swapUpgrade || 3;
    $("#adStakingContract").value = adSettings.stakingContract || "";
    if ($("#adTreasuryWallet")) $("#adTreasuryWallet").value = adSettings.treasuryWallet || "";
    if ($("#adOwnerWallet")) $("#adOwnerWallet").value = (typeof ownerWallet === "function" ? ownerWallet() : (adSettings.ownerWallet || CONFIG.ownerWallet || ""));
    if ($("#adFlipVault")) $("#adFlipVault").value = adSettings.flipVault || "";
    if ($("#adFlipPtsEnabled")) $("#adFlipPtsEnabled").checked = adSettings.flipPtsEnabled !== false;
    if ($("#adFlipPtsLosePct")) $("#adFlipPtsLosePct").value = adSettings.flipPtsLosePct !== undefined ? adSettings.flipPtsLosePct : 55;
    if ($("#adFlipPts3Pct")) $("#adFlipPts3Pct").value = adSettings.flipPts3Pct !== undefined ? adSettings.flipPts3Pct : 15;
    if ($("#adFlipPts6Pct")) $("#adFlipPts6Pct").value = adSettings.flipPts6Pct !== undefined ? adSettings.flipPts6Pct : 12;
    if ($("#adFlipPts9Pct")) $("#adFlipPts9Pct").value = adSettings.flipPts9Pct !== undefined ? adSettings.flipPts9Pct : 8;
    if ($("#adFlipPts12Pct")) $("#adFlipPts12Pct").value = adSettings.flipPts12Pct !== undefined ? adSettings.flipPts12Pct : 6;
    if ($("#adFlipPts15Pct")) $("#adFlipPts15Pct").value = adSettings.flipPts15Pct !== undefined ? adSettings.flipPts15Pct : 4;
    updateAdFlipPtsTotal();
    $("#adNote").value = adSettings.note;
    renderProjectsEditor();
    renderSwapCollectionsEditor();
    renderTasksEditor();
    updateConfigOut();
  }

  function updateConfigOut() {
    const out = $("#adConfigOut");
    if (out) out.value = JSON.stringify(readSettingsForm(), null, 2);
  }

  async function adLoadSettings() {
    if (CONFIG.endpoint) {
      try {
        const r = await jsonp({ action: "getSettings" });
        if (r && r.ok && r.settings) {
          adSettings = normalizeSettings(r.settings);
          writeLocal(K_SETTINGS, adSettings);
          return;
        }
      } catch {
        adMsg("Couldn’t read settings from the endpoint — showing local copy.", "warn");
      }
    }
    adSettings = normalizeSettings(readLocal(K_SETTINGS, null));
  }

  async function adSaveSettings() {
    const s = readSettingsForm();
    const missingInv = [];
    (s.tasks || []).forEach((t, i) => { if (t.type === "discord" && !discordInviteUrl(t.url)) missingInv.push("task " + (i + 1)); });
    (s.projects || []).forEach((p, pi) => { (p.tasks || []).forEach((t, ti) => { if (t.type === "discord" && !discordInviteUrl(t.url)) missingInv.push((p.name || ("project " + (pi + 1))) + " task " + (ti + 1)); }); });
    if (missingInv.length) {
      adMsg("Add a Discord invite link so users can join: " + missingInv.join(", ") + ".", "err");
      const bad = $("#adTaskRows .task-edit .turl.bad, #adProjectRows .ptask .pturl.bad");
      if (bad) { try { bad.focus(); } catch (e) {} }
      return;
    }
    if (s.gtdThreshold < s.fcfsThreshold) {
      adMsg("GTD threshold should be greater than or equal to the FCFS threshold.", "err");
      return;
    }
    const gw = [s.flipPtsLosePct, s.flipPts3Pct, s.flipPts6Pct, s.flipPts9Pct, s.flipPts12Pct, s.flipPts15Pct];
    if (s.flipPtsEnabled && !flipPtsPctsValid(gw)) {
      adMsg("BELIEF flip points percentages must total exactly 100% (currently " + gw.reduce((a, b) => a + Number(b || 0), 0) + "%).", "err");
      return;
    }
    if (s.flipPtsEnabled && !flipPtsLoseHighest(gw)) {
      adMsg("BELIEF flip points: lose % must be at least as high as every points tier.", "err");
      return;
    }
    for (let ci = 0; ci < s.swapCollections.length; ci++) {
      const c = s.swapCollections[ci];
      if (c.flipPtsEnabled === false) continue;
      const cw = [c.flipPtsLosePct, c.flipPts3Pct, c.flipPts6Pct, c.flipPts9Pct, c.flipPts12Pct, c.flipPts15Pct];
      if (!flipPtsPctsValid(cw)) {
        adMsg("Flip points percentages for " + (c.name || "collection") + " must total exactly 100% (currently " + cw.reduce((a, b) => a + Number(b || 0), 0) + "%).", "err");
        return;
      }
      if (!flipPtsLoseHighest(cw)) {
        adMsg("Flip points for " + (c.name || "collection") + ": lose % must be at least as high as every points tier.", "err");
        return;
      }
    }
    adSettings = s;
    currentSettings = s;
    _settingsCacheAt = 0;
    _statsCacheAt = 0;
    try { if (EVM.test(String(s.ownerWallet || "").trim())) localStorage.setItem("belief_owner_wallet", String(s.ownerWallet).trim()); } catch (e) {}
    writeLocal(K_SETTINGS, s);
    updateConfigOut();
    if (!CONFIG.endpoint) {
      adMsg("Saved in this browser (localStorage). Download config JSON below to publish the rules to visitors.", "ok");
      return;
    }
    const btn = $("#adSaveBtn");
    btn.disabled = true;
    btn.textContent = "Saving…";
    adMsg("Saving to Apps Script…", "ok");
    try {
      const saveRes = await backendAction({ action: "saveSettings", token: adminToken(), settings: s }, 60000);
      if (saveRes && saveRes.ok === false) throw new Error(saveRes.error || "Save rejected by the backend.");
      if (saveRes && saveRes.push) {
        if (saveRes.push.ok && (saveRes.push.total || 0) > 0) adMsg("Saved. Notification sent to " + (saveRes.push.sent || 0) + " of " + (saveRes.push.total || 0) + " device" + ((saveRes.push.total || 0) === 1 ? "" : "s") + ".", "ok");
        else if (saveRes.push.ok) adMsg("Saved. No push subscribers yet — visitors must tap the 🔔 bell to enable notifications.", "warn");
        else adMsg("Saved, but push failed: " + (saveRes.push.error || "unknown error"), "warn");
      }
      await new Promise((r) => setTimeout(r, 350));
      let ok = false;
      try {
        const r = await jsonp({ action: "getSettings" });
        if (r && r.ok && r.settings && Number(r.settings.fcfsThreshold) === Number(s.fcfsThreshold) && Array.isArray(r.settings.tasks) && r.settings.tasks.length === s.tasks.length && Array.isArray(r.settings.projects) && r.settings.projects.length === s.projects.length) ok = true;
      } catch {}
      adMsg(ok ? "Saved to the backend." : "Sent to the backend, but couldn’t confirm the save. Refresh to verify.", ok ? "ok" : "warn");
    } catch (err) {
      adMsg("Save failed — " + (err && err.message ? err.message : "check your connection and try again."), "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save settings";
    }
  }

  /* ---------- GTD / FCFS classification (Admin only) ----------
     Determines a claim's category from the project's own requirements and the
     claimant's verified NFT count / points. Used when a claim record has no
     stored tier (or is still marked "spot" on a GTD/FCFS project). */
  function adClaimCategory(c) {
    if (!c) return "spot";
    const t = String(c.tier || "").toLowerCase();
    if (t === "gtd" || t === "fcfs" || t === "spot") {
      if (t !== "spot" || c.tierChosen) return t;
    }
    const list = (adSettings && Array.isArray(adSettings.projects)) ? adSettings.projects : [];
    const p = list.find((x) => x && String(x.id || "") === String(c.project || "belief"));
    const mode = projectSpotMode(p || {});
    if (mode === "spot") return "spot";
    if (mode === "gtd") return "gtd";
    if (mode === "fcfs") return "fcfs";
    const th = projectThresholds(p || {});
    const n = Number(c.nftCount) || 0;
    const pts = Number(c.points) || 0;
    const gtdPts = Number(p && p.gtdPoints) || 0;
    const fcfsPts = Number(p && p.fcfsPoints) || 0;
    if (n >= th.gtd || (gtdPts > 0 && pts >= gtdPts)) return "gtd";
    if (n >= th.fcfs || (fcfsPts > 0 && pts >= fcfsPts)) return "fcfs";
    // A submitted claim was eligible at claim time; fall back to FCFS rather than "Spot".
    return t === "gtd" ? "gtd" : "fcfs";
  }
  async function adAutoClassifyClaims() {
    let changed = 0;
    const updates = [];
    (adClaims || []).forEach((c) => {
      if (!c || c.tierChosen) return;
      const cat = adClaimCategory(c);
      if (cat !== c.tier) {
        c.tier = cat;
        changed++;
        updates.push(c);
      }
    });
    if (!changed) return;
    writeLocal(K_CLAIMS, adClaims);
    if (!CONFIG.endpoint) return;
    // Persist the automatic classification so it survives an admin refresh.
    for (const c of updates) {
      try {
        await postToBackend({ action: "updateClaim", token: adminToken(), wallet: c.wallet, project: c.project || "belief", id: c.claimId || c.id || "", status: c.status, tier: c.tier });
      } catch (e) { /* keep local classification if backend rejects */ }
    }
  }

  function normalizeClaims(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.map((c, i) => ({
      id: c.id || c.wallet || ("row-" + i),
      timestamp: c.timestamp || "",
      xHandle: c.xHandle || c.handle || "",
      wallet: c.wallet || "",
      nftCount: Number(c.nftCount != null ? c.nftCount : c.count) || 0,
      tier: String(c.tier || "").toLowerCase(),
      tierChosen: (String(c.tierChosen || "") === "1" || c.tierChosen === true || c.tierChosen === "true"),
      points: Number(c.points) || 0,
      pointsUsed: Number(c.pointsUsed != null ? c.pointsUsed : c.pointsSpent) || 0,
      burnCount: Number(c.burnCount) || 0,
      status: String(c.status || "pending").toLowerCase(),
      tasks: Array.isArray(c.tasks) ? c.tasks.join(", ") : String(c.tasks || ""),
      source: c.source || "",
      userAgent: c.userAgent || "",
      project: c.project || "belief",
      projectName: c.projectName || c.project || "belief",
      tokenIds: String(c.tokenIds || ""),
      chain: String(c.chain || "evm").toLowerCase() === "solana" ? "solana" : "evm",
      claimId: c.id || ""
    }));
  }

  async function adLoadClaims() {
    if (CONFIG.endpoint) {
      try {
        const r = await adminApi({ action: "listClaims" });
        if (r && r.ok && Array.isArray(r.claims)) {
          adClaims = normalizeClaims(r.claims);
          await adAutoClassifyClaims();
          writeLocal(K_CLAIMS, adClaims);
          adPopulateProjectFilter();
          if (typeof adPopulateRaffleProjects === "function") adPopulateRaffleProjects();
          return;
        }
        if (r && r.ok === false && r.error) adMsg("Backend rejected the claims read: " + r.error, "err");
      } catch {
        adMsg("Couldn’t read claims from the endpoint — showing local copy.", "warn");
      }
    }
    adClaims = normalizeClaims(readLocal(K_CLAIMS, []));
    await adAutoClassifyClaims();
    adPopulateProjectFilter();
  }

  function adPopulateProjectFilter() {
    const sel = $("#adProjectFilter");
    if (!sel) return;
    const cur = sel.value;
    const map = {};
    const list = (adSettings && Array.isArray(adSettings.projects)) ? adSettings.projects : [];
    list.forEach((p) => { if (p && p.id) map[p.id] = p.name || p.id; });
    (adClaims || []).forEach((c) => {
      const pid = c.project || "belief";
      if (!map[pid]) map[pid] = c.projectName || pid;
    });
    sel.innerHTML = '<option value="">All projects</option>' + Object.keys(map).map((id) => '<option value="' + esc(id) + '">' + esc(map[id]) + '</option>').join("");
    if (cur && map[cur]) sel.value = cur;
  }

  function filteredClaims() {
    const q = $("#adSearchInput").value.trim().toLowerCase();
    const tf = $("#adTierFilter").value;
    const pf = $("#adProjectFilter") ? $("#adProjectFilter").value : "";
    const sf = $("#adStatusFilter").value;
    return adClaims.filter((c) => {
      if (tf && adClaimCategory(c) !== tf) return false;
      if (pf && String(c.project || "belief") !== String(pf)) return false;
      if (sf && c.status !== sf) return false;
      if (q && !(String(c.xHandle).toLowerCase().includes(q) || String(c.wallet).toLowerCase().includes(q) || String(c.projectName || c.project || "").toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  }

  function fmtTime(ts) {
    if (!ts) return "—";
    const d = new Date(ts);
    if (isNaN(d)) return String(ts);
    return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function adProjectTiers(pid) {
    const list = (adSettings && Array.isArray(adSettings.projects)) ? adSettings.projects : [];
    const p = list.find((x) => x && String(x.id || "") === String(pid || "belief"));
    const mode = projectSpotMode(p || {});
    if (mode === "spot") return { gtd: false, fcfs: false, spot: true, mode: mode };
    if (mode === "gtd") return { gtd: true, fcfs: false, spot: false, mode: mode };
    if (mode === "fcfs") return { gtd: false, fcfs: true, spot: false, mode: mode };
    return { gtd: true, fcfs: true, spot: false, mode: mode };
  }
  function adTierCell(c) {
    const pt = adProjectTiers(c.project);
    const cat = adClaimCategory(c);
    if (pt.spot) return '<span class="tier-pill spot">SPOT</span>';
    const single = pt.gtd && !pt.fcfs ? "gtd" : (!pt.gtd && pt.fcfs ? "fcfs" : "");
    if (single) return '<span class="tier-pill ' + single + '">' + single.toUpperCase() + '</span>';
    const label = cat === "gtd" ? "GTD" : cat === "fcfs" ? "FCFS" : "SPOT";
    return '<button class="tier-pick-btn' + (cat === "gtd" || cat === "fcfs" ? " chosen " + esc(cat) : "") + '" type="button" data-ad-tier="1" data-claim-id="' + esc(c.claimId || c.id || "") + '" data-wallet="' + esc(c.wallet) + '" data-project="' + esc(c.project || "") + '">' + esc(label) + '</button>';
  }
  function adClaimKey(c) {
    return String(c.claimId || c.id || (String(c.wallet || "") + "|" + String(c.project || "belief")));
  }
  function adClaimSig(c) {
    return [c.status || "", c.tier || "", c.tierChosen || "", c.xHandle || "", c.wallet || "", c.nftCount || "", c.points || 0, c.chain || "", c.timestamp || "", c.project || ""].join("|");
  }
  function adClaimRowHtml(c) {
    const status = ["pending", "approved", "removed"].indexOf(c.status) >= 0 ? c.status : "pending";
    const walletEsc = esc(c.wallet);
    const idAttr = ' data-claim-id="' + esc(c.claimId || c.id) + '" data-project="' + esc(c.project || "") + '"';
    return '<tr data-claim-row="' + esc(adClaimKey(c)) + '" data-claim-sig="' + esc(adClaimSig(c)) + '">' +
      '<td class="time">' + esc(fmtTime(c.timestamp)) + '</td>' +
      '<td><b>' + esc(c.projectName || c.project || "—") + '</b></td>' +
      '<td><b>' + esc(c.xHandle || "—") + '</b></td>' +
      '<td class="wallet" title="' + walletEsc + '">' + (c.chain === "solana" ? '<span class="tier-pill spot" style="margin-right:6px">SOL</span>' : '<span class="tier-pill" style="margin-right:6px">EVM</span>') + esc(c.wallet) + '</td>' +
      '<td><b>' + esc(c.nftCount) + '</b></td>' +
      '<td>' + adTierCell(c) + '</td>' +
      '<td><span class="status-pill ' + status + '">' + (status === "approved" ? "Approved · " + esc((adClaimCategory(c) || "").toUpperCase()) : status) + '</span>' +
        (status === "approved" ? '<span class="approved-badge">Approved for ' + esc(adClaimCategory(c).toUpperCase()) + '</span>' : '') + '</td>' +
      '<td><div class="row-actions">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-status="approved" data-wallet="' + walletEsc + '"' + idAttr + (status === "approved" ? " disabled" : "") + '>Approve</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-status="removed" data-wallet="' + walletEsc + '"' + idAttr + (status === "removed" ? " disabled" : "") + '>Remove</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-status="pending" data-wallet="' + walletEsc + '"' + idAttr + (status === "pending" ? " disabled" : "") + '>Pending</button>' +
      '</div></td>' +
    '</tr>';
  }
  function adRenderClaimsMeta() {
    const rows = filteredClaims();
    const total = adClaims.length;
    const tab = $("#adClaimCountTab"); if (tab) tab.textContent = total ? "(" + total + ")" : "";
    const meta = $("#adClaimsMeta");
    if (meta) meta.textContent = rows.length + " of " + total + " claim" + (total === 1 ? "" : "s") + " · " + adClaims.filter((c) => c.status === "pending").length + " pending";
  }
  /* Update just one row (or remove it if it no longer matches the active
     search/filter). Scroll position, search box and filter stay untouched. */
  function adSyncClaimRow(c) {
    const body = $("#adClaimsBody");
    if (!body) return;
    const key = adClaimKey(c);
    const rows = filteredClaims();
    const idx = rows.findIndex((x) => adClaimKey(x) === key);
    let tr = null;
    const trs = body.querySelectorAll("tr[data-claim-row]");
    for (let i = 0; i < trs.length; i++) { if (trs[i].getAttribute("data-claim-row") === key) { tr = trs[i]; break; } }
    if (idx < 0) {
      if (tr) tr.remove();
      adRenderClaimsMeta();
      if (!rows.length) renderClaims();
      return;
    }
    const tmp = document.createElement("tbody");
    tmp.innerHTML = adClaimRowHtml(c);
    const newTr = tmp.firstElementChild;
    if (!newTr) return;
    if (tr) {
      if (tr.getAttribute("data-claim-sig") !== adClaimSig(c)) tr.replaceWith(newTr);
    } else {
      const ordered = body.querySelectorAll("tr[data-claim-row]");
      const after = ordered[idx] || null;
      if (after) body.insertBefore(newTr, after); else body.appendChild(newTr);
    }
    const emptyRow = body.querySelector("tr.empty-row");
    if (emptyRow) emptyRow.remove();
    adRenderClaimsMeta();
  }
  function adPatchAllClaimRows() {
    const body = $("#adClaimsBody");
    if (!body) { renderClaims(); return; }
    const rows = filteredClaims();
    const existingKeys = Array.from(body.querySelectorAll("tr[data-claim-row]")).map((tr) => tr.getAttribute("data-claim-row"));
    const wantedKeys = rows.map((c) => adClaimKey(c));
    if (existingKeys.length !== wantedKeys.length || existingKeys.some((k, i) => k !== wantedKeys[i])) { renderClaims(); return; }
    rows.forEach((c) => {
      const key = adClaimKey(c);
      const tr = body.querySelector('tr[data-claim-row="' + (window.CSS && CSS.escape ? CSS.escape(key) : key.replace(/"/g, '\\"')) + '"]');
      if (!tr) return;
      if (tr.getAttribute("data-claim-sig") === adClaimSig(c)) return;
      const tmp = document.createElement("tbody");
      tmp.innerHTML = adClaimRowHtml(c);
      const newTr = tmp.firstElementChild;
      if (newTr) tr.replaceWith(newTr);
    });
    adRenderClaimsMeta();
  }
  async function adRefreshClaimsSoft() {
    if (CONFIG.endpoint) {
      try {
        const r = await adminApi({ action: "listClaims" });
        if (r && r.ok && Array.isArray(r.claims)) {
          adClaims = normalizeClaims(r.claims);
          await adAutoClassifyClaims();
          writeLocal(K_CLAIMS, adClaims);
          adPopulateProjectFilter();
          if (typeof adPopulateRaffleProjects === "function") adPopulateRaffleProjects();
          adPatchAllClaimRows();
          return;
        }
        if (r && r.ok === false && r.error) adMsg("Backend rejected the claims read: " + r.error, "err");
      } catch (e) {
        adMsg("Couldn’t read claims from the endpoint — showing local copy.", "warn");
      }
    }
    adClaims = normalizeClaims(readLocal(K_CLAIMS, []));
    await adAutoClassifyClaims();
    adPopulateProjectFilter();
    adPatchAllClaimRows();
  }
  async function adPickTierFor(claimId, wallet, project) {
    const c = adClaims.find((x) => (claimId && String(x.claimId) === String(claimId)) || (String(x.wallet).toLowerCase() === String(wallet).toLowerCase() && (x.project || "belief") === (project || "belief")));
    if (!c) return;
    const pt = adProjectTiers(c.project);
    if (pt.spot) { adMsg("This project uses Spot only — no tier to pick.", "ok"); return; }
    openTierModal({
      title: "Pick the spot type",
      sub: "Mark " + (c.xHandle || shortAddr(c.wallet)) + " as GTD or FCFS.",
      allowGtd: pt.gtd, allowFcfs: pt.fcfs,
      onPick: async (tier) => {
        const prevTier = c.tier, prevChosen = c.tierChosen;
        c.tier = tier; c.tierChosen = true;
        adSyncClaimRow(c);
        writeLocal(K_CLAIMS, adClaims);
        if (!CONFIG.endpoint) { adMsg("Marked " + tier.toUpperCase() + " (local demo mode).", "ok"); return; }
        try {
          await postToBackend({ action: "updateClaim", token: adminToken(), wallet: wallet, project: project || c.project || "belief", id: claimId || c.claimId || "", status: c.status, tier: tier });
          await new Promise((r) => setTimeout(r, 250));
          adSyncClaimRow(c);
          adMsg("Marked " + tier.toUpperCase() + ".", "ok");
        } catch (err) {
          c.tier = prevTier; c.tierChosen = prevChosen;
          adSyncClaimRow(c);
          adMsg("Couldn’t update the tier — check your connection.", "err");
        }
      }
    });
  }

  function renderClaims() {
    const rows = filteredClaims();
    const body = $("#adClaimsBody");
    const total = adClaims.length;
    adRenderClaimsMeta();
    if (!rows.length) {
      body.innerHTML = '<tr class="empty-row"><td colspan="8">' +
        (total ? "No claims match these filters." : "No claims yet. Submitted claims will appear here.") + '</td></tr>';
      return;
    }
    body.innerHTML = rows.map((c) => adClaimRowHtml(c)).join("");
  }

  async function setClaimStatus(wallet, status, project, claimId) {
    const c = adClaims.find((x) => (claimId && String(x.claimId) === String(claimId)) || (String(x.wallet).toLowerCase() === String(wallet).toLowerCase() && (x.project || "belief") === (project || "belief")));
    if (!c) return;
    const prev = c.status;
    c.status = status;
    // Keep the visitor-side local claim cache (belief_v2_claims) in sync so the
    // same browser's verify() local duplicate check reflects approval immediately.
    try {
      const localList = localClaims();
      let changed = false;
      for (let i = 0; i < localList.length; i++) {
        const lc = localList[i];
        if (!lc) continue;
        const sameId = claimId && String(lc.id || "") === String(claimId);
        const sameWallet = String(lc.wallet || "").toLowerCase() === String(wallet || c.wallet || "").toLowerCase() &&
          (lc.project || "belief") === (project || c.project || "belief");
        if (sameId || sameWallet) { lc.status = status; changed = true; }
      }
      if (changed) writeLocal(K_CLAIMS, localList);
    } catch (e) { /* ignore */ }
    writeLocal(K_CLAIMS, adClaims);
    adSyncClaimRow(c);
    if (!CONFIG.endpoint) {
      adMsg("Claim marked " + status + " (local demo mode).", "ok");
      return;
    }
    try {
      await postToBackend({ action: "updateClaim", token: adminToken(), wallet: wallet, project: project || (c && c.project) || "belief", id: claimId || (c && c.claimId) || "", status: status });
      await new Promise((r) => setTimeout(r, 250));
      adSyncClaimRow(c);
      adMsg("Claim marked " + status + ".", "ok");
    } catch (err) {
      c.status = prev;
      adSyncClaimRow(c);
      adMsg("Couldn’t update the claim — check your connection.", "err");
    }
  }

  function adDiscordMsg(text, kind) {
    const n = $("#adDiscordMsg");
    if (!n) return;
    n.textContent = text || "";
    n.className = "msg" + (text ? " show " + (kind || "ok") : "");
    if (text) n.style.marginTop = "0";
  }
  let _adDiscordOAuthReady = false;
  { const ru = $("#adDiscordRecommendedUrl"); if (ru) ru.textContent = location.origin + "/"; }
  function adDiscordErrHtml(r) {
    const msg = (r && r.error) || "Something went wrong.";
    if (r && r.inviteUrl) return esc(msg) + ' <a href="' + esc(r.inviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot to this server ↗</a>' + (r.adminInviteUrl ? ' · <a href="' + esc(r.adminInviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot with Administrator ↗</a>' : '');
    return esc(msg);
  }
  let _adDiscordGuilds = [];
  let _adDiscordChannels = [];
  let _adDiscordDiag = null;
  let _adDiscordRoles = [];
  let _adRoleTickets = [];
  let _adGuildRolesCache = {};
  let _adGuildRolePromises = {};
  function adGuildById(gid) {
    gid = String(gid || "");
    if (!gid) return null;
    return (_adDiscordGuilds || []).find((g) => String(g.id) === gid) || null;
  }
  function adGuildJoinOnly(g) { return !g || g.botIn === false || g.canManage === false; }
  function adRoleCsv(v) { return String(v || "").split(",").map((x) => x.trim()).filter(Boolean); }
  function adRoleValue(el) {
    if (!el) return "";
    if (el.multiple) return Array.from(el.selectedOptions || []).map((o) => o.value).filter(Boolean).join(",");
    return (el.value || "").trim();
  }
  function adReadGuildRoles(gid) {
    gid = String(gid || "");
    if (!gid) return null;
    if (_adGuildRolesCache[gid] && _adGuildRolesCache[gid].status === "ok") return _adGuildRolesCache[gid].roles;
    try {
      const raw = JSON.parse(localStorage.getItem("belief_dc_roles_" + gid) || "null");
      if (Array.isArray(raw) && raw.length) {
        _adGuildRolesCache[gid] = { status: "ok", roles: raw };
        return raw;
      }
    } catch (e) {}
    return null;
  }
  function adRoleOptionsForRow(selectedCsv, selectedIdCsv, roles) {
    const vals = adRoleCsv(selectedCsv);
    const ids = adRoleCsv(selectedIdCsv).map((x) => x.toLowerCase());
    const want = vals.map((x) => x.toLowerCase());
    const list = Array.isArray(roles) ? roles : [];
    const roleIds = list.map((r) => String(r.id).toLowerCase());
    const names = list.map((r) => String(r.name).toLowerCase());
    let html = '<option value="">No role / join only</option>';
    list.forEach((ro) => {
      const picked = ids.indexOf(String(ro.id).toLowerCase()) >= 0 || want.indexOf(String(ro.name).toLowerCase()) >= 0;
      html += '<option value="' + esc(ro.name) + '" data-role-id="' + esc(ro.id) + '"' + (picked ? " selected" : "") + '>' + esc(ro.name) + '</option>';
    });
    vals.forEach((v, idx) => {
      if (roleIds.indexOf(v.toLowerCase()) < 0 && names.indexOf(v.toLowerCase()) < 0) {
        const rid = ids[idx] || "";
        html += '<option value="' + esc(v) + '"' + (rid ? ' data-role-id="' + esc(rid) + '"' : "") + ' selected>' + esc(v) + '</option>';
      }
    });
    return html;
  }
  function adRowRoleOptionsHtml(t) {
    const gid = String((t && t.guildId) || "");
    const guild = adGuildById(gid);
    if (gid && guild && adGuildJoinOnly(guild)) return '<option value="">No role / join only</option>';
    const roles = gid ? (adReadGuildRoles(gid) || []) : [];
    return adRoleOptionsForRow((t && t.role) || "", (t && t.roleId) || "", roles);
  }
  function adServerOptionsHtml(selectedId, selectedName) {
    selectedId = String(selectedId || "");
    const list = _adDiscordGuilds || [];
    let html = '<option value="">' + (list.length ? "— Choose a server —" : "— Connect Discord to list servers —") + '</option>';
    let found = false;
    list.forEach((g) => {
      const joinOnly = adGuildJoinOnly(g);
      const label = String(g.name || g.id) + (g.botIn === false ? " (join only — bot not in server)" : (g.canManage === false ? " (join only — no role permission)" : ""));
      if (String(g.id) === selectedId) found = true;
      html += '<option value="' + esc(g.id) + '" data-guild-name="' + esc(g.name || g.id) + '"' + (joinOnly ? ' data-join-only="1"' : "") + (String(g.id) === selectedId ? " selected" : "") + '>' + esc(label) + '</option>';
    });
    if (selectedId && !found) {
      html += '<option value="' + esc(selectedId) + '" data-guild-name="' + esc(selectedName || selectedId) + '" selected>' + esc(selectedName || ("Server " + selectedId)) + ' (saved)</option>';
    }
    return html;
  }
  function adSetRowJoinOnly(row, message) {
    row.dataset.rolesState = "join_only";
    const roleEl = row.querySelector('[data-af="role"]');
    const verifyEl = row.querySelector('[data-af="verify"]');
    const vwrap = row.querySelector('[data-af="verifywrap"]');
    const note = row.querySelector('[data-af="note"]');
    if (roleEl) { roleEl.innerHTML = '<option value="">No role / join only</option>'; roleEl.value = ""; roleEl.disabled = true; }
    if (verifyEl) { verifyEl.checked = false; verifyEl.disabled = true; }
    if (vwrap) vwrap.hidden = false;
    if (note) { note.hidden = false; note.textContent = message || "Join only (no role required) — the bot isn’t connected to this server or can’t assign roles here."; }
  }
  function adSetRowRolesUi(row, gid, state) {
    const roleEl = row.querySelector('[data-af="role"]');
    const verifyEl = row.querySelector('[data-af="verify"]');
    const vwrap = row.querySelector('[data-af="verifywrap"]');
    const note = row.querySelector('[data-af="note"]');
    const guild = adGuildById(gid);
    if (!gid) {
      row.dataset.rolesState = "none";
      const savedRole = roleEl ? (roleEl.dataset.savedRole || "") : "";
      const savedRoleId = roleEl ? (roleEl.dataset.savedRoleId || "") : "";
      if (roleEl) { roleEl.innerHTML = adRoleOptionsForRow(savedRole, savedRoleId, []); roleEl.disabled = false; }
      if (verifyEl) verifyEl.disabled = false;
      if (vwrap) vwrap.hidden = false;
      if (note) { note.hidden = false; note.textContent = "Pick a server to load its roles, or leave it empty for join-only (no role required)."; }
      return;
    }
    if (!guild) { adSetRowJoinOnly(row, "Join only (no role required) — this server isn’t in your connected Discord list."); return; }
    if (adGuildJoinOnly(guild)) {
      adSetRowJoinOnly(row, guild.botIn === false
        ? "Join only (no role required) — the bot isn’t in this server, so no role can be checked."
        : "Join only (no role required) — you don’t have role permission in this server.");
      return;
    }
    if (state === "loading") {
      row.dataset.rolesState = "loading";
      if (roleEl) { roleEl.innerHTML = '<option value="">Loading roles…</option>'; roleEl.disabled = true; }
      if (verifyEl) verifyEl.disabled = true;
      if (vwrap) vwrap.hidden = false;
      if (note) { note.hidden = false; note.textContent = "Loading roles for this server…"; }
      return;
    }
    if (state === "error") { adSetRowJoinOnly(row, "Join only (no role required) — couldn’t load roles for this server."); return; }
    row.dataset.rolesState = "ok";
    const roles = adReadGuildRoles(gid) || [];
    const savedRole = roleEl ? (roleEl.dataset.savedRole || "") : "";
    const savedRoleId = roleEl ? (roleEl.dataset.savedRoleId || "") : "";
    if (roleEl) { roleEl.innerHTML = adRoleOptionsForRow(savedRole, savedRoleId, roles); roleEl.disabled = false; }
    if (verifyEl) verifyEl.disabled = false;
    if (vwrap) vwrap.hidden = false;
    if (note) {
      note.hidden = false;
      note.textContent = roles.length
        ? "Roles loaded for this server only. Pick a required role, or “No role / join only”."
        : "Join only (no role required) — no assignable roles were found in this server.";
    }
  }
  function adApplyRowRoleSelection(row) {
    const roleEl = row.querySelector('[data-af="role"]');
    if (!roleEl || roleEl.disabled) return;
    const vals = Array.from(roleEl.selectedOptions || []).map((o) => o.value).filter(Boolean);
    if (!vals.length) Array.from(roleEl.options).forEach((o) => { if (o.value) o.selected = false; });
    else Array.from(roleEl.options).forEach((o) => { if (!o.value) o.selected = false; });
    const selected = Array.from(roleEl.selectedOptions || []).filter((o) => o.value);
    roleEl.dataset.savedRole = selected.map((o) => o.value).join(",");
    roleEl.dataset.savedRoleId = selected.map((o) => o.getAttribute("data-role-id") || "").filter(Boolean).join(",");
  }
  async function adLoadGuildRolesForRow(row, gid, force) {
    gid = String(gid || "");
    const roleEl = row.querySelector('[data-af="role"]');
    if (roleEl && !roleEl.disabled) {
      roleEl.dataset.savedRole = adRoleValue(roleEl);
      roleEl.dataset.savedRoleId = Array.from(roleEl.selectedOptions || []).map((o) => o.getAttribute("data-role-id") || "").filter(Boolean).join(",");
    }
    if (!gid) { adSetRowRolesUi(row, "", "none"); return; }
    const guild = adGuildById(gid);
    if (!guild || adGuildJoinOnly(guild)) { adSetRowRolesUi(row, gid, "join_only"); return; }
    const cached = adReadGuildRoles(gid);
    if (cached && !force) { adSetRowRolesUi(row, gid, "ok"); return; }
    adSetRowRolesUi(row, gid, "loading");
    let p = _adGuildRolePromises[gid];
    if (!p) {
      p = adminApi({ action: "adminDiscordRoles", guildId: gid }).then((r) => {
        if (r && r.ok && Array.isArray(r.roles)) {
          _adGuildRolesCache[gid] = { status: "ok", roles: r.roles };
          adDcCacheSet("belief_dc_roles_" + gid, r.roles);
          return { ok: true, roles: r.roles };
        }
        return { ok: false, error: (r && r.error) || "Couldn’t load roles." };
      }).catch((e) => ({ ok: false, error: (e && e.message) || "Couldn’t load roles." })).finally(() => { delete _adGuildRolePromises[gid]; });
      _adGuildRolePromises[gid] = p;
    }
    const res = await p;
    $$("#adTaskRows .task-edit, #adProjectRows .ptask").forEach((r) => {
      const gsel = r.querySelector('[data-af="guild"]');
      const curGid = gsel ? String(gsel.value || "") : "";
      if (curGid !== gid) return;
      if (res && res.ok) adSetRowRolesUi(r, gid, "ok");
      else adSetRowRolesUi(r, gid, "error");
    });
  }
  function adRefreshTaskServerSelects() {
    $$("#adTaskRows .task-edit, #adProjectRows .ptask").forEach((row) => {
      const typeEl = row.querySelector(".ttype, .pttype");
      const gsel = row.querySelector('[data-af="guild"]');
      if (!gsel || !typeEl || typeEl.value !== "discord") return;
      const cur = gsel.value || row.dataset.guildId || "";
      const opt = gsel.options[gsel.selectedIndex];
      const curName = row.dataset.guildName || (opt && opt.dataset ? opt.dataset.guildName : "") || "";
      gsel.innerHTML = adServerOptionsHtml(cur, curName);
      if (cur) {
        row.dataset.guildId = cur;
        const g = adGuildById(cur);
        row.dataset.guildName = g ? (g.name || cur) : (curName || cur);
        if (!_adGuildRolesCache[cur] && g && !adGuildJoinOnly(g)) adLoadGuildRolesForRow(row, cur, false);
        else if (g && adGuildJoinOnly(g)) adSetRowRolesUi(row, cur, "join_only");
        else if (_adGuildRolesCache[cur] && _adGuildRolesCache[cur].status === "ok") adSetRowRolesUi(row, cur, "ok");
      } else {
        adSetRowRolesUi(row, "", "none");
      }
    });
  }
  function adRefreshTaskRoleSelects() {
    $$("#adTaskRows .task-edit, #adProjectRows .ptask").forEach((row) => {
      const typeEl = row.querySelector(".ttype, .pttype");
      const gsel = row.querySelector('[data-af="guild"]');
      const roleEl = row.querySelector('[data-af="role"]');
      if (!roleEl || !typeEl || typeEl.value !== "discord") return;
      const gid = gsel ? String(gsel.value || "") : String(row.dataset.guildId || "");
      if (gid && _adGuildRolesCache[gid] && _adGuildRolesCache[gid].status === "ok") adSetRowRolesUi(row, gid, "ok");
    });
  }
  function adUpdateDiscordInviteWarning(row, extra) {
    const typeEl = row.querySelector(".ttype, .pttype");
    const urlEl = row.querySelector(".turl, .pturl");
    const warn = row.querySelector('[data-af="invitewarn"]');
    if (!warn) return;
    const isDiscord = typeEl && typeEl.value === "discord";
    if (!isDiscord) {
      warn.hidden = true; warn.textContent = "";
      if (urlEl) urlEl.classList.remove("bad");
      return;
    }
    const raw = urlEl ? urlEl.value : "";
    const msg = discordInviteWarningText(raw, extra);
    warn.hidden = !msg;
    warn.textContent = msg;
    if (urlEl) urlEl.classList.toggle("bad", !!msg);
  }
  async function adEnsureDiscordInvite(row, force) {
    const typeEl = row.querySelector(".ttype, .pttype");
    if (!typeEl || typeEl.value !== "discord") return;
    const gsel = row.querySelector('[data-af="guild"]');
    const gid = String(gsel ? gsel.value : (row.dataset.guildId || "")).trim();
    const urlEl = row.querySelector(".turl, .pturl");
    if (!urlEl || !gid) { adUpdateDiscordInviteWarning(row); return; }
    if (discordInviteUrl(urlEl.value)) { adUpdateDiscordInviteWarning(row); return; }
    const triedKey = "admin:" + gid;
    if (!force && row.dataset.autoInviteTried === triedKey) return;
    row.dataset.autoInviteTried = triedKey;
    adUpdateDiscordInviteWarning(row, "Creating an invite link for this server…");
    const preferred = ($("#adDiscordChannelSelect") && $("#adDiscordChannelSelect").value) || "";
    const res = await discordAutoCreateInvite(adminApi, "admin", gid, preferred, "");
    if (res && res.ok && res.url) {
      if (!discordInviteUrl(urlEl.value)) {
        urlEl.value = res.url;
        row.dataset.inviteGuild = gid;
        try { urlEl.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
      }
      adUpdateDiscordInviteWarning(row);
    } else {
      adUpdateDiscordInviteWarning(row, "Add an invite link so users can join" + (res && res.error ? " (" + res.error + ")" : ""));
    }
  }
  function adInitTaskRows() {
    $$("#adTaskRows .task-edit, #adProjectRows .ptask").forEach((row) => {
      const typeEl = row.querySelector(".ttype, .pttype");
      if (!typeEl || typeEl.value !== "discord") return;
      const gsel = row.querySelector('[data-af="guild"]');
      const gid = gsel ? String(gsel.value || "") : "";
      if (!gid) { adSetRowRolesUi(row, "", "none"); adUpdateDiscordInviteWarning(row); return; }
      const g = adGuildById(gid);
      if (_adGuildRolesCache[gid] && _adGuildRolesCache[gid].status === "ok") adSetRowRolesUi(row, gid, "ok");
      else if (g && adGuildJoinOnly(g)) adSetRowRolesUi(row, gid, "join_only");
      else if (g) adLoadGuildRolesForRow(row, gid, false);
      else adSetRowRolesUi(row, gid, "join_only");
      adUpdateDiscordInviteWarning(row);
      adEnsureDiscordInvite(row, false);
    });
  }
  function adFillDiscordServers(selectedId, placeholder) {
    const sel = $("#adDiscordServerSelect");
    if (!sel) return;
    const ph = placeholder || (_adDiscordGuilds.length ? "— Choose a server —" : "— No servers found —");
    const opts = ['<option value="">' + esc(ph) + '</option>'].concat(_adDiscordGuilds.map((g) => {
      const locked = g.canManage === false;
      return '<option value="' + esc(g.id) + '"' + (g.id === selectedId ? " selected" : "") + (locked ? " disabled" : "") + '>' + esc(g.name) + (g.botIn === false ? " (bot not in server)" : "") + (locked ? " (no Manage Server permission)" : "") + '</option>';
    }));
    sel.innerHTML = opts.join("");
  }
  function adFillDiscordChannels(selectedId) {
    const sel = $("#adDiscordChannelSelect");
    const wsel = $("#adDiscordWinnersChannelSelect");
    const build = (chosen) => {
      if (!_adDiscordChannels.length) return '<option value="">— No text channels found —</option>';
      return ['<option value="">— Choose a channel —</option>'].concat(_adDiscordChannels.map((ch) => '<option value="' + esc(ch.id) + '"' + (ch.id === chosen ? " selected" : "") + '>#' + esc(ch.name) + '</option>')).join("");
    };
    if (sel) sel.innerHTML = build(selectedId);
    if (wsel) wsel.innerHTML = build(wsel.value || "");
  }
  function adRoleCsv() { return (($("#adDiscordRole") && $("#adDiscordRole").value) || "").split(",").map((x) => x.trim()).filter(Boolean); }
  function adRoleChecked() {
    return Array.from(document.querySelectorAll("#adDiscordRoleList .ad-role-check:checked")).map((cb) => ({ id: String(cb.dataset.roleId || ""), name: String(cb.dataset.roleName || "") }));
  }
  function adFillDiscordRoles() {
    const list = $("#adDiscordRoleList");
    const want = adRoleCsv().map((x) => x.toLowerCase());
    if (list) {
      if (!_adDiscordRoles.length) {
        list.innerHTML = '<span class="copy-hint">' + (want.length ? "Saved: " + esc(adRoleCsv().join(", ")) : "Connect Discord and pick a server to load roles.") + '</span>';
      } else {
        const ids = _adDiscordRoles.map((r) => String(r.id).toLowerCase());
        const names = _adDiscordRoles.map((r) => String(r.name).toLowerCase());
        let html = _adDiscordRoles.map((ro) => {
          const picked = want.indexOf(String(ro.id).toLowerCase()) >= 0 || want.indexOf(String(ro.name).toLowerCase()) >= 0;
          return '<label class="role-chip"><input type="checkbox" class="ad-role-check" data-role-id="' + esc(ro.id) + '" data-role-name="' + esc(ro.name) + '"' + (picked ? " checked" : "") + '><span>' + esc(ro.name) + '</span></label>';
        }).join("");
        adRoleCsv().forEach((v) => {
          if (ids.indexOf(v.toLowerCase()) < 0 && names.indexOf(v.toLowerCase()) < 0) {
            html += '<label class="role-chip"><input type="checkbox" class="ad-role-check" data-role-id="' + esc(v) + '" data-role-name="' + esc(v) + '" checked><span>' + esc(v) + '</span></label>';
          }
        });
        list.innerHTML = html;
        list.querySelectorAll(".ad-role-check").forEach((cb) => cb.addEventListener("change", adSyncRolesFromChecks));
      }
    }
    adRenderRoleTickets();
    adRenderMentionRoles();
  }
  function adMentionCsv() { return (($("#adDiscordMentionRole") && $("#adDiscordMentionRole").value) || "").split(",").map((x) => x.trim()).filter(Boolean); }
  function adRenderMentionRoles() {
    const box = $("#adDiscordMentionList");
    if (!box) return;
    const want = adMentionCsv().map((x) => x.toLowerCase());
    if (!_adDiscordRoles.length) {
      box.innerHTML = '<span class="copy-hint">' + (want.length ? "Saved: " + esc(want.join(", ")) : "Pick a server to load roles.") + '</span>';
      return;
    }
    const ids = _adDiscordRoles.map((r) => String(r.id).toLowerCase());
    const names = _adDiscordRoles.map((r) => String(r.name).toLowerCase());
    let html = _adDiscordRoles.map((ro) => {
      const picked = want.indexOf(String(ro.id).toLowerCase()) >= 0 || want.indexOf(String(ro.name).toLowerCase()) >= 0;
      return '<label class="role-chip"><input type="checkbox" class="ad-mention-check" data-role-id="' + esc(ro.id) + '" data-role-name="' + esc(ro.name) + '"' + (picked ? " checked" : "") + '><span>' + esc(ro.name) + '</span></label>';
    }).join("");
    adMentionCsv().forEach((v) => {
      if (ids.indexOf(v.toLowerCase()) < 0 && names.indexOf(v.toLowerCase()) < 0) {
        html += '<label class="role-chip"><input type="checkbox" class="ad-mention-check" data-role-id="' + esc(v) + '" data-role-name="' + esc(v) + '" checked><span>' + esc(v) + '</span></label>';
      }
    });
    box.innerHTML = html;
    box.querySelectorAll(".ad-mention-check").forEach((cb) => cb.addEventListener("change", adSyncMentionFromChecks));
  }
  function adSyncMentionFromChecks() {
    const ids = Array.from(document.querySelectorAll("#adDiscordMentionList .ad-mention-check:checked")).map((cb) => String(cb.dataset.roleId || "")).filter(Boolean);
    const hid = $("#adDiscordMentionRole");
    if (hid) hid.value = ids.join(",");
  }
  function adCollectMentionIds() {
    return Array.from(document.querySelectorAll("#adDiscordMentionList .ad-mention-check:checked")).map((cb) => String(cb.dataset.roleId || "")).filter(Boolean).join(",");
  }
  function adSyncRolesFromChecks() {
    const checked = adRoleChecked();
    const hid = $("#adDiscordRole");
    if (hid) hid.value = checked.map((c) => c.name).join(",");
    adRenderRoleTickets();
  }
  function adRenderRoleTickets() {
    const box = $("#adDiscordRoleTickets");
    if (!box) return;
    if (!_adDiscordRoles.length) { box.textContent = "Pick a server to load roles."; return; }
    const checked = adRoleChecked();
    if (!checked.length) { box.textContent = "Tick roles above to set tickets."; return; }
    box.innerHTML = checked.map((c) => {
      const ro = _adDiscordRoles.find((r) => String(r.id) === c.id) || { id: c.id, name: c.name };
      const found = _adRoleTickets.find((t) => String(t.role).toLowerCase() === String(ro.id).toLowerCase() || String(t.role).toLowerCase() === String(ro.name).toLowerCase());
      return '<div class="role-ticket-row"><span>' + esc(ro.name) + '</span><input class="input mono ad-role-tickets" data-role-id="' + esc(ro.id) + '" data-role-name="' + esc(ro.name) + '" type="number" min="1" max="100" step="1" placeholder="1" value="' + (found ? esc(found.tickets) : "") + '"></div>';
    }).join("");
  }
  function adCollectRoleTickets() {
    const out = [];
    document.querySelectorAll("#adDiscordRoleTickets .ad-role-tickets").forEach((inp) => {
      const n = Math.max(0, Math.floor(Number(inp.value) || 0));
      if (n > 0) out.push({ role: inp.dataset.roleId, name: inp.dataset.roleName, tickets: Math.min(100, n) });
    });
    return out;
  }
  function adDcCacheGet(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
  function adDcCacheSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  async function adLoadDiscordRoles(guildId) {
    _adDiscordRoles = [];
    adFillDiscordRoles();
    if (!guildId) return;
    const ck = "belief_dc_roles_" + guildId;
    const cached = adDcCacheGet(ck, []);
    if (Array.isArray(cached) && cached.length) { _adDiscordRoles = cached; _adGuildRolesCache[String(guildId)] = { status: "ok", roles: _adDiscordRoles }; adFillDiscordRoles(); adRefreshTaskRoleSelects(); }
    try {
      const r = await adminApi({ action: "adminDiscordRoles", guildId: guildId });
      if (r && r.ok) { _adDiscordRoles = r.roles || []; _adGuildRolesCache[String(guildId)] = { status: "ok", roles: _adDiscordRoles }; adDcCacheSet(ck, _adDiscordRoles); adFillDiscordRoles(); adRefreshTaskRoleSelects(); }
      else {
        const box = $("#adDiscordMsg");
        if (box) { box.innerHTML = adDiscordErrHtml(r && r.error ? r : { error: "Couldn’t load roles." }); box.className = "msg show err"; box.style.marginTop = "0"; }
      }
    } catch (e) { adDiscordMsg((e && e.message) || "Couldn’t load roles.", "err"); }
  }
  async function adLoadDiscordChannels(guildId, selectedChannelId) {
    _adDiscordChannels = [];
    adFillDiscordChannels(selectedChannelId || "");
    if (!guildId) return { ok: false };
    const ckCh = "belief_dc_channels_" + guildId;
    const cachedCh = adDcCacheGet(ckCh, []);
    if (Array.isArray(cachedCh) && cachedCh.length) { _adDiscordChannels = cachedCh; adFillDiscordChannels(selectedChannelId || ""); }
    // Roles load in the background so channels appear immediately.
    adLoadDiscordRoles(guildId).catch(() => {});
    try {
      const r = await adminApi({ action: "adminDiscordChannels", guildId: guildId });
      if (r && r.ok) {
        _adDiscordChannels = r.channels || [];
        adDcCacheSet(ckCh, _adDiscordChannels);
        adFillDiscordChannels(selectedChannelId || "");
        if (r.guildName && /^[0-9]{5,25}$/.test(String(guildId))) {
          const g = _adDiscordGuilds.find((x) => x.id === String(guildId));
          if (g && (!g.name || g.name.indexOf("Server ") === 0)) { g.name = r.guildName; adFillDiscordServers(String(guildId)); }
        }
        const wsel = $("#adDiscordWinnersChannelSelect");
        const wcn = $("#adDiscordWinnersChannelName");
        if (wsel && wcn && wcn.value) {
          const match = _adDiscordChannels.find((x) => x.name === wcn.value);
          if (match) wsel.value = match.id;
        }
        return { ok: true, channels: _adDiscordChannels };
      }
      const box = $("#adDiscordMsg");
      if (box) { box.innerHTML = adDiscordErrHtml(r && r.error ? r : { error: "Couldn’t load channels." }); box.className = "msg show err"; box.style.marginTop = "0"; }
      return { ok: false, error: (r && r.error) || "Couldn’t load channels." };
    } catch (e) { adDiscordMsg((e && e.message) || "Couldn’t load channels.", "err"); return { ok: false, error: (e && e.message) || "Couldn’t load channels." }; }
  }
  let _adConnRefreshing = false;
  let _adConnPromise = null;
  let _adConnPendingLoad = null;
  let _adConnLastAt = 0;
  let _adConnWasConnected = false;
  async function adRefreshDiscordConnection(loadGuilds) {
    // Serialise refreshes instead of dropping them: a focus-triggered refresh
    // must never swallow the post-connect refresh that loads the servers.
    if (_adConnRefreshing) {
      try { await _adConnPromise; } catch (e) {}
      if (loadGuilds !== false) _adConnPendingLoad = true;
      if (!_adConnPendingLoad) return _adConnWasConnected;
      _adConnPendingLoad = null;
    }
    _adConnPromise = adRefreshDiscordConnectionOnce(loadGuilds);
    return _adConnPromise;
  }
  async function adRefreshDiscordConnectionOnce(loadGuilds) {
    _adConnRefreshing = true;
    _adConnLastAt = Date.now();
    const stateEl = $("#adDiscordConnState");
    const discBtn = $("#adDiscordDisconnectBtn");
    try {
      const savedGuild = ($("#adDiscordGuild") && $("#adDiscordGuild").value || "").trim();
      const wantGuild = (loadGuilds !== false && /^[0-9]{5,25}$/.test(savedGuild)) ? savedGuild : "";
      // Single round-trip: status + servers (+ channels/roles when a server is saved).
      const bundle = await adminApi({ action: "panelDiscordBundle", panelRole: "admin", guildId: wantGuild, fresh: loadGuilds !== false ? "1" : "" });
      const st = bundle && bundle.status;
      if (!(st && st.ok && st.connected)) {
        if (st && st.ok === false) {
          if (st.error) adDiscordMsg(st.error, "err");
          return _adConnWasConnected;
        }
        _adConnWasConnected = false;
        _adDiscordGuilds = [];
        _adDiscordChannels = [];
        adRefreshTaskServerSelects();
        if (stateEl) stateEl.textContent = "Not connected — connect your Discord to list your servers.";
        if (st && st.error) adDiscordMsg(st.error, "err");
        if (discBtn) discBtn.hidden = true;
        const cbtn0 = $("#adDiscordConnectBtn");
        if (cbtn0) cbtn0.textContent = "Connect Discord";
        adFillDiscordServers("");
        adFillDiscordChannels("");
        return false;
      }
      _adConnWasConnected = true;
      if (stateEl) stateEl.textContent = "Connected as @" + (st.username || st.discordUsername || "Discord user") + ".";
      if (discBtn) discBtn.hidden = false;
      const cbtn = $("#adDiscordConnectBtn");
      if (cbtn) cbtn.textContent = "Reconnect Discord";
      if (loadGuilds !== false) {
        let r = bundle.guildsRes || await adminApi({ action: "adminDiscordGuilds" });
        if (!r || !r.ok || !(r.guilds && r.guilds.length)) {
          await new Promise((res) => setTimeout(res, 300));
          const b2 = await adminApi({ action: "panelDiscordBundle", panelRole: "admin", guildId: "" });
          const r2 = b2 && b2.guildsRes;
          if (r2 && r2.ok && r2.guilds && r2.guilds.length) r = r2;
          else if (!r || !r.ok) r = r2 || r;
        }
        _adDiscordDiag = (r && r.diag) || null;
        if (r && r.ok) {
          _adDiscordGuilds = r.guilds || [];
          adRefreshTaskServerSelects();
          const exists = _adDiscordGuilds.some((g) => g.id === savedGuild);
          const pick = exists ? savedGuild : "";
          adFillDiscordServers(pick);
          if (pick) {
            if (bundle.channelsRes && bundle.channelsRes.ok) {
              _adDiscordChannels = bundle.channelsRes.channels || [];
              adDcCacheSet("belief_dc_channels_" + pick, _adDiscordChannels);
              adFillDiscordChannels(($("#adDiscordChannelSelect") && $("#adDiscordChannelSelect").value) || "");
            } else {
              adLoadDiscordChannels(pick, ($("#adDiscordChannelSelect") && $("#adDiscordChannelSelect").value) || "");
            }
            if (bundle.rolesRes && bundle.rolesRes.ok) {
              _adDiscordRoles = bundle.rolesRes.roles || [];
              _adGuildRolesCache[String(pick)] = { status: "ok", roles: _adDiscordRoles };
              adDcCacheSet("belief_dc_roles_" + pick, _adDiscordRoles);
              adFillDiscordRoles();
              adRefreshTaskRoleSelects();
            } else {
              adLoadDiscordRoles(pick);
            }
          }
        } else {
          _adDiscordGuilds = [];
          adFillDiscordServers("", "— Couldn’t load servers —");
          adDiscordMsg((r && r.error) || "Couldn’t load your Discord servers.", "err");
          if (r && r.needsReconnect) {
            const cbtn = $("#adDiscordConnectBtn");
            if (cbtn) cbtn.textContent = "Reconnect Discord (approve servers)";
          }
        }
      }
      return true;
    } catch (e) {
      adDiscordMsg((e && e.message) || "Couldn’t reach the Discord service — try Refresh.", "err");
      if (!_adConnWasConnected) adFillDiscordServers("", "— Couldn’t load servers —");
      return _adConnWasConnected;
    } finally {
      _adConnRefreshing = false;
    }
  }
  async function adLoadDiscordSettings() {
    if (!CONFIG.endpoint) return;
    try {
      const r = await adminApi({ action: "adminGetDiscord" });
      if (!r || !r.ok) return;
      _adDiscordOAuthReady = !!(r.clientId && r.hasClientSecret);
      const g = $("#adDiscordGuild"); if (g) g.value = r.guildId || "";
      const ro = $("#adDiscordRole"); if (ro) ro.value = r.role || "";
      const mr = $("#adDiscordMentionRole"); if (mr) mr.value = r.mentionRoleIds || "";
      try { _adRoleTickets = r.roleTickets ? JSON.parse(r.roleTickets) : []; } catch (e) { _adRoleTickets = []; }
      if (!Array.isArray(_adRoleTickets)) _adRoleTickets = [];
      const ci = $("#adDiscordClientId"); if (ci) ci.value = r.clientId || "";
      const cs = $("#adDiscordClientSecret");
      if (cs) { cs.value = ""; cs.placeholder = r.hasClientSecret ? "•••••••• saved — leave blank to keep" : "Paste client secret"; }
      const ss = $("#adDiscordSecretState"); if (ss) ss.textContent = r.hasClientSecret ? "(saved)" : "(not set)";
      const bt = $("#adDiscordBotToken");
      if (bt) { bt.value = ""; bt.placeholder = r.hasBotToken ? "•••••••• saved — leave blank to keep" : "Optional bot token"; }
      const bs = $("#adDiscordBotState"); if (bs) bs.textContent = r.hasBotToken ? "(saved)" : "(not set)";
      const rd = $("#adDiscordRedirect"); if (rd) rd.value = r.redirectUri || "";
      const rw = $("#adDiscordRedirectWarn");
      if (rw) {
        if (/script\.google\.com/i.test(r.redirectUri || "")) {
          rw.style.display = "block";
          rw.innerHTML = '⚠ Currently using the Google callback — managers will see a Google permission page. Click <b>Use site callback URL</b>, add <span class="mono">' + esc(location.origin + "/") + '</span> to Discord → OAuth2 → Redirects, then press Save Discord settings.';
        } else rw.style.display = "none";
      }
      const cn = $("#adDiscordChannelName"); if (cn) cn.value = r.channelName || "";
      const wcn = $("#adDiscordWinnersChannelName"); if (wcn) wcn.value = r.winnersChannelName || "";
      const wsel = $("#adDiscordWinnersChannelSelect");
      if (wsel && r.winnersChannelId && _adDiscordChannels.some((x) => x.id === r.winnersChannelId)) wsel.value = r.winnersChannelId;
    } catch (e) { /* ignore */ }
  }
  async function adSaveDiscordSettings() {
    adDiscordMsg("");
    const out = $("#adDiscordTestOut"); if (out) out.textContent = "";
    if (!CONFIG.endpoint) { adDiscordMsg("Connect the Apps Script backend to save Discord settings.", "err"); return; }
    const btn = $("#adDiscordSaveBtn");
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      const chSel = $("#adDiscordChannelSelect");
      const chId = chSel ? chSel.value : "";
      const pickedCh = _adDiscordChannels.find((x) => x.id === chId);
      const wsel = $("#adDiscordWinnersChannelSelect");
      const wId = wsel ? wsel.value : "";
      const pickedWCh = _adDiscordChannels.find((x) => x.id === wId);
      const payload = {
        action: "adminSaveDiscord",
        guildId: ($("#adDiscordGuild").value || "").trim(),
        role: ($("#adDiscordRole").value || "").trim(),
        clientId: ($("#adDiscordClientId").value || "").trim(),
        clientSecret: ($("#adDiscordClientSecret").value || "").trim(),
        redirectUri: ($("#adDiscordRedirect").value || "").trim(),
        botToken: ($("#adDiscordBotToken").value || "").trim(),
        channelId: chId || "",
        channelName: pickedCh ? pickedCh.name : (($("#adDiscordChannelName") && $("#adDiscordChannelName").value) || ""),
        winnersChannelId: wId || "",
        winnersChannelName: pickedWCh ? pickedWCh.name : (($("#adDiscordWinnersChannelName") && $("#adDiscordWinnersChannelName").value) || ""),
        roleTickets: JSON.stringify(adCollectRoleTickets()),
        mentionRoleIds: adCollectMentionIds()
      };
      const r = await adminApi(payload);
      if (r && r.ok) {
        clearBackendReadCache();
        await adLoadDiscordSettings();
        adDiscordMsg(r.configured ? "Discord settings saved." : (r.clientId && r.hasClientSecret ? "Saved — add the missing fields to enable verification." : "Saved — add Discord Client ID and Client Secret to enable Connect Discord."), r.configured ? "ok" : "warn");
      } else {
        adDiscordMsg((r && r.error) || "Couldn’t save Discord settings.", "err");
      }
    } catch (e) { adDiscordMsg((e && e.message) || "Couldn’t save Discord settings.", "err"); }
    finally { btn.disabled = false; btn.textContent = "Save Discord settings"; }
  }
  async function adTestDiscord() {
    adDiscordMsg("");
    const out = $("#adDiscordTestOut");
    if (!CONFIG.endpoint) { adDiscordMsg("Connect the Apps Script backend to test Discord.", "err"); return; }
    const btn = $("#adDiscordTestBtn");
    btn.disabled = true; btn.textContent = "Testing…";
    if (out) out.textContent = "Checking Discord configuration…";
    try {
      const r = await adminApi({ action: "adminDiscordTest" });
      if (!r) { adDiscordMsg("No response from the backend.", "err"); if (out) out.textContent = ""; return; }
      const lines = (r.checks || []).map((c) => (c.ok ? "✓ " : "✗ ") + c.name + (c.detail ? " — " + c.detail : ""));
      if (out) out.innerHTML = lines.map((l) => '<div>' + esc(l) + '</div>').join("");
      adDiscordMsg(r.ok ? "Discord connection looks good." : ((r.missing && r.missing.length) ? "Missing: " + r.missing.join(", ") : "Some checks failed — see details below."), r.ok ? "ok" : "err");
    } catch (e) {
      adDiscordMsg((e && e.message) || "Discord test failed.", "err");
      if (out) out.textContent = "";
    } finally { btn.disabled = false; btn.textContent = "Test connection"; }
  }
  async function adConnectDiscord() {
    adDiscordMsg("");
    const ci = ($("#adDiscordClientId") && $("#adDiscordClientId").value || "").trim();
    const cs = ($("#adDiscordClientSecret") && $("#adDiscordClientSecret").value || "").trim();
    if (!_adDiscordOAuthReady && !(ci && (cs || ($("#adDiscordSecretState") && $("#adDiscordSecretState").textContent.indexOf("saved") >= 0)))) {
      adDiscordMsg("Discord OAuth isn’t configured yet. Paste your Discord app’s Client ID and Client Secret above, then press Save Discord settings first.", "err");
      return;
    }
    const btn = $("#adDiscordConnectBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Connecting…"; }
    _adConnWasConnected = false;
    _adConnLastAt = 0;
    try { Object.keys(localStorage).forEach((k) => { if (k.indexOf("belief_dc_") === 0) localStorage.removeItem(k); }); } catch (e) {}
    try {
      const res = await BeliefDiscordPanel.connect(adminApi, "admin", (m) => adDiscordMsg(m, "ok"));
      if (!res || !res.ok) {
        adDiscordMsg((res && res.error) || "Discord connection failed.", "err");
        return;
      }
      // Refresh right away; retry until servers load (fresh connection row).
      for (let attempt = 0; attempt < 8; attempt++) {
        await adRefreshDiscordConnection(true);
        if (_adDiscordGuilds.length) break;
        await new Promise((r) => setTimeout(r, 350));
      }
      adDiscordMsg(_adDiscordGuilds.length ? "Discord connected." : "Discord connected — press Refresh if servers don’t appear.", _adDiscordGuilds.length ? "ok" : "warn");
    } catch (e) { adDiscordMsg((e && e.message) || "Discord connection failed.", "err"); }
    finally { if (btn) { btn.disabled = false; btn.textContent = (btn.textContent === "Connecting…" ? "Connect Discord" : btn.textContent); } }
  }
  async function adPostTestDiscord() {
    adDiscordMsg("");
    const sel = $("#adDiscordChannelSelect");
    const chId = sel ? sel.value : "";
    if (!chId) { adDiscordMsg("Pick a Discord server and channel first.", "err"); return; }
    const btn = $("#adDiscordTestPostBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
    try {
      const r = await adminApi({ action: "adminDiscordTestPost", channelId: chId });
      if (r && r.ok) adDiscordMsg(r.message || "Test message sent.", "ok");
      else adDiscordMsg((r && r.error) || "Couldn’t send the test message.", "err");
    } catch (e) { adDiscordMsg((e && e.message) || "Couldn’t send the test message.", "err"); }
    finally { if (btn) { btn.disabled = false; btn.textContent = "Send test message"; } }
  }

  function adPopulateRaffleProjects() {
    const sel = $("#adRaffleProject");
    if (!sel) return;
    const cur = sel.value;
    const map = {};
    const list = (adSettings && Array.isArray(adSettings.projects)) ? adSettings.projects : [];
    list.forEach((p) => { if (p && p.id) map[p.id] = p.name || p.id; });
    (adClaims || []).forEach((c) => {
      const pid = c.project || "belief";
      if (!map[pid]) map[pid] = c.projectName || pid;
    });
    if (!Object.keys(map).length) map["belief"] = "BELIEF";
    sel.innerHTML = Object.keys(map).map((id) => '<option value="' + esc(id) + '">' + esc(map[id]) + '</option>').join("");
    if (cur && map[cur]) sel.value = cur;
    adPopulateRaffleTiers();
  }
  function adPopulateRaffleTiers() {
    const sel = $("#adRaffleTier");
    if (!sel) return;
    const pid = $("#adRaffleProject") ? $("#adRaffleProject").value : "";
    const list = (adSettings && Array.isArray(adSettings.projects)) ? adSettings.projects : [];
    const p = list.find((x) => x && String(x.id || "") === String(pid || ""));
    const mode = projectSpotMode(p || {});
    const opts = mode === "spot"
      ? [["spot", "All Claimants"], ["all", "All Claimants"]]
      : mode === "gtd"
        ? [["gtd", "GTD Only"], ["all", "All Claimants"]]
        : mode === "fcfs"
          ? [["fcfs", "FCFS Only"], ["all", "All Claimants"]]
          : [["gtd", "GTD Only"], ["fcfs", "FCFS Only"], ["all", "All Claimants"]];
    const cur = sel.value;
    sel.innerHTML = opts.map((o) => '<option value="' + o[0] + '">' + o[1] + '</option>').join("");
    if (opts.some((o) => o[0] === cur)) sel.value = cur;
  }
  function adShuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  async function adRaffleAllLocal(project, count) {
    // Pick random pending claimants across both GTD and FCFS for this project only.
    const pool = adClaims.filter((c) => String(c.project || "belief") === String(project) && String(c.status || "pending") === "pending");
    const picked = adShuffle(pool).slice(0, count);
    for (const c of picked) {
      const cat = adClaimCategory(c);
      c.status = "approved";
      if (cat === "gtd" || cat === "fcfs") { c.tier = cat; }
      try {
        if (CONFIG.endpoint) {
          await postToBackend({ action: "updateClaim", token: adminToken(), wallet: c.wallet, project: c.project || "belief", id: c.claimId || c.id || "", status: "approved", tier: cat });
        }
      } catch (e) {}
    }
    writeLocal(K_CLAIMS, adClaims);
    return picked.map((c) => ({ xHandle: c.xHandle || "", wallet: c.wallet || "", tier: adClaimCategory(c), project: c.project || "belief", projectName: c.projectName || "" }));
  }
  let _adRaffleLast = [];
  async function adRaffle() {
    const msg = $("#adRaffleMsg");
    const out = $("#adRaffleOut");
    const copyBtn = $("#adRaffleCopyBtn");
    if (msg) { msg.textContent = ""; msg.className = "msg"; }
    if (out) out.innerHTML = "";
    if (copyBtn) copyBtn.hidden = true;
    const project = $("#adRaffleProject") ? $("#adRaffleProject").value : "belief";
    const tier = $("#adRaffleTier") ? $("#adRaffleTier").value : "gtd";
    const count = Math.max(1, Math.floor(Number($("#adRaffleCount") ? $("#adRaffleCount").value : 1) || 1));
    const projectSel = $("#adRaffleProject");
    const projectName = projectSel && projectSel.options[projectSel.selectedIndex] ? projectSel.options[projectSel.selectedIndex].textContent : project;
    const tierLabel = tier === "all" ? "All Claimants" : tier === "gtd" ? "GTD Only" : tier === "fcfs" ? "FCFS Only" : "Spot";
    const btn = $("#adRaffleBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Picking…"; }
    try {
      let picked = [];
      let requested = count;
      if (tier === "all" || tier === "spot") {
        // All Claimants: pick across every pending claimant of the selected project only.
        picked = await adRaffleAllLocal(project, count);
      } else {
        if (!CONFIG.endpoint) {
          picked = await adRaffleAllLocal(project, count);
          picked = picked.filter((w) => String(w.tier || "").toLowerCase() === tier);
        } else {
          const r = await adminApi({ action: "raffleProject", project: project, tier: tier, count: count });
          if (!r || !r.ok) {
            if (msg) { msg.className = "msg show err"; msg.textContent = (r && r.error) || "Couldn’t pick winners."; }
            return;
          }
          picked = (r.picked || []).filter((w) => !w.project || String(w.project) === String(project));
          requested = r.requested || count;
        }
      }
      _adRaffleLast = picked;
      const lines = _adRaffleLast.map((w, i) => (i + 1) + ". " + (w.xHandle || "—") + " · " + shortAddr(String(w.wallet || "")) + (w.tier ? " · " + String(w.tier).toUpperCase() : ""));
      if (out) out.innerHTML = lines.map((l) => '<div>' + esc(l) + '</div>').join("");
      if (copyBtn) copyBtn.hidden = !_adRaffleLast.length;
      const note = _adRaffleLast.length < requested ? " (only " + _adRaffleLast.length + " of " + requested + " available)" : "";
      if (msg) { msg.className = "msg show ok"; msg.textContent = "Picked " + _adRaffleLast.length + " " + tierLabel + " winner" + (_adRaffleLast.length === 1 ? "" : "s") + " for " + projectName + note + "."; }
      if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "Winners picked!", message: "Picked " + _adRaffleLast.length + " " + tierLabel + " winner" + (_adRaffleLast.length === 1 ? "" : "s") + " for " + projectName + note + ".\n" + _adRaffleLast.map((w) => (w.xHandle || "—") + " · " + shortAddr(String(w.wallet || ""))).join("\n"), sound: "claim", stay: true });
      await adRefreshClaimsSoft();
    } catch (e) {
      if (msg) { msg.className = "msg show err"; msg.textContent = (e && e.message) || "Couldn’t pick winners."; }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Pick winners"; }
    }
  }

  async function adBoot() {
    const connected = !!CONFIG.endpoint;
    const note = $("#adModeNote");
    note.className = "notice" + (connected ? " ok" : " warn");
    note.innerHTML = connected
      ? "<span><b>Backend connected.</b> Settings and claims are stored through your Apps Script endpoint (Google Sheet).</span>"
      : "<span><b>Local demo mode — no backend connected.</b> Settings and claims are saved in this browser’s localStorage only, so changes here are not visible to visitors or other devices. Download the config JSON and paste it into the <span class=\"mono\">CONFIG</span> block at the top of this file to publish rules; set <span class=\"mono\">CONFIG.endpoint</span> to collect claims centrally.</span>";
    $("#adConfigExplain").innerHTML = connected
      ? "Your endpoint is connected, so saving here updates the backend that the claim view reads. The JSON below is still useful as a backup or to keep the <span class=\"mono\">CONFIG</span> defaults in sync."
      : "When no Apps Script endpoint is set, settings saved here live only in this browser’s localStorage. Download the config JSON below and paste its keys into the <span class=\"mono\">CONFIG</span> block at the top of this file (thresholds, caps, tweetUrl, note, TASKS) so every visitor sees the same rules.";
    await adLoadSettings();
    fillSettingsForm();
    await adLoadDiscordSettings();
    await adRefreshDiscordConnection(true);
    await adLoadClaims();
    adPopulateProjectFilter();
    renderClaims();
    adPopulateRaffleProjects();
    await adLoadFlips();
    renderFlips();
    await adLoadSwaps();
    renderSwaps();
  }

  if ($("#adRaffleProject")) $("#adRaffleProject").addEventListener("change", adPopulateRaffleTiers);
  if ($("#adRaffleBtn")) $("#adRaffleBtn").addEventListener("click", adRaffle);
  if ($("#adRaffleCopyBtn")) $("#adRaffleCopyBtn").addEventListener("click", async () => {
    const txt = _adRaffleLast.map((w) => (w.xHandle || "—") + " · " + w.wallet).join("\n");
    if (!txt) return;
    try { await navigator.clipboard.writeText(txt); $("#adRaffleCopyBtn").textContent = "Copied!"; setTimeout(() => { $("#adRaffleCopyBtn").textContent = "Copy winners"; }, 800); }
    catch (e) { window.prompt("Copy winners:", txt); }
  });
  if ($("#adDiscordGenInvite")) $("#adDiscordGenInvite").addEventListener("click", async () => {
    const sel = $("#adDiscordChannelSelect");
    const chId = sel ? sel.value : "";
    const out = $("#adDiscordInviteOut");
    if (!chId) { adDiscordMsg("Pick a default post channel first, then generate the invite link.", "err"); return; }
    const btn = $("#adDiscordGenInvite");
    if (btn) { btn.disabled = true; btn.textContent = "Generating…"; }
    try {
      const r = await adminApi({ action: "adminDiscordInvite", channelId: chId });
      if (r && r.ok && r.url) { if (out) out.value = r.url; adDiscordMsg("Invite link generated.", "ok"); }
      else { adDiscordMsg((r && r.error) || "Couldn’t generate an invite link.", "err"); }
    } catch (e) { adDiscordMsg((e && e.message) || "Couldn’t generate an invite link.", "err"); }
    finally { if (btn) { btn.disabled = false; btn.textContent = "Generate invite link"; } }
  });
  if ($("#adDiscordCopyInvite")) $("#adDiscordCopyInvite").addEventListener("click", async () => {
    const out = $("#adDiscordInviteOut");
    const v = (out && out.value) || "";
    if (!v) return;
    try { await navigator.clipboard.writeText(v); $("#adDiscordCopyInvite").textContent = "Copied!"; setTimeout(() => { $("#adDiscordCopyInvite").textContent = "Copy"; }, 800); }
    catch (e) { try { out.select(); document.execCommand("copy"); } catch (e2) {} }
  });
  if ($("#adPushTestBtn")) $("#adPushTestBtn").addEventListener("click", async () => {
    const btn = $("#adPushTestBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
    try {
      const r = await adminApi({ action: "pushTest", title: "BELIEF test notification", body: "Push notifications are working.", url: "/" });
      if (r && r.ok) adDiscordMsg("Test notification sent to " + (r.sent || 0) + " device" + ((r.sent || 0) === 1 ? "" : "s") + (r.total === 0 ? " (no subscribers yet — press the 🔔 bell on the site to enable)." : "."), (r.sent || 0) ? "ok" : "warn");
      else adDiscordMsg((r && r.error) || "Couldn’t send the test notification.", "err");
    } catch (e) { adDiscordMsg((e && e.message) || "Couldn’t send the test notification.", "err"); }
    finally { if (btn) { btn.disabled = false; btn.textContent = "Send test notification"; } }
  });
  if ($("#adDiscordSaveBtn")) $("#adDiscordSaveBtn").addEventListener("click", adSaveDiscordSettings);
  if ($("#adDiscordTestBtn")) $("#adDiscordTestBtn").addEventListener("click", adTestDiscord);
  if ($("#adDiscordTestPostBtn")) $("#adDiscordTestPostBtn").addEventListener("click", adPostTestDiscord);
  window.addEventListener("focus", () => {
    const app = document.getElementById("adApp");
    if (!app || app.hidden) return;
    if (Date.now() - _adConnLastAt < 4000) return;
    adRefreshDiscordConnection(false).catch(() => {});
  });
  // A normal reload can restore the page from the back-forward cache with old
  // state; refresh the Discord panel whenever the page is shown again.
  window.addEventListener("pageshow", (ev) => {
    const app = document.getElementById("adApp");
    if (!app || app.hidden) return;
    if (ev && ev.persisted) { _adConnWasConnected = false; _adConnLastAt = 0; }
    setTimeout(() => { adRefreshDiscordConnection(true).catch(() => {}); }, 50);
  });
  if ($("#adDiscordUseManualGuild")) $("#adDiscordUseManualGuild").addEventListener("click", async () => {
    const btn = $("#adDiscordUseManualGuild");
    const inp = $("#adDiscordManualGuild");
    const gid = ((inp && inp.value) || "").trim();
    if (!/^[0-9]{5,25}$/.test(gid)) { adDiscordMsg("Enter a valid Discord Server ID (numbers only — right-click the server → Copy Server ID).", "err"); return; }
    adDiscordMsg("Loading server…", "ok");
    if (btn) { btn.disabled = true; btn.textContent = "Loading…"; }
    if (!_adDiscordGuilds.some((g) => g.id === gid)) _adDiscordGuilds.push({ id: gid, name: "Server " + gid.slice(-4), canManage: true, botIn: true });
    adRefreshTaskServerSelects();
    adFillDiscordServers(gid);
    const sel = $("#adDiscordServerSelect"); if (sel) sel.value = gid;
    const gInput = $("#adDiscordGuild"); if (gInput) gInput.value = gid;
    try {
      const res = await adLoadDiscordChannels(gid, "");
      if (res && res.ok) adDiscordMsg(_adDiscordChannels.length ? ("Loaded " + _adDiscordChannels.length + " channel" + (_adDiscordChannels.length === 1 ? "" : "s") + ".") : "Loaded the server, but it has no text channels.", _adDiscordChannels.length ? "ok" : "warn");
      else adDiscordMsg((res && res.error) || "Couldn’t load that server — make sure the bot is in it.", "err");
    } finally { if (btn) { btn.disabled = false; btn.textContent = "Load server"; } }
  });
  if ($("#adDiscordRefreshServers")) $("#adDiscordRefreshServers").addEventListener("click", async () => {
    adDiscordMsg("Loading your servers…", "ok");
    const ok = await adRefreshDiscordConnection(true);
    if (ok) {
      if (_adDiscordGuilds.length) adDiscordMsg("Found " + _adDiscordGuilds.length + " server" + (_adDiscordGuilds.length === 1 ? "" : "s") + ".", "ok");
      else {
        const d = _adDiscordDiag || {};
        const sc = d.scopes ? " Token scopes: " + d.scopes + "." : "";
        const missingScope = d.scopes && d.scopes.indexOf("guilds") < 0;
        adDiscordMsg("Discord returned 0 servers (HTTP " + (d.code || "?") + ")." + sc + (missingScope ? " The 'guilds' scope is missing — press Reconnect Discord and approve the servers permission." : " If you are in servers, press Reconnect Discord and approve the servers permission.") + (d.botOk === false && d.botCode === 401 ? " The bot token is invalid (401) — paste a fresh bot token in Admin → Discord verification and press Save." : (d.botOk === false ? " The bot lookup also failed (HTTP " + (d.botCode || "?") + ")." : "")), "warn");
      }
    }
  });
  if ($("#adDiscordConnectBtn")) $("#adDiscordConnectBtn").addEventListener("click", adConnectDiscord);
  if ($("#adDiscordDisconnectBtn")) $("#adDiscordDisconnectBtn").addEventListener("click", async () => {
    // Optimistic: show disconnected immediately, then confirm with the backend.
    const stateEl = $("#adDiscordConnState");
    const discBtn = $("#adDiscordDisconnectBtn");
    const cbtn = $("#adDiscordConnectBtn");
    _adConnWasConnected = false;
    _adDiscordGuilds = [];
    _adDiscordChannels = [];
    _adDiscordRoles = [];
    adRefreshTaskServerSelects();
    if (stateEl) stateEl.textContent = "Not connected — connect your Discord to list your servers.";
    if (discBtn) discBtn.hidden = true;
    if (cbtn) cbtn.textContent = "Connect Discord";
    adFillDiscordServers("");
    adFillDiscordChannels("");
    adFillDiscordRoles();
    try {
      await adminApi({ action: "panelDiscordDisconnect", panelRole: "admin" });
      adDiscordMsg("Discord disconnected.", "ok");
    } catch (e) {
      adDiscordMsg((e && e.message) || "Couldn’t disconnect Discord.", "err");
      await adRefreshDiscordConnection(false);
    }
  });
  if ($("#adDiscordServerSelect")) $("#adDiscordServerSelect").addEventListener("change", async () => {
    const sel = $("#adDiscordServerSelect");
    const gid = sel ? sel.value : "";
    const gInput = $("#adDiscordGuild");
    if (gInput) gInput.value = gid;
    adDiscordMsg("", "ok");
    const g = _adDiscordGuilds.find((x) => x.id === gid);
    if (g && g.botIn === false) {
      const box = $("#adDiscordMsg");
      if (box) { box.innerHTML = 'The bot is not in this server yet — add it with <b>View Channels + Send Messages</b>: ' + (g.inviteUrl ? '<a href="' + esc(g.inviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot to this server ↗</a>' : '') + (g.adminInviteUrl ? ' · <a href="' + esc(g.adminInviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot with Administrator ↗</a>' : ''); box.className = "msg show err"; box.style.marginTop = "0"; }
    }
    await adLoadDiscordChannels(gid, "");
  });
  if ($("#adDiscordChannelSelect")) $("#adDiscordChannelSelect").addEventListener("change", () => {
    const sel = $("#adDiscordChannelSelect");
    const ch = _adDiscordChannels.find((x) => x.id === (sel ? sel.value : ""));
    const cn = $("#adDiscordChannelName");
    if (cn) cn.value = ch ? ch.name : "";
  });

  if ($("#adDiscordWinnersChannelSelect")) $("#adDiscordWinnersChannelSelect").addEventListener("change", () => {
    const sel = $("#adDiscordWinnersChannelSelect");
    const ch = _adDiscordChannels.find((x) => x.id === (sel ? sel.value : ""));
    const wcn = $("#adDiscordWinnersChannelName");
    if (wcn) wcn.value = ch ? ch.name : "";
  });
  if ($("#adDiscordUseSiteRedirect")) $("#adDiscordUseSiteRedirect").addEventListener("click", () => {
    const el = $("#adDiscordRedirect");
    if (el) el.value = location.origin + "/";
    adDiscordMsg("Site callback URL filled in — press Save Discord settings, and add the same URL in the Discord Developer Portal → OAuth2 → Redirects.", "ok");
  });
  if ($("#adDiscordCopyRedirect")) $("#adDiscordCopyRedirect").addEventListener("click", async () => {
    const el = $("#adDiscordRedirect");
    if (!el || !el.value) return;
    try { await navigator.clipboard.writeText(el.value); $("#adDiscordCopyRedirect").textContent = "Copied!"; setTimeout(() => { $("#adDiscordCopyRedirect").textContent = "Copy"; }, 800); }
    catch (e) { el.select(); try { document.execCommand("copy"); } catch (e2) {} }
  });
  $("#adUnlockBtn").addEventListener("click", tryUnlock);
  $("#adPassInput").addEventListener("keydown", (e) => { if (e.key === "Enter") tryUnlock(); });
  $("#adLockBtn").addEventListener("click", adLock);
  // Logo image upload: choose a file from phone/computer, shrink it, store as a data URL.
  function readLogoFile(file, maxPx, cb) {
    if (!file || !/^image\//.test(file.type || "")) { cb(new Error("Please choose an image file.")); return; }
    const fr = new FileReader();
    fr.onerror = () => cb(new Error("Could not read that file."));
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => cb(new Error("That image could not be opened."));
      im.onload = () => {
        const draw = (px, q) => {
          const scale = Math.min(1, px / Math.max(im.width || 1, im.height || 1));
          const w = Math.max(1, Math.round((im.width || 1) * scale));
          const h = Math.max(1, Math.round((im.height || 1) * scale));
          const cv = document.createElement("canvas");
          cv.width = w; cv.height = h;
          const ctx = cv.getContext("2d");
          ctx.drawImage(im, 0, 0, w, h);
          let out = "";
          try { out = cv.toDataURL("image/webp", q); } catch (err) { out = ""; }
          if (!out || out.indexOf("data:image/webp") !== 0) out = cv.toDataURL("image/jpeg", q);
          return out;
        };
        // Keep the image small (under ~36 KB) so it saves even without Drive.
        let out = draw(maxPx, 0.78);
        if (out.length > 36000) out = draw(Math.min(maxPx, 220), 0.7);
        if (out.length > 36000) out = draw(150, 0.62);
        cb(null, out);
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".logo-choose");
    if (!btn) return;
    const wrap = btn.closest(".logo-pick");
    const fi = wrap && wrap.querySelector(".logo-file");
    if (fi) fi.click();
  });
  document.addEventListener("change", (e) => {
    const fi = e.target.closest && e.target.closest(".logo-file");
    if (!fi) return;
    const wrap = fi.closest(".logo-pick");
    const inp = wrap.querySelector(".input");
    const prev = wrap.querySelector(".logo-prev");
    const isFlip = inp.classList.contains("scfliplogo");
    const file = fi.files && fi.files[0];
    if (!file) return;
    readLogoFile(file, isFlip ? 200 : 320, async (err, dataUrl) => {
      fi.value = "";
      if (err) { adMsg(err.message, "err"); return; }
      const isCampaign = inp.id === "cbLogo";
      const report = (text, kind) => {
        if (isCampaign) { if (typeof mgrMsg === "function") mgrMsg("cbMsg", text, kind); }
        else { adMsg(text, kind); }
      };
      inp.value = dataUrl;
      if (prev) { prev.src = dataUrl; prev.hidden = false; }
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      if (!CONFIG.endpoint) {
        report("Logo image added (" + Math.round(dataUrl.length / 1024) + " KB). Remember to save.", "ok");
        return;
      }
      report("Uploading image…", "ok");
      try {
        const token = isCampaign ? (window.__mgrToken ? window.__mgrToken() : "") : adminToken();
        const r = await backendAction({ action: "uploadImage", token: token, dataUrl: dataUrl }, 60000);
        if (!r || !r.ok || !r.url) throw new Error((r && r.error) || "Upload failed");
        inp.value = r.url;
        if (prev) { prev.src = r.url; prev.hidden = false; }
        inp.dispatchEvent(new Event("input", { bubbles: true }));
        report("Logo image uploaded. Remember to save.", "ok");
      } catch (e) {
        // Keep the chosen image in the field; saving will still upload it server-side via POST.
        report("Image chosen, but upload failed (" + (e && e.message ? e.message : "network") + "). Saving will retry the upload.", "warn");
      }
    });
  });
  $("#adSaveBtn").addEventListener("click", adSaveSettings);
  $("#adReloadBtn").addEventListener("click", async () => {
    await adLoadSettings();
    fillSettingsForm();
    adMsg("Reloaded.", "ok");
  });

  $("#adProjectRows").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pact]");
    if (!btn) return;
    const act = btn.dataset.pact;
    const s = readSettingsForm();
    const list = s.projects;
    if (act === "del") {
      const idx = Number(btn.closest(".project-block").querySelector(".project-edit").dataset.idx);
      list.splice(idx, 1);
    } else {
      const block = btn.closest(".project-block");
      const idx = Number(block.querySelector(".project-edit").dataset.idx);
      const proj = list[idx];
      if (!proj) return;
      if (act === "addtask") {
        proj.tasks = proj.tasks || [];
        proj.tasks.push({ id: "ptask-" + Date.now(), label: "", url: "", type: "follow" });
      } else if (act === "adddiscordtask") {
        proj.tasks = proj.tasks || [];
        proj.tasks.push({ id: "ptask-" + Date.now(), label: "", url: "", type: "discord", verify: true });
      } else if (act === "deltask") {
        const tIdx = Number(btn.closest(".ptask").dataset.tidx);
        proj.tasks.splice(tIdx, 1);
      }
    }
    adSettings = Object.assign({}, adSettings, s, { projects: list });
    renderProjectsEditor();
    updateConfigOut();
    if (act === "addtask" || act === "adddiscordtask") {
      const blocks = $$("#adProjectRows .project-block");
      const b = blocks[blocks.length - 1];
      const rows = $$(".ptask", b);
      if (rows.length) rows[rows.length - 1].querySelector(".pturl").focus();
    }
  });
  const adSwapCols = $("#adSwapCollections");
  if (adSwapCols) {
    adSwapCols.addEventListener("input", updateConfigOut);
    adSwapCols.addEventListener("change", updateConfigOut);
    adSwapCols.addEventListener("click", (e) => {
      const del = e.target.closest("[data-sc-del]");
      if (!del) return;
      const block = del.closest(".project-block");
      const idx = Number(block.dataset.cidx);
      const s = readSettingsForm();
      s.swapCollections.splice(idx, 1);
      adSettings = Object.assign({}, adSettings, s, { swapCollections: s.swapCollections });
      renderSwapCollectionsEditor();
      updateConfigOut();
    });
  }
  const adAddSwapCol = $("#adAddSwapCollectionBtn");
  if (adAddSwapCol) {
    adAddSwapCol.addEventListener("click", () => {
      const s = readSettingsForm();
      s.swapCollections.push({ id: "swapcol-" + Date.now(), name: "", nftContract: "", vaultContract: "", tierTrait: "Rarity", upgradeRate: 3, logo: "", flipEnabled: false, flipWinPct: 50, flipPtsEnabled: true, flipPtsLosePct: 55, flipPts3Pct: 15, flipPts6Pct: 12, flipPts9Pct: 8, flipPts12Pct: 6, flipPts15Pct: 4, flipLogo: "", enabled: true });
      adSettings = Object.assign({}, adSettings, s, { swapCollections: s.swapCollections });
      renderSwapCollectionsEditor();
      updateConfigOut();
      const rows = $$("#adSwapCollections .scname");
      if (rows.length) rows[rows.length - 1].focus();
    });
  }
  $("#adProjectRows").addEventListener("input", () => { updateProjectBurnHints(); updateConfigOut(); });
  $("#adProjectRows").addEventListener("change", (e) => {
    const t = e && e.target;
    if (t && t.classList && t.classList.contains("pspotmode")) {
      const row = t.closest(".project-edit");
      const mode = String(t.value || "both");
      if (row) {
        row.querySelectorAll(".pgtden").forEach((el) => { el.hidden = (mode === "fcfs" || mode === "spot"); });
        row.querySelectorAll(".pfcfsen").forEach((el) => { el.hidden = (mode === "gtd" || mode === "spot"); });
        row.querySelectorAll(".pspoton").forEach((el) => { el.hidden = (mode !== "spot"); });
      }
    }
    updateProjectBurnHints();
    updateConfigOut();
  });
  ["#adGtdThreshold", "#adFcfsThreshold"].forEach((sel) => {
    const el = $(sel);
    if (el) el.addEventListener("input", updateProjectBurnHints);
  });
  $$(".adflp").forEach((el) => el.addEventListener("input", updateAdFlipPtsTotal));
  if ($("#adFlipPtsEnabled")) $("#adFlipPtsEnabled").addEventListener("change", updateAdFlipPtsTotal);
  if ($("#adSwapCollections")) {
    $("#adSwapCollections").addEventListener("input", updateSwapColPtsTotals);
    $("#adSwapCollections").addEventListener("change", updateSwapColPtsTotals);
  }
  if ($("#adUpgradeVaultBtn")) $("#adUpgradeVaultBtn").addEventListener("click", adUpgradeVault);
  $("#adAddProjectBtn").addEventListener("click", () => {
    const s = readSettingsForm();
    s.projects.push({ id: "project-" + Date.now(), name: "", status: "soon", spotMode: "both", gtdCap: 0, fcfsCap: 0, gtdThreshold: 0, fcfsThreshold: 0, gtdPoints: 0, fcfsPoints: 0, spotCap: 0, spotThreshold: 0, spotPoints: 0, solMint: "", burnEnabled: false, burnPct: 30, endAt: "", url: "", description: "", logo: "", xUrl: "", rtUrl: "", tasks: [] });
    adSettings = Object.assign({}, adSettings, s);
    renderProjectsEditor();
    updateConfigOut();
    const rows = $$("#adProjectRows .project-edit");
    if (rows.length) rows[rows.length - 1].querySelector(".pname").focus();
  });

  $("#adTaskRows").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const row = btn.closest(".task-edit");
    const idx = Number(row.dataset.idx);
    const s = readSettingsForm();
    const tasks = s.tasks;
    const act = btn.dataset.act;
    if (act === "up" && idx > 0) { const t = tasks[idx - 1]; tasks[idx - 1] = tasks[idx]; tasks[idx] = t; }
    if (act === "down" && idx < tasks.length - 1) { const t = tasks[idx + 1]; tasks[idx + 1] = tasks[idx]; tasks[idx] = t; }
    if (act === "del") tasks.splice(idx, 1);
    adSettings = Object.assign({}, adSettings, s, { tasks: tasks });
    renderTasksEditor();
    updateConfigOut();
  });
  $("#adAddTaskBtn").addEventListener("click", () => {
    const s = readSettingsForm();
    s.tasks.push({ id: "task-" + Date.now(), label: "", url: "https://x.com/", type: "follow" });
    adSettings = Object.assign({}, adSettings, s);
    renderTasksEditor();
    updateConfigOut();
    const rows = $$("#adTaskRows .task-edit");
    if (rows.length) rows[rows.length - 1].querySelector(".turl").focus();
  });
  const _adAddDiscordTaskBtn = $("#adAddDiscordTaskBtn");
  if (_adAddDiscordTaskBtn) _adAddDiscordTaskBtn.addEventListener("click", () => {
    const s = readSettingsForm();
    s.tasks.push({ id: "task-" + Date.now(), label: "", url: "", type: "discord", verify: true });
    adSettings = Object.assign({}, adSettings, s);
    renderTasksEditor();
    updateConfigOut();
    const rows = $$("#adTaskRows .task-edit");
    if (rows.length) rows[rows.length - 1].querySelector(".turl").focus();
  });
  function refreshAdminTaskLabels(scope) {
    $$(scope + " .task-edit").forEach((row) => {
      const type = row.querySelector(".ttype").value;
      const roleEl = row.querySelector(".trole");
      const guildEl = row.querySelector(".tguild");
      const vwrap = row.querySelector(".tverifywrap");
      const note = row.querySelector(".textnote");
      const urlEl = row.querySelector(".turl");
      const isDiscord = type === "discord";
      if (guildEl) guildEl.hidden = !isDiscord;
      if (roleEl) roleEl.hidden = !isDiscord;
      if (vwrap) vwrap.hidden = !isDiscord;
      if (note) note.hidden = !isDiscord;
      if (urlEl) {
        urlEl.placeholder = isDiscord ? "Discord invite link (https://discord.gg/…)" : "https://x.com/…";
        urlEl.setAttribute("aria-label", isDiscord ? "Discord invite link" : "Task link URL");
        urlEl.title = isDiscord ? "Discord server invite link for this row" : "Task link URL";
      }
      adUpdateDiscordInviteWarning(row);
      const lab = row.querySelector(".tlabel-auto");
      const labelRole = (isDiscord && (row.dataset.rolesState === "join_only" || (roleEl && roleEl.disabled))) ? "" : adRoleValue(roleEl);
      if (lab) lab.textContent = autoTaskLabel(type, urlEl ? urlEl.value.trim() : "", 1, { role: labelRole });
    });
    $$(scope + " .ptask").forEach((row) => {
      const type = row.querySelector(".pttype").value;
      const roleEl = row.querySelector(".ptrole");
      const guildEl = row.querySelector(".ptguild");
      const vwrap = row.querySelector(".ptverifywrap");
      const note = row.querySelector(".ptextnote");
      const urlEl = row.querySelector(".pturl");
      const isDiscord = type === "discord";
      if (guildEl) guildEl.hidden = !isDiscord;
      if (roleEl) roleEl.hidden = !isDiscord;
      if (vwrap) vwrap.hidden = !isDiscord;
      if (note) note.hidden = !isDiscord;
      if (urlEl) {
        urlEl.placeholder = isDiscord ? "Discord invite link (https://discord.gg/…)" : "Link (https://x.com/…)";
        urlEl.setAttribute("aria-label", isDiscord ? "Discord invite link" : "Task link");
        urlEl.title = isDiscord ? "Discord server invite link for this row" : "Task link";
      }
      adUpdateDiscordInviteWarning(row);
      const lab = row.querySelector(".ptlabel-auto");
      const labelRole = (isDiscord && (row.dataset.rolesState === "join_only" || (roleEl && roleEl.disabled))) ? "" : adRoleValue(roleEl);
      if (lab) lab.textContent = autoTaskLabel(type, urlEl ? urlEl.value.trim() : "", 1, { role: labelRole });
    });
  }
  function adHandleTaskRowChange(e, scope) {
    const t = e && e.target;
    if (t && t.matches) {
      if (t.matches(".tguild, .ptguild")) {
        const row = t.closest(".task-edit, .ptask");
        if (row) {
          const gid = String(t.value || "");
          const opt = t.options[t.selectedIndex];
          row.dataset.guildId = gid;
          row.dataset.guildName = gid ? ((opt && opt.dataset ? opt.dataset.guildName : "") || (adGuildById(gid) || {}).name || "") : "";
          if (row.dataset.inviteGuild && row.dataset.inviteGuild !== gid) {
            const urlEl = row.querySelector(".turl, .pturl");
            if (urlEl) urlEl.value = "";
            row.dataset.inviteGuild = "";
          }
          row.dataset.autoInviteTried = "";
          const roleEl = row.querySelector(".trole, .ptrole");
          if (roleEl) {
            roleEl.dataset.savedRole = "";
            roleEl.dataset.savedRoleId = "";
            Array.from(roleEl.options).forEach((o) => { o.selected = false; });
          }
          adLoadGuildRolesForRow(row, gid, false);
          adEnsureDiscordInvite(row, true);
        }
      } else if (t.matches(".trole, .ptrole")) {
        const row = t.closest(".task-edit, .ptask");
        if (row) adApplyRowRoleSelection(row);
      } else if (t.matches(".ttype, .pttype")) {
        const row = t.closest(".task-edit, .ptask");
        if (row && t.value === "discord") {
          const gsel = row.querySelector(".tguild, .ptguild");
          const gid = gsel ? String(gsel.value || "") : "";
          if (gid) adLoadGuildRolesForRow(row, gid, false);
          else adSetRowRolesUi(row, "", "none");
          adEnsureDiscordInvite(row, false);
        }
      }
    }
    refreshAdminTaskLabels(scope);
  }
  $("#adTaskRows").addEventListener("input", (e) => { refreshAdminTaskLabels("#adTaskRows"); updateConfigOut(e); });
  $("#adTaskRows").addEventListener("change", (e) => { adHandleTaskRowChange(e, "#adTaskRows"); updateConfigOut(e); });
  const adProjRowsEl = $("#adProjectRows");
  if (adProjRowsEl) {
    adProjRowsEl.addEventListener("input", (e) => { refreshAdminTaskLabels("#adProjectRows"); });
    adProjRowsEl.addEventListener("change", (e) => { adHandleTaskRowChange(e, "#adProjectRows"); });
  }
  ["#adFcfsThreshold", "#adGtdThreshold", "#adPointsPerDay", "#adSwapUpgrade", "#adPinnedTweetUrl", "#adNote", "#adStakingContract", "#adTreasuryWallet", "#adOwnerWallet", "#adFlipVault"].forEach((sel) => {
    $(sel).addEventListener("input", updateConfigOut);
  });

  $("#adExportConfigBtn").addEventListener("click", () => {
    updateConfigOut();
    const blob = new Blob([$("#adConfigOut").value], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "belief-claim-config.json";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });
  $("#adCopyConfigBtn").addEventListener("click", async () => {
    updateConfigOut();
    const out = $("#adConfigOut");
    try {
      await navigator.clipboard.writeText(out.value);
      adMsg("Config JSON copied.", "ok");
    } catch {
      out.select();
      document.execCommand("copy");
      adMsg("Config JSON selected — copy it manually if needed.", "ok");
    }
  });

  $("#adClaimsBody").addEventListener("click", (e) => {
    const tb = e.target && e.target.closest ? e.target.closest("[data-ad-tier]") : null;
    if (tb) { e.preventDefault(); adPickTierFor(tb.dataset.claimId, tb.dataset.wallet, tb.dataset.project); return; }
    const btn = e.target.closest("[data-status]");
    if (!btn) return;
    setClaimStatus(btn.dataset.wallet, btn.dataset.status, btn.dataset.project, btn.dataset.claimId);
  });
  ["#adSearchInput", "#adTierFilter", "#adProjectFilter", "#adStatusFilter"].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener("input", renderClaims);
    el.addEventListener("change", renderClaims);
  });
  $("#adRefreshClaimsBtn").addEventListener("click", async () => {
    await adRefreshClaimsSoft();
    adMsg("Claims refreshed.", "ok");
  });
  $("#adRefreshFlipsBtn").addEventListener("click", async () => {
    await adLoadFlips();
    renderFlips();
    adMsg("Flips refreshed.", "ok");
  });
  $("#adFlipsBody").addEventListener("click", (e) => {
    const payBtn = e.target.closest("[data-flip-pay]");
    if (payBtn) { payFlipNft(payBtn.dataset.flipPay, payBtn.dataset.to); return; }
    const btn = e.target.closest("[data-flip-paid]");
    if (btn) markFlipPaid(btn.dataset.flipPaid);
  });
  $("#adRefreshSwapsBtn").addEventListener("click", async () => {
    await adLoadSwaps();
    renderSwaps();
    adMsg("Swaps refreshed.", "ok");
  });
  $("#adSwapsBody").addEventListener("click", (e) => {
    const payBtn = e.target.closest("[data-swap-pay]");
    if (payBtn) { adPaySwap(payBtn.dataset.swapPay, payBtn.dataset.to, payBtn.dataset.want); return; }
    const paidBtn = e.target.closest("[data-swap-paid]");
    if (paidBtn) adMarkSwap(paidBtn.dataset.swapPaid, "paid");
  });
  /* Admin claim export — ONLY wallet address + X username (no other fields). */
  function adExportRows() {
    const rows = filteredClaims();
    return rows.map((r) => ({
      wallet: String(r.wallet || "").trim(),
      xHandle: String(r.xHandle || r.handle || "").trim(),
      category: adClaimCategory(r)
    }));
  }
  function adExportGroups(rows) {
    const defs = [["gtd", "GTD Wallets"], ["fcfs", "FCFS Wallets"], ["spot", "Spot Wallets"]];
    const groups = defs.map(([key, title]) => ({
      key: key,
      title: title,
      rows: rows.filter((r) => r.category === key)
    })).filter((g) => g.rows.length > 0);
    if (!groups.length) groups.push({ key: "all", title: "All Wallets", rows: [] });
    return groups;
  }
  function adExportStatusLabel() {
    const sf = $("#adStatusFilter") ? String($("#adStatusFilter").value || "") : "";
    return sf === "pending" ? "Pending" : sf === "approved" ? "Approved" : sf === "removed" ? "Removed" : "All statuses";
  }
  function adDownloadBlob(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function adExportStamp() {
    const d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  }
  function adSlug(s) {
    return String(s == null ? "" : s).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "belief";
  }
  function adExportProjectName() {
    const pf = $("#adProjectFilter") ? $("#adProjectFilter").value : "";
    const list = (adSettings && Array.isArray(adSettings.projects)) ? adSettings.projects : [];
    const rows = filteredClaims();
    if (pf) {
      const p = list.find((x) => x && String(x.id || "") === String(pf));
      if (p && p.name) return p.name;
      const c = rows.find((x) => String(x.project || "belief") === String(pf)) || (adClaims || []).find((x) => String(x.project || "belief") === String(pf));
      return (c && (c.projectName || c.project)) || pf;
    }
    const ids = Array.from(new Set(rows.map((r) => String(r.project || "belief"))));
    if (ids.length === 1) {
      const p = list.find((x) => x && String(x.id || "") === ids[0]);
      const c = rows.find((x) => String(x.project || "belief") === ids[0]);
      return (p && p.name) || (c && (c.projectName || c.project)) || ids[0];
    }
    return "all-projects";
  }
  function adExportCategory() {
    const tf = $("#adTierFilter") ? $("#adTierFilter").value : "";
    return tf === "gtd" ? "GTD" : tf === "fcfs" ? "FCFS" : tf === "spot" ? "SPOT" : "ALL";
  }
  function adExportBaseName() {
    return adSlug(adExportProjectName()) + "-" + adExportCategory() + "-wallets-" + adExportStamp();
  }
  function adExportFilename(ext) {
    return adExportBaseName() + "." + ext;
  }
  function adExportCsv() {
    const rows = adExportRows();
    const cat = adExportCategory();
    const esc = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    let csv;
    if (cat === "ALL") {
      const cols = [{ key: "wallet", label: "Wallet Address" }, { key: "xHandle", label: "X Username" }];
      csv = beliefExportSectionsCsv(adExportGroups(rows), cols, esc);
    } else {
      csv = ['"Wallet Address","X Username"'].concat(rows.map((r) => esc(r.wallet) + "," + esc(r.xHandle))).join("\r\n");
    }
    adDownloadBlob(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), adExportFilename("csv"));
  }
  function adExportSheetPayload() {
    const rows = adExportRows();
    const cat = adExportCategory();
    const cols = [{ key: "wallet", label: "Wallet Address" }, { key: "xHandle", label: "X Username" }];
    const base = adExportBaseName();
    const statusLabel = adExportStatusLabel();
    const payload = {
      title: base,
      filename: base,
      sheetName: cat === "ALL" ? "ALL Wallets" : cat + " Wallets",
      headers: cols.map((c) => c.label),
      columns: cols.map((c) => ({ key: c.key, label: c.label })),
      grouped: cat === "ALL",
      filters: { category: cat, status: statusLabel, project: adExportProjectName() },
      token: adminToken()
    };
    if (cat === "ALL") {
      payload.sections = adExportGroups(rows).map((g) => ({
        title: g.title,
        rows: g.rows.map((r) => cols.map((c) => r[c.key] != null ? r[c.key] : ""))
      }));
    } else {
      payload.rows = rows.map((r) => cols.map((c) => r[c.key] != null ? r[c.key] : ""));
    }
    return { payload: payload, count: rows.length, category: cat, statusLabel: statusLabel, base: base };
  }
  async function adExportSheet() {
    const msgEl = document.getElementById("adExportMsg");
    const btn = document.getElementById("adExportXlsBtn");
    const prevText = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Creating link…"; }
    if (msgEl) { msgEl.className = "msg show"; msgEl.textContent = "Creating Google Sheet in the owner’s Drive…"; msgEl.removeAttribute("data-sheet-url"); }
    try {
      const out = adExportSheetPayload();
      const res = await beliefCreateWalletSheet(out.payload);
      beliefShowSheetLink(msgEl, res.url, "Created Google Sheet with " + out.count + " wallet" + (out.count === 1 ? "" : "s") + " (" + out.category + ", " + out.statusLabel + "):");
    } catch (e) {
      const msg = beliefShowSheetError(msgEl, e, adExportCsv);
      if (!msgEl) { try { adMsg(msg, "err"); } catch (e2) {} }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prevText || "Get Google Sheets link"; }
    }
  }
  const adCsvBtn = $("#adExportCsvBtn");
  if (adCsvBtn) adCsvBtn.addEventListener("click", adExportCsv);
  const adXlsBtn = $("#adExportXlsBtn");
  if (adXlsBtn) adXlsBtn.addEventListener("click", adExportSheet);

  $$(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".tab").forEach((t) => t.classList.toggle("on", t === tab));
      const name = tab.dataset.tab;
      // Keep the mobile viewport stable when switching admin tabs (no zoom / no jump).
      try { if (window.innerWidth <= 760) window.scrollTo({ top: 0, left: 0, behavior: "auto" }); } catch (e) {}
      try { tab.scrollIntoView({ block: "nearest", inline: "center", behavior: "auto" }); } catch (e) {}
      $("#adPanelSettings").hidden = name !== "settings";
      $("#adPanelClaims").hidden = name !== "claims";
      if ($("#adPanelFlips")) $("#adPanelFlips").hidden = name !== "flips";
      if ($("#adPanelSwaps")) $("#adPanelSwaps").hidden = name !== "swaps";
      if ($("#adPanelAnnouncements")) $("#adPanelAnnouncements").hidden = name !== "announcements";
      if ($("#adPanelCampaigns")) $("#adPanelCampaigns").hidden = name !== "campaigns";
      if (name === "campaigns" && window.__adCampLoad) window.__adCampLoad();
      if (name === "announcements" && window.__adAnnLoad) window.__adAnnLoad();
      if (name === "claims") adLoadClaims().then(renderClaims);
      if (name === "flips") adLoadFlips().then(renderFlips);
      if (name === "swaps") adLoadSwaps().then(renderSwaps);
    });
  });

  (function checkSession() {
    const tok = adminToken();
    if (!tok) {
      window.__adminOnShow = function () { $("#adPassInput").focus(); };
      return;
    }
    jsonp({ action: "adminCheck", token: tok }).then((r) => {
      if (r && r.ok && r.authorized) {
        $("#adGate").hidden = true;
        $("#adApp").hidden = false;
        window.__adminOnShow = function () { adBoot(); };
        if (typeof currentRoute !== "undefined" && currentRoute === "admin") adBoot();
      } else {
        sessionStorage.removeItem(K_UNLOCK);
        window.__adminOnShow = function () { $("#adPassInput").focus(); };
      }
    }).catch(() => {
      window.__adminOnShow = function () { $("#adPassInput").focus(); };
    });
  })();
})();


/* ==========================================================
   Multi-tenant campaigns — manager console + public campaign page
   (#manager, #c/<slug>). Uses jsonp / BeliefWallet / beliefRpc helpers.
   ========================================================== */
(function campaignModuleInit() {
  if (!document.getElementById("view-manager")) return;
  const MGR_KEY = "belief_manager_token";
  const mgrState = { manager: null, campaigns: [], editing: null, tasks: [], adminCampaign: null, adminClaims: [], resetToken: "" };

  function mgrToken() { try { return localStorage.getItem(MGR_KEY) || ""; } catch (e) { return ""; } }
  function setMgrToken(t) { try { if (t) localStorage.setItem(MGR_KEY, t); else localStorage.removeItem(MGR_KEY); } catch (e) {} }
  function mgrMsg(id, text, kind) {
    const n = document.getElementById(id);
    if (!n) return;
    n.textContent = text || "";
    n.className = "msg" + (text ? " show " + (kind || "err") : "");
  }
  async function mgrApi(params) {
    const p = Object.assign({}, params, { token: mgrToken() });
    let r;
    try { r = await backendAction(p, 60000); } catch (e) { throw new Error("Couldn’t reach the backend. Check your connection and try again."); }
    if (r && r.ok === false && /session|unauthor|sign in/i.test(String(r.error || ""))) {
      setMgrToken("");
      mgrState.manager = null;
    }
    return r || { ok: false, error: "Empty response from server." };
  }
  try {
    window.__mgrApi = mgrApi;
    window.__mgrToken = mgrToken;
    window.__mgrEditingCampaignId = function () { return (mgrState.editing && mgrState.editing.id) ? String(mgrState.editing.id) : ""; };
    window.__mgrEditingCampaign = function () { return mgrState.editing || null; };
    window.__mgrMsg = function (id, text, kind) { try { mgrMsg(id, text, kind); } catch (e) {} };
  } catch (e) {}
  function statusLabel(s) { s = String(s || "").toLowerCase(); if (s === "soon") return "Coming soon"; return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Draft"; }
  function shortDate(v) {
    if (!v) return "";
    const d = new Date(v);
    if (isNaN(d)) return "";
    return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function parseXPost(raw) {
    const s = String(raw || "").trim();
    const m = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/([0-9]+)/i.exec(s);
    if (!m) return null;
    return { handle: m[1].toLowerCase(), statusId: m[2] };
  }

  /* ---------------- manager auth ---------------- */
  function showAuthPane(pane) {
    ["login", "signup", "forgot", "reset"].forEach((p) => {
      const el = document.getElementById("mgrPane" + p.charAt(0).toUpperCase() + p.slice(1));
      if (el) el.hidden = p !== pane;
    });
    const pct = document.getElementById("mgrAuthPct");
    if (pct) pct.textContent = pane === "signup" ? "Create account" : pane === "forgot" ? "Forgot password" : pane === "reset" ? "Reset password" : "Sign in";
    if (pane === "login") { const el = document.getElementById("mgrLoginEmail"); if (el && !el.value) { try { el.focus({ preventScroll: true }); } catch (e) {} } }
  }
  function showAuth() {
    const auth = document.getElementById("mgrAuth");
    const app = document.getElementById("mgrApp");
    if (auth) auth.hidden = false;
    if (app) app.hidden = true;
    showAuthPane("login");
  }
  function showApp() {
    const auth = document.getElementById("mgrAuth");
    const app = document.getElementById("mgrApp");
    if (auth) auth.hidden = true;
    if (app) app.hidden = false;
    const m = mgrState.manager || {};
    const hello = document.getElementById("mgrHello");
    if (hello) hello.textContent = "Your campaigns.";
    const who = document.getElementById("mgrWho");
    if (who) who.textContent = (m.name || "Manager") + (m.xHandle ? " · " + m.xHandle : "") + (m.email ? " · " + m.email : "");
    showMgrView("list");
  }
  function showMgrView(v) {
    ["ListView", "BuilderView", "AdminView"].forEach((id) => {
      const el = document.getElementById("mgr" + id);
      if (el) el.hidden = (id.toLowerCase().indexOf(v) !== 0);
    });
    mgrMsg("mgrMsg", "");
  }

  async function mgrAfterLogin(r) {
    setMgrToken(r.token || "");
    mgrState.manager = r.manager || null;
    showApp();
    await mgrLoadCampaigns();
    try { if (window.__mgrAnnLoad) window.__mgrAnnLoad(); } catch (e) {}
  }
  async function doLogin() {
    const email = (document.getElementById("mgrLoginEmail").value || "").trim();
    const pass = document.getElementById("mgrLoginPass").value || "";
    mgrMsg("mgrLoginMsg", "");
    if (!email || !pass) { mgrMsg("mgrLoginMsg", "Enter your email and password."); return; }
    const btn = document.getElementById("mgrLoginBtn");
    btn.disabled = true; btn.textContent = "Signing in…";
    try {
      const r = await mgrApi({ action: "managerLogin", email: email, password: pass });
      if (r && r.ok) {
        document.getElementById("mgrLoginPass").value = "";
        await mgrAfterLogin(r);
      } else {
        mgrMsg("mgrLoginMsg", (r && r.error) || "Sign in failed.");
      }
    } catch (e) { mgrMsg("mgrLoginMsg", (e && e.message) || "Sign in failed."); }
    finally { btn.disabled = false; btn.textContent = "Sign in"; }
  }
  async function doSignup() {
    const name = (document.getElementById("mgrSuName").value || "").trim();
    const xHandle = (document.getElementById("mgrSuX").value || "").trim();
    const email = (document.getElementById("mgrSuEmail").value || "").trim();
    const pass = document.getElementById("mgrSuPass").value || "";
    const pass2 = document.getElementById("mgrSuPass2").value || "";
    mgrMsg("mgrSuMsg", "");
    if (name.length < 2) { mgrMsg("mgrSuMsg", "Please enter your name."); return; }
    if (!/^@?[A-Za-z0-9_]{1,15}$/.test(xHandle)) { mgrMsg("mgrSuMsg", "Enter a valid X handle (letters, numbers, underscore)."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { mgrMsg("mgrSuMsg", "Enter a valid email address."); return; }
    if (pass.length < 8) { mgrMsg("mgrSuMsg", "Password must be at least 8 characters."); return; }
    if (pass !== pass2) { mgrMsg("mgrSuMsg", "Passwords do not match. Please re-type them."); return; }
    const btn = document.getElementById("mgrSuBtn");
    btn.disabled = true; btn.textContent = "Creating…";
    try {
      const r = await mgrApi({ action: "managerSignup", name: name, xHandle: xHandle, email: email, password: pass });
      if (r && r.ok) {
        document.getElementById("mgrSuPass").value = "";
        { const p2 = document.getElementById("mgrSuPass2"); if (p2) p2.value = ""; }
        ["mgrSuName", "mgrSuX", "mgrSuEmail"].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ""; });
        mgrMsg("mgrSuMsg", "");
        showAuthPane("login");
        const emailEl = document.getElementById("mgrLoginEmail");
        if (emailEl) emailEl.value = email;
        const passEl = document.getElementById("mgrLoginPass");
        if (passEl) { passEl.value = ""; try { passEl.focus({ preventScroll: true }); } catch (e) {} }
        mgrMsg("mgrLoginMsg", "Account created! Sign in with your email and password.", "ok");
        const lm = document.getElementById("mgrLoginMsg");
        if (lm) { lm.className = "msg show ok"; }
      } else {
        mgrMsg("mgrSuMsg", (r && r.error) || "Couldn’t create the account.");
      }
    } catch (e) { mgrMsg("mgrSuMsg", (e && e.message) || "Couldn’t create the account."); }
    finally { btn.disabled = false; btn.textContent = "Create account"; }
  }
  async function doForgot() {
    const email = (document.getElementById("mgrFgEmail").value || "").trim();
    mgrMsg("mgrFgMsg", "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { mgrMsg("mgrFgMsg", "Enter a valid email address."); return; }
    const btn = document.getElementById("mgrFgBtn");
    btn.disabled = true; btn.textContent = "Sending…";
    try {
      const r = await mgrApi({ action: "managerForgot", email: email });
      if (r && r.ok) {
        let m = r.message || "If an account exists for that email, a reset link has been sent.";
        if (r.resetLink) m += " (Dev link: " + r.resetLink + ")";
        mgrMsg("mgrFgMsg", m, "ok");
      } else {
        mgrMsg("mgrFgMsg", (r && r.error) || "Couldn’t send the reset link.");
      }
    } catch (e) { mgrMsg("mgrFgMsg", (e && e.message) || "Couldn’t send the reset link."); }
    finally { btn.disabled = false; btn.textContent = "Send reset link"; }
  }
  async function doReset() {
    const pass = document.getElementById("mgrRsPass").value || "";
    const pass2 = document.getElementById("mgrRsPass2").value || "";
    mgrMsg("mgrRsMsg", "");
    if (!mgrState.resetToken) { mgrMsg("mgrRsMsg", "Reset link is missing a token."); return; }
    if (pass.length < 8) { mgrMsg("mgrRsMsg", "Password must be at least 8 characters."); return; }
    if (pass !== pass2) { mgrMsg("mgrRsMsg", "Passwords do not match. Please re-type them."); return; }
    const btn = document.getElementById("mgrRsBtn");
    btn.disabled = true; btn.textContent = "Updating…";
    try {
      const r = await mgrApi({ action: "managerReset", resetToken: mgrState.resetToken, password: pass });
      if (r && r.ok) {
        mgrState.resetToken = "";
        document.getElementById("mgrRsPass").value = "";
        { const p2 = document.getElementById("mgrRsPass2"); if (p2) p2.value = ""; }
        mgrMsg("mgrRsMsg", r.message || "Password updated. You can sign in now.", "ok");
        try { history.replaceState(null, "", "/manager"); } catch (e) {}
        setTimeout(() => showAuthPane("login"), 1200);
      } else {
        mgrMsg("mgrRsMsg", (r && r.error) || "Couldn’t reset the password.");
      }
    } catch (e) { mgrMsg("mgrRsMsg", (e && e.message) || "Couldn’t reset the password."); }
    finally { btn.disabled = false; btn.textContent = "Reset password"; }
  }

  /* ---------------- manager dashboard ---------------- */
  async function mgrLoadCampaigns() {
    try {
      const r = await mgrApi({ action: "listCampaigns" });
      if (r && r.ok) {
        mgrState.campaigns = r.campaigns || [];
        renderCampaignList();
      } else if (r && r.error && /session|sign in/i.test(r.error)) {
        showAuth();
      } else {
        mgrMsg("mgrMsg", (r && r.error) || "Couldn’t load your campaigns.");
      }
    } catch (e) {
      mgrMsg("mgrMsg", (e && e.message) || "Couldn’t load your campaigns.");
    }
    // After a reload: if an unsaved builder draft exists, open it straight away.
    try {
      const draft = cbDraft.read();
      if (draft && cbDraft.hasContent(draft) && !window.__cbDraftAutoOpened) {
        window.__cbDraftAutoOpened = true;
        const bv = document.getElementById("mgrBuilderView");
        if (!bv || bv.hidden) {
          let camp = null;
          if (draft.editingId) {
            const list = mgrState.campaigns || [];
            for (let i = 0; i < list.length; i++) if (String(list[i].id) === String(draft.editingId)) { camp = list[i]; break; }
          }
          if (!draft.editingId || camp) openBuilder(camp);
        }
      }
    } catch (eD) {}
  }
  function mgrPopulateExportProjects() {
    const sel = document.getElementById("mgrExportProject");
    if (!sel) return;
    const cur = sel.value;
    const list = mgrState.campaigns || [];
    sel.innerHTML = list.length
      ? list.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name || c.slug || c.id) + '</option>').join("")
      : '<option value="">No campaigns yet</option>';
    if (cur && list.some((c) => String(c.id) === String(cur))) sel.value = cur;
  }
  function renderCampaignList() {
    const wrap = document.getElementById("mgrList");
    if (!wrap) return;
    mgrPopulateExportProjects();
    wireManagerExportButtons();
    const list = mgrState.campaigns || [];
    if (!list.length) {
      wrap.innerHTML = '<div class="mgr-card"><h3>No campaigns yet.</h3><p class="sub" style="margin-top:8px">Create your first campaign — it can be a draft while you set it up, then switch it to Live when ready.</p><div class="mgr-actions"><button class="btn btn-sienna btn-sm" type="button" id="mgrEmptyNew">+ New campaign</button></div></div>';
      const b = document.getElementById("mgrEmptyNew");
      if (b) b.addEventListener("click", () => openBuilder(null));
      return;
    }
    wrap.innerHTML = list.map((c) => {
      const logo = c.logo ? '<img class="pc-logo" src="' + esc(c.logo) + '" alt="">' : "";
      const gtd = spotLeftLabel("GTD", c.gtdCount, 0);
      const fcfs = spotLeftLabel("FCFS", c.fcfsCount, 0);
      const entered = joinedLabel(c.totalClaims);
      const st = String(c.status || "draft");
      return '<div class="mgr-card">' +
        '<div class="mgr-card-top"><div>' +
          '<div class="row" style="gap:10px;align-items:center;flex-wrap:wrap">' + logo +
            '<h3>' + esc(c.name) + '</h3>' +
            '<span class="status-pill ' + esc(st) + '">' + esc(statusLabel(st)) + '</span>' +
          '</div>' +
          '<div class="mgr-meta">#c/' + esc(c.slug) + ' · ' + gtd + ' · ' + fcfs + ' · ' + entered + (c.endAt ? ' · ends ' + esc(shortDate(c.endAt)) : '') + '</div>' +
          (c.discordChannelName ? '<div class="mgr-meta" style="margin-top:4px;text-transform:none;letter-spacing:0">Discord: #' + esc(c.discordChannelName) + (c.discordAnnouncedAt ? ' · posted ' + esc(shortDate(c.discordAnnouncedAt)) : ' · not posted yet') + '</div>' : '') +
          (c.description ? '<p class="sub" style="margin-top:8px">' + esc(c.description) + '</p>' : '') +
        '</div></div>' +
        '<div class="mgr-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-mgr-edit="' + esc(c.id) + '">Edit</button>' +
          '<button class="btn btn-dark btn-sm" type="button" data-mgr-claims="' + esc(c.id) + '">Claims (' + (c.totalClaims || 0) + ')</button>' +
          '<a class="btn btn-ghost btn-sm" href="/c/' + esc(c.slug) + '" target="_blank" rel="noopener">Open page ↗</a>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-mgr-copy="' + esc(c.slug) + '">Copy link</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-mgr-del="' + esc(c.id) + '" style="color:var(--err)">Delete</button>' +
        '</div>' +
      '</div>';
    }).join("");
    wrap.querySelectorAll("[data-mgr-edit]").forEach((b) => b.addEventListener("click", () => {
      const c = mgrState.campaigns.find((x) => x.id === b.dataset.mgrEdit);
      if (c) openBuilder(c);
    }));
    wrap.querySelectorAll("[data-mgr-claims]").forEach((b) => b.addEventListener("click", () => openAdmin(b.dataset.mgrClaims)));
    wrap.querySelectorAll("[data-mgr-copy]").forEach((b) => b.addEventListener("click", async () => {
      const url = location.origin + "/c/" + b.dataset.mgrCopy;
      let copied = false;
      try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(url); copied = true; } } catch (e) {}
      if (!copied) {
        try {
          const ta = document.createElement("textarea");
          ta.value = url; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.top = "0"; ta.style.left = "0"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, url.length);
          copied = document.execCommand("copy"); ta.remove();
        } catch (e2) { copied = false; }
      }
      if (copied) { b.textContent = "Copied!"; setTimeout(() => { b.textContent = "Copy link"; }, 900); }
      else { window.prompt("Copy campaign link:", url); }
    }));
    wrap.querySelectorAll("[data-mgr-del]").forEach((b) => b.addEventListener("click", async () => {
      const c = mgrState.campaigns.find((x) => x.id === b.dataset.mgrDel);
      if (!c) return;
      if (!window.confirm("Delete campaign \"" + c.name + "\" and all of its claims? This cannot be undone.")) return;
      b.disabled = true;
      try {
        const r = await mgrApi({ action: "deleteCampaign", id: c.id });
        if (r && r.ok) { mgrMsg("mgrMsg", "Campaign deleted.", "ok"); await mgrLoadCampaigns(); }
        else mgrMsg("mgrMsg", (r && r.error) || "Couldn’t delete the campaign.");
      } catch (e) { mgrMsg("mgrMsg", (e && e.message) || "Couldn’t delete the campaign."); }
      finally { b.disabled = false; }
    }));
  }

  /* ---------------- campaign builder ---------------- */
  const TASK_TYPES = ["follow", "like", "repost", "comment", "tag", "discord", "telegram", "other"];
  function toLocalInput(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d)) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  /* Campaign builder draft: everything typed in the builder (fields + tasks) is
     kept in this browser as a draft, so a reload or leaving the page never loses
     it. Reopening the manager restores the draft and continues where you left off. */
  const K_CB_DRAFT = "belief_mgr_cb_draft_v1";
  const cbDraft = {
    timer: null,
    read() { try { const o = JSON.parse(localStorage.getItem(K_CB_DRAFT) || "null"); return (o && typeof o === "object") ? o : null; } catch (e) { return null; } },
    clear() { try { localStorage.removeItem(K_CB_DRAFT); } catch (e) {} },
    snapshot() {
      const wrap = document.getElementById("mgrBuilderView");
      if (!wrap) return null;
      const fields = {};
      wrap.querySelectorAll("input[id],select[id],textarea[id]").forEach((el) => {
        if (el.type === "file" || el.type === "hidden") return;
        fields[el.id] = el.type === "checkbox" ? !!el.checked : el.value;
      });
      return { editingId: (mgrState.editing && mgrState.editing.id) || "", fields: fields, tasks: (mgrState.tasks || []).map((t) => Object.assign({}, t)), at: Date.now() };
    },
    hasContent(snap) {
      const f = (snap && snap.fields) || {};
      if ((f.cbName || "").trim() || (f.cbDesc || "").trim() || (f.cbSlug || "").trim() || (f.cbLogo || "").trim() || (f.cbX || "").trim()) return true;
      const ts = (snap && snap.tasks) || [];
      for (let i = 0; i < ts.length; i++) {
        if (ts[i].id === "task-dao-follow") continue;
        if ((ts[i].label || "").trim() || (ts[i].url || "").trim()) return true;
      }
      return false;
    },
    saveNow() {
      const wrap = document.getElementById("mgrBuilderView");
      if (!wrap || wrap.hidden || !document.getElementById("cbName")) return;
      try { collectBuilderTasks(); } catch (e) {}
      const snap = this.snapshot();
      if (!snap || !this.hasContent(snap)) return;
      try { localStorage.setItem(K_CB_DRAFT, JSON.stringify(snap)); } catch (e) {}
    },
    schedule() { clearTimeout(this.timer); this.timer = setTimeout(() => this.saveNow(), 350); },
    apply(snap) {
      if (!snap) return;
      const wrap = document.getElementById("mgrBuilderView");
      if (!wrap) return;
      const f = snap.fields || {};
      Object.keys(f).forEach((id) => {
        const el = document.getElementById(id);
        if (!el || el.type === "file" || el.type === "hidden") return;
        if (el.type === "checkbox") el.checked = !!f[id];
        else el.value = f[id];
      });
      if (Array.isArray(snap.tasks)) mgrState.tasks = snap.tasks.map((t) => Object.assign({}, t));
      try { renderBuilderTasks(); } catch (e) {}
      // refresh dependent UI (logo preview, chain hint, end-date custom field, discord rows)
      const lg = document.getElementById("cbLogo");
      const prev = wrap.querySelector(".logo-prev");
      if (lg && prev) { if (lg.value) { prev.src = lg.value; prev.hidden = false; } else { prev.hidden = true; } }
      const rc = document.getElementById("cbReqChain");
      if (rc) { try { rc.dispatchEvent(new Event("change")); } catch (e2) {} }
      const ep = document.getElementById("cbEndPreset");
      if (ep) { try { ep.dispatchEvent(new Event("change")); } catch (e3) {} }
      const msg = document.getElementById("cbMsg");
      if (msg) { msg.className = "msg show warn"; msg.textContent = "Draft restored — continue where you left off, then save the campaign."; }
    }
  };
  window.__cbDraft = cbDraft;

  function openBuilder(c) {
    mgrState.editing = c || null;
    mgrState.tasks = c && Array.isArray(c.tasks) ? c.tasks.map((t) => Object.assign({}, t)) : [];
    window.__mgrPostText = "";
    const draft = cbDraft.read();
    const editId = (c && c.id) || "";
    // A draft belongs to one builder: the same campaign being edited, or a new campaign.
    const useDraft = !!(draft && String(draft.editingId || "") === String(editId) && cbDraft.hasContent(draft));
    if (draft && !useDraft) cbDraft.clear();
    renderBuilder();
    showMgrView("builder");
    if (useDraft) cbDraft.apply(draft);
    // Preload the write-up so "Post to X" can open X instantly (no async before the click).
    if (c && c.id && window.__mgrApi) {
      window.__mgrApi({ action: "managerCampaignPostText", campaignId: c.id }).then(function (r) {
        if (r && r.ok && r.text) window.__mgrPostText = r.text;
      }).catch(function () {});
    }
  }
  function renderBuilder() {
    const c = mgrState.editing || {};
    const wrap = document.getElementById("mgrBuilderView");
    const isEdit = !!c.id;
    wrap.innerHTML =
      '<div class="admin-head" style="margin-top:24px">' +
        '<div><span class="eyebrow">Campaign builder</span><h1>' + (isEdit ? "Edit campaign." : "New campaign.") + '</h1></div>' +
        '<div class="row"><button class="btn btn-ghost btn-sm" id="mgrBackList" type="button">← Back to campaigns</button></div>' +
      '</div>' +
      '<div class="card" style="margin-top:20px"><div class="card-head"><span>Campaign details</span><span class="pct">' + (isEdit ? esc(c.slug || "") : "New") + '</span></div>' +
      '<div class="card-body">' +
        '<div class="form-grid">' +
          '<div class="field"><label for="cbName">Campaign name</label><input class="input" id="cbName" type="text" value="' + esc(c.name || "") + '" placeholder="e.g. BELIEF Genesis Mint"></div>' +
          '<div class="field"><label for="cbSlug">Slug (public link #c/slug)</label><input class="input mono" id="cbSlug" type="text" value="' + esc(c.slug || "") + '" placeholder="auto from name"></div>' +
        '</div>' +
        '<div class="field"><label for="cbDesc">Description</label><textarea class="input" id="cbDesc" rows="3" placeholder="Short description shown on the public campaign page">' + esc(c.description || "") + '</textarea></div>' +
        '<div class="form-grid">' +
          '<div class="field"><label for="cbLogo">Logo (optional) — paste a URL or choose an image</label><div class="logo-pick"><input class="input" id="cbLogo" type="text" value="' + esc(c.logo || "") + '" placeholder="https://… or choose a file"><button class="btn btn-ghost btn-sm logo-choose" type="button">Choose image</button><input class="logo-file" type="file" accept="image/*" hidden><img class="logo-prev" alt="" ' + (c.logo ? 'src="' + esc(c.logo) + '"' : "hidden") + ' style="width:40px;height:40px;border-radius:8px;object-fit:cover"></div></div>' +
          '<div class="field"><label for="cbX">X link (optional)</label><input class="input" id="cbX" type="url" value="' + esc(c.xUrl || "") + '" placeholder="https://x.com/…"></div>' +
          '<div class="field"><label for="cbStatus">Status</label><select class="input" id="cbStatus">' +
            ["draft", "soon", "live", "ended"].map((s) => '<option value="' + s + '"' + ((c.status || "draft") === s ? " selected" : "") + '>' + statusLabel(s) + '</option>').join("") +
          '</select></div>' +
          '<div class="field"><label for="cbEndPreset">Campaign ends</label>' + endPresetSelectHtml("cbEnd", c.endAt) + '</div>' +
          '<div class="field" id="cbEndCustomWrap"' + (c.endAt ? "" : " hidden") + '><label for="cbEnd">Custom end date</label><input class="input" id="cbEnd" type="datetime-local" value="' + esc(toLocalInput(c.endAt)) + '"></div>' +
          '<div class="field"><label for="cbGtd">GTD spots (0 = off)</label><input class="input mono" id="cbGtd" type="number" min="0" step="1" value="' + (c.gtdCount != null ? c.gtdCount : 0) + '"></div>' +
          '<div class="field"><label for="cbFcfs">FCFS spots (0 = off)</label><input class="input mono" id="cbFcfs" type="number" min="0" step="1" value="' + (c.fcfsCount != null ? c.fcfsCount : 0) + '"></div>' +
        '</div>' +
        '<div class="notice" style="margin-top:16px"><span>Campaigns go <b>live immediately</b> when you set status to Live — there is no owner review step. Use Draft while you are still setting it up.</span></div>' +
      '</div></div>' +

      '<div class="card" style="margin-top:18px"><div class="card-head"><span>Holder requirements</span><span class="pct">On-chain verification</span></div>' +
      '<div class="card-body">' +
        '<p class="sub">All optional. Leave the minimum at 0 and points at 0 for a tasks-only campaign — then anyone can join and the manager auto-picks winners (GTD / FCFS). With a requirement, set a higher GTD minimum and a lower FCFS minimum so bigger holders get GTD. Burn-to-qualify is an alternative when the holder has enough NFTs to burn.</p>' +
        '<div class="form-grid">' +
          '<div class="field"><label for="cbReqChain">Wallet type used for verification</label><select class="input" id="cbReqChain">' +
            [["evm", "EVM wallet only (Robinhood Chain / Ethereum)"], ["solana", "Solana wallet only"], ["both", "Both — EVM or Solana"]].map((o) => '<option value="' + o[0] + '"' + ((String(c.reqChain || "evm").toLowerCase() === o[0]) ? " selected" : "") + '>' + o[1] + '</option>').join("") +
          '</select></div>' +
          '<div class="field"><label for="cbReqMin">Hold at least N NFTs (0 = no hold requirement)</label><input class="input mono" id="cbReqMin" type="number" min="0" step="1" value="' + (c.reqMin != null ? c.reqMin : 0) + '"></div>' +
          '<div class="field cbEvmOnly"><label for="cbReqContract">NFT contract (hold / burn) — optional</label><input class="input mono" id="cbReqContract" type="text" value="' + esc(c.reqContract || "") + '" placeholder="Paste the NFT contract you want holders to hold (0x…)"></div>' +
          '<div class="field cbSolOnly"' + ((String(c.reqChain || "evm").toLowerCase() === "evm") ? " hidden" : "") + '><label for="cbSolMint">Solana NFT mint / collection (optional — blank = any NFT)</label><input class="input mono" id="cbSolMint" type="text" value="' + esc(c.solMint || "") + '" placeholder="Solana mint address (base58)"></div>' +
          '<div class="field"><label for="cbGtdMin">GTD minimum NFTs held (0 = same as hold min)</label><input class="input mono" id="cbGtdMin" type="number" min="0" step="1" value="' + (c.gtdMin != null ? c.gtdMin : 0) + '"></div>' +
          '<div class="field"><label for="cbFcfsMin">FCFS minimum NFTs held (0 = same as hold min)</label><input class="input mono" id="cbFcfsMin" type="number" min="0" step="1" value="' + (c.fcfsMin != null ? c.fcfsMin : 0) + '"></div>' +
          '<div class="field cbEvmOnly"><label for="cbReqPoints">Staking points ≥ N (0 = off)</label><input class="input mono" id="cbReqPoints" type="number" min="0" step="1" value="' + (c.reqPoints != null ? c.reqPoints : 0) + '"></div>' +
          '<div class="field cbEvmOnly"><label for="cbReqBurnPct">Burn-to-qualify % (20–50)</label><input class="input mono" id="cbReqBurnPct" type="number" min="20" max="50" step="1" value="' + (c.reqBurnPct != null ? c.reqBurnPct : 30) + '"></div>' +
        '</div>' +
        '<label class="cbEvmOnly" style="display:inline-flex;align-items:center;gap:8px;margin-top:14px;font-size:12.5px;font-weight:600;color:var(--ink-soft);font-family:var(--mono)"><input type="checkbox" id="cbReqBurn"' + (c.reqBurn ? " checked" : "") + '> Burn-to-qualify enabled (burn a % of the hold requirement)</label>' +
        '<div class="copy-hint" id="cbReqChainHint" style="margin-top:8px"></div>' +
      '</div></div>' +

      '<div class="card" style="margin-top:18px"><div class="card-head"><span>Tasks</span><span class="pct">X · Discord · tag-friends</span></div>' +
      '<div class="card-body">' +
        '<p class="sub">Every task must be completed before a claim can be submitted. Type <b>tag</b> asks the participant for their post link + tagged handles; each tagged handle can only be used once per campaign. Type <b>discord</b> asks the participant to join your Discord server (invite link) and optionally get a role — verification uses the site-wide Discord app configured in Admin.</p>' +
        '<div id="cbTaskRows"></div>' +
        '<div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" id="cbAddTask" type="button">+ Add task</button><button class="btn btn-ghost btn-sm" id="cbAddDiscordTask" type="button">+ Add Discord server</button></div>' +
        '<div class="copy-hint" id="cbDiscordHint" style="margin-top:10px"></div>' +
      '</div></div>' +

      '<div class="card" style="margin-top:18px" id="cbDiscordCard"><div class="card-head"><span>Discord auto-post</span><span class="pct">Bot announcements</span></div>' +
      '<div class="card-body">' +
        '<p class="sub">Connect your Discord server and pick a channel. The site bot will auto-post this campaign when it goes live, post winners when you raffle or end it, and optionally remind 24h before the end date.</p>' +
        '<div class="copy-hint" id="cbBotInviteHint" style="margin-top:8px"></div>' +
        '<div class="row" style="margin-top:10px;align-items:center;gap:10px;flex-wrap:wrap">' +
          '<span class="copy-hint" id="cbDiscordConnState" style="margin:0">Not connected — connect your Discord to list your servers.</span>' +
          '<button class="btn btn-ghost btn-sm" id="cbDiscordDisconnectBtn" type="button" hidden>Disconnect</button>' +
        '</div>' +
        '<div class="form-grid" style="margin-top:12px">' +
          '<div class="field"><label for="cbDiscordGuild">Discord server</label><select class="input" id="cbDiscordGuild"><option value="">— Load servers —</option></select></div><div class="field" style="margin-top:10px"><label for="cbDiscordManualGuild">Or paste a Server ID (if your server isn’t listed)</label><div class="row" style="gap:6px;align-items:center"><input class="input mono" id="cbDiscordManualGuild" type="text" placeholder="e.g. 123456789012345678" autocomplete="off" style="flex:1"><button class="btn btn-ghost btn-sm" id="cbDiscordUseManualGuild" type="button">Load server</button></div></div>' +
          '<div class="field"><label for="cbDiscordChannel">Campaign post channel (text)</label><select class="input" id="cbDiscordChannel"><option value="">— Pick a server first —</option></select></div>' +
          '<div class="field"><label for="cbDiscordWinnersChannel">Winners list channel (optional)</label><select class="input" id="cbDiscordWinnersChannel"><option value="">— Pick a server first —</option></select></div>' +
        '</div>' +
        '<input type="hidden" id="cbDiscordWinnersChannelName" value="">' +
        '<div class="field" style="margin-top:12px"><label>Roles — tick to set tickets (optional)</label><div id="cbDiscordRoleList" class="role-pick"><span class="copy-hint">Pick a server to load roles.</span></div></div>' +
        '<div class="field" style="margin-top:12px"><label>Auto-raffle role tickets</label><div id="cbDiscordRoleTickets" class="copy-hint">Tick roles above to set tickets.</div><div class="copy-hint" style="margin-top:6px">Give a role more tickets to increase its members’ chance in the auto-raffle. Roles without a ticket count use 1 ticket.</div></div>' +
        '<div class="field" style="margin-top:12px"><label>Mention role(s) on every Discord post (optional)</label><div id="cbDiscordMentionList" class="role-pick"><span class="copy-hint">Pick a server to load roles.</span></div><input type="hidden" id="cbDiscordMentionRole" value=""><div class="copy-hint" style="margin-top:6px">Ticked roles are pinged (notified) when this campaign is posted, when winners are posted, and on the 24h reminder.</div></div>' +
        '<div class="field" style="margin-top:12px"><label for="cbPostTemplate">Post text — edit it your way (optional)</label><textarea class="input" id="cbPostTemplate" rows="6" maxlength="2000" placeholder="Leave empty to use the automatic write-up. Placeholders: {name} {link} {gtd} {fcfs} {description}"></textarea><div class="copy-hint" style="margin-top:6px">This text is used for Discord and X posts. Use {name}, {link}, {gtd}, {fcfs}, {description} and they will be replaced automatically.</div></div>' +
        '<div class="field" style="margin-top:12px"><label>Server invite link (auto-generated)</label><div class="row" style="gap:6px;align-items:center"><input class="input mono" id="cbDiscordInviteOut" type="text" readonly placeholder="Pick a post channel, then press Generate invite link"><button class="btn btn-ghost btn-sm" id="cbDiscordGenInvite" type="button">Generate invite link</button><button class="btn btn-ghost btn-sm" id="cbDiscordCopyInvite" type="button">Copy</button></div><div class="copy-hint" style="margin-top:6px">Creates a permanent invite to the campaign post channel. Paste it into a Discord task’s invite link if you want.</div></div>' +
        '<div class="row" style="margin-top:12px;gap:14px;flex-wrap:wrap">' +
          '<label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ink-soft);font-family:var(--mono)"><input type="checkbox" id="cbDiscordAnnounce"' + (c.discordAnnounce === false ? "" : " checked") + '> Auto-post campaign when launched</label>' +
          '<label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ink-soft);font-family:var(--mono)"><input type="checkbox" id="cbDiscordWinners"' + (c.discordWinners === false ? "" : " checked") + '> Auto-post winners when raffled/ended</label>' +
          '<label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ink-soft);font-family:var(--mono)"><input type="checkbox" id="cbDiscordReminder"' + (c.discordReminder === false ? "" : " checked") + '> Send reminder 24h before end</label>' +
        '</div>' +
        '<div class="row" style="margin-top:14px;flex-wrap:wrap;gap:8px">' +
          '<button class="btn btn-ghost btn-sm" id="cbDiscordLoadGuilds" type="button">Connect Discord</button>' +
          '<button class="btn btn-dark btn-sm" id="cbDiscordSaveBtn" type="button">Save Discord settings</button>' +
          '<button class="btn btn-ghost btn-sm" id="cbDiscordTestBtn" type="button">Send test message</button>' +
          (isEdit ? '<button class="btn btn-ghost btn-sm" id="cbDiscordPostBtn" type="button">Post campaign now</button><label class="cb-x-opt" style="display:inline-flex;align-items:center;gap:6px;font-size:12px;margin-left:8px"><input type="checkbox" id="cbAlsoX" style="width:14px;height:14px;accent-color:#c8ff00"> Also post to X</label><button class="btn btn-ghost btn-sm" id="cbPostXBtn" type="button" title="Opens X with your post ready — press Post on X. Free, no API key.">Post to X ↗ (opens X)</button><button class="btn btn-ghost btn-sm" id="cbCopyXBtn" type="button">Copy X post</button><button class="btn btn-ghost btn-sm" id="cbResetTplBtn" type="button">Auto write-up</button><button class="btn btn-ghost btn-sm" id="cbDiscordWinnersBtn" type="button">Post winners now</button>' : "") +
        '</div>' +
        '<div class="msg" id="cbDiscordMsg" style="margin-top:8px"></div>' +
        '<div class="copy-hint" id="cbDiscordStatus" style="margin-top:6px"></div>' +
      '</div></div>' +

      '<div class="msg" id="cbMsg" style="margin-top:16px"></div>' +
      '<div class="row" style="margin-top:16px">' +
        '<button class="btn btn-sienna" id="cbSave" type="button">' + (isEdit ? "Save changes" : "Create campaign") + '</button>' +
        '<button class="btn btn-ghost" id="cbCancel" type="button">Cancel</button>' +
      '</div>';

    renderBuilderTasks();
    BeliefDiscord.getStatus(true).then((cfg) => {
      const h = document.getElementById("cbDiscordHint");
      if (!h) return;
      h.textContent = (cfg && cfg.configured)
        ? "Discord verification is configured site-wide" + (cfg.guildId ? " (server " + cfg.guildId + ")" : "") + (cfg.role ? " · default role: " + cfg.role : "") + ". Discord tasks with Verify on will be checked automatically."
        : "Discord verification is not configured site-wide yet (Admin → Discord verification). Discord tasks will show a join link and manual Done tick until it is set up.";
    });
    cbInitDiscordCard(c || {});
    (function wireReqChain() {
      const sel = document.getElementById("cbReqChain");
      const hint = document.getElementById("cbReqChainHint");
      if (!sel) return;
      const apply = () => {
        const mode = sel.value || "evm";
        document.querySelectorAll(".cbEvmOnly").forEach((el) => { el.hidden = mode === "solana"; });
        document.querySelectorAll(".cbSolOnly").forEach((el) => { el.hidden = mode === "evm"; });
        if (hint) hint.textContent = mode === "solana"
          ? "Claimants verify with a Solana wallet. We count NFTs in their Solana wallet (matching the mint above if set) via the public Solana RPC."
          : mode === "both"
            ? "Claimants can choose EVM or Solana. EVM counts the NFT contract above; Solana counts NFTs matching the Solana mint above (or any NFT if blank)."
            : "Claimants verify with an EVM wallet (0x…) on Robinhood Chain.";
      };
      sel.addEventListener("change", apply);
      apply();
    })();
    const nameEl = document.getElementById("cbName");
    const slugEl = document.getElementById("cbSlug");
    let slugTouched = !!slugEl.value;
    slugEl.addEventListener("input", () => { slugTouched = true; });
    nameEl.addEventListener("input", () => {
      if (slugTouched) return;
      const s = nameEl.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
      slugEl.value = s;
    });
    document.getElementById("cbAddTask").addEventListener("click", () => {
      collectBuilderTasks();
      mgrState.tasks.push({ id: "task-" + Date.now(), label: "", url: "", type: "follow" });
      renderBuilderTasks();
    });
    const _addDiscordBtn = document.getElementById("cbAddDiscordTask");
    if (_addDiscordBtn) _addDiscordBtn.addEventListener("click", () => {
      collectBuilderTasks();
      mgrState.tasks.push({ id: "task-" + Date.now(), label: "", url: "", type: "discord", verify: true });
      renderBuilderTasks();
    });
    document.getElementById("mgrBackList").addEventListener("click", () => { cbDraft.saveNow(); showMgrView("list"); mgrLoadCampaigns(); });
    document.getElementById("cbCancel").addEventListener("click", () => { cbDraft.saveNow(); showMgrView("list"); mgrLoadCampaigns(); });
    document.getElementById("cbSave").addEventListener("click", saveBuilder);
    // Autosave the draft as the manager types or changes anything.
    const _bw = document.getElementById("mgrBuilderView");
    if (_bw && !_bw.__draftBound) {
      _bw.__draftBound = true;
      _bw.addEventListener("input", () => cbDraft.schedule(), true);
      _bw.addEventListener("change", () => cbDraft.schedule(), true);
      _bw.addEventListener("click", (e) => {
        const t = e.target;
        if (t && t.closest && t.closest("#cbAddTask, [data-cb-remove-task], [data-cb-rm], [data-cb-task-up], [data-cb-task-down]")) setTimeout(() => cbDraft.saveNow(), 0);
      }, true);
    }
  }
  let _cbGuilds = [];
  let _cbChannels = [];
  function cbDiscordMsg(text, kind) {
    const n = document.getElementById("cbDiscordMsg");
    if (!n) return;
    n.textContent = text || "";
    n.className = "msg" + (text ? " show " + (kind || "ok") : "");
  }
  function cbDiscordStatusLine(text) {
    const n = document.getElementById("cbDiscordStatus");
    if (n) n.textContent = text || "";
  }
  function cbFillGuilds(selectedId, placeholder) {
    const sel = document.getElementById("cbDiscordGuild");
    if (!sel) return;
    const ph = placeholder || (_cbGuilds.length ? "— Choose a server —" : "— No servers found —");
    const opts = ['<option value="">' + esc(ph) + '</option>'].concat(_cbGuilds.map((g) => {
      const locked = g.canManage === false;
      return '<option value="' + esc(g.id) + '"' + (g.id === selectedId ? " selected" : "") + (locked ? " disabled" : "") + '>' + esc(g.name) + (g.botIn === false ? " (bot not in server)" : "") + (locked ? " (no Manage Server permission)" : "") + '</option>';
    }));
    sel.innerHTML = opts.join("");
  }
  let _cbDiscordRoles = [];
  let _cbRoleTickets = [];
  let _cbGuildRolesCache = {};
  let _cbGuildRolePromises = {};
  function cbRoleCsv(role) { return String(role || "").split(",").map((x) => x.trim()).filter(Boolean); }
  function cbRoleOptionsHtml(selectedCsv) {
    const vals = cbRoleCsv(selectedCsv);
    const want = vals.map((x) => x.toLowerCase());
    if (!_cbDiscordRoles.length) {
      if (!want.length) return '<option value="">Pick a Discord server to load roles</option>';
      return vals.map((x) => '<option value="' + esc(x) + '" selected>' + esc(x) + '</option>').join("");
    }
    const ids = _cbDiscordRoles.map((r) => String(r.id).toLowerCase());
    const names = _cbDiscordRoles.map((r) => String(r.name).toLowerCase());
    let html = _cbDiscordRoles.map((ro) => {
      const picked = want.indexOf(String(ro.id).toLowerCase()) >= 0 || want.indexOf(String(ro.name).toLowerCase()) >= 0;
      return '<option value="' + esc(ro.name) + '"' + (picked ? " selected" : "") + '>' + esc(ro.name) + '</option>';
    }).join("");
    // keep legacy values that don't match any loaded role
    cbRoleCsv(selectedCsv).forEach((v) => {
      if (ids.indexOf(v.toLowerCase()) < 0 && names.indexOf(v.toLowerCase()) < 0) html += '<option value="' + esc(v) + '" selected>' + esc(v) + '</option>';
    });
    return html;
  }
  function cbRoleValue(el) {
    if (!el) return "";
    if (el.multiple) return Array.from(el.selectedOptions || []).map((o) => o.value).filter(Boolean).join(",");
    return (el.value || "").trim();
  }
  function cbCheckedRoles() {
    return Array.from(document.querySelectorAll("#cbDiscordRoleList .cb-role-check:checked")).map((cb) => ({ id: String(cb.dataset.roleId || ""), name: String(cb.dataset.roleName || "") }));
  }
  function cbFillRoleTickets() {
    const list = document.getElementById("cbDiscordRoleList");
    const box = document.getElementById("cbDiscordRoleTickets");
    if (!list) return;
    if (!_cbDiscordRoles.length) {
      list.innerHTML = '<span class="copy-hint">Pick a server to load roles.</span>';
      if (box) box.textContent = "Pick a server to load roles.";
      return;
    }
    list.innerHTML = _cbDiscordRoles.map((ro) => {
      const found = _cbRoleTickets.find((t) => String(t.role).toLowerCase() === String(ro.id).toLowerCase() || String(t.role).toLowerCase() === String(ro.name).toLowerCase());
      return '<label class="role-chip"><input type="checkbox" class="cb-role-check" data-role-id="' + esc(ro.id) + '" data-role-name="' + esc(ro.name) + '"' + (found ? " checked" : "") + '><span>' + esc(ro.name) + '</span></label>';
    }).join("");
    list.querySelectorAll(".cb-role-check").forEach((cb) => cb.addEventListener("change", () => { cbFillTicketInputs(); }));
    cbFillTicketInputs();
    cbRenderMentionRoles();
  }
  function cbMentionCsv() { const el = document.getElementById("cbDiscordMentionRole"); return ((el && el.value) || "").split(",").map((x) => x.trim()).filter(Boolean); }
  function cbRenderMentionRoles() {
    const box = document.getElementById("cbDiscordMentionList");
    if (!box) return;
    const want = cbMentionCsv().map((x) => x.toLowerCase());
    if (!_cbDiscordRoles.length) {
      box.innerHTML = '<span class="copy-hint">' + (want.length ? "Saved: " + esc(want.join(", ")) : "Pick a server to load roles.") + '</span>';
      return;
    }
    const ids = _cbDiscordRoles.map((r) => String(r.id).toLowerCase());
    const names = _cbDiscordRoles.map((r) => String(r.name).toLowerCase());
    let html = _cbDiscordRoles.map((ro) => {
      const picked = want.indexOf(String(ro.id).toLowerCase()) >= 0 || want.indexOf(String(ro.name).toLowerCase()) >= 0;
      return '<label class="role-chip"><input type="checkbox" class="cb-mention-check" data-role-id="' + esc(ro.id) + '" data-role-name="' + esc(ro.name) + '"' + (picked ? " checked" : "") + '><span>' + esc(ro.name) + '</span></label>';
    }).join("");
    cbMentionCsv().forEach((v) => {
      if (ids.indexOf(v.toLowerCase()) < 0 && names.indexOf(v.toLowerCase()) < 0) {
        html += '<label class="role-chip"><input type="checkbox" class="cb-mention-check" data-role-id="' + esc(v) + '" data-role-name="' + esc(v) + '" checked><span>' + esc(v) + '</span></label>';
      }
    });
    box.innerHTML = html;
    box.querySelectorAll(".cb-mention-check").forEach((cb) => cb.addEventListener("change", () => { cbSyncMentionFromChecks(); }));
  }
  function cbSyncMentionFromChecks() {
    const ids = Array.from(document.querySelectorAll("#cbDiscordMentionList .cb-mention-check:checked")).map((cb) => String(cb.dataset.roleId || "")).filter(Boolean);
    const hid = document.getElementById("cbDiscordMentionRole");
    if (hid) hid.value = ids.join(",");
  }
  function cbCollectMentionIds() {
    const box = document.getElementById("cbDiscordMentionList");
    const boxes = box ? Array.from(box.querySelectorAll(".cb-mention-check")) : [];
    if (boxes.length) {
      // Roles are loaded: use what the manager ticked (empty = unticked all).
      return boxes.filter((cb) => cb.checked).map((cb) => String(cb.dataset.roleId || "")).filter(Boolean).join(",");
    }
    // Roles not loaded yet: keep the saved mention roles instead of wiping them.
    const hid = document.getElementById("cbDiscordMentionRole");
    if (hid && String(hid.value || "").trim()) return String(hid.value).trim();
    const picked = [];
    if (picked.length) return picked.join(",");
    // No mention role ticked: tag the roles selected for the campaign (raffle roles).
    try {
      const tickets = JSON.parse(cbCollectRoleTickets ? JSON.stringify(cbCollectRoleTickets()) : "[]");
      const ids = [];
      (tickets || []).forEach((t) => { const id = String((t && t.role) || ""); if (/^[0-9]{5,25}$/.test(id) && ids.indexOf(id) < 0) ids.push(id); });
      if (ids.length) return ids.join(",");
    } catch (e) {}
    return "";
  }
  function cbFillTicketInputs() {
    const box = document.getElementById("cbDiscordRoleTickets");
    if (!box) return;
    const checked = cbCheckedRoles();
    if (!checked.length) { box.textContent = "Tick roles above to set tickets."; return; }
    box.innerHTML = checked.map((c) => {
      const ro = _cbDiscordRoles.find((r) => String(r.id) === c.id) || { id: c.id, name: c.name };
      const found = _cbRoleTickets.find((t) => String(t.role).toLowerCase() === String(ro.id).toLowerCase() || String(t.role).toLowerCase() === String(ro.name).toLowerCase());
      return '<div class="role-ticket-row"><span>' + esc(ro.name) + '</span><input class="input mono cb-role-tickets" data-role-id="' + esc(ro.id) + '" data-role-name="' + esc(ro.name) + '" type="number" min="1" max="100" step="1" placeholder="1" value="' + (found ? esc(found.tickets) : "") + '"></div>';
    }).join("");
  }
  function cbCollectRoleTickets() {
    const out = [];
    document.querySelectorAll("#cbDiscordRoleTickets .cb-role-tickets").forEach((inp) => {
      const n = Math.max(0, Math.floor(Number(inp.value) || 0));
      if (n > 0) out.push({ role: inp.dataset.roleId, name: inp.dataset.roleName, tickets: Math.min(100, n) });
    });
    return out;
  }
  function cbDefaultDiscordRoles() {
    const checked = cbCheckedRoles().map((c) => c.name).filter(Boolean);
    if (checked.length) return checked;
    const mention = cbCheckedMentions().map((c) => c.name).filter(Boolean);
    if (mention.length) return mention;
    return [];
  }
  function cbCheckedMentions() {
    return Array.from(document.querySelectorAll("#cbDiscordMentionList .cb-mention-check:checked")).map((cb) => ({ id: String(cb.dataset.roleId || ""), name: String(cb.dataset.roleName || "") }));
  }
  function cbGuildById(gid) {
    gid = String(gid || "");
    if (!gid) return null;
    return (_cbGuilds || []).find((g) => String(g.id) === gid) || null;
  }
  function cbGuildJoinOnly(g) {
    return !g || g.botIn === false || g.canManage === false;
  }
  function cbReadGuildRoles(gid) {
    gid = String(gid || "");
    if (!gid) return null;
    if (_cbGuildRolesCache[gid] && _cbGuildRolesCache[gid].status === "ok") return _cbGuildRolesCache[gid].roles;
    try {
      const raw = JSON.parse(localStorage.getItem("belief_dc_roles_" + gid) || "null");
      if (Array.isArray(raw) && raw.length) {
        _cbGuildRolesCache[gid] = { status: "ok", roles: raw };
        return raw;
      }
    } catch (e) {}
    return null;
  }
  function cbRoleOptionsForRow(selectedCsv, selectedIdCsv, roles) {
    const vals = cbRoleCsv(selectedCsv);
    const ids = cbRoleCsv(selectedIdCsv).map((x) => x.toLowerCase());
    const want = vals.map((x) => x.toLowerCase());
    const list = Array.isArray(roles) ? roles : [];
    const roleIds = list.map((r) => String(r.id).toLowerCase());
    const names = list.map((r) => String(r.name).toLowerCase());
    let html = '<option value="">No role / join only</option>';
    list.forEach((ro) => {
      const picked = ids.indexOf(String(ro.id).toLowerCase()) >= 0 || want.indexOf(String(ro.name).toLowerCase()) >= 0;
      html += '<option value="' + esc(ro.name) + '" data-role-id="' + esc(ro.id) + '"' + (picked ? " selected" : "") + '>' + esc(ro.name) + '</option>';
    });
    vals.forEach((v, idx) => {
      if (roleIds.indexOf(v.toLowerCase()) < 0 && names.indexOf(v.toLowerCase()) < 0) {
        const rid = ids[idx] || "";
        html += '<option value="' + esc(v) + '"' + (rid ? ' data-role-id="' + esc(rid) + '"' : "") + ' selected>' + esc(v) + '</option>';
      }
    });
    return html;
  }
  function cbRowRoleOptionsHtml(t) {
    const gid = String((t && t.guildId) || "");
    const guild = cbGuildById(gid);
    if (gid && guild && cbGuildJoinOnly(guild)) return '<option value="">No role / join only</option>';
    const roles = gid ? (cbReadGuildRoles(gid) || []) : [];
    return cbRoleOptionsForRow((t && t.role) || "", (t && t.roleId) || "", roles);
  }
  function cbServerOptionsHtml(selectedId, selectedName) {
    selectedId = String(selectedId || "");
    const list = _cbGuilds || [];
    let html = '<option value="">' + (list.length ? "— Choose a server —" : "— Connect Discord to list servers —") + '</option>';
    let found = false;
    list.forEach((g) => {
      const joinOnly = cbGuildJoinOnly(g);
      const label = String(g.name || g.id) + (g.botIn === false ? " (join only — bot not in server)" : (g.canManage === false ? " (join only — no role permission)" : ""));
      if (String(g.id) === selectedId) found = true;
      html += '<option value="' + esc(g.id) + '" data-guild-name="' + esc(g.name || g.id) + '"' + (joinOnly ? ' data-join-only="1"' : "") + (String(g.id) === selectedId ? " selected" : "") + '>' + esc(label) + '</option>';
    });
    if (selectedId && !found) {
      html += '<option value="' + esc(selectedId) + '" data-guild-name="' + esc(selectedName || selectedId) + '" selected>' + esc(selectedName || ("Server " + selectedId)) + ' (saved)</option>';
    }
    return html;
  }
  function cbSetRowJoinOnly(row, message) {
    row.dataset.rolesState = "join_only";
    const roleEl = row.querySelector('[data-tf="role"]');
    const verifyEl = row.querySelector('[data-tf="verify"]');
    const vwrap = row.querySelector('[data-tf="verifywrap"]');
    const note = row.querySelector('[data-tf="extnote"]');
    if (roleEl) {
      roleEl.innerHTML = '<option value="">No role / join only</option>';
      roleEl.value = "";
      roleEl.disabled = true;
    }
    if (verifyEl) { verifyEl.checked = false; verifyEl.disabled = true; }
    if (vwrap) vwrap.hidden = false;
    if (note) {
      note.hidden = false;
      note.textContent = message || "Join only (no role required) — the bot isn’t connected to this server or can’t assign roles here.";
    }
  }
  function cbSetRowRolesUi(row, gid, state) {
    const roleEl = row.querySelector('[data-tf="role"]');
    const verifyEl = row.querySelector('[data-tf="verify"]');
    const vwrap = row.querySelector('[data-tf="verifywrap"]');
    const note = row.querySelector('[data-tf="extnote"]');
    const guild = cbGuildById(gid);
    if (!gid) {
      row.dataset.rolesState = "none";
      const savedRole = roleEl ? (roleEl.dataset.savedRole || "") : "";
      const savedRoleId = roleEl ? (roleEl.dataset.savedRoleId || "") : "";
      if (roleEl) {
        roleEl.innerHTML = cbRoleOptionsForRow(savedRole, savedRoleId, []);
        roleEl.disabled = false;
      }
      if (verifyEl) verifyEl.disabled = false;
      if (vwrap) vwrap.hidden = false;
      if (note) {
        note.hidden = false;
        note.textContent = "Pick a server to load its roles, or leave it empty for join-only (no role required).";
      }
      return;
    }
    if (!guild) {
      cbSetRowJoinOnly(row, "Join only (no role required) — this server isn’t in your connected Discord list.");
      return;
    }
    if (cbGuildJoinOnly(guild)) {
      cbSetRowJoinOnly(row, guild.botIn === false
        ? "Join only (no role required) — the bot isn’t in this server, so no role can be checked."
        : "Join only (no role required) — you don’t have role permission in this server.");
      return;
    }
    if (state === "loading") {
      row.dataset.rolesState = "loading";
      if (roleEl) {
        roleEl.innerHTML = '<option value="">Loading roles…</option>';
        roleEl.disabled = true;
      }
      if (verifyEl) verifyEl.disabled = true;
      if (vwrap) vwrap.hidden = false;
      if (note) { note.hidden = false; note.textContent = "Loading roles for this server…"; }
      return;
    }
    if (state === "error") {
      cbSetRowJoinOnly(row, "Join only (no role required) — couldn’t load roles for this server.");
      return;
    }
    row.dataset.rolesState = "ok";
    const roles = cbReadGuildRoles(gid) || [];
    const savedRole = roleEl ? (roleEl.dataset.savedRole || "") : "";
    const savedRoleId = roleEl ? (roleEl.dataset.savedRoleId || "") : "";
    if (roleEl) {
      roleEl.innerHTML = cbRoleOptionsForRow(savedRole, savedRoleId, roles);
      roleEl.disabled = false;
    }
    if (verifyEl) verifyEl.disabled = false;
    if (vwrap) vwrap.hidden = false;
    if (note) {
      note.hidden = false;
      note.textContent = roles.length
        ? "Roles loaded for this server only. Pick a required role, or “No role / join only”."
        : "Join only (no role required) — no assignable roles were found in this server.";
    }
  }
  function cbApplyRowRoleSelection(row) {
    const roleEl = row.querySelector('[data-tf="role"]');
    if (!roleEl || roleEl.disabled) return;
    const vals = Array.from(roleEl.selectedOptions || []).map((o) => o.value).filter(Boolean);
    if (!vals.length) {
      Array.from(roleEl.options).forEach((o) => { if (o.value) o.selected = false; });
    } else {
      Array.from(roleEl.options).forEach((o) => { if (!o.value) o.selected = false; });
    }
    const selected = Array.from(roleEl.selectedOptions || []).filter((o) => o.value);
    roleEl.dataset.savedRole = selected.map((o) => o.value).join(",");
    roleEl.dataset.savedRoleId = selected.map((o) => o.getAttribute("data-role-id") || "").filter(Boolean).join(",");
  }
  async function cbLoadGuildRolesForRow(row, gid, force) {
    gid = String(gid || "");
    const roleEl = row.querySelector('[data-tf="role"]');
    if (roleEl && !roleEl.disabled) {
      roleEl.dataset.savedRole = cbRoleValue(roleEl);
      roleEl.dataset.savedRoleId = Array.from(roleEl.selectedOptions || []).map((o) => o.getAttribute("data-role-id") || "").filter(Boolean).join(",");
    }
    if (!gid) { cbSetRowRolesUi(row, "", "none"); return; }
    const guild = cbGuildById(gid);
    if (!guild || cbGuildJoinOnly(guild)) { cbSetRowRolesUi(row, gid, "join_only"); return; }
    const cached = cbReadGuildRoles(gid);
    if (cached && !force) { cbSetRowRolesUi(row, gid, "ok"); return; }
    cbSetRowRolesUi(row, gid, "loading");
    let p = _cbGuildRolePromises[gid];
    if (!p) {
      p = mgrApi({ action: "managerDiscordRoles", guildId: gid }).then((r) => {
        if (r && r.ok && Array.isArray(r.roles)) {
          _cbGuildRolesCache[gid] = { status: "ok", roles: r.roles };
          try { localStorage.setItem("belief_dc_roles_" + gid, JSON.stringify(r.roles)); } catch (e) {}
          return { ok: true, roles: r.roles };
        }
        return { ok: false, error: (r && r.error) || "Couldn’t load roles." };
      }).catch((e) => ({ ok: false, error: (e && e.message) || "Couldn’t load roles." })).finally(() => { delete _cbGuildRolePromises[gid]; });
      _cbGuildRolePromises[gid] = p;
    }
    const res = await p;
    const wrap = document.getElementById("cbTaskRows");
    if (!wrap) return;
    wrap.querySelectorAll(".mgr-task-row").forEach((r) => {
      const gsel = r.querySelector('[data-tf="guild"]');
      const curGid = gsel ? String(gsel.value || "") : "";
      if (curGid !== gid) return;
      if (res && res.ok) cbSetRowRolesUi(r, gid, "ok");
      else cbSetRowRolesUi(r, gid, "error");
    });
  }
  function cbRefreshTaskServerSelects() {
    const wrap = document.getElementById("cbTaskRows");
    if (!wrap) return;
    wrap.querySelectorAll(".mgr-task-row").forEach((row) => {
      const typeEl = row.querySelector('[data-tf="type"]');
      const gsel = row.querySelector('[data-tf="guild"]');
      if (!gsel || !typeEl || typeEl.value !== "discord") return;
      const cur = gsel.value || row.dataset.guildId || "";
      const opt = gsel.options[gsel.selectedIndex];
      const curName = row.dataset.guildName || (opt && opt.dataset ? opt.dataset.guildName : "") || "";
      gsel.innerHTML = cbServerOptionsHtml(cur, curName);
      if (cur) {
        row.dataset.guildId = cur;
        const g = cbGuildById(cur);
        row.dataset.guildName = g ? (g.name || cur) : (curName || cur);
        if (!_cbGuildRolesCache[cur] && g && !cbGuildJoinOnly(g)) cbLoadGuildRolesForRow(row, cur, false);
        else if (g && cbGuildJoinOnly(g)) cbSetRowRolesUi(row, cur, "join_only");
        else if (_cbGuildRolesCache[cur] && _cbGuildRolesCache[cur].status === "ok") cbSetRowRolesUi(row, cur, "ok");
      } else {
        cbSetRowRolesUi(row, "", "none");
      }
    });
  }
  function cbRefreshTaskRoleSelects() {
    const wrap = document.getElementById("cbTaskRows");
    if (!wrap) return;
    wrap.querySelectorAll(".mgr-task-row").forEach((row) => {
      const typeEl = row.querySelector('[data-tf="type"]');
      const gsel = row.querySelector('[data-tf="guild"]');
      const roleEl = row.querySelector('[data-tf="role"]');
      if (!roleEl || !typeEl || typeEl.value !== "discord") return;
      const gid = gsel ? String(gsel.value || "") : String(row.dataset.guildId || "");
      if (gid && _cbGuildRolesCache[gid] && _cbGuildRolesCache[gid].status === "ok") cbSetRowRolesUi(row, gid, "ok");
    });
  }
  async function cbLoadRoles(guildId) {
    _cbDiscordRoles = [];
    cbFillRoleTickets();
    cbRefreshTaskRoleSelects();
    if (!guildId) return;
    const ck = "belief_dc_roles_" + guildId;
    let cached = [];
    try { cached = JSON.parse(localStorage.getItem(ck) || "[]"); } catch (e) { cached = []; }
    if (Array.isArray(cached) && cached.length) { _cbDiscordRoles = cached; _cbGuildRolesCache[String(guildId)] = { status: "ok", roles: _cbDiscordRoles }; cbFillRoleTickets(); cbRefreshTaskRoleSelects(); }
    try {
      const r = await mgrApi({ action: "managerDiscordRoles", guildId: guildId });
      if (r && r.ok) {
        _cbDiscordRoles = r.roles || [];
        _cbGuildRolesCache[String(guildId)] = { status: "ok", roles: _cbDiscordRoles };
        try { localStorage.setItem(ck, JSON.stringify(_cbDiscordRoles)); } catch (e) {}
        cbFillRoleTickets();
        cbRefreshTaskRoleSelects();
      } else {
        const box = document.getElementById("cbDiscordMsg");
        if (box) {
          box.innerHTML = esc((r && r.error) || "Couldn’t load roles.") + (r && r.inviteUrl ? ' <a href="' + esc(r.inviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot to this server ↗</a>' : "") + (r && r.adminInviteUrl ? ' · <a href="' + esc(r.adminInviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot with Administrator ↗</a>' : "");
          box.className = "msg show err";
        }
      }
    } catch (e) { cbDiscordMsg((e && e.message) || "Couldn’t load roles.", "err"); }
  }
  function cbFillChannels(selectedId) {
    const sel = document.getElementById("cbDiscordChannel");
    const wsel = document.getElementById("cbDiscordWinnersChannel");
    const build = (chosen) => {
      if (!_cbChannels.length) return '<option value="">— No text channels found —</option>';
      return ['<option value="">— Choose a channel —</option>'].concat(_cbChannels.map((ch) => '<option value="' + esc(ch.id) + '"' + (ch.id === chosen ? " selected" : "") + '>#' + esc(ch.name) + '</option>')).join("");
    };
    if (sel) sel.innerHTML = build(selectedId);
    if (wsel) wsel.innerHTML = build(wsel.value || "");
  }
  async function cbLoadChannels(guildId, selectedChannelId) {
    _cbChannels = [];
    cbFillChannels(selectedChannelId || "");
    if (!guildId) return { ok: false };
    const ckCh = "belief_dc_channels_" + guildId;
    let cachedCh = [];
    try { cachedCh = JSON.parse(localStorage.getItem(ckCh) || "[]"); } catch (e) { cachedCh = []; }
    if (Array.isArray(cachedCh) && cachedCh.length) { _cbChannels = cachedCh; cbFillChannels(selectedChannelId || ""); }
    cbLoadRoles(guildId).catch(() => {});
    try {
      const r = await mgrApi({ action: "managerDiscordChannels", guildId: guildId });
      if (r && r.ok) {
        _cbChannels = r.channels || [];
        try { localStorage.setItem(ckCh, JSON.stringify(_cbChannels)); } catch (e) {}
        cbFillChannels(selectedChannelId || "");
        if (r.guildName && /^[0-9]{5,25}$/.test(String(guildId))) {
          const g = _cbGuilds.find((x) => x.id === String(guildId));
          if (g && (!g.name || g.name.indexOf("Server ") === 0)) { g.name = r.guildName; cbFillGuilds(String(guildId)); }
        }
        return { ok: true, channels: _cbChannels };
      }
      const box = document.getElementById("cbDiscordMsg");
      if (box) {
        box.innerHTML = esc((r && r.error) || "Couldn’t load channels.") + (r && r.inviteUrl ? ' <a href="' + esc(r.inviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot to this server ↗</a>' : "") + (r && r.adminInviteUrl ? ' · <a href="' + esc(r.adminInviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot with Administrator ↗</a>' : "");
        box.className = "msg show err";
      }
      return { ok: false, error: (r && r.error) || "Couldn’t load channels." };
    } catch (e) { cbDiscordMsg((e && e.message) || "Couldn’t load channels.", "err"); return { ok: false, error: (e && e.message) || "Couldn’t load channels." }; }
  }
  async function cbManualGuildLoad() {
    const inp = document.getElementById("cbDiscordManualGuild");
    const btn = document.getElementById("cbDiscordUseManualGuild");
    const gid = ((inp && inp.value) || "").trim();
    if (!/^[0-9]{5,25}$/.test(gid)) { cbDiscordMsg("Enter a valid Discord Server ID (numbers only — right-click the server → Copy Server ID).", "err"); return; }
    cbDiscordMsg("Loading server…", "ok");
    if (btn) { btn.disabled = true; btn.textContent = "Loading…"; }
    if (!_cbGuilds.some((g) => g.id === gid)) _cbGuilds.push({ id: gid, name: "Server " + gid.slice(-4), canManage: true, botIn: true });
    cbFillGuilds(gid);
    const gsel2 = document.getElementById("cbDiscordGuild");
    if (gsel2) gsel2.value = gid;
    try {
      const res = await cbLoadChannels(gid, "");
      if (res && res.ok) cbDiscordMsg(_cbChannels.length ? ("Loaded " + _cbChannels.length + " channel" + (_cbChannels.length === 1 ? "" : "s") + ".") : "Loaded the server, but it has no text channels.", _cbChannels.length ? "ok" : "warn");
      else cbDiscordMsg((res && res.error) || "Couldn’t load that server — make sure the bot is in it.", "err");
    } finally { if (btn) { btn.disabled = false; btn.textContent = "Load server"; } }
  }
  function cbDiscordPayload() {
    const gsel = document.getElementById("cbDiscordGuild");
    const csel = document.getElementById("cbDiscordChannel");
    const wsel = document.getElementById("cbDiscordWinnersChannel");
    const g = _cbGuilds.find((x) => x.id === (gsel ? gsel.value : ""));
    const ch = _cbChannels.find((x) => x.id === (csel ? csel.value : ""));
    const wch = _cbChannels.find((x) => x.id === (wsel ? wsel.value : ""));
    return {
      discordGuildId: g ? g.id : "",
      discordGuildName: g ? g.name : "",
      discordChannelId: ch ? ch.id : "",
      discordChannelName: ch ? ch.name : "",
      discordWinnersChannelId: wch ? wch.id : "",
      discordWinnersChannelName: wch ? wch.name : "",
      discordRoleTickets: JSON.stringify(cbCollectRoleTickets()),
      discordMentionRoleIds: cbCollectMentionIds(),
      postTemplate: ((document.getElementById("cbPostTemplate") && document.getElementById("cbPostTemplate").value) || "").trim(),
      discordAnnounce: !!(document.getElementById("cbDiscordAnnounce") && document.getElementById("cbDiscordAnnounce").checked),
      discordWinners: !!(document.getElementById("cbDiscordWinners") && document.getElementById("cbDiscordWinners").checked),
      discordReminder: !!(document.getElementById("cbDiscordReminder") && document.getElementById("cbDiscordReminder").checked)
    };
  }
  async function cbInitDiscordCard(c) {
    const hint = document.getElementById("cbBotInviteHint");
    // Fill the bot-invite hint in the background so the Discord buttons below
    // work immediately (no waiting on the config request).
    BeliefDiscord.getStatus(true).then(function (cfg) {
      if (!hint) return;
      if (cfg && cfg.clientId) {
        hint.innerHTML = 'Invite the BELIEF bot with <b>View Channels + Send Messages</b> (re-invite if channels don’t load): <a href="https://discord.com/oauth2/authorize?client_id=' + encodeURIComponent(cfg.clientId) + '&scope=bot&permissions=3072" target="_blank" rel="noopener" style="text-decoration:underline">Add bot to server ↗</a> · <a href="https://discord.com/oauth2/authorize?client_id=' + encodeURIComponent(cfg.clientId) + '&scope=bot&permissions=8" target="_blank" rel="noopener" style="text-decoration:underline">Add bot with Administrator ↗</a>' + (cfg.botConfigured === false ? ' <span style="color:var(--err)">(bot token not set on the server yet — ask the site owner)</span>' : '');
      } else {
        hint.textContent = "Discord app is not configured on the server yet (Admin → Discord verification). Ask the site owner to set the Discord client ID and bot token.";
      }
    }).catch(function () {});
    let savedGuild = c.discordGuildId || "";
    let savedChannel = c.discordChannelId || "";
    let _dcSrc = c;
    // New campaign (no Discord saved on it yet): pre-fill the manager's own
    // Discord server/channel — whatever they saved last on any of their raffles.
    if (!savedGuild && !savedChannel) {
      try {
        const dr = await mgrApi({ action: "managerDiscordDefaults" });
        const dflt = (dr && dr.ok && dr.defaults) ? dr.defaults : null;
        if (dflt && (dflt.discordGuildId || dflt.discordChannelId)) {
          _dcSrc = Object.assign({}, dflt, { postTemplate: c.postTemplate || dflt.postTemplate || "" });
          savedGuild = dflt.discordGuildId || "";
          savedChannel = dflt.discordChannelId || "";
        }
      } catch (eDef) {}
    }
    const tplInit = document.getElementById("cbPostTemplate");
    if (tplInit) tplInit.value = _dcSrc.postTemplate || c.postTemplate || "";
    const mrInit = document.getElementById("cbDiscordMentionRole");
    if (mrInit) mrInit.value = _dcSrc.discordMentionRoleIds || "";
    try { _cbRoleTickets = _dcSrc.discordRoleTickets ? (typeof _dcSrc.discordRoleTickets === "string" ? JSON.parse(_dcSrc.discordRoleTickets) : _dcSrc.discordRoleTickets) : []; } catch (e) { _cbRoleTickets = []; }
    if (!Array.isArray(_cbRoleTickets)) _cbRoleTickets = [];
    if (_dcSrc !== c) {
      const _setChk = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.checked = !!v; };
      _setChk("cbDiscordAnnounce", _dcSrc.discordAnnounce);
      _setChk("cbDiscordWinners", _dcSrc.discordWinners);
      _setChk("cbDiscordReminder", _dcSrc.discordReminder);
    }

    if (savedGuild) {
      _cbGuilds = [{ id: savedGuild, name: _dcSrc.discordGuildName || savedGuild, canManage: true }];
      cbFillGuilds(savedGuild);
      _cbChannels = savedChannel ? [{ id: savedChannel, name: _dcSrc.discordChannelName || savedChannel }] : [];
      if (_dcSrc.discordWinnersChannelId) _cbChannels.push({ id: _dcSrc.discordWinnersChannelId, name: _dcSrc.discordWinnersChannelName || _dcSrc.discordWinnersChannelId });
      const wselInit = document.getElementById("cbDiscordWinnersChannel");
      const wcnInit = document.getElementById("cbDiscordWinnersChannelName");
      if (wcnInit) wcnInit.value = _dcSrc.discordWinnersChannelName || "";
      cbFillChannels(savedChannel);
      if (wselInit && _dcSrc.discordWinnersChannelId) wselInit.value = _dcSrc.discordWinnersChannelId;
    }
    if (savedChannel) cbDiscordStatusLine((_dcSrc === c ? "Saved: " : "Your Discord: ") + (_dcSrc.discordGuildName || "server") + " → #" + (_dcSrc.discordChannelName || savedChannel) + (_dcSrc === c && c.discordAnnouncedAt ? " · posted " + shortDate(c.discordAnnouncedAt) : ""));
    async function cbLoadGuildsFromConnection(selectId, bundle) {
      try {
        let r = (bundle && bundle.guildsRes) || await mgrApi({ action: "managerDiscordGuilds" });
        if (!r || !r.ok || !(r.guilds && r.guilds.length)) {
          await new Promise((res) => setTimeout(res, 300));
          const b2 = await mgrApi({ action: "panelDiscordBundle", panelRole: "manager", guildId: "" });
          const r2 = b2 && b2.guildsRes;
          if (r2 && r2.ok && r2.guilds && r2.guilds.length) r = r2;
          else if (!r || !r.ok) r = r2 || r;
        }
        if (!r || !r.ok) {
          _cbGuilds = [];
          cbFillGuilds("", "— Couldn’t load servers —");
          cbDiscordMsg((r && r.error) || "Connect your Discord account to load your servers.", "err");
          if (r && r.needsReconnect) {
            const lb = document.getElementById("cbDiscordLoadGuilds");
            if (lb) lb.textContent = "Reconnect Discord (approve servers)";
            _cbDiscordConnected = false;
          }
          return;
        }
        _cbGuilds = r.guilds || [];
        cbRefreshTaskServerSelects();
        if (!_cbGuilds.length) {
          cbFillGuilds("", "— No servers found —");
          const d = (r && r.diag) || {};
          const sc = d.scopes ? " Token scopes: " + d.scopes + "." : "";
          const missingScope = d.scopes && d.scopes.indexOf("guilds") < 0;
          cbDiscordMsg("Discord returned 0 servers (HTTP " + (d.code || "?") + ")." + sc + (missingScope ? " The 'guilds' scope is missing — press Reconnect Discord and approve the servers permission." : " If you are in servers, press Reconnect Discord and approve the servers permission.") + (d.botOk === false && d.botCode === 401 ? " The bot token is invalid (401) — paste a fresh bot token in Admin → Discord verification and press Save." : (d.botOk === false ? " The bot lookup also failed (HTTP " + (d.botCode || "?") + ")." : "")), "err");
          return;
        }
        const wanted = selectId || (document.getElementById("cbDiscordGuild") && document.getElementById("cbDiscordGuild").value) || "";
        const cur = _cbGuilds.some((g) => g.id === wanted) ? wanted : "";
        cbFillGuilds(cur);
        cbDiscordMsg("Found " + _cbGuilds.length + " server" + (_cbGuilds.length === 1 ? "" : "s") + ". Pick a server and channel.", "ok");
        if (cur) {
          if (bundle && bundle.channelsRes && bundle.channelsRes.ok && String(bundle.channelsRes.guildId) === String(cur)) {
            _cbChannels = bundle.channelsRes.channels || [];
            try { localStorage.setItem("belief_dc_channels_" + cur, JSON.stringify(_cbChannels)); } catch (e) {}
            cbFillChannels(savedChannel || "");
            if (bundle.rolesRes && bundle.rolesRes.ok && String(bundle.rolesRes.guildId) === String(cur)) {
              _cbDiscordRoles = bundle.rolesRes.roles || [];
              _cbGuildRolesCache[String(cur)] = { status: "ok", roles: _cbDiscordRoles };
              try { localStorage.setItem("belief_dc_roles_" + cur, JSON.stringify(_cbDiscordRoles)); } catch (e) {}
              cbFillRoleTickets();
              cbRefreshTaskRoleSelects();
            } else {
              await cbLoadRoles(cur);
            }
          } else {
            await cbLoadChannels(cur, savedChannel);
          }
        }
      } catch (e) { cbDiscordMsg((e && e.message) || "Couldn’t load servers.", "err"); }
    }
    let _cbDiscordConnected = false;
    let _cbConnRefreshing = false;
    let _cbConnPromise = null;
    let _cbConnLastAt = 0;
    async function cbRefreshConnection(autoLoad) {
      if (_cbConnRefreshing) {
        try { await _cbConnPromise; } catch (e) {}
        if (!autoLoad) return _cbDiscordConnected;
      }
      _cbConnPromise = cbRefreshConnectionOnce(autoLoad);
      return _cbConnPromise;
    }
    async function cbRefreshConnectionOnce(autoLoad) {
      _cbConnRefreshing = true;
      _cbConnLastAt = Date.now();
      const stateEl = document.getElementById("cbDiscordConnState");
      const discBtn = document.getElementById("cbDiscordDisconnectBtn");
      try {
        const wantGuild = (autoLoad && /^[0-9]{5,25}$/.test(String(savedGuild || ""))) ? savedGuild : "";
        const bundle = await mgrApi({ action: "panelDiscordBundle", panelRole: "manager", guildId: wantGuild, fresh: autoLoad ? "1" : "" });
        const st = bundle && bundle.status;
        if (st && st.ok && st.connected) {
          _cbDiscordConnected = true;
          if (stateEl) stateEl.textContent = "Connected as @" + (st.username || st.discordUsername || "Discord user") + ".";
          if (discBtn) discBtn.hidden = false;
          const lb = document.getElementById("cbDiscordLoadGuilds");
          if (lb) lb.textContent = "Refresh servers";
          if (autoLoad) await cbLoadGuildsFromConnection(savedGuild, bundle);
          return true;
        }
        _cbDiscordConnected = false;
        if (stateEl) stateEl.textContent = "Not connected — connect your Discord to list your servers.";
        if (discBtn) discBtn.hidden = true;
        const lb0 = document.getElementById("cbDiscordLoadGuilds");
        if (lb0) lb0.textContent = "Connect Discord";
        return false;
      } catch (e) { return _cbDiscordConnected; }
      finally { _cbConnRefreshing = false; }
    }
    let _cbOAuthReady = true; // optimistic; refreshed in background below
    BeliefDiscord.getStatus(true).then(function (sc) { _cbOAuthReady = !!(sc && (sc.oauthConfigured || (sc.clientId && sc.botConfigured))); }).catch(function () {});
    const loadBtn = document.getElementById("cbDiscordLoadGuilds");
    if (loadBtn) loadBtn.addEventListener("click", async () => {
      if (!_cbDiscordConnected) {
        if (!_cbOAuthReady) {
          cbDiscordMsg("Discord isn’t configured on the site yet. Ask the site owner to add the Discord Client ID and Client Secret in Admin → Discord verification, then press Connect Discord again.", "err");
          return;
        }
        cbDiscordMsg("Opening Discord sign-in…", "ok");
        loadBtn.disabled = true; loadBtn.textContent = "Connecting…";
        try { Object.keys(localStorage).forEach((k) => { if (k.indexOf("belief_dc_") === 0) localStorage.removeItem(k); }); } catch (e) {}
        clearBackendReadCache();
        let res = null;
        // Call connect immediately (no await first) so the popup opens inside the click.
        try { res = await BeliefDiscordPanel.connect(mgrApi, "manager", (m) => cbDiscordMsg(m, "ok")); }
        catch (e) { res = { ok: false, error: (e && e.message) || "Discord connection failed." }; }
        loadBtn.disabled = false; loadBtn.textContent = _cbDiscordConnected ? "Refresh servers" : "Connect Discord";
        if (!res || !res.ok) { cbDiscordMsg((res && res.error) || "Discord connection failed.", "err"); return; }
        // Fresh connection: load status + servers (+ saved server channels/roles) with retries.
        for (let attempt = 0; attempt < 8; attempt++) {
          await cbRefreshConnection(true);
          if (_cbGuilds.length) break;
          await new Promise((r) => setTimeout(r, 350));
        }
        if (!_cbGuilds.length) cbDiscordMsg("Connected, but no servers loaded yet — press Refresh servers.", "warn");
        return;
      }
      await cbRefreshConnection(false);
      await cbLoadGuildsFromConnection(savedGuild);
    });
    const genInv = document.getElementById("cbDiscordGenInvite");
    if (genInv) genInv.addEventListener("click", async () => {
      const csel = document.getElementById("cbDiscordChannel");
      const chId = csel ? csel.value : "";
      const out = document.getElementById("cbDiscordInviteOut");
      if (!chId) { cbDiscordMsg("Pick a campaign post channel first, then generate the invite link.", "err"); return; }
      genInv.disabled = true; genInv.textContent = "Generating…";
      try {
        const r = await mgrApi({ action: "managerDiscordInvite", channelId: chId, campaignId: (mgrState.editing && mgrState.editing.id) || "" });
        if (r && r.ok && r.url) {
          if (out) out.value = r.url;
          // Auto-fill the Discord task's invite link (when the campaign has a Discord task with no link yet).
          var filled = 0;
          document.querySelectorAll("#cbTaskRows .mgr-task-row").forEach(function (row) {
            var typeEl = row.querySelector('[data-tf="type"]');
            var urlEl = row.querySelector('[data-tf="url"]');
            if (!typeEl || !urlEl) return;
            if (String(typeEl.value || "").toLowerCase() !== "discord") return;
            if (String(urlEl.value || "").trim()) return;
            urlEl.value = r.url;
            try { urlEl.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
            filled++;
          });
          cbDiscordMsg(filled ? "Invite link generated and added to the Discord task." : "Invite link generated.", "ok");
        }
        else cbDiscordMsg((r && r.error) || "Couldn’t generate an invite link.", "err");
      } catch (e) { cbDiscordMsg((e && e.message) || "Couldn’t generate an invite link.", "err"); }
      finally { genInv.disabled = false; genInv.textContent = "Generate invite link"; }
    });
    const copyInv = document.getElementById("cbDiscordCopyInvite");
    if (copyInv) copyInv.addEventListener("click", async () => {
      const out = document.getElementById("cbDiscordInviteOut");
      const v = (out && out.value) || "";
      if (!v) return;
      try { await navigator.clipboard.writeText(v); copyInv.textContent = "Copied!"; setTimeout(() => { copyInv.textContent = "Copy"; }, 800); }
      catch (e) { try { out.select(); document.execCommand("copy"); } catch (e2) {} }
    });
    const discBtn = document.getElementById("cbDiscordDisconnectBtn");
    if (discBtn) discBtn.addEventListener("click", async () => {
      try {
        // Optimistic: show disconnected immediately.
        _cbGuilds = []; _cbChannels = []; _cbDiscordRoles = [];
        cbRefreshTaskServerSelects();
        _cbDiscordConnected = false;
        const stEl = document.getElementById("cbDiscordConnState");
        if (stEl) stEl.textContent = "Not connected — connect your Discord to list your servers.";
        discBtn.hidden = true;
        cbFillGuilds("", "— Connect Discord first —");
        cbFillChannels("");
        cbFillRoleTickets();
        await mgrApi({ action: "panelDiscordDisconnect", panelRole: "manager" });
        _cbGuilds = []; _cbChannels = [];
        _cbDiscordConnected = false;
        cbFillGuilds(""); cbFillChannels("");
        cbDiscordMsg("Discord disconnected.", "ok");
        await cbRefreshConnection(false);
      } catch (e) { cbDiscordMsg("Couldn’t disconnect Discord.", "err"); }
    });
    cbRefreshConnection(true);
    window.addEventListener("focus", () => {
      const card = document.getElementById("cbDiscordCard");
      if (!card || card.offsetParent === null) return;
      if (Date.now() - _cbConnLastAt < 4000) return;
      cbRefreshConnection(false).catch(() => {});
    });
    window.addEventListener("pageshow", (ev) => {
      const card = document.getElementById("cbDiscordCard");
      if (!card || card.offsetParent === null) return;
      if (ev && ev.persisted) { _cbDiscordConnected = false; _cbConnLastAt = 0; }
      setTimeout(() => { cbRefreshConnection(true).catch(() => {}); }, 50);
    });
    const gsel = document.getElementById("cbDiscordGuild");
    if (gsel) gsel.addEventListener("change", async () => {
      cbDiscordMsg("", "ok");
      const g = _cbGuilds.find((x) => x.id === gsel.value);
      if (g && g.botIn === false) {
        const box = document.getElementById("cbDiscordMsg");
        if (box) { box.innerHTML = 'The bot is not in this server yet — add it with <b>View Channels + Send Messages</b>: ' + (g.inviteUrl ? '<a href="' + esc(g.inviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot to this server ↗</a>' : '') + (g.adminInviteUrl ? ' · <a href="' + esc(g.adminInviteUrl) + '" target="_blank" rel="noopener" style="text-decoration:underline">Add bot with Administrator ↗</a>' : ''); box.className = "msg show err"; }
      }
      await cbLoadChannels(gsel.value, "");
    });
    // Manual server-ID loading is bound once at module level (works even before
    // this card finishes initialising). See cbManualGuildLoad below.
    const wselEl = document.getElementById("cbDiscordWinnersChannel");
    if (wselEl) wselEl.addEventListener("change", () => {
      const ch = _cbChannels.find((x) => x.id === wselEl.value);
      const wcn = document.getElementById("cbDiscordWinnersChannelName");
      if (wcn) wcn.value = ch ? ch.name : "";
    });
    const saveBtn = document.getElementById("cbDiscordSaveBtn");
    if (saveBtn) saveBtn.addEventListener("click", async () => {
      const pl = cbDiscordPayload();
      if (!pl.discordChannelId) { cbDiscordMsg("Pick a server and channel first.", "err"); return; }
      saveBtn.disabled = true; saveBtn.textContent = "Saving…";
      try {
        const payload = { action: "managerDiscordSave", guildId: pl.discordGuildId, guildName: pl.discordGuildName, channelId: pl.discordChannelId, channelName: pl.discordChannelName, winnersChannelId: pl.discordWinnersChannelId, winnersChannelName: pl.discordWinnersChannelName, roleTickets: pl.discordRoleTickets, mentionRoleIds: pl.discordMentionRoleIds, announce: pl.discordAnnounce, winners: pl.discordWinners, reminder: pl.discordReminder };
        if (mgrState.editing && mgrState.editing.id) payload.campaignId = mgrState.editing.id;
        const r = await mgrApi(payload);
        if (r && r.ok) {
          cbDiscordMsg("Discord settings saved" + (payload.campaignId ? " for this campaign." : " as your default for new campaigns."), "ok");
          cbDiscordStatusLine("Saved: " + pl.discordGuildName + " → #" + pl.discordChannelName);
          if (mgrState.editing) {
            Object.assign(mgrState.editing, pl);
            if (r.campaign) Object.assign(mgrState.editing, r.campaign);
          }
        } else cbDiscordMsg((r && r.error) || "Couldn’t save Discord settings.", "err");
      } catch (e) { cbDiscordMsg((e && e.message) || "Couldn’t save Discord settings.", "err"); }
      finally { saveBtn.disabled = false; saveBtn.textContent = "Save Discord settings"; }
    });
    const testBtn = document.getElementById("cbDiscordTestBtn");
    if (testBtn) testBtn.addEventListener("click", async () => {
      const pl = cbDiscordPayload();
      if (!pl.discordChannelId) { cbDiscordMsg("Pick a channel first.", "err"); return; }
      testBtn.disabled = true; testBtn.textContent = "Sending…";
      try {
        const payload = { action: "managerDiscordTest", channelId: pl.discordChannelId };
        if (mgrState.editing && mgrState.editing.id) payload.campaignId = mgrState.editing.id;
        const r = await mgrApi(payload);
        if (r && r.ok) cbDiscordMsg(r.message || "Test message sent.", "ok");
        else cbDiscordMsg((r && r.error) || "Test failed.", "err");
      } catch (e) { cbDiscordMsg((e && e.message) || "Test failed.", "err"); }
      finally { testBtn.disabled = false; testBtn.textContent = "Send test message"; }
    });
    const postBtn = document.getElementById("cbDiscordPostBtn");
    if (postBtn) postBtn.addEventListener("click", async () => {
      const alsoX = !!(document.getElementById("cbAlsoX") && document.getElementById("cbAlsoX").checked);
      // Open X synchronously with the prepared text (free method, no API key).
      let xOpened = false;
      if (alsoX) {
        let xText = window.__mgrPostText || "";
        if (!xText && window.__beliefClientWriteup) xText = window.__beliefClientWriteup(mgrState.editing || {});
        if (xText && window.__beliefOpenXComposer) xOpened = window.__beliefOpenXComposer(xText);
      }
      postBtn.disabled = true; postBtn.textContent = "Posting…";
      try {
        const r = await mgrApi({ action: "managerDiscordPostCampaign", campaignId: mgrState.editing.id });
        if (r && r.ok) {
          const okTxt = r.edited ? "Existing Discord post updated." : (r.message || "Posted.");
          cbDiscordMsg(okTxt, "ok");
          if (r.campaign) Object.assign(mgrState.editing, r.campaign);
          cbDiscordStatusLine("Posted " + shortDate(r.campaign && r.campaign.discordAnnouncedAt));
          if (alsoX) cbDiscordMsg(okTxt + (xOpened ? " X opened — press Post on X." : " Couldn’t open X — press “Copy X post”."), "ok");
        }
        else { cbDiscordMsg((r && r.error) || "Post failed.", "err"); }
      } catch (e) { cbDiscordMsg((e && e.message) || "Post failed.", "err"); }
      finally { postBtn.disabled = false; postBtn.textContent = "Post campaign now"; }
    });
    const winBtn = document.getElementById("cbDiscordWinnersBtn");
    if (winBtn) winBtn.addEventListener("click", async () => {
      winBtn.disabled = true; winBtn.textContent = "Posting…";
      try {
        const r = await mgrApi({ action: "managerDiscordPostWinners", campaignId: mgrState.editing.id });
        if (r && r.ok) cbDiscordMsg(r.message || "Winners posted.", "ok");
        else cbDiscordMsg((r && r.error) || "Post failed.", "err");
      } catch (e) { cbDiscordMsg((e && e.message) || "Post failed.", "err"); }
      finally { winBtn.disabled = false; winBtn.textContent = "Post winners now"; }
    });
  }

  function daoFollowTask() {
    const m = mgrState.manager || {};
    const handle = String(m.xHandle || "").replace(/^@+/, "").trim();
    if (!handle) return null;
    const url = "https://x.com/" + handle;
    return { id: "task-dao-follow", label: "Follow @" + handle + " on X", url: url, type: "follow", pinned: true };
  }
  function renderBuilderTasks() {
    const wrap = document.getElementById("cbTaskRows");
    if (!wrap) return;
    const dao = daoFollowTask();
    let html = "";
    if (dao) {
      html += '<div class="mgr-task-pinned"><span>' + esc(dao.label) + '</span><small>Always included</small></div>';
    }
    const editable = mgrState.tasks.filter((t) => t.id !== "task-dao-follow");
    if (!editable.length) {
      html += '<p class="sub" style="padding:10px 0">No extra tasks yet — participants can claim right after verification.</p>';
    } else {
      html += editable.map((t, i) => {
        const isDiscord = t.type === "discord";
        const gid = String(t.guildId || "");
        const guild = cbGuildById(gid);
        const joinOnly = isDiscord && gid && (!guild || cbGuildJoinOnly(guild));
        const verifyOn = t.verify === false ? false : (joinOnly ? false : true);
        const noteText = !isDiscord ? "" : joinOnly
          ? (guild && guild.botIn === false
              ? "Join only (no role required) — the bot isn’t in this server."
              : (guild && guild.canManage === false
                  ? "Join only (no role required) — no role permission in this server."
                  : "Join only (no role required) — this server isn’t in your connected Discord list."))
          : (gid ? "" : "Pick a server to load its roles, or leave it empty for join-only (no role required).");
        return '<div class="mgr-task-row" data-tidx="' + i + '" data-guild-id="' + esc(gid) + '" data-guild-name="' + esc(t.guildName || "") + '">' +
          '<select class="input" data-tf="type">' +
            TASK_TYPES.map((v) => '<option value="' + v + '"' + ((t.type || "follow") === v ? " selected" : "") + '>' + v + '</option>').join("") +
          '</select>' +
          '<input class="input' + (isDiscord && !discordInviteUrl(t.url) ? " bad" : "") + '" data-tf="url" type="url" placeholder="' + (isDiscord ? "Discord invite link (https://discord.gg/…)" : "https://x.com/…") + '" value="' + esc(t.url || "") + '" aria-label="' + (isDiscord ? "Discord invite link" : "Task link URL") + '" title="' + (isDiscord ? "Discord server invite link for this row" : "Task link URL") + '">' +
          '<span class="copy-hint discord-invite-warn" data-tf="invitewarn"' + (isDiscord && !discordInviteUrl(t.url) ? "" : " hidden") + '>' + esc(isDiscord ? discordInviteWarningText(t.url) : "") + '</span>' +
          '<input class="input mono" data-tf="tagCount" type="number" min="1" max="10" step="1" placeholder="Friends to tag" value="' + esc(t.tagCount || 1) + '"' + ((t.type === "tag") ? "" : " hidden") + '>' +
          '<select class="input" data-tf="guild" aria-label="Discord server"' + (isDiscord ? "" : " hidden") + '>' + cbServerOptionsHtml(gid, t.guildName || "") + '</select>' +
          '<select class="input" data-tf="role" multiple size="4" aria-label="Required Discord role" data-saved-role="' + esc(t.role || "") + '" data-saved-role-id="' + esc(t.roleId || "") + '"' + (isDiscord ? "" : " hidden") + (joinOnly ? " disabled" : "") + '>' + (joinOnly ? '<option value="">No role / join only</option>' : cbRowRoleOptionsHtml(t)) + '</select>' +
          '<label class="mgr-verify" data-tf="verifywrap"' + (isDiscord ? "" : " hidden") + '><input type="checkbox" data-tf="verify"' + (verifyOn ? " checked" : "") + (joinOnly ? " disabled" : "") + '> Verify</label>' +
          '<span class="copy-hint" data-tf="extnote" style="margin:0"' + (isDiscord ? "" : " hidden") + '>' + esc(noteText) + '</span>' +
          '<span class="tlabel-auto" data-tf="label">' + esc(autoTaskLabel(t.type || "follow", t.url || "", t.tagCount || 1, { role: joinOnly ? "" : (t.role || "") })) + '</span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-tremove="' + i + '" aria-label="Remove task">✕</button>' +
        '</div>';
      }).join("");
    }
    wrap.innerHTML = html;
    wrap.querySelectorAll("[data-tremove]").forEach((b) => b.addEventListener("click", () => {
      collectBuilderTasks();
      const edit = mgrState.tasks.filter((t) => t.id !== "task-dao-follow");
      edit.splice(Number(b.dataset.tremove), 1);
      mgrState.tasks = edit;
      renderBuilderTasks();
    }));
    const refresh = (row) => {
      const type = row.querySelector('[data-tf="type"]').value;
      const url = row.querySelector('[data-tf="url"]').value;
      const tc = row.querySelector('[data-tf="tagCount"]');
      const roleEl = row.querySelector('[data-tf="role"]');
      const guildEl = row.querySelector('[data-tf="guild"]');
      const vwrap = row.querySelector('[data-tf="verifywrap"]');
      const note = row.querySelector('[data-tf="extnote"]');
      const urlEl = row.querySelector('[data-tf="url"]');
      if (tc) tc.hidden = type !== "tag";
      if (type === "tag" && tc && !tc.value) tc.value = "2";
      if (guildEl) guildEl.hidden = type !== "discord";
      if (roleEl) roleEl.hidden = type !== "discord";
      if (vwrap) vwrap.hidden = type !== "discord";
      if (note) note.hidden = type !== "discord";
      if (urlEl) {
        urlEl.placeholder = type === "discord" ? "Discord invite link (https://discord.gg/…)" : "https://x.com/…";
        urlEl.setAttribute("aria-label", type === "discord" ? "Discord invite link" : "Task link URL");
        urlEl.title = type === "discord" ? "Discord server invite link for this row" : "Task link URL";
      }
      if (type === "discord") {
        if (roleEl) cbApplyRowRoleSelection(row);
        cbCheckDiscordTaskInvite(row);
        cbUpdateDiscordInviteWarning(row);
      } else {
        cbUpdateDiscordInviteWarning(row);
      }
      const lab = row.querySelector('[data-tf="label"]');
      const labelRole = (type === "discord" && (row.dataset.rolesState === "join_only" || (roleEl && roleEl.disabled))) ? "" : cbRoleValue(roleEl);
      if (lab) lab.textContent = autoTaskLabel(type, url, tc ? tc.value : 1, { role: labelRole });
    };
    function cbUpdateDiscordInviteWarning(row, extra) {
      const typeEl = row.querySelector('[data-tf="type"]');
      const urlEl = row.querySelector('[data-tf="url"]');
      const warn = row.querySelector('[data-tf="invitewarn"]');
      if (!warn) return;
      const isDiscord = typeEl && typeEl.value === "discord";
      if (!isDiscord) {
        warn.hidden = true; warn.textContent = "";
        if (urlEl) urlEl.classList.remove("bad");
        return;
      }
      const raw = urlEl ? urlEl.value : "";
      const msg = discordInviteWarningText(raw, extra);
      warn.hidden = !msg;
      warn.textContent = msg;
      if (urlEl) urlEl.classList.toggle("bad", !!msg);
    }
    async function cbEnsureDiscordInvite(row, force) {
      const typeEl = row.querySelector('[data-tf="type"]');
      if (!typeEl || typeEl.value !== "discord") return;
      const guildEl = row.querySelector('[data-tf="guild"]');
      const gid = String(guildEl ? guildEl.value : (row.dataset.guildId || "")).trim();
      const urlEl = row.querySelector('[data-tf="url"]');
      if (!urlEl || !gid) { cbUpdateDiscordInviteWarning(row); return; }
      if (discordInviteUrl(urlEl.value)) { cbUpdateDiscordInviteWarning(row); return; }
      const triedKey = "mgr:" + gid;
      if (!force && row.dataset.autoInviteTried === triedKey) return;
      row.dataset.autoInviteTried = triedKey;
      cbUpdateDiscordInviteWarning(row, "Creating an invite link for this server…");
      const preferred = (mgrState.editing && mgrState.editing.discordChannelId) || "";
      const res = await discordAutoCreateInvite(mgrApi, "manager", gid, preferred, (mgrState.editing && mgrState.editing.id) || "");
      if (res && res.ok && res.url) {
        if (!discordInviteUrl(urlEl.value)) {
          urlEl.value = res.url;
          row.dataset.inviteGuild = gid;
          try { urlEl.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
        }
        cbUpdateDiscordInviteWarning(row);
      } else {
        cbUpdateDiscordInviteWarning(row, "Add an invite link so users can join" + (res && res.error ? " (" + res.error + ")" : ""));
      }
    }
    // Resolve the invite link and select its server when no server was picked yet.
    function cbCheckDiscordTaskInvite(row) {
      const urlEl = row.querySelector('[data-tf="url"]');
      const guildEl = row.querySelector('[data-tf="guild"]');
      if (!urlEl) return;
      const url = String(urlEl.value || "").trim();
      const isInvite = /discord\.(gg|com\/invite|app\.com\/invite)/i.test(url);
      if (!isInvite) return;
      if (row.dataset.extChecked === url) return;
      row.dataset.extChecked = url;
      (window.__mgrApi || function () { return Promise.resolve({ ok: false }); })({ action: "discordInviteInfo", url: url }).then(function (r) {
        if (!r || !r.ok || !r.guildId) return;
        const gid = String(r.guildId);
        if (!guildEl || guildEl.value) return;
        const g = cbGuildById(gid);
        if (!Array.from(guildEl.options).some((o) => o.value === gid)) {
          const opt = document.createElement("option");
          opt.value = gid;
          opt.dataset.guildName = g ? (g.name || gid) : ("Server " + gid);
          opt.textContent = (g ? (g.name || gid) : ("Server " + gid)) + (g && cbGuildJoinOnly(g) ? " (join only)" : (g ? "" : " (join only — not in your connected servers)"));
          guildEl.appendChild(opt);
        }
        guildEl.value = gid;
        row.dataset.guildId = gid;
        row.dataset.guildName = g ? (g.name || gid) : (guildEl.options[guildEl.selectedIndex].dataset.guildName || gid);
        const roleEl = row.querySelector('[data-tf="role"]');
        if (roleEl) { roleEl.dataset.savedRole = ""; roleEl.dataset.savedRoleId = ""; }
        cbLoadGuildRolesForRow(row, gid, false);
        refresh(row);
      }).catch(function () {});
    }
    wrap.querySelectorAll(".mgr-task-row").forEach((row) => {
      const typeEl = row.querySelector('[data-tf="type"]');
      const guildEl = row.querySelector('[data-tf="guild"]');
      const roleEl = row.querySelector('[data-tf="role"]');
      if (typeEl) typeEl.addEventListener("change", () => {
        if (typeEl.value === "discord") {
          const gid = guildEl ? String(guildEl.value || row.dataset.guildId || "") : "";
          if (gid) cbLoadGuildRolesForRow(row, gid, false);
          else cbSetRowRolesUi(row, "", "none");
        }
        refresh(row);
        if (typeEl.value === "discord") cbEnsureDiscordInvite(row, false);
      });
      if (guildEl) guildEl.addEventListener("change", () => {
        const gid = String(guildEl.value || "");
        const opt = guildEl.options[guildEl.selectedIndex];
        row.dataset.guildId = gid;
        row.dataset.guildName = gid ? ((opt && opt.dataset ? opt.dataset.guildName : "") || (cbGuildById(gid) || {}).name || "") : "";
        if (row.dataset.inviteGuild && row.dataset.inviteGuild !== gid) {
          const urlEl = row.querySelector('[data-tf="url"]');
          if (urlEl) urlEl.value = "";
          row.dataset.inviteGuild = "";
        }
        row.dataset.autoInviteTried = "";
        if (roleEl) {
          roleEl.dataset.savedRole = "";
          roleEl.dataset.savedRoleId = "";
          Array.from(roleEl.options).forEach((o) => { o.selected = false; });
        }
        cbLoadGuildRolesForRow(row, gid, false);
        refresh(row);
        if (typeEl && typeEl.value === "discord") cbEnsureDiscordInvite(row, true);
      });
      if (roleEl) roleEl.addEventListener("change", () => { cbApplyRowRoleSelection(row); refresh(row); });
      row.querySelectorAll("input,select").forEach((el) => {
        if (el === typeEl || el === guildEl || el === roleEl) return;
        el.addEventListener("input", () => refresh(row));
        el.addEventListener("change", () => refresh(row));
      });
    });
    wrap.querySelectorAll(".mgr-task-row").forEach((row) => {
      const typeEl = row.querySelector('[data-tf="type"]');
      if (!typeEl || typeEl.value !== "discord") return;
      const guildEl = row.querySelector('[data-tf="guild"]');
      const gid = guildEl ? String(guildEl.value || "") : "";
      if (!gid) { cbSetRowRolesUi(row, "", "none"); return; }
      const g = cbGuildById(gid);
      if (_cbGuildRolesCache[gid] && _cbGuildRolesCache[gid].status === "ok") cbSetRowRolesUi(row, gid, "ok");
      else if (g && cbGuildJoinOnly(g)) cbSetRowRolesUi(row, gid, "join_only");
      else if (g) cbLoadGuildRolesForRow(row, gid, false);
      else cbSetRowRolesUi(row, gid, "join_only");
      cbUpdateDiscordInviteWarning(row);
      cbEnsureDiscordInvite(row, false);
    });
  }
  function collectBuilderTasks() {
    const wrap = document.getElementById("cbTaskRows");
    if (!wrap) return mgrState.tasks;
    const rows = Array.from(wrap.querySelectorAll(".mgr-task-row"));
    const prevList = mgrState.tasks.filter((t) => t.id !== "task-dao-follow");
    const edit = rows.map((row, i) => {
      const rawUrl = (row.querySelector('[data-tf="url"]').value || "").trim();
      const type = row.querySelector('[data-tf="type"]').value;
      const url = type === "discord" ? (discordInviteUrl(rawUrl) || rawUrl) : rawUrl;
      const tagCount = Math.max(1, Math.min(10, Number(row.querySelector('[data-tf="tagCount"]').value) || 1));
      const guildEl = row.querySelector('[data-tf="guild"]');
      const roleEl = row.querySelector('[data-tf="role"]');
      const verifyEl = row.querySelector('[data-tf="verify"]');
      const prev = prevList[i] || {};
      const joinOnly = row.dataset.rolesState === "join_only" || !!(roleEl && roleEl.disabled);
      const role = joinOnly ? "" : cbRoleValue(roleEl).slice(0, 400);
      const roleId = joinOnly ? "" : Array.from((roleEl && roleEl.selectedOptions) || []).map((o) => o.getAttribute("data-role-id") || "").filter(Boolean).join(",");
      const verify = verifyEl ? (!!verifyEl.checked && !verifyEl.disabled) : true;
      const t = { id: prev.id || ("task-" + (i + 1)), label: autoTaskLabel(type, url, tagCount, { role: role }), url: url, type: type };
      if (type === "tag") t.tagCount = tagCount;
      if (type === "discord") {
        t.role = role;                 // picked role = required; empty = join only
        t.roleId = roleId;
        t.verify = verify;
        const gid = guildEl ? String(guildEl.value || "") : (row.dataset.guildId || prev.guildId || "");
        if (gid) {
          const opt = guildEl && guildEl.selectedIndex >= 0 ? guildEl.options[guildEl.selectedIndex] : null;
          const gname = (opt && opt.dataset ? opt.dataset.guildName : "") || row.dataset.guildName || (cbGuildById(gid) || {}).name || prev.guildName || "";
          t.guildId = gid;
          t.guildName = gname || gid;
        }
      }
      return t;
    });
    const dao = daoFollowTask();
    mgrState.tasks = (dao ? [dao] : []).concat(edit);
    return mgrState.tasks;
  }
  async function saveBuilder() {
    const allTasks = collectBuilderTasks();
    const missingDiscordInvite = allTasks.filter((t) => t.type === "discord" && t.id !== "task-dao-follow" && !discordInviteUrl(t.url));
    if (missingDiscordInvite.length) {
      mgrMsg("cbMsg", "Add a Discord invite link so users can join for every Discord task (or wait for the automatic invite to finish).", "err");
      const rows = Array.from(document.querySelectorAll("#cbTaskRows .mgr-task-row"));
      const badRow = rows.find((row) => {
        const typeEl = row.querySelector('[data-tf="type"]');
        const urlEl = row.querySelector('[data-tf="url"]');
        return typeEl && typeEl.value === "discord" && urlEl && !discordInviteUrl(urlEl.value);
      });
      if (badRow) { const warn = badRow.querySelector('[data-tf="invitewarn"]'); if (warn) { warn.hidden = false; warn.textContent = "Add an invite link so users can join"; } const inp = badRow.querySelector('[data-tf="url"]'); if (inp) { try { inp.focus(); } catch (e) {} } }
      return;
    }
    const tasks = allTasks.filter((t) => t.id === "task-dao-follow" || t.url || (t.type === "discord" && (t.guildId || t.role)));
    const val = (id) => { const el = document.getElementById(id); return el ? el.value : ""; };
    const name = val("cbName").trim();
    if (name.length < 2) { mgrMsg("cbMsg", "Campaign name is required."); return; }
    const gtdCount = Math.max(0, Math.floor(Number(val("cbGtd")) || 0));
    const fcfsCount = Math.max(0, Math.floor(Number(val("cbFcfs")) || 0));
    if (gtdCount <= 0 && fcfsCount <= 0) { mgrMsg("cbMsg", "Set at least one GTD or FCFS spot (a count above 0)."); return; }
    const endPreset = val("cbEndPreset") || "none";
    let endAt = "";
    if (endPreset === "custom") {
      const endRaw = val("cbEnd");
      endAt = endRaw ? new Date(endRaw).toISOString() : "";
    } else if (endPreset !== "none") {
      endAt = endValueFromPreset(endPreset, "");
    }
    const campaign = {
      id: mgrState.editing && mgrState.editing.id ? mgrState.editing.id : "",
      name: name,
      slug: val("cbSlug").trim(),
      description: val("cbDesc").trim(),
      logo: val("cbLogo").trim(),
      xUrl: val("cbX").trim(),
      status: val("cbStatus"),
      gtdCount: gtdCount,
      fcfsCount: fcfsCount,
      endAt: endAt,
      reqChain: val("cbReqChain") || "evm",
      reqContract: val("cbReqContract").trim(),
      solMint: val("cbSolMint").trim(),
      reqMin: Math.max(0, Math.floor(Number(val("cbReqMin")) || 0)),
      gtdMin: Math.max(0, Math.floor(Number(val("cbGtdMin")) || 0)),
      fcfsMin: Math.max(0, Math.floor(Number(val("cbFcfsMin")) || 0)),
      reqPoints: Math.max(0, Math.floor(Number(val("cbReqPoints")) || 0)),
      reqBurn: !!document.getElementById("cbReqBurn").checked,
      reqBurnPct: Math.max(20, Math.min(50, Math.floor(Number(val("cbReqBurnPct")) || 30))),
      tasks: tasks
    };
    try {
      const dp = cbDiscordPayload();
      // Save Discord fields (mention roles, role tickets, template) even when no
      // channel was picked — otherwise mention roles get wiped on every save.
      if (dp && (dp.discordChannelId || dp.discordGuildId || dp.discordMentionRoleIds || dp.discordRoleTickets || dp.postTemplate)) {
        Object.assign(campaign, dp);
      }
    } catch (e) {}
    const btn = document.getElementById("cbSave");
    btn.disabled = true; btn.textContent = "Saving…";
    mgrMsg("cbMsg", "");
    try {
      const r = await mgrApi({ action: "saveCampaign", campaign: JSON.stringify(campaign) });
      if (r && r.ok) {
        cbDraft.clear();
        mgrState.campaigns = mgrState.campaigns || [];
        // Use the saved campaign from the response right away (no waiting for a second list call).
        if (r.campaign && r.campaign.id) {
          const idx = mgrState.campaigns.findIndex((x) => x.id === r.campaign.id);
          if (idx >= 0) mgrState.campaigns[idx] = Object.assign({}, mgrState.campaigns[idx], r.campaign);
          else mgrState.campaigns.unshift(r.campaign);
        }
        try { renderCampaignList(); } catch (eRL) {}
        showMgrView("list");
        mgrLoadCampaigns().catch(function () {});
        let extra = "";
        if (r.discordPost && r.discordPost.ok) extra = " Posted to Discord.";
        else if (r.discordPost && r.discordPost.error) extra = " Discord post failed: " + r.discordPost.error;
        let pushTxt = "";
        let pushWarn = false;
        if (r.push) {
          if (r.push.ok && (r.push.total || 0) > 0) pushTxt = " Notification sent to " + (r.push.sent || 0) + " of " + (r.push.total || 0) + " device" + ((r.push.total || 0) === 1 ? "" : "s") + ".";
          else if (r.push.ok) pushTxt = " No push subscribers yet — visitors must tap the 🔔 bell to enable notifications.";
          else pushTxt = " Push failed: " + (r.push.error || "unknown error");
          if ((r.push.error && (!r.push.ok || (r.push.sent || 0) < (r.push.total || 0)))) pushWarn = true;
          if (r.push.ok && (r.push.total || 0) > 0 && (r.push.sent || 0) === 0) pushWarn = true;
        }
        mgrMsg("mgrMsg", "Campaign saved." + (r.campaign && r.campaign.slug ? " Public link: /c/" + r.campaign.slug : "") + extra + pushTxt, (r.discordPost && r.discordPost.error) || pushWarn ? "warn" : "ok");
      } else {
        mgrMsg("cbMsg", (r && r.error) || "Couldn’t save the campaign.");
      }
    } catch (e) { mgrMsg("cbMsg", (e && e.message) || "Couldn’t save the campaign."); }
    finally { btn.disabled = false; btn.textContent = (mgrState.editing && mgrState.editing.id) ? "Save changes" : "Create campaign"; }
  }

  /* ---------------- per-campaign admin ---------------- */
  async function openAdmin(campaignId) {
    const camp = (mgrState.campaigns || []).find((c) => c.id === campaignId);
    mgrState.adminCampaign = camp || { id: campaignId, name: "Campaign" };
    showMgrView("admin");
    const wrap = document.getElementById("mgrAdminView");
    wrap.innerHTML = '<div class="admin-head" style="margin-top:24px"><div><span class="eyebrow">Campaign admin</span><h1>' + esc(mgrState.adminCampaign.name) + '</h1><p class="sub" id="mgrAdminSub">Loading claims…</p></div><div class="row"><button class="btn btn-ghost btn-sm" id="mgrAdminBack" type="button">← Back</button><button class="btn btn-ghost btn-sm" id="mgrAdminRefresh" type="button">Refresh</button><select class="input" id="mgrAdminExportCategory" aria-label="Export category" style="width:auto;min-height:34px;padding:6px 10px"><option value="all">All claimants (ALL)</option><option value="gtd">GTD only</option><option value="fcfs">FCFS only</option></select><select class="input" id="mgrAdminExportStatus" aria-label="Export status" style="width:auto;min-height:34px;padding:6px 10px"><option value="">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="removed">Removed</option></select><button class="btn btn-ghost btn-sm" id="mgrAdminXls" type="button" title="Creates a Google Sheet in the owner’s Drive, shares it anyone with link, and shows the link (filtered category + status; ALL grouped into GTD / FCFS / Spot sections)">Get Google Sheets link</button><button class="btn btn-dark btn-sm" id="mgrAdminCsv" type="button" title="Downloads a CSV of the filtered category + status">Export CSV</button></div></div><div class="msg" id="mgrAdminMsg"></div>' +
      '<div class="mgr-card" id="mgrRaffleBox" style="margin-top:18px">' +
        '<span class="eyebrow">Auto-raffle</span>' +
        '<h3 style="margin-top:8px;font-size:20px">Pick random winners</h3>' +
        '<p class="sub" style="margin-top:6px">Randomly selects pending claims for this campaign (Fisher-Yates, server-side), marks them approved and respects the campaign’s GTD/FCFS caps. The pinned owner wallet is never entered.</p>' +
        '<div class="row" style="margin-top:12px;flex-wrap:wrap;gap:8px;align-items:flex-end">' +
          '<div class="field" style="margin-top:0;min-width:120px"><label for="mgrRaffleTier">Tier</label><select class="input" id="mgrRaffleTier"><option value="gtd">GTD</option><option value="fcfs">FCFS</option></select></div>' +
          '<div class="field" style="margin-top:0;width:110px"><label for="mgrRaffleCount">Winners (N)</label><input class="input mono" id="mgrRaffleCount" type="number" min="1" step="1" value="1"></div>' +
          '<button class="btn btn-sienna btn-sm" id="mgrRaffleBtn" type="button">Pick winners</button>' +
          '<button class="btn btn-ghost btn-sm" id="mgrRaffleCopyBtn" type="button" hidden>Copy winners</button>' +
        '</div>' +
        '<div class="msg" id="mgrRaffleMsg" style="margin-top:8px"></div>' +
        '<div id="mgrRaffleOut" class="copy-hint" style="margin-top:8px;line-height:1.6"></div>' +
      '</div>' +
      '<div id="mgrAdminTable"></div>';
    document.getElementById("mgrAdminBack").addEventListener("click", () => { showMgrView("list"); mgrLoadCampaigns(); });
    document.getElementById("mgrAdminRefresh").addEventListener("click", () => loadAdminClaims({ soft: true }));
    const _mgrAdminTableEl = document.getElementById("mgrAdminTable");
    if (_mgrAdminTableEl) _mgrAdminTableEl.addEventListener("click", onMgrAdminClick);
    document.getElementById("mgrAdminCsv").addEventListener("click", exportClaimsCsv);
    document.getElementById("mgrAdminXls").addEventListener("click", exportClaimsSheet);
    document.getElementById("mgrRaffleBtn").addEventListener("click", mgrRaffle);
    document.getElementById("mgrRaffleCopyBtn").addEventListener("click", async () => {
      const txt = "X handle\tWallet\tDiscord\n" + _mgrRaffleLast.map((w) => (w.xHandle || "") + "\t" + String(w.wallet || "") + "\t" + (w.discordUsername ? "@" + w.discordUsername : "")).join("\n");
      if (!txt) return;
      try { await navigator.clipboard.writeText(txt); document.getElementById("mgrRaffleCopyBtn").textContent = "Copied!"; setTimeout(() => { document.getElementById("mgrRaffleCopyBtn").textContent = "Copy winners"; }, 800); }
      catch (e) { window.prompt("Copy winners:", txt); }
    });
    await loadAdminClaims();
  }
  let _mgrRaffleLast = [];
  async function mgrRaffle() {
    const camp = mgrState.adminCampaign;
    if (!camp) return;
    const msg = document.getElementById("mgrRaffleMsg");
    const out = document.getElementById("mgrRaffleOut");
    const copyBtn = document.getElementById("mgrRaffleCopyBtn");
    if (msg) { msg.textContent = ""; msg.className = "msg"; }
    if (out) out.innerHTML = "";
    if (copyBtn) copyBtn.hidden = true;
    const tier = document.getElementById("mgrRaffleTier").value;
    const count = Math.max(1, Math.floor(Number(document.getElementById("mgrRaffleCount").value) || 1));
    const btn = document.getElementById("mgrRaffleBtn");
    btn.disabled = true; btn.textContent = "Picking…";
    try {
      const r = await mgrApi({ action: "raffleCampaign", campaignId: camp.id, tier: tier, count: count });
      if (!r || !r.ok) {
        if (msg) { msg.className = "msg show err"; msg.textContent = (r && r.error) || "Couldn’t pick winners."; }
        return;
      }
      _mgrRaffleLast = r.picked || [];
      const lines = _mgrRaffleLast.map((w, i) => (i + 1) + ". " + (w.xHandle || "—") + " · " + String(w.wallet || "") + (w.discordUsername ? " · discord @" + w.discordUsername : ""));
      if (out) out.innerHTML = _mgrRaffleLast.length ? ('<div class="table-wrap" style="margin-top:6px"><table><thead><tr><th>#</th><th>X handle</th><th>Wallet</th><th>Discord</th></tr></thead><tbody>' +
        _mgrRaffleLast.map((w, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(w.xHandle || "—") + '</td><td class="wallet">' + esc(String(w.wallet || "")) + '</td><td>' + esc(w.discordUsername ? "@" + w.discordUsername : "—") + '</td></tr>').join("") +
        '</tbody></table></div>') : "";
      if (copyBtn) copyBtn.hidden = !_mgrRaffleLast.length;
      const note = r.pickedCount < r.requested ? " (only " + r.pickedCount + " of " + r.requested + " available)" : "";
      if (msg) { msg.className = "msg show ok"; msg.textContent = "Picked " + r.pickedCount + " " + String(r.tier || tier).toUpperCase() + " winner" + (r.pickedCount === 1 ? "" : "s") + note + "."; }
      if (window.BeliefPopup) BeliefPopup.show({ type: "win", title: "Winners picked!", message: "Picked " + r.pickedCount + " " + String(r.tier || tier).toUpperCase() + " winner" + (r.pickedCount === 1 ? "" : "s") + " for " + camp.name + note + ".\n" + _mgrRaffleLast.map((w) => (w.xHandle || "—") + " · " + shortAddr(String(w.wallet || "")) + (w.discordUsername ? " · discord @" + w.discordUsername : "")).join("\n"), sound: "claim", stay: true });
      await loadAdminClaims({ soft: true });
    } catch (e) {
      if (msg) { msg.className = "msg show err"; msg.textContent = (e && e.message) || "Couldn’t pick winners."; }
    } finally {
      btn.disabled = false; btn.textContent = "Pick winners";
    }
  }

  function mgrTierCell(c, camp) {
    const gtd = Number(camp.gtdCount) > 0, fcfs = Number(camp.fcfsCount) > 0;
    if (gtd && !fcfs) return '<span class="tier-pill gtd">GTD</span>';
    if (fcfs && !gtd) return '<span class="tier-pill fcfs">FCFS</span>';
    const chosen = String(c.tierChosen || "") === "1" || c.tierChosen === true;
    const t = String(c.tier || "").toLowerCase();
    const label = (t === "gtd" || t === "fcfs") ? t.toUpperCase() : "Raffle pool";
    return '<button class="tier-pick-btn' + (t === "gtd" || t === "fcfs" ? " chosen " + esc(t) : "") + '" type="button" data-mgr-tier="1" data-claim-id="' + esc(c.id) + '" data-claim-status="' + esc(c.status || "pending") + '">' + esc(label) + '</button>';
  }
  function adminOwnerRowHtml() {
    const ow = ownerWallet();
    return '<tr class="owner-row">' +
      '<td class="time"><span class="pin-badge">BELIEF Owner</span></td>' +
      '<td class="wallet" title="' + esc(ow) + '">' + esc(shortAddr(ow)) + '</td>' +
      '<td>—</td>' +
      '<td>—</td>' +
      '<td>GTD</td>' +
      '<td><span class="status-pill approved">Approved · GTD</span></td>' +
      '<td style="max-width:280px">Pinned · always on the list</td>' +
      '<td><span class="copy-hint" style="margin:0">Not editable</span></td>' +
    '</tr>';
  }
  function mgrClaimSig(c) {
    return [c.status || "", c.tier || "", c.tierChosen || "", c.xHandle || "", c.discordUsername || "", c.tasksJson || "", c.tweetLinks || "", c.timestamp || "", c.wallet || ""].join("|");
  }
  function mgrClaimRowHtml(c, camp) {
    let tasksTxt = "";
    try {
      const arr = typeof c.tasksJson === "string" ? JSON.parse(c.tasksJson || "[]") : (c.tasksJson || []);
      tasksTxt = arr.filter((t) => t && t.done).map((t) => t.type === "tag" ? ("tag: " + (t.taggedHandles || "")) : t.type).join(", ");
    } catch (e) { tasksTxt = ""; }
    if (c.tweetLinks) tasksTxt += (tasksTxt ? " · " : "") + c.tweetLinks;
    const st = String(c.status || "pending");
    const acts = st === "approved"
      ? '<button class="btn btn-ghost btn-sm" type="button" data-claim-act="removed" data-claim-id="' + esc(c.id) + '">Remove</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-claim-act="unapprove" data-claim-id="' + esc(c.id) + '" data-wt-unapprove="1">Unapprove</button>'
      : st === "rejected" || st === "removed"
        ? '<button class="btn btn-ghost btn-sm" type="button" data-claim-act="approved" data-claim-id="' + esc(c.id) + '">Approve</button>'
        : '<button class="btn btn-sienna btn-sm" type="button" data-claim-act="approved" data-claim-id="' + esc(c.id) + '">Approve</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-claim-act="rejected" data-claim-id="' + esc(c.id) + '">Reject</button>';
    return '<tr data-claim-row="' + esc(c.id) + '" data-claim-sig="' + esc(mgrClaimSig(c)) + '">' +
      '<td class="time">' + esc(shortDate(c.timestamp)) + '</td>' +
      '<td class="wallet" title="' + esc(c.wallet) + '">' + (String(c.chain || "").toLowerCase() === "solana" ? '<span class="tier-pill spot" style="margin-right:6px">SOL</span>' : '<span class="tier-pill" style="margin-right:6px">EVM</span>') + esc(shortAddr(String(c.wallet || ""))) + '</td>' +
      '<td>' + esc(c.xHandle || "") + '</td>' +
      '<td>' + esc(c.discordUsername ? "@" + c.discordUsername : "—") + '</td>' +
      '<td>' + mgrTierCell(c, camp) + '</td>' +
      '<td><span class="status-pill ' + esc(st) + '">' + esc(statusLabel(c.status)) + '</span></td>' +
      '<td style="max-width:280px;word-break:break-word">' + esc(tasksTxt) + '</td>' +
      '<td><div class="row-actions">' + acts + '</div></td>' +
    '</tr>';
  }
  function mgrClaimsSubText(camp, claims) {
    return "Public link: /c/" + camp.slug + " · " + spotLeftLabel("GTD", camp.gtdCount, 0) + " · " + spotLeftLabel("FCFS", camp.fcfsCount, 0) + " · " + claims.length + (claims.length === 1 ? " entry" : " entries") + " + pinned owner";
  }
  function mgrUpdateClaimsHeader() {
    const camp = mgrState.adminCampaign || {};
    const sub = document.getElementById("mgrAdminSub");
    if (sub) sub.textContent = mgrClaimsSubText(camp, mgrState.adminClaims || []);
  }
  function mgrBuildClaimsTable(camp, claims) {
    return '<div class="table-wrap mgr-claims" data-camp-id="' + esc(camp.id) + '" style="margin-top:18px"><table><thead><tr><th>Time</th><th>Wallet</th><th>X handle</th><th>Discord</th><th>Tier</th><th>Status</th><th>Tasks / tagged</th><th>Actions</th></tr></thead><tbody>' +
      adminOwnerRowHtml() +
      (claims.length ? '' : '<tr data-empty-row="1"><td colspan="8" style="color:var(--muted);font-size:11.5px">No participant claims yet. Share the public link <span class="mono">' + esc(location.origin + "/c/" + camp.slug) + '</span> to start collecting claims.</td></tr>') +
      claims.map((c) => mgrClaimRowHtml(c, camp)).join("") +
      '</tbody></table></div>';
  }
  function renderAdminClaims() {
    const camp = mgrState.adminCampaign;
    const claims = mgrState.adminClaims || [];
    mgrUpdateClaimsHeader();
    const wrap = document.getElementById("mgrAdminTable");
    if (!wrap) return;
    wrap.innerHTML = mgrBuildClaimsTable(camp, claims);
  }
  function mgrPatchClaimRow(id) {
    const camp = mgrState.adminCampaign;
    const wrap = document.getElementById("mgrAdminTable");
    if (!camp || !wrap) return;
    const claims = mgrState.adminClaims || [];
    const c = claims.find((x) => String(x.id) === String(id));
    if (!c) return;
    const rows = wrap.querySelectorAll("tr[data-claim-row]");
    let tr = null;
    for (let i = 0; i < rows.length; i++) { if (rows[i].getAttribute("data-claim-row") === String(id)) { tr = rows[i]; break; } }
    if (!tr) { renderAdminClaims(); return; }
    const tmp = document.createElement("tbody");
    tmp.innerHTML = mgrClaimRowHtml(c, camp);
    const newTr = tmp.firstElementChild;
    if (newTr) tr.replaceWith(newTr);
    mgrUpdateClaimsHeader();
  }
  /* Patch only rows that changed since the last render (keeps scroll, focus and
     any open menus; used after raffle / re-pick / refresh). */
  function mgrPatchAllRows() {
    const camp = mgrState.adminCampaign;
    const wrap = document.getElementById("mgrAdminTable");
    if (!camp || !wrap) return;
    const table = wrap.querySelector(".mgr-claims");
    if (!table) { renderAdminClaims(); return; }
    const claims = mgrState.adminClaims || [];
    const tbody = table.querySelector("tbody");
    if (!tbody) { renderAdminClaims(); return; }
    const existing = {};
    tbody.querySelectorAll("tr[data-claim-row]").forEach((tr) => { existing[tr.getAttribute("data-claim-row")] = tr; });
    const freshIds = {};
    claims.forEach((c) => { freshIds[String(c.id)] = true; });
    // Remove rows that are gone.
    Object.keys(existing).forEach((id) => { if (!freshIds[id]) existing[id].remove(); });
    // Add or patch rows, preserving order.
    const ownerTr = tbody.querySelector("tr.owner-row");
    const emptyTr = tbody.querySelector("tr[data-empty-row]");
    if (claims.length && emptyTr) emptyTr.remove();
    claims.forEach((c, idx) => {
      const id = String(c.id);
      let tr = existing[id];
      if (!tr) {
        const tmp = document.createElement("tbody");
        tmp.innerHTML = mgrClaimRowHtml(c, camp);
        const newTr = tmp.firstElementChild;
        if (!newTr) return;
        let placed = false;
        for (let j = idx + 1; j < claims.length; j++) {
          const nextTr = existing[String(claims[j].id)];
          if (nextTr && nextTr.parentNode === tbody) { tbody.insertBefore(newTr, nextTr); placed = true; break; }
        }
        if (!placed) tbody.appendChild(newTr);
        return;
      }
      if (tr.getAttribute("data-claim-sig") === mgrClaimSig(c)) return;
      const tmp = document.createElement("tbody");
      tmp.innerHTML = mgrClaimRowHtml(c, camp);
      const newTr = tmp.firstElementChild;
      if (newTr) tr.replaceWith(newTr);
    });
    if (!claims.length && !tbody.querySelector("tr[data-empty-row]")) renderAdminClaims();
    void ownerTr;
    mgrUpdateClaimsHeader();
  }
  async function mgrApplyClaim(id, status, tier) {
    const camp = mgrState.adminCampaign;
    const claims = mgrState.adminClaims || [];
    const cl = claims.find((x) => String(x.id) === String(id));
    if (!cl) return;
    const prev = { status: cl.status, tier: cl.tier, tierChosen: cl.tierChosen };
    cl.status = status;
    if (tier) { cl.tier = tier; cl.tierChosen = "1"; }
    mgrPatchClaimRow(id);
    try {
      const payload = { action: "updateCampaignClaim", campaignId: camp.id, claimId: id, status: status };
      if (tier) payload.tier = tier;
      const r = await mgrApi(payload);
      if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t update the claim.");
      if (r.claim) Object.assign(cl, r.claim);
      mgrMsg("mgrAdminMsg", status === "approved"
        ? ("Claim approved" + (tier || cl.tier ? " as " + String(tier || cl.tier).toUpperCase() : "") + ".")
        : status === "unapprove" ? "Winner unapproved and returned to the pool." : ("Claim marked " + status + "."), "ok");
      mgrPatchClaimRow(id);
    } catch (err) {
      cl.status = prev.status; cl.tier = prev.tier; cl.tierChosen = prev.tierChosen;
      mgrPatchClaimRow(id);
      mgrMsg("mgrAdminMsg", (err && err.message) || "Couldn’t update the claim.");
    }
  }
  async function onMgrAdminClick(e) {
    const tierBtn = e.target && e.target.closest ? e.target.closest("[data-mgr-tier]") : null;
    if (tierBtn) {
      const claimId = tierBtn.dataset.claimId, curStatus = tierBtn.dataset.claimStatus || "pending";
      openTierModal({
        title: "Pick the spot type",
        sub: "Mark this claim as GTD or FCFS.",
        onPick: async (tier) => {
          const cl = (mgrState.adminClaims || []).find((x) => String(x.id) === String(claimId));
          await mgrApplyClaim(claimId, cl ? (cl.status || curStatus) : curStatus, tier);
        }
      });
      return;
    }
    const b = e.target && e.target.closest ? e.target.closest("[data-claim-act]") : null;
    if (!b) return;
    const id = b.dataset.claimId, status = b.dataset.claimAct;
    const camp = mgrState.adminCampaign;
    const claims = mgrState.adminClaims || [];
    const cl = claims.find((x) => String(x.id) === String(id));
    if (!cl) return;
    if (status === "approved" && String(cl.tier || "").toLowerCase() === "spot" && (Number(camp.gtdCount) > 0 || Number(camp.fcfsCount) > 0)) {
      openTierModal({
        title: "Pick the spot type",
        sub: "Approve " + (cl.xHandle || shortAddr(cl.wallet)) + " as GTD or FCFS.",
        onPick: async (tier) => { await mgrApplyClaim(id, "approved", tier); }
      });
      return;
    }
    if (status === "unapprove") {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const r = await mgrApi({ action: "managerUnapproveClaim", campaignId: camp.id, claimId: id });
        if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t unapprove.");
        cl.status = "pending"; cl.tier = "spot"; cl.tierChosen = "";
        mgrPatchClaimRow(id);
        mgrMsg("mgrAdminMsg", "Winner unapproved and returned to the pool.", "ok");
      } catch (err) {
        mgrMsg("mgrAdminMsg", (err && err.message) || "Couldn’t unapprove.");
        b.disabled = false;
      }
      return;
    }
    if (b.disabled) return;
    b.disabled = true;
    await mgrApplyClaim(id, status, null);
  }
  async function loadAdminClaims(opts) {
    opts = opts || {};
    const camp = mgrState.adminCampaign;
    if (!camp) return;
    if (!opts.soft) mgrMsg("mgrAdminMsg", "");
    try {
      const r = await mgrApi({ action: "listCampaignClaims", campaignId: camp.id });
      if (!r || !r.ok) {
        mgrMsg("mgrAdminMsg", (r && r.error) || "Couldn’t load claims.");
        return;
      }
      if (r.campaign) mgrState.adminCampaign = Object.assign({}, camp, r.campaign);
      mgrState.adminClaims = r.claims || [];
      if (opts.soft) mgrPatchAllRows(); else renderAdminClaims();
    } catch (e) {
      mgrMsg("mgrAdminMsg", (e && e.message) || "Couldn’t load claims.");
    }
  }
  try { window.__mgrClaimsSoftRefresh = function () { return loadAdminClaims({ soft: true }); }; } catch (e) {}
  function csvCell(v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }
  function mgrSlug(s) {
    return String(s == null ? "" : s).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "campaign";
  }
  /* Same category logic the manager claims table uses (campaign single-tier or claim tier). */
  function mgrClaimCategory(c, camp) {
    if (!c) return "spot";
    const gtd = Number(camp && camp.gtdCount) > 0, fcfs = Number(camp && camp.fcfsCount) > 0;
    if (gtd && !fcfs) return "gtd";
    if (fcfs && !gtd) return "fcfs";
    const t = String(c.tier || "").toLowerCase();
    return (t === "gtd" || t === "fcfs") ? t : "spot";
  }
  function mgrExportCategory() {
    const adminView = document.getElementById("mgrAdminView");
    const adminSel = document.getElementById("mgrAdminExportCategory");
    const listSel = document.getElementById("mgrExportCategory");
    const el = (adminView && !adminView.hidden && adminSel) ? adminSel : listSel;
    const v = el ? String(el.value || "all").toLowerCase() : "all";
    return v === "gtd" ? "GTD" : v === "fcfs" ? "FCFS" : "ALL";
  }
  function mgrExportStatus() {
    const adminView = document.getElementById("mgrAdminView");
    const adminSel = document.getElementById("mgrAdminExportStatus");
    const listSel = document.getElementById("mgrExportStatus");
    const el = (adminView && !adminView.hidden && adminSel) ? adminSel : listSel;
    const v = el ? String(el.value || "").toLowerCase() : "";
    return (v === "pending" || v === "approved" || v === "removed") ? v : "";
  }
  function mgrExportStatusLabel(st) {
    const v = String(st || "").toLowerCase();
    return v === "pending" ? "Pending" : v === "approved" ? "Approved" : v === "removed" ? "Removed" : "All statuses";
  }
  function mgrExportOpts() {
    const idEl = document.getElementById("mgrExportDiscordId");
    const userEl = document.getElementById("mgrExportDiscordUser");
    return {
      discordId: !!(idEl && idEl.checked),
      discordUser: !!(userEl && userEl.checked),
      category: mgrExportCategory(),
      status: mgrExportStatus()
    };
  }
  function mgrExportColumns(opts) {
    const cols = [{ key: "wallet", label: "Wallet Address", width: 300 }];
    if (opts && opts.discordId) cols.push({ key: "discordId", label: "Discord ID", width: 160 });
    if (opts && opts.discordUser) cols.push({ key: "discordUsername", label: "Discord Username", width: 160 });
    return cols;
  }
  function mgrExportRow(c) {
    const rawUser = String(c.discordUsername || c.discordUser || "").trim();
    return {
      wallet: String(c.wallet || "").trim(),
      discordId: String(c.discordId || "").trim(),
      discordUsername: rawUser
    };
  }
  function mgrDownloadBlob(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 500);
  }
  function mgrExportStamp() {
    const d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  }
  function mgrExportGroups(list, camp, cols) {
    const defs = [["gtd", "GTD Wallets"], ["fcfs", "FCFS Wallets"], ["spot", "Spot Wallets"]];
    const groups = defs.map(([key, title]) => ({
      key: key,
      title: title,
      rows: (list || []).filter((c) => mgrClaimCategory(c, camp || {}) === key).map(mgrExportRow)
    })).filter((g) => g.rows.length > 0);
    if (!groups.length) groups.push({ key: "all", title: "All Wallets", rows: [] });
    return groups;
  }
  function mgrExportFiltered(claims, opts, camp) {
    const cols = mgrExportColumns(opts);
    const cat = (opts && opts.category) || "ALL";
    const catKey = cat.toLowerCase();
    const statusKey = String((opts && opts.status) || "").toLowerCase();
    const statusOk = (c) => {
      if (!statusKey) return true;
      const st = String(c.status || "pending").toLowerCase();
      if (statusKey === "removed") return st === "removed" || st === "rejected";
      return st === statusKey;
    };
    const list = (claims || []).filter((c) => (catKey === "all" || mgrClaimCategory(c, camp || {}) === catKey) && statusOk(c));
    const rows = list.map(mgrExportRow);
    const statusLabel = mgrExportStatusLabel(statusKey);
    const projName = (camp && (camp.name || camp.slug)) || (list[0] && (list[0].campaignName || list[0].campaignSlug)) || "campaign";
    const base = mgrSlug(projName) + "-" + cat + "-wallets-" + mgrExportStamp();
    return { cols: cols, cat: cat, catKey: catKey, statusKey: statusKey, statusLabel: statusLabel, list: list, rows: rows, projName: projName, base: base };
  }
  function mgrSheetPayload(claims, opts, camp) {
    const f = mgrExportFiltered(claims, opts, camp);
    const payload = {
      title: f.base,
      filename: f.base,
      sheetName: f.cat === "ALL" ? "ALL Wallets" : f.cat + " Wallets",
      headers: f.cols.map((c) => c.label),
      columns: f.cols.map((c) => ({ key: c.key, label: c.label })),
      grouped: f.cat === "ALL",
      filters: { category: f.cat, status: f.statusLabel, project: f.projName },
      token: mgrToken()
    };
    if (f.cat === "ALL") {
      payload.sections = mgrExportGroups(f.list, camp, f.cols).map((g) => ({
        title: g.title,
        rows: g.rows.map((r) => f.cols.map((c) => r[c.key] != null ? r[c.key] : ""))
      }));
    } else {
      payload.rows = f.rows.map((r) => f.cols.map((c) => r[c.key] != null ? r[c.key] : ""));
    }
    return { payload: payload, count: f.rows.length, base: f.base, category: f.cat, statusKey: f.statusKey, statusLabel: f.statusLabel };
  }
  function mgrExportCsv(claims, opts, camp) {
    const f = mgrExportFiltered(claims, opts, camp);
    let csv;
    if (f.cat === "ALL") {
      csv = beliefExportSectionsCsv(mgrExportGroups(f.list, camp, f.cols), f.cols, csvCell);
    } else {
      csv = [f.cols.map((c) => csvCell(c.label)).join(",")]
        .concat(f.rows.map((r) => f.cols.map((c) => csvCell(r[c.key])).join(",")))
        .join("\r\n");
    }
    mgrDownloadBlob(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), f.base + ".csv");
    return { count: f.rows.length, filename: f.base + ".csv", category: f.cat, statusKey: f.statusKey, statusLabel: f.statusLabel };
  }
  function mgrExportFile(claims, opts, camp, format) {
    if (String(format || "").toLowerCase() === "csv") return mgrExportCsv(claims, opts, camp);
    throw new Error("Only CSV download is available — use the Google Sheets link export.");
  }
  async function mgrExportForCampaign(campaignId, format, opts) {
    const msgEl = document.getElementById("mgrExportMsg");
    const setM = (t, k) => { if (msgEl) { msgEl.textContent = t || ""; msgEl.className = "msg" + (t ? " show " + (k || "ok") : ""); if (!t) msgEl.removeAttribute("data-sheet-url"); } };
    setM("");
    const list = mgrState.campaigns || [];
    let camp = list.find((c) => String(c.id) === String(campaignId));
    if (!camp && mgrState.adminCampaign && String(mgrState.adminCampaign.id) === String(campaignId)) camp = mgrState.adminCampaign;
    if (!camp && !campaignId) { setM("Pick a campaign first.", "err"); return; }
    const btnIds = ["mgrExportXlsBtn", "mgrExportCsvBtn"];
    btnIds.forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = true; });
    try {
      let claims = null;
      if (mgrState.adminCampaign && String(mgrState.adminCampaign.id) === String(campaignId) && Array.isArray(mgrState.adminClaims) && mgrState.adminClaims.length) {
        claims = mgrState.adminClaims;
      }
      if (!claims) {
        const r = await mgrApi({ action: "listCampaignClaims", campaignId: campaignId });
        if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t load claims for this campaign.");
        claims = r.claims || [];
      }
      const o = opts || mgrExportOpts();
      if (String(format).toLowerCase() === "csv") {
        const out = mgrExportCsv(claims, o, camp || {});
        setM("Exported " + out.count + " wallet" + (out.count === 1 ? "" : "s") + " as CSV (" + out.category + ", " + out.statusLabel + ").", "ok");
      } else {
        const out = mgrSheetPayload(claims, o, camp || {});
        if (msgEl) { msgEl.className = "msg show"; msgEl.textContent = "Creating Google Sheet in the owner’s Drive…"; msgEl.removeAttribute("data-sheet-url"); }
        const res = await beliefCreateWalletSheet(out.payload);
        beliefShowSheetLink(msgEl, res.url, "Created Google Sheet with " + out.count + " wallet" + (out.count === 1 ? "" : "s") + " (" + out.category + ", " + out.statusLabel + "):");
      }
    } catch (e) {
      if (String(format).toLowerCase() === "csv") {
        const msg = String((e && e.message) || "Couldn’t export wallets.");
        if (msgEl) { msgEl.className = "msg show err"; msgEl.textContent = msg; msgEl.removeAttribute("data-sheet-url"); }
      } else {
        beliefShowSheetError(msgEl, e, function () {
          mgrExportForCampaign(campaignId, "csv", opts);
        });
      }
    } finally {
      btnIds.forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = false; });
    }
  }
  function exportClaimsCsv() {
    const camp = mgrState.adminCampaign || {};
    const opts = mgrExportOpts();
    const claims = mgrState.adminClaims || [];
    const out = mgrExportCsv(claims, opts, camp);
    const m = document.getElementById("mgrAdminMsg");
    if (m) { m.textContent = "Exported " + out.count + " wallet" + (out.count === 1 ? "" : "s") + " as CSV (" + out.category + ", " + out.statusLabel + ")."; m.className = "msg show ok"; m.removeAttribute("data-sheet-url"); }
  }
  async function exportClaimsSheet() {
    const camp = mgrState.adminCampaign || {};
    const opts = mgrExportOpts();
    const claims = mgrState.adminClaims || [];
    const m = document.getElementById("mgrAdminMsg");
    const btn = document.getElementById("mgrAdminXls");
    const prevText = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Creating link…"; }
    if (m) { m.className = "msg show"; m.textContent = "Creating Google Sheet in the owner’s Drive…"; m.removeAttribute("data-sheet-url"); }
    try {
      const out = mgrSheetPayload(claims, opts, camp);
      const res = await beliefCreateWalletSheet(out.payload);
      beliefShowSheetLink(m, res.url, "Created Google Sheet with " + out.count + " wallet" + (out.count === 1 ? "" : "s") + " (" + out.category + ", " + out.statusLabel + "):");
    } catch (e) {
      beliefShowSheetError(m, e, exportClaimsCsv);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prevText || "Get Google Sheets link"; }
    }
  }
  function wireManagerExportButtons() {
    const xls = document.getElementById("mgrExportXlsBtn");
    const csv = document.getElementById("mgrExportCsvBtn");
    if (xls && !xls.__w) { xls.__w = 1; xls.addEventListener("click", () => { const sel = document.getElementById("mgrExportProject"); mgrExportForCampaign(sel ? sel.value : "", "sheet", mgrExportOpts()); }); }
    if (csv && !csv.__w) { csv.__w = 1; csv.addEventListener("click", () => { const sel = document.getElementById("mgrExportProject"); mgrExportForCampaign(sel ? sel.value : "", "csv", mgrExportOpts()); }); }
  }
  wireManagerExportButtons();

  /* ---------------- public campaign page (#c/<slug>) ---------------- */
  const cp = { camp: null, verified: null, taskState: {}, submitting: false, pendingBurn: null, slug: "", chain: "evm" };

  function cpMsg(id, text, kind) {
    const n = document.getElementById(id);
    if (!n) return;
    n.textContent = text || "";
    n.className = "msg" + (text ? " show " + (kind || "err") : "");
  }
  function cpTasks() { return (cp.camp && Array.isArray(cp.camp.tasks)) ? cp.camp.tasks : []; }
  function cpCampChain(c) {
    const m = String((c && c.reqChain) || "evm").toLowerCase();
    return (m === "solana" || m === "both") ? m : "evm";
  }
  function cpReq() {
    const c = cp.camp || {};
    const chosen = String(c.reqChain || "evm").toLowerCase() === "solana" ? "solana" : "evm";
    const chain = cp.verifiedChain || chosen;
    return {
      chain: chain,
      chainMode: chosen,
      min: Number(c.reqMin) || 0,
      points: Number(c.reqPoints) || 0,
      contract: String(c.reqContract || "").trim(),
      solMint: String(c.solMint || "").trim()
    };
  }
  function cpReqText(c) {
    const req = { min: Number(c.reqMin) || 0, points: Number(c.reqPoints) || 0, burn: !!c.reqBurn, burnPct: Number(c.reqBurnPct) || 30, contract: (c.reqContract && EVM.test(c.reqContract)) ? c.reqContract : "" };
    const bits = [];
    const cmode = cpCampChain(c);
    const chainLabel = cmode === "solana" ? "Solana" : cmode === "both" ? "EVM or Solana" : "Robinhood Chain, chain 4663";
    if (req.min > 0) bits.push("Hold at least <b>" + req.min + "</b> NFT" + (req.min === 1 ? "" : "s") + (cmode !== "solana" && req.contract ? " from <span class=\"mono\">" + esc(shortAddr(req.contract)) + "</span>" : "") + (cmode !== "evm" && c.solMint ? " of Solana mint <span class=\"mono\">" + esc(shortAddr(c.solMint)) + "</span>" : "") + " (" + chainLabel + ")");
    if (req.points > 0) bits.push("Have at least <b>" + req.points + "</b> staking points");
    if (req.burn && req.min > 0) {
      const b = Math.max(1, Math.ceil((req.min * req.burnPct) / 100));
      bits.push("Or burn <b>" + b + "</b> NFT" + (b === 1 ? "" : "s") + " (" + req.burnPct + "% of " + req.min + ") to qualify");
    }
    if (!bits.length) return "<p class=\"req-note\">No on-chain holding requirement — complete the tasks to qualify.</p>";
    const joiner = (req.min > 0 && req.points > 0) ? " <b>or</b> " : "";
    return "<ul class=\"howlist\" style=\"margin-top:8px\">" + bits.map((x) => "<li>" + x + "</li>").join("") + "</ul>" + ((req.min > 0 && req.points > 0) ? "<p class=\"req-note\" style=\"margin-top:8px\">Either requirement qualifies you.</p>" : "");
  }
  function cpPickTier(c, count) {
    const gtdTotal = Number(c.gtdCount) || 0, fcfsTotal = Number(c.fcfsCount) || 0;
    const gtdUsed = Number(c.gtdUsed) || 0, fcfsUsed = Number(c.fcfsUsed) || 0;
    const gtdRoom = gtdTotal > 0 && gtdUsed < gtdTotal;
    const fcfsRoom = fcfsTotal > 0 && fcfsUsed < fcfsTotal;
    const hasReq = (Number(c.reqMin) || 0) > 0 || (Number(c.reqPoints) || 0) > 0;
    // No requirement: anyone joins the raffle pool; the manager auto-picks winners.
    if (!hasReq) return "spot";
    const gtdMin = Number(c.gtdMin) || 0;
    const fcfsMin = Number(c.fcfsMin) || 0;
    const held = Number(count) || 0;
    if (gtdMin > 0 || fcfsMin > 0) {
      // Higher holders → GTD, lower holders → FCFS.
      if (gtdMin > 0 && held >= gtdMin && gtdRoom) return "gtd";
      if (fcfsMin > 0 && held >= fcfsMin && fcfsRoom) return "fcfs";
      // Threshold not met for the tier above: fall back to whichever tier is still open.
      if (gtdRoom) return "gtd";
      if (fcfsRoom) return "fcfs";
      return null;
    }
    if (gtdRoom) return "gtd";
    if (fcfsRoom) return "fcfs";
    return null;
  }
  function cpTierLabel(t) { return t === "gtd" ? "GTD · guaranteed" : t === "fcfs" ? "FCFS · first come" : t === "spot" ? "Entry recorded" : "Not eligible"; }
  function cpEnded(c) {
    if (!c) return true;
    if (String(c.status || "").toLowerCase() === "ended") return true;
    if (c.endAt) { const t = new Date(c.endAt).getTime(); if (isFinite(t) && Date.now() >= t) return true; }
    return false;
  }

  async function campaignOnShow(slug) {
    if (cp.slug !== (slug || "")) cp.dcmsg = "";
    cp.slug = slug || "";
    cp.camp = null;
    cp.verified = null;
    cp.taskState = {};
    cp.submitting = false;
    cp.pendingBurn = null;
    cp.verifiedChain = "";
    const title = document.getElementById("cpTitle");
    const desc = document.getElementById("cpDesc");
    const chips = document.getElementById("cpChips");
    const body = document.getElementById("cpBody");
    const aside = document.getElementById("cpAside");
    const logo = document.getElementById("cpLogo");
    const pct = document.getElementById("cpHeadPct");
    if (title) title.textContent = "Campaign";
    if (desc) desc.textContent = "";
    if (chips) chips.innerHTML = "";
    if (logo) { logo.hidden = true; logo.removeAttribute("src"); }
    if (aside) aside.innerHTML = "";
    if (pct) pct.textContent = "Loading…";
    if (!slug) { if (body) body.innerHTML = '<p class="sub">No campaign specified.</p>'; return; }
    // Instant paint from the cached copy (saved when the campaign list or page was last loaded).
    const cachedCamp = campOneCacheRead(slug);
    if (cachedCamp) {
      cp.camp = cachedCamp;
      try { renderCampaign(); } catch (eC0) {}
    } else if (body) {
      body.innerHTML = '<span class="token-empty">Loading campaign…</span>';
    }
    let r;
    try { r = await jsonp({ action: "getCampaign", slug: slug }); }
    catch (e) {
      if (cp.camp) return; // cached page is already showing
      if (body) body.innerHTML = '<p class="sub">Couldn’t reach the campaign server. Check your connection and try again.</p>';
      return;
    }
    if (!r || !r.ok || !r.campaign) {
      if (cp.camp) return;
      if (body) body.innerHTML = '<div class="verify-box"><span class="tier-badge no">Not found</span><p style="margin-top:10px">This campaign doesn’t exist or was removed. Check the link or browse <a href="#claim" style="text-decoration:underline">live projects</a>.</p></div>';
      if (pct) pct.textContent = "Not found";
      return;
    }
    cp.camp = r.campaign;
    campOneCacheWrite(slug, r.campaign);
    renderCampaign();
    // Discord config loads in the background; when it arrives, refresh the tasks
    // so the Discord task shows "Connect Discord" (role verification) correctly.
    (function () {
      const before = BeliefDiscord.configured();
      Promise.resolve().then(function () { return BeliefDiscord.getStatus(); }).then(function () {
        if (!cp.camp || cp.slug !== slug) return;
        if (BeliefDiscord.configured() !== before) {
          // Force the task list to rebuild so the Discord task switches to the
          // "Connect Discord" (verification) layout.
          try { const tl = document.getElementById("cpTaskList"); if (tl) delete tl.dataset.built; } catch (eT) {}
          try { renderCampaign(); } catch (eR) {}
        }
      }).catch(function () {});
    })();
  }

  function cpCampaignSig(c) {
    if (!c) return "";
    return JSON.stringify([c.name, c.description, c.logo, c.xUrl, c.status, c.endAt, c.reqMin, c.reqPoints, c.reqContract, c.reqChain, c.solMint, c.reqBurn, c.reqBurnPct, c.gtdCount, c.fcfsCount, c.gtdMin, c.fcfsMin, c.gtdUsed, c.fcfsUsed, c.totalClaims, c.discordGuildId, c.tasks]);
  }
  function cpPaintHeader() {
    const c = cp.camp; if (!c) return;
    const title = document.getElementById("cpTitle");
    const desc = document.getElementById("cpDesc");
    const chips = document.getElementById("cpChips");
    const logo = document.getElementById("cpLogo");
    const pct = document.getElementById("cpHeadPct");
    const eyebrow = document.getElementById("cpEyebrow");
    if (title) title.textContent = c.name || "Campaign";
    if (desc) desc.textContent = c.description || "";
    if (eyebrow) eyebrow.textContent = "Holder campaign · Robinhood Chain";
    if (logo) {
      if (c.logo) { logo.src = c.logo; logo.alt = (c.name || "Campaign") + " logo"; logo.hidden = false; }
      else { logo.hidden = true; logo.removeAttribute("src"); }
    }
    const live = String(c.status || "").toLowerCase() === "live" && !cpEnded(c);
    const gtdLeft = Number(c.gtdCount) > 0 ? Math.max(0, Number(c.gtdCount) - (Number(c.gtdUsed) || 0)) : null;
    const fcfsLeft = Number(c.fcfsCount) > 0 ? Math.max(0, Number(c.fcfsCount) - (Number(c.fcfsUsed) || 0)) : null;
    if (chips) {
      chips.innerHTML =
        '<span class="chip-tag ' + (live ? "ok" : "") + '"><i></i>' + (live ? "Live" : (cpEnded(c) ? "Ended" : statusLabel(c.status))) + '</span>' +
        (gtdLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("GTD", c.gtdCount, 0) + '</span>' : "") +
        (fcfsLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("FCFS", c.fcfsCount, 0) + '</span>' : "") +
        '<span class="chip-tag"><i></i>' + joinedLabel(c.totalClaims) + '</span>' +
        '<span class="chip-tag"><i></i>Chain ID 4,663</span>';
      if (c.xUrl) chips.innerHTML += '<a class="chip" href="' + esc(c.xUrl) + '" target="_blank" rel="noopener">Campaign on X ↗</a>';
    }
    if (pct) pct.textContent = live ? "Claim open" : (cpEnded(c) ? "Ended" : statusLabel(c.status));
  }
  window.__campaignSoftRefresh = async function () {
    if (currentRoute !== "campaign" || !cp.slug || !cp.camp) return;
    const slug = cp.slug;
    let r;
    try { r = await jsonp({ action: "getCampaign", slug: slug }); } catch (e) { return; }
    if (!r || !r.ok || !r.campaign || cp.slug !== slug) return;
    const fresh = r.campaign;
    const prev = cp.camp;
    campOneCacheWrite(slug, fresh);
    const structural = cpCampaignSig(fresh) !== cpCampaignSig(prev);
    cp.camp = fresh;
    if (structural && !cp.submitting) {
      const body = document.getElementById("cpBody");
      const wEl = body && body.querySelector("#cpWallet");
      const hEl = body && body.querySelector("#cpHandleInput");
      const wVal = wEl ? wEl.value : "";
      const hVal = hEl ? hEl.value : "";
      renderCampaign();
      const w2 = document.getElementById("cpWallet"); if (w2 && wVal) w2.value = wVal;
      const h2 = document.getElementById("cpHandleInput"); if (h2 && hVal) h2.value = hVal;
    } else {
      cpPaintHeader();
    }
  };
  function fmtShort(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function cpEndLabel(c) {
    if (!c || !c.endAt) return "Open until closed";
    const t = new Date(c.endAt).getTime();
    if (!isFinite(t)) return "Open until closed";
    const ms = t - Date.now();
    if (ms <= 0) return "Ended";
    const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
    if (d > 0) return d + "d " + h + "h";
    if (h > 0) return h + "h " + m + "m";
    return m + "m";
  }
  function cpWinnersLabel(c) {
    const n = (Number(c && c.gtdCount) || 0) + (Number(c && c.fcfsCount) || 0);
    return n > 0 ? String(n) : "Auto-pick";
  }
  function cpChainLabel(c) {
    const m = cpCampChain(c);
    if (m === "solana") return "Solana";
    if (m === "both") return "EVM / Solana";
    return "Robinhood Chain";
  }
  function renderCampaign() {
    const c = cp.camp;
    const title = document.getElementById("cpTitle");
    const desc = document.getElementById("cpDesc");
    const chips = document.getElementById("cpChips");
    const body = document.getElementById("cpBody");
    const aside = document.getElementById("cpAside");
    const logo = document.getElementById("cpLogo");
    const pct = document.getElementById("cpHeadPct");
    const eyebrow = document.getElementById("cpEyebrow");
    if (title) title.textContent = c.name || "Campaign";
    if (desc) desc.textContent = c.description || "";
    if (eyebrow) eyebrow.textContent = "Holder campaign · Robinhood Chain";
    if (logo) {
      if (c.logo) { logo.src = c.logo; logo.alt = (c.name || "Campaign") + " logo"; logo.hidden = false; }
      else { logo.hidden = true; logo.removeAttribute("src"); }
    }
    const live = String(c.status || "").toLowerCase() === "live" && !cpEnded(c);
    const gtdLeft = Number(c.gtdCount) > 0 ? Math.max(0, Number(c.gtdCount) - (Number(c.gtdUsed) || 0)) : null;
    const fcfsLeft = Number(c.fcfsCount) > 0 ? Math.max(0, Number(c.fcfsCount) - (Number(c.fcfsUsed) || 0)) : null;
    if (chips) {
      chips.innerHTML =
        '<span class="chip-tag ' + (live ? "ok" : "") + '"><i></i>' + (live ? "Live" : (cpEnded(c) ? "Ended" : statusLabel(c.status))) + '</span>' +
        (gtdLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("GTD", c.gtdCount, 0) + '</span>' : "") +
        (fcfsLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("FCFS", c.fcfsCount, 0) + '</span>' : "") +
        '<span class="chip-tag"><i></i>' + joinedLabel(c.totalClaims) + '</span>' +
        '<span class="chip-tag"><i></i>Chain ID 4,663</span>';
    }
    if (c.xUrl) {
      chips.innerHTML += '<a class="chip" href="' + esc(c.xUrl) + '" target="_blank" rel="noopener">Campaign on X ↗</a>';
    }
    if (pct) pct.textContent = live ? "Claim open" : (cpEnded(c) ? "Ended" : statusLabel(c.status));

    if (!live) {
      const endedNow = cpEnded(c);
      const tasks = cpTasks();
      const reqList = tasks.length
        ? '<div class="tasks" style="margin-top:6px">' + tasks.map((t, i) =>
            '<div class="task" style="opacity:.85"><div class="num">' + (i + 1) + '</div><div><h4>' + esc(t.label) + '</h4>' +
            (t.type === "discord"
              ? '<div class="row" style="margin-top:8px">' + discordJoinLinkHtml(t, { camp: c }, "") + '</div>'
              : (t.url ? '<div class="row" style="margin-top:8px"><a class="chip" href="' + esc(t.url) + '" target="_blank" rel="noopener">Open task ↗</a></div>' : '')) +
            '</div></div>').join("") + '</div>'
        : '';
      if (body) body.innerHTML =
        '<div class="verify-box" style="margin-bottom:14px"><span class="tier-badge no">' + (endedNow ? "Ended" : "Not live yet") + '</span><p style="margin-top:10px">' +
          (endedNow ? "This campaign has ended and no longer accepts new entries. You can still view the details below." : "This campaign is not live yet. Check back soon.") + '</p></div>' +
        '<div class="req-card" style="margin-top:0">' +
          '<div class="req-card-head">' +
            '<div class="req-card-name">' + esc(c.name || "Giveaway") + '</div>' +
            '<div class="req-card-title">Raffle Requirements</div>' +
          '</div>' +
          (c.description ? '<p class="sub" style="margin:10px 0 0">' + esc(c.description) + '</p>' : '') +
          reqList +
          '<div class="req-meta">' +
            '<div><span>Raffle ended</span><b>' + (c.endAt ? esc(fmtShort(c.endAt)) : "Closed") + '</b></div>' +
            '<div><span>Winners</span><b>' + esc(cpWinnersLabel(c)) + '</b></div>' +
            '<div><span>Blockchain</span><b>' + esc(cpChainLabel(c)) + '</b></div>' +
          '</div>' +
        '</div>';
      if (aside) aside.innerHTML = '<div class="side-card"><span class="eyebrow">Requirements</span><h3 style="margin-top:10px">' + esc(c.name) + '</h3>' + cpReqText(c) + '</div>';
      return;
    }

    const noReq = !(Number(c.reqMin) > 0 || Number(c.reqPoints) > 0);
    const chainMode = cpCampChain(c);
    cp.chain = chainMode === "solana" ? "solana" : "evm";
    if (body) {
      body.innerHTML =
        '<div class="step-block" id="cpStepWallet">' +
          '<span class="step-label">' + (noReq ? "Step 01 — Your wallet" : "Step 01 — Verify your wallet") + '</span>' +
          '<h3>' + (noReq ? "Which wallet is claiming?" : "Which wallet holds the requirement?") + '</h3>' +
          '<p class="sub">' + (noReq ? "Paste your wallet address. This campaign has no holding requirement — just complete the tasks below." : "Paste your wallet address. We read the chain directly (read-only) — nothing is signed and no gas is spent.") + '</p>' +
          (chainMode === "both" ? '<div class="row" id="cpChainToggle" role="group" aria-label="Wallet network" style="margin-top:4px"><button class="btn btn-dark btn-sm on" id="cpChainEvmBtn" type="button">EVM wallet</button><button class="btn btn-ghost btn-sm" id="cpChainSolBtn" type="button">Solana wallet</button></div>' : '') +
          '<div class="verify-row">' +
            '<input class="input mono" id="cpWallet" type="text" placeholder="' + (cp.chain === "solana" ? "Solana address (e.g. 7xKX…) — EVM 0x… also works" : "0x… or Solana address") + '" autocomplete="off" spellcheck="false" aria-label="Wallet address">' +
            '<button class="btn btn-ghost" id="cpConnectBtn" type="button"' + (cp.chain === "solana" ? " hidden" : "") + '>Connect wallet</button>' +
            '<button class="btn btn-dark" id="cpVerifyBtn" type="button">' + (noReq ? "Continue" : "Verify holdings") + '</button>' +
          '</div>' +
          '<div class="msg err" id="cpWalletMsg"></div>' +
          '<div class="msg warn" id="cpWalletWarn"></div>' +
          '<div class="copy-hint" id="cpWalletHint">' + (cp.chain === "solana" ? "Solana address (base58). We never ask for a seed phrase or a signature." : "Standard 0x address on Robinhood Chain. We never ask for a seed phrase or a signature.") + '</div>' +
        '</div>' +
        '<div class="verify-box" id="cpRpcError" hidden><div class="verify-top"><div><span class="tier-badge no">RPC unavailable</span><p style="margin-top:10px">We couldn’t read the contract right now — the public RPC may be busy. Please retry in a moment.</p></div></div><div class="row" style="margin-top:14px"><button class="btn btn-dark btn-sm" id="cpRetryBtn" type="button">Retry verification</button><span class="copy-hint" id="cpRpcErrorDetail" style="margin-top:0"></span></div></div>' +
        '<div class="verify-box" id="cpVerifyResult" hidden><div class="verify-top"><div class="count-big"><span id="cpCount">0</span><small id="cpCountLabel">held</small></div><span class="tier-badge" id="cpTierBadge">—</span></div><div class="addr" id="cpVerifiedAddr">—</div><p id="cpVerifyCopy"></p></div>' +
        '<div class="verify-box" id="cpBlockedBox" hidden><div class="verify-top"><div><span class="tier-badge no" id="cpBlockedBadge">Not eligible</span></div></div><p id="cpBlockedCopy"></p><div class="row" style="margin-top:14px"><button class="btn btn-ghost btn-sm" id="cpTryAnotherBtn" type="button">Check another wallet</button></div></div>' +
        '<div class="verify-box" id="cpBurnBox" hidden><div class="verify-top"><div><span class="tier-badge no" id="cpBurnBadge">Burn to qualify</span></div></div><p id="cpBurnCopy"></p><div class="row" style="margin-top:14px"><button class="btn btn-sienna btn-sm" id="cpBurnBtn" type="button">Burn now</button><button class="btn btn-ghost btn-sm" id="cpBurnAnotherBtn" type="button">Check another wallet</button></div></div>' +
        '<div class="step-block" id="cpTaskStep" hidden>' +
          '<span class="step-label">Step 02 — Complete the tasks</span>' +
          '<div class="req-card">' +
            '<div class="req-card-head">' +
              '<div class="req-card-name">' + esc(c.name || "Giveaway") + '</div>' +
              '<div class="req-card-title">Raffle Requirements</div>' +
            '</div>' +
            '<div class="tasks-head"><span class="progress" id="cpTaskProgress">0 of 0 tasks done</span></div>' +
            '<div class="tasks" id="cpTaskList"></div>' +
            '<div class="req-meta">' +
              '<div><span>Raffle ends in</span><b id="cpReqEnd">' + esc(cpEndLabel(c)) + '</b></div>' +
              '<div><span>Winners</span><b>' + esc(cpWinnersLabel(c)) + '</b></div>' +
              '<div><span>Blockchain</span><b>' + esc(cpChainLabel(c)) + '</b></div>' +
            '</div>' +
          '</div>' +
          '<div class="notice" id="cpTaskNote"></div>' +
        '</div>' +
        '<div class="step-block" id="cpHandleStep" hidden>' +
          '<span class="step-label">Step 03 — Seal your claim</span>' +
          '<h3>Enter your X handle.</h3>' +
          '<div class="field"><label for="cpHandleInput">X handle</label><input class="input mono" id="cpHandleInput" type="text" placeholder="@yourhandle" autocomplete="username" spellcheck="false"><div class="msg err" id="cpHandleMsg"></div></div>' +
          '<div class="msg err" id="cpFormMsg" style="margin-top:12px"></div>' +
          '<button class="btn btn-sienna btn-lg" id="cpSubmitBtn" type="button" style="width:100%;margin-top:16px" disabled>Seal my claim</button>' +
          '<div class="copy-hint" style="text-align:center">One claim per wallet per campaign. Your wallet, handle, tier and tasks are recorded for this campaign only.</div>' +
        '</div>' +
        '<div id="cpSuccessBox" hidden>' +
          '<div class="fade-up">' +
            '<div class="seal-stamp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg></div>' +
            '<h3 style="font-size:clamp(26px,3.6vw,34px)">You’re on the list.</h3>' +
            '<p class="sub" style="margin-top:10px;color:var(--ink-soft);font-size:14.5px">Your campaign claim is sealed. Keep this wallet ready for the campaign owner’s review.</p>' +
            '<div class="claim-status-note pending" id="cpSuccessNote">Your claim is <b>pending approval</b> by the campaign manager. Check back with this wallet to see your status.</div>' +
            '<div class="recap">' +
              '<div><span>Campaign</span><b id="cpRcCampaign">—</b></div>' +
              '<div><span>Wallet</span><b id="cpRcWallet">—</b></div>' +
              '<div><span>Tier</span><b id="cpRcTier">—</b></div>' +
              '<div><span>X handle</span><b id="cpRcHandle">—</b></div>' +
              '<div><span>Spot status</span><b id="cpRcStatus" style="color:var(--ok)">Pending approval</b></div>' +
            '</div>' +
            '<button class="btn btn-ghost" id="cpAgainBtn" type="button" style="width:100%;margin-top:16px">Submit another wallet</button>' +
          '</div>' +
        '</div>';
    }

    if (aside) {
      aside.innerHTML =
        '<div class="side-card">' +
          '<span class="eyebrow">Campaign requirements</span>' +
          '<h3 style="margin-top:10px">' + esc(c.name) + '</h3>' +
          cpReqText(c) +
          '<div class="side-links"><a href="#claim">Browse other projects →</a><a href="#stake">Stake your BELIEF →</a></div>' +
        '</div>' +
        '<div class="side-card" style="margin-top:16px">' +
          '<span class="eyebrow">My status</span>' +
          '<h3 style="margin-top:10px">Check your claim</h3>' +
          '<p class="sub" style="font-size:13px;color:var(--ink-soft);margin-top:6px">Enter your wallet to see if you are approved, pending, or not on the list.</p>' +
          '<div class="verify-row" style="grid-template-columns:1fr auto"><input class="input mono" id="cpStatusWallet" type="text" placeholder="0x…" autocomplete="off" spellcheck="false"><button class="btn btn-dark btn-sm" id="cpStatusBtn" type="button">Check</button></div>' +
          '<div class="msg" id="cpStatusMsg"></div>' +
          '<div class="copy-hint" style="margin-top:8px">Press Check status to view your result.</div>' +
        '</div>' +
        '<div class="side-card" style="margin-top:16px">' +
          '<span class="eyebrow">How it works</span>' +
          '<ol class="howlist">' +
            '<li>Paste or connect your wallet — we read the chain.</li>' +
            '<li>Complete every task (tag tasks need your post link + tagged handles).</li>' +
            '<li>Enter your X handle and seal your claim.</li>' +
            '<li>The campaign manager reviews and approves it.</li>' +
          '</ol>' +
        '</div>';
    }

    const _tl = document.getElementById("cpTaskList");
    if (_tl) delete _tl.dataset.built;
    cpWire();
    cpPaintTasks();
    if (noReq) {
      const ts0 = document.getElementById("cpTaskStep");
      const hs0 = document.getElementById("cpHandleStep");
      if (ts0) ts0.hidden = false;
      if (hs0) hs0.hidden = false;
    }
    if (cp.verified) {
      const v = cp.verified;
      const vbox = document.getElementById("cpVerifyResult");
      if (vbox && !noReq && v.tier !== "spot") {
        vbox.hidden = false;
        const cnt = document.getElementById("cpCount"); if (cnt) cnt.textContent = String(v.count);
        const cntLabel = document.getElementById("cpCountLabel"); if (cntLabel) cntLabel.textContent = "NFT" + (v.count === 1 ? "" : "s") + " held";
        const badge = document.getElementById("cpTierBadge"); if (badge) { badge.textContent = cpTierLabel(v.tier); badge.className = "tier-badge " + v.tier; }
        const addr = document.getElementById("cpVerifiedAddr"); if (addr) addr.textContent = (v.chain === "solana" ? "Solana · " : "EVM · ") + v.wallet;
        const copy = document.getElementById("cpVerifyCopy"); if (copy) copy.innerHTML = "Verified on-chain. You qualify for a <b>" + (v.tier === "gtd" ? "guaranteed (GTD)" : "first-come (FCFS)") + "</b> spot for <b>" + esc(c.name) + "</b>.";
      }
      const ts = document.getElementById("cpTaskStep"); if (ts) ts.hidden = false;
      const hs = document.getElementById("cpHandleStep"); if (hs) hs.hidden = false;
    }
    cpRefreshSubmit();
    cpRestoreResume();
  }

  /* Back from Discord: put the user back where they were (verified wallet,
     ticked tasks, handle) instead of asking them to start again. */
  function cpRestoreResume() {
    if (!cp.slug || !cp.camp) return;
    const r = DCResume.read(cp.slug);
    if (!r) return;
    const noReq = !(Number(cp.camp.reqMin) > 0 || Number(cp.camp.reqPoints) > 0);
    const ver = cp.verified || r.verified;
    if (ver) {
      cp.verified = ver;
      const wEl = document.getElementById("cpWallet");
      if (wEl && r.wallet && !wEl.value) wEl.value = r.wallet;
      const tier = ver.tier;
      const vbox = document.getElementById("cpVerifyResult");
      if (vbox && !noReq && tier !== "spot") {
        vbox.hidden = false;
        const cnt = document.getElementById("cpCount"); if (cnt) cnt.textContent = String(ver.count);
        const cntLabel = document.getElementById("cpCountLabel"); if (cntLabel) cntLabel.textContent = "NFT" + (ver.count === 1 ? "" : "s") + " held";
        const badge = document.getElementById("cpTierBadge"); if (badge) { badge.textContent = cpTierLabel(tier); badge.className = "tier-badge " + tier; }
        const addr = document.getElementById("cpVerifiedAddr"); if (addr) addr.textContent = (ver.chain === "solana" ? "Solana · " : "EVM · ") + ver.wallet;
        const copy = document.getElementById("cpVerifyCopy"); if (copy) copy.innerHTML = "Verified on-chain. You qualify for a <b>" + (tier === "gtd" ? "guaranteed (GTD)" : "first-come (FCFS)") + "</b> spot for <b>" + esc(cp.camp.name) + "</b>.";
      }
      const ts = document.getElementById("cpTaskStep"); if (ts) ts.hidden = false;
      const hs = document.getElementById("cpHandleStep"); if (hs) hs.hidden = false;
    }
    if (r.taskState && typeof r.taskState === "object") {
      Object.keys(r.taskState).forEach((k) => {
        const st = r.taskState[k];
        if (st && st.done && !(cp.taskState[k] && cp.taskState[k].done)) cp.taskState[k] = st;
      });
    }
    const hEl = document.getElementById("cpHandleInput");
    if (hEl && r.handle && !hEl.value) hEl.value = r.handle;
    cpPaintTasks();
    cpRefreshSubmit();
  }

  function cpWire() {
    const body = document.getElementById("cpBody");
    if (!body) return;
    const againBtn = document.getElementById("cpAgainBtn");
    if (againBtn) againBtn.addEventListener("click", () => {
      const sb = document.getElementById("cpSuccessBox"); if (sb) sb.hidden = true;
      const sw = document.getElementById("cpStepWallet"); if (sw) { sw.hidden = false; try { sw.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }); } catch (e) {} }
      const w = document.getElementById("cpWallet"); if (w) { try { w.focus(); } catch (e) {} }
    });
    const walletEl = document.getElementById("cpWallet");
    const connectBtn = document.getElementById("cpConnectBtn");
    const verifyBtn = document.getElementById("cpVerifyBtn");
    if (connectBtn) connectBtn.addEventListener("click", async () => {
      cpMsg("cpWalletMsg", "");
      try {
        const acct = await window.BeliefWallet.connectInjected();
        if (acct) { walletEl.value = acct; cpVerify(); }
      } catch (e) { cpMsg("cpWalletMsg", (e && e.message) || "Wallet connection was cancelled."); }
    });
    if (verifyBtn) verifyBtn.addEventListener("click", cpVerify);
    if (walletEl) walletEl.addEventListener("keydown", (e) => { if (e.key === "Enter") cpVerify(); });
    (function wireCpChain() {
      const eb = document.getElementById("cpChainEvmBtn"), sb = document.getElementById("cpChainSolBtn");
      const setC = (chain) => {
        cp.chain = chain;
        if (eb) { eb.classList.toggle("btn-dark", chain === "evm"); eb.classList.toggle("btn-ghost", chain !== "evm"); }
        if (sb) { sb.classList.toggle("btn-dark", chain === "solana"); sb.classList.toggle("btn-ghost", chain !== "solana"); }
        const w = document.getElementById("cpWallet"); if (w) { w.placeholder = chain === "solana" ? "Solana address (e.g. 7xKX…)" : "0x…"; w.value = ""; }
        const cb = document.getElementById("cpConnectBtn"); if (cb) cb.hidden = chain === "solana";
        const h = document.getElementById("cpWalletHint"); if (h) h.textContent = chain === "solana" ? "Solana address (base58). We never ask for a seed phrase or a signature." : "Standard 0x address on Robinhood Chain. We never ask for a seed phrase or a signature.";
        cpMsg("cpWalletMsg", ""); cpMsg("cpWalletWarn", "");
      };
      if (eb) eb.addEventListener("click", () => setC("evm"));
      if (sb) sb.addEventListener("click", () => setC("solana"));
    })();
    const retry = document.getElementById("cpRetryBtn");
    if (retry) retry.addEventListener("click", cpVerify);
    const tryAnother = document.getElementById("cpTryAnotherBtn");
    if (tryAnother) tryAnother.addEventListener("click", () => {
      const w = document.getElementById("cpWallet");
      if (w) { w.value = ""; w.focus(); }
      cpResetPanels();
    });
    const burnAnother = document.getElementById("cpBurnAnotherBtn");
    if (burnAnother) burnAnother.addEventListener("click", () => {
      const w = document.getElementById("cpWallet");
      if (w) { w.value = ""; w.focus(); }
      cpResetPanels();
    });
    const burnBtn = document.getElementById("cpBurnBtn");
    if (burnBtn) burnBtn.addEventListener("click", cpBurn);
    const handleInput = document.getElementById("cpHandleInput");
    if (handleInput) handleInput.addEventListener("input", () => { cpPaintTasks(); cpRefreshSubmit(); });
    const submitBtn = document.getElementById("cpSubmitBtn");
    if (submitBtn) submitBtn.addEventListener("click", cpSubmit);
    const statusBtn = document.getElementById("cpStatusBtn");
    if (statusBtn) statusBtn.addEventListener("click", cpCheckStatus);
    const statusWallet = document.getElementById("cpStatusWallet");
    if (statusWallet) {
      const acct = window.BeliefWallet && window.BeliefWallet.getAccount ? window.BeliefWallet.getAccount() : "";
      if (acct && !statusWallet.value) statusWallet.value = acct;
      statusWallet.addEventListener("keydown", (e) => { if (e.key === "Enter") cpCheckStatus(); });
    }
  }

  function cpResetPanels() {
    ["cpRpcError", "cpVerifyResult", "cpBlockedBox", "cpBurnBox", "cpTaskStep", "cpHandleStep", "cpSuccessBox"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    cpMsg("cpWalletMsg", "");
    cpMsg("cpWalletWarn", "");
    cpMsg("cpFormMsg", "");
    cpMsg("cpHandleMsg", "");
  }

  async function cpVerify() {
    const camp = cp.camp;
    if (!camp) return;
    const walletEl = document.getElementById("cpWallet");
    const wallet = (walletEl ? walletEl.value : "").trim();
    cpMsg("cpWalletMsg", "");
    cpMsg("cpWalletWarn", "");
    const rq0 = cpReq();
    // Auto-detect the wallet type from the address (EVM 0x… or Solana base58).
    const isSolAddr = !EVM.test(wallet) && isSolanaAddr(wallet);
    if (isSolAddr) {
      if (rq0.chainMode === "evm") { cpMsg("cpWalletMsg", "This campaign verifies EVM wallets only. Paste an EVM (0x…) wallet."); if (walletEl) walletEl.focus(); return; }
    } else if (!EVM.test(wallet)) { cpMsg("cpWalletMsg", "Enter a valid EVM (0x…) or Solana wallet address."); if (walletEl) walletEl.focus(); return; }
    else if (rq0.chainMode === "solana") { cpMsg("cpWalletMsg", "This campaign verifies Solana wallets only. Paste a Solana wallet."); if (walletEl) walletEl.focus(); return; }
    if (cp.camp) cp.verifiedChain = isSolAddr ? "solana" : "evm";
    cpResetPanels();
    cp.verified = null;
    cp.pendingBurn = null;
    const btn = document.getElementById("cpVerifyBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Verifying…"; }
    try {
      // Duplicate wallet check first.
      try {
        const chk = await jsonp({ action: "checkCampaignClaim", slug: camp.slug, wallet: wallet });
        if (chk && chk.ok && chk.registered) {
          const st = String(chk.status || "pending").toLowerCase();
          const box = document.getElementById("cpBlockedBox");
          const badge = document.getElementById("cpBlockedBadge");
          const copy = document.getElementById("cpBlockedCopy");
          if (box) box.hidden = false;
          if (badge) badge.textContent = st === "approved" ? "Approved" : st === "pending" ? "Already claimed · pending" : statusLabel(st);
          if (copy) copy.innerHTML = "This wallet already has a <b>" + esc(String(chk.tier || "").toUpperCase()) + "</b> claim for this campaign with status <b>" + esc(statusLabel(st)) + "</b>." + (st === "rejected" || st === "removed" ? " It was " + esc(st) + " — contact the campaign manager if you think this is a mistake." : "");
          return;
        }
      } catch (e) { /* backend pre-check unavailable — submit will re-check */ }

      const req = cpReq();
      let count = 0, points = 0;
      if (req.chain === "solana") {
        if (req.min > 0) {
          const mints = await fetchSolanaNfts(wallet, req.solMint || "");
          count = mints.length;
        }
        points = 0;
      } else {
        if (req.min > 0) {
          const data = "0x70a08231" + wallet.toLowerCase().replace(/^0x/, "").padStart(64, "0");
          const raw = await ethCallRpc(req.contract, data, { timeout: 6000 });
          if (typeof raw !== "string") throw new Error("Unexpected RPC response");
          count = parseInt(raw, 16) || 0;
        }
        if (req.points > 0) {
          const [pts, spent] = await Promise.all([
            computeStakingPoints(wallet).catch(() => ({ points: 0 })),
            getSpentPoints(wallet).catch(() => localSpentPoints(wallet))
          ]);
          points = Math.max(0, Math.floor((Number(pts.points) || 0) - (Number(spent) || 0)));
        }
      }
      // Manager campaigns: claims stay unassigned (raffle pool) until the manager
      // picks/approves winners. Eligibility is still checked when a requirement is set.
      const pickedTier = cpPickTier(camp, count);
      const hasReq = (Number(camp.reqMin) || 0) > 0 || (Number(camp.reqPoints) || 0) > 0;
      const tier = hasReq ? (pickedTier || "spot") : "spot";
      if (hasReq && !pickedTier) {
        const box = document.getElementById("cpBlockedBox");
        const badge = document.getElementById("cpBlockedBadge");
        const copy = document.getElementById("cpBlockedCopy");
        if (box) box.hidden = false;
        if (badge) badge.textContent = "Spots are full";
        if (copy) copy.innerHTML = "All GTD and FCFS spots for this campaign are currently claimed. If a claim is rejected or removed, a spot may open up again.";
        return;
      }
      const holdOk = req.min > 0 && count >= req.min;
      const effPoints = req.chain === "solana" ? 0 : req.points;
      const pointsOk = effPoints <= 0 || points >= effPoints;
      const anyReq = req.min > 0 || req.points > 0;
      const qualified = !anyReq || tierQualifies(count, req.min, effPoints, points);

      if (!qualified) {
        if (req.burn && req.min > 0 && req.chain !== "solana") {
          const burnCount = Math.max(1, Math.ceil((req.min * req.burnPct) / 100));
          if (count >= burnCount) {
            cp.pendingBurn = { wallet: wallet, count: count, points: points, tier: tier, contract: req.contract, burnCount: burnCount, burnPct: req.burnPct };
            const box = document.getElementById("cpBurnBox");
            const badge = document.getElementById("cpBurnBadge");
            const copy = document.getElementById("cpBurnCopy");
            const bbtn = document.getElementById("cpBurnBtn");
            if (box) box.hidden = false;
            if (badge) badge.textContent = "Burn to qualify · " + (tier === "gtd" ? "GTD" : "FCFS");
            if (copy) copy.innerHTML = "This wallet holds <b>" + count + "</b> eligible NFT" + (count === 1 ? "" : "s") + ". This campaign needs <b>" + req.min + "+</b> — or you can burn <b>" + burnCount + "</b> NFT" + (burnCount === 1 ? "" : "s") + " (" + req.burnPct + "%) to qualify. Burning is on-chain and permanent.";
            if (bbtn) { bbtn.disabled = false; bbtn.textContent = "Burn " + burnCount + " NFT" + (burnCount === 1 ? "" : "s") + " now"; }
            return;
          }
        }
        const box = document.getElementById("cpBlockedBox");
        const badge = document.getElementById("cpBlockedBadge");
        const copy = document.getElementById("cpBlockedCopy");
        if (box) box.hidden = false;
        if (badge) badge.textContent = "Not eligible";
        let msg = "This wallet doesn’t meet the campaign requirement yet.";
        if (req.min > 0) msg += " Holds <b>" + count + "</b> of <b>" + req.min + "</b> required NFT" + (req.min === 1 ? "" : "s") + ".";
        if (req.points > 0) msg += " Has <b>" + points + "</b> of <b>" + req.points + "</b> required staking points.";
        if (copy) copy.innerHTML = msg;
        return;
      }

      const cpPointsUsed = computePointsCost(effPoints, req.min, count, points);
      cp.verified = { wallet: wallet, count: count, points: points, pointsUsed: cpPointsUsed, tier: tier, burn: null, chain: req.chain };
      const vbox = document.getElementById("cpVerifyResult");
      if (!anyReq || tier === "spot") {
        if (vbox) vbox.hidden = true;
        const tsN = document.getElementById("cpTaskStep");
        const hsN = document.getElementById("cpHandleStep");
        if (tsN) tsN.hidden = false;
        if (hsN) hsN.hidden = false;
        cpPaintTasks();
        cpRefreshSubmit();
        return;
      }
      const cnt = document.getElementById("cpCount");
      const cntLabel = document.getElementById("cpCountLabel");
      const badge = document.getElementById("cpTierBadge");
      const addr = document.getElementById("cpVerifiedAddr");
      const copy = document.getElementById("cpVerifyCopy");
      if (vbox) vbox.hidden = false;
      if (cnt) cnt.textContent = String(count);
      if (cntLabel) cntLabel.textContent = "NFT" + (count === 1 ? "" : "s") + " held";
      if (badge) { badge.textContent = cpTierLabel(tier); badge.className = "tier-badge " + tier; }
      if (addr) addr.textContent = (req.chain === "solana" ? "Solana · " : "EVM · ") + wallet;
      if (copy) {
        let txt = tier === "spot"
          ? "Verified on-chain. Your entry for <b>" + esc(camp.name) + "</b> is recorded — the manager will pick the winners (GTD / FCFS) when the giveaway ends."
          : "Verified on-chain. You qualify for a <b>" + (tier === "gtd" ? "guaranteed (GTD)" : "first-come (FCFS)") + "</b> spot for <b>" + esc(camp.name) + "</b>.";
        if (req.points > 0) txt += " Staking points: <b>" + points + "</b>.";
        copy.innerHTML = txt;
      }
      const taskStep = document.getElementById("cpTaskStep");
      const handleStep = document.getElementById("cpHandleStep");
      if (taskStep) taskStep.hidden = false;
      if (handleStep) handleStep.hidden = false;
      cpPaintTasks();
      cpRefreshSubmit();
      if (taskStep) taskStep.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    } catch (err) {
      const box = document.getElementById("cpRpcError");
      const detail = document.getElementById("cpRpcErrorDetail");
      if (box) box.hidden = false;
      if (detail) detail.textContent = (err && err.name === "AbortError") ? "Request timed out." : ((err && err.message) || "");
    } finally {
      const _rq = cpReq();
      const _noReq = !(_rq.min > 0 || _rq.points > 0);
      if (btn) { btn.disabled = false; btn.textContent = _noReq ? "Continue" : "Verify holdings"; }
    }
  }

  async function cpBurn() {
    const v = cp.pendingBurn;
    if (!v) return;
    const eth = beliefEth();
    if (!eth) { cpMsg("cpWalletMsg", "No wallet detected. Open this page in a wallet browser or connect a wallet."); return; }
    const btn = document.getElementById("cpBurnBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Burning…"; }
    try {
      const accts = await eth.request({ method: "eth_requestAccounts" });
      const acct = accts && accts[0];
      if (!acct) throw new Error("No account returned.");
      if (String(acct).toLowerCase() !== v.wallet.toLowerCase()) throw new Error("Connected wallet doesn’t match the verified wallet.");
      const ids = await fetchOwnedTokenIds(v.wallet, v.contract);
      const burnIds = (ids || []).slice(0, v.burnCount);
      if (burnIds.length < v.burnCount) throw new Error("Not enough eligible token IDs in this wallet to burn.");
      const hashes = [];
      for (let i = 0; i < burnIds.length; i++) {
        if (btn) btn.textContent = "Burning " + (i + 1) + " of " + burnIds.length + "…";
        const data = "0x42966c68" + BigInt(burnIds[i]).toString(16).padStart(64, "0");
        const h = await sendTxLowFee(acct, v.contract, data);
        hashes.push(h);
        let done = false;
        for (let k = 0; k < 40 && !done; k++) {
          await new Promise((r) => setTimeout(r, 900));
          try {
            const rcpt = await beliefRpc("eth_getTransactionReceipt", [h], { timeout: 4000 });
            if (rcpt && rcpt.status === "0x0") throw new Error("Burn transaction reverted on-chain.");
            if (rcpt) done = true;
          } catch (e) { if (e && /reverted/.test(e.message)) throw e; }
        }
        if (!done) throw new Error("Burn transaction is taking a while to confirm — check your wallet or explorer.");
      }
      invalidateSupplyCache();
      try { delete _ownedCache[String(v.wallet || "").toLowerCase() + ":" + String(v.contract || CONFIG.contract || "").toLowerCase()]; } catch (e) {}
      try { localStorage.removeItem(BAL_CACHE_KEY); } catch (e) {}
      refreshTotalSupply(true).catch(() => {});
      if (window.__homeLiveRefresh) { try { window.__homeLiveRefresh(); } catch (e) {} }
      cp.verified = { wallet: v.wallet, count: Math.max(0, v.count - v.burnCount), points: v.points, tier: v.tier, burn: { count: v.burnCount, pct: v.burnPct, txHashes: hashes } };
      const burnBox = document.getElementById("cpBurnBox");
      if (burnBox) burnBox.hidden = true;
      const vbox = document.getElementById("cpVerifyResult");
      const cnt = document.getElementById("cpCount");
      const cntLabel = document.getElementById("cpCountLabel");
      const badge = document.getElementById("cpTierBadge");
      const addr = document.getElementById("cpVerifiedAddr");
      const copy = document.getElementById("cpVerifyCopy");
      if (vbox) vbox.hidden = false;
      if (cnt) cnt.textContent = String(cp.verified.count);
      if (cntLabel) cntLabel.textContent = "NFTs held";
      if (badge) { badge.textContent = cpTierLabel(v.tier); badge.className = "tier-badge " + v.tier; }
      if (addr) addr.textContent = v.wallet;
      if (copy) copy.innerHTML = "Burned <b>" + v.burnCount + "</b> NFT" + (v.burnCount === 1 ? "" : "s") + " on-chain (" + v.burnPct + "%). You qualify for a <b>" + (v.tier === "gtd" ? "guaranteed (GTD)" : "first-come (FCFS)") + "</b> spot for <b>" + esc(cp.camp.name) + "</b>.";
      const taskStep = document.getElementById("cpTaskStep");
      const handleStep = document.getElementById("cpHandleStep");
      if (taskStep) taskStep.hidden = false;
      if (handleStep) handleStep.hidden = false;
      cpPaintTasks();
      cpRefreshSubmit();
      if (window.BeliefPopup) BeliefPopup.show({ type: "success", title: "Burned to qualify", message: "Burned " + v.burnCount + " NFT" + (v.burnCount === 1 ? "" : "s") + ". Complete the tasks to seal your claim.", sound: "claim" });
    } catch (err) {
      cpMsg("cpWalletMsg", (err && err.message) || "Burn failed.");
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Burn didn’t go through", message: (err && err.message) || "Burn failed.", sound: "error" });
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Burn " + v.burnCount + " NFT" + (v.burnCount === 1 ? "" : "s") + " now"; }
    }
  }

  function cpTasksDone() {
    const tasks = cpTasks();
    let done = 0;
    for (let i = 0; i < tasks.length; i++) if (cp.taskState[i] && cp.taskState[i].done) done++;
    return { done: done, total: tasks.length };
  }
  function cpPaintTasks() {
    const list = document.getElementById("cpTaskList");
    if (!list) return;
    const tasks = cpTasks();
    const tasks2 = tasks.map((t, i) => ({ t: t, i: i }));
    const _cpDiscordCtx = { camp: cp.camp };
    if (!tasks.length) {
      list.innerHTML = '<p class="sub" style="padding:8px 0">No tasks for this campaign — you can submit right away.</p>';
    } else {
      // Only rebuild the inner list if needed (keep input values while typing).
      if (!list.dataset.built || list.dataset.built !== String(tasks.length)) {
        list.innerHTML = tasks2.map((x) => {
          const t = x.t, i = x.i;
          const isDiscord = t.type === "discord";
          // Discord tasks always show Join Discord (task invite or fallback) and a
          // Verify button that checks server membership + required role.
          const discordVerify = isDiscord && t.verify !== false && (BeliefDiscord.configured() || (!!(cp.camp && cp.camp.discordGuildId) && BeliefDiscord.oauthConfigured()));
          const discordInvite = isDiscord ? discordInviteForTask(t, _cpDiscordCtx) : "";
          const discordServer = isDiscord ? discordTaskServerName(t, _cpDiscordCtx) : "";
          const linkText = t.type === "follow" ? "Follow on X" : t.type === "like" ? "Like on X" : t.type === "repost" ? "Repost on X" : t.type === "comment" ? "Comment on X" : t.type === "tag" ? "Open post" : isDiscord ? "Join Discord" : t.type === "telegram" ? "Join Telegram" : "Open link";
          const simpleTask = t.type === "follow" || t.type === "like" || t.type === "repost" || t.type === "telegram" || t.type === "other";
          const autoWait = simpleTask && !!t.url;
          const linkAttr = (t.type === "comment" || t.type === "tag") ? ' data-cplinkopen="' + i + '"' : (autoWait ? ' data-cplinkdone="' + i + '"' : '');
          const link = isDiscord
            ? discordJoinLinkHtml(t, _cpDiscordCtx, "")
            : (t.url ? '<a class="chip" href="' + esc(t.url) + '" target="_blank" rel="noopener"' + linkAttr + '>' + esc(linkText) + ' <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M9 7h8v8"/></svg></a>' : "");
          const extInvite = !!discordInvite;
          const hint = isDiscord
            ? ((discordServer ? "Server: " + discordServer + ". " : "") +
                (extInvite
                  ? "Join the Discord server using the Join Discord button" + (t.role ? " and get the “" + t.role + "” role" : "") + ", then press Verify — we check that you joined" + (t.role ? " and have the role" : "") + "."
                  : "Press Verify to check your Discord membership" + (t.role ? " and the “" + t.role + "” role" : "") + ", or ask the campaign manager to add this server’s invite link."))
            : t.type === "tag"
              ? "Write a post tagging " + (t.tagCount || 1) + " friend" + ((t.tagCount || 1) === 1 ? "" : "s") + " (not yourself). Paste your post link and the tagged @handles below, then press Verify."
              : t.type === "comment"
                ? "Click “Comment on X” to open the post, write your comment from the account you are claiming with, then paste the link to your comment below and press Verify."
                : t.type === "follow" ? "Click “Follow on X” and follow — the task ticks itself 15 seconds after you open the link."
                : t.type === "like" ? "Click “Like on X” and like the post — the task ticks itself 15 seconds after you open the link."
                : t.type === "repost" ? "Click “Repost on X” and repost it — the task ticks itself 15 seconds after you open the link."
                : t.type === "telegram" ? "Click “Join Telegram” and join — the task ticks itself 15 seconds after you open the link."
                : "Open the link to complete this task — the task ticks itself 15 seconds after you open it.";
          let verifyBlock;
          if (isDiscord) {
            verifyBlock = '<div class="row" style="margin-top:10px;flex-wrap:wrap;gap:8px"><button class="btn btn-dark btn-sm" type="button" data-cpdiscord="' + i + '">Verify</button>' +
              (!discordVerify ? '<label class="chip chip-done"><input type="checkbox" data-cpcheck="' + i + '">Done</label>' : '') +
              '</div><div class="task-status" data-cpstatus="' + i + '"></div>';
          } else if (t.type === "tag") {
            verifyBlock = '<div class="mgr-tag-row">' +
              '<input class="input mono" type="url" data-cplink="' + i + '" placeholder="Your post link (https://x.com/you/status/…)" autocomplete="off" spellcheck="false">' +
              '<input class="input mono" type="text" data-cptags="' + i + '" placeholder="Tagged handles: @alice, @bob" autocomplete="off" spellcheck="false">' +
              '<button class="btn btn-dark btn-sm" type="button" data-cpverify="' + i + '">Verify</button>' +
              '</div><div class="task-status" data-cpstatus="' + i + '"></div>';
          } else if (t.type === "comment") {
            verifyBlock = '<div class="task-verify">' +
              '<input class="input mono" type="url" data-cplink="' + i + '" placeholder="Paste the link to your comment (https://x.com/…/status/…)" autocomplete="off" spellcheck="false">' +
              '<button class="btn btn-dark btn-sm" type="button" data-cpverify="' + i + '">Verify</button>' +
              '</div><div class="task-status" data-cpstatus="' + i + '"></div>';
          } else {
            verifyBlock = '<div class="row"><label class="chip chip-done"><input type="checkbox" data-cpcheck="' + i + '"' + (autoWait ? ' disabled' : '') + '>Done</label></div>' +
              '<div class="task-status" data-cpstatus="' + i + '"></div>';
          }
          return '<div class="task" data-cptask="' + i + '">' +
            '<div class="num">' + (i + 1) + '</div>' +
            '<div><h4>' + esc(t.label) + '</h4>' +
            '<div class="hint">' + esc(hint) + '</div>' +
            '<div class="row" style="margin-top:10px">' + link + '</div>' +
            verifyBlock + '</div></div>';
        }).join("");
        list.dataset.built = String(tasks.length);
        list.querySelectorAll("[data-cpcheck]").forEach((c) => c.addEventListener("change", () => {
          if (c.disabled) { cpPaintTaskClasses(); return; }
          const i = Number(c.dataset.cpcheck);
          cp.taskState[i] = c.checked ? { done: true, link: "" } : null;
          cpPaintTaskClasses();
          cpRefreshSubmit();
        }));
        list.querySelectorAll("[data-cpverify]").forEach((b) => b.addEventListener("click", () => {
          const i = Number(b.dataset.cpverify);
          if (tasks[i] && tasks[i].type === "tag") cpVerifyTag(i); else cpVerifyComment(i);
        }));
        // Comment/tag tasks: clicking the X link opens the post, then the comment
        // link box below is focused so they can paste it straight away.
        list.querySelectorAll("[data-cplinkopen]").forEach((a) => a.addEventListener("click", () => {
          const i = Number(a.dataset.cplinkopen);
          setTimeout(() => {
            const inp = list.querySelector('[data-cplink="' + i + '"]');
            if (inp) { try { inp.focus({ preventScroll: false }); } catch (e) { inp.focus(); } }
            const st = list.querySelector('[data-cpstatus="' + i + '"]');
            if (st && !st.textContent) { st.className = "task-status"; st.textContent = "Opened on X — comment there, then paste the link to your comment here."; }
          }, 350);
        }));
        // Simple tasks (follow / like / repost / telegram / other): clicking the task
        // link starts a 15-second countdown; the task ticks itself when it ends.
        list.querySelectorAll("[data-cplinkdone]").forEach((a) => a.addEventListener("click", () => {
          const i = Number(a.dataset.cplinkdone);
          const t = tasks[i];
          if (!t) return;
          // Already completed: opening the link again changes nothing.
          if (cp.taskState[i] && cp.taskState[i].done) return;
          const rec = taskPendingSet("c:" + cp.slug, i, t.url || "");
          const left = TASK_WAIT_MS - (Date.now() - (rec.at || Date.now()));
          const st = list.querySelector('[data-cpstatus="' + i + '"]');
          if (st) { st.className = "task-status"; st.textContent = "Link opened — verifying in " + Math.max(1, Math.ceil(left / 1000)) + "s…"; }
          cpPaintTaskClasses();
          cpRefreshSubmit();
          taskCountdownRun();
        }));
        list.querySelectorAll("[data-cpdiscord]").forEach((b) => b.addEventListener("click", async () => {
          const i = Number(b.dataset.cpdiscord);
          const t = tasks[i];
          const status = list.querySelector('[data-cpstatus="' + i + '"]');
          const oldTxt = b.textContent;
          b.disabled = true; b.textContent = "Connecting…";
          if (status) { status.className = "task-status"; status.textContent = "Opening Discord…"; }
          const taskInvite = discordInviteForTask(t, _cpDiscordCtx);
          cp.dcmsg = "";
          DCPending.save({ slug: cp.slug, idx: i, taskId: (t && t.id) || String(i), role: (t && t.role) || "" });
          DCResume.save(cp.slug, {
            verified: cp.verified,
            taskState: cp.taskState,
            wallet: ((document.getElementById("cpWallet") || {}).value || ""),
            handle: ((document.getElementById("cpHandleInput") || {}).value || "")
          });
          const res = await BeliefDiscord.connect((t && t.role) || "", (m) => {
            if (status) { status.className = "task-status"; status.textContent = m; }
          }, taskInvite || (t && (t.guildId || (cp.camp && cp.camp.discordGuildId))) || "");
          b.disabled = false; b.textContent = oldTxt;
          if (!res.ok) {
            if (res.blocked && res.url) {
              // Mobile / popup blocked: continue in this tab; the return handler brings us back here.
              if (status) { status.className = "task-status"; status.textContent = "Opening Discord…"; }
              location.href = res.url;
              return;
            }
            cp.taskState[i] = null;
            if (status) { status.className = "task-status err"; status.textContent = res.error || "Discord connection failed."; }
          } else if (!res.memberOk) {
            cp.taskState[i] = null;
            if (status) { status.className = "task-status err"; status.textContent = "Connected as @" + res.username + " — you haven’t joined the required Discord server yet."; }
          } else if (!res.roleOk) {
            cp.taskState[i] = null;
            if (status) { status.className = "task-status err"; status.textContent = "Connected as @" + res.username + " — joined the server, but the required role is missing" + (t && t.role ? " (“" + t.role + "”)" : "") + "."; }
          } else {
            cp.taskState[i] = { done: true, link: (t && t.url) || "", discordState: res.state, discordUsername: res.username, discordId: res.discordId, discordRoleOk: "true", role: (t && t.role) || "" };
            dcVerifiedSave(cp.slug, (t && t.id) || String(i), { discordState: res.state, discordUsername: res.username, discordId: res.discordId, role: (t && t.role) || "" });
            DCPending.clear();
            if (status) { status.className = "task-status ok"; status.textContent = "✓ Connected as @" + res.username + " — " + (t && t.role ? "role verified" : "server membership verified") + "."; }
          }
          cpPaintTaskClasses();
          cpRefreshSubmit();
        }));
      }
    }
    // Restore simple tasks completed earlier (survives a page refresh).
    tasks.forEach((t, i) => {
      const simple = t.type === "follow" || t.type === "like" || t.type === "repost" || t.type === "telegram" || t.type === "other";
      if (!simple || !t.url) return;
      if (cp.taskState[i] && cp.taskState[i].done) return;
      const d = taskDoneGet("c:" + cp.slug, t.id || String(i));
      if (!d) return;
      cp.taskState[i] = { done: true, link: d.url || t.url || "" };
      const st = list.querySelector('[data-cpstatus="' + i + '"]');
      if (st) { st.className = "task-status ok"; st.textContent = "✓ Task completed."; }
    });
    taskScopeRegister("c:" + cp.slug, {
      onTick: (i, rec, left) => {
        if (cp.taskState[i] && cp.taskState[i].done) return;
        const st = list.querySelector('[data-cpstatus="' + i + '"]');
        if (st) { st.className = "task-status"; st.textContent = "Link opened — verifying in " + Math.ceil(left / 1000) + "s…"; }
      },
      onDone: (i, rec) => {
        const t = cpTasks()[i];
        if (!t) return;
        cp.taskState[i] = { done: true, link: rec.url || t.url || "" };
        taskDoneSet("c:" + cp.slug, t.id || String(i), rec.url || t.url || "");
        const st = list.querySelector('[data-cpstatus="' + i + '"]');
        if (st) { st.className = "task-status ok"; st.textContent = "✓ Task completed."; }
        cpPaintTaskClasses();
        cpRefreshSubmit();
      }
    });
    // Restore Discord tasks verified earlier (e.g. after returning from Discord in another tab).
    let _needRebuild = false;
    tasks.forEach((t, i) => {
      if (t.type !== "discord") return;
      const cur = cp.taskState[i];
      if (cur && cur.done && !cur.discordState) return;
      const v = (cur && cur.discordState) ? cur : dcVerifiedGet(cp.slug, t.id || String(i));
      if (v && v.discordState) {
        const uname = v.discordUsername || (cur && cur.discordUsername) || "";
        if (!cur || !cur.done) cp.taskState[i] = { done: true, link: t.url || "", discordState: v.discordState, discordUsername: uname, discordId: v.discordId || "", discordRoleOk: "true", role: v.role || t.role || "" };
        const st = list.querySelector('[data-cpstatus="' + i + '"]');
        if (st) { st.className = "task-status ok"; st.textContent = "✓ Connected as @" + (uname || "you") + " — " + (t.role ? "role verified" : "server membership verified") + "."; }
        else { _needRebuild = true; }
      }
    });
    const _dcmsg = (function () {
      const m = /[#?&]dcmsg=([^&]+)/.exec((location.hash || "") + (location.search || ""));
      if (m) {
        try { cp.dcmsg = decodeURIComponent(m[1]); } catch (e) { cp.dcmsg = m[1]; }
        try { history.replaceState(null, "", "/c/" + encodeURIComponent(cp.slug)); } catch (e) {}
      }
      return cp.dcmsg || "";
    })();
    if (_dcmsg && list) {
      list.querySelectorAll("[data-dcmsg]").forEach((el) => { try { el.remove(); } catch (e) {} });
      const st0 = document.createElement("div");
      st0.setAttribute("data-dcmsg", "1");
      st0.className = "task-status err"; st0.style.marginTop = "8px"; st0.textContent = _dcmsg;
      list.appendChild(st0);
    }
    cpPaintTaskClasses();
    const note = document.getElementById("cpTaskNote");
    if (note) note.innerHTML = "<span>Complete every task before sealing your claim. Tagged handles can only be used once per campaign.</span>";
    const prog = document.getElementById("cpTaskProgress");
    if (prog) { const d = cpTasksDone(); prog.textContent = d.done + " of " + d.total + " tasks done"; }
    if (_needRebuild && !cp._rebuilding) {
      cp._rebuilding = true;
      delete list.dataset.built;
      try { cpPaintTasks(); } finally { cp._rebuilding = false; }
      return;
    }
  }
  function cpPaintTaskClasses() {
    const list = document.getElementById("cpTaskList");
    if (!list) return;
    list.querySelectorAll("[data-cptask]").forEach((el) => {
      const i = Number(el.dataset.cptask);
      el.classList.toggle("done", !!(cp.taskState[i] && cp.taskState[i].done));
    });
    list.querySelectorAll("[data-cpcheck]").forEach((c) => {
      const i = Number(c.dataset.cpcheck);
      c.checked = !!(cp.taskState[i] && cp.taskState[i].done);
    });
    const prog = document.getElementById("cpTaskProgress");
    if (prog) { const d = cpTasksDone(); prog.textContent = d.done + " of " + d.total + " tasks done"; }
  }
  function cpOwnHandle() {
    const el = document.getElementById("cpHandleInput");
    const raw = el ? el.value.trim() : "";
    if (!/^@?[A-Za-z0-9_]{1,15}$/.test(raw)) return null;
    return { raw: raw, bare: raw.replace(/^@+/, "").toLowerCase() };
  }
  function cpVerifyTag(i) {
    const tasks = cpTasks();
    const t = tasks[i];
    const list = document.getElementById("cpTaskList");
    const linkEl = list.querySelector('[data-cplink="' + i + '"]');
    const tagsEl = list.querySelector('[data-cptags="' + i + '"]');
    const status = list.querySelector('[data-cpstatus="' + i + '"]');
    const own = cpOwnHandle();
    if (!own) {
      status.className = "task-status err";
      status.textContent = "Enter your X handle in Step 03 first, then verify your tasks.";
      const hi = document.getElementById("cpHandleInput");
      if (hi) { hi.classList.add("bad"); hi.focus(); }
      return;
    }
    const parsed = parseXPost(linkEl ? linkEl.value : "");
    if (!parsed || !parsed.statusId) {
      cp.taskState[i] = null;
      status.className = "task-status err";
      status.textContent = "Paste a link to your post (https://x.com/" + own.bare + "/status/…).";
      cpPaintTaskClasses(); cpRefreshSubmit(); return;
    }
    if (parsed.handle !== own.bare) {
      cp.taskState[i] = null;
      status.className = "task-status err";
      status.textContent = "That post is from @" + parsed.handle + ", but your handle is @" + own.bare + ". Use your own post link.";
      cpPaintTaskClasses(); cpRefreshSubmit(); return;
    }
    const rawTags = (tagsEl ? tagsEl.value : "") || "";
    const parts = rawTags.split(/[\s,;]+/).map((s) => s.trim().replace(/^@+/, "").toLowerCase()).filter(Boolean);
    const seen = {}; const uniq = []; let bad = "";
    for (let k = 0; k < parts.length; k++) {
      const h = parts[k];
      if (!/^[a-z0-9_]{1,15}$/.test(h)) { bad = h; break; }
      if (!seen[h]) { seen[h] = true; uniq.push(h); }
    }
    if (bad) {
      cp.taskState[i] = null;
      status.className = "task-status err";
      status.textContent = "@" + bad + " is not a valid X handle (letters, numbers, underscore; max 15).";
      cpPaintTaskClasses(); cpRefreshSubmit(); return;
    }
    if (uniq.indexOf(own.bare) >= 0) {
      cp.taskState[i] = null;
      status.className = "task-status err";
      status.textContent = "You can’t tag yourself (@" + own.bare + ").";
      cpPaintTaskClasses(); cpRefreshSubmit(); return;
    }
    const need = Math.max(1, Number(t.tagCount) || 1);
    if (uniq.length < need) {
      cp.taskState[i] = null;
      status.className = "task-status err";
      status.textContent = "Tag at least " + need + " different X handles — you listed " + uniq.length + ".";
      cpPaintTaskClasses(); cpRefreshSubmit(); return;
    }
    cp.taskState[i] = { done: true, link: linkEl.value.trim(), taggedHandles: uniq, tweetLinks: [linkEl.value.trim()] };
    status.className = "task-status ok";
    status.textContent = "✓ Verified — tags " + uniq.slice(0, need).map((h) => "@" + h).join(", ") + ".";
    cpPaintTaskClasses(); cpRefreshSubmit();
  }
  async function cpVerifyComment(i) {
    const tasks = cpTasks();
    const t = tasks[i];
    const list = document.getElementById("cpTaskList");
    const linkEl = list.querySelector('[data-cplink="' + i + '"]');
    const status = list.querySelector('[data-cpstatus="' + i + '"]');
    const btn = list.querySelector('[data-cpverify="' + i + '"]');
    const own = cpOwnHandle();
    if (!own) {
      status.className = "task-status err";
      status.textContent = "Enter your X handle in Step 03 first, then verify your tasks.";
      const hi = document.getElementById("cpHandleInput");
      if (hi) { hi.classList.add("bad"); hi.focus(); }
      return;
    }
    const rawLink = linkEl ? linkEl.value.trim() : "";
    const scopeKey = "campaign:" + (cp.slug || "");
    const taskKey = commentTaskKey(scopeKey, t, i);
    if (btn) btn.disabled = true;
    status.className = "task-status";
    status.textContent = "Checking comment link…";
    const otherTasks = tasks.filter((_, j) => j !== i);
    const otherLinks = tasks.map((tt, j) => (j !== i && tt.type === "comment" && cp.taskState[j] && cp.taskState[j].link) ? cp.taskState[j].link : "").filter(Boolean);
    const res = await verifyCommentLinkForTask({
      raw: rawLink,
      task: t,
      taskKey: taskKey,
      userHandle: own.raw,
      wallet: (cp.verified && cp.verified.wallet) || "",
      otherTasks: otherTasks,
      otherLinks: otherLinks
    });
    if (btn) btn.disabled = false;
    if (!res.ok) {
      cp.taskState[i] = null;
      status.className = "task-status err";
      status.textContent = res.error;
      cpPaintTaskClasses(); cpRefreshSubmit(); return;
    }
    cp.taskState[i] = { done: true, link: rawLink, tweetLinks: [rawLink], commentStatusId: res.statusId, taskKey: taskKey };
    _commentUseRecordLocal(res.statusId, taskKey, rawLink, (cp.verified && cp.verified.wallet) || "");
    recordCommentUseRemote((cp.verified && cp.verified.wallet) || "", taskKey, t.id || String(i), res.statusId, res.targetStatusId, rawLink, own.raw, scopeKey);
    status.className = "task-status ok";
    status.textContent = "✓ Verified — comment link accepted for @" + res.handle + ".";
    cpPaintTaskClasses(); cpRefreshSubmit();
  }
  function cpRefreshSubmit() {
    const btn = document.getElementById("cpSubmitBtn");
    if (!btn) return;
    const d = cpTasksDone();
    const own = cpOwnHandle();
    const ok = !!cp.verified && d.done === d.total && !!own && !cp.submitting;
    btn.disabled = !ok;
    btn.textContent = cp.submitting ? "Sealing…" : "Seal my claim";
  }

  async function cpSubmit() {
  if (window.BeliefGate && !window.BeliefGate.passed()) { window.BeliefGate.require(function () { cpSubmit(); }); return; }
    if (!cp.verified || cp.submitting) return;
    const tasks = cpTasks();
    const d = cpTasksDone();
    if (d.done !== d.total) { cpMsg("cpFormMsg", "Complete and verify every task first."); return; }
    const own = cpOwnHandle();
    const handleEl = document.getElementById("cpHandleInput");
    if (!own) {
      if (handleEl) handleEl.classList.add("bad");
      cpMsg("cpHandleMsg", "Enter a valid X handle, e.g. @yourname");
      return;
    }
    if (handleEl) handleEl.classList.remove("bad");
    cpMsg("cpHandleMsg", "");
    cpMsg("cpFormMsg", "");
    // Enforce one comment per task: verify each comment link targets its own
    // post and has not been used for another task (local + backend).
    const _commentCheck = await validateTaskCommentLinksForSubmit(tasks, cp.taskState, own.raw, cp.verified.wallet, "campaign:" + cp.camp.slug);
    if (!_commentCheck.ok) {
      if (_commentCheck.index != null) {
        cp.taskState[_commentCheck.index] = null;
        const stBad = document.querySelector('#cpTaskList [data-cpstatus="' + _commentCheck.index + '"]');
        if (stBad) { stBad.className = "task-status err"; stBad.textContent = _commentCheck.error; }
      }
      cpMsg("cpFormMsg", _commentCheck.error);
      cpPaintTasks(); cpRefreshSubmit();
      return;
    }
    const _dlc = DeviceLock.check("c:" + cp.camp.slug, cp.verified.wallet);
    if (_dlc) {
      cpMsg("cpFormMsg", _dlc);
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Already submitted", message: _dlc, sound: "error" });
      return;
    }
    cp.submitting = true;
    cpRefreshSubmit();
    const payloadTasks = [];
    const allTagged = [];
    const allLinks = [];
    let discordState = "", discordUsername = "", discordId = "", discordRoleOk = "";
    tasks.forEach((t, i) => {
      const st = cp.taskState[i] || {};
      const item = { id: t.id, type: t.type, done: true, link: st.link || "" };
      if (t.type === "discord" && st.discordState) {
        item.discordState = st.discordState;
        item.discordUsername = st.discordUsername || "";
        discordState = st.discordState;
        discordUsername = st.discordUsername || "";
        discordId = st.discordId || "";
        discordRoleOk = st.discordRoleOk || "true";
      }
      if (t.type === "tag") {
        const tags = st.taggedHandles || [];
        item.taggedHandles = tags.join(",");
        item.tweetLinks = st.tweetLinks || (st.link ? [st.link] : []);
        tags.forEach((h) => allTagged.push(h));
        if (st.link) allLinks.push(st.link);
      } else if (t.type === "comment" && st.link) {
        allLinks.push(st.link);
      }
      payloadTasks.push(item);
    });
    const payload = {
      action: "submitCampaignClaim",
      campaignSlug: cp.camp.slug,
      wallet: cp.verified.wallet,
      chain: cp.verified.chain || "evm",
      xHandle: normHandle(own.raw),
      tier: cp.verified.tier,
      points: cp.verified.points || 0,
      pointsUsed: cp.verified.pointsUsed || 0,
      pointsSpent: cp.verified.pointsUsed || 0,
      tasksJson: JSON.stringify(payloadTasks),
      taggedHandles: allTagged.join(","),
      tweetLinks: allLinks.join(" "),
      discordState: discordState,
      discordUsername: discordUsername,
      discordId: discordId,
      discordRoleOk: discordRoleOk,
      ua: navigator.userAgent
    };
    try {
      const r = await jsonp(payload);
      if (!r || !r.ok) throw new Error((r && r.error) || "The claim server refused the claim.");
      const claim = r.claim || {};
      const taskStep = document.getElementById("cpTaskStep");
      const handleStep = document.getElementById("cpHandleStep");
      const verifyBox = document.getElementById("cpVerifyResult");
      const success = document.getElementById("cpSuccessBox");
      if (taskStep) taskStep.hidden = true;
      if (handleStep) handleStep.hidden = true;
      if (verifyBox) verifyBox.hidden = true;
      if (success) success.hidden = false;
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setTxt("cpRcCampaign", cp.camp.name);
      setTxt("cpRcWallet", shortAddr(cp.verified.wallet));
      setTxt("cpRcTier", cp.verified.tier === "spot" ? "Raffle entry — winners picked by manager" : cpTierLabel(cp.verified.tier));
      setTxt("cpRcHandle", normHandle(own.raw));
      setTxt("cpRcStatus", "Pending approval");
      if (cp.verified.pointsUsed > 0) {
        await commitPointsSpend(cp.verified.wallet, { id: (claim && (claim.id || claim.claimId)) || ("camp-" + Date.now()), points: cp.verified.pointsUsed, project: "campaign", campaign: cp.camp.slug });
      }
      try { DCResume.clear(cp.slug); } catch (e) {}
      DeviceLock.set("c:" + cp.camp.slug, cp.verified.wallet);
      cpResetAfterSubmit();
      if (window.BeliefPopup) BeliefPopup.show({ type: "success", title: "Submitted!", message: "Your claim for " + cp.camp.name + " is pending approval by the campaign manager.", sound: "claim" });
      if (window.BeliefSound) BeliefSound.play("claim");
      if (success) success.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      // Refresh counts in the background without wiping the success panel.
      try {
        const fresh = await jsonp({ action: "getCampaign", slug: cp.camp.slug });
        if (fresh && fresh.ok && fresh.campaign) {
          cp.camp = fresh.campaign;
          const chips = document.getElementById("cpChips");
          const c = cp.camp;
          const live = String(c.status || "").toLowerCase() === "live" && !cpEnded(c);
          const gtdLeft = Number(c.gtdCount) > 0 ? Math.max(0, Number(c.gtdCount) - (Number(c.gtdUsed) || 0)) : null;
          const fcfsLeft = Number(c.fcfsCount) > 0 ? Math.max(0, Number(c.fcfsCount) - (Number(c.fcfsUsed) || 0)) : null;
          if (chips) {
            chips.innerHTML =
              '<span class="chip-tag ' + (live ? "ok" : "") + '"><i></i>' + (live ? "Live" : (cpEnded(c) ? "Ended" : statusLabel(c.status))) + '</span>' +
              (gtdLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("GTD", c.gtdCount, 0) + '</span>' : "") +
              (fcfsLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("FCFS", c.fcfsCount, 0) + '</span>' : "") +
              '<span class="chip-tag"><i></i>' + joinedLabel(c.totalClaims) + '</span>' +
              '<span class="chip-tag"><i></i>Chain ID 4,663</span>';
            if (c.xUrl) chips.innerHTML += '<a class="chip" href="' + esc(c.xUrl) + '" target="_blank" rel="noopener">Campaign on X ↗</a>';
          }
        }
      } catch (e) {}
    } catch (err) {
      cpMsg("cpFormMsg", (err && err.message) || "Something went wrong — please try again.");
      if (window.BeliefPopup) BeliefPopup.show({ type: "error", title: "Claim didn’t go through", message: (err && err.message) || "Claim failed.", sound: "error" });
    } finally {
      cp.submitting = false;
      cpRefreshSubmit();
    }
  }

  /* After a claim is submitted: clear the wallet, handle, ticked tasks and
     saved progress so the next wallet starts from scratch. */
  function cpResetAfterSubmit() {
    const scope = cp.slug || "";
    try {
      const all = _taskDoneAll();
      Object.keys(all).forEach((k) => { if (k.indexOf("c:" + scope + ":") === 0) delete all[k]; });
      _taskDoneSave(all);
    } catch (e) {}
    try {
      const all = _taskPendingAll();
      Object.keys(all).forEach((k) => { if (k.indexOf("c:" + scope + ":") === 0) delete all[k]; });
      _taskPendingSave(all);
    } catch (e) {}
    try { localStorage.removeItem("belief_dc_verified_" + String(scope).toLowerCase()); } catch (e) {}
    try { DCResume.clear(scope); } catch (e) {}
    cp.verified = null;
    cp.taskState = {};
    cp.pendingBurn = null;
    const w = document.getElementById("cpWallet"); if (w) w.value = "";
    const h = document.getElementById("cpHandleInput"); if (h) h.value = "";
    const ts = document.getElementById("cpTaskStep"); if (ts) ts.hidden = true;
    const hs = document.getElementById("cpHandleStep"); if (hs) hs.hidden = true;
    const vr = document.getElementById("cpVerifyResult"); if (vr) vr.hidden = true;
    const sw = document.getElementById("cpStepWallet"); if (sw) sw.hidden = false;
    try { cpPaintTasks(); cpRefreshSubmit(); } catch (e) {}
  }

  async function cpCheckStatus() {
    const walletEl = document.getElementById("cpStatusWallet");
    const wallet = (walletEl ? walletEl.value : "").trim();
    cpMsg("cpStatusMsg", "");
    if (!EVM.test(wallet)) { cpMsg("cpStatusMsg", "Enter a valid wallet address."); return; }
    const campName = (cp.camp && cp.camp.name) || "this campaign";
    const show = (type, title, message) => {
      if (window.BeliefPopup) BeliefPopup.show({ type: type, title: title, message: message, sound: type === "win" || type === "success" ? "claim" : "error" });
      else window.alert(title + "\n\n" + message);
    };
    if (wallet.toLowerCase() === ownerWallet()) {
      show("win", "You won a GTD!", "Your claim for " + campName + " was approved for a GTD spot.");
      return;
    }
    const btn = document.getElementById("cpStatusBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Checking…"; }
    try {
      const r = await jsonp({ action: "checkCampaignClaim", slug: cp.camp.slug, wallet: wallet });
      if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t check status.");
      if (r.registered) {
        const st = String(r.status || "pending").toLowerCase();
        const tier = String(r.tier || "").toUpperCase() || "spot";
        if (st === "approved") {
          if (tier === "GTD") show("win", "You won a GTD!", "Your claim for " + campName + " was approved for a GTD spot.");
          else show("win", "You won an FCFS spot!", "Your claim for " + campName + " was approved for an FCFS spot.");
        } else if (st === "pending") {
          show("success", "Still pending", "Your claim for " + campName + " is pending approval.");
        } else {
          show("error", "Not approved", "Your claim for " + campName + " was not approved.");
        }
      } else {
        show("error", "Not on the list", "No claim found for " + campName + " with this wallet.");
      }
    } catch (e) {
      cpMsg("cpStatusMsg", (e && e.message) || "Couldn’t check status.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Check"; }
    }
  }

  /* ---------------- public campaigns list (#campaigns + home) ---------------- */
  function campEnded(c) {
    if (!c) return true;
    if (String(c.status || "").toLowerCase() === "ended") return true;
    if (c.endAt) { const t = new Date(c.endAt).getTime(); if (isFinite(t) && Date.now() >= t) return true; }
    return false;
  }
  function campaignCardHtml(c) {
    const st = String(c.status || "").toLowerCase();
    const ended = campEnded(c) || st === "ended";
    const soon = st === "soon" && !ended;
    const live = st === "live" && !ended;
    const gtdLeft = Number(c.gtdCount) > 0 ? Math.max(0, Number(c.gtdCount) - (Number(c.gtdUsed) || 0)) : null;
    const fcfsLeft = Number(c.fcfsCount) > 0 ? Math.max(0, Number(c.fcfsCount) - (Number(c.fcfsUsed) || 0)) : null;
    const initial = String(c.name || "?").trim().charAt(0).toUpperCase() || "?";
    const logo = c.logo
      ? '<img class="camp-card-logo" src="' + esc(c.logo) + '" alt="" loading="lazy">'
      : '<div class="camp-card-logo mono" aria-hidden="true">' + esc(initial) + '</div>';
    const mgr = (c.managerName || c.managerXHandle) ? ('<div class="camp-mgr">By ' + esc(c.managerName || "Manager") + (c.managerXHandle ? ' · ' + esc(c.managerXHandle) : '') + '</div>') : '';
    let endTxt = "";
    if (c.endAt) {
      const d = new Date(c.endAt);
      if (!isNaN(d)) endTxt = "Ends " + d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    }
    return '<div class="camp-card' + (ended ? " ended" : soon ? " soon" : "") + '">' +
      '<div class="camp-card-top">' + logo + '<div style="min-width:0"><h3>' + esc(c.name) + '</h3>' + mgr + '</div></div>' +
      (c.description ? '<p class="camp-desc">' + esc(c.description) + '</p>' : '') +
      '<div class="camp-meta">' +
        '<span class="chip-tag ' + (live ? "ok" : soon ? "soon" : "") + '"><i></i>' + (live ? "Live" : ended ? "Ended" : soon ? "Coming soon" : statusLabel(c.status)) + '</span>' +
        (gtdLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("GTD", c.gtdCount, 0) + '</span>' : "") +
        (fcfsLeft !== null ? '<span class="chip-tag"><i></i>' + spotLeftLabel("FCFS", c.fcfsCount, 0) + '</span>' : "") +
        '<span class="chip-tag"><i></i>' + joinedLabel(c.totalClaims) + '</span>' +
        (endTxt ? '<span class="chip-tag"><i></i>' + esc(endTxt) + '</span>' : "") +
      '</div>' +
      '<div class="camp-foot">' +
        '<a class="btn ' + (live ? "btn-dark" : "btn-ghost") + '" href="/c/' + esc(c.slug) + '">' + (live ? "Join campaign →" : soon ? "View campaign →" : "View campaign →") + '</a>' +
        (c.xUrl ? '<span class="camp-x"><a href="' + esc(c.xUrl) + '" target="_blank" rel="noopener">On X ↗</a></span>' : '') +
      '</div>' +
    '</div>';
  }
  let _campTab = "all";
  let _campAll = [];
  function campTabCounts(all) {
    const live = all.filter((c) => String(c.status || "").toLowerCase() === "live" && !campEnded(c));
    const soon = all.filter((c) => String(c.status || "").toLowerCase() === "soon" && !campEnded(c));
    const ended = all.filter((c) => campEnded(c) || String(c.status || "").toLowerCase() === "ended");
    return { live, soon, ended };
  }
  function paintCampaignTabs() {
    const tabs = document.getElementById("campTabs");
    if (!tabs) return;
    const g = campTabCounts(_campAll);
    const counts = { all: _campAll.length, live: g.live.length, soon: g.soon.length, ended: g.ended.length };
    const defs = [["all", "All"], ["live", "Live"], ["soon", "Coming soon"], ["ended", "Ended"]];
    const html = defs.map((d) =>
      '<button class="camp-tab' + (_campTab === d[0] ? " on" : "") + '" type="button" data-camp-tab="' + d[0] + '">' +
      esc(d[1]) + ' <span class="camp-tab-n">' + counts[d[0]] + '</span></button>').join("");
    if (tabs.dataset.sig === html) return;
    tabs.dataset.sig = html;
    tabs.innerHTML = html;
    tabs.querySelectorAll("[data-camp-tab]").forEach((b) => b.addEventListener("click", () => {
      _campTab = b.dataset.campTab;
      paintCampaignTabs();
      paintCampaignsList();
    }));
  }
  function paintCampaignsList() {
    const wrap = document.getElementById("campaignsList");
    if (!wrap) return;
    const g = campTabCounts(_campAll);
    let list = _campTab === "live" ? g.live : _campTab === "soon" ? g.soon : _campTab === "ended" ? g.ended : _campAll;
    if (!list.length) {
      const msg = _campTab === "live" ? "No live campaigns right now — check back soon."
        : _campTab === "soon" ? "No upcoming campaigns yet."
        : _campTab === "ended" ? "No ended campaigns yet."
        : "No campaigns right now — check back soon.";
      wrap.innerHTML = '<div class="camp-sec-empty">' + esc(msg) + '</div>';
      return;
    }
    const html = '<div class="camp-grid">' + list.map(campaignCardHtml).join("") + '</div>';
    if (wrap.dataset.sig === html) return;
    wrap.dataset.sig = html;
    wrap.innerHTML = html;
  }
  const CAMP_PUBLIC_CACHE = "belief_camp_public_v1";
  function campPublicFilter(list) {
    return (list || []).filter((c) => {
      const st = String(c.status || "").toLowerCase();
      return st === "live" || st === "soon" || st === "ended";
    });
  }
  function campPublicCacheRead() {
    try {
      const raw = localStorage.getItem(CAMP_PUBLIC_CACHE);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || !Array.isArray(o.list)) return null;
      if (Date.now() - (o.at || 0) > 5 * 60 * 1000) return null;
      return o.list;
    } catch (e) { return null; }
  }
  function campPublicCacheWrite(list) {
    try { localStorage.setItem(CAMP_PUBLIC_CACHE, JSON.stringify({ at: Date.now(), list: list })); } catch (e) {}
    // Also keep each campaign on its own so opening a campaign card is instant.
    try { (list || []).forEach(function (c) { if (c && c.slug) campOneCacheWrite(c.slug, c); }); } catch (e2) {}
  }
  function campOneCacheRead(slug) {
    try {
      const raw = localStorage.getItem("belief_camp_one_" + String(slug || "").toLowerCase());
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || !o.c || Date.now() - (o.at || 0) > 10 * 60 * 1000) return null;
      return o.c;
    } catch (e) { return null; }
  }
  function campOneCacheWrite(slug, camp) {
    if (!slug || !camp) return;
    try { localStorage.setItem("belief_camp_one_" + String(slug).toLowerCase(), JSON.stringify({ at: Date.now(), c: camp })); } catch (e) {}
  }
  function campStoredList() {
    const stored = beliefReadStored("listPublicCampaigns");
    if (stored && stored.ok && Array.isArray(stored.campaigns)) return stored.campaigns;
    return null;
  }
  async function loadPublicCampaigns(containerId, emptyHtml, opts) {
    const wrap = document.getElementById(containerId);
    if (!wrap) return;
    // Show the tabs and the last known list immediately (no waiting on the network).
    const cached = campPublicCacheRead() || campStoredList();
    if (cached) {
      _campAll = campPublicFilter(cached);
      paintCampaignTabs();
      paintCampaignsList();
    } else {
      if (typeof paintCampaignTabs === "function") paintCampaignTabs();
      if (!wrap.querySelector(".camp-card")) wrap.innerHTML = '<span class="token-empty">Loading campaigns…</span>';
    }
    let r;
    try { r = await beliefPublicRead("listPublicCampaigns", {}, { force: !!(opts && opts.force) }); }
    catch (e) {
      if (!cached) wrap.innerHTML = '<span class="token-empty">Couldn’t reach the campaign server. Check your connection and try again.</span>';
      return;
    }
    if (!r || !r.ok) {
      if (!cached) wrap.innerHTML = '<span class="token-empty">Couldn’t load campaigns right now. Please try again later.</span>';
      return;
    }
    _campAll = campPublicFilter(r.campaigns || []);
    campPublicCacheWrite(r.campaigns || []);
    paintCampaignTabs();
    if (!_campAll.length) { wrap.innerHTML = emptyHtml || '<span class="token-empty">No campaigns right now — check back soon.</span>'; return; }
    paintCampaignsList();
  }
  let _homeCampsAll = [];
  function paintHomeCampaigns() {
    const wrap = document.getElementById("homeCampaigns");
    if (!wrap) return;
    // Homepage shows LIVE campaigns only — an ended campaign disappears the
    // moment its end time passes (or its status becomes ended).
    const liveList = _homeCampsAll.filter((c) => String(c.status || "").toLowerCase() === "live" && !campEnded(c));
    const soonList = _homeCampsAll.filter((c) => String(c.status || "").toLowerCase() === "soon" && !campEnded(c));
    const list = liveList.concat(soonList).slice(0, 3);
    if (!list.length) { wrap.innerHTML = '<span class="token-empty">No live campaigns right now — <a href="#manager" style="text-decoration:underline">start one</a>.</span>'; return; }
    const html = '<div class="camp-grid">' + list.map(campaignCardHtml).join("") + '</div>';
    if (wrap.dataset.sig === html) return;
    wrap.dataset.sig = html;
    wrap.innerHTML = html;
  }
  function homeCampPaintFrom(list) {
    _homeCampsAll = (list || []).filter((c) => { const st = String(c.status || "").toLowerCase(); return st === "live" || st === "soon" || st === "ended"; });
    paintHomeCampaigns();
  }
  async function loadHomeCampaigns(opts) {
    const wrap = document.getElementById("homeCampaigns");
    if (!wrap) return;
    if (!_homeCampsAll.length) {
      const cached = campPublicCacheRead() || campStoredList();
      if (cached) homeCampPaintFrom(cached);
    } else paintHomeCampaigns();
    try {
      const r = await beliefPublicRead("listPublicCampaigns", {}, { force: !!(opts && opts.force) });
      if (!r || !r.ok) { if (!_homeCampsAll.length) wrap.innerHTML = '<span class="token-empty">No live campaigns right now.</span>'; return; }
      homeCampPaintFrom(r.campaigns || []);
      campPublicCacheWrite(r.campaigns || []);
    } catch (e) { if (!_homeCampsAll.length) wrap.innerHTML = '<span class="token-empty">No live campaigns right now.</span>'; }
  }
  // Re-check the homepage list every 15s and when the tab is shown, so a campaign
  // drops off as soon as its end time passes while the page is open.
  setInterval(() => { if (currentRoute === "home" && _homeCampsAll.length) paintHomeCampaigns(); }, 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && currentRoute === "home" && _homeCampsAll.length) paintHomeCampaigns(); });
  window.__homeCampaignsRefresh = function () { return loadHomeCampaigns(); };
  window.__campaignsOnShow = function () {
    return loadPublicCampaigns("campaignsList");
  };
  // Only fetch campaigns at boot when the home page is actually showing.
  if (currentRoute === "home") loadHomeCampaigns();

  /* ---------------- wiring ---------------- */
  const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
  bind("mgrGoForgot", () => { mgrMsg("mgrLoginMsg", ""); showAuthPane("forgot"); });
  bind("mgrGoSignup", () => { mgrMsg("mgrLoginMsg", ""); mgrMsg("mgrSuMsg", ""); showAuthPane("signup"); });
  bind("mgrGoLogin", () => { mgrMsg("mgrSuMsg", ""); showAuthPane("login"); });
  bind("mgrFgBack", () => { mgrMsg("mgrFgMsg", ""); showAuthPane("login"); });
  bind("mgrLoginBtn", doLogin);
  bind("mgrSuBtn", doSignup);
  bind("mgrFgBtn", doForgot);
  bind("mgrRsBtn", doReset);
  bind("mgrLogoutBtn", async () => {
    try { await mgrApi({ action: "managerLogout" }); } catch (e) {}
    setMgrToken("");
    mgrState.manager = null;
    mgrState.campaigns = [];
    showAuth();
  });
  bind("mgrNewBtn", () => openBuilder(null));
  const lp = document.getElementById("mgrLoginPass");
  if (lp) lp.addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  const sp = document.getElementById("mgrSuPass");
  if (sp) sp.addEventListener("keydown", (e) => { if (e.key === "Enter") doSignup(); });
  const sp2 = document.getElementById("mgrSuPass2");
  if (sp2) sp2.addEventListener("keydown", (e) => { if (e.key === "Enter") doSignup(); });
  if (window.BeliefWallet && window.BeliefWallet.onAccount) {
    window.BeliefWallet.onAccount((accts) => {
      const acct = accts && accts[0] ? accts[0] : null;
      if (!acct) return;
      const cpw = document.getElementById("cpWallet");
      if (cpw && !cpw.value) cpw.value = acct;
      const sw = document.getElementById("cpStatusWallet");
      if (sw && !sw.value) sw.value = acct;
    });
  }

  window.__managerOnShow = async function () {
    try { if (window.__mgrAnnLoad) setTimeout(function () { window.__mgrAnnLoad(); }, 50); } catch (e) {}
    const params = new URLSearchParams(location.search);
    let reset = params.get("reset") || "";
    const hq = (location.hash || "").split("?")[1];
    if (!reset && hq) { try { reset = new URLSearchParams(hq).get("reset") || ""; } catch (e) {} }
    if (!reset) { try { const rm = /[?&]reset=([^&]+)/.exec(location.search || ""); if (rm) reset = decodeURIComponent(rm[1]); } catch (e) {} }
    if (reset) {
      mgrState.resetToken = reset;
      showAuth();
      showAuthPane("reset");
      return;
    }
    if (mgrState.manager) { showApp(); await mgrLoadCampaigns(); return; }
    if (!mgrToken()) { showAuth(); return; }
    showAuth();
    try {
      const r = await mgrApi({ action: "managerSession" });
      if (r && r.ok && r.manager) {
        mgrState.manager = r.manager;
        showApp();
        await mgrLoadCampaigns();
      }
    } catch (e) { /* stay on auth */ }
  };
  // Delegated binding: "Load server" works immediately for any campaign card,
  // even before the Discord card finishes loading its config.
  if (!window.__cbManualGuildBound) {
    window.__cbManualGuildBound = true;
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (t && t.closest && t.closest("#cbDiscordUseManualGuild")) { cbManualGuildLoad(); }
    });
  }
  window.__campaignOnShow = function (slug) { campaignOnShow(slug); };

  // If the page loaded directly on #c/<slug> or #manager, showAuth initial state is fine.
  showAuthPane("login");
})();


/* ==========================================================
   My Activities (#activity) + My Claims (#myclaims)
   Read-only: uses BeliefWallet, jsonp, chain helpers, localStorage.
   ========================================================== */
(function userViewsInit() {
  if (!document.getElementById("view-activity")) return;
  const UV = { wallet: null, activityBusy: false, claimsBusy: false, lastClaims: null, lastActivity: null };

  function uvAccount() {
    return (window.BeliefWallet && window.BeliefWallet.getAccount && window.BeliefWallet.getAccount()) || null;
  }
  function uvEsc(v) { return esc(v); }
  function uvShort(a) { return shortAddr(String(a || "")); }
  function uvFmt(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function uvStatusLabel(s) {
    s = String(s || "pending").toLowerCase();
    if (s === "approved") return "Approved";
    if (s === "pending") return "Pending";
    if (s === "rejected") return "Rejected";
    if (s === "removed") return "Removed";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function uvStatusCls(s) {
    s = String(s || "pending").toLowerCase();
    if (s === "approved") return "approved";
    if (s === "rejected" || s === "removed") return "rejected";
    return "pending";
  }
  function uvTier(t) {
    t = String(t || "").toLowerCase();
    return (t === "gtd" || t === "fcfs") ? t.toUpperCase() : t === "spot" ? "SPOT" : "";
  }
  async function uvMapLimit(list, limit, fn) {
    const out = new Array(list.length);
    let idx = 0;
    const workers = [];
    const n = Math.max(1, Math.min(limit || 4, list.length || 1));
    for (let w = 0; w < n; w++) {
      workers.push((async () => {
        while (true) {
          const i = idx++;
          if (i >= list.length) return;
          try { out[i] = await fn(list[i], i); } catch (e) { out[i] = null; }
        }
      })());
    }
    await Promise.all(workers);
    return out;
  }
  function uvGateHtml(which) {
    return '<div class="wallet-gate">' +
      '<span class="eyebrow">Wallet needed</span>' +
      '<h3>Connect your wallet to see your ' + (which === "activity" ? "activity." : "claims.") + '</h3>' +
      '<p>' + (which === "activity"
        ? "Connect a wallet and this page will list your claims, campaign entries, swaps, flips and staking — newest first."
        : "Connect a wallet to see every BELIEF project and community campaign claim for that address, with tier and live approval status.") + '</p>' +
      '<div class="row"><button class="btn btn-sienna" type="button" data-uv-connect="1">Connect wallet</button></div>' +
      '<div class="msg err" data-uv-msg="1" style="text-align:center"></div>' +
    '</div>';
  }
  function uvWireConnect(container) {
    if (!container) return;
    container.querySelectorAll("[data-uv-connect]").forEach((b) => b.addEventListener("click", async () => {
      const msg = container.querySelector('[data-uv-msg]');
      if (msg) { msg.textContent = ""; msg.className = "msg err"; }
      try {
        if (!window.BeliefWallet) throw new Error("Wallet layer not ready — refresh the page.");
        const acct = await window.BeliefWallet.connectInjected();
        if (acct) { UV.wallet = acct; refreshVisible(); }
      } catch (e) {
        if (msg) { msg.textContent = (e && e.message) || "Wallet connection was cancelled."; msg.className = "msg err show"; }
      }
    }));
  }

  async function uvProjectClaims(wallet) {
    let list = (typeof currentSettings !== "undefined" && currentSettings && Array.isArray(currentSettings.projects)) ? currentSettings.projects : [];
    if (!list.length) {
      try { const st = await loadSettings(); if (st && Array.isArray(st.projects)) list = st.projects; } catch (e) {}
    }
    if (!list.length) list = (CONFIG.projects || []);
    const wl = String(wallet).toLowerCase();
    const locals = localClaims();
    const rows = await uvMapLimit(list, 4, async (p) => {
      const local = locals.find((c) => c && String(c.wallet || "").toLowerCase() === wl && (c.project || "belief") === p.id && c.status !== "removed");
      let found = local ? { tier: local.tier, status: local.status || "pending", timestamp: local.timestamp || local.ts || "", xHandle: local.xHandle || local.handle || "" } : null;
      if (!found && CONFIG.endpoint) {
        try {
          const chk = await jsonp({ action: "checkClaim", wallet: wallet, project: p.id });
          if (chk && chk.ok && chk.registered) {
            found = {
              tier: chk.tier || (chk.claim && chk.claim.tier) || "",
              status: chk.status || (chk.claim && chk.claim.status) || "pending",
              timestamp: (chk.claim && chk.claim.timestamp) || "",
              xHandle: (chk.claim && chk.claim.xHandle) || ""
            };
          }
        } catch (e) {}
      }
      if (!found) return null;
      return {
        kind: "project",
        kindLabel: "BELIEF project claim",
        name: p.name || p.id || "Project",
        slug: p.id || "",
        tier: String(found.tier || "").toLowerCase(),
        status: String(found.status || "pending").toLowerCase(),
        timestamp: found.timestamp || "",
        xHandle: found.xHandle || "",
        projectId: p.id || ""
      };
    });
    return rows.filter(Boolean);
  }

  async function uvCampaignClaims(wallet) {
    if (!CONFIG.endpoint) return [];
    let camps = [];
    try {
      const r = await jsonp({ action: "listPublicCampaigns" });
      if (r && r.ok && Array.isArray(r.campaigns)) camps = r.campaigns;
    } catch (e) { return []; }
    const rows = await uvMapLimit(camps, 4, async (c) => {
      try {
        const chk = await jsonp({ action: "checkCampaignClaim", slug: c.slug, wallet: wallet });
        if (chk && chk.ok && chk.registered) {
          const cl = chk.claim || {};
          return {
            kind: "campaign",
            kindLabel: "Campaign claim",
            name: c.name || c.slug || "Campaign",
            slug: c.slug || "",
            tier: String(chk.tier || cl.tier || "").toLowerCase(),
            status: String(chk.status || cl.status || "pending").toLowerCase(),
            timestamp: cl.timestamp || "",
            xHandle: cl.xHandle || "",
            campaignId: c.id || ""
          };
        }
      } catch (e) {}
      return null;
    });
    return rows.filter(Boolean);
  }

  async function uvAllClaims(wallet) {
    const [proj, camp] = await Promise.all([
      uvProjectClaims(wallet).catch(() => []),
      uvCampaignClaims(wallet).catch(() => [])
    ]);
    return proj.concat(camp);
  }

  /* ---------- My Claims view ---------- */
  async function renderMyClaims() {
    const body = document.getElementById("myClaimsBody");
    if (!body) return;
    const wallet = uvAccount();
    UV.wallet = wallet;
    if (!wallet) {
      body.innerHTML = uvGateHtml("claims");
      uvWireConnect(body);
      return;
    }
    if (UV.claimsBusy) return;
    UV.claimsBusy = true;
    if (!body.querySelector(".act-list,.wallet-gate,.notice")) body.innerHTML = '<span class="token-empty">Checking your claims for ' + uvEsc(uvShort(wallet)) + '…</span>';
    try {
      const claims = await uvAllClaims(wallet);
      UV.lastClaims = claims;
      claims.sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));
      const approved = claims.filter((c) => c.status === "approved").length;
      const pending = claims.filter((c) => c.status === "pending").length;
      const chips = document.getElementById("myClaimsChips");
      if (chips) {
        chips.innerHTML = '<span class="chip-tag"><i></i>' + claims.length + ' claim' + (claims.length === 1 ? "" : "s") + '</span>' +
          '<span class="chip-tag ok"><i></i>' + approved + ' approved</span>' +
          (pending ? '<span class="chip-tag"><i></i>' + pending + ' pending</span>' : "") +
          '<span class="chip-tag"><i></i>' + uvEsc(uvShort(wallet)) + '</span>';
      }
      if (!claims.length) {
        body.innerHTML = '<div class="wallet-gate"><span class="eyebrow">No claims found</span><h3>No claims for ' + uvEsc(uvShort(wallet)) + ' yet.</h3><p>Claim a spot on a live BELIEF project or a community campaign, then come back here to see its status.</p><div class="row"><a class="btn btn-sienna" href="#claim">Browse projects</a><a class="btn btn-ghost" href="#campaigns">Browse campaigns</a></div></div>';
        return;
      }
      body.innerHTML =
        '<div class="notice" style="margin-top:0"><span><b>' + claims.length + ' claim' + (claims.length === 1 ? "" : "s") + ' · ' + approved + ' approved</b> for <span class="mono">' + uvEsc(wallet) + '</span>. Statuses are checked live — approval is done by the project or campaign manager.</span></div>' +
        '<div class="act-list">' + claims.map((c) => {
          const tier = uvTier(c.tier);
          const stCls = uvStatusCls(c.status);
          return '<div class="act-item">' +
            '<span class="act-ic">' + (c.kind === "campaign" ? "CP" : "CL") + '</span>' +
            '<div class="act-body">' +
              '<div class="act-title">' + uvEsc(c.name) + (c.kind === "campaign" ? ' <span class="act-sub" style="display:inline">· campaign</span>' : "") + '</div>' +
              '<div class="act-sub">' + (tier ? tier + " spot" : "Spot") + ' · ' + uvEsc(uvStatusLabel(c.status)) + (c.xHandle ? ' · ' + uvEsc(c.xHandle) : "") + (c.timestamp ? ' · ' + uvEsc(uvFmt(c.timestamp)) : '') + '</div>' +
              '<div class="act-sub">' + (c.kind === "campaign" ? '<a href="/c/' + uvEsc(c.slug) + '" style="text-decoration:underline">Open campaign →</a>' : '<a href="/claim" style="text-decoration:underline">Open claim page →</a>') + '</div>' +
            '</div>' +
            '<div class="act-side">' +
              (tier ? '<span class="badge-tier ' + (tier === "GTD" ? "gtd" : "fcfs") + '">' + tier + '</span>' : "") +
              '<span class="badge-tier ' + stCls + '">' + uvEsc(uvStatusLabel(c.status)) + '</span>' +
            '</div>' +
          '</div>';
        }).join("") + '</div>';
    } catch (e) {
      body.innerHTML = '<div class="act-empty">Couldn’t load your claims right now — check your connection and try again.</div>';
    } finally {
      UV.claimsBusy = false;
    }
  }

  /* ---------- My Activities view ---------- */
  async function uvStakingActivity(wallet) {
    const staking = (typeof stakingContractAddr === "function") ? stakingContractAddr() : "";
    if (!staking) return [];
    const out = [];
    const stakingLower = staking.toLowerCase();
    try {
      const res = await ethCallRpc(stakingLower, "0xab08d4fc" + wallet.toLowerCase().replace(/^0x/, "").padStart(64, "0"), { timeout: 6000 });
      if (typeof res === "string" && res.length >= 130) {
        const h = res.replace(/^0x/, "");
        const len = Number(BigInt("0x" + h.slice(64, 128)));
        const ids = [];
        for (let i = 0; i < len && i < 50; i++) {
          const word = h.slice(128 + i * 64, 128 + (i + 1) * 64);
          if (word.length < 64) break;
          ids.push(BigInt("0x" + word).toString());
        }
        ids.forEach((id) => {
          out.push({
            kind: "staking", kindLabel: "Staking", icon: "ST",
            title: "Staked BELIEF #" + id,
            sub: "Currently staked in the BELIEF staking contract — earning points every day.",
            timestamp: "", badge: "Staked", badgeCls: "approved"
          });
        });
      }
    } catch (e) {}
    try {
      const pts = await computeStakingPoints(wallet);
      if (pts && !pts.error) {
        out.push({
          kind: "staking", kindLabel: "Staking", icon: "ST",
          title: (pts.staked || 0) + " NFT" + ((pts.staked || 0) === 1 ? "" : "s") + " staked · " + fmtPoints(pts.points) + " points",
          sub: "Staking points earned so far. Points can qualify you for claim spots and power flips.",
          timestamp: "", badge: "Points", badgeCls: "pending"
        });
      }
    } catch (e) {}
    return out;
  }

  async function renderActivity() {
    const body = document.getElementById("activityBody");
    if (!body) return;
    const wallet = uvAccount();
    UV.wallet = wallet;
    if (!wallet) {
      body.innerHTML = uvGateHtml("activity");
      uvWireConnect(body);
      return;
    }
    if (UV.activityBusy) return;
    UV.activityBusy = true;
    if (!body.querySelector(".act-list,.wallet-gate,.notice")) body.innerHTML = '<span class="token-empty">Loading activity for ' + uvEsc(uvShort(wallet)) + '…</span>';
    try {
      const [claims, flipsRes, swapsRes, stakeItems] = await Promise.all([
        uvAllClaims(wallet).catch(() => []),
        (CONFIG.endpoint ? jsonp({ action: "getFlips", wallet: wallet }).catch(() => null) : Promise.resolve(null)),
        (CONFIG.endpoint ? jsonp({ action: "getSwaps", wallet: wallet }).catch(() => null) : Promise.resolve(null)),
        uvStakingActivity(wallet).catch(() => [])
      ]);
      const buckets = {};
      const push = (item) => {
        if (!buckets[item.kind]) buckets[item.kind] = { label: item.kindLabel, items: [] };
        buckets[item.kind].items.push(item);
      };
      claims.forEach((c) => {
        const tier = uvTier(c.tier);
        push({
          kind: c.kind === "campaign" ? "campaigns" : "claims",
          kindLabel: c.kind === "campaign" ? "Campaign claims" : "BELIEF project claims",
          icon: c.kind === "campaign" ? "CP" : "CL",
          title: (tier ? tier + " claim · " : "Claim · ") + c.name,
          sub: uvStatusLabel(c.status) + (c.xHandle ? " · " + c.xHandle : "") + (c.kind === "campaign" ? " · campaign" : " · project"),
          timestamp: c.timestamp || "",
          badge: uvStatusLabel(c.status),
          badgeCls: uvStatusCls(c.status),
          link: c.kind === "campaign" ? "/c/" + c.slug : "/claim"
        });
      });
      const flips = (flipsRes && flipsRes.ok && Array.isArray(flipsRes.flips)) ? flipsRes.flips : [];
      flips.forEach((f) => {
        const isPtsWin = f.mode === "nft" && f.result === "points";
        const win = f.result === "win" || isPtsWin;
        const label = isPtsWin
          ? "Won +" + f.amount + " points — NFT returned to your wallet"
          : f.mode === "nft"
            ? (win ? "Won — treasury owes you 1 BELIEF NFT (payout pending)" : "Lost — BELIEF #" + f.amount + " went to the treasury")
            : (win ? "Won +" + f.amount + " points" : "Lost " + f.amount + " points");
        push({
          kind: "flips", kindLabel: "Flips", icon: "FL",
          title: (f.mode === "nft" ? "NFT flip" : "Points flip") + " · " + label,
          sub: f.status && f.mode === "nft" ? "Status: " + String(f.status).replace("_", " ") : "Flip against the vault",
          timestamp: f.timestamp || "",
          badge: win ? "Win" : "Loss",
          badgeCls: win ? "approved" : "rejected",
          link: "#flip"
        });
      });
      const swaps = (swapsRes && swapsRes.ok && Array.isArray(swapsRes.swaps)) ? swapsRes.swaps : [];
      swaps.forEach((x) => {
        const gaveList = (typeof swapIdsFromRecord === "function") ? swapIdsFromRecord(x.giveTokenId, x.note, "give") : String(x.giveTokenId || "").split(/[,\s]+/).filter(Boolean);
        const wantList = (typeof swapIdsFromRecord === "function") ? swapIdsFromRecord(x.wantTokenId, x.note, "want") : String(x.wantTokenId || "").split(/[,\s]+/).filter(Boolean);
        const label = (typeof swapIdsLabel === "function") ? swapIdsLabel(gaveList) : gaveList.map((t) => "#" + t).join(" + ");
        const wantLabel = (typeof swapIdsLabel === "function") ? swapIdsLabel(wantList) : wantList.map((t) => "#" + t).join(" + ");
        const done = x.status === "paid";
        push({
          kind: "swaps", kindLabel: "Swaps", icon: "SW",
          title: "Gave " + label + " → got " + wantLabel,
          sub: done ? "Completed" : (x.status === "cancelled" ? "Cancelled" : "Pending — treasury is sending your NFT"),
          timestamp: x.timestamp || "",
          badge: done ? "Completed" : (x.status === "cancelled" ? "Cancelled" : "Pending"),
          badgeCls: done ? "approved" : (x.status === "cancelled" ? "rejected" : "pending"),
          link: "#swap"
        });
      });
      stakeItems.forEach(push);

      const order = ["claims", "campaigns", "flips", "swaps", "staking"];
      const keys = Object.keys(buckets).sort((a, b) => {
        const ma = Math.max(0, ...buckets[a].items.map((i) => new Date(i.timestamp || 0).getTime() || 0));
        const mb = Math.max(0, ...buckets[b].items.map((i) => new Date(i.timestamp || 0).getTime() || 0));
        if (mb !== ma) return mb - ma;
        return order.indexOf(a) - order.indexOf(b);
      });
      const total = keys.reduce((n, k) => n + buckets[k].items.length, 0);
      if (!total) {
        body.innerHTML = '<div class="wallet-gate"><span class="eyebrow">Nothing yet</span><h3>No activity for ' + uvEsc(uvShort(wallet)) + ' yet.</h3><p>Claim a spot, stake BELIEF, flip or swap — everything you do will show up here, newest first.</p><div class="row"><a class="btn btn-sienna" href="#claim">Claim a spot</a><a class="btn btn-ghost" href="#stake">Stake BELIEF</a></div></div>';
        return;
      }
      body.innerHTML =
        '<div class="notice" style="margin-top:0"><span><b>' + total + ' activity item' + (total === 1 ? "" : "s") + '</b> for <span class="mono">' + uvEsc(wallet) + '</span>. Newest first — read-only, nothing here changes your wallet.</span></div>' +
        keys.map((k) => {
          const b = buckets[k];
          b.items.sort((x, y) => String(y.timestamp || "").localeCompare(String(x.timestamp || "")));
          return '<div class="act-group-title">' + uvEsc(b.label) + ' <span style="color:var(--muted)">(' + b.items.length + ')</span></div>' +
            '<div class="act-list">' + b.items.map((it) =>
              '<div class="act-item">' +
                '<span class="act-ic">' + uvEsc(it.icon || "•") + '</span>' +
                '<div class="act-body">' +
                  '<div class="act-title">' + uvEsc(it.title) + '</div>' +
                  '<div class="act-sub">' + uvEsc(it.sub || "") + (it.link ? ' · <a href="' + uvEsc(it.link) + '" style="text-decoration:underline">Open →</a>' : "") + '</div>' +
                '</div>' +
                '<div class="act-side">' +
                  (it.badge ? '<span class="badge-tier ' + uvEsc(it.badgeCls || "pending") + '">' + uvEsc(it.badge) + '</span>' : "") +
                  (it.timestamp ? '<span class="act-time">' + uvEsc(uvFmt(it.timestamp)) + '</span>' : "") +
                '</div>' +
              '</div>'
            ).join("") + '</div>';
        }).join("");
    } catch (e) {
      body.innerHTML = '<div class="act-empty">Couldn’t load your activity right now — check your connection and try again.</div>';
    } finally {
      UV.activityBusy = false;
    }
  }

  function refreshVisible() {
    if (currentRoute === "activity") renderActivity();
    if (currentRoute === "myclaims") renderMyClaims();
  }

  window.__activityOnShow = function () { renderActivity(); };
  window.__myclaimsOnShow = function () { renderMyClaims(); };
  if (window.BeliefWallet && window.BeliefWallet.onAccount) {
    window.BeliefWallet.onAccount(() => {
      UV.wallet = uvAccount();
      refreshVisible();
    });
  }
  // Refresh when returning to the tab (wallet may have changed elsewhere).
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshVisible(); });
})();

/* ==========================================================
   Claim-spot popup flow (instant wallet check → tasks → claim)
   ========================================================== */
function beliefSpotTasks(project) {
  const list = [];
  const h = String((CONFIG && CONFIG.handle) || "ThebeliefNFT").replace(/^@+/, "");
  list.push({ id: "follow-belief", label: "Follow @" + h + " on X", url: "https://x.com/" + h, type: "follow" });
  if (project) {
    if (project.xUrl) list.push({ id: "follow-project-" + project.id, label: "Follow " + project.name + " on X", url: project.xUrl, type: "follow" });
    if (project.rtUrl) {
      list.push({ id: "rt-project-" + project.id, label: "Like & repost " + project.name + "’s pinned post on X", url: project.rtUrl, type: "repost" });
      list.push({ id: "comment-project-" + project.id, label: "Comment under " + project.name + "’s post on X", url: project.rtUrl, type: "comment" });
    }
    (project.tasks || []).forEach((t) => list.push(t));
  }
  const st = (typeof currentSettings !== "undefined" && currentSettings) ? currentSettings : {};
  ((st && st.tasks) || []).filter((t) => !/follow .*belief/i.test(t.label || "")).forEach((t) => list.push(t));
  return list;
}

async function beliefEvaluateClaim(project, wallet) {
  if (!project) return { eligible: false, reasonHtml: "No live project is open right now." };
  const isSol = !EVM.test(wallet) && isSolanaAddr(wallet);
  if (isSol) { /* ok */ }
  else if (!EVM.test(wallet)) return { eligible: false, invalid: true, reasonHtml: "Enter a valid EVM (0x…) or Solana wallet address." };
  if (projectEnded(project)) return { eligible: false, reasonHtml: "Claiming for <b>" + esc(project.name) + "</b> has ended." };
  const localDup = localClaims().find((c) => c && String(c.wallet || "").toLowerCase() === wallet.toLowerCase() && (c.project || "belief") === project.id && c.status !== "removed");
  if (localDup) {
    const st = String(localDup.status || "pending").toLowerCase();
    return { eligible: false, reasonHtml: "This wallet already has a <b>" + esc(String(localDup.tier || "").toUpperCase()) + "</b> claim for <b>" + esc(project.name) + "</b> (" + esc(st) + ")." };
  }
  const th = projectThresholds(project);
  const pmode = projectSpotMode(project);
  let balance = 0, ownedIds = [], tokensReliable = true, ptsInfo = { points: 0, staked: 0 }, usedTokens = new Set(), flipPtsNet = 0;
  if (isSol) {
    ownedIds = await fetchSolanaNfts(wallet, String(project.solMint || "").trim());
    balance = ownedIds.length;
  } else {
    // Read balance + points in parallel first; only scan owned token IDs when the
    // wallet actually holds NFTs (fast result for 0-balance wallets).
    const [balRes, ptsRes, flipRes, spentRes] = await Promise.all([
      fetchBalanceRpc(wallet, CONFIG.contract),
      computeStakingPoints(wallet).catch(() => ({ points: 0, staked: 0 })),
      computeFlipPointsNet(wallet).catch(() => ({ net: 0 })),
      getSpentPoints(wallet).catch(() => localSpentPoints(wallet))
    ]);
    balance = balRes;
    ptsInfo = ptsRes || { points: 0, staked: 0 };
    flipPtsNet = (flipRes && flipRes.net) || 0;
    ptsInfo.spent = Number(spentRes) || 0;
    if (balance > 0) {
      const [ownRes, usedRes] = await Promise.all([
        fetchOwnedTokenIds(wallet).then((v) => ({ ok: true, v })).catch(() => ({ ok: false, v: null })),
        fetchUsedTokenIds(project.id).catch(() => new Set())
      ]);
      if (ownRes.ok) ownedIds = ownRes.v; else { ownedIds = null; tokensReliable = false; }
      usedTokens = usedRes || new Set();
    } else {
      ownedIds = [];
      tokensReliable = true;
    }
  }
  const eligibleIds = tokensReliable ? ownedIds.filter((id) => !usedTokens.has(String(id))) : [];
  const heldCount = tokensReliable ? ownedIds.length : balance;
  const blockedByUse = tokensReliable ? (ownedIds.length - eligibleIds.length) : 0;
  const count = tokensReliable ? eligibleIds.length : Math.max(0, balance - usedTokens.size);
  const points = Math.max(0, Math.floor((ptsInfo.points || 0) + flipPtsNet - (Number(ptsInfo.spent) || 0)));
  let stats = { byProject: {} };
  try { stats = await getStats(true); } catch (e) {}
  const pc = (stats.byProject && stats.byProject[project.id]) || {};
  const gtdCap = Number(project.gtdCap) || 0, fcfsCap = Number(project.fcfsCap) || 0, spotCap = Number(project.spotCap) || 0;
  const gtdOpen = gtdCap === 0 || (pc.gtd || 0) < gtdCap;
  const fcfsOpen = fcfsCap === 0 || (pc.fcfs || 0) < fcfsCap;
  const spotOpen = spotCap === 0 || (pc.spot || 0) < spotCap;
  const gtdQual = tierQualifies(count, th.gtd, Number(project.gtdPoints) || 0, points);
  const fcfsQual = tierQualifies(count, th.fcfs, Number(project.fcfsPoints) || 0, points);
  const spotQual = tierQualifies(count, th.spot, Number(project.spotPoints) || 0, points);
  let tier = null;
  if (pmode === "spot") { if (spotQual && spotOpen) tier = "spot"; }
  else if (pmode === "gtd") { if (gtdQual && gtdOpen) tier = "gtd"; }
  else if (pmode === "fcfs") { if (fcfsQual && fcfsOpen) tier = "fcfs"; }
  else {
    if (gtdQual && gtdOpen) tier = "gtd";
    else if (fcfsQual && fcfsOpen) tier = "fcfs";
  }
  const spots = { gtdCap: gtdCap, gtdUsed: pc.gtd || 0, fcfsCap: fcfsCap, fcfsUsed: pc.fcfs || 0, spotCap: spotCap, spotUsed: pc.spot || 0 };
  if (tier) {
    const tierPts = tier === "gtd" ? Number(project.gtdPoints) || 0 : tier === "fcfs" ? Number(project.fcfsPoints) || 0 : Number(project.spotPoints) || 0;
    const tierNft = tier === "gtd" ? th.gtd : tier === "fcfs" ? th.fcfs : th.spot;
    const pointsUsed = computePointsCost(tierPts, tierNft, count, points);
    return { eligible: true, tier: tier, count: count, heldCount: heldCount, blockedByUse: blockedByUse, points: points, pointsUsed: pointsUsed, wallet: wallet, chain: isSol ? "solana" : "evm", spots: spots, eligibleIds: eligibleIds };
  }
  if ((spotQual && pmode === "spot") || ((gtdQual || fcfsQual) && pmode !== "spot")) {
    return { eligible: false, badge: "Spots are full", reasonHtml: "All available spots for <b>" + esc(project.name) + "</b> are currently claimed. If a claim is rejected or removed, a spot may open up again.", spots: spots };
  }
  let msg = "";
  if (blockedByUse > 0) {
    msg += "This wallet holds <b>" + heldCount + "</b> BELIEF NFT" + (heldCount === 1 ? "" : "s") + ", but <b>" + blockedByUse + "</b> " + (blockedByUse === 1 ? "is" : "are") + " already used on this project. <b>" + count + "</b> eligible remain. ";
  } else {
    msg += "This wallet holds <b>" + count + "</b> eligible BELIEF NFT" + (count === 1 ? "" : "s") + " and <b>" + points + "</b> point" + (points === 1 ? "" : "s") + ". ";
  }
  if (pmode === "spot") {
    msg += "A Spot for <b>" + esc(project.name) + "</b> needs at least <b>" + th.spot + "</b> eligible BELIEF" + (th.spot - count > 0 ? " — <b>" + (th.spot - count) + "</b> more." : ".");
    if (Number(project.spotPoints) > 0) msg += " Or <b>" + project.spotPoints + "</b> points qualifies.";
  } else if (pmode === "gtd") {
    msg += "A GTD spot for <b>" + esc(project.name) + "</b> needs at least <b>" + th.gtd + "</b> eligible BELIEF" + (th.gtd - count > 0 ? " — <b>" + (th.gtd - count) + "</b> more." : ".");
  } else if (pmode === "fcfs") {
    msg += "An FCFS spot for <b>" + esc(project.name) + "</b> needs at least <b>" + th.fcfs + "</b> eligible BELIEF" + (th.fcfs - count > 0 ? " — <b>" + (th.fcfs - count) + "</b> more." : ".");
  } else {
    msg += "An FCFS spot needs at least <b>" + th.fcfs + "</b> eligible BELIEF" + (th.fcfs - count > 0 ? " — <b>" + (th.fcfs - count) + "</b> more" : "") + " — or <b>" + th.gtd + "+</b> for a guaranteed (GTD) spot.";
    if (Number(project.fcfsPoints) > 0) msg += " Staking/flip points: <b>" + project.fcfsPoints + "</b> qualifies for FCFS" + (Number(project.gtdPoints) > 0 ? " and <b>" + project.gtdPoints + "</b> for GTD" : "") + ".";
  }
  // Burn-to-qualify option details (standalone burn, no need to hold the rest).
  if (!isSol) {
    const fb = pmode !== "gtd" ? burnRequirement(project, th.fcfs) : null;
    const gb = pmode !== "fcfs" && pmode !== "spot" ? burnRequirement(project, th.gtd) : null;
    const sb = pmode === "spot" ? burnRequirement(project, th.spot) : null;
    if (sb) msg += " Burn option (" + sb.pct + "%): burn <b>" + sb.burn + "</b> BELIEF to qualify for Spot (no need to hold the rest).";
    else if (fb && gb) msg += " Burn option (" + fb.pct + "%): burn <b>" + fb.burn + "</b> BELIEF to qualify for FCFS (no need to hold the rest), or burn <b>" + gb.burn + "</b> for GTD.";
    else if (fb) msg += " Burn option (" + fb.pct + "%): burn <b>" + fb.burn + "</b> BELIEF to qualify for FCFS (no need to hold the rest).";
    else if (gb) msg += " Burn option (" + gb.pct + "%): burn <b>" + gb.burn + "</b> BELIEF to qualify for GTD (no need to hold the rest).";
  }
  return { eligible: false, badge: "Not eligible", reasonHtml: msg, spots: spots };
}

/* Live spot availability for a project: reports whether GTD / FCFS / Spot are full. */
function beliefSpotAvailability(project, stats) {
  if (!project) return null;
  const mode = projectSpotMode(project);
  const pc = (stats && stats.byProject && stats.byProject[project.id]) || {};
  const cats = [];
  const pushCat = (key, label, cap, used) => {
    const c = Number(cap) || 0;
    const u = Number(used) || 0;
    const full = c > 0 && u >= c;
    cats.push({ key: key, label: label, cap: c, used: u, full: full, remaining: c > 0 ? Math.max(0, c - u) : null });
  };
  if (mode === "spot") pushCat("spot", "Spot", project.spotCap, pc.spot);
  else if (mode === "gtd") pushCat("gtd", "GTD", project.gtdCap, pc.gtd);
  else if (mode === "fcfs") pushCat("fcfs", "FCFS", project.fcfsCap, pc.fcfs);
  else {
    pushCat("gtd", "GTD", project.gtdCap, pc.gtd);
    pushCat("fcfs", "FCFS", project.fcfsCap, pc.fcfs);
  }
  const fullCats = cats.filter((c) => c.full);
  const openCats = cats.filter((c) => !c.full);
  return { cats: cats, fullCats: fullCats, openCats: openCats, allFull: cats.length > 0 && openCats.length === 0, anyFull: fullCats.length > 0 };
}
function beliefSpotFullHtml(project, avail) {
  const name = esc(project && project.name || "this project");
  const fullNames = avail.fullCats.map((c) => c.label).join(" and ");
  const openTxt = avail.openCats.map((c) => c.label + (c.remaining !== null ? " (" + c.remaining + " remaining)" : " (open)")).join(" and ");
  if (avail.allFull) {
    return { badge: "Spot Full", html: "<b>" + name + "</b> is fully booked — <b>" + fullNames + "</b> spot" + (avail.fullCats.length > 1 ? "s are" : " is") + " full. No more claims can be accepted right now. If a claim is removed, a spot may open up again." };
  }
  return { badge: fullNames + " full", html: "<b>" + fullNames + "</b> spot" + (avail.fullCats.length > 1 ? "s are" : " is") + " full for <b>" + name + "</b>. <b>" + openTxt + "</b> — you can still claim there if you qualify." };
}

(function claimSpotModalInit() {
  const M = document.getElementById("claimSpotModal");
  if (!M) return;
  const cs = { project: null, mode: "claim", wallet: "", result: null, tasks: [], taskState: {}, busy: false, avail: null };
  const $id = (x) => document.getElementById(x);
  function currentProjects() {
    let list = [];
    try { list = normalizeProjects((currentSettings && currentSettings.projects) || CONFIG.projects || []); } catch (e) { list = normalizeProjects(CONFIG.projects || []); }
    return list;
  }
  function showStep(which) {
    $id("csWalletStep").hidden = which !== "wallet";
    $id("csResultStep").hidden = which === "wallet";
    $id("csResultBox").hidden = !(which === "result" || which === "tasks");
    $id("csBlockedBox").hidden = which !== "blocked";
    $id("csTaskStep").hidden = which !== "tasks";
    $id("csSpotsStep").hidden = which !== "spots";
  }
  function setMsg(t) { const n = $id("csMsg"); if (n) { n.textContent = t || ""; n.className = "msg err" + (t ? " show" : ""); } }
  function resetForWallet() {
    cs.result = null; cs.tasks = []; cs.taskState = {};
    showStep("wallet");
    setMsg("");
    const inp = $id("csWalletInput");
    if (inp) { inp.classList.remove("bad"); try { inp.focus(); } catch (e) {} }
  }
  function open(opts) {
    opts = opts || {};
    const list = currentProjects();
    let project = list.find((p) => p.id === opts.projectId) || list.find((p) => projectStatus(p) === "live") || list[0] || null;
    cs.project = project;
    cs.mode = opts.mode === "spots" ? "spots" : "claim";
    cs.wallet = opts.wallet || "";
    const eyebrow = $id("csEyebrow"), title = $id("csTitle"), sub = $id("csSub");
    if (cs.mode === "spots") {
      if (eyebrow) eyebrow.textContent = "My spots";
      if (title) title.textContent = "See my spots";
      if (sub) sub.textContent = "Paste your wallet address to check your claims and see available spots across live projects.";
    } else {
      if (eyebrow) eyebrow.textContent = "Wallet verification";
      if (title) title.textContent = project ? ("Claim your spot · " + project.name) : "Verify your wallet";
      if (sub) sub.textContent = "Paste the wallet that holds your BELIEF NFTs. We check your holdings on-chain — nothing is signed and no gas is spent.";
    }
    const buy = $id("csBuyBtn");
    if (buy) buy.href = CONFIG.openseaUrl || "https://opensea.io/collection/belief-faith-identity";
    const inp = $id("csWalletInput");
    if (inp) {
      const acct = (window.BeliefWallet && window.BeliefWallet.getAccount && window.BeliefWallet.getAccount()) || "";
      inp.value = cs.wallet || acct || "";
      inp.placeholder = "0x… or Solana address";
    }
    resetForWallet();
    cs.avail = null;
    const notice = $id("csFullNotice");
    if (notice) notice.hidden = true;
    M.hidden = false;
    // Force a style flush so the transition starts smoothly without a flash.
    void M.offsetWidth;
    M.classList.add("on");
    setTimeout(function () { const i = $id("csWalletInput"); if (i && !i.value) { try { i.focus(); } catch (e) {} } }, 20);
    if (cs.mode === "claim" && project) refreshSpotAvailability(project);
    if (opts.autoVerify && inp && inp.value.trim()) setTimeout(function () { verify(); }, 40);
  }
  function applySpotAvailability(project, avail) {
    if (!project || !avail || cs.mode !== "claim" || !cs.project || cs.project.id !== project.id) return;
    cs.avail = avail;
    const notice = $id("csFullNotice");
    const badge = $id("csFullBadge");
    const text = $id("csFullText");
    const walletStep = $id("csWalletStep");
    if (!avail.anyFull) {
      if (notice) notice.hidden = true;
      if (walletStep) walletStep.hidden = false;
      return;
    }
    const msg = beliefSpotFullHtml(project, avail);
    if (badge) badge.textContent = msg.badge;
    if (text) text.innerHTML = msg.html;
    if (notice) notice.hidden = false;
    // Both/all offered categories full: hide the wallet form so the user can't waste time.
    if (walletStep) walletStep.hidden = !!avail.allFull;
  }
  async function refreshSpotAvailability(project) {
    if (!project) return;
    // Immediate check from any cached stats, then live refresh from backend.
    try {
      if (_statsCache) applySpotAvailability(project, beliefSpotAvailability(project, _statsCache));
    } catch (e) {}
    try {
      const stats = await getStats(true);
      applySpotAvailability(project, beliefSpotAvailability(project, stats));
    } catch (e) {}
  }
  function close() {
    M.classList.remove("on");
    M.hidden = true;
  }
  function taskRowsHtml() {
    const ctx = { project: cs.project };
    return cs.tasks.map((t, i) => {
      const isDiscord = t.type === "discord";
      const linkText = t.type === "follow" ? "Follow on X" : t.type === "like" ? "Like on X" : t.type === "repost" ? "Repost on X" : t.type === "comment" ? "Comment on X" : isDiscord ? "Join Discord" : t.type === "telegram" ? "Join Telegram" : "Open link";
      const link = isDiscord
        ? discordJoinLinkHtml(t, ctx, "")
        : (t.url ? '<a class="chip" href="' + esc(t.url) + '" target="_blank" rel="noopener">' + esc(linkText) + ' ↗</a>' : "");
      const discordActions = isDiscord
        ? '<button class="btn btn-dark btn-sm" type="button" data-csdiscord="' + i + '">Verify</button>' +
          '<div class="task-status" data-csstatus="' + i + '"></div>'
        : '';
      const manual = (!isDiscord || !BeliefDiscord.configured())
        ? '<label><input type="checkbox" data-cscheck="' + i + '"' + (cs.taskState[i] ? " checked" : "") + '> Done</label>'
        : '';
      return '<div class="task' + (cs.taskState[i] ? " done" : "") + '" data-cstask="' + i + '">' +
        '<div class="num">' + (i + 1) + '</div>' +
        '<div style="min-width:0;flex:1"><h4>' + esc(t.label || "Task") + '</h4>' +
        '<div class="row" style="flex-wrap:wrap;gap:8px">' + link + discordActions + manual + '</div></div>' +
      '</div>';
    }).join("");
  }
  function paintTasks() {
    const list = $id("csTaskList");
    if (!list) return;
    list.innerHTML = taskRowsHtml();
    const done = Object.keys(cs.taskState).filter((k) => cs.taskState[k]).length;
    const prog = $id("csTaskProgress");
    if (prog) prog.textContent = done + " of " + cs.tasks.length + " tasks done";
    const cont = $id("csContinueBtn");
    if (cont) cont.disabled = done < cs.tasks.length;
    list.querySelectorAll("[data-cscheck]").forEach((c) => {
      c.addEventListener("change", () => {
        const i = Number(c.dataset.cscheck);
        if (c.checked) cs.taskState[i] = true; else delete cs.taskState[i];
        const row = c.closest(".task"); if (row) row.classList.toggle("done", c.checked);
        paintTasks();
      });
    });
    list.querySelectorAll("[data-csdiscord]").forEach((b) => {
      b.addEventListener("click", async () => {
        const i = Number(b.dataset.csdiscord);
        const t = cs.tasks[i];
        if (!t) return;
        const status = list.querySelector('[data-csstatus="' + i + '"]');
        const oldTxt = b.textContent;
        b.disabled = true; b.textContent = "Connecting…";
        if (status) { status.className = "task-status"; status.textContent = "Opening Discord…"; }
        const invite = discordInviteForTask(t, { project: cs.project });
        const res = await BeliefDiscord.connect(t.role || "", (m) => {
          if (status) { status.className = "task-status"; status.textContent = m; }
        }, invite || t.guildId || "");
        b.disabled = false; b.textContent = oldTxt;
        if (!res.ok) {
          if (res.blocked && res.url) { if (status) { status.className = "task-status"; status.textContent = "Opening Discord…"; } location.href = res.url; return; }
          if (status) { status.className = "task-status err"; status.textContent = res.error || "Discord connection failed."; }
          return;
        }
        if (!res.memberOk) {
          if (status) { status.className = "task-status err"; status.textContent = "Connected as @" + res.username + " — you haven’t joined the required Discord server yet."; }
          return;
        }
        if (!res.roleOk) {
          if (status) { status.className = "task-status err"; status.textContent = "Connected as @" + res.username + " — joined the server, but the required role is missing" + (t.role ? " (“" + t.role + "”)" : "") + "."; }
          return;
        }
        cs.taskState[i] = true;
        paintTasks();
        const st2 = list.querySelector('[data-csstatus="' + i + '"]');
        if (st2) { st2.className = "task-status ok"; st2.textContent = "✓ Connected as @" + res.username + " — " + (t.role ? "role verified" : "server membership verified") + "."; }
      });
    });
  }
  function spotsHtml() {
    const rows = [];
    const list = currentProjects().filter((p) => projectStatus(p) === "live");
    const proj = cs.project || list[0];
    const st = cs.result && cs.result.spots;
    if (proj && st) {
      const pm = projectSpotMode(proj);
      const one = (label, cap, used) => {
        if (cap > 0) {
          const left = Math.max(0, cap - (used || 0));
          rows.push('<div class="req-row"><div><b>' + label + '</b></div><div class="rv' + (left > 0 ? ' free' : '') + '">' + (left > 0 ? left + ' remaining' : 'Full') + ' · ' + (used || 0) + ' / ' + cap + '</div></div>');
        } else {
          rows.push('<div class="req-row"><div><b>' + label + '</b></div><div class="rv free">Open · ' + (used || 0) + ' claimed</div></div>');
        }
      };
      if (pm === "spot") one("Spots · " + esc(proj.name), st.spotCap, st.spotUsed);
      else {
        if (pm !== "fcfs") one("GTD spots · " + esc(proj.name), st.gtdCap, st.gtdUsed);
        if (pm !== "gtd") one("FCFS spots · " + esc(proj.name), st.fcfsCap, st.fcfsUsed);
      }
    }
    return rows.length ? rows.join("") : '<p class="copy-hint">No live project spots right now.</p>';
  }
  async function loadSpotsClaims(wallet) {
    const list = currentProjects();
    const wl = wallet.toLowerCase();
    const locals = localClaims();
    const rows = [];
    const projectRows = await Promise.all(list.map(async (p) => {
      const local = locals.find((c) => c && String(c.wallet || "").toLowerCase() === wl && (c.project || "belief") === p.id && c.status !== "removed");
      let found = local ? { tier: local.tier, status: local.status || "pending" } : null;
      if (!found && CONFIG.endpoint) {
        try {
          const chk = await jsonp({ action: "checkClaim", wallet: wallet, project: p.id });
          if (chk && chk.ok && chk.registered) found = { tier: chk.tier || (chk.claim && chk.claim.tier) || "", status: chk.status || (chk.claim && chk.claim.status) || "pending" };
        } catch (e) {}
      }
      if (found) rows.push({ name: p.name, tier: String(found.tier || "").toUpperCase(), status: String(found.status || "pending") });
      return null;
    }));
    void projectRows;
    if (CONFIG.endpoint) {
      try {
        const cw = await jsonp({ action: "checkWalletClaims", wallet: wallet });
        if (cw && cw.ok && Array.isArray(cw.campaignClaims)) {
          cw.campaignClaims.forEach((cc) => rows.push({ name: "Campaign · " + (cc.campaignName || cc.slug || "Campaign"), tier: String(cc.tier || "").toUpperCase(), status: String(cc.status || "pending") }));
        }
      } catch (e) {}
    }
    const box = $id("csClaimsList");
    if (!box) return;
    if (!rows.length) { box.innerHTML = '<p class="copy-hint" style="margin-top:12px">No claims found for this wallet yet.</p>'; return; }
    box.innerHTML = '<div style="margin-top:14px"><b style="font-size:13px">Your claims</b>' + rows.map((r) =>
      '<div class="mc-row" style="margin-top:8px"><div class="mc-name">' + esc(r.name) + '<small>' + esc(r.tier || "SPOT") + ' · ' + esc(r.status) + '</small></div></div>'
    ).join("") + '</div>';
  }
  async function verify() {
    if (cs.busy) return;
    if (cs.mode === "claim" && cs.avail && cs.avail.allFull) {
      applySpotAvailability(cs.project, cs.avail);
      return;
    }
    const inp = $id("csWalletInput");
    const wallet = (inp ? inp.value : "").trim();
    if (!EVM.test(wallet) && !isSolanaAddr(wallet)) {
      if (inp) { inp.classList.add("bad"); try { inp.focus(); } catch (e) {} }
      setMsg("Enter a valid EVM (0x…) or Solana wallet address.");
      return;
    }
    if (inp) inp.classList.remove("bad");
    setMsg("");
    cs.wallet = wallet;
    cs.busy = true;
    const btn = $id("csVerifyBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Checking…"; }
    try {
      if (cs.mode === "spots") {
        let stats = { byProject: {} };
        try { stats = await getStats(true); } catch (e) {}
        const proj = cs.project || currentProjects().find((p) => projectStatus(p) === "live");
        const pc = (stats.byProject && proj && stats.byProject[proj.id]) || {};
        cs.result = { spots: { gtdCap: proj ? Number(proj.gtdCap) || 0 : 0, gtdUsed: pc.gtd || 0, fcfsCap: proj ? Number(proj.fcfsCap) || 0 : 0, fcfsUsed: pc.fcfs || 0, spotCap: proj ? Number(proj.spotCap) || 0 : 0, spotUsed: pc.spot || 0 } };
        const list = $id("csSpotsList");
        if (list) list.innerHTML = spotsHtml();
        showStep("spots");
        await loadSpotsClaims(wallet);
        return;
      }
      const res = await beliefEvaluateClaim(cs.project, wallet);
      cs.result = res;
      if (res.invalid) {
        if (inp) inp.classList.add("bad");
        setMsg(res.reasonHtml ? String(res.reasonHtml).replace(/<[^>]+>/g, "") : "Enter a valid wallet address.");
        return;
      }
      const countEl = $id("csCount"), countLabel = $id("csCountLabel"), badge = $id("csTierBadge"), addr = $id("csAddr"), copy = $id("csResultCopy");
      if (res.eligible) {
        if (countEl) countEl.textContent = String(res.count);
        if (countLabel) countLabel.textContent = "eligible BELIEF";
        if (badge) { badge.textContent = res.tier === "gtd" ? "GTD · guaranteed" : res.tier === "fcfs" ? "FCFS · first come" : "Spot"; badge.className = "tier-badge " + res.tier; }
        if (addr) addr.textContent = (res.chain === "solana" ? "Solana · " : "EVM · ") + wallet;
        if (copy) copy.innerHTML = "Verified on-chain. You qualify for a <b>" + (res.tier === "gtd" ? "guaranteed (GTD)" : res.tier === "fcfs" ? "first-come (FCFS)" : "Spot") + "</b> spot for <b>" + esc(cs.project.name) + "</b>." + (res.points > 0 ? " Points: <b>" + res.points + "</b>." : "");
        cs.tasks = beliefSpotTasks(cs.project);
        cs.taskState = {};
        paintTasks();
        showStep("tasks");
        if (!cs.tasks.length) { const cont = $id("csContinueBtn"); if (cont) cont.disabled = false; }
      } else {
        const bb = $id("csBlockedBadge"), bc = $id("csBlockedCopy"), buy = $id("csBuyBtn");
        if (bb) bb.textContent = res.badge || "Not eligible";
        if (bc) bc.innerHTML = res.reasonHtml || "This wallet is not eligible for this project yet.";
        if (buy) buy.hidden = !(CONFIG.openseaUrl || "");
        showStep("blocked");
      }
    } catch (err) {
      setMsg("Couldn’t check holdings right now — " + ((err && err.message) || "RPC busy") + ". Please try again.");
    } finally {
      cs.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = "Check eligibility"; }
    }
  }
  const verifyBtn = $id("csVerifyBtn");
  if (verifyBtn) verifyBtn.addEventListener("click", verify);
  const inp = $id("csWalletInput");
  if (inp) inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); verify(); } });
  const tryAgain = $id("csTryAgainBtn");
  if (tryAgain) tryAgain.addEventListener("click", () => { const i = $id("csWalletInput"); if (i) i.value = ""; resetForWallet(); });
  const cont = $id("csContinueBtn");
  if (cont) cont.addEventListener("click", () => {
    const pid = cs.project && cs.project.id;
    const wallet = cs.wallet;
    window.__claimFlowContinue = true;
    setTimeout(function () { window.__claimFlowContinue = false; }, 1200);
    close();
    if (window.__claimOpenWith) window.__claimOpenWith(pid, wallet);
    else { window.__claimPreselect = pid; window.__claimWalletPreselect = wallet; navigateTo("claim"); }
  });
  const spotsOpen = $id("csSpotsOpenBtn");
  if (spotsOpen) spotsOpen.addEventListener("click", () => { close(); navigateTo("myclaims"); });
  const closeBtn = $id("csClose");
  if (closeBtn) closeBtn.addEventListener("click", close);
  const fullClose = $id("csFullClose");
  if (fullClose) fullClose.addEventListener("click", close);
  M.addEventListener("click", (e) => { if (e.target === M) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && M.classList.contains("on")) close(); });
  window.__openClaimSpotModal = open;

  // Entry points: Claim spot / My spots links and project cards open the wallet
  // popup immediately (window capture runs before the router's document listeners,
  // so the page does not navigate away or flash the full claim form first).
  window.addEventListener("click", function (e) {
    const t = e.target && e.target.closest ? e.target.closest("a[href], [data-home-project], [data-project]") : null;
    if (!t || t.closest("#claimSpotModal") || t.target === "_blank") return;
    const href = t.getAttribute("href") || "";
    const route = t.getAttribute("data-route") || "";
    const isClaim = href === "#claim" || href === "/claim" || href === "#/claim" || route === "claim" || t.hasAttribute("data-home-project") || t.hasAttribute("data-project");
    const isSpots = href === "#myclaims" || href === "/myclaims" || href === "#/myclaims" || route === "myclaims";
    if (!isClaim && !isSpots) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const pid = t.getAttribute("data-home-project") || t.getAttribute("data-project") || "";
    if (!M.classList.contains("on")) open({ projectId: pid, mode: isSpots ? "spots" : "claim" });
  }, true);

  // Direct visits to /claim (and #claim deep links) also open the wallet popup
  // right away so the visitor sees the small address prompt first.
  setTimeout(function () {
    try {
      if (currentRoute === "claim" && !window.__claimFlowContinue && !M.classList.contains("on")) open({ mode: "claim" });
    } catch (e) {}
  }, 0);
  // Once backend settings arrive, point the open popup at the current live project
  // (e.g. MONKEY SYNDICATE) instead of the static default.
  if (typeof loadSettings === "function") {
    Promise.resolve().then(function () { return loadSettings(true); }).then(function () {
      if (!M.classList.contains("on") || cs.mode !== "claim" || cs.result) return;
      const list = currentProjects();
      const live = list.filter(function (p) { return projectStatus(p) === "live"; });
      if (!live.length) return;
      const cur = cs.project && live.find(function (p) { return p.id === cs.project.id; });
      const next = cur || live[0];
      if (next && (!cs.project || next.id !== cs.project.id)) {
        cs.project = next;
        const t = $id("csTitle");
        if (t) t.textContent = "Claim your spot · " + next.name;
      }
      if (cs.mode === "claim" && cs.project) refreshSpotAvailability(cs.project);
    }).catch(function () {});
  }
})();

/* ==========================================================
   Boot
   ========================================================== */
// Path URLs (/swap, /c/<slug> ...) are the real routes now. Old #hash links
// still work and are rewritten to the clean path on load.
(function () {
  try {
    var seg = String(location.pathname || "/").replace(/^\/+|\/+$/g, "").toLowerCase();
    if (seg === "home") { history.replaceState(null, "", "/" + (location.hash || "")); }
  } catch (e) {}
})();
currentRoute = routeFromHash();
if (currentRoute === "campaign") normalizeUrl("campaign", campaignSlugFromHash());
else if (currentRoute === "flip") {
  const _fg = flipGameFromLocation();
  normalizeUrl("flip", _fg ? flipSlugForGame(_fg) : "");
}
else if (_legacyHashTarget() || currentRoute !== "home") normalizeUrl(currentRoute);
paintRoute(currentRoute);
if (/^#discord=/.test(location.hash || "") || /[?&]discord=/.test(location.search || "")) {
  handleDiscordReturnHash();
}
if (currentRoute === "home" && location.hash && ROUTES.indexOf(location.hash.replace(/^#/, "")) < 0) {
  const t = document.getElementById(location.hash.replace(/^#/, ""));
  if (t) setTimeout(() => t.scrollIntoView(), 60);
}

/* Warm the public read caches after first paint so opening Announcements or
   Campaigns is instant (shared cache — never duplicates the active page's call). */
(function prefetchPublic() {
  function run() {
    try {
      if (!CONFIG.endpoint) return;
      if (currentRoute !== "announcements") beliefPublicRead("listAnnouncements", { visitorId: beliefVisitorId() }).catch(function () {});
      if (currentRoute !== "campaigns" && currentRoute !== "home") beliefPublicRead("listPublicCampaigns", {}).catch(function () {});
    } catch (e) {}
  }
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 2500 });
  else setTimeout(run, 1500);
})();


/* ==========================================================
   Live Activity ticker — real live projects + real claims
   (from settings / CONFIG.projects and localStorage claims).
   Never invents usernames; falls back to live projects only.
   ========================================================== */
(function liveTickerInit() {
  const track = document.getElementById("tickerTrack");
  const strip = document.getElementById("liveTicker");
  if (!track || !strip) return;
  let lastSig = "";

  let annItems = [];
  function buildItems(st) {
    const items = [];
    // Latest announcements first in the ticker (click opens the announcement).
    annItems.forEach((a) => items.push({ ann: a }));
    const list = normalizeProjects((st && st.projects) || []);
    const claims = localClaims().filter((c) => c && c.status !== "removed" && (c.xHandle || c.handle));
    claims.sort((a, b) => String(b.timestamp || b.ts || "").localeCompare(String(a.timestamp || a.ts || "")));
    claims.slice(0, 6).forEach((c) => {
      const handle = String(c.xHandle || c.handle || "").trim();
      if (!handle) return;
      const proj = String(c.projectName || (list.find((p) => p.id === (c.project || "belief")) || {}).name || "BELIEF").trim();
      const tr = String(c.tier || "").toLowerCase();
      items.push({
        handle: handle.charAt(0) === "@" ? handle : "@" + handle,
        proj: proj,
        tier: tr === "gtd" ? "GTD" : (tr === "fcfs" ? "FCFS" : tr === "spot" ? "SPOT" : "")
      });
    });
    list.filter((p) => projectStatus(p) === "live").forEach((p) => {
      const th = projectThresholds(p);
      const pmode = projectSpotMode(p);
      const bits = ["live now"];
      if (pmode === "spot") {
        bits.push("Spots" + (p.spotCap ? " " + p.spotCap : ""));
        bits.push("Min " + th.spot + "+");
      } else {
        if (pmode !== "gtd") { bits.push("FCFS " + th.fcfs + "+"); if (p.fcfsCap) bits.push("FCFS cap " + p.fcfsCap); }
        if (pmode !== "fcfs") { bits.push("GTD " + th.gtd + "+"); if (p.gtdCap) bits.push("GTD cap " + p.gtdCap); }
      }
      items.push({ project: p.name, bits: bits });
    });
    return items;
  }

  function render() {
    let st = null;
    try { st = currentSettings || defaultSettings(); } catch (e) { st = null; }
    const items = buildItems(st);
    const sig = JSON.stringify(items);
    if (sig === lastSig) return;
    lastSig = sig;
    track.textContent = "";
    const seq = document.createElement("div");
    seq.className = "ticker-seq";
    if (!items.length) {
      const empty = document.createElement("span");
      empty.className = "ticker-item";
      empty.textContent = "No live activity right now";
      seq.appendChild(empty);
    } else {
      items.forEach((it) => {
        const row = document.createElement("span");
        row.className = "ticker-item";
        const dot = document.createElement("span");
        dot.className = "tk-dot";
        row.appendChild(dot);
        if (it.ann) {
          const a = it.ann;
          const link = document.createElement("a");
          link.href = "#announcements?id=" + encodeURIComponent(a.id);
          link.className = "tk-ann";
          link.style.color = "inherit";
          link.style.textDecoration = "none";
          const tag = document.createElement("b");
          tag.textContent = "Announcement";
          link.appendChild(tag);
          const mid = document.createElement("span");
          mid.textContent = " · " + String(a.title || "");
          link.appendChild(mid);
          if (a.publishedAt) {
            const when = document.createElement("span");
            when.className = "tk-ann-date";
            try { when.textContent = " · " + new Date(a.publishedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }); } catch (e) {}
            link.appendChild(when);
          }
          const nw = document.createElement("span");
          nw.className = "tk-live";
          nw.textContent = " NEW";
          link.appendChild(nw);
          link.addEventListener("click", () => {
            try { navigateTo("announcements"); history.replaceState(null, "", "/announcements?id=" + encodeURIComponent(a.id)); } catch (e) {}
          });
          row.appendChild(link);
        } else if (it.handle) {
          const h = document.createElement("b"); h.textContent = it.handle; row.appendChild(h);
          const mid = document.createElement("span"); mid.textContent = "claimed"; row.appendChild(mid);
          const pn = document.createElement("b"); pn.textContent = it.proj; row.appendChild(pn);
          if (it.tier) { const t = document.createElement("span"); t.className = "tk-live"; t.textContent = it.tier; row.appendChild(t); }
        } else {
          const pn = document.createElement("b"); pn.textContent = it.project; row.appendChild(pn);
          const lv = document.createElement("span"); lv.className = "tk-live"; lv.textContent = it.bits[0]; row.appendChild(lv);
          it.bits.slice(1).forEach((bit) => {
            const sp = document.createElement("span"); sp.textContent = "· " + bit; row.appendChild(sp);
          });
        }
        seq.appendChild(row);
      });
    }
    const clone = seq.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.appendChild(seq);
    track.appendChild(clone);
    // Restart the marquee from the start so newly-added items (announcements) are seen.
    track.style.animation = "none";
    void track.offsetWidth;
    track.style.animation = "";
    track.style.animationDuration = Math.max(22, Math.max(1, items.length) * 5) + "s";
  }

  const TICKER_ANN_KEY = "belief_ticker_anns";
  function applyAnnouncements(list) {
    annItems = (list || []).slice(0, 3).map((a) => ({ id: a.id, title: a.title, publishedAt: a.publishedAt }));
    try { localStorage.setItem(TICKER_ANN_KEY, JSON.stringify(annItems)); } catch (e) {}
    render();
  }
  function loadAnnouncementsForTicker(force) {
    if (!CONFIG.endpoint) return Promise.resolve();
    return beliefPublicRead("listAnnouncements", { visitorId: beliefVisitorId() }, { force: !!force }).then((r) => {
      if (r && r.ok && Array.isArray(r.announcements)) applyAnnouncements(r.announcements);
    }).catch(() => {});
  }

  // Show the last known announcements instantly (then refresh from the backend).
  try {
    const cached = JSON.parse(localStorage.getItem(TICKER_ANN_KEY) || "[]");
    if (Array.isArray(cached) && cached.length) annItems = cached;
    else {
      const stored = beliefReadStored("listAnnouncements");
      if (stored && stored.ok && Array.isArray(stored.announcements)) annItems = stored.announcements.slice(0, 3).map((a) => ({ id: a.id, title: a.title, publishedAt: a.publishedAt }));
    }
  } catch (e) {}
  render();
  // Let the page's own critical requests start first; this shares their in-flight request.
  setTimeout(function () { loadAnnouncementsForTicker(); }, 250);
  if (typeof loadSettings === "function") {
    Promise.resolve().then(() => loadSettings()).then(render).catch(() => {});
  }
  window.addEventListener("focus", render);
  window.addEventListener("storage", render);
  window.__tickerRefresh = render;
  window.__tickerAnnRefresh = loadAnnouncementsForTicker;
  // Refresh slowly through the shared cache (no more 12s request storms).
  setInterval(function () {
    if (document.hidden) return;
    if (typeof loadSettings === "function") Promise.resolve().then(function () { return loadSettings(); }).then(render).catch(function () {});
    loadAnnouncementsForTicker();
    render();
  }, 30000);
})();


/* ==========================================================
   Global wallet menu — uses the unified BeliefWallet layer.
   One account state for header, claim, stake, flip, swap.
   ========================================================== */
(function walletMenuInit() {
  const state = { open: false, view: "picker", source: "header", busy: false, busyText: "", error: "" };
  let panel, scrim, bodyEl, titleEl;

  function isMobile() {
    const ua = navigator.userAgent || "";
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  }
  function currentAccount() { return (window.BeliefWallet && window.BeliefWallet.getAccount()) || null; }
  function currentMeta() { return (window.BeliefWallet && window.BeliefWallet.getMeta()) || null; }
  function genericIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5.5A2.5 2.5 0 0 1 3 16.5z"/><path d="M3 9h17"/><path d="M16.5 13.5h1.5"/></svg>';
  }
  function wcIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 12a3.5 3.5 0 0 1 6 0"/><path d="M5.5 9.5a7.5 7.5 0 0 1 13 0"/><path d="M11 15.5a1.4 1.4 0 0 1 2 0"/></svg>';
  }
  function iconHtml(entry) {
    if (entry && entry.icon && /^data:image\//i.test(entry.icon)) {
      return '<img src="' + escAttr(entry.icon) + '" alt="" loading="lazy">';
    }
    return entry && entry.type === "wc" ? wcIcon() : genericIcon();
  }
  function escAttr(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function shortAddrLocal(a) { return (typeof shortAddr === "function" ? shortAddr(a) : (a.length > 14 ? a.slice(0, 6) + "…" + a.slice(-4) : a)); }

  function listEntries() {
    const out = (window.BeliefWallet && window.BeliefWallet.listProviders()) ? window.BeliefWallet.listProviders() : [];
    out.push({ id: "wc", name: "WalletConnect", icon: "", type: "wc" });
    return out;
  }

  function mobileLinks() {
    const href = location.href;
    const bare = location.host + location.pathname + location.search + location.hash;
    const encBare = encodeURIComponent(bare);
    const encFull = encodeURIComponent(href);
    return [
      { name: "MetaMask", sub: "Open this page in MetaMask", href: "https://metamask.app.link/dapp/" + encBare },
      { name: "Trust Wallet", sub: "Open this page in Trust", href: "https://link.trustwallet.com/open_url?coin_id=60&url=" + encFull },
      { name: "Rainbow", sub: "Open this page in Rainbow", href: "rainbow://dapp?url=" + encFull },
      { name: "Coinbase Wallet", sub: "Open this page in Coinbase", href: "https://go.cb-w.com/dapp?cb_url=" + encFull }
    ];
  }

  function buildUI() {
    scrim = document.createElement("div");
    scrim.className = "wm-scrim";
    scrim.id = "wmScrim";
    panel = document.createElement("div");
    panel.className = "wm-panel";
    panel.id = "walletMenu";
    panel.setAttribute("role", "menu");
    panel.setAttribute("aria-hidden", "true");
    panel.setAttribute("aria-label", "Wallet");
    panel.innerHTML = '<div class="wm-grab" aria-hidden="true"></div>' +
      '<div class="wm-top"><span class="wm-title" id="wmTitle">Connect a wallet</span>' +
      '<button class="wm-close" id="wmClose" type="button" aria-label="Close wallet menu">×</button></div>' +
      '<div class="wm-body" id="wmBody"></div>';
    document.body.appendChild(scrim);
    document.body.appendChild(panel);
    titleEl = panel.querySelector("#wmTitle");
    bodyEl = panel.querySelector("#wmBody");
    scrim.addEventListener("click", closeMenu);
    panel.querySelector("#wmClose").addEventListener("click", closeMenu);
  }

  function render() {
    if (!panel) return;
    const acct = currentAccount();
    if (state.view === "main" && acct) {
      const entry = currentMeta() || { name: "Browser wallet", type: "injected", icon: "" };
      titleEl.textContent = "Wallet";
      bodyEl.innerHTML =
        '<div class="wm-acct">' +
          '<span class="wm-ic">' + iconHtml(entry) + '</span>' +
          '<span class="wm-acct-meta"><span class="wm-acct-name">' + escAttr(entry.name || "Browser wallet") + '</span>' +
          '<span class="wm-acct-addr" title="' + escAttr(acct) + '">' + escAttr(shortAddrLocal(acct)) + '</span></span>' +
          '<button class="wm-copy" type="button" data-wm="copy">Copy</button>' +
        '</div>' +
        '<button class="wm-item" type="button" role="menuitem" data-wm="switch">' +
          '<span class="wm-ic">' + genericIcon() + '</span>' +
          '<span class="wm-item-meta">Switch wallet<small>Pick another wallet or account</small></span>' +
        '</button>' +
        '<button class="wm-item danger" type="button" role="menuitem" data-wm="disconnect">' +
          '<span class="wm-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v9"/><path d="M7.5 6.3a8 8 0 1 0 9 0"/></svg></span>' +
          '<span class="wm-item-meta">Disconnect<small>End this wallet session</small></span>' +
        '</button>' +
        (state.error ? '<div class="wm-err">' + escAttr(state.error) + '</div>' : "");
    } else {
      titleEl.textContent = "Connect a wallet";
      const entries = listEntries();
      const html = entries.map((e, i) => {
        const sub = e.type === "wc" ? "QR code / mobile wallet" : "Browser wallet extension";
        return '<button class="wm-item" type="button" role="menuitem" data-wm-entry="' + i + '"' + (state.busy ? ' disabled' : '') + '>' +
          '<span class="wm-ic">' + iconHtml(e) + '</span>' +
          '<span class="wm-item-meta">' + escAttr(e.name) + '<small>' + sub + '</small></span>' +
          (e.type === "wc" ? '<span class="wm-tag">QR</span>' : '') +
        '</button>';
      }).join("");
      let mobileHtml = "";
      if (isMobile()) {
        mobileHtml = '<div class="wm-mobile"><div class="wm-mobile-title">Open this page in your wallet app</div>' +
          mobileLinks().map((m) => '<a class="wm-item" href="' + escAttr(m.href) + '" target="_blank" rel="noopener">' +
            '<span class="wm-ic">' + genericIcon() + '</span>' +
            '<span class="wm-item-meta">' + escAttr(m.name) + '<small>' + escAttr(m.sub) + '</small></span>' +
          '</a>').join("") +
          '</div>';
      }
      bodyEl.innerHTML = html + mobileHtml +
        (state.busy ? '<div class="wm-busy">' + escAttr(state.busyText || "Waiting for your wallet…") + '</div>' : "") +
        (state.error ? '<div class="wm-err">' + escAttr(state.error) + '</div>' : "") +
        '<div class="wm-note">BELIEF only reads public on-chain data. It never asks for a seed phrase, private key, or signature.</div>';
      bodyEl.querySelectorAll("[data-wm-entry]").forEach((b) => {
        b.addEventListener("click", () => {
          const e = listEntries()[Number(b.dataset.wmEntry)];
          if (e) connectEntry(e);
        });
      });
    }
    if (state.view === "main" && acct) {
      const cp = bodyEl.querySelector('[data-wm="copy"]');
      if (cp) cp.addEventListener("click", () => copyText(acct, cp));
      const sw = bodyEl.querySelector('[data-wm="switch"]');
      if (sw) sw.addEventListener("click", switchWallet);
      const dc = bodyEl.querySelector('[data-wm="disconnect"]');
      if (dc) dc.addEventListener("click", async () => { await window.BeliefWallet.disconnect(); closeMenu(); });
    }
  }

  async function copyText(txt, btn) {
    try { await navigator.clipboard.writeText(txt); }
    catch (e) {
      try {
        const ta = document.createElement("textarea");
        ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
      } catch (e2) {}
    }
    if (btn) { const old = btn.textContent; btn.textContent = "Copied"; setTimeout(() => { btn.textContent = old; }, 800); }
  }

  async function connectEntry(entry) {
    if (state.busy) return;
    state.busy = true;
    state.error = "";
    state.busyText = entry.type === "wc" ? "Loading WalletConnect…" : "Waiting for your wallet…";
    render();
    try {
      let acct;
      if (entry.type === "wc") {
        acct = await window.BeliefWallet.connectWalletConnect((msg) => { state.busyText = msg; render(); });
      } else {
        acct = await window.BeliefWallet.connect(entry.provider, entry);
      }
      if (!acct) throw new Error("No account returned.");
      state.busy = false;
      state.busyText = "";
      closeMenu();
    } catch (err) {
      state.busy = false;
      state.busyText = "";
      state.error = (err && err.message) ? err.message : "Wallet connection was cancelled.";
      render();
    }
  }

  async function switchWallet() {
    state.busy = true; state.error = ""; state.busyText = "Disconnecting…";
    render();
    try { await window.BeliefWallet.disconnect(); } catch (e) {}
    state.busy = false; state.busyText = "";
    state.view = "picker";
    render();
  }

  function openMenu(source) {
    state.source = source || "header";
    state.error = "";
    state.busy = false;
    state.busyText = "";
    state.view = currentAccount() ? "main" : "picker";
    state.open = true;
    panel.classList.add("on");
    scrim.classList.add("on");
    panel.setAttribute("aria-hidden", "false");
    refreshUI();
    render();
    const first = panel.querySelector("button:not(:disabled), a.wm-item");
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeMenu() {
    if (!panel) return;
    state.open = false;
    panel.classList.remove("on");
    scrim.classList.remove("on");
    panel.setAttribute("aria-hidden", "true");
    refreshUI();
  }

  function refreshUI() {
    const acct = currentAccount();
    const chip = document.getElementById("navWalletBtn");
    if (chip) {
      chip.textContent = acct ? shortAddrLocal(acct) : "Connect";
      chip.classList.toggle("connected", !!acct);
      chip.title = acct || "Connect a wallet";
      chip.setAttribute("aria-expanded", state.open ? "true" : "false");
    }
    ["connectBtn", "stConnectBtn", "flConnectBtn", "swConnectBtn"].forEach((id) => {
      const b = document.getElementById(id);
      if (!b) return;
      b.hidden = false;
      b.disabled = false;
      b.setAttribute("aria-haspopup", "menu");
      b.setAttribute("aria-expanded", state.open ? "true" : "false");
      if (acct) {
        b.textContent = shortAddrLocal(acct);
        b.classList.add("is-connected");
      } else {
        b.textContent = "Connect wallet";
        b.classList.remove("is-connected");
      }
    });
  }

  buildUI();
  const TRIGGERS = { navWalletBtn: "header", connectBtn: "claim", stConnectBtn: "stake", flConnectBtn: "flip", swConnectBtn: "swap" };
  document.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target.closest("#navWalletBtn,#connectBtn,#stConnectBtn,#flConnectBtn,#swConnectBtn") : null;
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (state.open) { closeMenu(); return; }
    openMenu(TRIGGERS[t.id] || "header");
  }, true);
  document.addEventListener("click", (e) => {
    if (!state.open) return;
    if (panel && panel.contains(e.target)) return;
    if (e.target && e.target.closest && e.target.closest("#navWalletBtn,#connectBtn,#stConnectBtn,#flConnectBtn,#swConnectBtn")) return;
    closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.open) closeMenu();
  });

  if (window.BeliefWallet) {
    window.BeliefWallet.onAccount((accts) => {
      const acct = accts && accts[0] ? accts[0] : null;
      if (acct) state.view = "main";
      else if (state.view === "main") state.view = "picker";
      refreshUI();
      if (state.open) render();
    });
    window.BeliefWallet.on("providersChanged", () => { if (state.open) render(); });
  }
  refreshUI();
})();

/* ==========================================================
   Announcements: public page + reactions + admin dashboard
   ========================================================== */
(function () {
  var EMOJIS = ["\u2764\uFE0F", "\uD83D\uDD25", "\uD83D\uDC4D", "\uD83D\uDE80", "\uD83D\uDE0D", "\uD83D\uDE02"];
  var annList = [];
  function visitorId() { return beliefVisitorId(); }
  function saveAnnCache() {
    try { beliefCachePublicValue("listAnnouncements", { ok: true, announcements: annList }, { visitorId: visitorId() }); } catch (e) {}
  }
  function fmtDate(v) {
    if (!v) return "";
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function annMsg(t, kind) {
    var el = document.getElementById("annMsg");
    if (!el) return;
    el.textContent = t || "";
    el.className = "msg" + (t ? " show " + (kind || "err") : "");
  }
  function hashAnnId() {
    var h = String(location.hash || "") + String(location.search || "");
    var m = /[?&]id=([^&]+)/.exec(h);
    if (!m) return "";
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  function reactRow(a) {
    var mine = a.myReaction || "";
    return '<div class="ann-reacts" data-ann-reacts="' + esc(a.id) + '">' + EMOJIS.map(function (em) {
      var c = (a.reactions && a.reactions[em]) || 0;
      return '<button type="button" class="ann-react' + (mine === em ? " mine" : "") + '" data-ann-react="' + esc(em) + '" data-ann-id="' + esc(a.id) + '" aria-pressed="' + (mine === em ? "true" : "false") + '" aria-label="React ' + esc(em) + '">' +
        '<span>' + em + '</span><span class="cnt">' + c + '</span></button>';
    }).join("") + '</div>';
  }
  function repliesHtml(a) {
    var reps = a.replies || [];
    return '<div class="ann-replies" data-ann-replies="' + esc(a.id) + '">' +
      (reps.length ? '<div class="ann-reply-list">' + reps.map(function (r) {
        return '<div class="ann-reply" data-ann-reply-id="' + esc(r.id) + '">' +
          '<span class="ann-reply-who">' + esc(r.name || "Guest") + '</span>' +
          '<span class="ann-reply-text">' + esc(r.text || "") + '</span>' +
          '<span class="ann-reply-time">' + esc(fmtDate(r.createdAt)) + (r.canEdit ? ' · <button type="button" class="ann-reply-edit" data-ann-reply-edit="' + esc(r.id) + '" data-ann-reply-ann="' + esc(a.id) + '">Edit</button>' : '') + '</span></div>';
      }).join("") + '</div>' : '') +
      '<div class="ann-reply-form" data-ann-reply-form="' + esc(a.id) + '">' +
        '<div class="ann-reply-row">' +
          '<input class="input ann-reply-name" type="text" maxlength="40" placeholder="Name (optional)" data-ann-reply-name="' + esc(a.id) + '">' +
          '<input class="input ann-reply-text" type="text" maxlength="500" placeholder="Write a reply…" data-ann-reply-text="' + esc(a.id) + '" enterkeyhint="send">' +
          '<button type="button" class="btn btn-sienna btn-sm" data-ann-reply-send="' + esc(a.id) + '">Reply</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function captureAnnDrafts(root) {
    var drafts = {}, focus = null;
    if (!root) return { drafts: drafts, focus: focus };
    root.querySelectorAll("[data-ann-reply-form]").forEach(function (f) {
      var id = f.getAttribute("data-ann-reply-form");
      var n = f.querySelector("[data-ann-reply-name]");
      var t = f.querySelector("[data-ann-reply-text]");
      var nv = n ? n.value : "", tv = t ? t.value : "";
      if (nv || tv) drafts[id] = { name: nv, text: tv };
    });
    var a = document.activeElement;
    if (a && root.contains(a) && a.matches && a.matches("[data-ann-reply-name],[data-ann-reply-text]")) {
      var f2 = a.closest("[data-ann-reply-form]");
      if (f2) focus = {
        annId: f2.getAttribute("data-ann-reply-form"),
        field: a.matches("[data-ann-reply-text]") ? "text" : "name",
        start: typeof a.selectionStart === "number" ? a.selectionStart : null,
        end: typeof a.selectionEnd === "number" ? a.selectionEnd : null
      };
    }
    return { drafts: drafts, focus: focus };
  }
  function restoreAnnDrafts(root, snap) {
    if (!root || !snap) return;
    Object.keys(snap.drafts || {}).forEach(function (id) {
      var f = root.querySelector('[data-ann-reply-form="' + String(id).replace(/"/g, '\\"') + '"]');
      if (!f) return;
      var d = snap.drafts[id];
      var n = f.querySelector("[data-ann-reply-name]");
      var t = f.querySelector("[data-ann-reply-text]");
      if (n && !n.value) n.value = d.name || "";
      if (t && !t.value) t.value = d.text || "";
    });
    var fo = snap.focus;
    if (fo && fo.annId != null) {
      var f2 = root.querySelector('[data-ann-reply-form="' + String(fo.annId).replace(/"/g, '\\"') + '"]');
      var el = f2 && f2.querySelector(fo.field === "name" ? "[data-ann-reply-name]" : "[data-ann-reply-text]");
      if (el) {
        try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
        if (fo.start != null && el.setSelectionRange) {
          try { el.setSelectionRange(fo.start, fo.end != null ? fo.end : fo.start); } catch (e3) {}
        }
      }
    }
  }
  var _annSig = "";
  var _annPaintedSig = "";
  var _annLastHl = "";
  var _homePaintedSig = "";
  function renderAnnouncements(highlightId) {
    var box = document.getElementById("annList");
    if (!box) return;
    if (!annList.length) {
      box.innerHTML = '<div class="token-empty">No announcements yet. Check back soon.</div>';
      _annPaintedSig = _annSig;
      return;
    }
    var snap = captureAnnDrafts(box);
    box.innerHTML = annList.map(function (a) {
      var hl = highlightId && String(a.id) === String(highlightId);
      return '<article class="ann-card' + (hl ? " hl" : "") + '" id="ann-' + esc(a.id) + '">' +
        '<div class="ann-head"><h2 class="ann-title">' + esc(a.title || "") + '</h2><span class="ann-date">' + esc(fmtDate(a.publishedAt)) + '</span></div>' +
        '<div class="ann-body">' + esc(a.content || "") + '</div>' +
        reactRow(a) + repliesHtml(a) +
      '</article>';
    }).join("");
    restoreAnnDrafts(box, snap);
    _annPaintedSig = _annSig;
    try { if (document.getElementById("homeAnnList")) renderHomeNews(); } catch (e) {}
    if (highlightId && String(highlightId) !== String(_annLastHl)) {
      _annLastHl = String(highlightId);
      var el = document.getElementById("ann-" + highlightId);
      if (el && el.scrollIntoView) setTimeout(function () { el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60);
    }
  }
  async function loadAnnouncements(opts) {
    opts = opts || {};
    var box = document.getElementById("annList");
    // Paint the last known announcements immediately (even before the network answers).
    if (!annList.length) {
      var cached = beliefReadStored("listAnnouncements");
      if (cached && cached.ok && Array.isArray(cached.announcements)) {
        annList = cached.announcements;
        _annSig = JSON.stringify(annList);
      }
    }
    if (box && !annList.length) box.innerHTML = '<div class="token-empty">Loading announcements…</div>';
    if (annList.length) {
      if (box && (_annPaintedSig !== _annSig || !box.querySelector(".ann-card"))) renderAnnouncements(hashAnnId());
      try { if (document.getElementById("homeAnnList")) renderHomeNews(); } catch (e0) {}
    }
    annMsg("");
    try {
      var r = await beliefPublicRead("listAnnouncements", { visitorId: visitorId() }, { force: !!opts.force });
      if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t load announcements.");
      var next = r.announcements || [];
      var sig = JSON.stringify(next);
      if (sig === _annSig) {
        // Nothing changed: leave the rendered list and any open reply composer untouched.
        return;
      }
      // Don't wipe an inline reply edit that is currently in progress.
      var active = document.activeElement;
      if (annList.length && active && box && box.contains(active) && active.matches && active.matches(".ann-reply-edit-input")) return;
      _annSig = sig;
      annList = next;
      renderAnnouncements(hashAnnId());
      try { if (document.getElementById("homeAnnList")) renderHomeNews(); } catch (e2) {}
    } catch (e) {
      if (box && !annList.length) box.innerHTML = '<div class="token-empty">Couldn’t load announcements. Pull to refresh or try again.</div>';
      if (!annList.length) annMsg((e && e.message) || "Couldn’t load announcements.");
    }
  }
  var reactBusy = {};
  document.addEventListener("click", async function (e) {
    var btn = e.target && e.target.closest ? e.target.closest("[data-ann-react]") : null;
    if (!btn) return;
    var id = btn.dataset.annId, emoji = btn.dataset.annReact;
    var ann = null;
    for (var i = 0; i < annList.length; i++) if (String(annList[i].id) === String(id)) { ann = annList[i]; break; }
    if (!ann) return;
    // Instant local update (optimistic): flip the count right away, then confirm with the backend.
    var prev = JSON.parse(JSON.stringify({ reactions: ann.reactions || {}, myReaction: ann.myReaction || "" }));
    var counts = ann.reactions || (ann.reactions = {});
    var mine = ann.myReaction || "";
    if (mine === emoji) { counts[emoji] = Math.max(0, (counts[emoji] || 0) - 1); ann.myReaction = ""; }
    else {
      if (mine && counts[mine]) counts[mine] = Math.max(0, counts[mine] - 1);
      counts[emoji] = (counts[emoji] || 0) + 1;
      ann.myReaction = emoji;
    }
    var wrap = btn.closest("[data-ann-reacts]");
    if (wrap) wrap.outerHTML = reactRow(ann);
    if (reactBusy[id]) return; // one request at a time per announcement
    reactBusy[id] = true;
    try {
      var r = await jsonp({ action: "reactAnnouncement", announcementId: id, emoji: emoji, visitorId: visitorId() });
      if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t save your reaction.");
      var cur = ann;
      for (var j = 0; j < annList.length; j++) if (String(annList[j].id) === String(id)) { cur = annList[j]; cur.reactions = r.announcement.reactions; cur.myReaction = r.announcement.myReaction; cur.totalReactions = r.announcement.totalReactions; break; }
      saveAnnCache();
      document.querySelectorAll('[data-ann-reacts="' + String(id).replace(/"/g, '') + '"]').forEach(function (w2) { w2.outerHTML = reactRow(cur); });
    } catch (err) {
      // Roll back the optimistic change.
      ann.reactions = prev.reactions; ann.myReaction = prev.myReaction;
      document.querySelectorAll('[data-ann-reacts="' + String(id).replace(/"/g, '') + '"]').forEach(function (w3) { w3.outerHTML = reactRow(ann); });
      annMsg((err && err.message) || "Couldn’t save your reaction.");
    } finally { reactBusy[id] = false; }
  });
  // Replies
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var send = t.closest("[data-ann-reply-send]");
    if (!send) return;
    var rid = send.dataset.annReplySend;
    // Use the form the button sits in (the same announcement can be shown on the
    // home feed and on the Announcements page at once).
    var f = send.closest("[data-ann-reply-form]") || document.querySelector('[data-ann-reply-form="' + rid.replace(/"/g, '') + '"]');
    if (!f) return;
    var nameEl = f.querySelector("[data-ann-reply-name]");
    var textEl = f.querySelector("[data-ann-reply-text]");
    var text = (textEl ? textEl.value : "").trim();
    if (!text) { annMsg("Write a reply first."); if (textEl) textEl.focus(); return; }
    send.disabled = true; send.textContent = "Posting…";
    try {
      var r = await jsonp({ action: "replyAnnouncement", announcementId: rid, text: text, name: (nameEl ? nameEl.value : "").trim(), visitorId: visitorId() });
      if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t post your reply.");
      for (var i = 0; i < annList.length; i++) if (String(annList[i].id) === String(rid)) { annList[i] = r.announcement; break; }
      _annSig = JSON.stringify(annList);
      if (textEl) textEl.value = "";
      saveAnnCache();
      annMsg("");
      try { if (document.getElementById("homeAnnList")) renderHomeNews(); } catch (eR) {}
      renderAnnouncements("");
    } catch (err) {
      annMsg((err && err.message) || "Couldn’t post your reply.");
      send.disabled = false; send.textContent = "Post reply";
    }
  });
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var ed = t.closest("[data-ann-reply-edit]");
    if (!ed) return;
    var row = ed.closest(".ann-reply");
    if (!row) return;
    var annId = ed.dataset.annReplyAnn, replyId = ed.dataset.annReplyEdit;
    var textSpan = row.querySelector(".ann-reply-text");
    if (row.querySelector(".ann-reply-edit-input")) return; // already editing
    var current = textSpan ? textSpan.textContent : "";
    var inp = document.createElement("input");
    inp.className = "input ann-reply-edit-input";
    inp.type = "text"; inp.maxLength = 500; inp.value = current;
    inp.style.cssText = "flex:1;min-width:0;padding:6px 9px;font-size:13px";
    var save = document.createElement("button");
    save.type = "button"; save.className = "btn btn-sienna btn-sm"; save.textContent = "Save";
    var cancel = document.createElement("button");
    cancel.type = "button"; cancel.className = "btn btn-ghost btn-sm"; cancel.textContent = "Cancel";
    if (textSpan) textSpan.style.display = "none";
    ed.style.display = "none";
    row.appendChild(inp); row.appendChild(save); row.appendChild(cancel);
    inp.focus();
    cancel.addEventListener("click", function () { inp.remove(); save.remove(); cancel.remove(); if (textSpan) textSpan.style.display = ""; ed.style.display = ""; });
    save.addEventListener("click", async function () {
      var val = (inp.value || "").trim();
      if (!val) { annMsg("Reply cannot be empty."); inp.focus(); return; }
      save.disabled = true; save.textContent = "Saving…";
      try {
        var r = await jsonp({ action: "editAnnouncementReply", replyId: replyId, text: val, visitorId: visitorId() });
        if (!r || !r.ok) throw new Error((r && r.error) || "Couldn’t update your reply.");
        for (var i = 0; i < annList.length; i++) if (String(annList[i].id) === String(annId)) { annList[i] = r.announcement; break; }
        _annSig = JSON.stringify(annList);
        saveAnnCache();
        annMsg("");
        renderAnnouncements("");
        try { if (document.getElementById("homeAnnList")) renderHomeNews(); } catch (eH) {}
      } catch (err) {
        annMsg((err && err.message) || "Couldn’t update your reply.");
        save.disabled = false; save.textContent = "Save";
      }
    });
    inp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); save.click(); } if (ev.key === "Escape") cancel.click(); });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    var el = e.target;
    if (!el || !el.matches || !el.matches("[data-ann-reply-text]")) return;
    e.preventDefault();
    var rid = el.getAttribute("data-ann-reply-text");
    var btn = document.querySelector('[data-ann-reply-send="' + rid.replace(/"/g, '') + '"]');
    if (btn) btn.click();
  });
  function renderHomeNews() {
    var box = document.getElementById("homeAnnList");
    if (!box) return;
    if (!annList.length) { box.innerHTML = '<div class="token-empty">No announcements yet.</div>'; _homePaintedSig = _annSig; return; }
    var snap = captureAnnDrafts(box);
    box.innerHTML = annList.slice(0, 3).map(function (a) {
      return '<article class="ann-card">' +
        '<div class="ann-head"><h2 class="ann-title">' + esc(a.title || "") + '</h2><span class="ann-date">' + esc(fmtDate(a.publishedAt)) + '</span></div>' +
        '<div class="ann-body">' + esc(a.content || "") + '</div>' +
        reactRow(a) + repliesHtml(a) +
      '</article>';
    }).join("");
    restoreAnnDrafts(box, snap);
    _homePaintedSig = _annSig;
  }
  function loadHomeNews(force) {
    var box = document.getElementById("homeAnnList");
    if (!box) return Promise.resolve();
    if (!annList.length) {
      var cached = beliefReadStored("listAnnouncements");
      if (cached && cached.ok && Array.isArray(cached.announcements)) {
        annList = cached.announcements;
        _annSig = JSON.stringify(annList);
      }
    }
    if (annList.length) {
      if (_homePaintedSig !== _annSig || !box.querySelector(".ann-card")) renderHomeNews();
    } else box.innerHTML = '<div class="token-empty">Loading announcements…</div>';
    return beliefPublicRead("listAnnouncements", { visitorId: visitorId() }, { force: !!force }).then(function (r) {
      if (r && r.ok) {
        var next = r.announcements || [];
        var sig = JSON.stringify(next);
        if (sig !== _annSig) {
          var active = document.activeElement;
          if (annList.length && active && box.contains(active) && active.matches && active.matches(".ann-reply-edit-input")) return;
          _annSig = sig;
          annList = next;
          if (typeof renderAnnouncements === "function" && document.getElementById("annList") && currentRoute === "announcements") renderAnnouncements(hashAnnId());
          renderHomeNews();
        }
      } else if (box && !annList.length) box.innerHTML = '<div class="token-empty">Couldn’t load announcements.</div>';
    }).catch(function () {
      if (box && !annList.length) box.innerHTML = '<div class="token-empty">Couldn’t load announcements.</div>';
    });
  }
  window.__homeNewsLoad = loadHomeNews;
  window.__announcementsOnShow = loadAnnouncements;
  window.__annRefresh = loadAnnouncements;
  window.__announcementsRefresh = loadAnnouncements;
  // Boot already painted the route before this block ran, so load now if needed.
  if (typeof currentRoute !== "undefined" && currentRoute === "announcements") loadAnnouncements();
  if (typeof currentRoute !== "undefined" && currentRoute === "home") loadHomeNews();

  /* ---------- Admin dashboard ---------- */
  var adAnns = [];
  var editingId = "";
  function adAnnMsg(t, kind) {
    var el = document.getElementById("adAnnMsg");
    if (!el) return;
    el.textContent = t || "";
    el.className = "msg" + (t ? " show " + (kind || "ok") : "");
  }
  function adAnnReset() {
    editingId = "";
    var id = document.getElementById("adAnnId"); if (id) id.value = "";
    var t = document.getElementById("adAnnTitle"); if (t) t.value = "";
    var c = document.getElementById("adAnnContent"); if (c) c.value = "";
    var s = document.getElementById("adAnnStatus"); if (s) s.value = "draft";
    adAnnMsg("");
  }
  function renderAdAnns() {
    var box = document.getElementById("adAnnList");
    if (!box) return;
    var tabCount = document.getElementById("adAnnCountTab");
    if (tabCount) tabCount.textContent = adAnns.length ? "(" + adAnns.length + ")" : "";
    if (!adAnns.length) { box.innerHTML = '<span class="copy-hint">No announcements yet. Write one above and save.</span>'; return; }
    box.innerHTML = adAnns.map(function (a) {
      var reacts = EMOJIS.map(function (em) {
        var c = (a.reactions && a.reactions[em]) || 0;
        return '<span style="white-space:nowrap">' + em + ' ' + c + '</span>';
      }).join(" &nbsp; ");
      var st = String(a.status || "draft").toLowerCase();
      return '<div class="ann-admin-row" data-ann-row="' + esc(a.id) + '">' +
        '<div style="flex:1;min-width:220px">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>' + esc(a.title || "") + '</b><span class="ann-badge ' + esc(st) + '">' + esc(st) + '</span></div>' +
          '<div class="copy-hint" style="margin-top:4px">' + esc(fmtDate(a.publishedAt || a.createdAt)) + (a.pushedAt ? " · push sent " + esc(fmtDate(a.pushedAt)) : "") + '</div>' +
          '<div class="copy-hint" style="margin-top:4px">Reactions: ' + reacts + ' · total ' + (a.totalReactions || 0) + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-ann-edit="' + esc(a.id) + '">Edit</button>' +
          (st === "published" ? '' : '<button class="btn btn-sienna btn-sm" type="button" data-ann-publish="' + esc(a.id) + '">Publish</button>') +
          '<button class="btn btn-ghost btn-sm" type="button" data-ann-del="' + esc(a.id) + '">Delete</button>' +
        '</div>' +
      '</div>';
    }).join("");
  }
  async function adAnnLoad() {
    var box = document.getElementById("adAnnList");
    if (box && !adAnns.length) box.innerHTML = '<span class="copy-hint">Loading…</span>';
    try {
      var r = await adminApi({ action: "adminListAnnouncements" });
      if (!r || !r.ok) { adAnnMsg((r && r.error) || "Couldn’t load announcements.", "err"); return; }
      adAnns = r.announcements || [];
      renderAdAnns();
    } catch (e) { adAnnMsg((e && e.message) || "Couldn’t load announcements.", "err"); }
  }
  async function adAnnSave() {
    var title = (document.getElementById("adAnnTitle").value || "").trim();
    var content = (document.getElementById("adAnnContent").value || "").trim();
    var status = document.getElementById("adAnnStatus").value || "draft";
    if (!title) { adAnnMsg("Title is required.", "err"); return; }
    if (!content) { adAnnMsg("Content is required.", "err"); return; }
    var btn = document.getElementById("adAnnSaveBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
    try {
      var payload = { action: "adminSaveAnnouncement", id: editingId || "", announcement: { title: title, content: content, status: status } };
      var r = await adminApi(payload);
      if (!r || !r.ok) { adAnnMsg((r && r.error) || "Couldn’t save the announcement.", "err"); return; }
      var msg;
      if (r.push && r.push.ok) msg = (r.push.total || 0) > 0 ? ("Saved and published — notification sent to " + (r.push.sent || 0) + " of " + (r.push.total || 0) + " device" + ((r.push.total || 0) === 1 ? "" : "s") + ".") : "Saved and published. No push subscribers yet — visitors must tap the 🔔 bell to enable notifications.";
      else if (r.push && r.push.error) msg = "Saved and published, but push failed: " + r.push.error;
      else msg = (status === "published" ? "Saved and published." : "Saved as draft.");
      adAnnReset();
      adAnnMsg(msg, "ok");
      await adAnnLoad();
    } catch (e) { adAnnMsg((e && e.message) || "Couldn’t save the announcement.", "err"); }
    finally { if (btn) { btn.disabled = false; btn.textContent = "Save announcement"; } }
  }
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var edit = t.closest("[data-ann-edit]");
    if (edit) {
      var a = adAnns.find(function (x) { return String(x.id) === edit.dataset.annEdit; });
      if (!a) return;
      editingId = a.id;
      document.getElementById("adAnnId").value = a.id;
      document.getElementById("adAnnTitle").value = a.title || "";
      document.getElementById("adAnnContent").value = a.content || "";
      document.getElementById("adAnnStatus").value = String(a.status || "draft").toLowerCase() === "published" ? "published" : "draft";
      adAnnMsg("Editing — make changes and press Save announcement.", "ok");
      return;
    }
    var pub = t.closest("[data-ann-publish]");
    if (pub) {
      var a2 = adAnns.find(function (x) { return String(x.id) === pub.dataset.annPublish; });
      if (!a2) return;
      pub.disabled = true; pub.textContent = "Publishing…";
      try {
        var r = await adminApi({ action: "adminSaveAnnouncement", id: a2.id, announcement: { title: a2.title, content: a2.content, status: "published" } });
        if (r && r.ok) {
          var pubMsg;
          if (r.push && r.push.ok) pubMsg = (r.push.total || 0) > 0 ? ("Published — notification sent to " + (r.push.sent || 0) + " of " + (r.push.total || 0) + " device" + ((r.push.total || 0) === 1 ? "" : "s") + ".") : "Published. No push subscribers yet — visitors must tap the 🔔 bell to enable notifications.";
          else if (r.push && r.push.error) pubMsg = "Published, but push failed: " + r.push.error;
          else pubMsg = "Published.";
          adAnnMsg(pubMsg, r.push && r.push.error ? "warn" : "ok");
        }
        else adAnnMsg((r && r.error) || "Couldn’t publish.", "err");
        await adAnnLoad();
      } catch (err) { adAnnMsg((err && err.message) || "Couldn’t publish.", "err"); }
      finally { pub.disabled = false; pub.textContent = "Publish"; }
      return;
    }
    var del = t.closest("[data-ann-del]");
    if (del) {
      if (!window.confirm("Delete this announcement? Its reactions will also be removed.")) return;
      del.disabled = true; del.textContent = "Deleting…";
      try {
        var rd = await adminApi({ action: "adminDeleteAnnouncement", id: del.dataset.annDel });
        if (rd && rd.ok) { adAnnMsg("Announcement deleted.", "ok"); if (editingId === del.dataset.annDel) adAnnReset(); }
        else adAnnMsg((rd && rd.error) || "Couldn’t delete.", "err");
        await adAnnLoad();
      } catch (err) { adAnnMsg((err && err.message) || "Couldn’t delete.", "err"); }
      return;
    }
    if (t.id === "adAnnSaveBtn") adAnnSave();
    else if (t.id === "adAnnNewBtn") adAnnReset();
    else if (t.id === "adAnnRefreshBtn") adAnnLoad();
  });
  window.__adAnnLoad = adAnnLoad;
})();

/* Manager announcements (reuses the announcements backend) */
(function () {
  var EMOJIS = ["\u2764\uFE0F", "\uD83D\uDD25", "\uD83D\uDC4D", "\uD83D\uDE80", "\uD83D\uDE0D", "\uD83D\uDE02"];
  var list = [];
  var editingId = "";
  function msg(t, kind) {
    var el = document.getElementById("mgAnnMsg");
    if (!el) return;
    el.textContent = t || "";
    el.className = "msg" + (t ? " show " + (kind || "ok") : "");
  }
  function fmt(v) {
    if (!v) return "";
    var d = new Date(v);
    return isNaN(d.getTime()) ? String(v) : d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function reset() {
    editingId = "";
    var t = document.getElementById("mgAnnTitle"); if (t) t.value = "";
    var c = document.getElementById("mgAnnContent"); if (c) c.value = "";
    var s = document.getElementById("mgAnnStatus"); if (s) s.value = "draft";
    msg("");
  }
  function render() {
    var box = document.getElementById("mgAnnList");
    if (!box) return;
    if (!list.length) { box.innerHTML = '<span class="copy-hint">No announcements yet. Write one above and save.</span>'; return; }
    box.innerHTML = list.map(function (a) {
      var reacts = EMOJIS.map(function (em) { return '<span style="white-space:nowrap">' + em + ' ' + (((a.reactions || {})[em]) || 0) + '</span>'; }).join(" &nbsp; ");
      var st = String(a.status || "draft").toLowerCase();
      return '<div class="ann-admin-row" data-mgann-row="' + esc(a.id) + '">' +
        '<div style="flex:1;min-width:220px">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>' + esc(a.title || "") + '</b><span class="ann-badge ' + esc(st) + '">' + esc(st) + '</span></div>' +
          '<div class="copy-hint" style="margin-top:4px">' + esc(fmt(a.publishedAt || a.createdAt)) + (a.pushedAt ? " · push sent " + esc(fmt(a.pushedAt)) : "") + '</div>' +
          '<div class="copy-hint" style="margin-top:4px">Reactions: ' + reacts + ' · total ' + (a.totalReactions || 0) + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-mgann-edit="' + esc(a.id) + '">Edit</button>' +
          (st === "published" ? '' : '<button class="btn btn-sienna btn-sm" type="button" data-mgann-publish="' + esc(a.id) + '">Publish</button>') +
          '<button class="btn btn-ghost btn-sm" type="button" data-mgann-del="' + esc(a.id) + '">Delete</button>' +
        '</div>' +
      '</div>';
    }).join("");
  }
  async function load() {
    var box = document.getElementById("mgAnnList");
    if (box && !list.length) box.innerHTML = '<span class="copy-hint">Loading…</span>';
    try {
      var r = await (window.__mgrApi || function () { return Promise.resolve({ ok: false, error: "Manager session not ready — reload and try again." }); })({ action: "adminListAnnouncements" });
      if (!r || !r.ok) { msg((r && r.error) || "Couldn’t load announcements.", "err"); return; }
      list = r.announcements || [];
      render();
    } catch (e) { msg((e && e.message) || "Couldn’t load announcements.", "err"); }
  }
  async function save() {
    var title = (document.getElementById("mgAnnTitle").value || "").trim();
    var content = (document.getElementById("mgAnnContent").value || "").trim();
    var status = document.getElementById("mgAnnStatus").value || "draft";
    if (!title) { msg("Title is required.", "err"); return; }
    if (!content) { msg("Content is required.", "err"); return; }
    var btn = document.getElementById("mgAnnSaveBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
    try {
      var r = await (window.__mgrApi || function () { return Promise.resolve({ ok: false, error: "Manager session not ready — reload and try again." }); })({ action: "adminSaveAnnouncement", id: editingId || "", announcement: { title: title, content: content, status: status } });
      if (!r || !r.ok) { msg((r && r.error) || "Couldn’t save the announcement.", "err"); return; }
      var text;
      if (r.push && r.push.ok) text = (r.push.total || 0) > 0 ? ("Saved and published — notification sent to " + (r.push.sent || 0) + " of " + (r.push.total || 0) + " device" + ((r.push.total || 0) === 1 ? "" : "s") + ".") : "Saved and published. No push subscribers yet — visitors must tap the 🔔 bell to enable notifications.";
      else if (r.push && r.push.error) text = "Saved and published, but push failed: " + r.push.error;
      else text = (status === "published" ? "Saved and published." : "Saved as draft.");
      reset();
      msg(text, "ok");
      await load();
    } catch (e) { msg((e && e.message) || "Couldn’t save the announcement.", "err"); }
    finally { if (btn) { btn.disabled = false; btn.textContent = "Save announcement"; } }
  }
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var edit = t.closest("[data-mgann-edit]");
    if (edit) {
      var a = list.find(function (x) { return String(x.id) === edit.dataset.mgannEdit; });
      if (!a) return;
      editingId = a.id;
      document.getElementById("mgAnnTitle").value = a.title || "";
      document.getElementById("mgAnnContent").value = a.content || "";
      document.getElementById("mgAnnStatus").value = String(a.status || "draft").toLowerCase() === "published" ? "published" : "draft";
      msg("Editing — make changes and press Save announcement.", "ok");
      return;
    }
    var pub = t.closest("[data-mgann-publish]");
    if (pub) {
      var a2 = list.find(function (x) { return String(x.id) === pub.dataset.mgannPublish; });
      if (!a2) return;
      pub.disabled = true; pub.textContent = "Publishing…";
      try {
        var r = await (window.__mgrApi || function () { return Promise.resolve({ ok: false, error: "Manager session not ready — reload and try again." }); })({ action: "adminSaveAnnouncement", id: a2.id, announcement: { title: a2.title, content: a2.content, status: "published" } });
        if (r && r.ok) msg(r.push && r.push.ok ? ("Published — notification sent to " + (r.push.sent || 0) + " device" + ((r.push.sent || 0) === 1 ? "" : "s") + ".") : "Published.", "ok");
        else msg((r && r.error) || "Couldn’t publish.", "err");
        await load();
      } catch (err) { msg((err && err.message) || "Couldn’t publish.", "err"); }
      finally { pub.disabled = false; pub.textContent = "Publish"; }
      return;
    }
    var del = t.closest("[data-mgann-del]");
    if (del) {
      if (!window.confirm("Delete this announcement? Its reactions will also be removed.")) return;
      del.disabled = true; del.textContent = "Deleting…";
      try {
        var rd = await (window.__mgrApi || function () { return Promise.resolve({ ok: false, error: "Manager session not ready — reload and try again." }); })({ action: "adminDeleteAnnouncement", id: del.dataset.mgannDel });
        if (rd && rd.ok) { msg("Announcement deleted.", "ok"); if (editingId === del.dataset.mgannDel) reset(); }
        else msg((rd && rd.error) || "Couldn’t delete.", "err");
        await load();
      } catch (err) { msg((err && err.message) || "Couldn’t delete.", "err"); }
      return;
    }
    if (t.id === "mgAnnSaveBtn") save();
    else if (t.id === "mgAnnNewBtn") reset();
    else if (t.id === "mgAnnRefreshBtn") load();
  });
  window.__mgrAnnLoad = load;
})();

/* Admin: all campaigns list + delete */
(function () {
  var list = [];
  function msg(t, kind) {
    var el = document.getElementById("adCampMsg");
    if (!el) return;
    el.textContent = t || "";
    el.className = "msg" + (t ? " show " + (kind || "ok") : "");
  }
  function fmt(v) { if (!v) return ""; var d = new Date(v); return isNaN(d.getTime()) ? String(v) : d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric" }); }
  function render() {
    var box = document.getElementById("adCampList");
    if (!box) return;
    if (!list.length) { box.innerHTML = '<span class="copy-hint">No campaigns yet.</span>'; return; }
    box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Created</th><th>Campaign</th><th>Manager</th><th>Status</th><th>Spots</th><th>Claims</th><th>Actions</th></tr></thead><tbody>' +
      list.map(function (c) {
        var st = String(c.status || "draft").toLowerCase();
        return '<tr>' +
          '<td class="time">' + esc(fmt(c.createdAt)) + '</td>' +
          '<td><b>' + esc(c.name || "") + '</b><div class="copy-hint" style="margin:0">#c/' + esc(c.slug || "") + '</div></td>' +
          '<td>' + esc(c.managerName || "—") + '</td>' +
          '<td><span class="ann-badge ' + (st === "live" ? "published" : "draft") + '">' + esc(st) + '</span></td>' +
          '<td>GTD ' + (c.gtdCount || 0) + ' · FCFS ' + (c.fcfsCount || 0) + '</td>' +
          '<td>' + (c.totalClaims || 0) + '</td>' +
          '<td><div class="row-actions"><button class="btn btn-ghost btn-sm" type="button" data-adcamp-del="' + esc(c.id) + '" data-adcamp-name="' + esc(c.name || "") + '">Delete</button></div></td>' +
        '</tr>';
      }).join("") + '</tbody></table></div>';
  }
  async function load() {
    var box = document.getElementById("adCampList");
    if (box && !list.length) box.innerHTML = '<span class="copy-hint">Loading…</span>';
    try {
      var r = await adminApi({ action: "adminListCampaigns" });
      if (!r || !r.ok) { msg((r && r.error) || "Couldn’t load campaigns.", "err"); return; }
      list = r.campaigns || [];
      render();
    } catch (e) { msg((e && e.message) || "Couldn’t load campaigns.", "err"); }
  }
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.id === "adCampRefreshBtn") { load(); return; }
    var del = t.closest("[data-adcamp-del]");
    if (!del) return;
    var name = del.dataset.adcampName || "this campaign";
    if (!window.confirm("Delete \"" + name + "\" and all of its claims? This cannot be undone.")) return;
    del.disabled = true; del.textContent = "Deleting…";
    try {
      var r = await adminApi({ action: "adminDeleteCampaign", id: del.dataset.adcampDel });
      if (r && r.ok) msg("Deleted \"" + name + "\"" + (r.removedClaims ? " and " + r.removedClaims + " claim(s)" : "") + ".", "ok");
      else msg((r && r.error) || "Couldn’t delete the campaign.", "err");
      await load();
    } catch (err) { msg((err && err.message) || "Couldn’t delete the campaign.", "err"); }
  });
  window.__adCampLoad = load;
})();

/* OpenSea welcome popup — shown to every new visitor (once per browser session,
   and again after 12h if dismissed). Skipped for users who already dismissed it
   in this session. Safe if localStorage is blocked (private mode). */
(function () {
  var pop = document.getElementById("osPop");
  if (!pop) return;
  var KEY = "belief_os_seen_v2";
  var SESSION_KEY = "belief_os_seen_session";
  function readLS(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function writeLS(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function readSS(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function writeSS(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  if (readSS(SESSION_KEY) === "1") return;
  var seen = readLS(KEY);
  if (seen && (Date.now() - Number(seen)) < 12 * 3600 * 1000) return;
  var url = (typeof CONFIG !== "undefined" && CONFIG.openseaUrl) || "https://opensea.io/collection/belief-faith-identity";
  var buy = document.getElementById("osPopBuy"); if (buy) buy.href = url;
  var timer = null;
  var shown = false;
  function hide() {
    if (!shown) return;
    pop.classList.remove("on");
    if (timer) { clearTimeout(timer); timer = null; }
    setTimeout(function () { pop.hidden = true; }, 260);
    writeLS(KEY, String(Date.now()));
    writeSS(SESSION_KEY, "1");
  }
  function show() {
    shown = true;
    pop.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { pop.classList.add("on"); }); });
    timer = setTimeout(hide, 12000);
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.id === "osPopClose" || t.id === "osPopLater" || t === pop) hide();
    if (t.id === "osPopBuy") setTimeout(hide, 300);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && pop.classList.contains("on")) hide(); });
  setTimeout(show, 900);
})();

/* Manager: post campaign to X — FREE method (no X API key, no cost).
   Opens X's own compose window with the write-up pre-filled; the manager
   presses "Post" on X. The paid API route is not used. */
(function () {
  function xMsg(text, kind) {
    try { if (window.__mgrMsg) window.__mgrMsg("cbDiscordMsg", text, kind || "ok"); } catch (e) {}
  }
  window.__beliefXIntentUrl = function (text) {
    return "https://twitter.com/intent/tweet?text=" + encodeURIComponent(String(text || "").slice(0, 280));
  };
  // Build the X write-up in the browser (same wording as the backend) so the
  // click can open X immediately without waiting for any network call.
  window.__beliefClientWriteup = function (c) {
    c = c || {};
    var site = "https://beliefnft.site";
    var link = site + "/c/" + encodeURIComponent(String(c.slug || c.id || ""));
    var tpl = String(c.postTemplate || "").trim();
    var tasks = Array.isArray(c.tasks) ? c.tasks : [];
    var gtd = Number(c.gtdCount) || 0, fcfs = Number(c.fcfsCount) || 0;
    if (tpl) {
      return tpl.replace(/\{name\}/gi, c.name || "").replace(/\{link\}/gi, link)
        .replace(/\{gtd\}/gi, String(gtd)).replace(/\{fcfs\}/gi, String(fcfs))
        .replace(/\{description\}/gi, c.description || "").slice(0, 280);
    }
    var xl = [];
    xl.push("\uD83C\uDF89 " + (c.name || "New giveaway") + " is LIVE!");
    if (c.description) xl.push(String(c.description).replace(/\s+/g, " ").slice(0, 80));
    var spots = [];
    if (gtd > 0) spots.push("GTD " + gtd);
    if (fcfs > 0) spots.push("FCFS " + fcfs);
    if (spots.length) xl.push("Spots: " + spots.join(" / "));
    if (tasks.length) xl.push("Tasks: " + tasks.map(function (t) { return String(t && t.label || "").trim(); }).filter(Boolean).join(" \u2022 ").slice(0, 120));
    xl.push("Enter here \u2192 " + link);
    var out = xl.join("\n");
    if (out.length > 280) out = out.slice(0, 277) + "...";
    return out;
  };
  // Try to put the campaign image on the clipboard so the manager can paste it
  // into the X composer (X's web intent cannot attach media itself).
  window.__beliefCopyImage = async function (imgUrl) {
    if (!imgUrl) return false;
    try {
      var res = await fetch(imgUrl, { mode: "cors" });
      if (!res.ok) return false;
      var blob = await res.blob();
      if (!/^image\//.test(blob.type || "")) return false;
      if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === "undefined") return false;
      var type = blob.type === "image/webp" ? "image/png" : blob.type;
      await navigator.clipboard.write([new ClipboardItem({ [type]: blob })]);
      return true;
    } catch (e) { return false; }
  };
  window.__beliefOpenXComposer = function (text) {
    var url = window.__beliefXIntentUrl(text);
    var w = null;
    try { w = window.open(url, "_blank"); } catch (e1) { w = null; }
    if (w) { try { w.opener = null; } catch (e2) {} return true; }
    // Popup blocked: send this tab straight to X so posting still takes one click.
    try { window.location.href = url; return true; } catch (e4) { return false; }
  };
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || t.id !== "cbPostXBtn") return;
    var camp = (window.__mgrEditingCampaignId && window.__mgrEditingCampaignId()) || "";
    if (!camp) { xMsg("Open a saved campaign first, then post to X.", "err"); return; }
    // Use the preloaded server write-up when ready, otherwise build it locally —
    // either way X opens synchronously inside the click (no black about:blank page).
    var text = window.__mgrPostText || "";
    if (!text) {
      var editing = null;
      try { editing = (window.__mgrEditingCampaign && window.__mgrEditingCampaign()) || null; } catch (e0) { editing = null; }
      if (editing) text = window.__beliefClientWriteup(editing);
    }
    if (!text) { xMsg("Couldn’t build the post text — press Auto write-up first.", "err"); return; }
    // Copy the campaign image to the clipboard first (so it can be pasted into X),
    // then open X. X's web intent only accepts text — the image is pasted with Ctrl+V.
    var campObj = null;
    try { campObj = (window.__mgrEditingCampaign && window.__mgrEditingCampaign()) || null; } catch (e0) { campObj = null; }
    var imgUrl = (campObj && campObj.logo) ? String(campObj.logo).trim() : "";
    if (imgUrl && imgUrl.indexOf("data:") === 0) imgUrl = location.origin + "/api/campaign-image?slug=" + encodeURIComponent((campObj && (campObj.slug || campObj.id)) || "");
    var finishOpen = function (imgCopied) {
      var opened = window.__beliefOpenXComposer(text);
      if (!opened) { xMsg("Couldn’t open X — press “Copy X post” and paste it into X.", "err"); return; }
      if (imgCopied) xMsg("X opened with your post. The campaign image is copied — press Ctrl+V (or paste) in the X composer to add it, then Post.", "ok");
      else if (imgUrl) xMsg("X opened with your post. Add the campaign image in X (download it from the campaign page if needed), then press Post.", "ok");
      else xMsg("Opening X with your post — press Post on X to publish (free, no API key).", "ok");
    };
    if (imgUrl) {
      window.__beliefCopyImage(imgUrl).then(finishOpen).catch(function () { finishOpen(false); });
    } else finishOpen(false);
  });
  // Manual posting: copy the exact write-up to the clipboard (paste into X / Discord).
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t || t.id !== "cbCopyXBtn") return;
    var camp = (window.__mgrEditingCampaignId && window.__mgrEditingCampaignId()) || "";
    if (!camp) { try { xMsg("Open a saved campaign first, then copy the post text.", "err"); } catch (err) {} return; }
    t.disabled = true; t.textContent = "Copying…";
    try {
      var r = await (window.__mgrApi || function () { return Promise.resolve({ ok: false, error: "Manager session not ready." }); })({ action: "managerCampaignPostText", campaignId: camp });
      if (r && r.ok && r.text) {
        try { await navigator.clipboard.writeText(r.text); }
        catch (err) {
          var ta = document.createElement("textarea"); ta.value = r.text; ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e2) {} ta.remove();
        }
        try { xMsg("Post text copied — paste it into X or Discord.", "ok"); } catch (err) {}
      } else { try { xMsg((r && r.error) || "Couldn’t build the post text.", "err"); } catch (err) {} }
    } catch (err) { try { xMsg((err && err.message) || "Couldn’t build the post text.", "err"); } catch (e3) {} }
    finally { t.disabled = false; t.textContent = "Copy X post"; }
  });
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t || t.id !== "cbResetTplBtn") return;
    var ta = document.getElementById("cbPostTemplate");
    if (ta) ta.value = "";
    var camp = (window.__mgrEditingCampaignId && window.__mgrEditingCampaignId()) || "";
    if (!camp) return;
    t.disabled = true; t.textContent = "Loading…";
    try {
      var r = await (window.__mgrApi || function () { return Promise.resolve({ ok: false }); })({ action: "managerCampaignPostText", campaignId: camp });
      var txt = (r && (r.defaultText || r.text)) || "";
      if (!txt && window.__beliefClientWriteup && window.__mgrEditingCampaign) {
        try { txt = window.__beliefClientWriteup(window.__mgrEditingCampaign() || {}); } catch (eC) {}
      }
      if (r && r.ok && txt && ta) {
        ta.value = txt; ta.rows = 8;
        window.__mgrPostText = txt;
        try { xMsg("Automatic write-up loaded — edit it if you want, then Save campaign.", "ok"); } catch (err) {}
      } else {
        try { xMsg((r && r.error) || "Couldn’t load the automatic write-up.", "err"); } catch (err) {}
      }
    } catch (err) { try { xMsg((err && err.message) || "Couldn’t load the automatic write-up.", "err"); } catch (e2) {} }
    finally { t.disabled = false; t.textContent = "Auto write-up"; }
  });
})();

/* PWA install prompt — shows only when the app is NOT already installed */
(function () {
  var pop = document.getElementById("installPop");
  if (!pop) return;
  var KEY = "belief_install_dismissed";
  var deferred = null;
  var isStandalone = false;
  try {
    isStandalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true || (document.referrer && document.referrer.indexOf("android-app://") === 0);
  } catch (e) {}
  if (isStandalone) return;
  function hide(mark) {
    pop.classList.remove("on");
    setTimeout(function () { pop.hidden = true; }, 260);
    if (mark) { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} }
  }
  function show() {
    if (isStandalone) return;
    pop.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { pop.classList.add("on"); }); });
  }
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var isAndroid = /android/i.test(navigator.userAgent);
  // Chrome / Edge / Android: native install prompt available
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    var btn = document.getElementById("installBtn");
    if (btn) btn.hidden = false;
    var steps = document.getElementById("installSteps");
    if (steps) steps.style.display = "none";
    show();
  });
  window.addEventListener("appinstalled", function () { isStandalone = true; hide(false); });
  // iOS Safari has no beforeinstallprompt — show manual steps once.
  if (isIOS && !deferred) {
    var dismissed = 0;
    try { dismissed = Number(localStorage.getItem(KEY) || 0); } catch (e) {}
    if (!dismissed || (Date.now() - dismissed) > 7 * 24 * 3600 * 1000) {
      setTimeout(function () {
        if (isStandalone || deferred) return;
        var btn = document.getElementById("installBtn");
        if (btn) btn.hidden = true;
        var steps = document.getElementById("installSteps");
        if (steps) {
          steps.innerHTML = "On iPhone: tap <b>Share</b> (□↑) at the bottom of Safari, then <b>Add to Home Screen</b> → <b>Add</b>.";
          steps.style.display = "block";
        }
        show();
      }, 2200);
    }
  }
  document.addEventListener("click", async function (e) {
    var t = e.target;
    if (!t) return;
    if (t.id === "installClose" || t.id === "installLater") { hide(true); return; }
    if (t.id === "installBtn" && deferred) {
      try {
        deferred.prompt();
        var choice = await deferred.userChoice;
        deferred = null;
        hide(true);
        if (choice && choice.outcome === "accepted") isStandalone = true;
      } catch (err) { hide(true); }
    }
  });
})();


/* marker-test */

/* Speed layer: dedupe concurrent identical reads for a very short window,
   never keep stale responses in localStorage. Writes clear the tiny memory cache. */
(function () {
  try {
    var orig = window.jsonp;
    if (typeof orig !== "function") return;
    var mem = new Map();
    var inflight = new Map();
    function keyOf(params) {
      var p = params || {};
      var keys = Object.keys(p).sort();
      return keys.map(function (k) { return k + "=" + String(p[k]); }).join("&");
    }
    function clearRead() { mem.clear(); }
    window.beliefClearReadCache = clearRead;
    window.jsonp = function (params, timeoutMs) {
      var a = params && params.action;
      var READ = { listPublicCampaigns: 1, listAnnouncements: 1, getSettings: 1, getCampaign: 1, stats: 1 };
      if (!READ[a]) {
        return orig(params, timeoutMs).then(function (r) { clearRead(); return r; }, function (err) { clearRead(); throw err; });
      }
      var k = keyOf(params);
      var hit = mem.get(k);
      if (hit && (Date.now() - hit.t) < 800) return Promise.resolve(hit.v);
      if (inflight.has(k)) return inflight.get(k);
      var p = orig(params, timeoutMs).then(function (r) {
        if (r && r.ok !== false) mem.set(k, { t: Date.now(), v: r });
        return r;
      });
      inflight.set(k, p);
      p.then(function () { inflight.delete(k); }, function () { inflight.delete(k); });
      return p;
    };
  } catch (e) {}
})();

/* Wallet type (EVM / Solana) chosen by the manager — always visible in the builder
   and enforced on the campaign page even when no NFT hold is required. */
(function () {
  var busy = false;
  function fixChainField() {
    var sel = document.getElementById("cbReqChain");
    if (!sel) return;
    var f = sel.closest(".field");
    if (!f) return;
    if (f.hidden || f.style.display === "none" || f.classList.contains("cbEvmOnly")) {
      f.hidden = false; f.style.display = ""; f.classList.remove("cbEvmOnly");
    }
    var lab = f.querySelector("label");
    if (lab && lab.textContent !== "Wallet type accepted (EVM or Solana)") lab.textContent = "Wallet type accepted (EVM or Solana)";
  }
  function fixCampaignBtn() {
    try {
      var camp = (window.cp && window.cp.camp) || null;
      var btn = document.getElementById("cpVerifyBtn");
      if (!camp || !btn) return;
      var min = Number(camp.reqMin) || 0, pts = Number(camp.reqPoints) || 0;
      var sol = String(camp.reqChain || "evm").toLowerCase() === "solana";
      var inp = document.getElementById("cpWallet") || document.getElementById("cpWalletInput");
      var ph = sol ? "Solana wallet address (e.g. 7xKX…)" : "EVM wallet address (0x…)";
      if (inp && inp.placeholder !== ph) inp.placeholder = ph;
      if (min === 0 && pts === 0) {
        var want = "Join raffle";
        if (btn.textContent !== want) btn.textContent = want;
      }
    } catch (e) {}
  }
  function run() {
    if (busy) return;
    busy = true;
    try { fixChainField(); fixCampaignBtn(); } finally { busy = false; }
  }
  var t = null;
  var mo = new MutationObserver(function () {
    if (busy || t) return;
    t = setTimeout(function () { t = null; run(); }, 160);
  });
  try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  document.addEventListener("click", function () { setTimeout(run, 60); }, true);
  setTimeout(run, 300);
})();

/* Manager winners tools: copy/download wallets (GTD / FCFS) + unapprove + re-pick */
(function () {
  var opts = { user: false, id: false };
  function api(params) {
    return (window.__mgrApi || function () { return Promise.resolve({ ok: false, error: "Manager session not ready." }); })(params);
  }
  function notify(msg, kind) {
    try {
      if (typeof mgrMsg === "function") { mgrMsg("mgrAdminMsg", msg, kind || "ok"); return; }
    } catch (e) {}
    alert(msg);
  }
  function extra(c) {
    var out = [];
    if (opts.user) out.push(c.discordUsername ? "@" + c.discordUsername : "");
    if (opts.id) out.push(c.discordId || "");
    return out;
  }
  function toText(list) {
    return list.map(function (c) {
      var parts = [c.wallet].concat(extra(c)).filter(function (x) { return x !== ""; });
      return parts.join(opts.user || opts.id ? "\t" : "\n");
    }).join("\n");
  }
  function toCsv(list) {
    var head = ["wallet"];
    if (opts.user) head.push("discord_username");
    if (opts.id) head.push("discord_id");
    var lines = [head.join(",")];
    list.forEach(function (c) {
      var row = ['"' + String(c.wallet || "").replace(/"/g, '""') + '"'];
      if (opts.user) row.push('"' + String(c.discordUsername || "").replace(/"/g, '""') + '"');
      if (opts.id) row.push('"' + String(c.discordId || "").replace(/"/g, '""') + '"');
      lines.push(row.join(","));
    });
    return lines.join("\n");
  }
  function download(name, text) {
    var blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); var ok = false;
      try { ok = document.execCommand("copy"); } catch (e2) {}
      ta.remove(); return ok;
    }
  }
  function campId() {
    var t = document.querySelector(".mgr-claims[data-camp-id]");
    return t ? t.getAttribute("data-camp-id") : "";
  }
  async function getWinners() {
    var id = campId();
    if (!id) { notify("Open a campaign's claims first.", "err"); return null; }
    var r = await api({ action: "managerWinnersList", campaignId: id });
    if (!r || !r.ok) { notify((r && r.error) || "Couldn't load winners.", "err"); return null; }
    return r;
  }
  function buildToolbar() {
    var wrap = document.createElement("div");
    wrap.className = "mgr-winners-tools";
    wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px;padding:10px 12px;border:1px solid rgba(255,255,255,.12);border-radius:12px";
    wrap.innerHTML =
      '<span style="font-family:var(--mono);font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;opacity:.7">Winners</span>' +
      '<label style="display:inline-flex;align-items:center;gap:5px;font-size:12px"><input type="checkbox" data-wt-user style="width:13px;height:13px;accent-color:#c8ff00"> Discord username</label>' +
      '<label style="display:inline-flex;align-items:center;gap:5px;font-size:12px"><input type="checkbox" data-wt-id style="width:13px;height:13px;accent-color:#c8ff00"> Discord ID</label>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-wt="copy-gtd">Copy GTD wallets</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-wt="copy-fcfs">Copy FCFS wallets</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-wt="csv-gtd">Download GTD CSV</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-wt="csv-fcfs">Download FCFS CSV</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-wt="repick-gtd">Re-pick GTD</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-wt="repick-fcfs">Re-pick FCFS</button>';
    wrap.addEventListener("change", function (e) {
      var t = e.target;
      if (t.matches("[data-wt-user]")) opts.user = t.checked;
      if (t.matches("[data-wt-id]")) opts.id = t.checked;
    });
    wrap.addEventListener("click", async function (e) {
      var b = e.target.closest("[data-wt]");
      if (!b) return;
      var act = b.getAttribute("data-wt");
      b.disabled = true;
      try {
        if (act.indexOf("repick-") === 0) {
          var tier = act === "repick-gtd" ? "gtd" : "fcfs";
          var cnt = window.prompt("How many " + tier.toUpperCase() + " winners to pick? (current " + tier.toUpperCase() + " winners will be released back to the pool)", "1");
          if (cnt === null) return;
          var n = Math.max(1, parseInt(cnt, 10) || 1);
          if (!campId()) { notify("Open a campaign's claims first.", "err"); return; }
          var rr = await api({ action: "managerRepickWinners", campaignId: campId(), tier: tier, count: n });
          if (rr && rr.ok) {
            notify("Picked " + rr.pickedCount + " " + tier.toUpperCase() + " winner(s)" + (rr.released ? " (released " + rr.released + " previous)" : "") + ".", "ok");
            if (window.__mgrClaimsSoftRefresh) { try { await window.__mgrClaimsSoftRefresh(); } catch (e) {} }
          }
          else notify((rr && rr.error) || "Couldn't re-pick winners.", "err");
          return;
        }
        var w = await getWinners();
        if (!w) return;
        var list = act.indexOf("gtd") >= 0 ? w.gtd : w.fcfs;
        if (!list.length) { notify("No approved " + (act.indexOf("gtd") >= 0 ? "GTD" : "FCFS") + " winners yet.", "err"); return; }
        if (act.indexOf("csv-") === 0) {
          download("belief-" + (act.indexOf("gtd") >= 0 ? "gtd" : "fcfs") + "-winners.csv", toCsv(list));
          notify("CSV downloaded (" + list.length + " wallets).", "ok");
        } else {
          var ok = await copyText(toText(list));
          notify(ok ? ("Copied " + list.length + " " + (act.indexOf("gtd") >= 0 ? "GTD" : "FCFS") + " wallet" + (list.length === 1 ? "" : "s") + ".") : "Couldn't copy.", ok ? "ok" : "err");
        }
      } catch (err) { notify((err && err.message) || "Something went wrong.", "err"); }
      finally { b.disabled = false; }
    });
    return wrap;
  }
  function enhance() {
    var table = document.querySelector(".mgr-claims[data-camp-id]");
    if (table && !table.previousElementSibling?.classList?.contains("mgr-winners-tools")) {
      table.parentNode.insertBefore(buildToolbar(), table);
    }
    // Add "Unapprove" buttons to approved rows.
    document.querySelectorAll(".mgr-claims tr").forEach(function (tr) {
      if (tr.getAttribute("data-wt-done")) return;
      var txt = tr.textContent || "";
      if (!/approved/i.test(txt)) return;
      var actBtn = tr.querySelector("[data-claim-act]");
      if (!actBtn) return;
      tr.setAttribute("data-wt-done", "1");
      // Native Unapprove buttons are rendered by the claims table now.
      if (tr.querySelector("[data-wt-unapprove]")) return;
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "btn btn-ghost btn-sm"; btn.textContent = "Unapprove"; btn.style.marginLeft = "6px";
      btn.setAttribute("data-wt-unapprove", "1");
      btn.addEventListener("click", async function () {
        var id = actBtn.dataset.claimId;
        if (!id) return;
        btn.disabled = true; btn.textContent = "…";
        var r = await api({ action: "managerUnapproveClaim", campaignId: campId(), claimId: id });
        if (r && r.ok) {
          notify("Winner unapproved and returned to the pool.", "ok");
          if (window.__mgrClaimsSoftRefresh) { try { await window.__mgrClaimsSoftRefresh(); } catch (e) {} }
        }
        else { notify((r && r.error) || "Couldn't unapprove.", "err"); btn.disabled = false; btn.textContent = "Unapprove"; }
      });
      actBtn.parentNode.appendChild(btn);
    });
  }
  var tmr = null;
  var mo = new MutationObserver(function () { if (tmr) return; tmr = setTimeout(function () { tmr = null; enhance(); }, 180); });
  try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  document.addEventListener("click", function () { if (tmr) return; tmr = setTimeout(function () { tmr = null; enhance(); }, 200); }, true);
})();

/* ==========================================================
   Real-time sync — polls backend data while the page is open so
   manager/dashboard changes appear without a manual refresh.
   ========================================================== */
(function beliefRealtimeSync() {
  var busy = false, ticks = 0;
  async function tick() {
    if (document.hidden || busy) return;
    busy = true;
    ticks++;
    try {
      if (typeof loadSettings === "function") {
        try { await loadSettings(); } catch (e) {}
      }
      if (typeof window.__tickerRefresh === "function") { try { window.__tickerRefresh(); } catch (e) {} }
      if (currentRoute === "home") {
        if (typeof window.__homeLiveRefresh === "function") { try { await window.__homeLiveRefresh(); } catch (e) {} }
        if (typeof window.__homeCampaignsRefresh === "function") { try { await window.__homeCampaignsRefresh(); } catch (e) {} }
        if (typeof window.__homeNewsLoad === "function") { try { window.__homeNewsLoad(); } catch (e) {} }
      } else if (currentRoute === "claim") {
        if (typeof window.__claimSoftRefresh === "function") { try { await window.__claimSoftRefresh(); } catch (e) {} }
      } else if (currentRoute === "campaigns") {
        if (typeof window.__campaignsOnShow === "function") { try { await window.__campaignsOnShow(); } catch (e) {} }
      } else if (currentRoute === "campaign") {
        if (typeof window.__campaignSoftRefresh === "function") { try { await window.__campaignSoftRefresh(); } catch (e) {} }
      } else if (currentRoute === "announcements") {
        if (typeof window.__announcementsRefresh === "function") { try { await window.__announcementsRefresh(); } catch (e) {} }
      } else if (currentRoute === "myclaims") {
        if (ticks % 3 === 0 && typeof window.__myclaimsOnShow === "function") { try { window.__myclaimsOnShow(); } catch (e) {} }
      } else if (currentRoute === "activity") {
        if (ticks % 3 === 0 && typeof window.__activityOnShow === "function") { try { window.__activityOnShow(); } catch (e) {} }
      }
    } finally {
      busy = false;
    }
  }
  setInterval(tick, 8000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(); });
  window.addEventListener("focus", function () { tick(); });
  window.addEventListener("online", function () { tick(); });
  window.__beliefRealtimeSync = tick;
})();
