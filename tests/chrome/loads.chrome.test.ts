import { afterAll, beforeAll, expect, it } from "vitest";
import { FIXTURE, startChrome, type Chrome } from "./harness";

// The first Chrome test (ARC-139): an extension loads in Chrome's new headless
// mode and its service worker answers. Until ARC-138 (C1) makes a Chrome build
// that Chrome loads, it loads the minimal fixture in tests/chrome/fixture/;
// then it loads the build in .output/chrome-mv3 instead.
let chrome: Chrome;

beforeAll(async () => {
  chrome = await startChrome({ extensionDir: FIXTURE });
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
