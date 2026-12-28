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
ok(/function close\(\)[\s\S]{0,300}document\.body\.classList\.remove\("drawer-open"\)/.test(app), "drawer close clears body drawer-open");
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
ok(index.includes("app.js?v=20261228-03"), "app.js cache-buster bumped to 20261228-03");
ok(index.includes("styles.css?v=20261228-01"), "styles.css cache-buster bumped");
ok(index.includes("theme.css?v=20261228-01"), "theme.css cache-buster bumped");

if (failures) { console.error("\n" + failures + " check(s) failed"); process.exit(1); }
console.log("\nAll desktop-fix checks passed.");
