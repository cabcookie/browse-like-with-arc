import { beforeEach, describe, expect, it, vi } from "vitest";
import { SPACE_COLORS } from "../../src/core/adapter";

// Spaces as tab groups in the Chrome adapter (ARC-141): the group a Space
// gets in each window, its name and colour, and the colour table of
// docs/design/chrome.md. `browser` is a mock of Chrome's tabs, tabGroups and
// storage APIs that keeps its groups the way Chrome does.
const browser = vi.hoisted(() => ({
  tabs: { create: vi.fn(), group: vi.fn() },
  tabGroups: { onCreated: { addListener: vi.fn() }, onRemoved: { addListener: vi.fn() }, query: vi.fn(), update: vi.fn() },
  storage: {
    local: { get: vi.fn(), set: vi.fn() },
    session: { get: vi.fn(), set: vi.fn() },
  },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { SpaceGroups, UNGROUPED, LEFT_ALONE } = await import("../../src/adapters/chrome/space-groups");
const { groupColor } = await import("../../src/adapters/chrome/colors");

/** Chrome's groups, by id: the window each is in and the tabs in it. */
let groups: Map<number, { windowId: number; tabs: Set<number> }>;
let nextTab: number;
let nextGroup: number;

beforeEach(() => {
  vi.resetAllMocks();
  groups = new Map();
  nextTab = 100;
  nextGroup = 40;
  browser.storage.local.get.mockResolvedValue({});
  browser.storage.session.get.mockResolvedValue({});
  browser.tabs.create.mockImplementation(async ({ windowId = 1 }: { windowId?: number }) => ({ id: nextTab++, windowId, groupId: -1 }));
  browser.tabs.group.mockImplementation(
    async ({ tabIds, groupId, createProperties }: { tabIds: number[]; groupId?: number; createProperties?: { windowId: number } }) => {
      // Chrome rejects a group id that names no group, such as one it removed.
      if (groupId !== undefined && !groups.has(groupId)) throw new Error(`No group with id: ${groupId}.`);
      const id = groupId ?? nextGroup++;
      const group = groups.get(id) ?? { windowId: createProperties?.windowId ?? 1, tabs: new Set<number>() };
      for (const tabId of tabIds) group.tabs.add(tabId);
      groups.set(id, group);
      // Chrome answers after a moment; two groupings then overlap.
      await new Promise((done) => setTimeout(done, 1));
      return id;
    },
  );
  browser.tabGroups.update.mockResolvedValue({});
  browser.tabGroups.query.mockResolvedValue([]);
});

/** Chrome's tabGroups.onRemoved, as the adapter registered for it. */
const groupRemoved = (groupId: number) => {
  groups.delete(groupId);
  const listener = browser.tabGroups.onRemoved.addListener.mock.calls[0]?.[0] as (group: { id: number }) => void;
  listener({ id: groupId });
};

describe("a Space's tab group in Chrome (ARC-141)", () => {
  it("is made, named and coloured as the Space, when its first tab opens in a window, and not before", async () => {
    const spaces = new SpaceGroups();
    const work = await spaces.create("Work", "turquoise");
    expect(browser.tabs.group).not.toHaveBeenCalled();

    const tab = await spaces.open({ active: true }, work);

    expect(tab.groupId).toBe(40);
    expect(browser.tabGroups.update).toHaveBeenCalledWith(40, { title: "Work", color: "cyan" });
    expect(await spaces.containerOf(tab)).toBe(work);
  });

  it("is one per Space and window, also when two tabs open at once", async () => {
    const spaces = new SpaceGroups();
    const work = await spaces.create("Work", "blue");

    const [first, second] = await Promise.all([spaces.open({ active: false }, work), spaces.open({ active: false }, work)]);
    const other = await spaces.open({ active: false, windowId: 2 }, work);

    expect(first.groupId).toBe(second.groupId);
    expect(other.groupId).not.toBe(first.groupId);
    expect(groups.size).toBe(2);
  });

  it("is made again once Chrome removed it with its last tab", async () => {
    const spaces = new SpaceGroups();
    const work = await spaces.create("Work", "blue");
    const first = await spaces.open({ active: true }, work);

    groupRemoved(first.groupId ?? -1);
    const again = await spaces.open({ active: true }, work);

    expect(again.groupId).not.toBe(first.groupId);
    expect(await spaces.containerOf(again)).toBe(work);
  });

  it("takes the Space's new name and colour when the user edits the Space", async () => {
    const spaces = new SpaceGroups();
    const work = await spaces.create("Work", "blue");
    const tab = await spaces.open({ active: true }, work);
    browser.tabGroups.update.mockClear();

    await spaces.update(work, { name: "Job", color: "toolbar" });

    expect(browser.tabGroups.update).toHaveBeenCalledWith(tab.groupId, { title: "Job", color: "grey" });
  });

  it("names no Space for a tab outside every group or in a group the user made", async () => {
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: -1 })).toBe(UNGROUPED);
    expect(await spaces.containerOf({ id: 2, groupId: 77 })).toBe("chrome-group:77");
  });

  it("is forgotten with its Space", async () => {
    const spaces = new SpaceGroups();
    const work = await spaces.create("Work", "blue");
    const tab = await spaces.open({ active: true }, work);

    await spaces.remove(work);

    expect(await spaces.exists(work)).toBe(false);
    expect(await spaces.containerOf(tab)).toBe(`chrome-group:${tab.groupId}`);
  });
});

describe("a tab opened outside every group in Chrome (ARC-142)", () => {
  it("joins the Space's group in its window, made for it when the window has none", async () => {
    const spaces = new SpaceGroups();
    const work = await spaces.create("Work", "blue");
    const opened = await spaces.open({ active: false }, work);

    await spaces.join({ id: 7, windowId: 1, groupId: -1 }, work);
    await spaces.join({ id: 8, windowId: 2, groupId: -1 }, work);

    expect(groups.get(opened.groupId ?? -1)?.tabs).toEqual(new Set([opened.id, 7]));
    expect(groups.size).toBe(2);
    expect(await spaces.containerOf({ id: 8, groupId: 41 })).toBe(work);
  });

  it("stays in a group it is in by now, and stays pinned", async () => {
    const spaces = new SpaceGroups();
    const work = await spaces.create("Work", "blue");

    await spaces.join({ id: 7, windowId: 1, groupId: 77 }, work);
    await spaces.join({ id: 8, windowId: 1, groupId: -1, pinned: true }, work);

    expect(browser.tabs.group).not.toHaveBeenCalled();
  });

  it("is left alone when it is pinned with Chrome's own pinning, or in an incognito window", async () => {
    const spaces = new SpaceGroups();

    expect(await spaces.containerOf({ id: 1, groupId: -1, pinned: true })).toBe(LEFT_ALONE);
    expect(await spaces.containerOf({ id: 2, groupId: -1, incognito: true })).toBe(LEFT_ALONE);
    expect(LEFT_ALONE).not.toBe(UNGROUPED);
  });
});

describe("the Chrome colour of a Space's colour (docs/design/chrome.md, \"Spaces as tab groups\")", () => {
  it("is the same name, but cyan for turquoise and grey for toolbar", () => {
    expect(Object.fromEntries(SPACE_COLORS.map((color) => [color, groupColor(color)]))).toEqual({
      blue: "blue",
      turquoise: "cyan",
      green: "green",
      yellow: "yellow",
      orange: "orange",
      red: "red",
      pink: "pink",
      purple: "purple",
      toolbar: "grey",
    });
  });
});
