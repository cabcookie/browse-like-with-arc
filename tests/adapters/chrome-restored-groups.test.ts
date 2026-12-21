import { beforeEach, describe, expect, it, vi } from "vitest";

// A Space's tab groups after a Chrome restart (ARC-143, docs/design/chrome.md
// "Chrome restart"): Chrome brings the groups back with their titles and
// colours but new ids, and storage.session, which named each group's Space,
// is empty. The adapter matches each group to the Space whose name is the
// group's title, and by colour where two Spaces share a name. `browser` mocks
// Chrome's tabGroups and storage.
const browser = vi.hoisted(() => ({
  tabs: { create: vi.fn(), group: vi.fn() },
  tabGroups: {
    onRemoved: { addListener: vi.fn() },
    onCreated: { addListener: vi.fn() },
    update: vi.fn(),
    query: vi.fn(),
  },
  storage: {
    local: { get: vi.fn(), set: vi.fn() },
    session: { get: vi.fn(), set: vi.fn() },
  },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { SpaceGroups } = await import("../../src/adapters/chrome/space-groups");

type Group = { id: number; windowId: number; title: string; color: string; collapsed: boolean };

/** What storage.local and storage.session hold. */
let local: Record<string, unknown>;
let session: Record<string, unknown>;

const looks = {
  "space:work": { name: "Work", color: "blue" },
  "space:red-home": { name: "Home", color: "red" },
  "space:green-home": { name: "Home", color: "green" },
};

const group = (id: number, title: string, color: string, windowId = 1): Group => ({ id, windowId, title, color, collapsed: false });

beforeEach(() => {
  vi.resetAllMocks();
  local = { chromeSpaces: looks };
  session = {};
  browser.storage.local.get.mockImplementation(async (key: string) => (key in local ? { [key]: local[key] } : {}));
  browser.storage.local.set.mockImplementation(async (items: Record<string, unknown>) => Object.assign(local, items));
  browser.storage.session.get.mockImplementation(async (key: string) => (key in session ? { [key]: session[key] } : {}));
  browser.storage.session.set.mockImplementation(async (items: Record<string, unknown>) => Object.assign(session, items));
  browser.tabGroups.query.mockResolvedValue([]);
  browser.tabGroups.update.mockResolvedValue({});
});

/** Chrome's tabGroups.onCreated, as the adapter registered for it. */
const groupCreated = (created: Group) => {
  const listener = browser.tabGroups.onCreated.addListener.mock.calls[0]?.[0] as (group: Group) => void;
  listener(created);
};

describe("a Space's tab group after a Chrome restart (ARC-143)", () => {
  it("is found again by its title", async () => {
    browser.tabGroups.query.mockResolvedValue([group(11, "Work", "blue")]);
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: 11 })).toBe("space:work");
  });

  it("is found by its colour too where two Spaces share a name", async () => {
    browser.tabGroups.query.mockResolvedValue([group(12, "Home", "green"), group(13, "Home", "red", 2)]);
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: 12 })).toBe("space:green-home");
    expect(await spaces.containerOf({ id: 2, groupId: 13 })).toBe("space:red-home");
  });

  it("is found by its title alone where its colour changed", async () => {
    browser.tabGroups.query.mockResolvedValue([group(14, "Work", "purple")]);
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: 14 })).toBe("space:work");
  });

  it("takes its Space's colour again where Chrome brought it back with another (ARC-160)", async () => {
    browser.tabGroups.query.mockResolvedValue([group(14, "Work", "purple")]);
    const spaces = new SpaceGroups();

    await spaces.containerOf({ id: 1, groupId: 14 });

    expect(browser.tabGroups.update.mock.calls).toEqual([[14, { color: "blue" }]]);
  });

  it("is left as it is where Chrome brought it back with its Space's colour", async () => {
    browser.tabGroups.query.mockResolvedValue([group(11, "Work", "blue")]);
    const spaces = new SpaceGroups();

    await spaces.containerOf({ id: 1, groupId: 11 });

    expect(browser.tabGroups.update).not.toHaveBeenCalled();
  });

  it("is found in each window, one group per Space and window", async () => {
    browser.tabGroups.query.mockResolvedValue([group(15, "Work", "blue", 1), group(16, "Work", "blue", 2), group(17, "Work", "blue", 2)]);
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: 15 })).toBe("space:work");
    expect(await spaces.containerOf({ id: 2, groupId: 16 })).toBe("space:work");
    expect(await spaces.containerOf({ id: 3, groupId: 17 })).toBe("chrome-group:17");
  });

  it("is the user's own when no Space has its title", async () => {
    browser.tabGroups.query.mockResolvedValue([group(18, "Shopping", "blue")]);
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: 18 })).toBe("chrome-group:18");
  });

  it("is rejoined by the Space's next tab in that window, not made again", async () => {
    browser.tabGroups.query.mockResolvedValue([group(19, "Work", "blue")]);
    browser.tabs.create.mockResolvedValue({ id: 5, windowId: 1, groupId: -1 });
    browser.tabs.group.mockResolvedValue(19);
    const spaces = new SpaceGroups();

    await spaces.open({ active: true }, "space:work");

    expect(browser.tabs.group).toHaveBeenCalledWith({ groupId: 19, tabIds: [5] });
  });

  it("is found once per browser session: a restart of the service worker keeps what storage.session says", async () => {
    session = { chromeSpaceGroups: {}, chromeGroupsMatched: true };
    browser.tabGroups.query.mockResolvedValue([group(20, "Work", "blue")]);
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: 20 })).toBe("chrome-group:20");
  });

  it("is found when Chrome brings it back after the adapter started, titled, as from a restored session", async () => {
    const spaces = new SpaceGroups();
    expect(await spaces.containerOf({ id: 1, groupId: 21 })).toBe("chrome-group:21");

    groupCreated(group(21, "Work", "blue"));
    await spaces.settled();

    expect(await spaces.containerOf({ id: 1, groupId: 21 })).toBe("space:work");
  });

  it("is not taken for a group the user makes, which Chrome creates without a title", async () => {
    const spaces = new SpaceGroups();
    await spaces.settled();

    groupCreated(group(22, "", "grey"));
    await spaces.settled();

    expect(await spaces.containerOf({ id: 1, groupId: 22 })).toBe("chrome-group:22");
  });
});
