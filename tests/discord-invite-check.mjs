// JSDOM regression checks for Discord task join links, per-row Verify actions,
// per-row invite-link persistence, warnings and automatic invite creation.
// Run: node tests/discord-invite-check.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const read = (p) => readFileSync(fileURLToPath(new URL("../" + p, import.meta.url)), "utf8");
const app = read("app.js");
const html = read("index.html");
let failures = 0;
function ok(cond, msg) {
  if (cond) console.log("PASS", msg);
  else { failures++; console.error("FAIL", msg); }
}
function extractFn(src, signature) {
  const start = src.indexOf(signature);
  if (start < 0) throw new Error("missing " + signature);
  const open = src.indexOf("{", start);
  let depth = 0, quote = "", esc = false;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  throw new Error("unbalanced " + signature);
}
const helpersSrc = app.slice(
  app.indexOf("/* ---------- Discord task invite helpers"),
  app.indexOf("/* ---------- Discord OAuth helper")
);
const escFn = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- 1. Claim page renderTasks: Join Discord link + Verify button ----------
{
  const dom = new JSDOM('<!doctype html><div id="taskList"></div>', { url: "https://beliefnft.site/", runScripts: "outside-only" });
  const w = dom.window;
  w.esc = escFn;
  w.$ = (sel, root) => (root || w.document).querySelector(sel);
  w.$$ = (sel, root) => Array.from((root || w.document).querySelectorAll(sel));
  w.eval(helpersSrc);
  w.eval(extractFn(app, "function renderTasks()"));
  const list = w.document.getElementById("taskList");
  const calls = [];
  let mock = { ok: true, configured: true, state: "st", username: "tester", discordId: "1", memberOk: true, roleOk: true };
  w.C = { taskList: list, taskNote: { innerHTML: "" }, taskProgress: { textContent: "" }, progressHead: { textContent: "" }, handleInput: { value: "", classList: { add() {} }, focus() {} }, wallet: { value: "0xabc" } };
  w.settings = { note: "" };
  w.CONFIG = { note: "", handle: "ThebeliefNFT" };
  w.verified = { wallet: "0xabc" };
  w.selectedProject = { id: "p1", name: "Project" };
  w.taskState = {};
  w.BeliefDiscord = { configured: () => true, connect: async (role) => { calls.push(role); return mock; } };
  w.taskScopeRegister = () => {};
  w.taskPendingSet = () => ({ at: Date.now() });
  w.taskDoneGet = () => null;
  w.taskDoneSet = () => {};
  w.dcVerifiedGet = () => null;
  w.dcVerifiedSave = () => {};
  w.paintTasks = () => {};
  w.refreshSubmit = () => {};
  w.taskCountdownRun = () => {};
  w.TASK_WAIT_MS = 15000;
  w.DCPending = { save() {}, clear() {} };
  w.DCResume = { save() {} };
  w.X_HANDLE = /^[A-Za-z0-9_]{1,15}$/;

  const task = { id: "d1", label: "Join Discord", type: "discord", url: "https://discord.gg/belief", guildId: "g1", guildName: "BELIEF Server", role: "", verify: true };
  w.getProjectTasks = () => [task];
  w.renderTasks();
  let link = list.querySelector(".discord-join");
  ok(!!link && link.textContent.includes("Join Discord"), "claim task row shows Join Discord link");
  ok(!!link && link.getAttribute("href") === "https://discord.gg/belief", "Join Discord uses the task invite URL");
  ok(list.textContent.includes("BELIEF Server"), "claim task row shows the Discord server name");
  let verifyBtn = list.querySelector('[data-tdiscord="0"]');
  ok(!!verifyBtn && verifyBtn.textContent.trim() === "Verify", "claim Discord row has Verify button");

  verifyBtn.click();
  await new Promise((r) => setTimeout(r, 0));
  ok(calls[0] === "", "join-only verification passes empty role");
  ok(w.taskState[0] && w.taskState[0].done === true, "successful join-only verification marks task done");
  ok(/Connected as @tester/.test(list.querySelector('[data-tstatus="0"]').textContent), "successful verification shows connected feedback");

  const task2 = { id: "d2", label: "Join Discord", type: "discord", url: "", guildId: "g1", guildName: "BELIEF Server", role: "Member", verify: true };
  w.selectedProject = { id: "p2", name: "Project", discordInviteUrl: "https://discord.com/invite/fallback" };
  w.getProjectTasks = () => [task2];
  w.taskState = {};
  w.renderTasks();
  link = list.querySelector(".discord-join");
  ok(!!link && link.getAttribute("href") === "https://discord.com/invite/fallback", "empty task invite falls back to project invite link");

  calls.length = 0;
  mock = { ok: true, configured: true, state: "st2", username: "tester", discordId: "1", memberOk: true, roleOk: false };
  list.querySelector('[data-tdiscord="0"]').click();
  await new Promise((r) => setTimeout(r, 0));
  ok(calls[0] === "Member", "role-required verification passes the required role");
  ok(!w.taskState[0], "role-missing verification does not mark task done");
  ok(/role is missing/.test(list.querySelector('[data-tstatus="0"]').textContent), "role-missing verification shows role missing feedback");

  mock = { ok: true, configured: true, state: "st3", username: "tester", discordId: "1", memberOk: false, roleOk: false };
  list.querySelector('[data-tdiscord="0"]').click();
  await new Promise((r) => setTimeout(r, 0));
  ok(!w.taskState[0], "not-joined verification does not mark task done");
  ok(/haven’t joined/.test(list.querySelector('[data-tstatus="0"]').textContent), "not-joined verification shows not joined feedback");

  w.selectedProject = { id: "p3", name: "Project" };
  w.getProjectTasks = () => [{ id: "d3", label: "Join Discord", type: "discord", url: "", guildId: "g9", verify: true }];
  w.taskState = {};
  w.renderTasks();
  ok(!list.querySelector(".discord-join"), "missing invite does not render a fabricated link");
  ok(!!list.querySelector(".discord-join-missing"), "missing invite renders a visible disabled-looking Join Discord notice");
  ok(/Add an invite link so users can join/.test(list.textContent), "missing invite explains that an invite link is required");
}

