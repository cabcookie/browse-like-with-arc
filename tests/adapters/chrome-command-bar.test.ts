import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CommandBarAdapter } from "../../src/core/command-bar/adapter";

// The command bar and the search in Chrome (ARC-151, docs/design/chrome.md
// choice 5 and "Adapter plan"). The `browser` object is a mock that behaves
// as Chrome 158 does: the toolbar button opens the side panel, so the action
// has no popup until the adapter sets one; commands.onCommand passes the tab
// the key was pressed on; search has query but no get.

const browser = vi.hoisted(() => ({
  action: { openPopup: vi.fn(), setPopup: vi.fn(), setTitle: vi.fn() },
  commands: { onCommand: { addListener: vi.fn() }, getAll: vi.fn() },
  runtime: { onMessage: { addListener: vi.fn() }, getURL: vi.fn() },
  search: { query: vi.fn() },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { ChromeCommandBar } = await import("../../src/adapters/chrome/command-bar");
const { ChromeSearch } = await import("../../src/adapters/chrome/search");
const { ChromeCommands } = await import("../../src/adapters/chrome/stand-ins");

type Listener = (...args: unknown[]) => unknown;
const commandListeners = (): Listener[] => browser.commands.onCommand.addListener.mock.calls.map(([listener]) => listener as Listener);
const press = async (name: string, tab?: object) => {
  for (const listener of commandListeners()) await listener(name, tab);
};

beforeEach(() => {
  vi.resetAllMocks();
  browser.action.openPopup.mockResolvedValue(undefined);
  browser.action.setPopup.mockResolvedValue(undefined);
  browser.search.query.mockResolvedValue(undefined);
});

describe("the command bar's popup in Chrome, whose toolbar button opens the side panel", () => {
  it("sets the popup, opens it, and takes it off the button again, so a click still opens the side panel", async () => {
    const calls: string[] = [];
    browser.action.setPopup.mockImplementation(async ({ popup }: { popup: string }) => void calls.push(`setPopup ${popup}`));
    browser.action.openPopup.mockImplementation(async () => void calls.push("openPopup"));

    await new ChromeCommandBar().openPopup();

    expect(calls).toEqual(["setPopup popup.html", "openPopup", "setPopup "]);
  });

  it("takes the popup off the button when Chrome does not open it", async () => {
    browser.action.openPopup.mockRejectedValue(new Error("Could not find an active browser window."));

    await expect(new ChromeCommandBar().openPopup()).rejects.toThrow();

    expect(browser.action.setPopup.mock.calls.at(-1)).toEqual([{ popup: "" }]);
  });
});

describe("the command bar's key in Chrome, which Chrome fires as a command with its tab", () => {
  it("reports the key with the tab it was pressed on, so the overlay can show over its page", async () => {
    const bar = new ChromeCommandBar();
    const heard: unknown[] = [];
    bar.onCommandKey((tab) => void heard.push(tab));

    await press("open-command-bar", { id: 7, url: "https://example.com/", windowId: 2 });

    expect(heard).toEqual([{ id: 7, url: "https://example.com/" }]);
  });

  it("reports the key without a tab where Chrome gives none, so the popup opens", async () => {
    const bar = new ChromeCommandBar();
    const heard: unknown[] = [];
    bar.onCommandKey((tab) => void heard.push(tab));

    await press("open-command-bar");

    expect(heard).toEqual([undefined]);
  });

  it("does not report the other commands", async () => {
    const bar = new ChromeCommandBar();
    const heard: unknown[] = [];
    bar.onCommandKey((tab) => void heard.push(tab));

    await press("copy-url", { id: 7, url: "https://example.com/" });

    expect(heard).toEqual([]);
  });

  it("is not reported as a command too, so the bar opens once", async () => {
    const heard: string[] = [];
    new ChromeCommands().onCommand((name) => void heard.push(name));

    await press("open-command-bar", { id: 7 });
    await press("switch-space-2", { id: 7 });

    expect(heard).toEqual(["switch-space-2"]);
  });
});

describe("the rest of the command bar in Chrome", () => {
  it("leaves the toolbar button's tooltip to the side panel", async () => {
    const bar: CommandBarAdapter = new ChromeCommandBar();
    await bar.setTooltip("Open the command bar (Ctrl+Shift+L)");

    expect(browser.action.setTitle).not.toHaveBeenCalled();
  });

  it("has no new tab page of the extension's, so Chrome keeps its own", () => {
    expect(new ChromeCommandBar().newTabPage()).toBeUndefined();
  });
});

describe("the search in Chrome", () => {
  it("searches in the tab with Chrome's default engine", async () => {
    await new ChromeSearch().query(7, "arc browser");

    expect(browser.search.query).toHaveBeenCalledWith({ text: "arc browser", tabId: 7 });
  });

  it("names no default engine, since Chrome has no search.get", async () => {
    expect(await new ChromeSearch().defaultEngine()).toBeUndefined();
  });
});
