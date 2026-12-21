import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// The command bar in Chrome (ARC-151, docs/design/chrome.md "The command bar"
// and choice 5): behind the same flag as in Firefox, the key the user bound
// on Chrome's shortcut page shows the bar over a web page, and as the toolbar
// button's popup where the page refuses the overlay, such as Chrome's own
// pages; the toolbar button still opens the side panel afterwards. Chrome
// keeps its own new tab page, so the sidebar's New tab row opens that one.
// Chrome fires an extension's key only on a real key press, so these tests
// run a headed Chrome under Xvfb, and are skipped without an X display.
const display = Boolean(process.env.DISPLAY);

/** The part of chrome.developerPrivate, the API behind chrome://extensions/shortcuts, that binds a key. */
interface ShortcutsPage {
  developerPrivate: {
    updateExtensionCommand(update: { extensionId: string; commandName: string; keybinding: string }): Promise<void>;
  };
}

describe.skipIf(!display)("the command bar in Chrome", () => {
  let chrome: Chrome;
  let server: Server;
  let address: string;

  beforeAll(async () => {
    server = createServer((_request, response) => response.end("<title>Page</title><input autofocus>"));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/page`;
    chrome = await startChrome({ headed: true, pinButton: true });
    await chrome.sendToCore({ type: "setExperimental", on: true });
    // Binds Ctrl+L as the user does on chrome://extensions/shortcuts, whose API exists only on Chrome's own pages.
    const extensions = await chrome.context.newPage();
    await extensions.goto("chrome://extensions/shortcuts");
    await extensions.evaluate(
      (id) =>
        (chrome as unknown as ShortcutsPage).developerPrivate.updateExtensionCommand({
          extensionId: id,
          commandName: "open-command-bar",
          keybinding: "Ctrl+L",
        }),
      chrome.extensionId,
    );
    await extensions.close();
  });

  afterAll(async () => {
    await chrome?.close();
    server?.close();
  });

  /** How many of the extension's popups are open now. */
  const popups = () =>
    chrome.evaluateInWorker<number>(
      "chrome.runtime.getContexts({ contextTypes: ['POPUP'] }).then((contexts) => contexts.length)",
    );

  /** The tag of the element that has the keyboard in the open popup, read from the harness's messenger page. */
  const popupFocus = async () => {
    const messenger = chrome.context.pages().find((page) => page.url().endsWith("/options.html"));
    return messenger?.evaluate(() => {
      const views = (chrome as unknown as { extension: { getViews(filter: { type: string }): Window[] } }).extension;
      return views.getViews({ type: "popup" })[0]?.document.activeElement?.tagName;
    });
  };

  it("shows the bar over a web page on the key the user bound", async () => {
    const page = await chrome.context.newPage();
    await page.goto(address);
    await page.bringToFront();

    await chrome.press("ctrl+l");

    await expect.poll(() => page.frames().some((frame) => frame.url().endsWith("/overlay.html")), { timeout: 5000 }).toBe(true);
    expect(await popups()).toBe(0);
    await page.close();
  });

  it("opens the bar as the toolbar button's popup on Chrome's own pages, which refuse the overlay, and gives the button back to the side panel", async () => {
    const page = await chrome.context.newPage();
    await page.goto("chrome://version/");
    await page.bringToFront();

    await chrome.press("ctrl+l");

    await expect.poll(popups, { timeout: 5000 }).toBe(1);
    await expect.poll(popupFocus, { timeout: 5000 }).toBe("INPUT");
    expect(await chrome.evaluateInWorker("chrome.action.getPopup({})")).toBe("");
    await chrome.press("Escape");
    await expect.poll(popups, { timeout: 5000 }).toBe(0);
    await page.close();
  });

  it("opens Chrome's own new tab page from the sidebar's New tab row while the command bar is on", async () => {
    const tab = await chrome.sendToCore<{ id: number }>({ type: "openTemporaryTab" });

    const url = await chrome.evaluateInWorker<string>(
      `chrome.tabs.get(${tab.id}).then((tab) => tab.pendingUrl || tab.url)`,
    );
    expect(url).toBe("chrome://newtab/");
  });
});
