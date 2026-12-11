// Question 6, part two: the service worker replaces the background page.
// What survives when Chrome stops it, and what wakes it again?
import { ORIGIN, launch, sleep } from "../lib.mjs";

export default async (r) => {
  const chrome = await launch();
  try {
    await chrome.bg(() => {
      self.memory.marker = "kept in memory";
      return chrome.storage.session.set({ marker: "kept in storage.session" });
    });
    const page = await chrome.context.newPage();
    await page.goto(`${ORIGIN}/?title=Worker`);
    // Stop the worker the way Chrome does when it is idle (DevTools protocol).
    const cdp = await chrome.context.newCDPSession(page);
    await cdp.send("ServiceWorker.enable");
    await cdp.send("ServiceWorker.stopAllWorkers");
    await cdp.detach();
    await sleep(1000);
    // An event wakes it: a new tab fires tabs.onCreated.
    await page.evaluate((u) => window.open(u), `${ORIGIN}/?title=Woken`);
    await sleep(1500);
    r.afterWake = await chrome.bg(async () => ({
      memory: self.memory.marker ?? null,
      session: (await chrome.storage.session.get("marker")).marker ?? null,
      // A second start means Chrome stopped the worker and the event started it again.
      starts: (await chrome.storage.session.get("starts")).starts.length,
      tabsCreated: (await chrome.storage.session.get("tabsCreated")).tabsCreated?.map((t) => t.workerStartedAt),
    }));
    // Chrome's own idle timeout: no events, no open extension page, no
    // DevTools on the worker. Playwright stays attached, so this may not stop it.
    const idle = await chrome.worker();
    const idleClosed = new Promise((res) => idle.once("close", res));
    const t0 = Date.now();
    r.idleStop = await Promise.race([idleClosed.then(() => ({ stoppedAfterMs: Date.now() - t0 })), sleep(45000).then(() => ({ stoppedAfterMs: null, note: "still running after 45 s" }))]);
    r.dom = await (await chrome.worker()).evaluate(() => ({
      document: typeof document,
      OffscreenCanvas: typeof OffscreenCanvas,
      createImageBitmap: typeof createImageBitmap,
      FileReader: typeof FileReader,
      DOMParser: typeof DOMParser,
      localStorage: typeof localStorage,
      browser: typeof browser,
      clipboard: typeof navigator.clipboard,
    }));
    r.clipboardWrite = await (await chrome.worker()).evaluate(() => navigator.clipboard.writeText("probe").then(() => "written", (e) => e.message));
    // The calls the Firefox adapter makes (src/adapters/firefox), looked up in Chrome.
    r.adapterCalls = await (await chrome.worker()).evaluate((paths) =>
      Object.fromEntries(paths.map((p) => [p, typeof p.split(".").reduce((o, k) => o?.[k], chrome)])),
    [
      "action.openPopup", "action.setTitle", "bookmarks.getSubTree", "commands.getAll", "commands.update", "commands.onChanged",
      "contextualIdentities.create", "offscreen.createDocument", "scripting.registerContentScripts", "search.get", "search.query",
      "sidebarAction.open", "storage.session.get", "tabs.hide", "tabs.show", "tabGroups.update", "windows.update",
    ]);
    // The user changes shortcuts on Chrome's page; can the extension open it?
    r.openShortcutsPage = await (await chrome.worker()).evaluate(() =>
      chrome.tabs.create({ url: "chrome://extensions/shortcuts" }).then(async (t) => {
        await new Promise((res) => setTimeout(res, 1000));
        return (await chrome.tabs.get(t.id)).url;
      }, (e) => e.message));
  } finally {
    await chrome.close();
  }
};