// ---------- 2. Campaign page render uses campaign invite fallback + Verify ----------
{
  const dom = new JSDOM('<!doctype html><div id="cpTaskList"></div>', { url: "https://beliefnft.site/c/demo", runScripts: "outside-only" });
  const w = dom.window;
  w.esc = escFn;
  w.$ = (sel, root) => (root || w.document).querySelector(sel);
  w.$$ = (sel, root) => Array.from((root || w.document).querySelectorAll(sel));
  w.eval(helpersSrc);
  w.eval(extractFn(app, "function cpPaintTasks()"));
  w.cp = {
    slug: "demo",
    camp: { tasks: [{ id: "cd1", label: "Join Discord", type: "discord", url: "", role: "Member", guildId: "g1", guildName: "Camp Server", verify: true }], discordInviteUrl: "https://discord.gg/campfallback" },
    taskState: {}, verified: null, dcmsg: ""
  };
  w.cpTasks = () => w.cp.camp.tasks;
  w.cpPaintTaskClasses = () => {};
  w.cpRefreshSubmit = () => {};
  w.taskScopeRegister = () => {};
  w.taskPendingSet = () => ({ at: Date.now() });
  w.taskDoneGet = () => null;
  w.taskCountdownRun = () => {};
  w.dcVerifiedGet = () => null;
  w.dcVerifiedSave = () => {};
  w.DCPending = { save() {}, clear() {} };
  w.DCResume = { save() {} };
  w.TASK_WAIT_MS = 15000;
  let calledInvite = "";
  w.BeliefDiscord = {
    configured: () => true,
    oauthConfigured: () => true,
    connect: async (role, update, guildOrInvite) => {
      calledInvite = guildOrInvite;
      return { ok: true, configured: true, state: "cs", username: "camper", discordId: "2", memberOk: true, roleOk: true };
    }
  };
  w.cpPaintTasks();
  const list = w.document.getElementById("cpTaskList");
  const link = list.querySelector(".discord-join");
  ok(!!link && link.getAttribute("href") === "https://discord.gg/campfallback", "campaign task row shows campaign Join Discord fallback link");
  const btn = list.querySelector('[data-cpdiscord="0"]');
  ok(!!btn && btn.textContent.trim() === "Verify", "campaign Discord row has Verify button");
  btn.click();
  await new Promise((r) => setTimeout(r, 0));
  ok(calledInvite === "https://discord.gg/campfallback", "campaign Verify passes the resolved invite link");
  ok(w.cp.taskState[0] && w.cp.taskState[0].done === true, "campaign Verify success marks task done");

  w.cp.camp.discordInviteUrl = "";
  w.cp.taskState = {};
  delete list.dataset.built;
  w.cpPaintTasks();
  ok(!!list.querySelector(".discord-join-missing") && /Add an invite link so users can join/.test(list.textContent), "campaign task with no invite shows clear notice instead of nothing");
}

