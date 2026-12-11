import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startChrome, type Chrome, type ExtensionReport } from "./harness";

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

  it("runs the extension's service worker", () => {
    const workers = chrome.context.serviceWorkers().map((worker) => worker.url());
    expect(workers).toContain(`chrome-extension://${chrome.extensionId}/background.js`);
  });
});
