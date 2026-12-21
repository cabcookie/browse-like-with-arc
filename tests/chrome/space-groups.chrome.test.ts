import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// Spaces as tab groups in Chrome (ARC-141, docs/design/chrome.md "Spaces as
// tab groups"): a Space's open tabs live in one tab group per window, named
// and coloured as the Space. A switch expands the arriving Space's group,
// activates its tab last used and collapses every other Space's group, in
// every window. A Space with no open tab has no group; switching to it opens
// a new tab in it.
let chrome: Chrome;

interface Space {
  id: string;
  containerId: string;
  folderId: string;
}

interface Group {
  id: number;
  title: string;
  color: string;
  collapsed: boolean;
  windowId: number;
}

interface ChromeTab {
  id: number;
  groupId: number;
  active: boolean;
  windowId: number;
}

beforeAll(async () => {
  chrome = await startChrome();
});

afterAll(() => chrome?.close());

const createSpace = (name: string, color: string) => chrome.sendToCore<Space>({ type: "createSpace", name, color });
const switchTo = (space: Space) => chrome.sendToCore({ type: "switchSpace", spaceId: space.id });
const groups = () => chrome.evaluateInWorker<Group[]>("chrome.tabGroups.query({})");
const groupNamed = async (title: string) => (await groups()).filter((group) => group.title === title);
const tabs = () => chrome.evaluateInWorker<ChromeTab[]>("chrome.tabs.query({})");
const activeTab = async () =>
  (await chrome.evaluateInWorker<ChromeTab[]>("chrome.tabs.query({ active: true, lastFocusedWindow: true })"))[0];

/**
 * Opens a tab in the Space's group in the group's window, as the user would by
 * dragging it there. Adoption is off meanwhile, so the new tab does not join
 * the active Space's group first (ARC-142).
 */
const openInGroup = async (group: Group, active: boolean) => {
  await chrome.sendToCore({ type: "setAdoption", on: false });
  const id = await chrome.evaluateInWorker<number>(`(async () => {
    const tab = await chrome.tabs.create({ url: "about:blank#${group.title}", windowId: ${group.windowId}, active: ${active} });
    await chrome.tabs.group({ groupId: ${group.id}, tabIds: [tab.id] });
    return tab.id;
  })()`);
  await chrome.sendToCore({ type: "setAdoption", on: true });
  return id;
};

/** Resolves once the condition holds, checking every 20 ms for up to 5 s. */
const until = async (condition: () => Promise<boolean>) => {
  for (let tries = 0; tries < 250; tries++) {
    if (await condition()) return;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error("The condition never held");
};

let work: Space;
let home: Space;

it("opens a tab in a new group, named and coloured as the Space, when the user switches to a Space with no open tab", async () => {
  work = await createSpace("Work", "blue");
  expect(await groupNamed("Work")).toEqual([]);

  await switchTo(work);

  const [group, ...more] = await groupNamed("Work");
  expect(more).toEqual([]);
  expect(group).toMatchObject({ title: "Work", color: "blue", collapsed: false });
  expect(await activeTab()).toMatchObject({ groupId: group?.id });
});

it("gives a group Chrome's colour for the Space's colour: cyan for turquoise, grey for toolbar", async () => {
  home = await createSpace("Home", "turquoise");
  await switchTo(home);
  expect(await groupNamed("Home")).toMatchObject([{ color: "cyan", collapsed: false }]);

  const misc = await createSpace("Misc", "toolbar");
  await switchTo(misc);
  expect(await groupNamed("Misc")).toMatchObject([{ color: "grey" }]);
});

it("expands the arriving Space's group, activates its tab last used and collapses every other Space's group", async () => {
  const [homeGroup] = await groupNamed("Home");
  if (!homeGroup) throw new Error("Home has no group");
  const lastUsed = await openInGroup(homeGroup, false);
  await switchTo(work);
  // Activating a tab of another Space switches to it (ARC-107); the test waits
  // for that switch before it switches back.
  await chrome.evaluateInWorker(`chrome.tabs.update(${lastUsed}, { active: true })`);
  await until(async () => (await groupNamed("Work"))[0]?.collapsed === true);
  await switchTo(work);

  const byTitle = Object.fromEntries((await groups()).map((group) => [group.title, group]));
  expect(byTitle.Work?.collapsed).toBe(false);
  expect(byTitle.Home?.collapsed).toBe(true);
  expect(byTitle.Misc?.collapsed).toBe(true);
  expect((await activeTab())?.groupId).toBe(byTitle.Work?.id);

  await switchTo(home);
  expect((await activeTab())?.id).toBe(lastUsed);
  const after = Object.fromEntries((await groups()).map((group) => [group.title, group.collapsed]));
  expect(after).toMatchObject({ Home: false, Work: true, Misc: true });
});

it("collapses the leaving Space's group in every window", async () => {
  const second = await chrome.evaluateInWorker<number>(
    `chrome.windows.create({ url: "about:blank#second", focused: true }).then((window) => window.id)`,
  );
  const travel = await createSpace("Travel", "green");
  await switchTo(travel);
  const [travelGroup] = await groupNamed("Travel");
  expect(travelGroup?.windowId).toBe(second);

  await switchTo(work);

  expect((await groupNamed("Travel"))[0]?.collapsed).toBe(true);
  expect((await groupNamed("Work"))[0]?.collapsed).toBe(false);
});

it("keeps one group per Space and window, and no group for tabs outside every Space", async () => {
  const counts = new Map<string, number>();
  for (const group of await groups()) {
    const key = `${group.title} ${group.windowId}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  expect([...counts.values()].every((count) => count === 1)).toBe(true);
  // The harness's own page, and the windows' first tabs, stay outside every group.
  expect((await tabs()).some((tab) => tab.groupId === -1)).toBe(true);
});

it("renames and recolours the Space's group when the user edits the Space", async () => {
  await chrome.sendToCore({ type: "editSpace", spaceId: work.id, name: "Job", color: "red" });
  expect(await groupNamed("Work")).toEqual([]);
  expect(await groupNamed("Job")).toMatchObject([{ color: "red" }]);
});

it("switches Space in under 100 ms with 500 entries (principle 5)", async () => {
  await chrome.evaluateInWorker(`(async () => {
    for (let i = 0; i < 500; i++) {
      await chrome.bookmarks.create({ parentId: ${JSON.stringify(work.folderId)}, title: "Entry " + i, url: "https://example.com/" + i });
    }
  })()`);
  const times: number[] = [];
  for (let round = 0; round < 6; round++) {
    const space = round % 2 === 0 ? home : work;
    const start = performance.now();
    await switchTo(space);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  expect(times[Math.floor(times.length / 2)]).toBeLessThan(100);
});