// ---------- 3. Auto-create invite helper uses connected Discord integration ----------
{
  const dom = new JSDOM("<!doctype html>", { url: "https://beliefnft.site/", runScripts: "outside-only" });
  const w = dom.window;
  w.esc = escFn;
  w.eval(helpersSrc);
  const calls = [];
  const api = async (p) => {
    calls.push(p);
    if (p.action === "adminDiscordChannels") return { ok: true, channels: [{ id: "c2", name: "general" }, { id: "c1", name: "chat" }] };
    if (p.action === "adminDiscordInvite") return { ok: true, url: "https://discord.gg/autocreated" };
    return { ok: false };
  };
  const res = await w.discordAutoCreateInvite(api, "admin", "123456789012345678", "c1", "");
  ok(res.ok && res.url === "https://discord.gg/autocreated", "auto-create invite returns generated server invite");
  ok(calls[0].action === "adminDiscordChannels" && calls[1].action === "adminDiscordInvite" && calls[1].channelId === "c1", "auto-create prefers the chosen channel and uses invite action");
  const bad = await w.discordAutoCreateInvite(api, "admin", "not-a-guild", "", "");
  ok(!bad.ok, "auto-create refuses an invalid guild id");
}

// ---------- 4. Admin editor: invite link rendered, saved, warned when missing ----------
{
  const dom = new JSDOM(html, { url: "https://beliefnft.site/", runScripts: "outside-only" });
  const w = dom.window;
  w.esc = escFn;
  w.$ = (sel, root) => (root || w.document).querySelector(sel);
  w.$$ = (sel, root) => Array.from((root || w.document).querySelectorAll(sel));
  w.eval(helpersSrc);
  w.eval(extractFn(app, "function adRoleCsv(v)"));
  w.eval(extractFn(app, "function adRoleValue(el)"));
  w.eval(extractFn(app, "function renderTasksEditor()"));
  w.eval(extractFn(app, "function readProjectsForm()"));
  w.eval(extractFn(app, "function readSwapCollectionsForm()"));
  w.eval(extractFn(app, "function readSettingsForm()"));
  w.CONFIG = { ownerWallet: "" };
  w.autoTaskLabel = () => "Join Discord";
  w.TASK_TYPES = ["follow", "like", "repost", "comment", "tag", "discord", "telegram", "other"];
  w.adSettings = {
    tasks: [
      { id: "t1", label: "Join Discord", type: "discord", url: "https://discord.gg/adminrow", guildId: "g1", guildName: "Admin Server", role: "Member", roleId: "r1", verify: true },
      { id: "t2", label: "Join Discord", type: "discord", url: "", guildId: "g2", guildName: "No Invite Server", role: "", verify: true }
    ],
    projects: []
  };
  w.adGuildById = (id) => ({ id, name: id === "g2" ? "No Invite Server" : "Admin Server", botIn: true, canManage: true });
  w.adGuildJoinOnly = () => false;
  w.adServerOptionsHtml = (gid, name) => '<option value="' + gid + '" data-guild-name="' + name + '" selected>' + name + '</option>';
  w.adRowRoleOptionsHtml = () => '<option value="Member" data-role-id="r1" selected>Member</option>';
  w.adInitTaskRows = () => {};
  w.adRoleValue = (el) => (el ? (el.multiple ? Array.from(el.selectedOptions || []).map((o) => o.value).filter(Boolean).join(",") : el.value) : "");
  w.readPctFrom = () => 55;
  w.renderTasksEditor();
  const wrap = w.document.getElementById("adTaskRows");
  const rows = wrap.querySelectorAll(".task-edit");
  const input = rows[0].querySelector(".turl");
  ok(!!input && input.value === "https://discord.gg/adminrow", "Admin editor renders the per-row Discord invite link");
  ok(!!input && /Discord invite link/.test(input.getAttribute("aria-label") || ""), "Admin editor labels the invite input per row");
  const warn2 = rows[1].querySelector(".discord-invite-warn");
  ok(!!warn2 && !warn2.hidden && /Add an invite link so users can join/.test(warn2.textContent), "Admin editor warns when a Discord row has no invite link");
  ok(rows[1].querySelector(".turl").classList.contains("bad"), "Admin editor marks missing invite input invalid");
  input.value = "discord.gg/adminsaved";
  const roleSel = rows[0].querySelector(".trole");
  roleSel.disabled = false;
  roleSel.innerHTML = '<option value="Member" data-role-id="r1" selected>Member</option>';
  const guildSel = rows[0].querySelector(".tguild");
  guildSel.innerHTML = '<option value="g1" data-guild-name="Admin Server" selected>Admin Server</option>';
  const saved = w.readSettingsForm();
  ok(saved.tasks[0].url === "https://discord.gg/adminsaved", "Admin editor saves the edited Discord invite link per row");
  ok(saved.tasks[0].guildId === "g1" && saved.tasks[0].guildName === "Admin Server", "Admin editor preserves guild fields on save");
}

