import { describe, expect, it } from "vitest";
import { startCore } from "../../src/core/core";
import { FakeAdapter } from "./fake-browser";

// The command bar over a web page (ARC-94, choices 28 and 30): a script in
// every web page takes ⌘L and the command bar's own key (⌘⇧L) and the core
// shows the overlay over that page; where no such page has the keyboard,
// Firefox fires the key's command and the toolbar button's popup opens at
// once. The script runs in every web page and takes the command bar's keys
// only while the flag is on (ARC-123); it knows the key the user set from
// storage.local.

const settled = () => new Promise((done) => setTimeout(done, 0));
const WEB_PAGE = { id: 7, url: "https://example.com/notes" };

async function started({ experimental = true } = {}) {
  const adapter = new FakeAdapter();
  const core = await startCore(adapter);
  if (experimental) await adapter.send({ type: "setExperimental", on: true });
  await settled();
  return { adapter, core, browser: adapter.browser, bar: adapter.browser.commandBar };
}

describe("the command bar's own key, which reaches the core only where no page with the script has the keyboard", () => {
  it("opens the popup at once, as over the address bar or Firefox's own pages", async () => {
    const { browser, bar } = await started();

    void browser.pressCommand("open-command-bar");

    expect(bar.popupsOpened).toBe(1);
    expect(bar.overlays).toEqual([]);
  });

  it("does nothing while the command bar is off", async () => {
    const { browser, bar } = await started({ experimental: false });

    await browser.pressCommand("open-command-bar");

    expect(bar.popupsOpened).toBe(0);
  });
});

describe("⌘L or the command bar's own key in a web page, which the script took", () => {
  it("shows the overlay over that page", async () => {
    const { bar } = await started();

    await bar.pressKeyInPage(WEB_PAGE);

    expect(bar.overlays).toEqual([7]);
    expect(bar.popupsOpened).toBe(0);
  });

  it("shows the overlay over a file the tab shows", async () => {
    const { bar } = await started();

    await bar.pressKeyInPage({ id: 3, url: "file:///home/me/notes.html" });

    expect(bar.overlays).toEqual([3]);
  });

  it("opens the popup where the page refused the overlay or the overlay did not get the keyboard", async () => {
    const { bar } = await started();
    bar.refuseOverlay = true;

    await bar.pressKeyInPage(WEB_PAGE);

    expect(bar.popupsOpened).toBe(1);
  });

  it("does nothing while the command bar is off", async () => {
    const { bar } = await started({ experimental: false });

    await bar.pressKeyInPage(WEB_PAGE);

    expect(bar.overlays).toEqual([]);
    expect(bar.popupsOpened).toBe(0);
  });
});

describe("the script that takes ⌘L in web pages", () => {
  it("runs in pages whether the command bar is on or off, since it takes Copy URL and the Space keys too (ARC-123)", async () => {
    const { adapter, bar } = await started({ experimental: false });
    expect(bar.keyWatched).toBe(true);

    await adapter.send({ type: "setExperimental", on: true });
    await settled();
    expect(bar.keyWatched).toBe(true);

    await adapter.send({ type: "setExperimental", on: false });
    await settled();
    expect(bar.keyWatched).toBe(true);
  });

  it("runs again after a restart", async () => {
    const { adapter, bar } = await started();
    adapter.browser.restart();
    bar.keyWatched = false;

    await startCore(adapter);
    await settled();

    expect(bar.keyWatched).toBe(true);
  });
});

describe("the command bar's own key, shared with the script in pages", () => {
  it("is stored for the script as the user set it, and again when the user changes or removes it", async () => {
    const { browser, bar } = await started();
    expect(browser.storage.get("commandBarKey")).toEqual({ version: 1, shortcut: "Ctrl+Shift+L" });

    bar.changeShortcut("Ctrl+Alt+K");
    await settled();
    expect(browser.storage.get("commandBarKey")).toEqual({ version: 1, shortcut: "Ctrl+Alt+K" });

    bar.changeShortcut(undefined);
    await settled();
    expect(browser.storage.get("commandBarKey")).toEqual({ version: 1 });
  });
});
