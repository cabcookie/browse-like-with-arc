import { afterAll, beforeAll, expect, it } from "vitest";
import { startFirefox, type Firefox, type SidebarPanel } from "./harness";

// The sidebar's bottom row in Firefox's own sidebar (ARC-122): with more
// pinned and temporary tabs than the panel holds, only the lists scroll, and
// the New tab row and the Space bar stay where they are.
let firefox: Firefox;
let panel: SidebarPanel;

beforeAll(async () => {
  firefox = await startFirefox();
});

afterAll(() => firefox?.close());

interface Box {
  top: number;
  bottom: number;
}

const box = (selector: string) =>
  panel.evaluate<Box>(`(window) => {
    const box = window.document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { top: box.top, bottom: box.bottom };
  }`);

it("keeps the Space bar in place and the New tab row in view after the lists scroll to their end", async () => {
  panel = await firefox.openSidebar();
  const space = (await firefox.sendToCore({ type: "createSpace", name: "Long", color: "green" })) as { id: string; containerId: string };
  await firefox.sendToCore({ type: "switchSpace", spaceId: space.id });
  await expect.poll(() => panel.evaluate(`(window) => window.document.querySelector('.space-name')?.textContent`)).toBe("Long");
  const root = ((await firefox.sendToCore({ type: "pinnedTree" })) as { id: string }).id;
  for (let i = 0; i < 30; i++) {
    await panel.evaluate(`(window) => window.browser.bookmarks.create(${JSON.stringify({ parentId: root, title: `Pinned ${i}`, url: `about:blank#pinned-${i}` })})`);
  }
  for (let i = 0; i < 4; i++) {
    await panel.evaluate(`(window) => window.browser.tabs.create(${JSON.stringify({ url: `about:blank#temporary-${i}`, cookieStoreId: space.containerId, active: false })})`);
  }
  await expect.poll(() => panel.evaluate<number>(`(window) => window.document.querySelectorAll('ul.tabs li').length`)).toBeGreaterThanOrEqual(4);
  await expect.poll(() => panel.evaluate<number>(`(window) => window.document.querySelectorAll('[role="treeitem"]').length`)).toBe(30);
  const before = await box(".spaces");
  const height = await panel.evaluate<number>(`(window) => window.innerHeight`);
  expect(before.bottom).toBe(height);

  // A wheel or trackpad scroll moves the lists to their end, and what is left
  // over goes to the page itself, as Firefox chains a scroll.
  await panel.evaluate(`(window) => {
    const lists = window.document.querySelector('.lists');
    lists.scrollTop = lists.scrollHeight;
    window.scrollTo(0, window.document.scrollingElement.scrollHeight);
    return true;
  }`);

  expect(await box(".spaces")).toEqual(before);
  const lists = await box(".lists");
  const newTab = await box(".new-tab");
  expect(newTab.top).toBeGreaterThanOrEqual(lists.top);
  expect(newTab.bottom).toBeLessThanOrEqual(before.top);
});

it("moves a row that ↓ selects into view above the Space bar", async () => {
  await panel.focus();
  await panel.evaluate(`(window) => {
    window.scrollTo(0, 0);
    window.document.querySelector('.lists').scrollTop = 0;
    const rows = window.document.querySelectorAll('[role="treeitem"]');
    rows[rows.length - 2].focus({ preventScroll: true });
    return true;
  }`);
  await firefox.pressKey("ArrowDown");
  await expect.poll(() => panel.evaluate(`(window) => window.document.activeElement?.querySelector('.title')?.textContent`)).toBe("Pinned 29");

  const row = await box('[role="treeitem"]:last-of-type > .row');
  const spaces = await box(".spaces");
  expect(row.top).toBeGreaterThanOrEqual((await box(".lists")).top);
  expect(row.bottom).toBeLessThanOrEqual(spaces.top);
  expect(spaces.bottom).toBe(await panel.evaluate<number>(`(window) => window.innerHeight`));
});