// ---------- 5. Manager editor: invite link rendered, saved, warned, auto-filled ----------
{
  const dom = new JSDOM('<!doctype html><div id="cbTaskRows"></div>', { url: "https://beliefnft.site/", runScripts: "outside-only" });
  const w = dom.window;
  w.esc = escFn;
  w.$ = (sel, root) => (root || w.document).querySelector(sel);
  w.$$ = (sel, root) => Array.from((root || w.document).querySelectorAll(sel));
  w.eval(helpersSrc);
  w.xHandleFromUrl = () => "";
  w.eval(extractFn(app, "function autoTaskLabel(type, url, tagCount, extra)"));
  w.eval(extractFn(app, "function daoFollowTask()"));
  w.eval(extractFn(app, "function renderBuilderTasks()"));
  w.eval(extractFn(app, "function collectBuilderTasks()"));
  w.TASK_TYPES = ["follow", "like", "repost", "comment", "tag", "discord", "telegram", "other"];
  w.mgrState = {
    manager: {},
    tasks: [
      { id: "mt1", label: "Join Discord", type: "discord", url: "https://discord.gg/mgrrow", guildId: "g1", guildName: "Manager Server", role: "Member", roleId: "r1", verify: true },
      { id: "mt2", label: "Join Discord", type: "discord", url: "", guildId: "222222222222222222", guildName: "Auto Server", role: "", verify: true }
    ]
  };
  w._cbGuildRolesCache = {};
  w.cbGuildById = (id) => ({ id, name: id === "222222222222222222" ? "Auto Server" : "Manager Server", botIn: true, canManage: true });
  w.cbGuildJoinOnly = () => false;
  w.cbServerOptionsHtml = (gid, name) => '<option value="' + gid + '" data-guild-name="' + name + '" selected>' + name + '</option>';
  w.cbRowRoleOptionsHtml = () => '<option value="Member" data-role-id="r1" selected>Member</option>';
  w.cbApplyRowRoleSelection = () => {};
  w.cbLoadGuildRolesForRow = () => {};
  w.cbSetRowRolesUi = () => {};
  w.cbRoleValue = (el) => (el ? Array.from(el.selectedOptions || []).map((o) => o.value).filter(Boolean).join(",") : "");
  let inviteCalls = 0;
  w.mgrApi = async (p) => {
    if (p.action === "managerDiscordChannels") return { ok: true, channels: [{ id: "c9", name: "general" }] };
    if (p.action === "managerDiscordInvite") { inviteCalls++; return { ok: true, url: "https://discord.gg/mgrauto" }; }
    return { ok: false };
  };
  w.__mgrApi = w.mgrApi;
  w.renderBuilderTasks();
  await new Promise((r) => setTimeout(r, 0));
  const wrap = w.document.getElementById("cbTaskRows");
  const rows = wrap.querySelectorAll(".mgr-task-row");
  const input = rows[0].querySelector('[data-tf="url"]');
  ok(!!input && input.value === "https://discord.gg/mgrrow", "Manager editor renders the per-row Discord invite link");
  ok(inviteCalls === 1 && rows[1].querySelector('[data-tf="url"]').value === "https://discord.gg/mgrauto", "Manager editor auto-creates and fills an invite for a picked server without one");
  input.value = "https://discord.gg/mgrsaved";
  const roleSel = rows[0].querySelector('[data-tf="role"]');
  roleSel.innerHTML = '<option value="Member" data-role-id="r1" selected>Member</option>';
  const guildSel = rows[0].querySelector('[data-tf="guild"]');
  guildSel.innerHTML = '<option value="g1" data-guild-name="Manager Server" selected>Manager Server</option>';
  const saved = w.collectBuilderTasks();
  ok(saved[0].url === "https://discord.gg/mgrsaved", "Manager editor saves the edited Discord invite link per row");
  ok(saved[0].guildId === "g1" && saved[0].guildName === "Manager Server", "Manager editor preserves guild fields on save");

  // Missing invite warning when auto-create fails
  w.mgrState.tasks = [{ id: "mt3", label: "Join Discord", type: "discord", url: "", guildId: "g3", guildName: "Fail Server", role: "", verify: true }];
  w.mgrApi = async () => ({ ok: false, error: "Bot lacks permission." });
  w.renderBuilderTasks();
  await new Promise((r) => setTimeout(r, 0));
  const warn = w.document.querySelector('#cbTaskRows .mgr-task-row [data-tf="invitewarn"]');
  ok(!!warn && !warn.hidden && /Add an invite link so users can join/.test(warn.textContent), "Manager editor warns when a Discord row has no invite link and auto-create fails");
  ok(w.document.querySelector('#cbTaskRows .mgr-task-row [data-tf="url"]').classList.contains("bad"), "Manager editor marks missing invite input invalid");
}

if (failures) { console.error(failures + " check(s) failed"); process.exit(1); }
console.log("All Discord invite/verify checks passed.");
