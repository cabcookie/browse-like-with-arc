// Shared by the extension's pages: send a report to the service worker.
export const report = (kind, data) => chrome.runtime.sendMessage({ kind, ...data });
