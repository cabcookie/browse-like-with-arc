import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// "Other bookmarks" and favicons in Chrome (ARC-146, docs/design/chrome.md
// "Adapter plan", spike §5): the "Spaces" root folder is made under the
// folder of type "other", and the side panel shows each tab's and each closed
// pinned entry's favicon as a data: image, which Chrome's `_favicon` gives the
// extension without a request to the web.
let chrome: Chrome;
let server: Server;
let origin: string;

/** A 1 × 1 red PNG. */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

interface Space {
  id: string;
  folderId: string;
}

interface Entry {
  id: string;
  open: boolean;
  favIconUrl?: string;
}

interface BookmarkNode {
  id: string;
  title: string;
  folderType?: string;
  children?: BookmarkNode[];
}

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === "/icon.png") {
      response.setHeader("Content-Type", "image/png");
      response.end(Buffer.from(PNG_BASE64, "base64"));
      return;
    }
    response.setHeader("Content-Type", "text/html");
    response.end(`<!doctype html><title>Icon page</title><link rel="icon" href="/icon.png"><p>Hello</p>`);
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  chrome = await startChrome();
});

afterAll(async () => {
  await chrome?.close();
  server?.close();
});

const entries = async () =>
  ((await chrome.sendToCore<{ pinned: { children: Entry[] } | null }>({ type: "sidebarState" })).pinned?.children ?? []);
const temporaryTabs = () => chrome.sendToCore<{ id: number; url: string; favIconUrl?: string }[]>({ type: "temporaryTabs" });

it('makes the "Spaces" folder under Chrome\'s Other bookmarks, found by its folder type', async () => {
  await chrome.sendToCore({ type: "getState" });
  const [root] = await chrome.evaluateInWorker<BookmarkNode[]>("chrome.bookmarks.getTree()");
  const other = root?.children?.find((folder) => folder.folderType === "other");

  expect(other?.children?.map((child) => child.title)).toContain("Spaces");
});

it("shows an open tab's favicon as a data: image", async () => {
  const page = await chrome.context.newPage();
  await page.goto(`${origin}/temporary`);

  await expect
    .poll(async () => (await temporaryTabs()).find((tab) => tab.url === `${origin}/temporary`)?.favIconUrl, { timeout: 5000 })
    .toMatch(/^data:image\//);
  await page.close();
});

it("keeps a pinned entry's favicon, as a data: image, once its tab is closed", async () => {
  const space = await chrome.sendToCore<Space>({ type: "createSpace", name: "Icons", color: "red" });
  await chrome.sendToCore({ type: "switchSpace", spaceId: space.id });
  const entry = await chrome.evaluateInWorker<{ id: string }>(
    `chrome.bookmarks.create({ parentId: ${JSON.stringify(space.folderId)}, title: "Icon page", url: "${origin}/pinned" })`,
  );
  await chrome.sendToCore({ type: "openEntry", entryId: entry.id });
  await expect
    .poll(async () => (await entries()).find((e) => e.id === entry.id), { timeout: 5000 })
    .toMatchObject({ open: true, favIconUrl: expect.stringMatching(/^data:image\//) });
  const shown = (await entries()).find((e) => e.id === entry.id)!.favIconUrl;

  await chrome.evaluateInWorker(
    `chrome.tabs.query({}).then((tabs) => chrome.tabs.remove(tabs.find((tab) => tab.url === "${origin}/pinned").id))`,
  );

  await expect
    .poll(async () => (await entries()).find((e) => e.id === entry.id), { timeout: 5000 })
    .toMatchObject({ open: false, favIconUrl: shown });
});
