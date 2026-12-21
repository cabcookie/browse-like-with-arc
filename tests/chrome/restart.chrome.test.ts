import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// A Chrome restart (ARC-143, docs/design/chrome.md "Chrome restart"): with
// "Continue where you left off", Chrome reopens the tabs and their groups,
// with new ids. The extension finds each Space's group again by its title, and
// by its colour where two Spaces share a name, and each pinned entry's bound
// tab by its URL within the Space's group (ARC-32).
let chrome: Chrome;

interface Space {
  id: string;
}

interface Group {
  id: number;
  title: string;
  color: string;
  windowId: number;
}

interface ChromeTab {
  id: number;
  groupId: number;
  url: string;
}

interface Entry {
  kind: string;
  url: string;
  open: boolean;
  tabId?: number;
}

const groups = () => chrome.evaluateInWorker<Group[]>("chrome.tabGroups.query({})");
const tabs = () => chrome.evaluateInWorker<ChromeTab[]>("chrome.tabs.query({})");
const activeTab = async () =>
  (await chrome.evaluateInWorker<ChromeTab[]>("chrome.tabs.query({ active: true, lastFocusedWindow: true })"))[0];
const switchTo = (space: Space) => chrome.sendToCore({ type: "switchSpace", spaceId: space.id });
/** The active Space's pinned entries at the top of its folder. */
const pinned = async () => (await chrome.sendToCore<{ children: Entry[] } | null>({ type: "pinnedTree" }))?.children ?? [];
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Resolves once the condition holds, checking every 50 ms for up to 10 s. */
const until = async (condition: () => Promise<boolean>) => {
  for (let tries = 0; tries < 200; tries++) {
    if (await condition()) return;
    await sleep(50);
  }
  throw new Error("The condition did not hold within 10 s");
};

let work: Space;
let redHome: Space;
let greenHome: Space;
/** Each Space's group before the restart, by Space id. */
const before = new Map<string, Group>();

beforeAll(async () => {
  chrome = await startChrome({ continueWhereLeftOff: true });
  work = await chrome.sendToCore<Space>({ type: "createSpace", name: "Work", color: "purple" });
  redHome = await chrome.sendToCore<Space>({ type: "createSpace", name: "Home", color: "red" });
  greenHome = await chrome.sendToCore<Space>({ type: "createSpace", name: "Home", color: "green" });
  for (const space of [redHome, greenHome, work]) {
    await switchTo(space);
    const tab = await activeTab();
    before.set(space.id, (await groups()).find((group) => group.id === tab?.groupId)!);
  }
  // A page in Work, pinned: its entry is bound to the tab.
  const workTab = (await activeTab())!;
  await chrome.evaluateInWorker(`chrome.tabs.update(${workTab.id}, { url: "about:blank#bound" })`);
  await until(async () => (await tabs()).some((tab) => tab.url === "about:blank#bound"));
  await chrome.sendToCore({ type: "pinTab", tabId: workTab.id });
  await until(async () => (await pinned()).some((entry) => entry.url === "about:blank#bound" && entry.open));

  await chrome.restart();
  // Chrome reopens the last session's tabs; the test waits for the bound page.
  await until(async () => (await tabs()).some((tab) => tab.url === "about:blank#bound"));
}, 90_000);

afterAll(() => chrome?.close());

it("reopens every Space's group with its title and colour (verify in the build)", async () => {
  const after = await groups();
  for (const group of before.values()) {
    expect(after).toContainEqual(expect.objectContaining({ title: group.title, color: group.color }));
  }
});

it("finds each Space's group again, by its colour where two Spaces share a name, and makes no second one", async () => {
  const count = (await groups()).length;
  for (const space of [redHome, greenHome, work]) {
    await switchTo(space);
    const active = await activeTab();
    const group = (await groups()).find((g) => g.id === active?.groupId);
    expect(group).toMatchObject({ title: before.get(space.id)?.title, color: before.get(space.id)?.color });
  }
  expect((await groups()).length).toBe(count);
});

it("finds the pinned entry's bound tab again by its URL within the Space's group", async () => {
  await switchTo(work);
  const bound = (await tabs()).find((tab) => tab.url === "about:blank#bound")!;

  await until(async () => (await pinned()).some((entry) => entry.url === "about:blank#bound" && entry.open));
  expect((await pinned()).find((entry) => entry.url === "about:blank#bound")).toMatchObject({ open: true, tabId: bound.id });
  expect((await activeTab())?.id).toBe(bound.id);
});
