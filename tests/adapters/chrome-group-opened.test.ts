import { beforeEach, describe, expect, it, vi } from "vitest";

// A Space's group the user opens in Chrome's tab strip (ARC-150, ARC-162):
// a click on a collapsed chip opens its group, and the adapter reports it, so
// the core switches to that Space. A group Chrome opens itself, as the groups
// it restores at a restart, was never seen collapsed, and is no click.
// `browser` mocks Chrome's tabGroups and storage; Chrome's groups are kept in
// `current` and their reports go to the adapter's onUpdated listener.
const browser = vi.hoisted(() => ({
  tabGroups: {
    onCreated: { addListener: vi.fn() },
    onRemoved: { addListener: vi.fn() },
    onUpdated: { addListener: vi.fn() },
    get: vi.fn(),
    query: vi.fn(),
    update: vi.fn(),
  },
  storage: {
    local: { get: vi.fn(), set: vi.fn() },
    session: { get: vi.fn(), set: vi.fn() },
  },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { SpaceGroups } = await import("../../src/adapters/chrome/space-groups");

type Group = { id: number; windowId: number; title: string; color: string; collapsed: boolean };

let local: Record<string, unknown>;
let session: Record<string, unknown>;
/** Chrome's groups as they are now, by id. */
let current: Map<number, Group>;

beforeEach(() => {
  vi.resetAllMocks();
  local = { chromeSpaces: { "space:work": { name: "Work", color: "blue" } } };
  session = { chromeSpaceGroups: { "11": { spaceId: "space:work", windowId: 1 } }, chromeGroupsMatched: true };
  current = new Map();
  browser.storage.local.get.mockImplementation(async (key: string) => (key in local ? { [key]: local[key] } : {}));
  browser.storage.local.set.mockImplementation(async (items: Record<string, unknown>) => Object.assign(local, items));
  browser.storage.session.get.mockImplementation(async (key: string) => (key in session ? { [key]: session[key] } : {}));
  browser.storage.session.set.mockImplementation(async (items: Record<string, unknown>) => Object.assign(session, items));
  browser.tabGroups.get.mockImplementation(async (id: number) => current.get(id));
  browser.tabGroups.query.mockResolvedValue([]);
});

const settle = () => new Promise((done) => setTimeout(done, 5));

/** Chrome's group 11 of the Space Work takes the collapsed state, and reports it. */
const report = async (collapsed: boolean) => {
  const group = { id: 11, windowId: 1, title: "Work", color: "blue", collapsed };
  current.set(11, group);
  for (const [listener] of browser.tabGroups.onUpdated.addListener.mock.calls) (listener as (g: Group) => void)(group);
  await settle();
};

/** The Spaces the adapter reported opened, oldest first. */
const listen = () => {
  const opened: string[] = [];
  new SpaceGroups().onOpened((spaceId) => opened.push(spaceId));
  return opened;
};

describe("a Space's group opened in the tab strip", () => {
  it("is reported once it was collapsed and is open now, as after a click on its chip", async () => {
    const opened = listen();

    await report(true);
    await report(false);

    expect(opened).toEqual(["space:work"]);
  });

  it("is reported after the service worker stopped in between", async () => {
    listen();
    await report(true);
    vi.mocked(browser.tabGroups.onUpdated.addListener).mockClear();
    const opened = listen();

    await report(false);

    expect(opened).toEqual(["space:work"]);
  });

  it("is not reported when it was never seen collapsed, as a group Chrome restores open", async () => {
    const opened = listen();

    await report(false);
    await report(false);

    expect(opened).toEqual([]);
  });

  it("is not reported when it collapses", async () => {
    const opened = listen();

    await report(false);
    await report(true);

    expect(opened).toEqual([]);
  });
});
