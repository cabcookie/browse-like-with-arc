import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// The user's moves in Chrome's tab strip (ARC-150, docs/design/chrome.md
// choices 1 to 3). The tab strip is Chrome's own UI, which a test cannot
// click; the tests make the change it makes through the tabGroups and tabs
// API: a collapsed group expanded, a group renamed or recoloured, a tab moved
// into another group.
let chrome: Chrome;
let server: Server;
let page: string;

interface Space {
  id: string;
  name: string;
  color: string;
}

interface Group {
  id: number;
  title: string;
  collapsed: boolean;
}

interface Entry {
  id: string;
  open: boolean;
}

beforeAll(async () => {
  server = createServer((_request, response) => response.end("<title>Pinned</title>"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  page = `http://127.0.0.1:${(server.address() as AddressInfo).port}/pinned`;
  chrome = await startChrome();
});

afterAll(async () => {
  await chrome?.close();
  server?.close();
});

const state = () => chrome.sendToCore<{ activeSpaceId: string; spaces: Space[] }>({ type: "sidebarState" });
const groupNamed = async (title: string) =>
  (await chrome.evaluateInWorker<Group[]>("chrome.tabGroups.query({})")).find((group) => group.title === title);
const updateGroup = (id: number, changes: Record<string, unknown>) =>
  chrome.evaluateInWorker(`chrome.tabGroups.update(${id}, ${JSON.stringify(changes)})`);

/** The Space folder of that name in the "Spaces" root folder. */
const folderNamed = (title: string) =>
  chrome.evaluateInWorker<string | undefined>(`(async () => {
    const root = (await chrome.bookmarks.search({ title: "Spaces" })).find((node) => node.url === undefined);
    const folders = root ? await chrome.bookmarks.getChildren(root.id) : [];
    return folders.find((node) => node.url === undefined && node.title === ${JSON.stringify(title)})?.id;
  })()`);

let personal: Space;
let work: Space;

it("switches to the Space whose collapsed chip the user opens", async () => {
  personal = (await state()).spaces[0]!;
  work = await chrome.sendToCore<Space>({ type: "createSpace", name: "Work", color: "green" });
  await chrome.sendToCore({ type: "switchSpace", spaceId: work.id });
  await expect.poll(async () => (await groupNamed(personal.name))?.collapsed, { timeout: 5000 }).toBe(true);

  await updateGroup((await groupNamed(personal.name))!.id, { collapsed: false });

  await expect.poll(async () => (await state()).activeSpaceId, { timeout: 5000 }).toBe(personal.id);
  await expect.poll(async () => (await groupNamed("Work"))?.collapsed, { timeout: 5000 }).toBe(true);
});

it("renames and recolours the Space, and renames its folder, when the user renames or recolours its group", async () => {
  await updateGroup((await groupNamed(personal.name))!.id, { title: "Home", color: "cyan" });

  await expect
    .poll(async () => (await state()).spaces.find((space) => space.id === personal.id), { timeout: 5000 })
    .toMatchObject({ name: "Home", color: "turquoise" });
  expect(await folderNamed("Home")).toBeDefined();
  expect(await folderNamed(personal.name)).toBeUndefined();
});

it("unbinds a pinned tab the user moves into another Space's group; its entry shows as closed", async () => {
  const entry = await chrome.evaluateInWorker<{ id: string }>(
    `chrome.bookmarks.create({ parentId: ${JSON.stringify(await folderNamed("Home"))}, title: "Pinned", url: ${JSON.stringify(page)} })`,
  );
  await chrome.sendToCore({ type: "openEntry", entryId: entry.id });
  const entryOpen = async () =>
    ((await chrome.sendToCore<{ children: Entry[] } | null>({ type: "pinnedTree" }))?.children ?? []).find(
      (node) => node.id === entry.id,
    )?.open;
  await expect.poll(entryOpen, { timeout: 5000 }).toBe(true);
  const tabId = await chrome.evaluateInWorker<number>(
    `chrome.tabs.query({ url: ${JSON.stringify(page)} }).then((tabs) => tabs[0].id)`,
  );

  // Work keeps the tab its switch opened, so its group is still there.
  const workGroup = (await groupNamed("Work"))!.id;
  await chrome.evaluateInWorker(`chrome.tabs.group({ groupId: ${workGroup}, tabIds: [${tabId}] })`);

  // The moved tab is the selected one, so its new Space comes along (ARC-107); the entry is Home's.
  await expect.poll(async () => (await state()).activeSpaceId, { timeout: 5000 }).not.toBe(personal.id);
  await chrome.sendToCore({ type: "switchSpace", spaceId: personal.id });
  await expect.poll(entryOpen, { timeout: 5000 }).toBe(false);
});
