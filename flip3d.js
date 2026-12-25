/* ==========================================================
   BELIEF — Flip 3D (Three.js) premium gaming layer
   Front-end only. Every flip still goes through the existing
   handlers: Points flip -> backend flipPoints (30% win / 70% lose);
   NFT flip -> FlipVault V5 flipMixed (win NFT / 3-15 pts / lose).
   This file only adds the 3D presentation, game picker, sound,
   vibration and result reveals.
   ========================================================== */
(function beliefFlip3D() {
  var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
  var THREE = null, loading = null;
  var state = {
    game: null, mode: "points", sound: true, vib: true, busy: false,
    renderer: null, scene: null, camera: null, raf: 0, clock: 0, result: null,
    nodes: {}, orig: {}, assets: {}
  };

  /* ---------------- sound (WebAudio, no assets) ---------------- */
  var actx = null;
  function ac() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); return actx; } catch (e) { return null; } }
  function tone(freq, dur, type, vol, slideTo) {
    if (!state.sound) return;
    var c = ac(); if (!c) return;
    try {
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine"; o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.08, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur + 0.02);
    } catch (e) {}
  }
  function noise(dur, vol) {
    if (!state.sound) return;
    var c = ac(); if (!c) return;
    try {
      var n = c.sampleRate * dur, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = c.createBufferSource(), g = c.createGain();
      s.buffer = buf; g.gain.value = vol || 0.06; s.connect(g); g.connect(c.destination); s.start();
    } catch (e) {}
  }
  var sfx = {
    spin: function () { tone(420, 0.5, "triangle", 0.05, 900); },
    coinLand: function () { tone(180, 0.18, "square", 0.07, 90); tone(1400, 0.25, "sine", 0.05, 700); },
    shake: function () { noise(0.25, 0.05); },
    open: function () { tone(300, 0.35, "triangle", 0.07, 1200); noise(0.4, 0.05); },
    wheel: function () { tone(260, 1.4, "sawtooth", 0.03, 120); },
    card: function () { noise(0.12, 0.05); tone(700, 0.12, "triangle", 0.04, 1200); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { tone(f, 0.22, "sine", 0.07); }, i * 90); }); },
    lose: function () { tone(320, 0.4, "sine", 0.06, 160); }
  };
  function vibrate(ms) { try { if (state.vib && navigator.vibrate) navigator.vibrate(ms || 20); } catch (e) {} }

  /* ---------------- styles ---------------- */
  var CSS = ''
    + '#f3d{position:relative;margin:0 0 8px}'
    + '.f3d-pick{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}'
    + '.f3d-pick-head{text-align:center;margin:6px 0 18px}'
    + '.f3d-pick-head h3{font-family:var(--display);font-weight:700;font-size:clamp(24px,3.2vw,34px);letter-spacing:-.03em;color:var(--ink);margin:0 0 6px}'
    + '.f3d-pick-head p{margin:0;color:var(--ink-soft);font-size:13.5px}'
    + '.f3d-card{position:relative;background:#fff;border:1px solid var(--line);border-radius:22px;padding:14px 14px 16px;cursor:pointer;text-align:left;box-shadow:var(--shadow-sm);transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s ease,border-color .22s ease;overflow:hidden;font-family:var(--body)}'
    + '.f3d-card:hover{transform:translateY(-6px);box-shadow:var(--shadow-md);border-color:rgba(14,26,36,.2)}'
    + '.f3d-card.on{border-color:var(--ink);box-shadow:0 0 0 2px var(--ink),var(--shadow-md)}'
    + '.f3d-prev{height:118px;border-radius:16px;margin-bottom:12px;display:grid;place-items:center;background:radial-gradient(120px 80px at 50% 20%,#1E3A2E,#0B1210 70%);position:relative;overflow:hidden}'
    + '.f3d-prev svg{width:74px;height:74px;position:relative;z-index:1}'
    + '.f3d-card h4{font-family:var(--display);font-weight:700;font-size:18px;letter-spacing:-.02em;color:var(--ink);margin:0 0 3px}'
    + '.f3d-card p{font-size:12.5px;line-height:1.45;color:var(--ink-soft);margin:0 0 12px;min-height:36px}'
    + '.f3d-play{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:#0E1A24;background:var(--lime);border-radius:999px;padding:7px 13px}'
    + '.f3d-play svg{width:12px;height:12px}'
    + '@media(max-width:860px){.f3d-pick{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.f3d-prev{height:92px}.f3d-prev svg{width:56px;height:56px}.f3d-card{padding:11px 11px 13px;border-radius:18px}.f3d-card h4{font-size:16px}.f3d-card p{font-size:11.5px;min-height:32px}}'

    + '#f3d-game{display:none;position:relative;background:radial-gradient(600px 300px at 50% 0%,#123227,#07100C 70%);border-radius:26px;padding:14px 14px 16px;color:#EAF3EC;box-shadow:var(--shadow-md);overflow:hidden}'
    + '#f3d-game.on{display:block}'
    + '.f3d-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px}'
    + '.f3d-back{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#EAF3EC;border-radius:999px;padding:7px 13px;font-family:var(--body);font-weight:700;font-size:12px;cursor:pointer}'
    + '.f3d-back:hover{background:rgba(255,255,255,.16)}'
    + '.f3d-back svg{width:13px;height:13px}'
    + '.f3d-title{font-family:var(--display);font-weight:700;font-size:20px;letter-spacing:-.02em;color:#fff}'
    + '.f3d-modes{display:inline-flex;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:3px}'
    + '.f3d-mode{appearance:none;border:0;background:transparent;color:#BFD3C6;font-family:var(--body);font-weight:700;font-size:11.5px;padding:6px 12px;border-radius:999px;cursor:pointer}'
    + '.f3d-mode.on{background:var(--lime);color:#0E1A24}'
    + '.f3d-icons{display:flex;gap:6px}'
    + '.f3d-ico{width:32px;height:32px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#EAF3EC;display:grid;place-items:center;cursor:pointer;font-size:14px}'
    + '.f3d-ico.off{opacity:.4}'
    + '.f3d-stage{position:relative;height:min(52vh,420px);min-height:280px;border-radius:20px;overflow:hidden;background:radial-gradient(420px 260px at 50% 35%,#16382C 0%,#0A1512 62%,#060C0A 100%)}'
    + '.f3d-stage canvas{display:block;width:100%;height:100%}'
    + '.f3d-fallback{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;font-family:var(--body);color:#BFD3C6}'
    + '.f3d-fallback.on{display:grid}'
    + '.f3d-bal{position:absolute;left:12px;top:12px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:6px 12px;font-family:var(--mono);font-size:11.5px;color:#D8F5A0}'
    + '.f3d-ctrl{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:12px}'
    + '.f3d-ctrl label{font-family:var(--body);font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#9DB5A6}'
    + '.f3d-ctrl .input{max-width:130px;border-radius:12px;padding:10px 12px;background:#0E1A14;border:1px solid rgba(255,255,255,.16);color:#fff}'
    + '.f3d-side{display:flex;gap:8px}'
    + '.f3d-side button{appearance:none;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#EAF3EC;border-radius:999px;padding:9px 16px;font-family:var(--body);font-weight:800;font-size:12.5px;cursor:pointer}'
    + '.f3d-side button.on{background:var(--lime);color:#0E1A24;border-color:var(--lime)}'
    + '.f3d-go{appearance:none;border:0;background:var(--lime);color:#0E1A24;border-radius:999px;padding:11px 22px;font-family:var(--body);font-weight:800;font-size:13.5px;cursor:pointer;box-shadow:0 10px 24px -12px rgba(200,255,0,.8)}'
    + '.f3d-go:disabled{opacity:.5;cursor:default}'
    + '.f3d-msg{margin-top:10px;font-family:var(--body);font-size:13px;color:#BFD3C6;min-height:18px}'
    + '.f3d-msg.ok{color:#C8FF00}.f3d-msg.err{color:#FF9B8A}'
    + '.f3d-res{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.6);opacity:0;pointer-events:none;text-align:center;transition:transform .35s cubic-bezier(.2,1.4,.4,1),opacity .25s ease;z-index:5}'
    + '.f3d-res.on{opacity:1;transform:translate(-50%,-50%) scale(1)}'
    + '.f3d-res b{display:block;font-family:var(--display);font-weight:700;font-size:clamp(28px,5vw,46px);letter-spacing:-.03em;color:var(--lime);text-shadow:0 6px 24px rgba(0,0,0,.6)}'
    + '.f3d-res.lose b{color:#FF9B8A}'
    + '.f3d-res span{display:block;font-family:var(--body);font-weight:700;font-size:13px;color:#EAF3EC;margin-top:4px}'
    + '.f3d-legacy{position:absolute;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none}'
    + '.f3d-hide{display:none!important}'
    + '@media(max-width:560px){.f3d-stage{height:44vh;min-height:250px}#f3d-game{padding:12px 11px 14px;border-radius:22px}.f3d-ctrl{gap:8px}.f3d-go{flex:1 1 100%}}';

  function injectCSS() {
    if (document.getElementById("f3dStyle")) return;
    var st = document.createElement("style"); st.id = "f3dStyle"; st.textContent = CSS; document.head.appendChild(st);
  }

  /* ---------------- helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function showMsg(text, cls) {
    var m = $("f3dMsg"); if (!m) return;
    m.className = "f3d-msg" + (cls ? " " + cls : ""); m.textContent = text || "";
  }
  function setBusy(b) {
    state.busy = b;
    var go = $("f3dGo"); if (go) go.disabled = !!b;
    var side = document.querySelectorAll(".f3d-side button");
    side.forEach(function (x) { x.disabled = !!b; });
  }

  /* ---------------- Three.js loading ---------------- */
  function ensureThree() {
    if (THREE) return Promise.resolve(THREE);
    if (loading) return loading;
    loading = import(THREE_URL).then(function (m) { THREE = m; return m; }).catch(function (e) { loading = null; throw e; });
    return loading;
  }

  /* ---------------- textures ---------------- */
  function canvasTex(w, h, draw) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var g = c.getContext("2d"); draw(g, w, h);
    var t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function goldFaceTex(side) {
    return canvasTex(512, 512, function (g, w, h) {
      var gr = g.createRadialGradient(w * 0.35, h * 0.3, 20, w / 2, h / 2, w * 0.62);
      gr.addColorStop(0, "#FFF3C4"); gr.addColorStop(0.35, "#E8C25A"); gr.addColorStop(0.7, "#B8862E"); gr.addColorStop(1, "#7A5312");
      g.fillStyle = gr; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(80,52,10,.75)"; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "rgba(255,245,200,.55)"; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, w * 0.40, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#3B2606"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "700 210px Georgia, 'Times New Roman', serif"; g.fillText("B", w / 2, h / 2 + 8);
      g.font = "700 34px Arial, sans-serif"; g.fillStyle = "rgba(59,38,6,.85)";
      g.fillText(side === "heads" ? "HEADS" : "TAILS", w / 2, h * 0.80);
      g.font = "600 22px Arial, sans-serif"; g.fillStyle = "rgba(59,38,6,.6)";
      g.fillText("BELIEF · 2,222", w / 2, h * 0.17);
    });
  }
  function wheelTex(weights) {
    var labels = ["Lose", "NFT", "+3", "+6", "+9", "+12", "+15"];
    var cols = ["#1B2A24", "#E8C25A", "#0E7A55", "#123F33", "#0E7A55", "#123F33", "#1B2A24"];
    return canvasTex(1024, 1024, function (g, w, h) {
      var cx = w / 2, cy = h / 2, r = w / 2, a = -Math.PI / 2;
      for (var i = 0; i < weights.length; i++) {
        var span = weights[i] / 100 * Math.PI * 2;
        g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a, a + span); g.closePath();
        g.fillStyle = cols[i]; g.fill();
        g.strokeStyle = "rgba(232,194,90,.85)"; g.lineWidth = 4; g.stroke();
        if (weights[i] >= 5) {
          g.save(); g.translate(cx, cy); g.rotate(a + span / 2);
          g.fillStyle = i === 1 ? "#1B2A24" : "#F4E3A8"; g.textAlign = "right"; g.textBaseline = "middle";
          g.font = "700 46px Arial, sans-serif"; g.fillText(labels[i], r - 44, 0);
          g.restore();
        }
        a += span;
      }
      g.beginPath(); g.arc(cx, cy, r * 0.16, 0, Math.PI * 2); g.fillStyle = "#0B1512"; g.fill();
      g.strokeStyle = "#E8C25A"; g.lineWidth = 8; g.stroke();
      g.fillStyle = "#E8C25A"; g.font = "700 70px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("B", cx, cy + 4);
    });
  }
  function cardBackTex() {
    return canvasTex(512, 720, function (g, w, h) {
      var gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#14231E"); gr.addColorStop(1, "#070D0B");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#E8C25A"; g.lineWidth = 14; g.strokeRect(22, 22, w - 44, h - 44);
      g.strokeStyle = "rgba(232,194,90,.45)"; g.lineWidth = 3; g.strokeRect(44, 44, w - 88, h - 88);
      g.save(); g.translate(w / 2, h / 2);
      for (var i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.strokeStyle = "rgba(232,194,90,.25)"; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -220); g.stroke(); }
      g.fillStyle = "#0B1512"; g.beginPath(); g.arc(0, 0, 84, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#E8C25A"; g.lineWidth = 8; g.stroke();
      g.fillStyle = "#E8C25A"; g.font = "700 100px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("B", 0, 8);
      g.restore();
    });
  }
  function cardFrontTex(outcome) {
    var isWin = outcome !== "lose";
    var txt = outcome === "nft" ? "NFT" : outcome === "lose" ? "LOST" : "+" + outcome;
    var sub = outcome === "nft" ? "YOU WON AN NFT" : outcome === "lose" ? "TO TREASURY" : "POINTS WON";
    return canvasTex(512, 720, function (g, w, h) {
      g.fillStyle = isWin ? "#0E7A55" : "#1B2A24"; g.fillRect(0, 0, w, h);
      var gr = g.createRadialGradient(w / 2, h * 0.4, 20, w / 2, h * 0.4, w * 0.7);
      gr.addColorStop(0, isWin ? "rgba(232,194,90,.55)" : "rgba(255,255,255,.08)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#E8C25A"; g.lineWidth = 14; g.strokeRect(22, 22, w - 44, h - 44);
      g.fillStyle = "#F4E3A8"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "700 " + (txt.length > 4 ? 150 : 200) + "px Georgia, serif"; g.fillText(txt, w / 2, h * 0.44);
      g.font = "700 34px Arial, sans-serif"; g.fillText(sub, w / 2, h * 0.74);
    });
  }
  function glowTex() {
    return canvasTex(256, 256, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, "rgba(255,240,170,1)"); gr.addColorStop(0.35, "rgba(232,194,90,.55)"); gr.addColorStop(1, "rgba(232,194,90,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }

  /* ---------------- scene setup ---------------- */
  function initRenderer(host) {
    if (state.renderer) return true;
    if (!THREE) return false;
    try {
      var r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.setSize(host.clientWidth || 600, host.clientHeight || 320);
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
      host.insertBefore(r.domElement, host.firstChild);
      state.renderer = r;
      var sc = new THREE.Scene();
      var cam = new THREE.PerspectiveCamera(38, (host.clientWidth || 600) / (host.clientHeight || 320), 0.1, 100);
      cam.position.set(0, 1.4, 7.2); cam.lookAt(0, 0.2, 0);
      sc.add(new THREE.HemisphereLight(0xfff6dc, 0x0a1512, 0.85));
      var key = new THREE.DirectionalLight(0xfff0c0, 2.6); key.position.set(4, 7, 5); key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 1; key.shadow.camera.far = 20; key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 5; key.shadow.camera.bottom = -5;
      sc.add(key);
      var rim = new THREE.PointLight(0x2effa8, 22, 14, 2); rim.position.set(-4, 2, 3); sc.add(rim);
      var gold = new THREE.PointLight(0xffd36a, 12, 12, 2); gold.position.set(3, 3, -2); sc.add(gold);
      // floor
      var floor = new THREE.Mesh(new THREE.CircleGeometry(5.2, 64), new THREE.MeshStandardMaterial({ color: 0x0b1713, roughness: 0.6, metalness: 0.35 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -1.75; floor.receiveShadow = true; sc.add(floor);
      var ringM = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.06, 64), new THREE.MeshBasicMaterial({ color: 0x2b7a5c, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      ringM.rotation.x = -Math.PI / 2; ringM.position.y = -1.74; sc.add(ringM);
      state.scene = sc; state.camera = cam; state.floor = floor;
      window.addEventListener("resize", resize);
      return true;
    } catch (e) { return false; }
  }
  function resize() {
    if (!state.renderer) return;
    var host = $("f3dStage"); if (!host) return;
    var w = host.clientWidth || 600, h = host.clientHeight || 320;
    state.renderer.setSize(w, h); state.camera.aspect = w / h; state.camera.updateProjectionMatrix();
  }
  function clearStage() {
    if (!state.scene) return;
    while (state.scene.children.length > 6) { var c = state.scene.children[state.scene.children.length - 1]; state.scene.remove(c); }
    if (state.raf) cancelAnimationFrame(state.raf); state.raf = 0;
  }
  function startLoop(fn) {
    var t0 = performance.now();
    function tick(now) {
      state.raf = requestAnimationFrame(tick);
      try { fn((now - t0) / 1000, now); } catch (e) {}
      if (state.renderer) state.renderer.render(state.scene, state.camera);
    }
    state.raf = requestAnimationFrame(tick);
  }

  /* ---------------- 3D builders ---------------- */
  function buildCoin() {
    var g = new THREE.Group();
    var edgeMat = new THREE.MeshStandardMaterial({ color: 0xc79a3a, metalness: 1, roughness: 0.28 });
    var sideMat = [edgeMat, new THREE.MeshStandardMaterial({ map: goldFaceTex("heads"), metalness: 0.85, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: goldFaceTex("tails"), metalness: 0.85, roughness: 0.3 })];
    var coin = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.18, 72, 1), sideMat);
    coin.rotation.x = Math.PI / 2; coin.castShadow = true; g.add(coin);
    g.position.y = 0.1; state.scene.add(g);
    return { group: g, coin: coin };
  }
  function buildBox() {
    var g = new THREE.Group();
    var wood = new THREE.MeshStandardMaterial({ color: 0x10251D, roughness: 0.35, metalness: 0.55 });
    var gold = new THREE.MeshStandardMaterial({ color: 0xE8C25A, metalness: 1, roughness: 0.22, emissive: 0x2a1c00 });
    var body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.6), wood); body.position.y = -0.4; body.castShadow = true; body.receiveShadow = true; g.add(body);
    [[1.12, 0, 0.82, 0, -0.4, 0.01], [1.12, 0, 0.82, 0, -0.4, -0.01]].forEach(function () {});
    var bands = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.14, 1.66), gold); bands.position.y = 0.16; g.add(bands);
    var bands2 = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.14, 1.66), gold); bands2.position.y = -0.94; g.add(bands2);
    var strap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.24, 1.66), gold); strap.position.y = -0.4; g.add(strap);
    var lid = new THREE.Group(); lid.position.set(0, 0.22, -0.8);
    var lidTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.42, 1.72), wood); lidTop.position.set(0, 0.21, 0.8); lidTop.castShadow = true; lid.add(lidTop);
    var lidBand = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.12, 1.78), gold); lidBand.position.set(0, 0.04, 0.8); lid.add(lidBand);
    var clasp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.08), gold); clasp.position.set(0, 0.02, 1.66); lid.add(clasp);
    g.add(lid);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(0.2, 0.2, 1); glow.position.set(0, 0.3, 0); g.add(glow);
    var light = new THREE.PointLight(0xffe08a, 0, 9, 2); light.position.set(0, 0.5, 0); g.add(light);
    var reward = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 1), new THREE.MeshStandardMaterial({ color: 0xE8C25A, metalness: 1, roughness: 0.18, emissive: 0x3a2a00 }));
    reward.position.set(0, 0.1, 0); reward.scale.setScalar(0.001); reward.castShadow = true; g.add(reward);
    g.position.y = 0.2; state.scene.add(g);
    return { group: g, lid: lid, glow: glow, light: light, reward: reward };
  }
  function buildWheel(weights) {
    var g = new THREE.Group();
    var topMat = new THREE.MeshStandardMaterial({ map: wheelTex(weights), roughness: 0.35, metalness: 0.35 });
    var rimMat = new THREE.MeshStandardMaterial({ color: 0xE8C25A, metalness: 1, roughness: 0.22 });
    var sideMat = new THREE.MeshStandardMaterial({ color: 0x0d1f19, roughness: 0.4, metalness: 0.5 });
    var disc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.22, 72, 1), [rimMat, topMat, sideMat]);
    disc.rotation.x = -Math.PI / 2; disc.rotation.z = 0; disc.castShadow = true; g.add(disc);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.09, 16, 80), rimMat); g.add(rim);
    var pointer = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0xfff0c0, metalness: 0.9, roughness: 0.2, emissive: 0x3a2a00 }));
    pointer.position.set(0, 2.35, 0.25); pointer.rotation.x = Math.PI; pointer.rotation.y = Math.PI / 4; g.add(pointer);
    g.position.y = 0.2; state.scene.add(g);
    return { group: g, disc: disc };
  }
  function buildCards() {
    var g = new THREE.Group();
    var back = cardBackTex();
    var cards = [];
    for (var i = 0; i < 3; i++) {
      var m = new THREE.MeshStandardMaterial({ map: back, roughness: 0.4, metalness: 0.25, side: THREE.FrontSide });
      var front = new THREE.MeshStandardMaterial({ color: 0x0e7a55, roughness: 0.45, metalness: 0.2 });
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.9, 0.06), [front, front, front, front, m, front]);
      mesh.position.set((i - 1) * 1.75, 0.1, 0);
      mesh.rotation.y = (i - 1) * -0.12;
      mesh.castShadow = true; mesh.userData = { idx: i, baseX: (i - 1) * 1.75, baseRotY: (i - 1) * -0.12, frontMat: front };
      g.add(mesh); cards.push(mesh);
    }
    g.position.y = 0.1; state.scene.add(g);
    return { group: g, cards: cards };
  }

  /* ---------------- game flow ---------------- */
  var WEIGHTS_DEFAULT = [55, 5, 15, 12, 8, 3, 2];
  function currentWeights() {
    var box = $("flPtsOdds"); var w = WEIGHTS_DEFAULT.slice();
    if (box) {
      var nums = (box.textContent || "").match(/(\d+)%/g) || [];
      if (nums.length >= 7) {
        var p = nums.slice(0, 7).map(function (x) { return parseInt(x, 10); });
        if (p.reduce(function (a, b) { return a + b; }, 0) === 100) w = p;
      }
    }
    return w;
  }
  function outcomeIndex(outcome) {
    if (outcome === "lose") return 0;
    if (outcome === "nft") return 1;
    var n = parseInt(String(outcome).replace("+", ""), 10) || 3;
    var i = [3, 6, 9, 12, 15].indexOf(n);
    return i >= 0 ? i + 2 : 2;
  }

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll(".f3d-mode").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-mode") === mode); });
    // move the real controls into the panel
    var ctrl = $("f3dCtrl"); if (!ctrl) return;
    var amt = $("flAmount"), ptsBtn = $("flPointsBtn"), owned = $("flOwnedList"), nftBtn = $("flNftBtn"), quick = $("flQuick");
    var ptsWrap = $("f3dPtsWrap"), nftWrap = $("f3dNftWrap");
    if (mode === "points") {
      if (amt && ptsWrap) ptsWrap.appendChild(amt);
      if (ptsBtn && ptsWrap) { ptsBtn.classList.add("f3d-hide"); }
      if (nftWrap) nftWrap.style.display = "none";
      if (ptsWrap) ptsWrap.style.display = "flex";
      var bal = $("flAvailable"); var b = $("f3dBal");
      if (b) b.textContent = "Balance: " + (bal ? (bal.textContent || "0") : "—") + " pts";
      showMsg("Enter a points wager and press Flip.");
    } else {
      if (owned && nftWrap) { nftWrap.appendChild(owned); owned.style.display = ""; }
      if (nftBtn && nftWrap) { nftBtn.classList.add("f3d-hide"); }
      if (ptsWrap) ptsWrap.style.display = "none";
      if (nftWrap) nftWrap.style.display = "flex";
      var bal2 = $("f3dBal");
      if (bal2) bal2.textContent = "NFT flip · on-chain";
      showMsg("Pick one of your BELIEF NFTs and press Flip.");
    }
  }

  function openGame(game) {
    state.game = game;
    var pick = $("f3dPick"), panel = $("f3dGame");
    if (!pick || !panel) return;
    pick.style.display = "none"; panel.classList.add("on");
    var titles = { coin: "Coin Flip", wheel: "Prize Wheel", box: "Mystery Box", cards: "Card Pick" };
    var t = $("f3dTitle"); if (t) t.textContent = titles[game] || "Game";
    setMode(state.mode);
    loadGameScene(game);
  }
  function backToPick() {
    if (state.raf) cancelAnimationFrame(state.raf); state.raf = 0;
    var pick = $("f3dPick"), panel = $("f3dGame");
    if (panel) panel.classList.remove("on");
    if (pick) pick.style.display = "";
    hideResult();
  }

  function loadGameScene(game) {
    var stage = $("f3dStage"); if (!stage) return;
    var fb = $("f3dFallback");
    hideResult();
    ensureThree().then(function () {
      if (!initRenderer(stage)) { showFallback(); return; }
      resize();
      clearStage();
      if (fb) fb.classList.remove("on");
      state.result = null;
      var cam = state.camera;
      if (game === "coin") { cam.position.set(0, 1.0, 6.6); cam.lookAt(0, 0.05, 0); state.assets = buildCoin(); startLoop(function (t) { var a = state.assets; a.group.rotation.y = Math.sin(t * 0.8) * 0.35; a.group.position.y = 0.1 + Math.sin(t * 1.6) * 0.05; }); }
      if (game === "wheel") { cam.position.set(0, 1.2, 7.2); cam.lookAt(0, 0.1, 0); state.assets = buildWheel(currentWeights()); startLoop(function (t) { state.assets.group.rotation.y = Math.sin(t * 0.6) * 0.06; }); }
      if (game === "box") { cam.position.set(0, 1.6, 6.6); cam.lookAt(0, 0.1, 0); state.assets = buildBox(); startLoop(function (t) { state.assets.group.rotation.y = Math.sin(t * 0.7) * 0.22; }); }
      if (game === "cards") { cam.position.set(0, 0.6, 6.2); cam.lookAt(0, 0.05, 0); state.assets = buildCards(); startLoop(function (t) { state.assets.cards.forEach(function (c, i) { c.position.y = 0.1 + Math.sin(t * 1.4 + i * 0.8) * 0.04; }); }); }
      setupCanvasClicks(game);
    }).catch(function () { showFallback(); });
  }
  function showFallback() {
    var fb = $("f3dFallback"); if (fb) { fb.classList.add("on"); fb.innerHTML = "3D isn't available on this device — the game still works. Enter your wager and press Flip; the result will show here."; }
  }
  function setupCanvasClicks(game) {
    var cv = state.renderer && state.renderer.domElement; if (!cv) return;
    cv.style.cursor = game === "cards" ? "pointer" : "default";
    cv.onclick = function (ev) {
      if (game !== "cards" || state.busy) return;
      var rect = cv.getBoundingClientRect();
      var nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      var pick = nx < -0.33 ? 0 : nx > 0.33 ? 2 : 1;
      state.pickedCard = pick;
      state.assets.cards.forEach(function (c, i) { c.userData.picked = i === pick; });
      sfx.card(); vibrate(10);
      showMsg("Card " + (pick + 1) + " selected — press Flip to reveal.", "ok");
    };
  }

  /* ---------------- outcome detection ---------------- */
  function readPointsResult() {
    var m = $("flPointsMsg"); if (!m) return null;
    var t = (m.textContent || "").trim();
    if (!t) return null;
    if (/won|win|doubled|\+\s*\d+\s*points?/i.test(t) && !/couldn|can't|cannot|error|failed|not enough|need/i.test(t)) return { outcome: "win", text: t };
    if (/lost|lose|treasury/i.test(t) && !/couldn|error|failed/i.test(t)) return { outcome: "lose", text: t };
    if (/couldn|error|failed|not enough|need|invalid|enter|connect/i.test(t)) return { outcome: "error", text: t };
    return null;
  }
  function readNftResult() {
    var el = $("flNftResult"); if (!el) return null;
    var t = (el.textContent || "").trim();
    if (!t || /ready when you are|pick|choose/i.test(t)) return null;
    var pm = /\+\s*(\d+)\s*points?/i.exec(t);
    if (pm) return { outcome: "+" + pm[1], text: t };
    if (el.classList.contains("lose") || /lost/i.test(t)) return { outcome: "lose", text: t };
    if (el.classList.contains("win") || /won/i.test(t)) return { outcome: "nft", text: t };
    return null;
  }
  function watchResults() {
    var pm = $("flPointsMsg");
    if (pm && !pm.__f3dWatch) {
      pm.__f3dWatch = true;
      new MutationObserver(function () {
        if (!state.busy) return;
        var r = readPointsResult(); if (!r) return;
        state.result = r;
        if (r.outcome === "error") { setBusy(false); showMsg(r.text, "err"); }
      }).observe(pm, { childList: true, characterData: true, subtree: true });
    }
    var nr = $("flNftResult");
    if (nr && !nr.__f3dWatch) {
      nr.__f3dWatch = true;
      new MutationObserver(function () {
        if (!state.busy) return;
        var r = readNftResult(); if (!r) return;
        state.result = r;
      }).observe(nr, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
  }

  /* ---------------- animations ---------------- */
  function showResult(outcome, text) {
    var el = $("f3dRes"); if (!el) return;
    var big = outcome === "lose" ? "No luck" : outcome === "nft" ? "You won an NFT!" : outcome === "win" ? "You won!" : "You won +" + String(outcome).replace("+", "") + " points!";
    var sub = text || (outcome === "lose" ? "Better luck next time." : "Confirmed on-chain.");
    el.className = "f3d-res on" + (outcome === "lose" ? " lose" : "");
    el.innerHTML = "<b>" + big + "</b><span>" + sub.replace(/</g, "&lt;") + "</span>";
    if (outcome === "lose") sfx.lose(); else sfx.win();
    vibrate(outcome === "lose" ? 30 : [20, 40, 30]);
  }
  function hideResult() { var el = $("f3dRes"); if (el) { el.className = "f3d-res"; el.innerHTML = ""; } }

  function startFlip() {
    if (state.busy) return;
    if (state.mode === "points") {
      var amt = $("flAmount"); var v = amt ? parseInt(amt.value, 10) : 0;
      if (!v || v < 1) { showMsg("Enter the points you want to wager.", "err"); return; }
    } else {
      if (!$("flNftBtn")) { showMsg("Connect your wallet to flip an NFT.", "err"); return; }
    }
    hideResult();
    state.result = null; setBusy(true);
    showMsg("Flipping…");
    var game = state.game;
    var started = performance.now();
    var finish = function (r) {
      var elapsed = performance.now() - started;
      var minDur = game === "coin" ? 1600 : game === "box" ? 1700 : game === "wheel" ? 2600 : 900;
      var wait = Math.max(0, minDur - elapsed);
      setTimeout(function () {
        setBusy(false);
        var out = r.outcome;
        showResult(out, r.text);
        if (state.mode === "points") { var bal = $("flAvailable"); var b = $("f3dBal"); if (bal && b) b.textContent = "Balance: " + (bal.textContent || "0") + " pts"; }
      }, wait);
    };
    // drive the real handler
    if (state.mode === "points") {
      sfx.spin(); vibrate(15);
      var btn = $("flPointsBtn"); if (btn) btn.click();
      if (game === "coin") animCoin(); if (game === "box") animBox(); if (game === "wheel") animWheel(); if (game === "cards") animCards();
      var poll = setInterval(function () {
        if (state.result) { clearInterval(poll); finish(state.result); }
        else if (performance.now() - started > 25000) { clearInterval(poll); setBusy(false); showMsg("No response from the server — please try again.", "err"); }
      }, 120);
    } else {
      sfx.spin(); vibrate(15);
      var nb = $("flNftBtn"); if (nb) nb.click();
      if (game === "coin") animCoin(); if (game === "box") animBox(); if (game === "wheel") animWheel(); if (game === "cards") animCards();
      var poll2 = setInterval(function () {
        if (state.result) { clearInterval(poll2); finish(state.result); }
        else if (performance.now() - started > 90000) { clearInterval(poll2); setBusy(false); showMsg("Still waiting for the transaction — check your wallet.", "err"); }
      }, 200);
    }
  }

  function animCoin() {
    var a = state.assets; if (!a || !a.group) return;
    var t0 = performance.now(), targetY = 0, targetX = 0, landed = false;
    var spinDur = 1500;
    function frame() {
      var el = performance.now() - t0;
      var p = Math.min(1, el / spinDur);
      // fast spin then decelerate to heads (0) or tails (pi)
      var spins = 7;
      var ease = 1 - Math.pow(1 - p, 2.2);
      var y = ease * spins * Math.PI * 2;
      var hop = Math.sin(Math.PI * p) * 1.1;
      a.group.position.y = 0.1 + hop;
      a.group.rotation.y = y;
      a.group.rotation.x = Math.sin(p * Math.PI) * 0.35;
      if (p >= 1 && !landed) {
        landed = true;
        sfx.coinLand(); vibrate(25);
        a.group.rotation.x = 0;
        a.group.position.y = 0.1;
        // settle to the confirmed side once known
        var settle = function () {
          var out = state.result ? state.result.outcome : null;
          var side = (out === "lose") ? 1 : 0;
          var from = a.group.rotation.y, to = Math.round(from / (Math.PI * 2)) * Math.PI * 2 + side * Math.PI;
          var s0 = performance.now();
          (function settleTick() {
            var q = Math.min(1, (performance.now() - s0) / 420);
            var e = 1 - Math.pow(1 - q, 3);
            a.group.rotation.y = from + (to - from) * e;
            if (q < 1) requestAnimationFrame(settleTick);
          })();
        };
        if (state.result) settle(); else { var w = setInterval(function () { if (state.result) { clearInterval(w); settle(); } }, 80); }
      }
      if (el < spinDur + 500) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function animBox() {
    var a = state.assets; if (!a || !a.group) return;
    var t0 = performance.now();
    var shakeEnd = 1500, opened = false;
    function frame() {
      var el = performance.now() - t0;
      if (el < shakeEnd) {
        var inten = 0.03 + (el / shakeEnd) * 0.16;
        a.group.position.x = (Math.random() - 0.5) * inten;
        a.group.position.z = (Math.random() - 0.5) * inten;
        a.group.rotation.z = (Math.random() - 0.5) * inten * 0.5;
        if (Math.random() < 0.12) sfx.shake();
        requestAnimationFrame(frame);
      } else if (!opened) {
        opened = true;
        a.group.position.x = 0; a.group.position.z = 0; a.group.rotation.z = 0;
        sfx.open(); vibrate([20, 30, 40]);
        var o0 = performance.now();
        (function openTick() {
          var q = Math.min(1, (performance.now() - o0) / 700);
          var e = 1 - Math.pow(1 - q, 3);
          a.lid.rotation.x = -1.95 * e;
          a.glow.material.opacity = 0.95 * e; a.glow.scale.setScalar(0.2 + 4.6 * e);
          a.light.intensity = 40 * e;
          a.reward.scale.setScalar(0.001 + e * 1.0);
          a.reward.position.y = 0.1 + e * 1.15;
          a.reward.rotation.y += 0.06;
          if (q < 1) requestAnimationFrame(openTick);
        })();
      }
    }
    requestAnimationFrame(frame);
  }
  function animWheel() {
    var a = state.assets; if (!a || !a.disc) return;
    sfx.wheel();
    var t0 = performance.now(), dur = 2500, settled = false;
    var startRot = 0, targetRot = null;
    function frame() {
      var el = performance.now() - t0;
      if (!settled) {
        var p = Math.min(1, el / dur);
        var e = 1 - Math.pow(1 - p, 3);
        a.group.rotation.y = startRot + e * (Math.PI * 2 * 6);
        if (p >= 1) {
          settled = true; sfx.coinLand();
          var w = setInterval(function () {
            if (state.result) {
              clearInterval(w);
              var wts = currentWeights(); var idx = outcomeIndex(state.result.outcome);
              var acc = 0; for (var i = 0; i < idx; i++) acc += wts[i];
              var mid = (acc + wts[idx] / 2) / 100 * Math.PI * 2;
              // pointer at top (-pi/2 in texture space): rotate so segment mid lands under pointer
              var from = a.group.rotation.y;
              var want = -(mid) - Math.PI / 2 + Math.round(from / (Math.PI * 2)) * Math.PI * 2 + Math.PI * 2;
              var s0 = performance.now();
              (function settle() {
                var q = Math.min(1, (performance.now() - s0) / 500);
                var ee = 1 - Math.pow(1 - q, 3);
                a.group.rotation.y = from + (want - from) * ee;
                if (q < 1) requestAnimationFrame(settle);
              })();
            }
          }, 80);
        } else requestAnimationFrame(frame);
      }
    }
    requestAnimationFrame(frame);
  }
  function animCards() {
    var a = state.assets; if (!a || !a.cards) return;
    var idx = (state.pickedCard == null) ? 1 : state.pickedCard;
    var card = a.cards[idx];
    var t0 = performance.now();
    var flipped = false;
    function frame() {
      var el = performance.now() - t0;
      var p = Math.min(1, el / 550);
      card.position.y = 0.1 + Math.sin(Math.PI * p) * 0.55;
      card.rotation.y = card.userData.baseRotY + (p < 1 ? 0 : 0);
      if (p >= 1 && !flipped) {
        flipped = true;
        sfx.card();
        var w = setInterval(function () {
          if (!state.result) return;
          clearInterval(w);
          var out = state.result.outcome;
          var tex = cardFrontTex(out);
          card.userData.frontMat.map = tex; card.userData.frontMat.color.set(0xffffff); card.userData.frontMat.needsUpdate = true;
          var r0 = performance.now();
          (function flipTick() {
            var q = Math.min(1, (performance.now() - r0) / 650);
            var e = 1 - Math.pow(1 - q, 3);
            card.rotation.y = card.userData.baseRotY + e * Math.PI;
            if (q < 1) requestAnimationFrame(flipTick);
          })();
        }, 80);
      }
    }
    requestAnimationFrame(frame);
  }

  /* ---------------- UI build ---------------- */
  function buildUI() {
    var view = document.getElementById("view-flip");
    if (!view || document.getElementById("f3d")) return;
    injectCSS();
    var wrap = document.createElement("div");
    wrap.id = "f3d";
    wrap.innerHTML = ''
      + '<div id="f3dPick">'
      + '  <div class="f3d-pick-head"><h3>Which game do you want to play?</h3><p>Pick a game — win points or an NFT, decided on-chain.</p></div>'
      + '  <div class="f3d-pick">'
      + '    <button class="f3d-card" type="button" data-game="coin"><div class="f3d-prev"><svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="24" fill="#E8C25A" stroke="#FFF0C0" stroke-width="3"/><circle cx="32" cy="32" r="18" stroke="#7A5312" stroke-width="2"/><text x="32" y="40" text-anchor="middle" font-size="24" font-family="Georgia" font-weight="700" fill="#3B2606">B</text></svg></div><h4>Coin Flip</h4><p>Call it in the air — win points or an NFT.</p><span class="f3d-play">Play <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button>'
      + '    <button class="f3d-card" type="button" data-game="box"><div class="f3d-prev"><svg viewBox="0 0 64 64" fill="none"><rect x="12" y="28" width="40" height="24" rx="4" fill="#10251D" stroke="#E8C25A" stroke-width="3"/><rect x="10" y="20" width="44" height="10" rx="3" fill="#E8C25A"/><rect x="29" y="20" width="6" height="32" fill="#E8C25A"/><path d="M32 12v6M26 14l3 4M38 14l-3 4" stroke="#C8FF00" stroke-width="2.5" stroke-linecap="round"/></svg></div><h4>Mystery Box</h4><p>Open the treasure box — a surprise inside.</p><span class="f3d-play">Play <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button>'
      + '    <button class="f3d-card" type="button" data-game="wheel"><div class="f3d-prev"><svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="23" fill="#0E7A55" stroke="#E8C25A" stroke-width="4"/><path d="M32 32L32 9A23 23 0 0 1 52 22Z" fill="#E8C25A"/><path d="M32 32L52 22A23 23 0 0 1 50 48Z" fill="#123F33"/><circle cx="32" cy="32" r="6" fill="#0B1512" stroke="#E8C25A" stroke-width="3"/><path d="M32 4l5 8H27z" fill="#FFF0C0"/></svg></div><h4>Prize Wheel</h4><p>Spin the wheel — land on your prize.</p><span class="f3d-play">Play <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button>'
      + '    <button class="f3d-card" type="button" data-game="cards"><div class="f3d-prev"><svg viewBox="0 0 64 64" fill="none"><rect x="12" y="14" width="24" height="36" rx="4" transform="rotate(-10 24 32)" fill="#14231E" stroke="#E8C25A" stroke-width="3"/><rect x="28" y="14" width="24" height="36" rx="4" transform="rotate(8 40 32)" fill="#0E7A55" stroke="#E8C25A" stroke-width="3"/><text x="40" y="38" text-anchor="middle" font-size="16" font-family="Georgia" font-weight="700" fill="#E8C25A" transform="rotate(8 40 32)">B</text></svg></div><h4>Card Pick</h4><p>Pick one of three cards and flip it.</p><span class="f3d-play">Play <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button>'
      + '  </div>'
      + '</div>'
      + '<div id="f3dGame">'
      + '  <div class="f3d-top">'
      + '    <button class="f3d-back" type="button" id="f3dBack"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>Games</button>'
      + '    <span class="f3d-title" id="f3dTitle">Game</span>'
      + '    <div class="f3d-modes"><button class="f3d-mode on" type="button" data-mode="points">Points</button><button class="f3d-mode" type="button" data-mode="nft">NFT</button></div>'
      + '    <div class="f3d-icons"><button class="f3d-ico" type="button" id="f3dSound" title="Sound on/off">♪</button><button class="f3d-ico" type="button" id="f3dVib" title="Vibration on/off">≈</button></div>'
      + '  </div>'
      + '  <div class="f3d-stage" id="f3dStage"><div class="f3d-bal" id="f3dBal">—</div><div class="f3d-fallback" id="f3dFallback"></div><div class="f3d-res" id="f3dRes"></div></div>'
      + '  <div class="f3d-ctrl" id="f3dCtrl">'
      + '    <div class="f3d-side" id="f3dPtsWrap" style="display:none"><label for="flAmount">Wager</label></div>'
      + '    <div class="f3d-side" id="f3dNftWrap" style="display:none"></div>'
      + '    <button class="f3d-go" type="button" id="f3dGo">Flip</button>'
      + '  </div>'
      + '  <div class="f3d-msg" id="f3dMsg"></div>'
      + '</div>'
      + '<div class="f3d-legacy" id="f3dLegacy"></div>';
    // put before the legacy flip layout
    var anchor = document.getElementById("flCoinWrap");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(wrap, anchor.parentNode.firstChild);
    else view.appendChild(wrap);

    // hide the old flip UI pieces (keep them in DOM; controls get moved into the panel)
    ["flCoinWrap", "flNftCoinWrap", "flPtsOdds", "flPointsBtn", "flNftBtn", "flResult", "flResultSub", "flNftResult", "flNftResultSub", "flNftMsg", "flPointsMsg", "flTreasuryHint", "flHistory", "flNftHeading", "flCollections"].forEach(function (id) {
      var e = document.getElementById(id); if (e) e.classList.add("f3d-hide");
    });
    var amtEl = $("flAmount"); if (amtEl) { amtEl.type = "number"; amtEl.min = "1"; amtEl.placeholder = "Points"; }
    var ptsWrap = $("f3dPtsWrap");
    if (amtEl && ptsWrap) ptsWrap.appendChild(amtEl);
    var quick = $("flQuick"); if (quick && ptsWrap) ptsWrap.appendChild(quick);

    // events
    wrap.querySelectorAll("[data-game]").forEach(function (b) { b.addEventListener("click", function () { openGame(b.getAttribute("data-game")); }); });
    $("f3dBack").addEventListener("click", backToPick);
    document.querySelectorAll(".f3d-mode").forEach(function (b) { b.addEventListener("click", function () { if (state.busy) return; setMode(b.getAttribute("data-mode")); }); });
    $("f3dGo").addEventListener("click", startFlip);
    $("f3dSound").addEventListener("click", function () { state.sound = !state.sound; $("f3dSound").classList.toggle("off", !state.sound); });
    $("f3dVib").addEventListener("click", function () { state.vib = !state.vib; $("f3dVib").classList.toggle("off", !state.vib); });
    watchResults();
  }

  function boot() { buildUI(); }
  document.addEventListener("DOMContentLoaded", boot);
  if (document.readyState !== "loading") boot();
  window.addEventListener("hashchange", function () { setTimeout(boot, 80); });
  window.__beliefFlip3D = { open: openGame, back: backToPick };
})();
