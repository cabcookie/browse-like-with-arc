import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startFirefox, type Firefox, type Page } from "./harness";

// The command bar opens with the current page's address (ARC-124, choice 28)
// in a real Firefox: Ctrl+L over a web page and Ctrl+Shift+L in the toolbar
// button's popup show the page's whole address, selected, so the first key
// typed replaces it; Enter on the unchanged address closes the bar and opens
// nothing; Ctrl+T still opens the empty bar on the new tab page (choice 29).
// The keys are real key presses in the browser window.
let firefox: Firefox;
let server: Server;
let origin: string;
let containerId: string;
let sidebar: Page;

beforeAll(async () => {
  server = createServer((request, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(`<!doctype html><html><head><title>${request.url}</title></head><body><input id="field"></body></html>`);
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  firefox = await startFirefox();
  sidebar = await firefox.openSidebarPage();
  await firefox.sendToCore({ type: "setExperimental", on: true });
  const space = (await firefox.sendToCore({ type: "createSpace", name: "Address", color: "blue" })) as {
    id: string;
    containerId: string;
  };
  await firefox.switchToEmptySpace(space);
  containerId = space.containerId;
});

afterAll(async () => {
  await firefox?.close();
  server?.close();
});

interface Field {
  typed: string;
  selected: string;
  fieldFocused: boolean;
}

/** What the field shows, which part of it is selected and whether it has the keyboard, in the document `doc`. */
const readField = (doc: string) => `(() => {
  const field = ${doc}.querySelector("input");
  if (!field) return null;
  return {
    typed: field.value,
    selected: field.value.slice(field.selectionStart, field.selectionEnd),
    fieldFocused: ${doc}.activeElement === field && ${doc}.hasFocus(),
  };
})()`;

/** The field of the overlay's bar page in the page, or null with no overlay. */
async function overlayField(page: Page): Promise<Field | null> {
  const frame = await page.frame("/overlay.html");
  return frame ? frame.evaluate<Field | null>(readField("document")) : null;
}

/** Opens the page in the Space and gives its field the keyboard, as a click into it does. */
async function pageWithField(path: string): Promise<Page> {
  const page = await firefox.openTabIn(`${origin}${path}`, containerId);
  await firefox.focusPage();
  await page.evaluate(`document.getElementById("field").focus()`);
  return page;
}

const tabCount = async () => (await sidebar.evaluate<unknown[]>("browser.tabs.query({})")).length;

it("Ctrl+L over a web page shows the page's whole address in the bar, selected, and a key typed replaces it", async () => {
  const page = await pageWithField("/club/news?page=2");
  const address = `${origin}/club/news?page=2`;

  await firefox.pressKey("Ctrl+L");

  await expect
    .poll(() => overlayField(page), { timeout: 5000 })
    .toEqual({ typed: address, selected: address, fieldFocused: true });
  await firefox.pressKey("X");
  await expect.poll(() => overlayField(page)).toEqual({ typed: "X", selected: "", fieldFocused: true });
  await firefox.pressKey("Escape");
  await expect.poll(() => overlayField(page)).toBeNull();
  await page.close();
});

it("Enter on the unchanged address closes the bar and opens no tab", async () => {
  const page = await pageWithField("/unchanged");
  await firefox.pressKey("Ctrl+L");
  await expect.poll(() => overlayField(page), { timeout: 5000 }).toMatchObject({ typed: `${origin}/unchanged` });
  const before = await tabCount();

  await firefox.pressKey("Enter");

  await expect.poll(() => overlayField(page)).toBeNull();
  await new Promise((done) => setTimeout(done, 300));
  expect(await tabCount()).toBe(before);
  expect(await page.evaluate("location.href")).toBe(`${origin}/unchanged`);
  await page.close();
});

it("Ctrl+Shift+L in the toolbar button's popup shows the page's address too", async () => {
  const page = await pageWithField("/popup");
  await firefox.runPrivileged(`(Services.wm.getMostRecentWindow("navigator:browser").gURLBar.focus(), true)`);

  await firefox.pressKey("Ctrl+Shift+L");

  const popupField = () =>
    sidebar.evaluate<Field | null>(`(() => {
      const [view] = browser.extension.getViews({ type: "popup" });
      return view ? ${readField("view.document")} : null;
    })()`);
  await expect
    .poll(popupField, { timeout: 5000 })
    .toMatchObject({ typed: `${origin}/popup`, selected: `${origin}/popup` });
  await firefox.pressKey("Escape");
  await page.close();
});

it("Ctrl+T from a web page still opens the empty bar on the new tab page", async () => {
  const page = await pageWithField("/before-new-tab");
  // Firefox's notice about the changed new tab page holds the keyboard until it is answered (ARC-95).
  await firefox.runPrivileged(`(async () => {
    const { ExtensionSettingsStore } = ChromeUtils.importESModule("resource://gre/modules/ExtensionSettingsStore.sys.mjs");
    const { AboutNewTab } = ChromeUtils.importESModule("resource:///modules/AboutNewTab.sys.mjs");
    await ExtensionSettingsStore.initialize();
    const { id } = ExtensionSettingsStore.getSetting("url_overrides", "newTabURL");
    await ExtensionSettingsStore.addSetting(id, "newTabNotification", id, true, () => false);
    AboutNewTab.willNotifyUser = false;
    return id;
  })()`);

  await firefox.pressKey("Ctrl+T");

  const newTabField = async () => {
    const [tab] = await sidebar.evaluate<{ url: string }[]>(`browser.tabs.query({ active: true, lastFocusedWindow: true })`);
    if (!tab || !/\/newtab\.html$/.test(tab.url)) return null;
    return (await firefox.tabAt(tab.url)).evaluate<Field | null>(readField("document"));
  };
  await expect.poll(newTabField, { timeout: 5000 }).toEqual({ typed: "", selected: "", fieldFocused: true });
  await page.close();
});
