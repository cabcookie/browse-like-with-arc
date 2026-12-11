import { describe, expect, it } from "vitest";
import { startCore } from "../../src/core/core";
import { FakeAdapter } from "./fake-browser";

// The core's side of the command bar's popup (ARC-91, choice 30): ⌘⇧L opens
// the toolbar button's popup while the flag "command-bar" is on, the button's
// tooltip names the key, and the bar asks what it shows before it searches.

const settled = () => new Promise((done) => setTimeout(done, 0));

async function started({ experimental = true, mac = false } = {}) {
  const adapter = new FakeAdapter();
  adapter.browser.commandBar.mac = mac;
  const core = await startCore(adapter);
  if (experimental) await adapter.send({ type: "setExperimental", on: true });
  await settled();
  return { adapter, core, browser: adapter.browser };
}

describe("the command bar's key", () => {
  it("opens the toolbar button's popup while the command bar is on", async () => {
    const { browser } = await started();

    await browser.pressCommand("open-command-bar");

    expect(browser.commandBar.popupsOpened).toBe(1);
  });

  it("opens the popup at once, before it waits for anything, while Firefox still counts the key press as the user's", async () => {
    const { browser } = await started();

    void browser.pressCommand("open-command-bar");

    expect(browser.commandBar.popupsOpened).toBe(1);
  });

  it("opens the popup once the core has read the flag, when the key woke it", async () => {
    const adapter = new FakeAdapter();
    await startCore(adapter);
    await adapter.send({ type: "setExperimental", on: true });
    adapter.browser.stopCore();
    const core = startCore(adapter);

    await adapter.browser.pressCommand("open-command-bar");
    await core;

    expect(adapter.browser.commandBar.popupsOpened).toBe(1);
  });

  it("does nothing while the command bar is off", async () => {
    const { browser } = await started({ experimental: false });

    await browser.pressCommand("open-command-bar");

    expect(browser.commandBar.popupsOpened).toBe(0);
  });
});

describe("the toolbar button's tooltip", () => {
  it("names the key, as Ctrl+Shift+L on Windows and Linux", async () => {
    const { browser } = await started();

    expect(browser.commandBar.tooltip).toBe("Command bar (Ctrl+Shift+L)");
  });

  it("names the key with the Mac's symbols on a Mac", async () => {
    const { browser } = await started({ mac: true });

    expect(browser.commandBar.tooltip).toBe("Command bar (⌘⇧L)");
  });

  it("follows the key the user sets, and names none when the key is removed", async () => {
    const { browser } = await started({ mac: true });

    browser.commandBar.changeShortcut("MacCtrl+Alt+K");
    await settled();
    expect(browser.commandBar.tooltip).toBe("Command bar (⌃⌥K)");

    browser.commandBar.changeShortcut(undefined);
    await settled();
    expect(browser.commandBar.tooltip).toBe("Command bar");
  });
});

describe("what the command bar asks before it searches", () => {
  it("answers whether it is on, the active Space's name and the default engine's name", async () => {
    const { adapter, core } = await started();
    await core.spaces.create({ name: "Home", color: "green" });

    await expect(adapter.send({ type: "commandBarState" })).resolves.toEqual({
      on: true,
      space: core.spaces.active()!.name,
      engine: "DuckDuckGo",
    });
  });

  it("answers that it is off while the flag is off", async () => {
    const { adapter } = await started({ experimental: false });

    await expect(adapter.send({ type: "commandBarState" })).resolves.toMatchObject({ on: false });
  });
});

describe("the address the command bar opens with (ARC-124)", () => {
  /** The core with the tab the user is looking at on the address. */
  async function lookingAt(url: string) {
    const { adapter, core, browser } = await started();
    const tab = browser.tabList.add(url, core.spaces.active()!.containerId, "Page", 1, true);
    browser.tabList.current = tab.id;
    return adapter;
  }

  it("is the full address of the page the user is looking at", async () => {
    const adapter = await lookingAt("https://example.org/club/news?page=2#top");

    await expect(adapter.send({ type: "commandBarState" })).resolves.toMatchObject({
      address: "https://example.org/club/news?page=2#top",
    });
  });

  it.each(["about:blank", "about:preferences", "moz-extension://4f1c/newtab.html"])(
    "is none on %s, which has no address to show",
    async (url) => {
      const adapter = await lookingAt(url);

      const state = (await adapter.send({ type: "commandBarState" })) as { address?: string };

      expect(state.address).toBeUndefined();
    },
  );

  it("is none while no browser window has a tab the user is looking at", async () => {
    const { adapter } = await started();

    const state = (await adapter.send({ type: "commandBarState" })) as { address?: string };

    expect(state.address).toBeUndefined();
  });
});
