import { afterAll, beforeAll, expect, it } from "vitest";
import type { Page } from "playwright";
import { startChrome, type Chrome } from "./harness";

// The guided setup in Chrome (ARC-149, docs/design/chrome.md "The guided
// setup for Chrome", frame setup-keys): Chrome's steps with Chrome's words,
// and "Bind your keys" listing the commands to bind with "Done" or "Not set
// yet", read from commands.getAll(), and a button that opens Chrome's shortcut page.
let chrome: Chrome;
let setup: Page;

beforeAll(async () => {
  chrome = await startChrome();
  setup = await chrome.context.newPage();
  await setup.goto(`chrome-extension://${chrome.extensionId}/setup.html`);
});

afterAll(() => chrome?.close());

const next = () => setup.locator("[data-action=next]").click();

it("shows Chrome's heading and the first of its seven steps in a development build", async () => {
  expect(await setup.locator("h1").innerText()).toBe("Set up Chrome for Browse-like-with-Arc");
  expect(await setup.locator("[data-step-count]").innerText()).toBe("Step 1 of 7");
  expect(await setup.locator("#step-title").innerText()).toBe("Pin the extension's button");
  expect(await setup.locator("figure").count()).toBe(0);
});

it("names Chrome in the tab's title too (ARC-161)", async () => {
  expect(await setup.title()).toBe("Set up Chrome for Browse-like-with-Arc");
});

it("lists in Bind your keys the Space keys, none set yet, and not the keys Chrome already assigned", async () => {
  await next();
  await next();
  await next();
  expect(await setup.locator("#step-title").innerText()).toBe("Bind your keys");

  const rows = setup.locator("[data-keys] tr");
  await expect.poll(() => rows.count()).toBe(9);
  expect(await rows.first().innerText()).toBe("Switch to Space 1\tCtrl+1\tNot set yet");
  expect(await setup.locator("[data-command=copy-url]").count()).toBe(0);
  expect(await setup.locator("[data-command=open-side-panel]").count()).toBe(0);
});

it("opens Chrome's shortcut page from the button", async () => {
  await setup.locator("[data-action=shortcuts]").click();

  const urls = () =>
    chrome.evaluateInWorker<string[]>("chrome.tabs.query({}).then((tabs) => tabs.map((tab) => tab.pendingUrl ?? tab.url))");
  await expect.poll(urls, { timeout: 5000 }).toContain("chrome://extensions/shortcuts");
});

it("ends with Chrome's closing words", async () => {
  await setup.bringToFront();
  await setup.locator("[data-action=skip]").click();

  expect(await setup.locator("section p").innerText()).toContain("type chrome://extensions in the address bar");
});
