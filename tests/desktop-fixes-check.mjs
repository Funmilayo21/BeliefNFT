// Static + focused behavioural regression checks for the three desktop fixes.
// Run: node tests/desktop-fixes-check.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const read = (p) => readFileSync(fileURLToPath(new URL("../" + p, import.meta.url)), "utf8");
const app = read("app.js");
const styles = read("styles.css");
const theme = read("theme.css");
const index = read("index.html");
const gate = read("gate.js");
let failures = 0;
function ok(cond, msg) {
  if (cond) console.log("PASS", msg);
  else { failures++; console.error("FAIL", msg); }
}

// --- 1. Menu / scroll lock ---
ok(!/body\.drawer-open\{overflow:hidden\}/.test(theme), "desktop drawer no longer locks body overflow");
ok(/function close\(\)[\s\S]{0,300}clearScrollLocks\(\)/.test(app), "drawer close clears body drawer-open");
ok(/paintRoute\(route\)[\s\S]{0,700}document\.body\.classList\.remove\("drawer-open"\)[\s\S]{0,500}belief-gate-open/.test(app), "route paint clears stale scroll-lock classes");
ok(/drawer\.querySelectorAll\("\[data-drawer-link\]"\)[\s\S]{0,200}close\(\)/.test(app), "drawer link closes menu immediately");
ok(/window\.addEventListener\("hashchange", close\)/.test(app) && /window\.addEventListener\("pageshow", close\)/.test(app), "drawer closes on navigation/bfcache restore");
ok(/function hideGate\(\) \{\s*setOpenClass\(false\);/.test(gate), "gate clears html scroll-lock class even if element missing");

// --- 2. Announcements reply composer ---
ok(/function captureAnnDrafts\(root\)/.test(app) && /function restoreAnnDrafts\(root, snap\)/.test(app), "reply draft capture/restore helpers exist");
ok(/var snap = captureAnnDrafts\(box\);[\s\S]{0,900}restoreAnnDrafts\(box, snap\);/.test(app), "announcements list restores drafts across re-render");
ok(/if \(sig === _annSig\) \{\s*\/\/ Nothing changed[\s\S]{0,120}return;/.test(app), "unchanged announcements poll does not re-render composer");
ok(/renderHomeNews\(\)[\s\S]{0,900}restoreAnnDrafts\(box, snap\);/.test(app), "home announcements restore drafts across re-render");
ok(/if \(textEl\) textEl\.value = "";/.test(app), "submitted reply clears draft before re-render");

// Behavioural test of the extracted draft helpers with a tiny mock DOM.
const capStart = app.indexOf("function captureAnnDrafts(root)");
const restoreEnd = app.indexOf("var _annSig = \"\";", capStart);
ok(capStart > 0 && restoreEnd > capStart, "draft helpers extractable");
if (capStart > 0 && restoreEnd > capStart) {
  const helpers = app.slice(capStart, restoreEnd);
  const ctx = { document: { activeElement: null } };
  vm.createContext(ctx);
  vm.runInContext(helpers, ctx);
  function el(tag, attrs = {}) {
    return {
      tag, value: "", attrs, focused: false, sel: null,
      getAttribute(k) { return attrs[k] ?? null; },
      matches(s) { return (s.includes("ann-reply-text") && attrs.field === "text") || (s.includes("ann-reply-name") && attrs.field === "name"); },
      closest(s) { return s === "[data-ann-reply-form]" ? (attrs.form === "a1" ? form : null) : null; },
      focus() { this.focused = true; ctx.document.activeElement = this; },
      setSelectionRange(a, b) { this.sel = [a, b]; },
      querySelector(s) {
        if (s === "[data-ann-reply-name]") return this.name || null;
        if (s === "[data-ann-reply-text]") return this.text || null;
        return null;
      }
    };
  }
  const form = el("div", { "data-ann-reply-form": "a1" });
  const name = el("input", { field: "name", form: "a1" });
  const text = el("input", { field: "text", form: "a1" });
  form.name = name; form.text = text;
  name.value = "Ada"; text.value = "Hello"; text.selectionStart = 2; text.selectionEnd = 5;
  ctx.document.activeElement = text;
  const root = {
    querySelectorAll(s) { return s === "[data-ann-reply-form]" ? [form] : []; },
    querySelector(s) { return s.includes('"a1"') ? form : null; },
    contains(x) { return x === name || x === text; }
  };
  const snap = ctx.captureAnnDrafts(root);
  // Simulate a re-render that replaced the form with fresh empty inputs.
  const form2 = el("div", { "data-ann-reply-form": "a1" });
  const name2 = el("input", { field: "name", form: "a1" });
  const text2 = el("input", { field: "text", form: "a1" });
  form2.name = name2; form2.text = text2;
  ctx.document.activeElement = null;
  const root2 = {
    querySelectorAll() { return [form2]; },
    querySelector(s) { return s.includes('"a1"') ? form2 : null; },
    contains(x) { return x === name2 || x === text2; }
  };
  ctx.restoreAnnDrafts(root2, snap);
  ok(name2.value === "Ada" && text2.value === "Hello", "reply name/text survive a list re-render");
  ok(ctx.document.activeElement === text2 && text2.sel && text2.sel[0] === 2 && text2.sel[1] === 5, "reply focus and caret survive a list re-render");
}

// --- 3. Sticky / floating swap bar ---
ok(/\.sw-float\{[^}]*pointer-events:none/.test(styles) && /\.sw-float\.on\{[^}]*pointer-events:auto/.test(styles), "floating swap bar ignores pointer events when hidden");
ok(/floatBar\.parentNode !== document\.body[\s\S]{0,120}document\.body\.appendChild\(floatBar\)/.test(app), "floating swap bar is reparented to body (no transformed ancestor)");
ok(/function swapActionInView\(\)/.test(app) && /const show = onSwapRoute && !!account && hasSel && !swapActionInView\(\);/.test(app), "floating bar only shows on swap route when the real Swap button is off-screen");
ok(/floatBar\.classList\.toggle\("on", show\)/.test(app), "floating bar visibility is recomputed on scroll/resize/route change");
ok(/window\.addEventListener\("scroll", function \(\) \{ updateFloatBar\(\); \}/.test(app), "floating bar follows scrolling");

// --- cache busters ---
ok(index.includes("app.js?v=20261228-04"), "app.js cache-buster bumped to 20261228-04");
ok(index.includes("styles.css?v=20261228-02"), "styles.css cache-buster bumped");
ok(index.includes("theme.css?v=20261228-02"), "theme.css cache-buster bumped");


// --- Follow-up: transparent drawer backdrop + wheel/keyboard scrolling ---
ok(/\.nav-drawer-backdrop\{[^}]*background:transparent/.test(theme) && /\.nav-drawer-backdrop\{[^}]*backdrop-filter:none/.test(theme), "drawer backdrop is transparent (no dark/blur overlay)");
ok(!/\.nav-drawer-backdrop\{[^}]*rgba\(14,26,36,\.38\)/.test(theme), "old dark drawer backdrop colour removed");
ok(/\.nav-drawer-panel\{[^}]*max-height:100dvh/.test(theme) && /\.nav-drawer-panel\{[^}]*overflow:hidden/.test(theme), "drawer panel is bounded to viewport height");
ok(/\.nav-drawer-scroll\{[^}]*min-height:0[^}]*overflow-y:auto/.test(theme), "drawer scroll area is a proper flex scroll container");
ok(/drawer\.addEventListener\("wheel"/.test(app) && /scroller\.scrollTop = next;/.test(app), "drawer wheel handler scrolls the menu list");
ok(/document\.addEventListener\("keydown", function \(e\) \{[\s\S]{0,900}ArrowDown/.test(app), "keyboard arrows/PageUp/PageDown scroll the open menu list");
ok(/clearScrollLocks\(\)[\s\S]{0,250}style\.removeProperty\("overflow"\)/.test(app), "drawer open/close clears stale inline overflow locks");

// Behavioural simulation of navDrawerInit with a minimal mock DOM (wheel + keyboard + close).
const navStart = app.indexOf("(function navDrawerInit() {");
const navEnd = app.indexOf("/* ==========================================================\n   Accent colour switcher", navStart);
ok(navStart > 0 && navEnd > navStart, "navDrawerInit extractable for simulation");
if (navStart > 0 && navEnd > navStart) {
  const navSrc = app.slice(navStart, navEnd);
  function makeClassList() {
    const set = new Set();
    return {
      add(...c) { c.forEach((x) => set.add(x)); },
      remove(...c) { c.forEach((x) => set.delete(x)); },
      contains(c) { return set.has(c); },
      toggle(c, on) { if (on === undefined) { set.has(c) ? set.delete(c) : set.add(c); } else if (on) set.add(c); else set.delete(c); },
      _set: set
    };
  }
  const docHandlers = {}, winHandlers = {};
  const body = { classList: makeClassList(), style: { _p: {}, removeProperty(k) { delete this._p[k]; } } };
  const docEl = { classList: makeClassList(), style: { _p: {}, removeProperty(k) { delete this._p[k]; } } };
  const scroller = {
    scrollTop: 0, scrollHeight: 900, clientHeight: 400,
    querySelector() { return null; }
  };
  const panel = { contains(t) { return t && t._inPanel === true; } };
  const drawer = {
    classList: makeClassList(),
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] || null; },
    contains(t) { return t === this || (t && t._inDrawer === true); },
    querySelectorAll(sel) {
      if (sel === "[data-drawer-close]") return [{ addEventListener() {} }];
      if (sel === "[data-drawer-link]") return [{ getAttribute() { return "#home"; }, addEventListener() {}, classList: makeClassList() }];
      return [];
    },
    querySelector(sel) {
      if (sel === ".nav-drawer-panel") return panel;
      if (sel === ".nav-drawer-scroll") return scroller;
      return null;
    },
    addEventListener(type, fn) { (this._h || (this._h = {}))[type] = fn; }
  };
  const btn = {
    attrs: {}, classList: makeClassList(),
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || null; },
    contains(t) { return t === this; },
    addEventListener(type, fn) { (this._h || (this._h = {}))[type] = fn; }
  };
  const document = {
    readyState: "complete",
    body, documentElement: docEl,
    getElementById(id) { return id === "navBurgerBtn" ? btn : id === "navDrawer" ? drawer : null; },
    addEventListener(type, fn) { (docHandlers[type] || (docHandlers[type] = [])).push(fn); },
    hidden: false
  };
  const window = {
    innerHeight: 800,
    addEventListener(type, fn) { (winHandlers[type] || (winHandlers[type] = [])).push(fn); }
  };
  const ctx = { document, window, MutationObserver: class { observe() {} }, setTimeout, console };
  vm.createContext(ctx);
  vm.runInContext(navSrc, ctx);
  // open menu
  btn._h.click({ stopPropagation() {} });
  ok(drawer.classList.contains("open") && body.classList.contains("drawer-open"), "drawer opens and adds drawer-open");
  ok(!("overflow" in body.style._p) && !("overflow" in docEl.style._p), "opening drawer sets no inline overflow lock");
  // wheel over drawer panel scrolls the drawer list
  let prevented = false;
  drawer._h.wheel({ deltaY: 120, deltaMode: 0, target: { _inPanel: true }, preventDefault() { prevented = true; } });
  ok(prevented && scroller.scrollTop === 120, "wheel over drawer scrolls the drawer list");
  // wheel over backdrop does NOT get intercepted (page can scroll)
  prevented = false;
  drawer._h.wheel({ deltaY: 120, deltaMode: 0, target: { _inPanel: false }, preventDefault() { prevented = true; } });
  ok(!prevented && scroller.scrollTop === 120, "wheel over transparent backdrop is not swallowed");
  // keyboard ArrowDown / PageDown scrolls the menu list
  prevented = false;
  docHandlers.keydown.forEach((fn) => fn({ key: "ArrowDown", target: {}, preventDefault() { prevented = true; } }));
  ok(prevented && scroller.scrollTop === 168, "ArrowDown scrolls the open menu list");
  prevented = false;
  docHandlers.keydown.forEach((fn) => fn({ key: "PageDown", target: {}, preventDefault() { prevented = true; } }));
  ok(prevented && scroller.scrollTop > 168, "PageDown scrolls the open menu list");
  // At the bottom edge the event is not swallowed (page scroll can continue)
  scroller.scrollTop = 500;
  prevented = false;
  drawer._h.wheel({ deltaY: 120, deltaMode: 0, target: { _inPanel: true }, preventDefault() { prevented = true; } });
  ok(!prevented, "wheel at list edge is not swallowed (page can scroll)");
  // close clears state and any inline overflow lock
  body.style._p.overflow = "hidden"; docEl.style._p.overflow = "hidden";
  drawer.querySelectorAll("[data-drawer-link]")[0].addEventListener = () => {};
  ctx.window.__navDrawerClose();
  ok(!drawer.classList.contains("open") && !body.classList.contains("drawer-open"), "closing drawer clears drawer-open");
  ok(!("overflow" in body.style._p) && !("overflow" in docEl.style._p), "closing drawer clears stale inline overflow locks");
}

if (failures) { console.error("\n" + failures + " check(s) failed"); process.exit(1); }
console.log("\nAll desktop-fix checks passed.");
