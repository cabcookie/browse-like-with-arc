import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BrowserAdapter } from "../../src/core/adapter";

// The Chrome adapter (ARC-138, ARC-141): the shared parts, Spaces as tab
// groups, the side panel, Copy URL, the command bar and the keys. The
// `browser` object is a mock that behaves as Chrome 158 does (docs/spikes/chrome.md, §6): tabs.onUpdated
// takes no filter, and Chrome has no tabs.hide, no tabs.show, no
// contextualIdentities and no commands.onChanged, but tab groups.
const withoutFilter = () =>
  vi.fn((_listener: unknown, filter?: unknown) => {
    if (filter !== undefined) throw new TypeError("This event does not support filters");
  });

const browser = vi.hoisted(() => ({
  tabs: { onUpdated: { addListener: vi.fn() }, query: vi.fn() },
  tabGroups: { onCreated: { addListener: vi.fn() }, onRemoved: { addListener: vi.fn() }, query: vi.fn(), update: vi.fn() },
  bookmarks: { getChildren: vi.fn(), create: vi.fn() },
  commands: { onCommand: { addListener: vi.fn() }, getAll: vi.fn() },
  runtime: { onMessage: { addListener: vi.fn() }, getURL: vi.fn() },
  sidePanel: { setPanelBehavior: vi.fn(), onOpened: { addListener: vi.fn() }, onClosed: { addListener: vi.fn() } },
  storage: {
    local: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
    session: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
  },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { ChromeAdapter } = await import("../../src/adapters/chrome/adapter");

/** The Chrome adapter as the core sees it, through the adapter interface. */
const chromeAdapter = (): BrowserAdapter => new ChromeAdapter();

beforeEach(() => {
  vi.resetAllMocks();
  browser.tabs.onUpdated.addListener = withoutFilter();
  browser.storage.local.get.mockResolvedValue({});
  browser.storage.session.get.mockResolvedValue({});
  browser.tabGroups.query.mockResolvedValue([]);
  browser.sidePanel.setPanelBehavior.mockResolvedValue(undefined);
});

/** Lets the adapter finish the work a listener started: it reads which group is whose first. */
const settle = () => new Promise((done) => setTimeout(done, 0));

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
  it("reports a tab's new URL or title for drift, and no other change", async () => {
    const heard = vi.fn();
    chromeAdapter().tabs.onUpdated(heard);

    onUpdatedListener()(7, { status: "loading" }, chromeTab);
    onUpdatedListener()(7, { favIconUrl: "https://example.com/icon.png" }, chromeTab);
    onUpdatedListener()(7, { url: "https://example.com/" }, chromeTab);
    onUpdatedListener()(7, { title: "Example" }, chromeTab);
    await settle();

    expect(heard).toHaveBeenCalledTimes(2);
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ id: 7, url: "https://example.com/" }));
  });

  it("reports a listed tab's new URL, title or favicon, and no other change", async () => {
    const heard = vi.fn();
    chromeAdapter().tabList.onUpdated(heard);

    onUpdatedListener()(7, { status: "loading" }, chromeTab);
    onUpdatedListener()(7, { audible: true }, chromeTab);
    onUpdatedListener()(7, { url: "https://example.com/" }, chromeTab);
    onUpdatedListener()(7, { title: "Example" }, chromeTab);
    onUpdatedListener()(7, { favIconUrl: "https://example.com/icon.png" }, chromeTab);
    await settle();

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

  it("reports a visited page once it finished loading, and a favicon the tab shows later", async () => {
    const { visits } = chromeAdapter();
    const visited = vi.fn();
    const favicon = vi.fn();
    visits.onVisited(visited);
    visits.onFavicon(favicon);
    const [onVisit, onFavicon] = browser.tabs.onUpdated.addListener.mock.calls.map(([listener]) => listener as Listener);

    // Chrome's _favicon gives the page's icon, and its globe for a page it has none for (ARC-146).
    browser.runtime.getURL.mockImplementation((path: string) => `chrome-extension://id${path}`);
    vi.stubGlobal("fetch", async (address: string) =>
      new Response(address.includes("no-icon.invalid") ? "globe" : "icon", { headers: { "Content-Type": "image/png" } }),
    );

    onVisit!(7, { status: "complete" }, chromeTab);
    onFavicon!(7, { favIconUrl: "https://example.com/icon.png" }, chromeTab);
    await new Promise((done) => setTimeout(done, 20));
    vi.unstubAllGlobals();

    expect(visited).toHaveBeenCalledWith(expect.objectContaining({ tabId: 7, url: "https://example.com/", containerId: undefined }));
    expect(favicon).toHaveBeenCalledWith(expect.objectContaining({ tabId: 7, favIconUrl: `data:image/png;base64,${btoa("icon")}` }));
  });
});

describe("the Chrome adapter's Spaces, which have no container (ARC-141)", () => {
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

  it("hides a Space's tabs by collapsing its group, and shows them by expanding it, since Chrome has no tabs.hide and tabs.show", async () => {
    browser.storage.session.get.mockResolvedValue({ chromeSpaceGroups: { "40": { spaceId: "space:a", windowId: 2 } } });
    browser.tabs.query.mockResolvedValue([
      { ...chromeTab, id: 7, groupId: 40 },
      { ...chromeTab, id: 8, groupId: -1 },
    ]);
    browser.tabGroups.update.mockResolvedValue({});
    const { tabVisibility } = chromeAdapter();

    await tabVisibility.hide([7, 8]);
    await tabVisibility.show([7]);

    expect(browser.tabGroups.update.mock.calls).toEqual([
      [40, { collapsed: true }],
      [40, { collapsed: false }],
    ]);
  });
});

describe("the Chrome adapter's keys (ARC-140, ARC-147)", () => {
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
