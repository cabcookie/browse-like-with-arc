import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startFirefox, type Firefox, type Page } from "./harness";

// The command bar over a web page in a real Firefox (ARC-94, choices 28, 30
// and 34): with the flag "command-bar" on, Ctrl+L in a web page shows the bar
// over the dimmed page with the keyboard in its field, Esc and a click on the
// dimmed page close it and give the page the keyboard back where it had it,
// and Ctrl+L in Firefox's address bar stays Firefox's. With the flag off,
// Ctrl+L in a page is Firefox's. The keys are real key presses in the
// browser window.
let firefox: Firefox;
let server: Server;
let origin: string;
let containerId: string;

/** The host element the overlay puts into the page; its shadow root is closed. */
const HOST = "browse-like-with-arc-command-bar";

beforeAll(async () => {
  server = createServer((request, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(
      `<!doctype html><html><head><title>${request.url}</title></head><body>` +
        // The button lies left of the bar's iframe, under the dimmed page only.
        `<input id="field"><button id="button" style="position: fixed; left: 0; top: 200px; width: 120px; height: 120px">Button</button>` +
        `<script>window.clicks = 0; document.getElementById("button").addEventListener("click", () => window.clicks++);</script>` +
        `</body></html>`,
    );
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  firefox = await startFirefox();
  const space = (await firefox.sendToCore({ type: "createSpace", name: "Overlay", color: "blue" })) as {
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

/** Whether Firefox's address bar has the keyboard. */
const addressBarFocused = () =>
  firefox.runPrivileged<boolean>(`Services.wm.getMostRecentWindow("navigator:browser").gURLBar.focused`);

/** What the overlay's bar page in the page shows, or null with no overlay. */
async function overlayBar(page: Page): Promise<{ typed: string; fieldFocused: boolean } | null> {
  const frame = await page.frame("/overlay.html");
  if (!frame) return null;
  return frame.evaluate(`(() => {
    const field = document.querySelector("input");
    return { typed: field?.value ?? "", fieldFocused: field !== null && document.hasFocus() && document.activeElement === field };
  })()`);
}

/** Opens the page in the Space and gives its field the keyboard, as a click into it does. */
async function pageWithField(path: string): Promise<Page> {
  const page = await firefox.openTabIn(`${origin}${path}`, containerId);
  await firefox.focusPage();
  await page.evaluate(`document.getElementById("field").focus()`);
  return page;
}

const shown = (page: Page) => page.evaluate<boolean>(`document.getElementById(${JSON.stringify(HOST)}) !== null`);

it("leaves Ctrl+L in a web page to Firefox while the command bar is off", async () => {
  const page = await pageWithField("/off");

  await firefox.pressKey("Ctrl+L");

  await expect.poll(addressBarFocused).toBe(true);
  expect(await shown(page)).toBe(false);
  await page.close();
});

it("with the command bar on, Ctrl+L in a web page shows the bar over it, and Esc gives the page its keyboard back", async () => {
  await firefox.sendToCore({ type: "setExperimental", on: true });
  const page = await pageWithField("/on");

  await firefox.pressKey("Ctrl+L");

  await expect.poll(() => shown(page), { timeout: 5000 }).toBe(true);
  await expect.poll(() => overlayBar(page), { timeout: 5000 }).toMatchObject({ fieldFocused: true });
  expect(await addressBarFocused()).toBe(false);
  for (const letter of "ZEB") await firefox.pressKey(letter);
  await expect.poll(() => overlayBar(page)).toEqual({ typed: "ZEB", fieldFocused: true });
  expect(await page.evaluate(`document.getElementById("field").value`)).toBe("");

  await firefox.pressKey("Escape");

  await expect.poll(() => shown(page)).toBe(false);
  expect(await overlayBar(page)).toBeNull();
  expect(await page.evaluate(`document.hasFocus() && document.activeElement.id`)).toBe("field");
  await firefox.pressKey("A");
  await expect.poll(() => page.evaluate(`document.getElementById("field").value`)).toBe("A");

  // The bar forgets what was typed, and opens with the page's address again (ARC-124).
  await firefox.pressKey("Ctrl+L");
  await expect.poll(() => overlayBar(page), { timeout: 5000 }).toEqual({ typed: `${origin}/on`, fieldFocused: true });
  await firefox.pressKey("Escape");
  await expect.poll(() => shown(page)).toBe(false);
  await page.close();
});

it("closes the bar on a click on the dimmed page, and the click does not reach the page", async () => {
  const page = await pageWithField("/click");
  await firefox.pressKey("Ctrl+L");
  await expect.poll(() => overlayBar(page), { timeout: 5000 }).toMatchObject({ fieldFocused: true });

  await page.click("#button");

  await expect.poll(() => shown(page)).toBe(false);
  expect(await page.evaluate("window.clicks")).toBe(0);
  expect(await page.evaluate(`document.hasFocus() && document.activeElement.id`)).toBe("field");
  await page.close();
});

it("leaves Ctrl+L in Firefox's address bar to Firefox", async () => {
  const page = await pageWithField("/address-bar");
  await firefox.runPrivileged(`(Services.wm.getMostRecentWindow("navigator:browser").gURLBar.focus(), true)`);

  await firefox.pressKey("Ctrl+L");
  await new Promise((done) => setTimeout(done, 500));

  expect(await shown(page)).toBe(false);
  expect(await addressBarFocused()).toBe(true);
  await page.close();
});

/** Whether the toolbar button's popup shows. */
const popupOpen = () =>
  firefox.runPrivileged<boolean>(`(() => {
    const win = Services.wm.getMostRecentWindow("navigator:browser");
    return win.document.querySelector(".webextension-popup-browser")?.closest("panel")?.state === "open";
  })()`);

it("shows the bar over a web page on Ctrl+Shift+L too", async () => {
  const page = await pageWithField("/shift");

  await firefox.pressKey("Ctrl+Shift+L");

  await expect.poll(() => overlayBar(page), { timeout: 5000 }).toMatchObject({ fieldFocused: true });
  expect(await popupOpen()).toBe(false);
  await firefox.pressKey("Escape");
  await expect.poll(() => shown(page)).toBe(false);
  await page.close();
});

it("opens the toolbar button's popup instead on Ctrl+Shift+L while Firefox's address bar has the keyboard", async () => {
  const page = await pageWithField("/shift-address-bar");
  await firefox.runPrivileged(`(Services.wm.getMostRecentWindow("navigator:browser").gURLBar.focus(), true)`);

  await firefox.pressKey("Ctrl+Shift+L");

  await expect.poll(popupOpen, { timeout: 5000 }).toBe(true);
  expect(await shown(page)).toBe(false);
  await page.close();
});
