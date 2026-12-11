// Question 3: does Chrome's side panel fit the sidebar? Opening it with a key,
// staying open across tabs, its width, and whether it shows in every window.
import { join } from "node:path";
import { ORIGIN, focusChrome, launch, press, screenshot, sleep, type } from "../lib.mjs";

const panels = (chrome) =>
  chrome.bg(async () => (await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] })).map((c) => ({ windowId: c.windowId, tabId: c.tabId })));

export default async (r, { out, label }) => {
  const chrome = await launch();
  try {
    r.api = await chrome.bg(async () => ({
      functions: Object.keys(chrome.sidePanel).sort(),
      layout: await chrome.sidePanel.getLayout?.(),
      behavior: await chrome.sidePanel.getPanelBehavior(),
    }));
    const page = await chrome.context.newPage();
    await page.goto(`${ORIGIN}/?title=First`);
    for (const p of chrome.context.pages()) if (p !== page) await p.close();
    await sleep(500);
    focusChrome();
    // Without a user action, open() is refused.
    r.openWithoutGesture = await chrome.bg(async () => {
      const win = await chrome.windows.getLastFocused();
      return chrome.sidePanel.open({ windowId: win.id }).then(() => "opened", (e) => e.message);
    });
    // The extension's command is a user action: Ctrl+Shift+Y opens it (Chrome did not assign Alt+Shift+P from the manifest, see the keys probe).
    await press("ctrl+shift+y", 1500);
    r.openByCommand = { commands: await chrome.session("commands"), result: await chrome.session("panelOpen"), panels: await panels(chrome) };
    const reports = await chrome.session("pageReports");
    r.panelLoaded = reports.filter((x) => x.kind === "panel-loaded");
    screenshot(join(out, `${label}-side-panel.png`));
    // Does the panel get the keyboard when it opens?
    await type("abc");
    r.typedAfterOpen = {
      panel: (await chrome.session("pageReports")).filter((x) => x.kind === "panel-typed").map((x) => x.value),
      page: await page.evaluate(() => window.keys),
    };
    // Switch tabs: the global panel stays, the page is not reloaded.
    await chrome.bg(async (o) => {
      const t = await chrome.tabs.create({ url: `${o}/?title=Second`, active: true });
      await new Promise((res) => setTimeout(res, 800));
      const [first] = await chrome.tabs.query({ title: "First" });
      await chrome.tabs.update(first.id, { active: true });
      await new Promise((res) => setTimeout(res, 500));
      await chrome.tabs.update(t.id, { active: true });
    }, ORIGIN);
    await sleep(800);
    r.acrossTabs = {
      panels: await panels(chrome),
      loads: (await chrome.session("pageReports")).filter((x) => x.kind === "panel-loaded").length,
    };
    // A new window: is the panel there too?
    const second = await chrome.bg(async (o) => (await chrome.windows.create({ url: `${o}/?title=Window2`, focused: true })).id, ORIGIN);
    await sleep(1200);
    r.newWindow = { windowId: second, panels: await panels(chrome) };
    focusChrome();
    await press("ctrl+shift+y", 1500);
    r.newWindow.afterCommand = await panels(chrome);
    // The panel's width: the open panels measure their innerWidth (at load it
    // is still 0). The user can drag it; the extension has no call for it.
    await chrome.bg(() => chrome.storage.session.set({ measurePanel: Date.now() }));
    await sleep(800);
    r.width = (await chrome.session("pageReports")).filter((x) => x.kind === "panel-measured").map((x) => ({ windowId: x.windowId, width: x.width, height: x.height }));
    r.windowWidth = await chrome.bg(async () => (await chrome.windows.getAll()).map((w) => ({ id: w.id, width: w.width })));
    // Closing it from the extension (no user action needed).
    r.close = await chrome.bg(async (w) =>
      chrome.sidePanel.close ? chrome.sidePanel.close({ windowId: w }).then(() => "closed", (e) => e.message) : "no close()", second);
    await sleep(500);
    r.close = { result: r.close, panels: await panels(chrome) };
  } finally {
    await chrome.close();
  }
};
