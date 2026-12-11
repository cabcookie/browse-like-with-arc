// Question 2: how well can Chrome show one Space's tabs at a time?
// Tab groups (one collapsed group per Space), one window per Space, and
// closing a Space's tabs and restoring them. Real Ctrl+Tab and Ctrl+1…9
// presses show what Chrome's own tab keys do with the hidden tabs.
import { join } from "node:path";
import { ORIGIN, focusChrome, launch, median, press, screenshot, sleep } from "../lib.mjs";

const titles = (space) => [1, 2, 3].map((i) => `${space}${i}`);
const url = (title) => `${ORIGIN}/?title=${title}`;

/** The active tab of the focused window: its title and whether its group is collapsed. */
const active = (chrome) =>
  chrome.bg(async () => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const group = tab.groupId === -1 ? null : await chrome.tabGroups.get(tab.groupId);
    return { title: tab.title, group: group && { title: group.title, collapsed: group.collapsed } };
  });

const groupsState = (chrome) =>
  chrome.bg(async () => (await chrome.tabGroups.query({})).map((g) => ({ title: g.title, collapsed: g.collapsed })));

export default async (r, { out, label }) => {
  // ---- 2a. Tab groups --------------------------------------------------------
  const chrome = await launch();
  try {
    r.tabGroups = await chrome.bg(async (urls) => {
      const win = await chrome.windows.getLastFocused();
      const blank = await chrome.tabs.query({ windowId: win.id });
      const make = async (space, list) => {
        const tabs = [];
        for (const u of list) tabs.push(await chrome.tabs.create({ windowId: win.id, url: u, active: false }));
        const groupId = await chrome.tabs.group({ tabIds: tabs.map((t) => t.id), createProperties: { windowId: win.id } });
        await chrome.tabGroups.update(groupId, { title: `Space ${space}`, color: space === "A" ? "blue" : "green" });
        return groupId;
      };
      const a = await make("A", urls.A);
      const b = await make("B", urls.B);
      await chrome.tabs.remove(blank.map((t) => t.id));
      await new Promise((res) => setTimeout(res, 1500));
      const aTabs = await chrome.tabs.query({ groupId: a });
      await chrome.tabs.update(aTabs[2].id, { active: true });
      await chrome.tabGroups.update(b, { collapsed: true });
      // tabs.query still lists the collapsed group's tabs; only the strip hides them.
      return { groups: { a, b }, tabsInWindow: (await chrome.tabs.query({ windowId: win.id })).length };
    }, { A: titles("A").map(url), B: titles("B").map(url) });
    await sleep(800);
    focusChrome();
    screenshot(join(out, `${label}-groups-b-collapsed.png`));
    const keys = [];
    const step = async (name, key) => {
      const before = await active(chrome);
      await press(key, 900);
      keys.push({ name, key, from: before.title, to: await active(chrome), groups: await groupsState(chrome) });
    };
    // From A3 (the last tab of Space A), next tab: does Chrome step into the collapsed group B?
    await step("next tab from the last tab of A", "ctrl+Tab");
    await chrome.bg(async (g) => {
      const tabs = await chrome.tabs.query({ groupId: g.a });
      await chrome.tabs.update(tabs[2].id, { active: true });
      await chrome.tabGroups.update(g.b, { collapsed: true });
    }, r.tabGroups.groups);
    await sleep(500);
    await step("Ctrl+Page Down from the last tab of A", "ctrl+Next");
    await chrome.bg(async (g) => {
      const tabs = await chrome.tabs.query({ groupId: g.a });
      await chrome.tabs.update(tabs[0].id, { active: true });
      await chrome.tabGroups.update(g.b, { collapsed: true });
    }, r.tabGroups.groups);
    await sleep(500);
    await step("previous tab from the first tab of A", "ctrl+shift+Tab");
    await chrome.bg(async (g) => {
      const tabs = await chrome.tabs.query({ groupId: g.a });
      await chrome.tabs.update(tabs[0].id, { active: true });
      await chrome.tabGroups.update(g.b, { collapsed: true });
    }, r.tabGroups.groups);
    await sleep(500);
    await step("Ctrl+5 (the 5th tab, in collapsed B)", "ctrl+5");
    await chrome.bg(async (g) => {
      const tabs = await chrome.tabs.query({ groupId: g.a });
      await chrome.tabs.update(tabs[0].id, { active: true });
      await chrome.tabGroups.update(g.b, { collapsed: true });
    }, r.tabGroups.groups);
    await sleep(500);
    await step("Ctrl+9 (the last tab, in collapsed B)", "ctrl+9");
    r.tabGroups.keys = keys;

    // Activating a tab of a collapsed group from the extension.
    r.tabGroups.activateHidden = await chrome.bg(async (g) => {
      await chrome.tabGroups.update(g.b, { collapsed: true });
      const [b1] = await chrome.tabs.query({ groupId: g.b });
      await chrome.tabs.update(b1.id, { active: true });
      await new Promise((res) => setTimeout(res, 300));
      return { bCollapsedAfter: (await chrome.tabGroups.get(g.b)).collapsed };
    }, r.tabGroups.groups);
    // Collapsing the group that holds the active tab.
    r.tabGroups.collapseActive = await chrome.bg(async (g) => {
      const [b1] = await chrome.tabs.query({ groupId: g.b });
      await chrome.tabs.update(b1.id, { active: true });
      const res = await chrome.tabGroups.update(g.b, { collapsed: true }).then(
        (x) => ({ ok: true, collapsed: x.collapsed }),
        (e) => ({ ok: false, error: e.message }),
      );
      await new Promise((r) => setTimeout(r, 500));
      const [now] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return { ...res, activeAfter: now.title, collapsedAfter: (await chrome.tabGroups.get(g.b)).collapsed };
    }, r.tabGroups.groups);
    // A Space switch: activate the arriving Space's last tab, expand its group, collapse the leaving one.
    const switches = [];
    for (let i = 0; i < 10; i++) {
      const to = i % 2 ? "a" : "b";
      switches.push(
        await chrome.bg(async ({ g, to }) => {
          const from = to === "a" ? g.b : g.a;
          const t0 = performance.now();
          const [first] = await chrome.tabs.query({ groupId: g[to] });
          await chrome.tabGroups.update(g[to], { collapsed: false });
          await chrome.tabs.update(first.id, { active: true });
          await chrome.tabGroups.update(from, { collapsed: true });
          return performance.now() - t0;
        }, { g: r.tabGroups.groups, to }),
      );
    }
    r.tabGroups.switchMs = { median: Math.round(median(switches)), max: Math.round(Math.max(...switches)) };
    await sleep(500);
    screenshot(join(out, `${label}-groups-a-collapsed.png`));
    // A new tab opened by the user (Ctrl+T) lands outside every group.
    await press("ctrl+t", 1200);
    r.tabGroups.newTabByUser = await chrome.bg(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return { groupId: tab.groupId, url: tab.pendingUrl ?? tab.url };
    });
  } finally {
    await chrome.close();
  }

  // ---- 2b. One window per Space ------------------------------------------------
  const windows = await launch();
  try {
    r.windows = await windows.bg(async (urls) => {
      const [first] = await chrome.windows.getAll();
      const a = await chrome.windows.create({ url: urls.A, focused: true, state: "maximized" });
      await chrome.windows.remove(first.id);
      const b = await chrome.windows.create({ url: urls.B, focused: true, state: "maximized" });
      await new Promise((res) => setTimeout(res, 1500));
      return { a: a.id, b: b.id };
    }, { A: titles("A").map(url), B: titles("B").map(url) });
    await sleep(500);
    focusChrome();
    const keys = [];
    for (let i = 0; i < 4; i++) {
      await press("ctrl+Tab", 700);
      keys.push((await active(windows)).title);
    }
    r.windows.ctrlTabInB = keys;
    const switches = [];
    for (let i = 0; i < 10; i++) {
      const to = i % 2 ? "b" : "a";
      switches.push(
        await windows.bg(async ({ w, to }) => {
          const from = to === "a" ? w.b : w.a;
          const t0 = performance.now();
          const focused = new Promise((res) => chrome.windows.onFocusChanged.addListener(function l(id) {
            if (id === w[to]) { chrome.windows.onFocusChanged.removeListener(l); res(); }
          }));
          await chrome.windows.update(w[to], { focused: true, state: "maximized" });
          await chrome.windows.update(from, { state: "minimized" });
          const called = performance.now() - t0;
          await Promise.race([focused, new Promise((res) => setTimeout(res, 2000))]);
          return { called, focused: performance.now() - t0 };
        }, { w: r.windows, to }),
      );
    }
    r.windows.switchMs = {
      callsMedian: Math.round(median(switches.map((s) => s.called))),
      focusedMedian: Math.round(median(switches.map((s) => s.focused))),
      focusedMax: Math.round(Math.max(...switches.map((s) => s.focused))),
    };
    await sleep(800);
    screenshot(join(out, `${label}-windows.png`));
    r.windows.states = await windows.bg(async () => (await chrome.windows.getAll()).map((w) => ({ id: w.id, state: w.state, focused: w.focused })));
  } finally {
    await windows.close();
  }

  // ---- 2c. Closing a Space's tabs and restoring them ---------------------------
  const closing = await launch();
  try {
    r.closeRestore = await closing.bg(async (urls) => {
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      const historyLength = async (tabId) =>
        (await chrome.scripting.executeScript({ target: { tabId }, func: () => [history.length, document.getElementById("f").value, scrollY] }))[0].result;
      const done = (tabId) => new Promise((res) => chrome.tabs.onUpdated.addListener(function l(id, info) {
        if (id === tabId && info.status === "complete") { chrome.tabs.onUpdated.removeListener(l); res(); }
      }));
      const tabs = [];
      for (const u of urls) tabs.push(await chrome.tabs.create({ url: u, active: false }));
      await wait(1500);
      // Some state the user made: a second page in the tab's history, typed text.
      for (const t of tabs) {
        await chrome.tabs.update(t.id, { url: `${t.pendingUrl ?? t.url}&step=2` });
      }
      await wait(1500);
      for (const t of tabs) {
        await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => { document.getElementById("f").value = "typed"; } });
      }
      const before = await historyLength(tabs[0].id);
      const t0 = performance.now();
      await chrome.tabs.remove(tabs.map((t) => t.id));
      const closeMs = performance.now() - t0;
      // Restore through sessions: Chrome's own "reopen closed tab", with history.
      const recent = await chrome.sessions.getRecentlyClosed({ maxResults: 25 });
      const t1 = performance.now();
      const restored = [];
      for (const s of recent.filter((x) => x.tab).slice(0, 3)) restored.push((await chrome.sessions.restore(s.tab.sessionId)).tab);
      await Promise.all(restored.map((t) => done(t.id).catch(() => {})));
      const sessionsMs = performance.now() - t1;
      await wait(500);
      const afterSessions = await historyLength(restored[0].id);
      // Restore by creating new tabs from saved URLs: no history, no typed text.
      await chrome.tabs.remove(restored.map((t) => t.id));
      const t2 = performance.now();
      const created = await Promise.all(urls.map((u) => chrome.tabs.create({ url: `${u}&step=2`, active: false })));
      await Promise.all(created.map((t) => done(t.id)));
      const createMs = performance.now() - t2;
      const afterCreate = await historyLength(created[0].id);
      return {
        before: { historyLength: before[0], typed: before[1] },
        closeMs: Math.round(closeMs),
        sessions: { ms: Math.round(sessionsMs), historyLength: afterSessions[0], typed: afterSessions[1], maxResults: chrome.sessions.MAX_SESSION_RESULTS },
        create: { ms: Math.round(createMs), historyLength: afterCreate[0], typed: afterCreate[1] },
      };
    }, titles("A").map(url));
  } finally {
    await closing.close();
  }
};
