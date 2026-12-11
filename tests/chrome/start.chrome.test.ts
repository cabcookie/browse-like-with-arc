import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startChrome, type Chrome, type ExtensionReport } from "./harness";

interface ChromeBookmarks {
  getChildren(id: string): Promise<{ id: string; title: string; url?: string }[]>;
}

// ARC-138: Chrome loads the Chrome build, and the core starts in its service
// worker. That it works in Chrome is for later tickets.
describe("the Chrome build in Chrome", () => {
  let chrome: Chrome;
  let report: ExtensionReport;

  beforeAll(async () => {
    chrome = await startChrome();
    report = await chrome.report();
  });

  afterAll(() => chrome?.close());

  it("loads with no manifest error or warning", () => {
    expect(report.state).toBe("ENABLED");
    expect(report.manifestErrors).toEqual([]);
    expect(report.installWarnings).toEqual([]);
  });

  it("starts the core with no error", () => {
    expect(report.runtimeErrors).toEqual([]);
  });

  it("creates the root folder \"Spaces\" in Other bookmarks, with the first Space's folder in it", async () => {
    const spaces = await chrome.inWorker(async () => {
      const bookmarks = (globalThis as unknown as { chrome: { bookmarks: ChromeBookmarks } }).chrome.bookmarks;
      const root = (await bookmarks.getChildren("2")).find((node) => node.title === "Spaces");
      return root && (await bookmarks.getChildren(root.id)).filter((node) => node.url === undefined).length;
    });
    expect(spaces).toBe(1);
  });

  it("runs the extension's service worker", () => {
    const workers = chrome.context.serviceWorkers().map((worker) => worker.url());
    expect(workers).toContain(`chrome-extension://${chrome.extensionId}/background.js`);
  });
});
