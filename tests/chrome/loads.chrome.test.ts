import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// The first Chrome test (ARC-139): the Chrome build in .output/chrome-mv3
// (ARC-138) loads in Chrome's new headless mode and its service worker answers.
let chrome: Chrome;

beforeAll(async () => {
  chrome = await startChrome();
});

afterAll(() => chrome?.close());

it("loads the extension and its service worker answers", async () => {
  expect(chrome.extensionId).toMatch(/^[a-p]{32}$/);
  expect(await chrome.evaluateInWorker("chrome.runtime.getManifest().manifest_version")).toBe(3);
  expect(await chrome.evaluateInWorker("chrome.runtime.id")).toBe(chrome.extensionId);
});

it("runs in Chrome's new headless mode, not Playwright's headless shell", async () => {
  expect(await chrome.evaluateInWorker("navigator.userAgent")).toMatch(/HeadlessChrome\//);
});
