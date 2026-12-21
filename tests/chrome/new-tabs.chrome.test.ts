import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// New tabs in Chrome (ARC-142, docs/design/chrome.md "New tabs" and "Tabs the
// extension leaves alone"): a tab opened outside every group moves into the
// active Space's group in its window, without a reload; the adoption setting
// turns it off. Natively pinned tabs and groups the user made stay alone, and
// a link opened from a Space's tab is left where Chrome puts it.
let chrome: Chrome;

interface Space {
  id: string;
  containerId: string;
}

interface Group {
  id: number;
  title: string;
  windowId: number;
}

interface ChromeTab {
  id: number;
  groupId: number;
  windowId: number;
  pinned: boolean;
  url: string;
  active: boolean;
  openerTabId?: number;
}

let work: Space;

beforeAll(async () => {
  chrome = await startChrome();
  work = await chrome.sendToCore<Space>({ type: "createSpace", name: "Work", color: "blue" });
  await chrome.sendToCore({ type: "switchSpace", spaceId: work.id });
});

afterAll(() => chrome?.close());

const groups = () => chrome.evaluateInWorker<Group[]>("chrome.tabGroups.query({})");
const tab = (id: number) => chrome.evaluateInWorker<ChromeTab>(`chrome.tabs.get(${id})`);
const tabs = () => chrome.evaluateInWorker<ChromeTab[]>("chrome.tabs.query({})");
const listed = async () => (await chrome.sendToCore<{ id: number }[]>({ type: "temporaryTabs" })).map((t) => t.id);
const setAdoption = (on: boolean) => chrome.sendToCore({ type: "setAdoption", on });
const workGroup = async (windowId: number) => (await groups()).find((g) => g.title === "Work" && g.windowId === windowId);
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Resolves once the condition holds, checking every 20 ms for up to 5 s. */
const until = async (condition: () => Promise<boolean>) => {
  for (let tries = 0; tries < 250; tries++) {
    if (await condition()) return;
    await sleep(20);
  }
  throw new Error("The condition did not hold within 5 s");
};

/** Opens a tab as the user would, outside every group, and returns it with its page. */
const openAsUser = async () => {
  const before = new Set((await tabs()).map((t) => t.id));
  const page = await chrome.context.newPage();
  let opened: ChromeTab | undefined;
  await until(async () => {
    opened = (await tabs()).find((t) => !before.has(t.id));
    return opened !== undefined;
  });
  return { page, id: opened!.id };
};

it("moves a tab opened outside every group into the active Space's group, without reloading it", async () => {
  const { page, id } = await openAsUser();
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));

  await until(async () => (await tab(id)).groupId !== -1);

  const moved = await tab(id);
  expect(moved.groupId).toBe((await workGroup(moved.windowId))?.id);
  expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
  await until(async () => (await listed()).includes(id));
});

it("makes the Space's group in a window that has none", async () => {
  const window = await chrome.evaluateInWorker<{ id: number; tabs: ChromeTab[] }>(
    'chrome.windows.create({ url: "about:blank#second-window" })',
  );
  const id = window.tabs[0]!.id;

  await until(async () => (await tab(id)).groupId !== -1);

  expect((await tab(id)).groupId).toBe((await workGroup(window.id))?.id);
});

it("leaves a link opened from a Space's tab in the group Chrome puts it in, its opener's", async () => {
  const { page, id } = await openAsUser();
  await until(async () => (await tab(id)).groupId !== -1);
  const groupId = (await tab(id)).groupId;
  await page.setContent('<a href="about:blank#from-a-link" target="_blank">link</a>');
  // With adoption off, only Chrome moves the new tab: this checks Chrome's own behaviour.
  await setAdoption(false);

  const [opened] = await Promise.all([chrome.context.waitForEvent("page"), page.click("a")]);
  await opened.waitForURL(/#from-a-link$/);
  const link = (await tabs()).find((t) => t.url.endsWith("#from-a-link"))!;

  expect(link.openerTabId).toBe(id);
  expect(link.groupId).toBe(groupId);
  await setAdoption(true);
});

it("leaves a new tab outside every group, and unlisted, when adoption is off", async () => {
  await setAdoption(false);
  const { id } = await openAsUser();
  await sleep(500);

  expect((await tab(id)).groupId).toBe(-1);
  expect(await listed()).not.toContain(id);
  await setAdoption(true);
});

it("leaves a natively pinned tab pinned and outside every group", async () => {
  const id = await chrome.evaluateInWorker<number>(
    'chrome.tabs.create({ url: "about:blank#pinned", pinned: true }).then((t) => t.id)',
  );
  await sleep(500);

  expect(await tab(id)).toEqual(expect.objectContaining({ pinned: true, groupId: -1 }));
  expect(await listed()).not.toContain(id);
});

it("would unpin a natively pinned tab that it grouped, which is why it never groups one (verify in the build)", async () => {
  await setAdoption(false);
  const id = await chrome.evaluateInWorker<number>(
    'chrome.tabs.create({ url: "about:blank#pinned-and-grouped", pinned: true }).then((t) => t.id)',
  );
  await chrome.evaluateInWorker(`chrome.tabs.group({ tabIds: [${id}] })`);

  const grouped = await tab(id);
  expect(grouped.pinned).toBe(false);
  expect(grouped.groupId).not.toBe(-1);
  await setAdoption(true);
});

it("leaves a tab in a group the user made where it is", async () => {
  const { id } = await openAsUser();
  await until(async () => (await tab(id)).groupId !== -1);
  const userGroup = await chrome.evaluateInWorker<number>(`chrome.tabs.group({ tabIds: [${id}] })`);
  await sleep(500);

  expect((await tab(id)).groupId).toBe(userGroup);
  expect(await listed()).not.toContain(id);
});
