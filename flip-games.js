/* ==========================================================
   BELIEF — Flip page games + outcome ring (front-end only)
   Every game calls the same on-chain flip (FlipVault V5 flipMixed):
   win an NFT, win 3/6/9/12/15 points, or lose. The game you pick
   only changes how the outcome is shown.
   ========================================================== */
(function flipGamesInit() {
  var STYLE = ''
    + '.flg-tabs{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:0 auto 14px;max-width:520px;position:relative;z-index:5}'
    + '.flg-tab{appearance:none;border:1px solid rgba(14,26,36,.12);background:#fff;color:var(--ink);font-family:var(--body);font-weight:700;font-size:12.5px;padding:9px 14px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;box-shadow:var(--shadow-sm);transition:transform .18s cubic-bezier(.2,.8,.2,1),background .18s ease,color .18s ease,border-color .18s ease}'
    + '.flg-tab:hover{transform:translateY(-1px);border-color:var(--ink)}'
    + '.flg-tab.on{background:var(--ink);color:#fff;border-color:var(--ink)}'
    + '.flg-tab svg{width:14px;height:14px}'
    + '.flg-ring{position:absolute;inset:-34px;pointer-events:none;z-index:4}'
    + '.flg-badge{position:absolute;left:50%;top:50%;display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:999px;background:#fff;border:1px solid rgba(14,26,36,.10);box-shadow:var(--shadow-sm);font-family:var(--body);font-weight:800;font-size:10.5px;color:var(--ink);white-space:nowrap;transform:translate(-50%,-50%);transition:transform .2s ease,box-shadow .2s ease,background .2s ease}'
    + '.flg-badge b{font-family:var(--mono);font-weight:700;font-size:10px;color:var(--muted)}'
    + '.flg-badge.nft{background:var(--lime);border-color:transparent}'
    + '.flg-badge.pts{background:#fff}'
    + '.flg-badge.lose{background:#F1F3F0;color:var(--muted)}'
    + '.flg-badge.hit{transform:translate(-50%,-50%) scale(1.22);box-shadow:0 10px 26px -10px rgba(14,26,36,.5);z-index:6}'
    + '.flg-layers{position:absolute;inset:0;z-index:3;pointer-events:none}'
    + '.flg-layer{position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:none}'
    + '.flg-coinwrap.game-cards .flg-card{pointer-events:auto}'
    + '.flg-coinwrap.game-wheel .flg-layer.wheel,.flg-coinwrap.game-box .flg-layer.box,.flg-coinwrap.game-cards .flg-layer.cards{display:flex}'
    + '.flg-coinwrap.game-wheel #flCoin,.flg-coinwrap.game-box #flCoin,.flg-coinwrap.game-cards #flCoin{visibility:hidden}'
    + '.flg-wheel{width:190px;height:190px;border-radius:50%;position:relative;border:6px solid #fff;box-shadow:0 20px 40px -18px rgba(14,26,36,.55);transition:transform 2.6s cubic-bezier(.12,.72,.12,1)}'
    + '.flg-wheel::after{content:"";position:absolute;left:50%;top:-14px;transform:translateX(-50%);border-left:9px solid transparent;border-right:9px solid transparent;border-top:16px solid var(--ink);filter:drop-shadow(0 2px 2px rgba(0,0,0,.25))}'
    + '.flg-wheel-hub{position:absolute;left:50%;top:50%;width:38px;height:38px;border-radius:50%;transform:translate(-50%,-50%);background:#fff;box-shadow:0 4px 10px rgba(14,26,36,.3);display:grid;place-items:center;font-family:var(--display);font-weight:700;font-size:17px;color:var(--ink)}'
    + '.flg-wheel-label{position:absolute;left:50%;top:50%;font-family:var(--body);font-weight:800;font-size:9.5px;color:#0E1A24;white-space:nowrap;transform-origin:0 0}'
    + '.flg-box{width:132px;height:132px;border-radius:26px;background:linear-gradient(160deg,#16242F,#0E1A24);box-shadow:0 22px 44px -18px rgba(14,26,36,.6),inset 0 1px 0 rgba(255,255,255,.12);display:grid;place-items:center;position:relative;transition:transform .3s cubic-bezier(.2,.8,.2,1)}'
    + '.flg-box svg{width:58px;height:58px}'
    + '.flg-box.shake{animation:flgShake .5s ease-in-out 2}'
    + '@keyframes flgShake{0%,100%{transform:rotate(0) translateY(0)}20%{transform:rotate(-6deg) translateY(-6px)}40%{transform:rotate(5deg) translateY(0)}60%{transform:rotate(-4deg) translateY(-4px)}80%{transform:rotate(3deg) translateY(0)}}'
    + '.flg-box.open{transform:scale(1.08) rotate(0)}'
    + '.flg-box-res{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.4);opacity:0;font-family:var(--display);font-weight:700;font-size:26px;color:#fff;transition:transform .35s cubic-bezier(.2,1.4,.4,1),opacity .25s ease;pointer-events:none}'
    + '.flg-box.open .flg-box-res{opacity:1;transform:translate(-50%,-50%) scale(1)}'
    + '.flg-cards{display:flex;gap:10px;align-items:center;justify-content:center}'
    + '.flg-card{width:74px;height:104px;border-radius:14px;position:relative;cursor:pointer;perspective:600px;transition:transform .2s cubic-bezier(.2,.8,.2,1)}'
    + '.flg-card:hover{transform:translateY(-5px)}'
    + '.flg-card-in{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.2,.8,.2,1)}'
    + '.flg-card.flipped .flg-card-in{transform:rotateY(180deg)}'
    + '.flg-card-face{position:absolute;inset:0;border-radius:14px;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:grid;place-items:center;box-shadow:0 14px 26px -14px rgba(14,26,36,.5)}'
    + '.flg-card-back{background:linear-gradient(160deg,#16242F,#0E1A24);color:var(--lime);font-family:var(--display);font-weight:700;font-size:22px}'
    + '.flg-card-front{background:#fff;border:1px solid rgba(14,26,36,.10);transform:rotateY(180deg);flex-direction:column;gap:2px;font-family:var(--body);font-weight:800;font-size:11px;color:var(--ink);text-align:center;padding:6px}'
    + '.flg-card-front b{font-size:14px;font-family:var(--display)}'
    + '.flg-card.picked{outline:2px solid var(--lime-deep);outline-offset:3px;border-radius:14px}'
    + '@media(max-width:520px){.flg-ring{inset:-22px}.flg-badge{padding:4px 7px;font-size:9.5px}.flg-badge b{font-size:9px}.flg-wheel{width:170px;height:170px}.flg-card{width:64px;height:92px}}';
  function injectStyle() {
    if (document.getElementById("flgStyle")) return;
    var st = document.createElement("style");
    st.id = "flgStyle";
    st.textContent = STYLE;
    document.head.appendChild(st);
  }

  var OUT = [
    { key: "lose", label: "Lose", short: "Lose", cls: "lose" },
    { key: "nft", label: "NFT win", short: "NFT", cls: "nft" },
    { key: "p3", label: "+3 pts", short: "+3", cls: "pts", pts: 3 },
    { key: "p6", label: "+6 pts", short: "+6", cls: "pts", pts: 6 },
    { key: "p9", label: "+9 pts", short: "+9", cls: "pts", pts: 9 },
    { key: "p12", label: "+12 pts", short: "+12", cls: "pts", pts: 12 },
    { key: "p15", label: "+15 pts", short: "+15", cls: "pts", pts: 15 }
  ];
  var weights = [55, 5, 15, 12, 8, 3, 2]; // defaults, replaced from on-chain odds text
  var game = "coin";
  var pickedCard = 0;
  var lastResultText = "";

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function parseOdds() {
    // app.js writes: "Odds: 55% lose · 5% NFT win · 15% +3 pts · ..."
    var box = document.getElementById("flPtsOdds");
    if (!box) return;
    var t = box.textContent || "";
    var m = /Odds:\s*(\d+)%\s*lose/i.exec(t);
    if (!m) return;
    var nums = t.match(/(\d+)%/g) || [];
    if (nums.length < 7) return;
    weights = nums.slice(0, 7).map(function (x) { return parseInt(x, 10) || 0; });
    paintRing();
  }

  function paintRing() {
    var ring = document.getElementById("flgRing");
    if (!ring) return;
    ring.innerHTML = "";
    OUT.forEach(function (o, i) {
      var b = el("span", "flg-badge " + o.cls, o.label + " <b>" + weights[i] + "%</b>");
      b.setAttribute("data-out", o.key);
      // place around an ellipse (7 positions starting at top)
      var ang = (-90 + i * (360 / OUT.length)) * Math.PI / 180;
      var rx = 46, ry = 46;
      var x = 50 + Math.cos(ang) * rx;
      var y = 50 + Math.sin(ang) * ry;
      b.style.left = x + "%";
      b.style.top = y + "%";
      ring.appendChild(b);
    });
  }

  function buildWheel() {
    var w = document.getElementById("flgWheel");
    if (!w) return;
    var stops = [];
    var acc = 0;
    var colors = ["#E9ECE8", "#C8FF00", "#FFFFFF", "#F2F5EF", "#FFFFFF", "#F2F5EF", "#E9ECE8"];
    for (var i = 0; i < OUT.length; i++) {
      var a0 = acc; acc += weights[i] / 100 * 360;
      stops.push(colors[i] + " " + a0.toFixed(2) + "deg " + acc.toFixed(2) + "deg");
    }
    w.style.background = "conic-gradient(" + stops.join(",") + ")";
    // labels
    var old = w.querySelectorAll(".flg-wheel-label");
    old.forEach(function (n) { n.remove(); });
    var a = 0;
    for (var j = 0; j < OUT.length; j++) {
      var span = weights[j] / 100 * 360;
      var mid = a + span / 2; a += span;
      var lab = el("span", "flg-wheel-label", OUT[j].short);
      var rad = (mid - 90) * Math.PI / 180;
      var r = 70;
      lab.style.transform = "translate(" + (Math.cos(rad) * r - 8) + "px," + (Math.sin(rad) * r - 5) + "px) rotate(" + (mid > 90 && mid < 270 ? mid + 180 : mid) + "deg)";
      lab.style.left = "50%"; lab.style.top = "50%";
      w.appendChild(lab);
    }
  }

  function selectGame(g) {
    game = g;
    var wrap = document.getElementById("flCoinWrap");
    if (!wrap) return;
    wrap.classList.remove("game-wheel", "game-box", "game-cards");
    if (g !== "coin") wrap.classList.add("game-" + g);
    document.querySelectorAll(".flg-tab").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-game") === g); });
    resetGame();
  }

  function resetGame() {
    var ring = document.getElementById("flgRing");
    if (ring) ring.querySelectorAll(".flg-badge.hit").forEach(function (b) { b.classList.remove("hit"); });
    var wheel = document.getElementById("flgWheel");
    if (wheel) { wheel.style.transition = "none"; wheel.style.transform = "rotate(0deg)"; }
    var box = document.getElementById("flgBox");
    if (box) { box.classList.remove("shake", "open"); var r = document.getElementById("flgBoxRes"); if (r) r.textContent = ""; }
    document.querySelectorAll(".flg-card").forEach(function (c) { c.classList.remove("flipped", "picked"); });
  }

  function outcomeFromResult() {
    var res = document.getElementById("flNftResult");
    if (!res) return null;
    var t = (res.textContent || "").trim();
    if (!t || t === lastResultText) return null;
    if (/Ready when you are|Pick a card|Choose/i.test(t)) return null;
    lastResultText = t;
    var pm = /\+\s*(\d+)\s*points?/i.exec(t);
    if (pm) {
      var p = parseInt(pm[1], 10);
      var idx = OUT.findIndex(function (o) { return o.pts === p; });
      return { key: idx >= 0 ? OUT[idx].key : "p" + p, index: idx >= 0 ? idx : 2 };
    }
    if (res.classList.contains("lose") || /lost/i.test(t)) return { key: "lose", index: 0 };
    if (res.classList.contains("win") || /won/i.test(t)) return { key: "nft", index: 1 };
    return null;
  }

  function reveal(out) {
    if (!out) return;
    // ring highlight
    var ring = document.getElementById("flgRing");
    if (ring) {
      ring.querySelectorAll(".flg-badge").forEach(function (b) { b.classList.toggle("hit", b.getAttribute("data-out") === out.key); });
    }
    if (game === "wheel") {
      var wheel = document.getElementById("flgWheel");
      if (wheel) {
        var acc = 0;
        for (var i = 0; i < out.index; i++) acc += weights[i];
        var mid = acc + weights[out.index] / 2;
        var angle = 360 * 4 + (360 - mid); // spin 4 turns and land pointer (top) on the segment
        wheel.style.transition = "transform 2.6s cubic-bezier(.12,.72,.12,1)";
        wheel.style.transform = "rotate(" + angle + "deg)";
      }
    } else if (game === "box") {
      var box = document.getElementById("flgBox");
      var r = document.getElementById("flgBoxRes");
      if (box) {
        box.classList.add("shake");
        setTimeout(function () {
          box.classList.remove("shake");
          box.classList.add("open");
          if (r) r.textContent = out.key === "nft" ? "NFT!" : out.key === "lose" ? "Lost" : "+" + OUT[out.index].pts;
        }, 900);
      }
    } else if (game === "cards") {
      var cards = document.querySelectorAll(".flg-card");
      var c = cards[pickedCard] || cards[0];
      if (c) {
        var front = c.querySelector(".flg-card-front");
        if (front) front.innerHTML = out.key === "nft" ? "<b>NFT</b><span>win</span>" : out.key === "lose" ? "<b>Lost</b><span>—</span>" : "<b>+" + OUT[out.index].pts + "</b><span>pts</span>";
        c.classList.add("flipped", "picked");
      }
    }
  }

  function wire() {
    if (window.__flgWired) return;
    var wrap = document.getElementById("flCoinWrap");
    if (!wrap) return;
    window.__flgWired = true;
    injectStyle();
    wrap.classList.add("flg-coinwrap");

    // outcome ring inside the coin wrap
    if (!document.getElementById("flgRing")) {
      var ring = el("div", "flg-ring");
      ring.id = "flgRing";
      wrap.appendChild(ring);
    }
    // game layers inside the coin wrap
    if (!document.getElementById("flgLayers")) {
      var layers = el("div", "flg-layers");
      layers.id = "flgLayers";
      var wheel = el("div", "flg-layer wheel", '<div class="flg-wheel" id="flgWheel"><div class="flg-wheel-hub">B</div></div>');
      var box = el("div", "flg-layer box", '<div class="flg-box" id="flgBox"><svg viewBox="0 0 24 24" fill="none" stroke="#C8FF00" stroke-width="1.6" stroke-linejoin="round"><path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M3 8v8l9 4 9-4V8"/><path d="M12 12v8"/></svg><span class="flg-box-res" id="flgBoxRes"></span></div>');
      var cards = el("div", "flg-layer cards", '<div class="flg-cards" id="flgCards"></div>');
      layers.appendChild(wheel); layers.appendChild(box); layers.appendChild(cards);
      wrap.appendChild(layers);
      var cw = document.getElementById("flgCards");
      for (var i = 0; i < 3; i++) {
        var c = el("div", "flg-card", '<div class="flg-card-in"><div class="flg-card-face flg-card-back">B</div><div class="flg-card-face flg-card-front"><b>?</b><span>pick</span></div></div>');
        c.setAttribute("data-card", String(i));
        c.addEventListener("click", (function (idx) { return function () {
          if (game !== "cards") return;
          pickedCard = idx;
          document.querySelectorAll(".flg-card").forEach(function (x, k) { x.classList.toggle("picked", k === idx); });
        }; })(i));
        cw.appendChild(c);
      }
    }
    // game tabs above the coin
    if (!document.getElementById("flgTabs")) {
      var tabs = el("div", "flg-tabs");
      tabs.id = "flgTabs";
      var games = [
        { id: "coin", label: "Coin Flip", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 8v8"/></svg>' },
        { id: "wheel", label: "Prize Wheel", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 4v8l6 4"/></svg>' },
        { id: "box", label: "Mystery Box", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M3 8v8l9 4 9-4V8"/></svg>' },
        { id: "cards", label: "Card Pick", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 9h6M9 13h6"/></svg>' }
      ];
      games.forEach(function (g) {
        var b = el("button", "flg-tab" + (g.id === game ? " on" : ""), g.icon + "<span>" + g.label + "</span>");
        b.type = "button";
        b.setAttribute("data-game", g.id);
        b.addEventListener("click", function () { selectGame(g.id); });
        tabs.appendChild(b);
      });
      wrap.parentNode.insertBefore(tabs, wrap);
    }
    paintRing();
    parseOdds();
    buildWheel();

    // watch odds text from app.js
    var oddsBox = document.getElementById("flPtsOdds");
    if (oddsBox) {
      new MutationObserver(function () { parseOdds(); buildWheel(); }).observe(oddsBox, { childList: true, characterData: true, subtree: true });
    }
    // watch the flip result text to reveal the outcome in the selected game
    var resEl = document.getElementById("flNftResult");
    if (resEl) {
      new MutationObserver(function () {
        var out = outcomeFromResult();
        if (out) reveal(out);
      }).observe(resEl, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
    // reset the game visuals when a new flip starts (button press)
    var btn = document.getElementById("flNftBtn");
    if (btn) btn.addEventListener("click", function () { lastResultText = ""; resetGame(); });
  }

  document.addEventListener("DOMContentLoaded", wire);
  if (document.readyState !== "loading") wire();
  // when the flip view is re-entered, re-wire if needed
  window.addEventListener("hashchange", function () { setTimeout(wire, 60); });
  window.__flipGames = { select: selectGame };
})();
