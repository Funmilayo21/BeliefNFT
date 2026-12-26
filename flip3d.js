/* ==========================================================
   BELIEF — Flip 3D gaming layer (Three.js) — premium emerald/gold
   Front-end only. All outcomes still come from the existing handlers:
     Points mode -> #flPointsBtn (backend flipPoints: 30% win / 70% lose)
     NFT mode    -> #flNftBtn    (FlipVault V5 flipMixed on-chain)
   This file adds: "Choose Your Game" screen, Points/NFT mode choice,
   3D coin / treasure box / prize wheel / cards, wager stepper, sounds,
   vibration and result reveals. Odds are not shown.
   ========================================================== */
(function beliefFlip3D() {
  var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
  var THREE = null, loading = null;
  var S = { game: null, mode: "points", sound: true, vib: true, busy: false, pickedCard: 1, result: null, assets: {}, renderer: null, scene: null, camera: null, content: null, raf: 0 };

  /* ---------------- sound ---------------- */
  var actx = null;
  function ac() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); return actx; } catch (e) { return null; } }
  function tone(freq, dur, type, vol, slideTo) {
    if (!S.sound) return; var c = ac(); if (!c) return;
    try { var o = c.createOscillator(), g = c.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.06, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur + 0.02); } catch (e) {}
  }
  function noise(dur, vol) {
    if (!S.sound) return; var c = ac(); if (!c) return;
    try { var n = c.sampleRate * dur, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; g.gain.value = vol || 0.05; s.connect(g); g.connect(c.destination); s.start(); } catch (e) {}
  }
  var sfx = {
    spin: function () { tone(380, 0.45, "triangle", 0.05, 900); },
    land: function () { tone(170, 0.16, "square", 0.06, 90); tone(1300, 0.22, "sine", 0.05, 720); },
    shake: function () { noise(0.2, 0.045); },
    open: function () { tone(280, 0.35, "triangle", 0.06, 1150); noise(0.35, 0.045); },
    wheel: function () { tone(240, 1.3, "sawtooth", 0.028, 110); },
    card: function () { noise(0.1, 0.045); tone(680, 0.1, "triangle", 0.04, 1100); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { tone(f, 0.2, "sine", 0.06); }, i * 85); }); },
    lose: function () { tone(300, 0.35, "sine", 0.05, 150); }
  };
  function vibrate(ms) { try { if (S.vib && navigator.vibrate) navigator.vibrate(ms || 15); } catch (e) {} }

  /* ---------------- styles (reference: black + emerald + gold) ---------------- */
  var CSS = ''
    + '#f3d{--f-gold:#F5C542;--f-gold2:#FFE08A;--f-gold-d:#9A6B12;--f-em:#12B76A;--f-em2:#2BE07A;--f-em-d:#0A5A3C;--f-bg:#06110D;--f-panel:#08130F;--f-line:rgba(245,197,66,.28);--f-txt:#EAF3EC;--f-mut:#9AB3A5;position:relative;margin:0 0 10px;font-family:var(--body);color:var(--f-txt)}'
    + '#f3d *{box-sizing:border-box}'
    + '.f3d-panel{position:relative;background:radial-gradient(700px 300px at 50% 0%,#0D2B20 0%,#06110D 62%);border:1px solid var(--f-line);border-radius:26px;padding:16px 16px 18px;box-shadow:0 24px 60px -28px rgba(0,0,0,.75),inset 0 1px 0 rgba(255,255,255,.05);overflow:hidden}'
    + '.f3d-panel::before{content:"";position:absolute;inset:-1px;border-radius:26px;pointer-events:none;background:linear-gradient(180deg,rgba(43,224,122,.25),transparent 30%);opacity:.6}'
    + '.f3d-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;position:relative;z-index:2}'
    + '.f3d-brand{display:flex;align-items:center;gap:9px;font-family:var(--display);font-weight:700;font-size:17px;letter-spacing:.01em;color:#fff}'
    + '.f3d-brand i{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#1E6B4C,#0A2A1E);border:2px solid var(--f-gold);color:var(--f-gold);font-style:normal;font-family:var(--display);font-weight:700;font-size:19px}'
    + '.f3d-brand em{font-style:normal;color:var(--f-em2)}'
    + '.f3d-x{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#fff;display:grid;place-items:center;cursor:pointer;font-size:16px;line-height:1}'
    + '.f3d-x:hover{background:rgba(255,255,255,.12)}'
    + '.f3d-title{text-align:center;margin:6px 0 16px;position:relative;z-index:2}'
    + '.f3d-title h3{margin:0;font-family:var(--display);font-weight:700;font-size:clamp(24px,3.4vw,34px);letter-spacing:-.02em;color:#fff}'
    + '.f3d-title h3 em{font-style:normal;color:var(--f-em2)}'
    + '.f3d-title p{margin:6px 0 0;color:var(--f-mut);font-size:13.5px}'
    + '.f3d-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;position:relative;z-index:2}'
    + '.f3d-card{position:relative;background:linear-gradient(180deg,#0C1F18,#07130F);border:1px solid rgba(245,197,66,.22);border-radius:18px;padding:12px 10px 12px;text-align:center;cursor:pointer;color:var(--f-txt);transition:transform .2s cubic-bezier(.2,.8,.2,1),box-shadow .2s ease,border-color .2s ease;font-family:var(--body)}'
    + '.f3d-card:hover{transform:translateY(-5px);border-color:var(--f-gold);box-shadow:0 16px 34px -18px rgba(245,197,66,.65)}'
    + '.f3d-ico{height:104px;border-radius:12px;display:grid;place-items:center;margin-bottom:8px;background:radial-gradient(90px 70px at 50% 45%,#123A2B 0%,#06110D 78%);overflow:hidden}'
    + '.f3d-ico svg{width:86px;height:86px;filter:drop-shadow(0 8px 14px rgba(0,0,0,.55))}'
    + '.f3d-card h4{margin:0 0 2px;font-family:var(--body);font-weight:800;font-size:14.5px;color:#fff}'
    + '.f3d-card p{margin:0 0 9px;font-size:11px;color:var(--f-mut);line-height:1.35;min-height:28px}'
    + '.f3d-play{display:inline-flex;align-items:center;gap:5px;background:var(--f-em2);color:#04170E;border-radius:999px;padding:6px 14px;font-size:12px;font-weight:800}'
    + '.f3d-play svg{width:11px;height:11px}'

    + '.f3d-game{display:none}'
    + '.f3d-game.on{display:flex;flex-direction:column;position:fixed;inset:0;z-index:950;border-radius:0;padding:14px 16px 18px;background:radial-gradient(900px 480px at 50% 0%,#0D2B20 0%,#06110D 62%);overflow:auto}'
    + '.f3d-game.on .f3d-stage{flex:1 1 auto;height:auto;min-height:240px;max-height:none}'
    + '.f3d-game.on .f3d-bar,.f3d-game.on .f3d-mode,.f3d-game.on .f3d-ctrl,.f3d-game.on .f3d-msg,.f3d-game.on .f3d-hint,.f3d-game.on .f3d-tools{flex:0 0 auto}'
    + 'body.f3d-open{overflow:hidden}'
    + '.f3d-game.on{display:block}'
    + '.f3d-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;position:relative;z-index:3;margin-bottom:6px}'
    + '.f3d-back{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);color:#fff;border-radius:999px;padding:7px 14px;font-weight:700;font-size:12px;cursor:pointer}'
    + '.f3d-back:hover{background:rgba(255,255,255,.13)}'
    + '.f3d-gtitle{display:flex;align-items:center;gap:8px;font-family:var(--display);font-weight:700;font-size:20px;color:#fff;letter-spacing:-.01em}'
    + '.f3d-gtitle svg{width:24px;height:24px}'
    + '.f3d-bal{display:inline-flex;align-items:center;gap:6px;background:rgba(18,183,106,.18);border:1px solid rgba(43,224,122,.45);color:#B8FFD8;border-radius:999px;padding:6px 12px;font-family:var(--mono);font-size:12px;font-weight:700}'
    + '.f3d-bal::before{content:"";width:12px;height:12px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FFE08A,#C9962B);display:inline-block}'

    + '.f3d-stage{position:relative;height:min(46vh,360px);min-height:240px;border-radius:18px;overflow:hidden;background:radial-gradient(360px 220px at 50% 38%,#0F3526 0%,#07130F 62%,#040B08 100%);border:1px solid rgba(43,224,122,.12)}'
    + '.f3d-stage canvas{display:block;width:100%!important;height:100%!important}'
    + '.f3d-fb{position:absolute;inset:0;display:none;place-items:center;text-align:center;padding:20px;color:var(--f-mut);font-size:13px}'
    + '.f3d-fb.on{display:grid}'
    + '.f3d-res{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.6);opacity:0;pointer-events:none;text-align:center;transition:transform .35s cubic-bezier(.2,1.4,.4,1),opacity .25s ease;z-index:6;padding:0 14px}'
    + '.f3d-res.on{opacity:1;transform:translate(-50%,-50%) scale(1)}'
    + '.f3d-res b{display:block;font-family:var(--display);font-weight:700;font-size:clamp(26px,4.6vw,42px);letter-spacing:-.02em;color:var(--f-gold2);text-shadow:0 6px 24px rgba(0,0,0,.7)}'
    + '.f3d-res.lose b{color:#FF9B8A}'
    + '.f3d-res span{display:block;margin-top:4px;font-size:12.5px;color:#EAF3EC;font-weight:600}'

    + '.f3d-mode{display:flex;justify-content:center;gap:8px;margin-top:12px;position:relative;z-index:3}'
    + '.f3d-mbtn{appearance:none;border:1px solid rgba(245,197,66,.3);background:rgba(0,0,0,.25);color:#DCE9E1;border-radius:999px;padding:8px 18px;font-family:var(--body);font-weight:800;font-size:12.5px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}'
    + '.f3d-mbtn.on{background:linear-gradient(180deg,#1A5E43,#0D3A29);border-color:var(--f-gold);color:#fff;box-shadow:0 8px 20px -10px rgba(245,197,66,.6)}'
    + '.f3d-mbtn svg{width:14px;height:14px}'

    + '.f3d-ctrl{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px;margin-top:12px;position:relative;z-index:3}'
    + '.f3d-side{display:flex;gap:8px;align-items:center}'
    + '.f3d-side button{appearance:none;border:1px solid rgba(245,197,66,.35);background:rgba(0,0,0,.3);color:#F4E3B0;border-radius:999px;padding:9px 18px;font-weight:800;font-size:12.5px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}'
    + '.f3d-side button.on{background:linear-gradient(180deg,#1A5E43,#0D3A29);border-color:var(--f-gold);color:#fff}'
    + '.f3d-wager{display:inline-flex;align-items:center;gap:6px;color:#DCE9E1;font-size:12.5px;font-weight:700}'
    + '.f3d-wager .lbl{color:var(--f-mut);font-weight:700}'
    + '.f3d-wager .step{width:30px;height:30px;border-radius:50%;border:1px solid rgba(245,197,66,.4);background:rgba(0,0,0,.3);color:#F5C542;font-size:16px;font-weight:800;cursor:pointer;line-height:1}'
    + '.f3d-wager input{width:74px;text-align:center;background:#0B1B15;border:1px solid rgba(245,197,66,.35);border-radius:10px;color:#fff;font-family:var(--mono);font-size:14px;padding:8px 6px}'
    + '.f3d-wager input::-webkit-outer-spin-button,.f3d-wager input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}'
    + '.f3d-go{appearance:none;border:0;background:linear-gradient(180deg,#2BE07A,#12A85E);color:#04170E;border-radius:999px;padding:11px 34px;font-family:var(--body);font-weight:900;font-size:14px;cursor:pointer;box-shadow:0 12px 26px -12px rgba(43,224,122,.85);display:inline-flex;align-items:center;gap:8px;letter-spacing:.01em}'
    + '.f3d-go.gold{background:linear-gradient(180deg,#FFE08A,#E8B230);box-shadow:0 12px 26px -12px rgba(245,197,66,.9)}'
    + '.f3d-go:disabled{opacity:.5;cursor:default}'
    + '.f3d-go svg{width:15px;height:15px}'
    + '.f3d-msg{margin-top:10px;text-align:center;font-size:12.5px;color:var(--f-mut);min-height:16px;position:relative;z-index:3}'
    + '.f3d-msg.ok{color:#B8FFD8}.f3d-msg.err{color:#FF9B8A}'
    + '.f3d-hint{margin-top:8px;text-align:center;font-family:var(--display);font-weight:700;font-size:15px;color:#fff}'
    + '.f3d-hint small{display:block;font-family:var(--body);font-weight:600;font-size:11.5px;color:var(--f-mut);margin-top:2px}'
    + '.f3d-tools{display:flex;justify-content:center;gap:8px;margin-top:10px;position:relative;z-index:3}'
    + '.f3d-tool{width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#DCE9E1;display:grid;place-items:center;cursor:pointer;font-size:12px}'
    + '.f3d-tool.off{opacity:.35}'
    + '.f3d-domcards{position:absolute;inset:0;display:none;align-items:center;justify-content:center;gap:22px;z-index:4;perspective:1200px}'
    + '.f3d-domcards.on{display:flex}'
    + '.f3d-dcard{width:132px;height:188px;position:relative;cursor:pointer;transform-style:preserve-3d;transition:transform .45s cubic-bezier(.2,.8,.2,1)}'
    + '.f3d-dcard:hover{transform:translateY(-10px)}'
    + '.f3d-dcard.picked{transform:translateY(-14px)}'
    + '.f3d-dcard.flipped{transform:translateY(-8px) rotateY(180deg)}'
    + '.f3d-dface{position:absolute;inset:0;border-radius:14px;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:grid;place-items:center;box-shadow:0 18px 34px -16px rgba(0,0,0,.7);overflow:hidden}'
    + '.f3d-dback{background:radial-gradient(circle at 50% 42%,#0E2A1F 0%,#0B1B15 60%,#06110D 100%);border:3px solid #F5C542;box-shadow:0 18px 34px -16px rgba(0,0,0,.7),inset 0 0 0 4px rgba(245,197,66,.25)}'
    + '.f3d-dback::before{content:"";position:absolute;inset:10px;border-radius:9px;border:1px solid rgba(245,197,66,.45)}'
    + '.f3d-dback b{position:relative;z-index:1;width:62px;height:62px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#2A7A5A,#0E2A1F);border:3px solid #F5C542;color:#F5C542;font-family:var(--display);font-weight:700;font-size:32px}'
    + '.f3d-dfront{transform:rotateY(180deg);flex-direction:column;gap:4px;text-align:center;background:#0E6A49;border:3px solid #F5C542;color:#FFF3C4;font-family:var(--display);font-weight:700}'
    + '.f3d-dfront.lose{background:#12251D}'
    + '.f3d-dfront b{font-size:34px;line-height:1;letter-spacing:-.02em}'
    + '.f3d-dfront span{font-family:var(--body);font-weight:800;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase}'
    + '.f3d-dhint{position:absolute;left:0;right:0;bottom:12px;text-align:center;font-family:var(--body);font-weight:700;font-size:12px;color:#B8FFD8;z-index:5}'
    + '@media(max-width:560px){.f3d-domcards{gap:10px}.f3d-dcard{width:92px;height:132px}.f3d-dback b{width:44px;height:44px;font-size:23px}.f3d-dfront b{font-size:26px}}'
    + '.f3d-gate{display:none;align-items:center;justify-content:center;gap:10px;margin:0 0 12px;padding:10px 14px;border-radius:14px;background:rgba(245,197,66,.12);border:1px solid rgba(245,197,66,.45);color:#FFE9A8;font-weight:700;font-size:12.5px;position:relative;z-index:3}'
    + '.f3d-gate button{appearance:none;border:0;background:linear-gradient(180deg,#FFE08A,#E8B230);color:#04170E;border-radius:999px;padding:7px 16px;font-weight:900;font-size:12px;cursor:pointer}'
    + '.f3d-wallet{margin:2px 0 14px;position:relative;z-index:3}'
    + '.f3d-wallet .fl-wallet{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:10px 12px;margin:0;display:flex;flex-direction:column;gap:6px}'
    + '.f3d-wallet .fl-wallet-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}'
    + '.f3d-wallet .fl-wallet-label{color:#DCE9E1;font-family:var(--body);font-weight:700;font-size:12.5px}'
    + '.f3d-wallet .fl-wallet-label::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#2BE07A;margin-right:7px;vertical-align:middle;box-shadow:0 0 0 3px rgba(43,224,122,.25)}'
    + '.f3d-wallet .fl-wallet-msg{color:#9AB3A5;font-size:11.5px}'
    + '.f3d-wallet .fl-wallet-warn{color:#FF9B8A;font-size:11.5px}'
    + '.f3d-wallet .fl-pill{background:rgba(18,183,106,.2);border:1px solid rgba(43,224,122,.5);color:#B8FFD8;border-radius:999px;padding:6px 12px;font-family:var(--mono);font-size:12px}'
    + '.f3d-wallet #flConnectBtn{background:linear-gradient(180deg,#2BE07A,#12A85E)!important;color:#04170E!important;border:0!important;border-radius:999px!important;padding:8px 18px!important;font-weight:900!important;box-shadow:0 10px 22px -12px rgba(43,224,122,.9)}'
    + '.f3d-prizes{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:7px;margin-top:14px;position:relative;z-index:3}'
    + '.f3d-prizes-t{width:100%;text-align:center;font-family:var(--body);font-size:10.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--f-mut);margin-bottom:2px}'
    + '.f3d-pz{display:inline-flex;flex-direction:column;align-items:center;gap:1px;padding:5px 11px;border-radius:999px;border:1px solid rgba(245,197,66,.35);background:rgba(0,0,0,.28);color:#FFE9A8;font-family:var(--body);font-weight:800;font-size:11.5px;white-space:nowrap}'
    + '.f3d-pz small{font-weight:600;font-size:9.5px;color:var(--f-mut);letter-spacing:0}'
    + '.f3d-pz.nft{background:linear-gradient(180deg,#1A5E43,#0D3A29);border-color:var(--f-gold);color:#fff}'
    + '.f3d-pz.nft small{color:#BFE9D2}'
    + '.f3d-pz.lose{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.16);color:#C9D8CF}'

    /* ---------- ARCADE LAYOUT (reference: dark emerald + gold game console) ---------- */
    + '.f3d-game.on{display:grid;grid-template-columns:minmax(0,1fr) 300px;grid-template-areas:"bar bar" "stage side" "mode side" "hint side" "ctrl side" "msg side" "tools side";column-gap:18px;align-content:start;align-items:start}'
    + '.f3d-game.on .f3d-bar{grid-area:bar}'
    + '.f3d-game.on .f3d-stage{grid-area:stage;border-radius:26px;border:2px solid rgba(245,197,66,.55);box-shadow:0 0 0 6px rgba(245,197,66,.08),0 30px 70px -30px rgba(0,0,0,.9),inset 0 0 60px rgba(0,0,0,.55)}'
    + '.f3d-game.on .f3d-mode{grid-area:mode;justify-content:center}'
    + '.f3d-game.on .f3d-hint{grid-area:hint}'
    + '.f3d-game.on .f3d-ctrl{grid-area:ctrl}'
    + '.f3d-game.on .f3d-msg{grid-area:msg}'
    + '.f3d-game.on .f3d-tools{grid-area:tools}'
    + '.f3d-arcside{grid-area:side;background:linear-gradient(180deg,rgba(10,32,24,.95),rgba(6,17,13,.95));border:1px solid rgba(245,197,66,.35);border-radius:22px;padding:16px 14px;box-shadow:0 24px 60px -30px rgba(0,0,0,.9)}'
    + '.f3d-arcside h5{margin:0 0 4px;font-family:var(--display);font-weight:700;font-size:17px;color:#fff;letter-spacing:-.01em;display:flex;align-items:center;gap:8px}'
    + '.f3d-arcside h5::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--f-gold);box-shadow:0 0 10px var(--f-gold)}'
    + '.f3d-arcside p{margin:0 0 12px;font-size:11.5px;color:var(--f-mut);line-height:1.4}'
    + '.f3d-odds-list{display:flex;flex-direction:column;gap:7px}'
    + '.f3d-odd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08);font-family:var(--body);font-weight:800;font-size:12.5px;color:#EAF3EC}'
    + '.f3d-odd b{font-family:var(--mono);font-size:12px;color:#FFE08A;font-weight:700}'
    + '.f3d-odd.nft{background:linear-gradient(90deg,rgba(245,197,66,.22),rgba(18,183,106,.18));border-color:rgba(245,197,66,.55);color:#fff}'
    + '.f3d-odd.nft b{color:#FFE08A}'
    + '.f3d-odd.lose{background:rgba(255,255,255,.03);color:#C9D8CF;border-color:rgba(255,255,255,.10)}'
    + '.f3d-odd.lose b{color:#9AB3A5}'
    + '.f3d-odd .dot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:8px;vertical-align:middle}'
    + '.f3d-arcside .f3d-arcnote{margin-top:12px;padding:9px 11px;border-radius:12px;background:rgba(43,224,122,.10);border:1px solid rgba(43,224,122,.35);color:#B8FFD8;font-size:11px;line-height:1.4;font-weight:600}'
    + '@media(max-width:900px){'
    + '  .f3d-game.on{display:flex;flex-direction:column;gap:8px}'
    + '  .f3d-arcside{order:20;padding:12px 11px;border-radius:18px}'
    + '  .f3d-odds-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}'
    + '  .f3d-odd{padding:7px 9px;font-size:11px}'
    + '  .f3d-arcside h5{font-size:15px}.f3d-arcside p{display:none}.f3d-arcside .f3d-arcnote{margin-top:8px;font-size:10px}'
    + '}'
    + '.f3d-hide{display:none!important}'
    + '.f3d-side #flOwnedList{display:flex;flex-wrap:wrap;gap:6px;max-height:70px;overflow:auto;justify-content:center}'
    + '@media(max-width:760px){'
    + '  .f3d-panel{padding:12px 11px 14px;border-radius:22px}'
    + '  .f3d-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}'
    + '  .f3d-ico{height:84px}.f3d-ico svg{width:68px;height:68px}'
    + '  .f3d-card h4{font-size:13.5px}.f3d-card p{font-size:10.5px;min-height:26px}'
    + '  .f3d-stage{height:38vh;min-height:210px}'
    + '  .f3d-gtitle{font-size:16px}.f3d-gtitle svg{width:20px;height:20px}'
    + '  .f3d-bal{font-size:11px;padding:5px 9px}'
    + '  .f3d-go{flex:1 1 100%;justify-content:center}'
    + '  .f3d-game.on{padding:10px 10px 14px}'
    + '  .f3d-bar{flex-wrap:nowrap;gap:6px}'
    + '  .f3d-back{flex:0 0 auto;padding:6px 10px;font-size:11.5px}'
    + '  .f3d-gtitle{flex:1 1 auto;min-width:0;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '  .f3d-bal{flex:0 0 auto;font-size:10.5px;padding:4px 8px}'
    + '  .f3d-mode{gap:6px;margin-top:8px}.f3d-mbtn{padding:7px 12px;font-size:11.5px}'
    + '  .f3d-ctrl{gap:6px;margin-top:8px}.f3d-wager input{width:64px}'
    + '  .f3d-side button{padding:7px 12px;font-size:11.5px}'
    + '}';

  function injectCSS() { if (document.getElementById("f3dStyle")) return; var st = document.createElement("style"); st.id = "f3dStyle"; st.textContent = CSS; document.head.appendChild(st); }
  function $(id) { return document.getElementById(id); }

  function paintBal() {
    var b = $("f3dBal"); if (!b) return;
    if (S.mode === "nft") { b.textContent = "NFT mode"; return; }
    var bal = $("flAvailable"), avail = $("flEarned"), net = $("flNet");
    var txt = bal && bal.textContent ? bal.textContent.trim() : "";
    if (!txt || txt === "—" || txt === "-") txt = net && net.textContent ? net.textContent.trim() : "0";
    b.textContent = txt + " pts";
  }

  function walletConnected() {
    try {
      var pill = document.getElementById("flWalletPill");
      if (pill && !pill.hidden && (pill.textContent || "").trim().length > 0) return true;
      var nb = document.getElementById("navWalletBtn");
      if (nb && /0x[0-9a-fA-F]{2,}/.test(nb.textContent || "")) return true;
    } catch (e) {}
    return false;
  }
  function gateNote(show) {
    var el = document.getElementById("f3dGate");
    if (!el) return;
    el.style.display = show ? "flex" : "none";
    if (show) { var b = document.getElementById("f3dGateBtn"); if (b) { var c = document.getElementById("flConnectBtn"); b.onclick = function () { if (c) c.click(); }; } }
  }
  function msg(t, c) { var m = $("f3dMsg"); if (m) { m.className = "f3d-msg" + (c ? " " + c : ""); m.textContent = t || ""; } }
  function busy(b) { S.busy = b; var g = $("f3dGo"); if (g) g.disabled = !!b; document.querySelectorAll(".f3d-side button,.f3d-mbtn").forEach(function (x) { x.disabled = !!b; }); }

  /* ---------------- Three ---------------- */
  function ensureThree() {
    if (THREE) return Promise.resolve(THREE);
    if (loading) return loading;
    loading = import(THREE_URL).then(function (m) { THREE = m; return m; }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  function canvasTex(w, h, draw) { var c = document.createElement("canvas"); c.width = w; c.height = h; var g = c.getContext("2d"); draw(g, w, h); var t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t; }
  function goldFaceTex(side) {
    return canvasTex(512, 512, function (g, w, h) {
      var gr = g.createRadialGradient(w * 0.35, h * 0.3, 20, w / 2, h / 2, w * 0.62);
      gr.addColorStop(0, "#FFF6D2"); gr.addColorStop(0.35, "#F3CE62"); gr.addColorStop(0.7, "#C9962B"); gr.addColorStop(1, "#8A5E18");
      g.fillStyle = gr; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(90,58,10,.8)"; g.lineWidth = 12; g.beginPath(); g.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "rgba(255,246,210,.7)"; g.lineWidth = 4; g.beginPath(); g.arc(w / 2, h / 2, w * 0.39, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#3B2606"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "700 220px Georgia, 'Times New Roman', serif"; g.fillText("B", w / 2, h / 2 + 6);
      g.font = "700 34px Arial, sans-serif"; g.fillStyle = "rgba(59,38,6,.9)"; g.fillText(side === "heads" ? "HEADS" : "TAILS", w / 2, h * 0.81);
      g.font = "600 22px Arial, sans-serif"; g.fillStyle = "rgba(59,38,6,.65)"; g.fillText("BELIEF", w / 2, h * 0.16);
    });
  }
  function wheelTex(weights) {
    var labels = ["Lose", "NFT", "+3", "+6", "+9", "+12", "+15"];
    var cols = ["#0B1F17", "#F5C542", "#12B76A", "#0C3A2A", "#12B76A", "#0C3A2A", "#0B1F17"];
    return canvasTex(1024, 1024, function (g, w, h) {
      var cx = w / 2, cy = h / 2, r = w / 2, a = -Math.PI / 2;
      for (var i = 0; i < weights.length; i++) {
        var span = weights[i] / 100 * Math.PI * 2;
        g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a, a + span); g.closePath();
        g.fillStyle = cols[i]; g.fill(); g.strokeStyle = "#F5C542"; g.lineWidth = 6; g.stroke();
        if (weights[i] >= 4) { g.save(); g.translate(cx, cy); g.rotate(a + span / 2); g.fillStyle = i === 1 ? "#1B2A24" : "#FFF3C4"; g.textAlign = "right"; g.textBaseline = "middle"; g.font = "800 50px Arial, sans-serif"; g.fillText(labels[i], r - 46, 0); g.restore(); }
        a += span;
      }
      g.beginPath(); g.arc(cx, cy, r * 0.17, 0, Math.PI * 2); g.fillStyle = "#08130F"; g.fill(); g.strokeStyle = "#F5C542"; g.lineWidth = 10; g.stroke();
      g.fillStyle = "#F5C542"; g.font = "700 84px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("B", cx, cy + 6);
    });
  }
  function cardBackTex() {
    return canvasTex(512, 720, function (g, w, h) {
      g.fillStyle = "#0B1B15"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#F5C542"; g.lineWidth = 16; g.strokeRect(22, 22, w - 44, h - 44);
      g.strokeStyle = "rgba(245,197,66,.55)"; g.lineWidth = 4; g.strokeRect(48, 48, w - 96, h - 96);
      g.save(); g.translate(w / 2, h / 2);
      for (var i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.strokeStyle = "rgba(245,197,66,.22)"; g.beginPath(); g.moveTo(0, 40); g.lineTo(0, -230); g.stroke(); }
      g.fillStyle = "#0E2A1F"; g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#F5C542"; g.lineWidth = 10; g.stroke();
      g.fillStyle = "#F5C542"; g.font = "700 110px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("B", 0, 10);
      g.restore();
    });
  }
  function cardFrontTex(outcome) {
    var win = outcome !== "lose";
    var txt = outcome === "nft" ? "NFT" : outcome === "lose" ? "LOST" : "+" + outcome;
    var sub = outcome === "nft" ? "YOU WON AN NFT" : outcome === "lose" ? "TO TREASURY" : "POINTS WON";
    return canvasTex(512, 720, function (g, w, h) {
      g.fillStyle = win ? "#0E6A49" : "#12251D"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#F5C542"; g.lineWidth = 16; g.strokeRect(22, 22, w - 44, h - 44);
      g.fillStyle = "#FFF3C4"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "700 " + (txt.length > 4 ? 150 : 200) + "px Georgia, serif"; g.fillText(txt, w / 2, h * 0.44);
      g.font = "800 34px Arial, sans-serif"; g.fillText(sub, w / 2, h * 0.74);
    });
  }
  function canvasMat(draw, w, h) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
    return new THREE.MeshBasicMaterial({ map: t });
  }
  function drawWheel(g, w, h, weights) {
    var labels = ["Lose", "NFT", "+3", "+6", "+9", "+12", "+15"];
    var cols = ["#0B1F17", "#F5C542", "#12B76A", "#0C3A2A", "#12B76A", "#0C3A2A", "#0B1F17"];
    var cx = w / 2, cy = h / 2, r = w / 2, a = -Math.PI / 2;
    for (var i = 0; i < weights.length; i++) {
      var span = weights[i] / 100 * Math.PI * 2;
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a, a + span); g.closePath();
      g.fillStyle = cols[i]; g.fill(); g.strokeStyle = "#F5C542"; g.lineWidth = 8; g.stroke();
      if (weights[i] >= 3) {
        g.save(); g.translate(cx, cy); g.rotate(a + span / 2);
        g.fillStyle = i === 1 ? "#1B2A24" : "#FFF3C4"; g.textAlign = "right"; g.textBaseline = "middle";
        g.font = "900 58px Arial, sans-serif"; g.fillText(labels[i], r - 46, 0);
        g.restore();
      }
      a += span;
    }
    g.beginPath(); g.arc(cx, cy, r * 0.18, 0, Math.PI * 2); g.fillStyle = "#08130F"; g.fill(); g.strokeStyle = "#F5C542"; g.lineWidth = 12; g.stroke();
    g.fillStyle = "#F5C542"; g.font = "700 96px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("B", cx, cy + 8);
  }
  function drawCardBack(g, w, h) {
    g.fillStyle = "#ff0000"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#F5C542"; g.lineWidth = 16; g.strokeRect(22, 22, w - 44, h - 44);
    g.strokeStyle = "rgba(245,197,66,.55)"; g.lineWidth = 4; g.strokeRect(48, 48, w - 96, h - 96);
    g.save(); g.translate(w / 2, h / 2);
    for (var i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.strokeStyle = "rgba(245,197,66,.22)"; g.beginPath(); g.moveTo(0, 40); g.lineTo(0, -230); g.stroke(); }
    g.fillStyle = "#0E2A1F"; g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#F5C542"; g.lineWidth = 10; g.stroke();
    g.fillStyle = "#F5C542"; g.font = "700 110px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("B", 0, 10);
    g.restore();
  }
  function drawCardFront(g, w, h, outcome) {
    var win = outcome !== "lose";
    var txt = outcome === "nft" ? "NFT" : outcome === "lose" ? "LOST" : "+" + outcome;
    var sub = outcome === "nft" ? "YOU WON AN NFT" : outcome === "lose" ? "TO TREASURY" : "POINTS WON";
    g.fillStyle = win ? "#0E6A49" : "#12251D"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#F5C542"; g.lineWidth = 16; g.strokeRect(22, 22, w - 44, h - 44);
    g.fillStyle = "#FFF3C4"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "700 " + (txt.length > 4 ? 150 : 200) + "px Georgia, serif"; g.fillText(txt, w / 2, h * 0.44);
    g.font = "800 34px Arial, sans-serif"; g.fillText(sub, w / 2, h * 0.74);
  }
  function glowTex() { return canvasTex(256, 256, function (g, w, h) { var gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,238,170,1)"); gr.addColorStop(0.4, "rgba(245,197,66,.5)"); gr.addColorStop(1, "rgba(245,197,66,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }); }

  function initRenderer(host) {
    if (S.renderer) return true;
    if (!THREE) return false;
    try {
      var r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.setSize(host.clientWidth || 600, host.clientHeight || 320);
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
      r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
      host.insertBefore(r.domElement, host.firstChild);
      S.renderer = r;
      var sc = new THREE.Scene();
      var cam = new THREE.PerspectiveCamera(38, (host.clientWidth || 600) / (host.clientHeight || 320), 0.1, 100);
      var env = canvasTex(512, 256, function (g, w, h) {
        var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#fff2c8"); gr.addColorStop(0.35, "#2f8f6a"); gr.addColorStop(0.62, "#0c1f18"); gr.addColorStop(1, "#e8c25a");
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.ellipse(w * 0.3, h * 0.22, 60, 24, 0, 0, Math.PI * 2); g.fill();
      });
      env.mapping = THREE.EquirectangularReflectionMapping; sc.environment = env;
      sc.add(new THREE.HemisphereLight(0xfff6dc, 0x14261e, 1.25));
      sc.add(new THREE.AmbientLight(0xffffff, 0.5));
      var front = new THREE.DirectionalLight(0xffffff, 2.0); front.position.set(0, 2.5, 8); sc.add(front);
      var key = new THREE.DirectionalLight(0xfff0c0, 2.4); key.position.set(4, 7, 5); key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 1; key.shadow.camera.far = 20; key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 5; key.shadow.camera.bottom = -5; sc.add(key);
      var rim = new THREE.PointLight(0x2be07a, 20, 14, 2); rim.position.set(-4, 2, 3); sc.add(rim);
      var goldL = new THREE.PointLight(0xffd36a, 14, 12, 2); goldL.position.set(3, 3, -2); sc.add(goldL);
      var floor = new THREE.Mesh(new THREE.CircleGeometry(4.4, 64), new THREE.MeshStandardMaterial({ color: 0x0a1a14, roughness: 0.55, metalness: 0.3 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -1.75; floor.receiveShadow = true; sc.add(floor);
      var ring = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.02, 64), new THREE.MeshBasicMaterial({ color: 0x2be07a, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = -1.74; sc.add(ring);
      var content = new THREE.Group(); sc.add(content);
      S.scene = sc; S.camera = cam; S.content = content;
      window.addEventListener("resize", resize);
      return true;
    } catch (e) { return false; }
  }
  function resize() {
    if (!S.renderer) return;
    var h = $("f3dStage"); if (!h) return;
    var w = h.clientWidth, hh = h.clientHeight;
    if (w < 10 || hh < 10) return;
    var cv = S.renderer.domElement;
    var curW = cv.width / (S.renderer.getPixelRatio() || 1), curH = cv.height / (S.renderer.getPixelRatio() || 1);
    if (Math.abs(curW - w) < 1 && Math.abs(curH - hh) < 1) return;
    S.renderer.setSize(w, hh, false);
    S.camera.aspect = w / hh; S.camera.updateProjectionMatrix();
  }
  function clearStage() { if (S.content) while (S.content.children.length) S.content.remove(S.content.children[S.content.children.length - 1]); if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }
  function loop(fn) {
    var t0 = performance.now();
    (function tick(now) {
      S.raf = requestAnimationFrame(tick);
      try {
        // don't burn battery when the Games page or game panel is hidden
        var v = document.getElementById("view-flip");
        var g = document.getElementById("f3dGame");
        if (!v || !v.classList.contains("on") || !g || !g.classList.contains("on")) return;
      } catch (e) {}
      try { resize(); } catch (e) {}
      try { fn((now - t0) / 1000); } catch (e) {}
      try { if (S.renderer) S.renderer.render(S.scene, S.camera); } catch (e) {}
    })(t0);
  }

  /* ---------------- 3D builders ---------------- */
  function buildCoin() {
    var g = new THREE.Group();
    var edgeMat = new THREE.MeshStandardMaterial({ color: 0xE8C25A, metalness: 0.55, roughness: 0.28, emissive: 0x6a4a10, emissiveIntensity: 0.55 });
    var edge = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.16, 72, 1, true), edgeMat);
    edge.rotation.x = Math.PI / 2; edge.castShadow = true; g.add(edge);
    function faceMat(side) {
      var m = new THREE.MeshBasicMaterial({ color: 0xF3CE62 });
      try {
        var tex = goldFaceTex(side);
        var img = new Image();
        img.onload = function () { var t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; m.map = t; m.color.set(0xffffff); m.needsUpdate = true; };
        img.src = tex.image.toDataURL("image/png");
      } catch (e) {}
      return m;
    }
    var heads = new THREE.Mesh(new THREE.CircleGeometry(1.44, 72), faceMat("heads"));
    heads.position.z = 0.082; g.add(heads);
    var tails = new THREE.Mesh(new THREE.CircleGeometry(1.44, 72), faceMat("tails"));
    tails.position.z = -0.082; tails.rotation.y = Math.PI; g.add(tails);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.085, 14, 90), edgeMat));
    var halo = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.15, 64), new THREE.MeshBasicMaterial({ color: 0xF5C542, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    halo.position.z = -0.4; g.add(halo);
    g.position.y = 0.1; S.content.add(g);
    return { group: g };
  }
  function buildBox() {
    var g = new THREE.Group();
    var wood = new THREE.MeshStandardMaterial({ color: 0x0F2A20, roughness: 0.42, metalness: 0.35 });
    var gold = new THREE.MeshStandardMaterial({ color: 0xE8C25A, metalness: 0.75, roughness: 0.22, emissive: 0x3a2600, emissiveIntensity: 0.6 });
    var body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.6), wood); body.position.y = -0.4; body.castShadow = true; body.receiveShadow = true; g.add(body);
    var b1 = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 1.66), gold); b1.position.y = 0.16; g.add(b1);
    var b2 = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 1.66), gold); b2.position.y = -0.94; g.add(b2);
    var strap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.22, 1.66), gold); strap.position.y = -0.4; g.add(strap);
    var lid = new THREE.Group(); lid.position.set(0, 0.22, -0.8);
    var lidTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.42, 1.72), wood); lidTop.position.set(0, 0.21, 0.8); lidTop.castShadow = true; lid.add(lidTop);
    var lidBand = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.12, 1.78), gold); lidBand.position.set(0, 0.04, 0.8); lid.add(lidBand);
    var clasp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.08), gold); clasp.position.set(0, 0.02, 1.66); lid.add(clasp);
    g.add(lid);
    // glowing question mark plane on the front
    var qTex = canvasTex(256, 256, function (c, w, h) { c.clearRect(0, 0, w, h); c.fillStyle = "#FFE08A"; c.font = "900 190px Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.shadowColor = "#F5C542"; c.shadowBlur = 30; c.fillText("?", w / 2, h / 2 + 10); });
    var q = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: qTex, transparent: true }));
    q.position.set(0, -0.4, 0.82); g.add(q);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffe9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(0.2, 0.2, 1); glow.position.set(0, 0.3, 0); g.add(glow);
    var light = new THREE.PointLight(0xffe08a, 0, 9, 2); light.position.set(0, 0.5, 0); g.add(light);
    var reward = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 1), new THREE.MeshStandardMaterial({ color: 0xF5C542, metalness: 0.8, roughness: 0.18, emissive: 0x4a3400, emissiveIntensity: 0.7 }));
    reward.position.set(0, 0.1, 0); reward.scale.setScalar(0.001); reward.castShadow = true; g.add(reward);
    g.position.y = 0.2; S.content.add(g);
    return { group: g, lid: lid, glow: glow, light: light, reward: reward, q: q };
  }
  function buildWheel(weights) {
    var g = new THREE.Group();
    var face = new THREE.Mesh(new THREE.CircleGeometry(1.9, 96), canvasMat(function (c, w, h) { drawWheel(c, w, h, weights); }, 1024, 1024));
    face.position.z = 0.13; g.add(face);
    var gold = new THREE.MeshStandardMaterial({ color: 0xE8C25A, metalness: 0.8, roughness: 0.22, emissive: 0x3a2600, emissiveIntensity: 0.55 });
    var side = new THREE.MeshStandardMaterial({ color: 0x0c1f18, roughness: 0.45, metalness: 0.4 });
    var body = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.24, 96, 1, true), side);
    body.rotation.x = Math.PI / 2; g.add(body);
    var back = new THREE.Mesh(new THREE.CircleGeometry(1.9, 96), side); back.position.z = -0.13; back.rotation.y = Math.PI; g.add(back);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.1, 16, 96), gold); g.add(rim);
    var pointer = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0xFFE08A, metalness: 0.7, roughness: 0.2, emissive: 0x3a2600, emissiveIntensity: 0.6 }));
    pointer.position.set(0, 2.35, 0.28); pointer.rotation.x = Math.PI; pointer.rotation.y = Math.PI / 4; g.add(pointer);
    g.position.y = 0.2; S.content.add(g);
    return { group: g };
  }
  function buildCards() {
    var g = new THREE.Group(), cards = [];
    for (var i = 0; i < 3; i++) {
      var card = new THREE.Group();
      var backMat = canvasMat(drawCardBack, 512, 720);
      var face = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.04), backMat);
      face.position.z = 0; card.add(face);
      card.position.set((i - 1) * 1.85, 0.1, 0);
      card.rotation.y = (i - 1) * -0.12;
      card.userData = { idx: i, baseX: (i - 1) * 1.85, baseRotY: (i - 1) * -0.12, faceMat: backMat, picked: false };
      g.add(card); cards.push(card);
    }
    g.position.y = 0.1; S.content.add(g);
    return { group: g, cards: cards };
  }

  /* ---------------- game flow ---------------- */
  var W_DEFAULT = [55, 5, 15, 12, 8, 3, 2];
  function weights() {
    var w = W_DEFAULT.slice(), box = $("flPtsOdds");
    if (box) { var n = (box.textContent || "").match(/(\d+)%/g) || []; if (n.length >= 7) { var p = n.slice(0, 7).map(function (x) { return parseInt(x, 10); }); if (p.reduce(function (a, b) { return a + b; }, 0) === 100) w = p; } }
    return w;
  }
  function outIndex(o) { if (o === "lose") return 0; if (o === "nft") return 1; var n = parseInt(String(o).replace("+", ""), 10) || 3, i = [3, 6, 9, 12, 15].indexOf(n); return i >= 0 ? i + 2 : 2; }
  var TITLES = { coin: "Coin Flip", wheel: "Prize Wheel", box: "Mystery Box", cards: "Card Pick" };

  function setMode(mode) {
    S.mode = mode;
    document.querySelectorAll(".f3d-mbtn").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-mode") === mode); });
    var pts = $("f3dPtsWrap"), nft = $("f3dNftWrap"), go = $("f3dGo"), hint = $("f3dHint");
    var g = S.game;
    var label = { coin: "Flip", wheel: "Spin", box: "Open Box", cards: "Reveal Card" }[g] || "Play";
    if (go) go.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>' + label;
    if (go) go.className = "f3d-go" + (g === "box" ? " gold" : "");
    if (pts) pts.style.display = mode === "points" ? "flex" : "none";
    if (nft) nft.style.display = mode === "nft" ? "flex" : "none";
    paintBal();
    if (hint) {
      if (g === "cards") hint.innerHTML = "Pick a Card<small>Reveal your reward!</small>";
      else hint.innerHTML = "";
    }
    if (mode === "points") msg(g === "coin" ? "Choose Heads or Tails, set your wager and press Flip." : g === "wheel" ? "Set your wager and press Spin." : g === "box" ? "Set your wager and press Open Box." : "Pick a card, set your wager and press Reveal Card.");
    else msg("Choose one of your BELIEF NFTs, then press " + label + " — the vault decides on-chain.");
  }

  function resetDomCards() {
    document.querySelectorAll(".f3d-dcard").forEach(function (c) { c.classList.remove("flipped", "picked"); var f = c.querySelector(".f3d-dfront"); if (f) { f.className = "f3d-dface f3d-dfront"; f.innerHTML = "<b>?</b><span>pick</span>"; } });
    S.pickedCard = 1;
    var h = $("f3dCardHint"); if (h) h.textContent = "Tap a card to pick it";
  }
  /* ---------------- wallet sync (disconnect / switch account) ---------------- */
  function initWalletSync() {
    if (window.__f3dWalletSync) return;
    window.__f3dWalletSync = true;
    var eth = window.ethereum;
    S.lastAcct = null;
    function acct() {
      try { if (eth && eth.request) return eth.request({ method: "eth_accounts" }).then(function (l) { return (l && l[0]) ? String(l[0]).toLowerCase() : ""; }).catch(function () { return ""; }); } catch (e) {}
      return Promise.resolve("");
    }
    acct().then(function (a0) {
      S.lastAcct = a0;
      // wallet already authorised: make sure the flip module is attached to it
      if (a0) { var pill = $("flWalletPill"); if (!pill || pill.hidden) { var c = $("flConnectBtn"); if (c && !c.hidden) { try { c.click(); } catch (e) {} } } }
    });
    function onAccounts(list) {
      var a1 = (list && list[0]) ? String(list[0]).toLowerCase() : "";
      if (S.lastAcct === null) { S.lastAcct = a1; return; }
      if (a1 === S.lastAcct) return;
      S.lastAcct = a1;
      // account disconnected or switched -> start clean so the right wallet is shown
      if (S.busy) return;
      try { location.reload(); } catch (e) {}
    }
    try {
      if (eth && eth.on) { eth.on("accountsChanged", onAccounts); eth.on("disconnect", function () { onAccounts([]); }); }
      else if (eth && eth.addListener) { eth.addListener("accountsChanged", onAccounts); }
    } catch (e) {}
    window.addEventListener("focus", function () { acct().then(function (a1) { onAccounts(a1 ? [a1] : []); }); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) acct().then(function (a1) { onAccounts(a1 ? [a1] : []); }); });
  }


  /* ---------------- arcade sidebar: Rewards & Odds ---------------- */
  function buildArcSide() {
    var game = $("f3dGame"); if (!game || $("f3dArcSide")) return;
    var side = document.createElement("aside");
    side.className = "f3d-arcside";
    side.id = "f3dArcSide";
    game.appendChild(side);
    paintArcSide();
    // refresh whenever the on-chain odds text changes
    var box = $("flPtsOdds");
    if (box) { try { new MutationObserver(paintArcSide).observe(box, { childList: true, characterData: true, subtree: true }); } catch (e) {} }
  }
  function paintArcSide() {
    var side = $("f3dArcSide"); if (!side) return;
    var w = weights();
    var cols = ["#9AB3A5", "#F5C542", "#2BE07A", "#1E9E68", "#2BE07A", "#1E9E68", "#9AB3A5"];
    var labels = ["Lose", "NFT", "+3 pts", "+6 pts", "+9 pts", "+12 pts", "+15 pts"];
    var rows = "";
    for (var i = 0; i < 7; i++) {
      var cls = i === 1 ? " nft" : (i === 0 ? " lose" : "");
      rows += '<div class="f3d-odd' + cls + '"><span><span class="dot" style="background:' + cols[i] + '"></span>' + labels[i] + '</span><b>' + w[i] + '%</b></div>';
    }
    side.innerHTML = '<h5>Rewards &amp; Odds</h5><p>Decided on-chain — the vault rolls the result before the animation lands.</p><div class="f3d-odds-list">' + rows + '</div><div class="f3d-arcnote">NFT win pays a random BELIEF NFT from the vault. Points wins keep your NFT in your wallet. Lose sends it to the treasury.</div>';
  }

  function wireDomCards() {
    document.querySelectorAll(".f3d-dcard").forEach(function (c) {
      c.addEventListener("click", function () {
        if (S.game !== "cards" || S.busy) return;
        S.pickedCard = parseInt(c.getAttribute("data-dc"), 10) || 0;
        document.querySelectorAll(".f3d-dcard").forEach(function (x) { x.classList.toggle("picked", x === c); });
        sfx.card(); vibrate(8);
        var h = $("f3dCardHint"); if (h) h.textContent = "Card " + (S.pickedCard + 1) + " selected — press Reveal Card";
        msg("Card " + (S.pickedCard + 1) + " selected — press Reveal Card.", "ok");
      });
    });
  }

  function openGame(g) {
    if (!walletConnected()) {
      gateNote(true);
      try { var c0 = document.getElementById("flConnectBtn"); if (c0) { c0.scrollIntoView({ behavior: "smooth", block: "center" }); } } catch (e) {}
      return;
    }
    gateNote(false);
    S.game = g;
    var pick = $("f3dPick"), game = $("f3dGame");
    if (!pick || !game) return;
    pick.classList.add("f3d-hide"); game.classList.add("on");
    document.body.classList.add("f3d-open");
    try { document.getElementById("f3d").style.display = ""; } catch (e) {}
    var t = $("f3dGTitle"); if (t) t.innerHTML = GAME_ICON[g] + "<span>" + TITLES[g] + "</span>";
    buildArcSide(); paintArcSide();
    setMode(S.mode);
    loadScene(g);
  }
  function backToPick() {
    if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0;
    var game = $("f3dGame"), pick = $("f3dPick");
    if (game) game.classList.remove("on");
    if (pick) pick.classList.remove("f3d-hide");
    document.body.classList.remove("f3d-open");
    hideResult();
    msg("");
  }

  function loadScene(g) {
    var stage = $("f3dStage"); if (!stage) return;
    hideResult();
    var dom = $("f3dDomCards");
    if (dom) dom.classList.toggle("on", g === "cards");
    if (g === "cards") {
      // CSS 3D cards (no WebGL needed)
      var cvs = stage.querySelector("canvas"); if (cvs) cvs.style.display = "none";
      resetDomCards();
      return;
    }
    if (dom) dom.classList.remove("on");
    var cvsOld = stage.querySelector("canvas"); if (cvsOld) cvsOld.style.display = "";
    // wait for the fullscreen panel to finish laying out before sizing the renderer
    requestAnimationFrame(function () { requestAnimationFrame(function () { loadSceneNow(g); }); });
  }
  function loadSceneNow(g) {
    var stage = $("f3dStage"); if (!stage) return;
    ensureThree().then(function () {
      if (!initRenderer(stage)) { var fb = $("f3dFb"); if (fb) fb.classList.add("on"); return; }
      resize(); clearStage();
      setTimeout(resize, 60);
      var fb = $("f3dFb"); if (fb) fb.classList.remove("on");
      S.result = null; var cam = S.camera;
      if (g === "coin") { cam.position.set(0, 0.75, 6.8); cam.lookAt(0, 0.05, 0); S.assets = buildCoin(); loop(function (t) { var a = S.assets.group; a.rotation.y = Math.sin(t * 0.8) * 0.26; a.rotation.x = Math.sin(t * 1.1) * 0.06; a.position.y = 0.1 + Math.sin(t * 1.6) * 0.05; }); }
      if (g === "wheel") { cam.position.set(0, 0.9, 6.4); cam.lookAt(0, 0.15, 0); S.assets = buildWheel(weights()); loop(function (t) { S.assets.group.rotation.y = Math.sin(t * 0.6) * 0.05; }); }
      if (g === "box") { cam.position.set(0, 1.3, 6.0); cam.lookAt(0, 0.1, 0); S.assets = buildBox(); loop(function (t) { S.assets.group.rotation.y = Math.sin(t * 0.7) * 0.22; }); }
      if (g === "cards") { cam.position.set(0, 0.5, 5.4); cam.lookAt(0, 0.05, 0); S.assets = buildCards(); loop(function (t) { S.assets.cards.forEach(function (c, i) { c.position.y = 0.1 + Math.sin(t * 1.4 + i * 0.8) * 0.04; }); }); }
      var cv = S.renderer.domElement;
      cv.style.cursor = g === "cards" ? "pointer" : "default";
      cv.onclick = function (ev) {
        if (g !== "cards" || S.busy) return;
        var r = cv.getBoundingClientRect(), nx = ((ev.clientX - r.left) / r.width) * 2 - 1;
        var pick = nx < -0.33 ? 0 : nx > 0.33 ? 2 : 1;
        S.pickedCard = pick;
        S.assets.cards.forEach(function (c, i) { c.userData.picked = i === pick; });
        sfx.card(); vibrate(8);
        msg("Card " + (pick + 1) + " selected — press Reveal Card.", "ok");
      };
    }).catch(function () { var fb = $("f3dFb"); if (fb) { fb.classList.add("on"); fb.textContent = "3D isn't available on this device — the game still works. Press the button and the result will show here."; } });
  }

  /* ---------------- result detection (existing handlers) ---------------- */
  var PROGRESS_RE = /confirm|waiting|approving|pending|sending|processing|checking|loading|…|\.\.\./i;
  function readPoints() {
    var m = $("flPointsMsg"); if (!m) return null;
    var t = (m.textContent || "").trim(); if (!t || t === (S.prevPtsMsg || "")) return null;
    if (PROGRESS_RE.test(t) && !/won|lost/i.test(t)) return null;
    if (/won|win|doubled|\+\s*\d+\s*points?/i.test(t)) return { outcome: "win", text: t };
    if (/lost|lose|treasury/i.test(t)) return { outcome: "lose", text: t };
    return { outcome: "error", text: t };
  }
  function readNft() {
    var e = $("flNftResult"); if (!e) return null;
    var t = (e.textContent || "").trim();
    if (t && t !== (S.prevNft || "") && !/ready when you are|pick|choose/i.test(t)) {
      var pm = /\+\s*(\d+)\s*points?/i.exec(t);
      if (pm) return { outcome: "+" + pm[1], text: t };
      if (e.classList.contains("lose") || /lost/i.test(t)) return { outcome: "lose", text: t };
      if (e.classList.contains("win") || /won/i.test(t)) return { outcome: "nft", text: t };
    }
    var nm = $("flNftMsg"); if (nm) {
      var mt = (nm.textContent || "").trim();
      if (mt && mt !== (S.prevNftMsg || "") && !PROGRESS_RE.test(mt)) return { outcome: "error", text: mt };
    }
    return null;
  }
  function watch() {
    var pm = $("flPointsMsg");
    if (pm && !pm.__w) { pm.__w = 1; new MutationObserver(function () { if (!S.busy) return; var r = readPoints(); if (!r) return; if (r.outcome === "error") { busy(false); msg(r.text, "err"); } else S.result = r; }).observe(pm, { childList: true, characterData: true, subtree: true }); }
    var ne = $("flNftResult");
    if (ne && !ne.__w) { ne.__w = 1; new MutationObserver(function () { if (!S.busy) return; var r = readNft(); if (r) S.result = r; }).observe(ne, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"] }); }
  }

  /* ---------------- reveal + animations ---------------- */
  function showResult(out, text) {
    var el = $("f3dRes"); if (!el) return;
    var big = out === "lose" ? "No luck" : out === "nft" ? "You won an NFT!" : out === "win" ? "You won!" : "You won +" + String(out).replace("+", "") + " points!";
    el.className = "f3d-res on" + (out === "lose" ? " lose" : "");
    el.innerHTML = "<b>" + big + "</b><span>" + String(text || "").replace(/</g, "&lt;") + "</span>";
    if (out === "lose") sfx.lose(); else sfx.win();
    vibrate(out === "lose" ? 30 : [18, 35, 25]);
  }
  function hideResult() { var e = $("f3dRes"); if (e) { e.className = "f3d-res"; e.innerHTML = ""; } }

  function selectedOwnedToken() {
    try {
      var sel = document.querySelector("#flOwnedList .tok.sel, #flOwnedList .sel, #flOwnedList .selected, #flOwnedList [aria-selected='true'], #flOwnedList [data-sel='1']");
      if (sel) return true;
      var any = document.querySelector("#flOwnedList .tok, #flOwnedList [data-id], #flOwnedList button");
      if (!any) return true; // no list rendered yet: let the app show its own message
      return false;
    } catch (e) { return true; }
  }
  function snapText(id) { var e = $(id); return e ? (e.textContent || "").trim() : ""; }
  function start() {
    if (S.busy) return;
    if (!walletConnected()) { msg("Connect your wallet to play.", "err"); gateNote(true); return; }
    var g = S.game;
    if (S.mode === "points") {
      var a = $("flAmount"), v = a ? parseInt(a.value, 10) : 0;
      if (!v || v < 1) { msg("Enter the points you want to wager.", "err"); return; }
    } else {
      /* let the app validate the NFT selection and surface its own message */
    }
    hideResult(); S.result = null; busy(true);
    // clear previous messages so an identical new result is still detected
    try {
      var _pm = $("flPointsMsg"); if (_pm) _pm.textContent = "";
      var _nm = $("flNftMsg"); if (_nm) _nm.textContent = "";
      var _nr = $("flNftResult"); if (_nr) { _nr.textContent = ""; _nr.className = "flip-result"; }
    } catch (e) {}
    S.prevNft = ""; S.prevNftMsg = ""; S.prevPtsMsg = "";
    msg(g === "coin" ? "Flipping the coin…" : g === "wheel" ? "Spinning the wheel…" : g === "box" ? "Opening the box…" : "Revealing your card…");
    var t0 = performance.now();
    sfx.spin(); vibrate(12);
    if (g === "coin") animCoin(); if (g === "wheel") animWheel(); if (g === "box") animBox(); if (g === "cards") animCards();
    var btn = S.mode === "points" ? $("flPointsBtn") : $("flNftBtn");
    if (!btn) { busy(false); msg("Connect your wallet to use NFT mode, or switch to Points.", "err"); return; }
    btn.click();
    var minDur = g === "coin" ? 1500 : g === "box" ? 1600 : g === "wheel" ? 2400 : 800;
    var maxWait = S.mode === "points" ? 25000 : 120000;
    var poll = setInterval(function () {
      // surface app errors immediately (no NFT selected, wallet rejected, wrong network, …)
      if (!S.result) {
        var errTxt = "";
        if (S.mode === "points") { var pm = snapText("flPointsMsg"); if (pm && /couldn|can't|cannot|error|failed|not enough|need|invalid|connect|enter|reject|must|first|minimum|maximum/i.test(pm)) errTxt = pm; }
        else { var nm = snapText("flNftMsg"); if (nm && nm !== S.prevNftMsg && /pick|select|connect|wallet|approve|reject|denied|fail|error|not |can't|couldn|insufficient/i.test(nm)) errTxt = nm; }
        if (errTxt) {
          clearInterval(poll); busy(false);
          msg(errTxt, "err");
          // stop the reveal animation: clear pending result
          return;
        }
      }
      if (S.result && S.result.outcome === "error") {
        clearInterval(poll); busy(false); msg(S.result.text, "err"); S.result = null; return;
      }
      if (S.result) {
        clearInterval(poll);
        var wait = Math.max(0, minDur - (performance.now() - t0));
        setTimeout(function () {
          busy(false);
          showResult(S.result.outcome, S.result.text);
          paintBal();
          msg("");
        }, wait);
      } else if (performance.now() - t0 > maxWait) {
        clearInterval(poll); busy(false);
        msg(S.mode === "points" ? "No response from the server — please try again." : "Still waiting for the transaction — check your wallet.", "err");
      }
    }, 120);
  }

  function animCoin() {
    var a = S.assets; if (!a || !a.group) return;
    var t0 = performance.now(), dur = 1400, landed = false;
    (function frame() {
      var p = Math.min(1, (performance.now() - t0) / dur);
      var ease = 1 - Math.pow(1 - p, 2.2);
      a.group.rotation.y = ease * 7 * Math.PI * 2;
      a.group.rotation.x = Math.sin(p * Math.PI) * 0.35;
      a.group.position.y = 0.1 + Math.sin(Math.PI * p) * 1.05;
      if (p >= 1 && !landed) {
        landed = true; sfx.land(); vibrate(22);
        a.group.rotation.x = 0; a.group.position.y = 0.1;
        var settle = function () {
          var side = (S.result && S.result.outcome === "lose") ? 1 : 0;
          var from = a.group.rotation.y, to = Math.round(from / (Math.PI * 2)) * Math.PI * 2 + side * Math.PI, s0 = performance.now();
          (function tick() { var q = Math.min(1, (performance.now() - s0) / 400); a.group.rotation.y = from + (to - from) * (1 - Math.pow(1 - q, 3)); if (q < 1) requestAnimationFrame(tick); })();
        };
        if (S.result) settle(); else { var w = setInterval(function () { if (S.result) { clearInterval(w); settle(); } }, 60); }
      }
      if (p < 1) requestAnimationFrame(frame);
    })();
  }
  function animBox() {
    var a = S.assets; if (!a || !a.group) return;
    var t0 = performance.now(), shakeEnd = 1400, opened = false;
    (function frame() {
      var el = performance.now() - t0;
      if (el < shakeEnd) {
        var inten = 0.03 + (el / shakeEnd) * 0.16;
        a.group.position.x = (Math.random() - 0.5) * inten; a.group.position.z = (Math.random() - 0.5) * inten;
        a.group.rotation.z = (Math.random() - 0.5) * inten * 0.5;
        if (Math.random() < 0.1) sfx.shake();
        requestAnimationFrame(frame);
      } else if (!opened) {
        opened = true; a.group.position.x = 0; a.group.position.z = 0; a.group.rotation.z = 0;
        sfx.open(); vibrate([18, 28, 36]);
        var o0 = performance.now();
        (function tick() {
          var q = Math.min(1, (performance.now() - o0) / 650), e = 1 - Math.pow(1 - q, 3);
          a.lid.rotation.x = -1.95 * e; a.glow.material.opacity = 0.95 * e; a.glow.scale.setScalar(0.2 + 4.6 * e);
          a.light.intensity = 40 * e; a.reward.scale.setScalar(0.001 + e); a.reward.position.y = 0.1 + e * 1.15; a.reward.rotation.y += 0.06;
          if (a.q) a.q.material.opacity = Math.max(0, 1 - q * 2);
          if (q < 1) requestAnimationFrame(tick);
        })();
      }
    })();
  }
  function animWheel() {
    var a = S.assets; if (!a || !a.group) return;
    sfx.wheel();
    var t0 = performance.now(), dur = 2300, settled = false;
    (function frame() {
      var p = Math.min(1, (performance.now() - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      a.group.rotation.y = e * Math.PI * 2 * 6;
      if (p >= 1 && !settled) {
        settled = true; sfx.land();
        var w = setInterval(function () {
          if (!S.result) return;
          clearInterval(w);
          var wts = weights(), idx = outIndex(S.result.outcome), acc = 0;
          for (var i = 0; i < idx; i++) acc += wts[i];
          var mid = (acc + wts[idx] / 2) / 100 * Math.PI * 2;
          var from = a.group.rotation.y;
          var want = -mid - Math.PI / 2 + Math.round(from / (Math.PI * 2)) * Math.PI * 2 + Math.PI * 2;
          var s0 = performance.now();
          (function tick() { var q = Math.min(1, (performance.now() - s0) / 500); a.group.rotation.y = from + (want - from) * (1 - Math.pow(1 - q, 3)); if (q < 1) requestAnimationFrame(tick); })();
        }, 60);
      } else if (p < 1) requestAnimationFrame(frame);
    })();
  }
  function animCards() {
    var dom = $("f3dDomCards");
    if (dom && dom.classList.contains("on")) {
      var cards = document.querySelectorAll(".f3d-dcard");
      var pick = (S.pickedCard == null) ? 1 : S.pickedCard;
      cards.forEach(function (x, i) { x.classList.toggle("picked", i === pick); });
      sfx.card(); vibrate(10);
      var w = setInterval(function () {
        if (!S.result) return;
        clearInterval(w);
        var out = S.result.outcome, c = cards[pick];
        if (!c) return;
        var f = c.querySelector(".f3d-dfront");
        if (f) {
          if (out === "nft") { f.className = "f3d-dface f3d-dfront"; f.innerHTML = "<b>NFT</b><span>you won</span>"; }
          else if (out === "lose") { f.className = "f3d-dface f3d-dfront lose"; f.innerHTML = "<b>LOST</b><span>to treasury</span>"; }
          else if (out === "win") { f.className = "f3d-dface f3d-dfront"; f.innerHTML = "<b>WIN</b><span>points doubled</span>"; }
          else { f.className = "f3d-dface f3d-dfront"; f.innerHTML = "<b>+" + String(out).replace("+", "") + "</b><span>points won</span>"; }
        }
        c.classList.add("flipped");
        var h = $("f3dCardHint"); if (h) h.textContent = "";
      }, 80);
      return;
    }
    var a = S.assets; if (!a || !a.cards) return;
    var idx = S.pickedCard == null ? 1 : S.pickedCard, card = a.cards[idx], t0 = performance.now(), up = false;
    (function frame() {
      var p = Math.min(1, (performance.now() - t0) / 500);
      card.position.y = 0.1 + Math.sin(Math.PI * p) * 0.5;
      if (p >= 1 && !up) {
        up = true; sfx.card();
        var w = setInterval(function () {
          if (!S.result) return;
          clearInterval(w);
          var out = S.result.outcome;
          try {
            var cc = document.createElement("canvas"); cc.width = 512; cc.height = 720;
            drawCardFront(cc.getContext("2d"), 512, 720, out);
            var tt = new THREE.CanvasTexture(cc); tt.colorSpace = THREE.SRGBColorSpace; tt.needsUpdate = true;
            card.userData.faceMat.map = tt; card.userData.faceMat.needsUpdate = true;
          } catch (e) {}
          var r0 = performance.now();
          (function tick() { var q = Math.min(1, (performance.now() - r0) / 600); card.rotation.y = card.userData.baseRotY + (1 - Math.pow(1 - q, 3)) * Math.PI; if (q < 1) requestAnimationFrame(tick); })();
        }, 60);
      }
      if (p < 1) requestAnimationFrame(frame);
    })();
  }

  /* ---------------- UI ---------------- */
  var GAME_ICON = {
    coin: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#F5C542" stroke="#FFF0C0" stroke-width="3"/><circle cx="32" cy="32" r="18" fill="none" stroke="#9A6B12" stroke-width="2"/><text x="32" y="41" text-anchor="middle" font-size="24" font-family="Georgia" font-weight="700" fill="#3B2606">B</text></svg>',
    box: '<svg viewBox="0 0 64 64"><rect x="11" y="28" width="42" height="25" rx="4" fill="#0F2A20" stroke="#F5C542" stroke-width="3"/><rect x="9" y="19" width="46" height="11" rx="3" fill="#F5C542"/><rect x="29" y="19" width="6" height="34" fill="#F5C542"/><text x="32" y="45" text-anchor="middle" font-size="14" font-family="Georgia" font-weight="700" fill="#FFE08A">?</text></svg>',
    wheel: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="23" fill="#12B76A" stroke="#F5C542" stroke-width="4"/><path d="M32 32L32 9A23 23 0 0 1 52 22Z" fill="#F5C542"/><path d="M32 32L52 22A23 23 0 0 1 50 48Z" fill="#0C3A2A"/><circle cx="32" cy="32" r="7" fill="#08130F" stroke="#F5C542" stroke-width="3"/><text x="32" y="36" text-anchor="middle" font-size="9" font-family="Georgia" font-weight="700" fill="#F5C542">B</text><path d="M32 3l5 9H27z" fill="#FFE08A"/></svg>',
    cards: '<svg viewBox="0 0 64 64"><rect x="10" y="14" width="24" height="36" rx="4" transform="rotate(-10 22 32)" fill="#0B1B15" stroke="#F5C542" stroke-width="3"/><rect x="28" y="14" width="24" height="36" rx="4" transform="rotate(8 40 32)" fill="#0E2A1F" stroke="#F5C542" stroke-width="3"/><text x="40" y="38" text-anchor="middle" font-size="16" font-family="Georgia" font-weight="700" fill="#F5C542" transform="rotate(8 40 32)">B</text></svg>'
  };
  function pickCard(g) {
    return '<button class="f3d-card" type="button" data-game="' + g + '"><div class="f3d-ico">' + GAME_ICON[g] + '</div><h4>' + TITLES[g] + '</h4><p>' + ({ coin: "Heads or Tails?", wheel: "Spin & Win Big!", box: "Win Amazing Rewards!", cards: "Pick a Card & Win!" })[g] + '</p><span class="f3d-play">Play <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button>';
  }
  function build() {
    var view = document.getElementById("view-flip");
    if (!view || document.getElementById("f3d")) return;
    injectCSS();
    var wrap = document.createElement("div");
    wrap.id = "f3d";
    wrap.innerHTML = ''
      + '<div class="f3d-panel" id="f3dPick">'
      + '  <div class="f3d-head"><div class="f3d-brand"><i>B</i>BELIEF <em>NFT</em></div><button class="f3d-x" type="button" id="f3dClose" aria-label="Close games">✕</button></div>'
      + '  <div class="f3d-title"><h3>Choose Your <em>Game</em></h3><p>Pick a game and start playing!</p></div>'
      + '  <div class="f3d-gate" id="f3dGate"><span>Connect your wallet to play the games</span><button type="button" id="f3dGateBtn">Connect Wallet</button></div>'
      + '  <div class="f3d-cards">' + pickCard("coin") + pickCard("box") + pickCard("wheel") + pickCard("cards") + '</div>'
      + '  <div class="f3d-prizes"><span class="f3d-prizes-t">What you can win</span>'
      + '    <span class="f3d-pz nft">NFT <small>a BELIEF NFT from the vault</small></span>'
      + '    <span class="f3d-pz">+3 pts</span><span class="f3d-pz">+6 pts</span><span class="f3d-pz">+9 pts</span><span class="f3d-pz">+12 pts</span><span class="f3d-pz">+15 pts</span>'
      + '    <span class="f3d-pz lose">Lose <small>your NFT goes to the treasury</small></span>'
      + '  </div>'
      + '</div>'
      + '<div class="f3d-panel f3d-game" id="f3dGame">'
      + '  <div class="f3d-bar">'
      + '    <button class="f3d-back" type="button" id="f3dBack"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>Back</button>'
      + '    <span class="f3d-gtitle" id="f3dGTitle"></span>'
      + '    <span class="f3d-bal" id="f3dBal">0 pts</span>'
      + '  </div>'
      + '  <div class="f3d-stage" id="f3dStage"><div class="f3d-fb" id="f3dFb"></div><div class="f3d-domcards" id="f3dDomCards"><div class="f3d-dcard" data-dc="0"><div class="f3d-dface f3d-dback"><b>B</b></div><div class="f3d-dface f3d-dfront"><b>?</b><span>pick</span></div></div><div class="f3d-dcard" data-dc="1"><div class="f3d-dface f3d-dback"><b>B</b></div><div class="f3d-dface f3d-dfront"><b>?</b><span>pick</span></div></div><div class="f3d-dcard" data-dc="2"><div class="f3d-dface f3d-dback"><b>B</b></div><div class="f3d-dface f3d-dfront"><b>?</b><span>pick</span></div></div><div class="f3d-dhint" id="f3dCardHint">Tap a card to pick it</div></div><div class="f3d-res" id="f3dRes"></div></div>'
      + '  <div class="f3d-mode">'
      + '    <button class="f3d-mbtn on" type="button" data-mode="points"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 8v8"/></svg>Play with Points</button>'
      + '    <button class="f3d-mbtn" type="button" data-mode="nft"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 15l4-4 4 4 3-3 5 5"/></svg>Play with NFT</button>'
      + '  </div>'
      + '  <div class="f3d-hint" id="f3dHint"></div>'
      + '  <div class="f3d-ctrl">'
      + '    <div class="f3d-side" id="f3dCoinSide" style="display:none"><button type="button" data-side="heads" class="on">Heads</button><button type="button" data-side="tails">Tails</button></div>'
      + '    <div class="f3d-side" id="f3dPtsWrap"><span class="f3d-wager"><span class="lbl">Wager:</span><button class="step" type="button" id="f3dMinus">−</button><span id="f3dAmountSlot"></span><button class="step" type="button" id="f3dPlus">+</button></span></div>'
      + '    <div class="f3d-side" id="f3dNftWrap" style="display:none"></div>'
      + '    <button class="f3d-go" type="button" id="f3dGo">Flip</button>'
      + '  </div>'
      + '  <div class="f3d-msg" id="f3dMsg"></div>'
      + '  <div class="f3d-tools"><button class="f3d-tool" type="button" id="f3dSound" title="Sound on/off">♪</button><button class="f3d-tool" type="button" id="f3dVib" title="Vibration on/off">≈</button></div>'
      + '</div>';
    var host = document.getElementById("flipGamesHost");
    if (host) { host.innerHTML = ""; host.appendChild(wrap); } else view.appendChild(wrap);
    // move the wallet connect bar into the games panel (the legacy flip area is hidden)
    var wbar = view.querySelector(".fl-wallet");
    if (wbar) {
      wbar.removeAttribute("style");
      var slot = document.createElement("div");
      slot.className = "f3d-wallet";
      slot.appendChild(wbar);
      var panel = $("f3dPick");
      if (panel) panel.insertBefore(slot, panel.children[1] || null);
    }

    // hide every legacy flip element — only the new games panel stays visible
    Array.prototype.slice.call(view.children).forEach(function (c) { if (c !== wrap && !c.contains(wrap)) c.style.display = "none"; });
    ["flCoinWrap", "flNftCoinWrap", "flPtsOdds", "flPointsBtn", "flNftBtn", "flResult", "flResultSub", "flNftResult", "flNftResultSub", "flNftMsg", "flPointsMsg", "flTreasuryHint", "flHistory", "flNftHeading", "flCollections"].forEach(function (id) { var e = document.getElementById(id); if (e) e.classList.add("f3d-hide"); });
    var owned = $("flOwnedList"), nftWrap = $("f3dNftWrap"); if (owned && nftWrap) { owned.style.display = "flex"; nftWrap.appendChild(owned); }
    // use the app's own wager input (#flAmount) so validation & flips read the same value
    var realAmt = $("flAmount"), slot = $("f3dAmountSlot");
    if (realAmt && slot) {
      realAmt.type = "number"; realAmt.min = "1"; realAmt.inputMode = "numeric";
      realAmt.className = ""; realAmt.style.width = "84px"; realAmt.style.textAlign = "center";
      realAmt.setAttribute("aria-label", "Wager");
      if (!realAmt.value) realAmt.value = "100";
      slot.replaceWith(realAmt);
    }

    wrap.querySelectorAll("[data-game]").forEach(function (b) { b.addEventListener("click", function () { openGame(b.getAttribute("data-game")); }); });
    $("f3dBack").addEventListener("click", backToPick);
    $("f3dClose").addEventListener("click", function () { if (window.__beliefFlip3D && window.__beliefFlip3D.close) window.__beliefFlip3D.close(); });
    document.querySelectorAll(".f3d-mbtn").forEach(function (b) { b.addEventListener("click", function () { if (S.busy) return; setMode(b.getAttribute("data-mode")); }); });
    $("f3dGo").addEventListener("click", start);
    $("f3dSound").addEventListener("click", function () { S.sound = !S.sound; this.classList.toggle("off", !S.sound); });
    $("f3dVib").addEventListener("click", function () { S.vib = !S.vib; this.classList.toggle("off", !S.vib); });
    $("f3dMinus").addEventListener("click", function () { var a = $("flAmount"); if (a) a.value = Math.max(1, (parseInt(a.value, 10) || 0) - 100); });
    $("f3dPlus").addEventListener("click", function () { var a = $("flAmount"); if (a) a.value = (parseInt(a.value, 10) || 0) + 100; });
    document.querySelectorAll("#f3dCoinSide [data-side]").forEach(function (b) { b.addEventListener("click", function () { document.querySelectorAll("#f3dCoinSide [data-side]").forEach(function (x) { x.classList.toggle("on", x === b); }); }); });
    // show heads/tails only for the coin game
    var _open = openGame;
    openGame = function (g) { _open(g); var cs = $("f3dCoinSide"); if (cs) cs.style.display = g === "coin" ? "flex" : "none"; };
    wrap.querySelectorAll("[data-game]").forEach(function (b) { b.onclick = null; b.addEventListener("click", function () { openGame(b.getAttribute("data-game")); }); });
    wireDomCards();
    buildArcSide();
    initWalletSync();
    try {
      ["flAvailable", "flEarned", "flNet"].forEach(function (id) {
        var el = $(id);
        if (el) new MutationObserver(paintBal).observe(el, { childList: true, characterData: true, subtree: true });
      });
      setInterval(paintBal, 1500);
    } catch (e) {}
    watch();
    // keep the gate notice in sync with the wallet connection
    try {
      var _pill = document.getElementById("flWalletPill");
      if (_pill) new MutationObserver(function () { if (walletConnected()) gateNote(false); }).observe(_pill, { attributes: true, attributeFilter: ["hidden"], childList: true, characterData: true, subtree: true });
      var _btn = document.getElementById("flConnectBtn");
      if (_btn) new MutationObserver(function () { if (walletConnected()) gateNote(false); }).observe(_btn, { attributes: true, attributeFilter: ["hidden", "style", "disabled"], childList: true, subtree: true });
    } catch (e) {}
    window.__beliefFlip3D = { open: openGame, back: backToPick, close: backToPick };
  }

  document.addEventListener("DOMContentLoaded", build);
  if (document.readyState !== "loading") build();
  window.addEventListener("hashchange", function () { setTimeout(function () { var d = $("f3d"); if (d) d.style.display = ""; build(); }, 60); });
})();
