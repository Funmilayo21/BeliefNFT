

(function () {
  var CHAIN = { chainId: "0x1237", chainName: "Robinhood Chain", rpcUrls: ["https://rpc.mainnet.chain.robinhood.com"], nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 }, blockExplorerUrls: ["https://robinhoodchain.blockscout.com"] };
  var RPC = "https://rpc.mainnet.chain.robinhood.com";
  var MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";
  var EXPLORER = "https://robinhoodchain.blockscout.com";
  var SEL_DEPOSIT = "0x598b8e71"; // deposit(uint256[])
  var SEL_WITHDRAW = "0x983d95ce"; // withdraw(uint256[])
  var SEL_COUNT = "0x16317c21"; // reserveCount()
  var SEL_RESCUE = "0x6a3ef057"; // rescue(uint256[])
  var SEL_APPROVAL = "0xa22cb465"; // setApprovalForAll(address,bool)
  var SEL_SET_WEIGHTS = "0x6deb4e2b"; // setFlipWeights(uint16,uint16,uint16,uint16,uint16,uint16,uint16)

  function $(id) { return document.getElementById(id); }
  function say(id, t, cls) { var m = $(id); m.textContent = t || ""; m.className = "msg" + (cls ? " " + cls : ""); }
  function pad(n) { var h = BigInt(n).toString(16); while (h.length < 64) h = "0" + h; return h; }
  function padAddr(a) { return String(a).toLowerCase().replace(/^0x/, "").padStart(64, "0"); }
  function encUintArray(ids) { return pad(32) + pad(ids.length) + ids.map(function (x) { return pad(BigInt(x)); }).join(""); }
  function parseIds(s) {
    var ids = String(s || "").split(/[\s,]+/).filter(Boolean);
    if (!ids.length || ids.some(function (x) { return !/^\d+$/.test(x); })) throw new Error("Enter token IDs as whole numbers, separated by commas.");
    return ids;
  }
  function rpc(method, params) {
    return fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.error) throw new Error(j.error.message || "RPC error"); return j.result; });
  }
  var WC_UMD = "https://cdn.jsdelivr.net/npm/@walletconnect/ethereum-provider@2.21.1/dist/index.umd.js";
  var WC_PROJECT_ID = "59e574b87caaa26efbc2f126070c3e3d";
  var HOSTED_URL = "https://beliefnft.site/deploy-flipvault-v5.html";
  var WC_FAIL_MSG = "WalletConnect could not start here. Open this page in a normal browser (Chrome/Safari) on " + HOSTED_URL + ", or open it inside MetaMask/Rabby in-app browser.";
  var wcProvider = null, wcLoading = null;
  var activeProvider = null;
  var activeEntry = null;   // { name, type: "injected"|"wc", icon, provider }
  var connectedAccount = null;
  var connectedChainId = null;
  var connecting = false;
  var announced = {};       // eip6963 uuid/rdns -> entry

  function withTimeout(promise, ms, message) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; reject(new Error(message || "Timed out")); } }, ms);
      Promise.resolve(promise).then(function (v) { if (!done) { done = true; clearTimeout(t); resolve(v); } },
        function (e) { if (!done) { done = true; clearTimeout(t); reject(e); } });
    });
  }
  function setStatus(text, cls) {
    var el = $("walletStatus");
    if (!el) return;
    el.textContent = text || "";
    el.className = "wallet-status" + (cls ? " " + cls : "");
  }
  function detectName(p) {
    if (!p) return "Browser wallet";
    if (p.isRabby) return "Rabby";
    if (p.isCoinbaseWallet) return "Coinbase Wallet";
    if (p.isTrust || p.isTrustWallet) return "Trust Wallet";
    if (p.isMetaMask) return "MetaMask";
    if (p.isBraveWallet) return "Brave Wallet";
    if (p.isOkxWallet) return "OKX Wallet";
    if (p.isWalletConnect) return "WalletConnect";
    return "Browser wallet";
  }
  function chainName(id) {
    var s = String(id || "").toLowerCase();
    if (s === CHAIN.chainId || s === "4663") return "Robinhood Chain (4663)";
    if (s === "0x1") return "Ethereum (1)";
    if (s === "0xa" || s === "10") return "Optimism (10)";
    if (s === "0x2105" || s === "8453") return "Base (8453)";
    if (s === "0x89" || s === "137") return "Polygon (137)";
    if (s === "0xa4b1" || s === "42161") return "Arbitrum (42161)";
    return s ? ("chain " + s) : "unknown chain";
  }
  function isRightChain(id) { return String(id || "").toLowerCase() === CHAIN.chainId; }
  function paintConnected() {
    var sw = $("switchChainBtn");
    if (connectedAccount && activeEntry) {
      var prefix = activeEntry.type === "wc" ? "Connected via WalletConnect: " : "Connected: ";
      setStatus(prefix + connectedAccount + " · " + activeEntry.name + " · " + chainName(connectedChainId), "ok");
      if (sw) sw.hidden = isRightChain(connectedChainId);
      var cb = $("connectBtn");
      if (cb) cb.textContent = "Connected: " + connectedAccount.slice(0, 6) + "…" + connectedAccount.slice(-4);
    } else {
      setStatus("Not connected");
      if (sw) sw.hidden = true;
      var cb2 = $("connectBtn");
      if (cb2) cb2.textContent = "Connect wallet";
    }
  }
  function showEnvBanner() {
    var b = $("envBanner");
    if (!b) return;
    var inFrame = false;
    try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
    var isFile = location.protocol === "file:";
    if (!inFrame && !isFile) { b.hidden = true; return; }
    var msg = inFrame
      ? "This page is running inside a preview frame where wallets are blocked. Open it directly in your browser at " + HOSTED_URL + "."
      : "This page is opened from a local file (file://), where browser wallets usually don’t connect. Upload it to the BELIEF repo root so it is served at " + HOSTED_URL + ".";
    b.innerHTML = "<b>" + msg + "</b><div class=\"row\"><button id=\"copyLinkBtn\" class=\"ghost\" type=\"button\">Copy page link</button><a href=\"" + HOSTED_URL + "\" target=\"_blank\" rel=\"noopener\" style=\"font-size:12.5px;align-self:center\">Open " + HOSTED_URL + "</a></div>";
    b.hidden = false;
    var cpy = $("copyLinkBtn");
    if (cpy) cpy.addEventListener("click", function () {
      var done = function () { cpy.textContent = "Copied!"; setTimeout(function () { cpy.textContent = "Copy page link"; }, 1500); };
      try { navigator.clipboard.writeText(HOSTED_URL).then(done, function () { window.prompt("Copy this link:", HOSTED_URL); }); }
      catch (e) { window.prompt("Copy this link:", HOSTED_URL); }
    });
  }

  // ---------- EIP-6963 multi-wallet discovery ----------
  window.addEventListener("eip6963:announceProvider", function (ev) {
    var d = ev.detail;
    if (!d || !d.info || !d.provider) return;
    var key = d.info.uuid || d.info.rdns || d.info.name;
    if (!key) return;
    announced[key] = {
      id: key, name: d.info.name || detectName(d.provider), icon: d.info.icon || "",
      provider: d.provider, type: "injected"
    };
    if (typeof renderPicker === "function") renderPicker();
  });
  try { window.dispatchEvent(new Event("eip6963:requestProvider")); } catch (e) {}

  function injectedEntries() {
    var out = [];
    var seen = [];
    Object.keys(announced).forEach(function (k) {
      var e = announced[k];
      if (seen.indexOf(e.provider) >= 0) return;
      seen.push(e.provider);
      out.push(e);
    });
    var eth = window.ethereum;
    if (eth) {
      var list = Array.isArray(eth.providers) && eth.providers.length ? eth.providers : [eth];
      list.forEach(function (p) {
        if (!p || seen.indexOf(p) >= 0) return;
        // skip if an announced entry already wraps the same provider
        seen.push(p);
        out.push({ id: "injected-" + out.length, name: detectName(p), icon: "", provider: p, type: "injected" });
      });
    }
    return out;
  }
  function wcEntry() { return { id: "wc", name: "WalletConnect", icon: "", provider: null, type: "wc" }; }

  function loadWC() {
    if (window["@walletconnect/ethereum-provider"]) return Promise.resolve();
    if (wcLoading) return wcLoading;
    wcLoading = withTimeout(new Promise(function (resolve, reject) {
      var sc = document.createElement("script");
      sc.src = WC_UMD; sc.async = true; sc.crossOrigin = "anonymous";
      sc.onload = function () { resolve(); };
      sc.onerror = function () { wcLoading = null; reject(new Error("WalletConnect script failed to load")); };
      document.head.appendChild(sc);
    }), 15000, "WalletConnect script timed out");
    wcLoading.catch(function () { wcLoading = null; });
    return wcLoading;
  }
  async function initWC() {
    if (wcProvider) return wcProvider;
    await loadWC();
    var pkg = window["@walletconnect/ethereum-provider"] || {};
    var EP = pkg.EthereumProvider || pkg.default;
    if (!EP) throw new Error("WalletConnect failed to load.");
    var icons = [];
    var fav = document.querySelector('link[rel~="icon"]');
    if (fav && fav.href) icons.push(fav.href);
    var originUrl = (location.origin && location.origin !== "null") ? location.origin : HOSTED_URL;
    wcProvider = await withTimeout(EP.init({
      projectId: WC_PROJECT_ID,
      chains: [4663],
      optionalChains: [4663],
      rpcMap: { 4663: RPC },
      showQrModal: true,
      metadata: { name: "BELIEF FlipVault V5", description: "Deploy, fund & configure a BELIEF flip vault", url: originUrl, icons: icons }
    }), 15000, "WalletConnect init timed out");
    try {
      wcProvider.on("accountsChanged", function (accts) {
        if (activeEntry && activeEntry.type === "wc") {
          connectedAccount = accts && accts[0] ? accts[0] : null;
          if (!connectedAccount) { activeProvider = null; activeEntry = null; }
          paintConnected();
        }
      });
      wcProvider.on("chainChanged", function (cid) {
        if (activeEntry && activeEntry.type === "wc") { connectedChainId = cid; paintConnected(); }
      });
      wcProvider.on("disconnect", function () {
        if (activeEntry && activeEntry.type === "wc") {
          activeProvider = null; activeEntry = null; connectedAccount = null; wcProvider = null;
          paintConnected();
        }
      });
    } catch (e) {}
    return wcProvider;
  }

  async function connectEntry(entry) {
    if (connecting) return;
    connecting = true;
    var cb = $("connectBtn");
    if (cb) cb.disabled = true;
    try {
      if (entry.type === "wc") {
        setStatus("No browser wallet detected — opening WalletConnect…", "warn");
        var p = null;
        try {
          p = await initWC();
          if (!p.session) {
            setStatus("Opening WalletConnect modal — scan the QR code or pick a mobile wallet…", "warn");
            var accts = await withTimeout(p.connect(), 15000, "WalletConnect timed out");
            if (!accts || !accts.length) {
              var a = await withTimeout(p.request({ method: "eth_accounts" }), 8000, "WalletConnect timed out");
              accts = a;
            }
            if (!accts || !accts.length) throw new Error("WalletConnect returned no account.");
          }
          var wcAccts = (p.session && p.session.namespaces && p.session.namespaces.eip155 && p.session.namespaces.eip155.accounts) || [];
          var wcAddr = (wcAccts.length ? String(wcAccts[0]).split(":").pop() : (p.accounts && p.accounts[0])) || null;
          if (!wcAddr) {
            var cur = await withTimeout(p.request({ method: "eth_accounts" }), 8000, "WalletConnect timed out");
            wcAddr = cur && cur[0];
          }
          if (!wcAddr) throw new Error("WalletConnect returned no account.");
          activeProvider = p;
          activeEntry = { name: "WalletConnect", type: "wc", icon: "", provider: p };
          connectedAccount = wcAddr;
          try { connectedChainId = await withTimeout(p.request({ method: "eth_chainId" }), 8000, "WalletConnect timed out"); } catch (e) { connectedChainId = CHAIN.chainId; }
        } catch (err) {
          var wm = (err && err.message) ? err.message : "";
          setStatus(WC_FAIL_MSG + (wm && !/timed out/i.test(wm) ? " (" + wm + ")" : ""), "err");
          throw new Error(WC_FAIL_MSG);
        }
      } else {
        var prov = entry.provider;
        if (!prov || typeof prov.request !== "function") throw new Error("This wallet does not expose a provider.");
        setStatus("Connecting to " + entry.name + "…", "warn");
        var res = await withTimeout(prov.request({ method: "eth_requestAccounts" }), 60000, "Wallet connection timed out — open your wallet extension and approve the connection.");
        if (!res || !res[0]) throw new Error("Wallet returned no account.");
        activeProvider = prov;
        activeEntry = entry;
        connectedAccount = res[0];
        try { connectedChainId = await withTimeout(prov.request({ method: "eth_chainId" }), 10000, "Chain check timed out"); } catch (e) { connectedChainId = ""; }
        try {
          if (prov.on) {
            prov.on("accountsChanged", function (accts) {
              if (activeProvider === prov) {
                connectedAccount = accts && accts[0] ? accts[0] : null;
                if (!connectedAccount) { activeProvider = null; activeEntry = null; }
                paintConnected();
              }
            });
            prov.on("chainChanged", function (cid) {
              if (activeProvider === prov) { connectedChainId = cid; paintConnected(); }
            });
          }
        } catch (e) {}
      }
      paintConnected();
      var picker = $("walletPicker");
      if (picker) picker.hidden = true;
    } finally {
      connecting = false;
      if (cb) cb.disabled = false;
    }
  }

  function renderPicker() {
    var picker = $("walletPicker");
    if (!picker) return;
    var injected = injectedEntries();
    if (injected.length <= 1) { picker.hidden = true; picker.innerHTML = ""; return; }
    var entries = injected.concat([wcEntry()]);
    picker.hidden = false;
    picker.innerHTML = entries.map(function (e, i) {
      return '<button class="wallet-opt" type="button" data-wallet-idx="' + i + '">' +
        (e.icon ? '<img src="' + String(e.icon).replace(/"/g, "&quot;") + '" alt="">' : "") +
        '<span>' + String(e.name).replace(/[<>&]/g, function (c) { return ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]; }) + '</span></button>';
    }).join("");
    Array.prototype.forEach.call(picker.querySelectorAll("[data-wallet-idx]"), function (b) {
      b.addEventListener("click", function () {
        var e = entries[Number(b.dataset.walletIdx)];
        if (!e) return;
        connectEntry(e).catch(function (err) {
          var m = (err && err.message) ? err.message : String(err);
          if (m !== WC_FAIL_MSG) setStatus(/user rejected|denied/i.test(m) ? "Connection cancelled in wallet." : "Error: " + m, "err");
        });
      });
    });
  }

  async function connectWallet() {
    if (connecting) return;
    if (connectedAccount && activeProvider) { paintConnected(); return; }
    var injected = injectedEntries();
    if (injected.length > 1) {
      renderPicker();
      var picker = $("walletPicker");
      if (picker) picker.hidden = false;
      setStatus("Multiple wallets detected — pick the wallet you want to connect with.", "warn");
      return;
    }
    var entry = injected.length === 1 ? injected[0] : wcEntry();
    try {
      await connectEntry(entry);
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      if (m !== WC_FAIL_MSG) setStatus(/user rejected|denied/i.test(m) ? "Connection cancelled in wallet." : "Error: " + m, "err");
    }
  }

  // Returns the active provider, connecting first if needed (used by all deploy steps).
  async function getEth() {
    if (activeProvider && connectedAccount) return activeProvider;
    var injected = injectedEntries();
    if (injected.length > 1) {
      renderPicker();
      var picker = $("walletPicker");
      if (picker) picker.hidden = false;
      setStatus("Multiple wallets detected — pick the wallet you want to connect with, then press Connect wallet.", "warn");
      throw new Error("Pick a wallet first.");
    }
    var entry = injected.length === 1 ? injected[0] : wcEntry();
    await connectEntry(entry);
    if (!activeProvider) throw new Error("No wallet connected.");
    return activeProvider;
  }
  async function prep(eth) {
    var accts = await withTimeout(eth.request({ method: "eth_requestAccounts" }), 60000, "Wallet connection timed out — open your wallet and approve the request.");
    if (!accts || !accts[0]) throw new Error("Wallet returned no account.");
    connectedAccount = accts[0];
    var cid = await withTimeout(eth.request({ method: "eth_chainId" }), 10000, "Chain check timed out");
    connectedChainId = cid;
    if (String(cid).toLowerCase() !== CHAIN.chainId) {
      setStatus("Switching wallet to Robinhood Chain…", "warn");
      try { await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN.chainId }] }); }
      catch (e) {
        var code = e && (e.code || (e.data && e.data.originalError && e.data.originalError.code));
        if (code === 4902 || code === -32603) await eth.request({ method: "wallet_addEthereumChain", params: [CHAIN] });
        else throw e;
      }
      try { connectedChainId = await eth.request({ method: "eth_chainId" }); } catch (e2) { connectedChainId = CHAIN.chainId; }
    }
    paintConnected();
    return accts[0];
  }

  // ---------- UI wiring ----------
  $("connectBtn").addEventListener("click", function () { connectWallet(); });
  var swBtn = $("switchChainBtn");
  if (swBtn) swBtn.addEventListener("click", async function () {
    if (!activeProvider) { setStatus("Not connected", "err"); return; }
    try {
      await prep(activeProvider);
      setStatus((activeEntry && activeEntry.type === "wc" ? "Connected via WalletConnect: " : "Connected: ") + connectedAccount + " · " + activeEntry.name + " · " + chainName(connectedChainId), "ok");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      setStatus(/user rejected|denied/i.test(m) ? "Network switch cancelled in wallet." : "Couldn’t switch network: " + m, "err");
    }
  });
  showEnvBanner();
  setTimeout(function () {
    renderPicker();
    if (injectedEntries().length === 0) {
      setStatus("Not connected · No browser wallet detected — Connect wallet will open WalletConnect.", "");
    }
  }, 350);

  async function lowFee(extra) {
    var gp;
    try { gp = BigInt(await rpc("eth_gasPrice", [])); } catch (e) { gp = 20000000n; }
    var fee = (gp * 12n) / 10n + 1000000n;
    var out = { gasPrice: "0x" + fee.toString(16) };
    if (extra) for (var k in extra) out[k] = extra[k];
    return out;
  }
  async function estGas(tx, what) {
    var raw;
    try { raw = await rpc("eth_estimateGas", [tx]); } catch (e) { raw = null; }
    if (!raw || !/^0x[0-9a-fA-F]+$/.test(String(raw)) || String(raw) === "0x") {
      throw new Error("Gas estimate failed" + (what ? " for " + what : "") + ". This usually means the transaction would revert (wrong wallet, or the NFTs are already in your wallet / not in the vault) — or the wallet has too little ETH for gas. Nothing was sent.");
    }
    return "0x" + BigInt(raw).toString(16);
  }
  async function waitReceipt(hash) {
    for (var i = 0; i < 60; i++) {
      await new Promise(function (r) { setTimeout(r, 1500); });
      var rec = await rpc("eth_getTransactionReceipt", [hash]);
      if (rec) {
        if (rec.status === "0x0") throw new Error("Transaction reverted on-chain.");
        return rec;
      }
    }
    throw new Error("Transaction is taking a while to confirm — check the explorer for " + hash);
  }
  function validAddr(a) { return /^0x[a-fA-F0-9]{40}$/.test(String(a || "").trim()); }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "text/plain" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  $("deployBtn").addEventListener("click", async function () {
    var btn = $("deployBtn"); btn.disabled = true;
    try {
      say("deployMsg", "1/4 Opening your wallet — confirm the connection…", "ok");
      var eth = await getEth();
      var from = await prep(eth);
      var nft = $("nft").value.trim();
      if (!validAddr(nft)) throw new Error("Enter a valid NFT contract address.");
      var data = BYTECODE + padAddr(nft);
      say("deployMsg", "Connected: " + from + "\n2/4 Confirm the deployment transaction in your wallet…");
      var gasHex = "0x" + BigInt(await rpc("eth_estimateGas", [{ from: from, data: data }])).toString(16);
      var fee = await lowFee({ gas: gasHex });
      var tx = { from: from, data: data };
      for (var fk in fee) tx[fk] = fee[fk];
      var hash = await eth.request({ method: "eth_sendTransaction", params: [tx] });
      say("deployMsg", "Transaction sent: " + hash + "\n3/4 Waiting for confirmation…", "ok");
      var rec = await waitReceipt(hash);
      var address = rec.contractAddress;
      if (!address) throw new Error("Transaction confirmed but no contract address returned. Check the explorer for " + hash);
      $("vault").value = address;
      $("withdrawVault").value = address;
      $("wVault").value = address;
      $("verifyVault").value = address;
      $("verifyArgs").value = padAddr(nft);
      var out = $("deployOut"); out.style.display = "block";
      out.innerHTML = "<b>FlipVault V5 deployed:</b><br>" + address + '<br><a href="' + EXPLORER + '/address/' + address + '" target="_blank" rel="noopener">View on explorer</a><br>Owner: ' + from;
      say("deployMsg", "4/4 Done. Set the flip weights in step 2, fund the vault in step 3 (for NFT-win payouts and swaps), then verify in step 5.", "ok");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      say("deployMsg", /user rejected|denied/i.test(m) ? "Cancelled in wallet." : "Error: " + m, "err");
    } finally { btn.disabled = false; }
  });

  function weightPcts() {
    return ["wLose", "wNft", "w3", "w6", "w9", "w12", "w15"].map(function (id) { return Math.round(Number($(id).value) || 0); });
  }
  function paintTotal() {
    var w = weightPcts();
    var total = w.reduce(function (a, b) { return a + b; }, 0);
    var el = $("wTotal");
    el.textContent = "Total: " + total + "%" + (total === 100 ? " ✓" : " — must be exactly 100%");
    el.className = "wtotal" + (total === 100 ? "" : " bad");
    return total;
  }
  ["wLose", "wNft", "w3", "w6", "w9", "w12", "w15"].forEach(function (id) { $(id).addEventListener("input", paintTotal); });
  paintTotal();

  $("wBtn").addEventListener("click", async function () {
    var btn = $("wBtn"); btn.disabled = true;
    try {
      var vault = $("wVault").value.trim();
      if (!validAddr(vault)) throw new Error("Enter the deployed V5 vault address.");
      var w = weightPcts();
      var total = w.reduce(function (a, b) { return a + b; }, 0);
      if (total !== 100) throw new Error("Weights must total exactly 100% (currently " + total + "%).");
      if (!(w[0] > 0)) throw new Error("Lose % must be greater than 0.");
      if (w[0] < Math.max.apply(null, w.slice(1))) throw new Error("Lose % should be the highest weight.");
      var eth = await getEth();
      var from = await prep(eth);
      var data = SEL_SET_WEIGHTS + w.map(function (x) { return pad(Math.round(x * 100)); }).join("");
      var gasHex = await estGas({ from: from, to: vault, data: data }, "data");
      var fee = await lowFee({ gas: gasHex });
      var tx = { from: from, to: vault, data: data };
      for (var k in fee) tx[k] = fee[k];
      var hash = await eth.request({ method: "eth_sendTransaction", params: [tx] });
      say("wMsg", "Sent: " + hash + "\nWaiting for confirmation…", "ok");
      await waitReceipt(hash);
      var out = $("wOut"); out.style.display = "block";
      out.innerHTML = "<b>Flip weights updated on-chain:</b><br>Lose " + w[0] + "% · NFT win " + w[1] + "% · +3 " + w[2] + "% · +6 " + w[3] + "% · +9 " + w[4] + "% · +12 " + w[5] + "% · +15 " + w[6] + "%<br>Tx: " + hash;
      say("wMsg", "Done. The site reads these weights from the contract for the flip odds display and payouts.", "ok");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      say("wMsg", /user rejected|denied/i.test(m) ? "Cancelled in wallet." : "Error: " + m, "err");
    } finally { btn.disabled = false; }
  });

  var selectedOwned = {};
  function paintPills(ids) {
    var wrap = $("tokenPills");
    wrap.innerHTML = ids.map(function (id) {
      return '<span class="tok' + (selectedOwned[id] ? " sel" : "") + '" data-tok="' + id + '">#' + id + '</span>';
    }).join("");
    Array.prototype.forEach.call(wrap.querySelectorAll("[data-tok]"), function (el) {
      el.addEventListener("click", function () {
        var id = el.dataset.tok;
        selectedOwned[id] = !selectedOwned[id];
        el.classList.toggle("sel", !!selectedOwned[id]);
        var cur = $("ids").value.split(/[\s,]+/).filter(Boolean);
        if (selectedOwned[id]) { if (cur.indexOf(id) < 0) cur.push(id); }
        else cur = cur.filter(function (x) { return x !== id; });
        $("ids").value = cur.join(", ");
      });
    });
  }
  async function heldBy(vault, nft, ids) {
    var held = [];
    for (var i = 0; i < ids.length; i++) {
      try {
        var hex = await rpc("eth_call", [{ to: nft, data: "0x6352211e" + pad(BigInt(ids[i])) }, "latest"]);
        var own = "0x" + String(hex || "").replace(/^0x/, "").slice(-40).toLowerCase();
        if (own === String(vault).toLowerCase()) held.push(ids[i]);
      } catch (e) {}
    }
    return held;
  }
  function encodeOwnerOfCalls(ids, nft) {
    var n = ids.length;
    var tuples = ids.map(function (id) {
      var data = "6352211e" + pad(BigInt(id));
      var bytes = data + "0".repeat((64 - (data.length % 64)) % 64);
      return padAddr(nft) + pad(1) + pad(0x60) + pad(data.length / 2) + bytes;
    });
    var cur = 32 * n, offsets = [];
    tuples.forEach(function (t) { offsets.push(cur); cur += t.length / 2; });
    return "0x82ad56cb" + pad(0x20) + pad(n) + offsets.map(function (x) { return pad(x); }).join("") + tuples.join("");
  }
  function decodeOwners(hex, ids) {
    var h = String(hex || "").replace(/^0x/, "");
    if (h.length < 128 || !/^[0-9a-fA-F]+$/.test(h)) return [];
    var arrOff = Number(BigInt("0x" + h.slice(0, 64))) * 2;
    var n = Number(BigInt("0x" + h.slice(arrOff, arrOff + 64)));
    var base = arrOff + 64;
    var out = [];
    for (var i = 0; i < n && i < ids.length; i++) {
      var off = Number(BigInt("0x" + h.slice(base + i * 64, base + (i + 1) * 64))) * 2 + base;
      var succ = Number(BigInt("0x" + h.slice(off, off + 64)));
      if (!succ) continue;
      var bOff = Number(BigInt("0x" + h.slice(off + 64, off + 128))) * 2 + off;
      var bLen = Number(BigInt("0x" + h.slice(bOff, bOff + 64)));
      if (bLen < 32) continue;
      var data = h.slice(bOff + 64, bOff + 64 + bLen * 2);
      var addr = "0x" + data.slice(24, 64).toLowerCase();
      if (addr !== "0x0000000000000000000000000000000000000000") out.push({ id: ids[i], owner: addr });
    }
    return out;
  }

  $("loadNftsBtn").addEventListener("click", async function () {
    var btn = $("loadNftsBtn"); btn.disabled = true;
    try {
      var eth = await getEth();
      var from = await prep(eth);
      var nft = $("nft").value.trim();
      if (!validAddr(nft)) throw new Error("Enter your NFT contract address above first.");
      say("loadNftsHint", "Reading your NFTs…");
      var total = 0;
      try {
        var totalHex = await rpc("eth_call", [{ to: nft, data: "0x18160ddd" }, "latest"]);
        var th = String(totalHex || "").replace(/^0x/, "");
        if (th && /^[0-9a-fA-F]+$/.test(th)) total = Number(BigInt("0x" + th));
      } catch (e) { total = 0; }
      if (!total || total > 50000) total = 2222;
      var me = from.toLowerCase();
      var owned = [];
      var CHUNK = 400;
      for (var start = 1; start <= total; start += CHUNK) {
        var ids = [];
        for (var id = start; id <= Math.min(total, start + CHUNK - 1); id++) ids.push(id);
        try {
          var res = await rpc("eth_call", [{ to: MULTICALL3, data: encodeOwnerOfCalls(ids, nft) }, "latest"]);
          decodeOwners(res, ids).forEach(function (o) { if (o.owner === me) owned.push(String(o.id)); });
        } catch (e) { /* skip busy chunk */ }
      }
      owned.sort(function (a, b) { return Number(a) - Number(b); });
      selectedOwned = {};
      $("ids").value = "";
      paintPills(owned);
      say("loadNftsHint", owned.length ? ("Found " + owned.length + " NFT(s) in your wallet — tap the ones to deposit.") : "This wallet holds no NFTs from this collection.", owned.length ? "ok" : "warn");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      say("loadNftsHint", /user rejected|denied/i.test(m) ? "Cancelled in wallet." : "Error: " + m, "err");
    } finally { btn.disabled = false; }
  });

  async function approveVault(eth, from, nft, vault, msgFn) {
    msgFn("Approving the vault to move your NFTs…", "ok");
    var apData = SEL_APPROVAL + padAddr(vault) + pad(1);
    var apGas = await estGas({ from: from, to: nft, data: apData }, "apData");
    var apFee = await lowFee({ gas: apGas });
    var apTx = { from: from, to: nft, data: apData };
    for (var k in apFee) apTx[k] = apFee[k];
    var apHash = await eth.request({ method: "eth_sendTransaction", params: [apTx] });
    await waitReceipt(apHash);
  }

  $("fundBtn").addEventListener("click", async function () {
    var btn = $("fundBtn"); btn.disabled = true;
    try {
      var eth = await getEth();
      say("fundMsg", "Connecting wallet…");
      var from = await prep(eth);
      var vault = $("vault").value.trim();
      if (!validAddr(vault)) throw new Error("Enter the deployed vault address (0xde3b087290ce912c1a50ca0d61577d28e3678f1c).");
      var vCode = await rpc("eth_getCode", [vault, "latest"]);
      if (!vCode || vCode === "0x" || vCode === "0x0") throw new Error("That address has no contract code — it is not your vault. Use the vault address 0xde3b087290ce912c1a50ca0d61577d28e3678f1c, not your wallet address.");
      var ids = parseIds($("ids").value);
      if (!ids.length) throw new Error("Enter the token IDs to deposit in the \u201cToken IDs to deposit\u201d field above (not the Rescue box).");
      var nft = $("nft").value.trim();
      if (!validAddr(nft)) throw new Error("Enter your NFT contract address.");
      if (String(vault).toLowerCase() === String(nft).toLowerCase()) throw new Error("The vault address is the NFT contract address — use the vault contract address 0xde3b087290ce912c1a50ca0d61577d28e3678f1c.");
      await approveVault(eth, from, nft, vault, function (t, k) { say("fundMsg", t, k); });
      say("fundMsg", "Confirm in your wallet: depositing " + ids.length + " NFT(s) into the vault reserve…", "ok");
      var depositData = SEL_DEPOSIT + encUintArray(ids);
      var dGas = await estGas({ from: from, to: vault, data: depositData }, "depositData");
      var dFee = await lowFee({ gas: dGas });
      var dTx = { from: from, to: vault, data: depositData };
      for (var dk in dFee) dTx[dk] = dFee[dk];
      var dh = await eth.request({ method: "eth_sendTransaction", params: [dTx] });
      say("fundMsg", "Deposit sent: " + dh + "\nWaiting for confirmation…", "ok");
      await waitReceipt(dh);
      var countHex = await rpc("eth_call", [{ to: vault, data: SEL_COUNT }, "latest"]);
      var count = BigInt(countHex || "0x0").toString();
      var out = $("fundOut"); out.style.display = "block";
      out.innerHTML = "<b>Vault reserve now holds " + count + " NFT(s).</b>";
      say("fundMsg", "Deposited. Swaps and classic flip() winners can now be paid from your vault automatically.", "ok");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      say("fundMsg", /user rejected|denied/i.test(m) ? "Cancelled in wallet." : "Error: " + m, "err");
    } finally { btn.disabled = false; }
  });

  $("rescueBtn").addEventListener("click", async function () {
    var btn = $("rescueBtn"); btn.disabled = true;
    try {
      var eth = await getEth();
      say("rescueMsg", "Connecting wallet…");
      var from = await prep(eth);
      var vault = $("vault").value.trim();
      if (!validAddr(vault)) throw new Error("Enter the deployed vault address.");
      var ids = parseIds($("rescueIds").value);
      if (!ids.length) throw new Error("Enter the token IDs held by the vault.");
      var nft = $("nft").value.trim();
      if (!validAddr(nft)) throw new Error("Enter your NFT contract address.");
      var heldNow = await heldBy(vault, nft, ids);
      if (!heldNow.length) throw new Error("The vault does not hold any of those NFTs — they are already in your wallet. Use \u201cDeposit NFTs into vault\u201d in step 3 with the same IDs instead.");
      if (heldNow.length !== ids.length) {
        say("rescueMsg", (ids.length - heldNow.length) + " NFT(s) are already in your wallet and skipped; rescuing the " + heldNow.length + " still in the vault…", "warn");
        ids = heldNow;
      }
      say("rescueMsg", "Confirm in your wallet: rescuing " + ids.length + " NFT(s) back to the owner wallet…", "ok");
      var rData = SEL_RESCUE + encUintArray(ids);
      var rGas = await estGas({ from: from, to: vault, data: rData }, "rData");
      var rFee = await lowFee({ gas: rGas });
      var rTx = { from: from, to: vault, data: rData };
      for (var rk in rFee) rTx[rk] = rFee[rk];
      var rh = await eth.request({ method: "eth_sendTransaction", params: [rTx] });
      say("rescueMsg", "Rescue sent: " + rh + "\nWaiting for confirmation…", "ok");
      await waitReceipt(rh);
      await approveVault(eth, from, nft, vault, function (t, k) { say("rescueMsg", t, k); });
      say("rescueMsg", "Confirm in your wallet: depositing " + ids.length + " NFT(s) into the reserve…", "ok");
      var dData = SEL_DEPOSIT + encUintArray(ids);
      var dGas = await estGas({ from: from, to: vault, data: dData }, "dData");
      var dFee = await lowFee({ gas: dGas });
      var dTx = { from: from, to: vault, data: dData };
      for (var dk2 in dFee) dTx[dk2] = dFee[dk2];
      var dh2 = await eth.request({ method: "eth_sendTransaction", params: [dTx] });
      say("rescueMsg", "Deposit sent: " + dh2 + "\nWaiting for confirmation…", "ok");
      await waitReceipt(dh2);
      var countHex2 = await rpc("eth_call", [{ to: vault, data: SEL_COUNT }, "latest"]);
      var count2 = BigInt(countHex2 || "0x0").toString();
      var out2 = $("rescueOut"); out2.style.display = "block";
      out2.innerHTML = "<b>Done. Vault reserve now holds " + count2 + " NFT(s).</b>";
      say("rescueMsg", "Fixed — the NFTs are now registered in the reserve and visible on the Swap page.", "ok");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      var mm = (m && m.message) ? m.message : String(m);
      if (/Gas estimate failed/i.test(mm) && /rData|rescue/i.test(mm)) mm = "The vault does not hold these NFTs (they are already in your wallet) or there is not enough ETH for gas. Use \u201cDeposit NFTs into vault\u201d in step 3 with the same IDs.";
      say("rescueMsg", /user rejected|denied/i.test(mm) ? "Cancelled in wallet." : "Error: " + mm, "err");
    } finally { btn.disabled = false; }
  });

  $("withdrawBtn").addEventListener("click", async function () {
    var btn = $("withdrawBtn"); btn.disabled = true;
    try {
      var eth = await getEth();
      say("withdrawMsg", "Connecting wallet…");
      var from = await prep(eth);
      var vault = $("withdrawVault").value.trim();
      if (!validAddr(vault)) throw new Error("Enter the vault address.");
      var ids = parseIds($("withdrawIds").value);
      var data = SEL_WITHDRAW + encUintArray(ids);
      var gasHex = await estGas({ from: from, to: vault, data: data }, "data");
      var fee = await lowFee({ gas: gasHex });
      var tx = { from: from, to: vault, data: data };
      for (var k in fee) tx[k] = fee[k];
      var hash = await eth.request({ method: "eth_sendTransaction", params: [tx] });
      say("withdrawMsg", "Withdraw sent: " + hash + "\nWaiting for confirmation…", "ok");
      await waitReceipt(hash);
      var countHex = await rpc("eth_call", [{ to: vault, data: SEL_COUNT }, "latest"]);
      var count = BigInt(countHex || "0x0").toString();
      var out = $("withdrawOut"); out.style.display = "block";
      out.innerHTML = "<b>Withdrawn " + ids.length + " NFT(s) to your wallet.</b><br>Vault reserve now holds " + count + " NFT(s).";
      say("withdrawMsg", "Done. The NFTs are back in your wallet.", "ok");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      say("withdrawMsg", /user rejected|denied/i.test(m) ? "Cancelled in wallet." : "Error: " + m, "err");
    } finally { btn.disabled = false; }
  });

  $("dlJsonBtn").addEventListener("click", function () { download("BeliefFlipVaultV5_standard.json", STD_JSON, "application/json"); });
  $("dlSrcBtn").addEventListener("click", function () { download("BeliefFlipVaultV5.sol", SOURCE, "text/plain"); });

  $("verifyBtn").addEventListener("click", async function () {
    var btn = $("verifyBtn"); btn.disabled = true;
    try {
      var vault = $("verifyVault").value.trim();
      if (!validAddr(vault)) throw new Error("Enter the deployed vault address.");
      var args = $("verifyArgs").value.trim().replace(/^0x/, "");
      if (!args) throw new Error("Paste the constructor arguments.");
      say("verifyMsg", "Submitting to Blockscout…");
      var body = new URLSearchParams();
      body.set("module", "contract");
      body.set("action", "verifysourcecode");
      body.set("apikey", "verify");
      body.set("contractaddress", vault);
      body.set("codeformat", "solidity-standard-json-input");
      body.set("sourceCode", STD_JSON);
      body.set("contractname", "BeliefFlipVaultV5");
      body.set("compilerversion", "v0.8.26+commit.8a97fa7a");
      body.set("constructorArguements", args);
      body.set("optimizationUsed", "1");
      body.set("runs", "200");
      body.set("evmversion", "shanghai");
      body.set("licenseType", "3");
      var res = await fetch(EXPLORER + "/api", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: body.toString() });
      var text = await res.text();
      var out = $("verifyOut"); out.style.display = "block"; out.textContent = text;
      var j = null; try { j = JSON.parse(text); } catch (e) {}
      if (j && String(j.status) === "1") say("verifyMsg", "Submitted. Blockscout is verifying — refresh the contract page shortly.", "ok");
      else say("verifyMsg", "Blockscout answered: " + ((j && (j.message || j.result)) || text), "err");
    } catch (err) {
      var m = (err && err.message) ? err.message : String(err);
      say("verifyMsg", "Error: " + m + " — if the browser blocks the API call, open the Blockscout verify page and upload the downloaded JSON.", "err");
    } finally { btn.disabled = false; }
  });
})();
