import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BrowserAdapter } from "../../src/core/adapter";

// The Chrome adapter (ARC-138): the Firefox adapter with the parts the core
// calls at its start replaced, so the core starts in Chrome. The `browser`
// object is a mock that behaves as Chrome 158 does (docs/spikes/chrome.md,
// §6): tabs.onUpdated takes no filter, and Chrome has no tabs.hide, no
// tabs.show, no contextualIdentities and no commands.onChanged.
const withoutFilter = () =>
  vi.fn((_listener: unknown, filter?: unknown) => {
    if (filter !== undefined) throw new TypeError("This event does not support filters");
  });

const browser = vi.hoisted(() => ({
  tabs: { onUpdated: { addListener: vi.fn() }, query: vi.fn() },
  bookmarks: { getChildren: vi.fn(), create: vi.fn() },
  commands: { onCommand: { addListener: vi.fn() }, getAll: vi.fn() },
  runtime: { onMessage: { addListener: vi.fn() } },
  storage: { local: { get: vi.fn(), set: vi.fn(), remove: vi.fn() }, session: {} },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { ChromeAdapter } = await import("../../src/adapters/chrome/adapter");

/** The Chrome adapter as the core sees it, through the adapter interface. */
const chromeAdapter = (): BrowserAdapter => new ChromeAdapter();

beforeEach(() => {
  vi.resetAllMocks();
  browser.tabs.onUpdated.addListener = withoutFilter();
});

type Listener = (...args: unknown[]) => void;

/** The listener the adapter gave Chrome's tabs.onUpdated. */
const onUpdatedListener = (): Listener => browser.tabs.onUpdated.addListener.mock.calls[0]![0] as Listener;

const chromeTab = {
  id: 7,
  windowId: 2,
  url: "https://example.com/",
  title: "Example",
  incognito: false,
  status: "complete",
};

describe("the Chrome adapter's tab updates, filtered in the listener since Chrome's tabs.onUpdated takes no filter", () => {
  it("reports a tab's new URL or title for drift, and no other change", () => {
    const heard = vi.fn();
    chromeAdapter().tabs.onUpdated(heard);

    onUpdatedListener()(7, { status: "loading" }, chromeTab);
    onUpdatedListener()(7, { favIconUrl: "https://example.com/icon.png" }, chromeTab);
    onUpdatedListener()(7, { url: "https://example.com/" }, chromeTab);
    onUpdatedListener()(7, { title: "Example" }, chromeTab);

    expect(heard).toHaveBeenCalledTimes(2);
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ id: 7, url: "https://example.com/" }));
  });

  it("reports a listed tab's new URL, title or favicon, and no other change", () => {
    const heard = vi.fn();
    chromeAdapter().tabList.onUpdated(heard);

    onUpdatedListener()(7, { status: "loading" }, chromeTab);
    onUpdatedListener()(7, { audible: true }, chromeTab);
    onUpdatedListener()(7, { url: "https://example.com/" }, chromeTab);
    onUpdatedListener()(7, { title: "Example" }, chromeTab);
    onUpdatedListener()(7, { favIconUrl: "https://example.com/icon.png" }, chromeTab);

    expect(heard).toHaveBeenCalledTimes(3);
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ id: 7, title: "Example" }));
  });

  it("reports a tab whose page finished loading, and only then", () => {
    const heard = vi.fn();
    chromeAdapter().tabList.onLoaded(heard);

    onUpdatedListener()(7, { status: "loading" }, chromeTab);
    onUpdatedListener()(7, { status: "complete" }, chromeTab);

    expect(heard.mock.calls).toEqual([[7]]);
  });

  it("reports a visited page once it finished loading, and a favicon the tab shows later", () => {
    const { visits } = chromeAdapter();
    const visited = vi.fn();
    const favicon = vi.fn();
    visits.onVisited(visited);
    visits.onFavicon(favicon);
    const [onVisit, onFavicon] = browser.tabs.onUpdated.addListener.mock.calls.map(([listener]) => listener as Listener);

    onVisit!(7, { status: "complete" }, chromeTab);
    onFavicon!(7, { favIconUrl: "https://example.com/icon.png" }, chromeTab);

    expect(visited).toHaveBeenCalledWith(expect.objectContaining({ tabId: 7, url: "https://example.com/", containerId: undefined }));
    expect(favicon).toHaveBeenCalledWith(expect.objectContaining({ tabId: 7, favIconUrl: "https://example.com/icon.png" }));
  });
});

describe("the Chrome adapter's stand-ins until Spaces become tab groups (C3)", () => {
  it("gives a new Space an id of its own, with no container, and knows only the ids it gave", async () => {
    const { containers } = chromeAdapter();

    const id = await containers.create("Work", "blue", "circle");

    expect(id).toMatch(/^space:[0-9a-f-]{36}$/);
    expect(await containers.create("Work", "blue", "circle")).not.toBe(id);
    expect(await containers.exists(id)).toBe(true);
    expect(await containers.exists("firefox-container-1")).toBe(false);
    await expect(containers.update(id, { name: "Home" })).resolves.toBeUndefined();
    await expect(containers.remove(id)).resolves.toBeUndefined();
  });

  it("hides and shows no tab, since Chrome has no tabs.hide and tabs.show", async () => {
    const { tabVisibility } = chromeAdapter();

    await expect(tabVisibility.hide([7])).resolves.toBeUndefined();
    await expect(tabVisibility.show([7])).resolves.toBeUndefined();
  });

  it("hears no key change, since Chrome has no commands.onChanged", () => {
    const { commands, commandBar } = chromeAdapter();

    expect(() => commands.onShortcutChange(() => {})).not.toThrow();
    expect(() => commandBar.onShortcutChange(() => {})).not.toThrow();
  });
});

describe("the Chrome adapter's bookmarks (docs/spikes/chrome.md, §5)", () => {
  it("finds Other bookmarks by its folder type, the copy on this device before the one of the account", async () => {
    browser.bookmarks.getChildren.mockResolvedValue([
      { id: "1", title: "Bookmarks bar", folderType: "bookmarks-bar", syncing: false },
      { id: "5", title: "Other bookmarks", folderType: "other", syncing: true },
      { id: "2", title: "Other bookmarks", folderType: "other", syncing: false },
    ]);

    expect(await chromeAdapter().bookmarks.otherBookmarksId()).toBe("2");
    expect(browser.bookmarks.getChildren).toHaveBeenCalledWith("0");
  });

  it("takes the account's Other bookmarks when there is no copy on this device", async () => {
    browser.bookmarks.getChildren.mockResolvedValue([{ id: "5", title: "Other bookmarks", folderType: "other", syncing: true }]);

    expect(await chromeAdapter().bookmarks.otherBookmarksId()).toBe("5");
  });

  it("creates a folder with no type, which Chrome's bookmarks.create does not take", async () => {
    browser.bookmarks.create.mockResolvedValue({ id: "9", title: "Work" });

    expect(await chromeAdapter().bookmarks.createFolder("2", "Work")).toBe("9");
    expect(browser.bookmarks.create).toHaveBeenCalledWith({ parentId: "2", title: "Work" });
  });
});
