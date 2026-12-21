import { beforeEach, describe, expect, it, vi } from "vitest";
import { SPACE_COLORS } from "../../src/core/adapter";

// Spaces as tab groups in the Chrome adapter (ARC-141): the group a Space
// gets in each window, its name and colour, and the colour table of
// docs/design/chrome.md. `browser` is a mock of Chrome's tabs, tabGroups and
// storage APIs that keeps its groups the way Chrome does.
const browser = vi.hoisted(() => ({
  tabs: { create: vi.fn(), group: vi.fn() },
  tabGroups: { onRemoved: { addListener: vi.fn() }, update: vi.fn() },
  storage: {
    local: { get: vi.fn(), set: vi.fn() },
    session: { get: vi.fn(), set: vi.fn() },
  },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { SpaceGroups, UNGROUPED } = await import("../../src/adapters/chrome/space-groups");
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
