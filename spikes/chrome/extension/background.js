// ARC-125 probe service worker. The runner calls into it with
// serviceWorker.evaluate(); it only records what happens, so the runner can
// read it back, also after Chrome stopped and restarted the worker.
// Not part of the build or the gate.

// In-memory state: lost when Chrome stops the worker.
self.memory = { startedAt: Date.now(), commands: [] };

// Every start of the worker, kept across stops in storage.session.
const remember = async (key, value) => {
  const { [key]: list = [] } = await chrome.storage.session.get(key);
  list.push(value);
  await chrome.storage.session.set({ [key]: list });
};
remember("starts", self.memory.startedAt);

chrome.commands.onCommand.addListener((command, tab) => {
  const at = Date.now();
  self.memory.commands.push({ command, at, tabId: tab?.id });
  remember("commands", { command, at, tabId: tab?.id });
  // The side panel may open only "in response to a user action"; a command is one.
  if (command === "open-panel" && tab) {
    chrome.sidePanel.open({ windowId: tab.windowId }).then(
      () => remember("panelOpen", { ok: true, at }),
      (e) => remember("panelOpen", { ok: false, error: String(e?.message ?? e), at }),
    );
  }
});

// Events that wake a stopped worker: every new tab is written down.
chrome.tabs.onCreated.addListener((tab) => {
  remember("tabsCreated", { id: tab.id, at: Date.now(), workerStartedAt: self.memory.startedAt });
});

// Reports from the extension's pages (panel, new tab page).
chrome.runtime.onMessage.addListener((message, sender) => {
  remember("pageReports", { ...message, from: sender.url, tabId: sender.tab?.id, at: Date.now() });
});

// Bookmarks Chrome creates itself (Ctrl+D) show up here.
chrome.bookmarks.onCreated.addListener((id, node) => {
  remember("bookmarksCreated", { id, title: node.title, url: node.url, parentId: node.parentId });
});
